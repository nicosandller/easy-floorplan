/**
 * Rendered light layers and overlays (Floor.lightLayers / Floor.overlays), in
 * the real card. The mixing maths is unit-tested in light-layers.test.ts; this
 * checks what reaches the SVG: which pictures are drawn, how they are blended,
 * and that they follow the entities live.
 */
import { afterEach, describe, expect, it } from "vitest";
import "./floorplan-card";
import type { FloorplanCard } from "./floorplan-card";
import type { FloorplanCardConfig } from "./types";

let seq = 0;

function config(): FloorplanCardConfig {
  const n = seq++;
  return {
    type: "custom:easy-floorplan-card", width: 400, height: 300,
    floors: [{
      id: `g-${n}`, name: "Ground", image: "/base.png",
      walls: [], openings: [], items: [], texts: [], furniture: [], trackers: [], areas: [],
      lightLayers: [
        { image: "/fill.jpg", intensity: 0.2 },
        { image: "/lamp.jpg", entity: "light.lamp" },
      ],
      overlays: [
        { image: "/car.png", entity: "person.car", state: "home", lightLayers: [{ image: "/car_lamp.jpg", entity: "light.lamp" }] },
      ],
    }],
  } as unknown as FloorplanCardConfig;
}

function hassWith(lamp: string, car: string, attrs: Record<string, unknown> = {}) {
  return {
    states: {
      "light.lamp": { entity_id: "light.lamp", state: lamp, attributes: attrs },
      "person.car": { entity_id: "person.car", state: car, attributes: {} },
    },
    entities: {},
    callService: () => undefined,
    formatEntityState: (st: { state: string }) => st.state,
  } as unknown as FloorplanCard["hass"];
}

async function mount(hass: FloorplanCard["hass"]) {
  const card = document.createElement("easy-floorplan-card") as FloorplanCard;
  card.setConfig(config());
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  const root = card.shadowRoot!;
  return {
    card,
    layers: () => [...root.querySelectorAll<SVGImageElement>(".fp-light-layer")].map((i) => i.getAttribute("href")),
    overlay: () => root.querySelector<SVGGElement>(".fp-overlay.shown"),
    anyOverlay: () => root.querySelector<SVGGElement>(".fp-overlay"),
    root,
  };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("light layers", () => {
  it("draws the always-on fill, adds a lamp's picture only while it is on, blended additively", async () => {
    const t = await mount(hassWith("off", "not_home"));
    expect(t.layers()).toEqual(["/fill.jpg"]);
    t.card.hass = hassWith("on", "not_home", { brightness: 128, rgb_color: [255, 0, 0] });
    await t.card.updateComplete;
    expect(t.layers()).toEqual(["/fill.jpg", "/lamp.jpg"]);
    const lamp = t.root.querySelectorAll<SVGImageElement>(".fp-light-layer")[1];
    expect(lamp.style.mixBlendMode).toBe("plus-lighter");
    // Red at half brightness: the colour matrix scales red only.
    const fid = lamp.getAttribute("filter")!.match(/#([^)]+)/)![1];
    const m = t.root.querySelector(`[id="${fid}"] feColorMatrix`)!.getAttribute("values")!.split(/\s+/).map(Number);
    expect(m[0]).toBeCloseTo(0.502, 2);
    expect(m[6]).toBe(0);
    expect(m[12]).toBe(0);
  });
});

describe("overlays", () => {
  it("show the cut-out while the entity is in the state, masked by its own alpha, lit by its own layers", async () => {
    const t = await mount(hassWith("on", "not_home"));
    // Never shown: not in the page at all, so nothing is downloaded.
    expect(t.anyOverlay()).toBeNull();
    t.card.hass = hassWith("on", "home");
    await t.card.updateComplete;
    const g = t.overlay()!;
    expect(g).not.toBeNull();
    const imgs = [...g.querySelectorAll("image")].map((i) => i.getAttribute("href"));
    expect(imgs).toEqual(["/car.png", "/car_lamp.jpg"]);
    const mid = g.getAttribute("mask")!.match(/#([^)]+)/)![1];
    const mask = t.root.querySelector(`[id="${mid}"]`) as SVGMaskElement;
    expect(mask.style.maskType).toBe("alpha");
    expect(mask.querySelector("image")!.getAttribute("href")).toBe("/car.png");
    // Drawn above the floor's own light, so the car covers the driveway's light.
    const all = [...t.root.querySelectorAll(".fp-light-layers, .fp-overlays")].map((e) => e.getAttribute("class"));
    expect(all).toEqual(["fp-light-layers", "fp-overlays"]);
  });

  it("fades out: a just-hidden overlay keeps its light while it fades, then leaves the page", async () => {
    const t = await mount(hassWith("on", "home"));
    t.card.hass = hassWith("on", "not_home");
    await t.card.updateComplete;
    const g = t.anyOverlay()!;
    expect(g.classList.contains("shown")).toBe(false);
    expect(getComputedStyle(g).transitionDuration).toBe("0.6s");
    expect(g.querySelectorAll("image")).toHaveLength(2);
    await new Promise((r) => setTimeout(r, 750));
    await t.card.updateComplete;
    // Its fade is over: gone from the page.
    expect(t.anyOverlay()).toBeNull();
  });

  it("lets an overlay's own light layer flicker, as on the floor", async () => {
    const card = document.createElement("easy-floorplan-card") as FloorplanCard;
    const cfg = config();
    const floors = cfg.floors!;
    floors[0].overlays![0].lightLayers![0].flicker = true;
    card.setConfig(cfg);
    card.hass = hassWith("on", "home");
    document.body.append(card);
    await card.updateComplete;
    const lamp = card.shadowRoot!.querySelector<SVGImageElement>('.fp-overlay image[href="/car_lamp.jpg"]');
    expect(lamp).not.toBeNull();
    expect(lamp!.classList.contains("fp-flicker")).toBe(true);
    expect(getComputedStyle(lamp!).animationName).toBe("fp-flicker");
  });

  it("forgets the last floor's overlays on a floor without any", async () => {
    const card = document.createElement("easy-floorplan-card") as FloorplanCard;
    const cfg = config();
    const floors = cfg.floors!;
    floors.push({ ...floors[0], id: `u-${seq++}`, name: "Upper", lightLayers: undefined, overlays: undefined });
    card.setConfig(cfg);
    card.hass = hassWith("on", "home");
    document.body.append(card);
    await card.updateComplete;
    const bookkeeping = card as unknown as { _overlayFrame: unknown[]; _activeFloorId?: string };
    (card as unknown as { _activeFloorId?: string })._activeFloorId = floors[1].id;
    await card.updateComplete;
    expect(card.shadowRoot!.querySelector(".fp-overlay")).toBeNull();
    // Nothing from the ground floor is replayed on the next update.
    card.hass = hassWith("off", "not_home");
    await card.updateComplete;
    expect(bookkeeping._overlayFrame).toEqual([]);
  });
});
