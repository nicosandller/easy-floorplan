/**
 * What a gesture on a piece of furniture actually reaches (issue #284).
 *
 * `furnitureActionForGesture` is covered in the node suite; none of that can
 * see the part that broke people's plans if it were wrong — whether the piece
 * becomes a button at all, and which of the two behaviours a tap ends up in
 * when both a floor change and an action are configured.
 *
 * The gestures are dispatched as `action` events directly, which is what the
 * card's own handler listens for. That deliberately does not exercise
 * `actionHandler`'s press/hold recognition — a separate thing with its own
 * tests — only the routing underneath it.
 */
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "@vitest/browser/context";
import "./floorplan-card";
import type { FloorplanCard } from "./floorplan-card";
import type { Furniture, FloorplanCardConfig } from "./types";

/**
 * A fresh pair of floor ids per mount.
 *
 * The card remembers the last floor you were on, keyed by the plan's floor ids
 * and held in a module-level map that outlives any one card. Reusing "ground"
 * and "upstairs" across tests meant a test that navigated up left the next one
 * mounting on a floor with no furniture on it at all — which looked like the
 * feature not working rather than like the fixture leaking.
 */
let planSeq = 0;

function config(
  piece: Partial<Furniture>,
  extra: Partial<FloorplanCardConfig> = {},
): FloorplanCardConfig {
  const seq = planSeq++;
  const floor = (id: string, name: string, extra: Partial<Furniture>[]) => ({
    id,
    name,
    walls: [],
    openings: [],
    items: [],
    // A per-floor label, so which floor is showing is readable from the DOM.
    texts: [{ id: `t-${id}`, x: 50, y: 50, text: name }],
    furniture: extra.map((f, i) => ({
      id: `${id}-f${i}`,
      type: "stairs",
      x: 200,
      y: 100,
      w: 60,
      h: 40,
      ...f,
    })),
    trackers: [],
    areas: [],
  });
  return {
    type: "custom:home-plan-card",
    width: 400,
    height: 200,
    ...extra,
    floors: [floor(`ground-${seq}`, "Ground", [piece]), floor(`upstairs-${seq}`, "Upstairs", [])],
  } as unknown as FloorplanCardConfig;
}

/** What `executeAction` did, recorded at its two observable exits. */
const calls: { domain: string; service: string; data: unknown }[] = [];
const moreInfo: string[] = [];

const hass = {
  states: {
    "light.shelf": {
      entity_id: "light.shelf",
      state: "off",
      attributes: { friendly_name: "Shelf light" },
    },
  },
  entities: {},
  callService: (domain: string, service: string, data: unknown) => {
    calls.push({ domain, service, data });
  },
  formatEntityState: (st: { state: string }) => st.state,
} as unknown as FloorplanCard["hass"];

async function mount(piece: Partial<Furniture>, extra: Partial<FloorplanCardConfig> = {}) {
  const host = document.createElement("div");
  host.style.width = "800px";
  host.style.height = "400px";
  document.body.appendChild(host);

  const card = document.createElement("home-plan-card") as FloorplanCard;
  card.setConfig(config(piece, extra));
  card.hass = hass;
  host.appendChild(card);
  await card.updateComplete;

  // `more-info` leaves through a bubbling, composed event off the card itself.
  card.addEventListener("hass-more-info", (ev) =>
    moreInfo.push((ev as CustomEvent<{ entityId: string }>).detail.entityId)
  );

  const root = () => card.shadowRoot!;
  const link = () => root().querySelector(".fp-furniture-link");
  return {
    card,
    link,
    role: () => link()?.getAttribute("role") ?? undefined,
    spoken: () => link()?.getAttribute("aria-label") ?? undefined,
    title: () => link()?.getAttribute("title"),
    /** Which floor is on screen, read off its label. */
    floor: () =>
      [...root().querySelectorAll(".fp-text")].map((e) => e.textContent?.trim()).join(""),
    async gesture(action: "tap" | "hold" | "double_tap") {
      link()?.dispatchEvent(new CustomEvent("action", { detail: { action } }));
      await card.updateComplete;
    },
  };
}

