/**
 * Devices that follow a room (FloorItem.follow), in the real card: the badge
 * sits in the room the sensor names, moves when it changes, and is not drawn
 * while the sensor names no room. Placement maths is in follow-room.test.ts.
 */
import { afterEach, describe, expect, it } from "vitest";
import "./floorplan-card";
import type { FloorplanCard } from "./floorplan-card";
import type { FloorplanCardConfig } from "./types";

let seq = 0;
const sq = (id: string, name: string, x: number) => ({
  id, name, points: [{ x, y: 0 }, { x: x + 100, y: 0 }, { x: x + 100, y: 100 }, { x, y: 100 }],
});

function config(): FloorplanCardConfig {
  const n = seq++;
  return {
    type: "custom:easy-floorplan-card", width: 400, height: 200,
    floors: [{
      id: `g-${n}`, name: "Ground", walls: [], openings: [], texts: [], furniture: [], trackers: [],
      areas: [sq("k", "Kitchen", 0), sq("g", "Guest Room", 200)],
      items: [{ id: "flo", entity: "person.flo", x: 390, y: 190, follow: { entity: "sensor.flo_area" } }],
    }],
  } as unknown as FloorplanCardConfig;
}

const hass = (room: string) => ({
  states: {
    "person.flo": { entity_id: "person.flo", state: "home", attributes: { friendly_name: "Flo" } },
    "sensor.flo_area": { entity_id: "sensor.flo_area", state: room, attributes: {} },
  },
  entities: {},
  callService: () => undefined,
  formatEntityState: (st: { state: string }) => st.state,
}) as unknown as FloorplanCard["hass"];

afterEach(() => {
  document.body.innerHTML = "";
});

describe("follow a room", () => {
  it("sits in the named room, moves with the sensor, and hides when no room is named", async () => {
    const card = document.createElement("easy-floorplan-card") as FloorplanCard;
    card.setConfig(config());
    card.hass = hass("Kitchen");
    document.body.append(card);
    await card.updateComplete;
    const item = () => card.shadowRoot!.querySelector<HTMLElement>(".item.following");
    // Kitchen's label point is (50, 50) of a 400 × 200 plan: 12.5 %, 25 %.
    expect(parseFloat(item()!.style.left)).toBeCloseTo(12.5, 0);
    expect(parseFloat(item()!.style.top)).toBeCloseTo(25, 0);
    card.hass = hass("Guest Room");
    await card.updateComplete;
    expect(parseFloat(item()!.style.left)).toBeCloseTo(62.5, 0);
    card.hass = hass("unknown");
    await card.updateComplete;
    expect(item()).toBeNull();
  });
});
