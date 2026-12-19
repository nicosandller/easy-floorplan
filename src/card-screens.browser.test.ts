/**
 * Screens (Floor.screens) in the real card: the media player's picture is
 * drawn onto the TV's parallelogram while the player is on, and follows the
 * picture as it changes. Mapping maths in screens.test.ts.
 */
import { afterEach, describe, expect, it } from "vitest";
import "./floorplan-card";
import type { FloorplanCard } from "./floorplan-card";
import type { FloorplanCardConfig } from "./types";

let seq = 0;
const config = (): FloorplanCardConfig => ({
  type: "custom:easy-floorplan-card", width: 400, height: 300,
  floors: [{
    id: `g-${seq++}`, name: "G", walls: [], openings: [], items: [], texts: [], furniture: [], trackers: [], areas: [],
    screens: [{ entity: "media_player.tv", corners: { tl: { x: 100, y: 50 }, tr: { x: 200, y: 70 }, bl: { x: 100, y: 110 } } }],
  }],
}) as unknown as FloorplanCardConfig;
const hass = (state: string, pic: string) => ({
  states: { "media_player.tv": { entity_id: "media_player.tv", state, attributes: { entity_picture: pic } } },
  entities: {}, callService: () => undefined, formatEntityState: (s: { state: string }) => s.state, hassUrl: (p: string) => p,
}) as unknown as FloorplanCard["hass"];

afterEach(() => { document.body.innerHTML = ""; });

const dataUrl = (color: string) => {
  const cv = document.createElement("canvas"); cv.width = 16; cv.height = 9;
  const cx = cv.getContext("2d")!; cx.fillStyle = color; cx.fillRect(0, 0, 16, 9);
  return cv.toDataURL("image/png");
};
const until = async (fn: () => boolean, card: FloorplanCard) => {
  for (let i = 0; i < 50 && !fn(); i++) { await new Promise((r) => setTimeout(r, 20)); await card.updateComplete; }
};

describe("screens", () => {
  it("draws a picture with content on the TV, skips a black one (blocked capture), hides it when off", async () => {
    const live = dataUrl("#3366cc");
    const black = dataUrl("#000000");
    const card = document.createElement("easy-floorplan-card") as FloorplanCard;
    card.setConfig(config());
    card.hass = hass("playing", live);
    document.body.append(card);
    await card.updateComplete;
    const img = () => card.shadowRoot!.querySelector<SVGImageElement>(".fp-screen");
    await until(() => !!img(), card);
    expect(img()!.getAttribute("href")).toBe(live);
    expect(img()!.getAttribute("transform")).toBe("matrix(100 20 0 60 100 50)");
    card.hass = hass("playing", black);
    await card.updateComplete;
    await new Promise((r) => setTimeout(r, 200));
    await card.updateComplete;
    expect(img()).toBeNull();
    card.hass = hass("playing", live);
    await until(() => !!img(), card);
    expect(img()).not.toBeNull();
    card.hass = hass("off", live);
    await card.updateComplete;
    expect(img()).toBeNull();
  });

  it("follows History Replay: no live picture on a TV that was off, nor passed off as the past", async () => {
    const live = dataUrl("#3366cc");
    const card = document.createElement("easy-floorplan-card") as FloorplanCard;
    card.setConfig({ ...config(), historyReplay: { enabled: true, lookbackSeconds: 3600 } } as FloorplanCardConfig);
    card.hass = hass("playing", live);
    document.body.append(card);
    await card.updateComplete;
    const img = () => card.shadowRoot!.querySelector<SVGImageElement>(".fp-screen");
    await until(() => !!img(), card);
    expect(img()).not.toBeNull();
    const controller = (card as unknown as { _replayController: {
      state: { enabled: boolean; historyVisible: boolean };
      historyService: () => { getStateAt: (t: number) => Map<string, unknown> };
    } })._replayController;
    const replayAt = async (state: string) => {
      controller.state.enabled = true;
      controller.state.historyVisible = true;
      controller.historyService().getStateAt = () =>
        new Map([["media_player.tv", { entity_id: "media_player.tv", state, attributes: { entity_picture: live } }]]);
      card.requestUpdate();
      await card.updateComplete;
    };
    // Live: playing. The replayed instant: off. The TV is dark.
    await replayAt("off");
    expect(img()).toBeNull();
    // Playing then too, but the picture is today's frame: still dark.
    await replayAt("playing");
    expect(img()).toBeNull();
    // Back to live: the picture returns.
    controller.state.enabled = false;
    controller.state.historyVisible = false;
    card.requestUpdate();
    await until(() => !!img(), card);
    expect(img()).not.toBeNull();
  });
});
