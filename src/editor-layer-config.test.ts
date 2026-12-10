import { describe, expect, it } from "vitest";
import { cleanupLayerConfigurations, updateLayerConfigurations } from "./editor-layers";

describe("cleanupLayerConfigurations", () => {
  it("removes default values and entries while preserving non-default settings", () => {
    const layers = {
      floor_main: {
        walls: { visible: true, locked: false },
        furniture: { visible: false, locked: false },
        lighting: { visible: true, locked: true },
      },
    };

    expect(cleanupLayerConfigurations(layers)).toEqual({
      floor_main: {
        furniture: { visible: false },
        lighting: { locked: true },
      },
    });
  });

  it("removes empty floors and returns undefined when no layer settings remain", () => {
    expect(cleanupLayerConfigurations({
      floor_main: { walls: { visible: true, locked: false } },
      floor_upper: { furniture: { visible: true } },
    })).toBeUndefined();
    expect(cleanupLayerConfigurations({})).toBeUndefined();
  });

  it("cleans every floor and keeps partial or non-default settings", () => {
    const layers = {
      ground: {
        empty: {},
        doors: { visible: false },
        furniture: { locked: true },
      },
      upper: {
        labels: { custom: "preserved" },
        walls: { visible: true },
      },
    };
    const cleaned = cleanupLayerConfigurations(layers)!;

    expect(cleaned).toEqual({
      ground: { doors: { visible: false }, furniture: { locked: true } },
      upper: { labels: { custom: "preserved" } },
    });
    expect(layers.ground).toEqual({
      empty: {}, doors: { visible: false }, furniture: { locked: true },
    });
  });

  it("leaves missing layer configurations undefined", () => {
    expect(cleanupLayerConfigurations(undefined)).toBeUndefined();
  });

  it("applies group operations only to element types present on the floor", () => {
    const updated = updateLayerConfigurations(
      {},
      "ground",
      ["furniture", "trackers"], // IDs requested by the group control
      ["furniture"], // only furniture exists on this floor
      "locked",
      true,
    );

    expect(updated).toEqual({ ground: { furniture: { locked: true } } });
  });

  it("does not add entries for absent element types", () => {
    const layers = { upstairs: { walls: { visible: false } } };
    const updated = updateLayerConfigurations(
      layers, "ground", ["device:camera", "trackers"], ["furniture"], "visible", false,
    );

    expect(updated).toBe(layers);
  });

  it("cleans properties when an operation restores the default state", () => {
    const layers = { ground: { walls: { visible: false, locked: true } } };
    const hiddenReset = updateLayerConfigurations(layers, "ground", ["walls"], ["walls"], "visible", true);
    expect(hiddenReset).toEqual({ ground: { walls: { locked: true } } });

    const unlockedReset = updateLayerConfigurations(
      hiddenReset!, "ground", ["walls"], ["walls"], "locked", false,
    );
    expect(unlockedReset).toBeUndefined();
  });

  it("preserves unrelated floors and custom layer settings", () => {
    const layers = {
      ground: { furniture: { custom: "keep", visible: false } },
      upstairs: { walls: { locked: true } },
    };
    const updated = updateLayerConfigurations(
      layers, "ground", ["furniture"], ["furniture"], "locked", true,
    );

    expect(updated).toEqual({
      ground: { furniture: { custom: "keep", visible: false, locked: true } },
      upstairs: { walls: { locked: true } },
    });
    expect(layers.ground.furniture).toEqual({ custom: "keep", visible: false });
  });
});
