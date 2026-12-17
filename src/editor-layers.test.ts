// LAYERS > COMMIT2 > OPACITY
import { describe, expect, it } from "vitest";
import { elementsAtPoint, elementsInRect } from "./editor-geometry";
import type { Floor } from "./types";

const floor = {
  id: "ground",
  name: "Ground",
  walls: [{ id: "wall", x1: 0, y1: 100, x2: 300, y2: 100 }],
  openings: [],
  items: [{ id: "lamp", entity: "light.lamp", kind: "light", x: 100, y: 100 }],
  texts: [],
  furniture: [{ id: "table", type: "table", x: 100, y: 100, w: 80, h: 60 }],
  trackers: [],
  areas: [],
} as unknown as Floor;

const isUnlocked = (sel: { kind: string; id: string }) => sel.id !== "lamp" && sel.id !== "wall";

describe("layer-aware editor geometry", () => {
  it("omits locked layer candidates from hit-testing while preserving overlapping unlocked layers", () => {
    const hits = elementsAtPoint(floor, 100, 100, {
      itemSize: 34,
      textSize: 16,
      wallThickness: 8,
      selectable: isUnlocked,
    });

    expect(hits).toEqual([{ kind: "furniture", id: "table" }]);
  });

  it("omits locked layers from marquee selection", () => {
    const hits = elementsInRect(floor, { x0: 0, y0: 0, x1: 200, y1: 200 }, isUnlocked);

    expect(hits).toEqual([{ kind: "furniture", id: "table" }]);
  });
});
