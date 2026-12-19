import { describe, expect, it } from "vitest";
import { screenMatrix, screenPaints, screenShown } from "./screens";

const corners = { tl: { x: 10, y: 20 }, tr: { x: 110, y: 40 }, bl: { x: 15, y: 80 } };
const hass = (state: string, pic?: string) =>
  ({ states: { "media_player.tv": { state, attributes: pic ? { entity_picture: pic } : {} } } }) as unknown as Parameters<typeof screenPaints>[1];
const ctx = { hassUrl: (p: string) => `http://ha${p}` };

describe("screens", () => {
  it("maps the unit square onto the screen's parallelogram", () => {
    expect(screenMatrix(corners)).toBe("matrix(100 20 5 60 10 20)");
  });
  it("shows while the player is on, not while off, standby or unavailable", () => {
    const s = { entity: "media_player.tv", corners };
    expect(screenShown(s, "playing")).toBe(true);
    expect(screenShown(s, "idle")).toBe(true);
    expect(screenShown(s, "off")).toBe(false);
    expect(screenShown(s, "unavailable")).toBe(false);
    expect(screenShown({ ...s, states: ["playing"] }, "idle")).toBe(false);
  });
  it("draws the entity picture, made absolute with hassUrl", () => {
    const out = screenPaints({ screens: [{ entity: "media_player.tv", corners, opacity: 0.8 }] }, hass("playing", "/api/media_player_proxy/media_player.tv?token=x"), ctx);
    expect(out).toEqual([{ href: "http://ha/api/media_player_proxy/media_player.tv?token=x", showBlank: false, matrix: "matrix(100 20 5 60 10 20)", opacity: 0.8 }]);
  });
  it("draws nothing without a picture or with bad corners", () => {
    expect(screenPaints({ screens: [{ entity: "media_player.tv", corners }] }, hass("playing"))).toEqual([]);
    expect(screenPaints({ screens: [{ entity: "media_player.tv", corners: { ...corners, tr: { x: Number.NaN, y: 0 } } }] }, hass("playing", "/p"))).toEqual([]);
  });
});

describe("screens: History Replay", () => {
  it("keeps a relative picture as it is without hassUrl", () => {
    expect(screenPaints({ screens: [{ entity: "media_player.tv", corners }] }, hass("playing", "/p"))[0].href).toBe("/p");
  });
  it("draws no picture during replay: the picture is live, not part of the history", () => {
    const screens = [{ entity: "media_player.tv", corners }];
    expect(screenPaints({ screens }, hass("playing", "/p"), { ...ctx, replay: true })).toEqual([]);
    expect(screenPaints({ screens }, hass("playing", "/p"), { ...ctx, replay: false })).toHaveLength(1);
  });
});

describe("screens: blank captures", () => {
  it("passes showBlank through so the card can skip a black capture", () => {
    const out = screenPaints({ screens: [{ entity: "media_player.tv", corners, showBlank: true }] }, hass("playing", "/p"));
    expect(out[0].showBlank).toBe(true);
    expect(screenPaints({ screens: [{ entity: "media_player.tv", corners }] }, hass("playing", "/p"))[0].showBlank).toBe(false);
  });
});