describe("a piece of furniture answers the gestures it was given", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    calls.length = 0;
    moreInfo.length = 0;
  });

  it("leaves an ordinary piece inert", async () => {
    // No role, no tab stop, no listeners. A gray diagram that announces itself
    // as a button and then does nothing is worse than one that says nothing.
    const t = await mount({ type: "table" });
    expect(t.link()).toBeNull();
  });

  it("still changes floor on tap when that is all it was told to do", async () => {
    // Issue #121's staircase, unchanged.
    const t = await mount({ goToFloor: "up" });
    expect(t.role()).toBe("button");
    expect(t.title()).toBe("Go to Upstairs · Tap");
    expect(t.floor()).toBe("Ground");
    expect(t.link()!.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:stairs-up");
    await userEvent.click(t.link()!);
    expect(t.floor()).toBe("Upstairs");
  });

  it("becomes a button for an action alone, with no floor to go to", async () => {
    const t = await mount({ tap_action: { action: "more-info", entity: "light.shelf" } as never });
    expect(t.role()).toBe("button");
  });

  it("lets a configured tap replace the floor change", async () => {
    // The case the issue asks for: "either a floor or the tap actions".
    const t = await mount({
      goToFloor: "up",
      tap_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(t.floor()).toBe("Ground");
    await userEvent.click(t.link()!);
    expect(t.floor()).toBe("Ground");
    expect(moreInfo).toEqual(["light.shelf"]);
  });

  it("stops promising a floor it will no longer go to", async () => {
    // The tooltip is the only thing on screen that says what a tap does, so it
    // must not still read "Go to Upstairs" once a tap opens more-info instead.
    const t = await mount({
      goToFloor: "up",
      tap_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(t.title()).toBe("Shelf light · Tap");
  });

  it("keeps both when the action is on hold instead", async () => {
    // A staircase can change floor on tap and still open more-info on hold.
    const t = await mount({
      goToFloor: "up",
      hold_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(t.title()).toBe("Go to Upstairs · Tap, Hold");
    await t.gesture("tap");
    expect(t.floor()).toBe("Upstairs");
  });

  it("reads `none` on the tap as 'stop changing floor'", async () => {
    // `none` is a configured action, not an absent one — the difference is the
    // only way to say "this staircase should not move me".
    const t = await mount({ goToFloor: "up", tap_action: { action: "none" } });
    await t.gesture("tap");
    expect(t.floor()).toBe("Ground");
    // …and with the tap disabled there is nothing left for it to answer, so it
    // goes back to being a drawing. Keeping the button would leave a tab stop
    // that swallows a keypress and a role that promises something the piece
    // has been explicitly told not to do.
    expect(t.link()).toBeNull();
  });

  it("does not turn a no-op action into a button", async () => {
    // `{ action: "none" }` is configured but does nothing, so it earns no role,
    // no tab stop, and none of the handler's timers.
    for (const piece of [
      { type: "table", tap_action: { action: "none" } },
      { type: "table", hold_action: { action: "none" } },
      { type: "table", double_tap_action: { action: "none" } },
    ] as Partial<Furniture>[]) {
      const t = await mount(piece);
      expect(t.link()).toBeNull();
      document.body.innerHTML = "";
    }
  });

  it("gives no affordance to an action that cannot run", async () => {
    // Configured and not `none`, but `more-info` with nothing to show does
    // nothing when it fires. A button and a tab stop here promise an action
    // that will not happen, and the hold timer makes every tap wait for it.
    const t = await mount({ type: "table", hold_action: { action: "more-info" } as never });
    expect(t.link()).toBeNull();
    // Same config, now with something to show: a real gesture again, and the
    // listeners that go with it.
    const ok = await mount({
      type: "table",
      hold_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(ok.link()).not.toBeNull();
  });

  it("offers no tab stop to a piece the keyboard cannot operate", async () => {
    // Enter and Space are the keyboard's only activation, and `actionHandler`
    // turns both into a tap. A piece whose sole action is on hold would take
    // focus, announce itself as a button, and then do nothing when pressed.
    const held = await mount({
      type: "table",
      hold_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(held.role()).toBe("group");
    expect(held.link()!.getAttribute("tabindex")).toBeNull();
    // Its visible gesture mark is named, without promising keyboard activation.
    expect(held.spoken()).toBe("Shelf light");
    expect(held.title()).toBe("Shelf light · Hold");
    // The hold itself still works — it just never claimed to be a button.
    await held.gesture("hold");
    expect(moreInfo).toEqual(["light.shelf"]);

    // A tap that does something earns the role and the tab stop…
    const tapped = await mount({
      type: "table",
      tap_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(tapped.role()).toBe("button");
    expect(tapped.link()!.getAttribute("tabindex")).toBe("0");

    // …and so does a staircase, whose tap is the floor change.
    const stairs = await mount({ goToFloor: "up" });
    expect(stairs.role()).toBe("button");
    expect(stairs.link()!.getAttribute("tabindex")).toBe("0");
  });

  it("suppresses the floor change when its configured tap cannot run", async () => {
    // An unusable tap is still a *configured* tap, so it suppresses the floor
    // fallback — the same rule `none` follows. With nothing else to answer,
    // the piece goes back to being a drawing.
    const t = await mount({ goToFloor: "up", tap_action: { action: "navigate" } as never });
    expect(t.link()).toBeNull();
  });

  it("carries a configured hold through to the action itself", async () => {
    // The resolver tests only inspect the config that comes back. Nothing there
    // would notice `_onFurnitureAction` dropping it on the floor between the
    // gesture and `executeAction`, which is the whole point of the feature.
    const t = await mount({
      goToFloor: "up",
      hold_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    await t.gesture("hold");
    expect(moreInfo).toEqual(["light.shelf"]);
    // And the hold did not also trip the floor change it shares the piece with.
    expect(t.floor()).toBe("Ground");
  });

  it("carries a configured double-tap through to the service call", async () => {
    const t = await mount({ double_tap_action: { action: "toggle" }, entity: "light.shelf" });
    await t.gesture("double_tap");
    expect(calls).toEqual([
      { domain: "homeassistant", service: "toggle", data: { entity_id: "light.shelf" } },
    ]);
  });

  it("says what it is, for a piece with no floor label to name it", async () => {
    // `renderFurniture` contributes paths and nothing else, so without a name
    // this is an unnamed button — the piece is on screen for everyone else and
    // silent for anyone listening to it.
    //
    // The piece carries no entity of its own: the name has to come from the
    // action's target, which is what the tap actually opens. Naming both would
    // not tell the two apart.
    const t = await mount({
      type: "table",
      tap_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(t.spoken()).toBe("Shelf light");
  });

  it("names the action's target over the piece's own entity", async () => {
    // Both are set and they disagree. The button opens the shelf light, so
    // announcing the piece's own sensor would name the wrong thing.
    const t = await mount({
      entity: "binary_sensor.cabinet",
      tap_action: { action: "more-info", entity: "light.shelf" } as never,
    });
    expect(t.spoken()).toBe("Shelf light");
  });

  it("keeps the name current when the entity it names changes", async () => {
    // The label reads live state, but a hass tick only re-renders this card
    // when a *watched* entity moves — and an action's target is deliberately
    // not one, because nothing about it is drawn. Without that dependency in
    // the update path the button keeps announcing whatever it found first: the
    // raw id for an entity that did not exist yet, or a stale friendly name.
    const t = await mount({
      type: "table",
      tap_action: { action: "more-info", entity: "light.hall" } as never,
    });
    // Nothing by that id yet, so the id is the best name available.
    expect(t.spoken()).toBe("light.hall");

    t.card.hass = {
      ...hass,
      states: {
        ...(hass as unknown as { states: Record<string, unknown> }).states,
        "light.hall": {
          entity_id: "light.hall",
          state: "on",
          attributes: { friendly_name: "Hall light" },
        },
      },
    } as unknown as FloorplanCard["hass"];
    await t.card.updateComplete;
    expect(t.spoken()).toBe("Hall light");
  });

  it("falls back to the symbol it is drawn as", async () => {
    // The catalogue's own word for the symbol, which means the card has to
    // hand the catalogue over — `roundTable` is in it, and reading the id out
    // verbatim is what this is here to catch.
    const t = await mount({
      type: "roundTable",
      tap_action: { action: "navigate", navigation_path: "/lovelace/0" } as never,
    });
    expect(t.spoken()).toBe("round table");

    // A symbol this install does not have still gets a readable name.
    const unknown = await mount({
      type: "coffee-table",
      tap_action: { action: "navigate", navigation_path: "/lovelace/0" } as never,
    });
    expect(unknown.spoken()).toBe("coffee table");
  });

  it("uses a name the config defined itself", async () => {
    // The built-ins would be found by the resolver's own default, so only a
    // symbol from this config proves the card hands its catalogue over.
    const t = await mount(
      {
        type: "myDesk",
        tap_action: { action: "navigate", navigation_path: "/lovelace/0" } as never,
      },
      {
        symbols: {
          myDesk: {
            id: "myDesk",
            name: "standing desk",
            size: { w: 100, h: 50 },
            parts: [{ rect: [0, 0, 100, 50], role: "body" }],
          },
        },
      },
    );
    expect(t.spoken()).toBe("standing desk");
  });

  it("names the floor destination on the visible navigation control", async () => {
    const t = await mount({ goToFloor: "up" });
    expect(t.spoken()).toBe("Go to Upstairs");
    expect(t.title()).toBe("Go to Upstairs · Tap");
  });

  it("does nothing on a gesture it was never given", async () => {
    const t = await mount({ goToFloor: "up" });
    await t.gesture("hold");
    expect(t.floor()).toBe("Ground");
    await t.gesture("double_tap");
    expect(t.floor()).toBe("Ground");
  });
});
