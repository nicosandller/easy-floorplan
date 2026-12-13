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

describe("screens", () => {
  it("draws the picture on the TV while on, swaps it when it changes, hides it when off", async () => {
    const card = document.createElement("easy-floorplan-card") as FloorplanCard;
    card.setConfig(config());
    card.hass = hass("playing", "/pic?cache=1");
    document.body.append(card);
    await card.updateComplete;
    const img = () => card.shadowRoot!.querySelector<SVGImageElement>(".fp-screen");
    expect(img()!.getAttribute("href")).toBe("/pic?cache=1");
    expect(img()!.getAttribute("transform")).toBe("matrix(100 20 0 60 100 50)");
    card.hass = hass("playing", "/pic?cache=2");
    await card.updateComplete;
    expect(img()!.getAttribute("href")).toBe("/pic?cache=2");
    card.hass = hass("off", "/pic?cache=2");
    await card.updateComplete;
    expect(img()).toBeNull();
  });
});
