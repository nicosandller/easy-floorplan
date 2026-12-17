import { describe, expect, it } from "vitest";
import { cleanupLayerConfigurations, layerGroupForId, normalizeLayerVisibility, resolveLayerVisibility, updateLayerConfigurations } from "./editor-layers";
import { newPlanConfig } from "./types";
describe("layer visibility configuration", () => {
  it("initializes new plans with all four ghost groups", () => {
    expect(newPlanConfig().editor?.layers_options?.visibility).toEqual({
      structure: { opacity: 0.1, exclude: false },
      devices: { opacity: 0.1, exclude: false },
      objects: { opacity: 0.1, exclude: false },
      annotations: { opacity: 0.1, exclude: false },
    });
  });

  it("fills missing groups and properties while preserving supplied values", () => {
    expect(normalizeLayerVisibility({
      structure: { opacity: 0.65, exclude: true },
      devices: { opacity: 0.8 },
    })).toEqual({
      structure: { opacity: 0.65, exclude: true },
      devices: { opacity: 0.8, exclude: false },
      objects: { opacity: 0.2, exclude: false },
      annotations: { opacity: 0.2, exclude: false },
    });
  });

  it("renders visible layers at full opacity and hidden layers at the stored group opacity", () => {
    expect(resolveLayerVisibility({ opacity: 0.35 }, true, true)).toMatchObject({ opacity: 1, interactive: true });
    expect(resolveLayerVisibility({ opacity: 0.35 }, false, true)).toMatchObject({ opacity: 0.35, interactive: false });
    expect(resolveLayerVisibility({ opacity: 0.35 }, true, false)).toMatchObject({ opacity: 0.35, interactive: false });
  });

  it("keeps stored zero opacity while using 0.01 for effective rendering", () => {
    const config = normalizeLayerVisibility({ objects: { opacity: 0 } });
    expect(config.objects.opacity).toBe(0);
    expect(resolveLayerVisibility(config.objects, false).opacity).toBe(0.01);
  });

  it("fills default settings when global visibility settings are absent", () => {
    expect(normalizeLayerVisibility(undefined)).toEqual({
      structure: { opacity: 0.2, exclude: false },
      devices: { opacity: 0.2, exclude: false },
      objects: { opacity: 0.2, exclude: false },
      annotations: { opacity: 0.2, exclude: false },
    });
  });

  it("applies group opacity consistently to child layer identifiers", () => {
    const groups = normalizeLayerVisibility({ objects: { opacity: 0.4 } });
    for (const child of ["furniture", "trackers"]) {
      const parent = groups[layerGroupForId(child)];
      expect(resolveLayerVisibility(parent, false, true).opacity).toBe(0.4);
    }
  });

  it("uses exclusion only while hidden and opacity only when exclusion is disabled", () => {
    expect(resolveLayerVisibility({ opacity: 0.9, exclude: true }, true)).toMatchObject({ rendered: true, interactive: true, opacity: 1 });
    expect(resolveLayerVisibility({ opacity: 0.9, exclude: true }, false)).toMatchObject({ rendered: false, interactive: false, opacity: 0 });
    expect(resolveLayerVisibility({ opacity: 0, exclude: false }, false)).toMatchObject({ rendered: true, interactive: false, opacity: 0.01, configuredOpacity: 0 });
  });
});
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
