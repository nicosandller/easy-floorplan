import { describe, expect, it } from "vitest";
import { MOON_STRENGTH, moonlightOf } from "./render";
import { bearingGap, entityLayerGain, gainMatrix, lightLayerPaints, lightLayerWatch, overlayPaints, overlayShown, sunLayerWeights } from "./light-layers";

const st = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes });

describe("sunLayerWeights", () => {
  it("gives a single picture all the weight", () => {
    expect(sunLayerWeights([180], 90)).toEqual([1]);
  });
  it("shares linearly between the two neighbours", () => {
    const w = sunLayerWeights([120, 180, 240], 150);
    expect(w[0]).toBeCloseTo(0.5);
    expect(w[1]).toBeCloseTo(0.5);
    expect(w[2]).toBe(0);
  });
  it("is exact on a rendered bearing", () => {
    expect(sunLayerWeights([120, 180, 240], 240)).toEqual([0, 0, 1]);
  });
  it("gives the uncovered side to the nearer edge", () => {
    expect(sunLayerWeights([120, 180, 240], 100)).toEqual([1, 0, 0]);
    expect(sunLayerWeights([120, 180, 240], 300)).toEqual([0, 0, 1]);
  });
  it("wraps across north", () => {
    const w = sunLayerWeights([330, 30], 0);
    expect(w[0]).toBeCloseTo(0.5);
    expect(w[1]).toBeCloseTo(0.5);
  });
  it("keeps the caller's order", () => {
    expect(sunLayerWeights([240, 120], 120)).toEqual([0, 1]);
  });
  it("measures bearings the short way round", () => {
    expect(bearingGap(350, 10)).toBe(20);
  });
});

describe("entityLayerGain", () => {
  const layer = { image: "x.png", entity: "light.a" };
  it("draws nothing while off or missing", () => {
    expect(entityLayerGain(layer, { states: { "light.a": st("off") } } as never)).toBeUndefined();
    expect(entityLayerGain(layer, { states: {} } as never)).toBeUndefined();
  });
  it("is full white for a plain switch", () => {
    expect(entityLayerGain({ image: "x", entity: "switch.s" }, { states: { "switch.s": st("on") } } as never)).toEqual([1, 1, 1]);
  });
  it("scales by brightness and tints by the hue", () => {
    const g = entityLayerGain(layer, { states: { "light.a": st("on", { brightness: 128, rgb_color: [255, 0, 0] }) } } as never)!;
    expect(g[0]).toBeCloseTo(128 / 255);
    expect(g[1]).toBe(0);
    expect(g[2]).toBe(0);
  });
  it("can leave the colour alone and boost", () => {
    const g = entityLayerGain({ ...layer, tint: false, intensity: 2 }, { states: { "light.a": st("on", { brightness: 255, rgb_color: [255, 0, 0] }) } } as never)!;
    expect(g).toEqual([2, 2, 2]);
  });
});

describe("lightLayerPaints", () => {
  const floor = {
    lightLayers: [
      { image: "lamp.png", entity: "light.a" },
      { image: "am.png", sun: 120 },
      { image: "pm.png", sun: 240 },
      { image: "sky.png", sun: "sky" as const },
    ],
  };
  it("paints only what is lit, in order", () => {
    const hass = { states: { "light.a": st("off"), "sun.sun": st("above_horizon", { azimuth: 120, elevation: 40 }) } } as never;
    expect(lightLayerPaints(floor, {}, hass).map((p) => p.href)).toEqual(["am.png", "sky.png"]);
  });
  it("draws no sun at night", () => {
    const hass = { states: { "light.a": st("on"), "sun.sun": st("below_horizon", { azimuth: 300, elevation: -20 }) } } as never;
    expect(lightLayerPaints(floor, {}, hass).map((p) => p.href)).toEqual(["lamp.png"]);
  });
  it("ignores layers without an image", () => {
    expect(lightLayerPaints({ lightLayers: [{ image: "", entity: "light.a" }] }, {}, { states: { "light.a": st("on") } } as never)).toEqual([]);
  });
});

describe("helpers", () => {
  it("lists what to watch", () => {
    expect(lightLayerWatch({ lightLayers: [{ image: "a", entity: "light.a" }, { image: "s", sun: "sky" }] })).toEqual({ entities: ["light.a"], sun: true });
  });
  it("writes a colour matrix", () => {
    expect(gainMatrix([1, 0.5, 0])).toBe("1 0 0 0 0  0 0.5 0 0 0  0 0 0 0 0  0 0 0 1 0");
  });
});

describe("overlays", () => {
  const car = { image: "car.png", entity: "person.car", state: "home" };
  it("shows while the entity is in the state", () => {
    expect(overlayShown(car, { states: { "person.car": st("home") } } as never)).toBe(true);
    expect(overlayShown(car, { states: { "person.car": st("not_home") } } as never)).toBe(false);
  });
  it("defaults to on, accepts a list, and hides on a missing entity", () => {
    const door = { image: "d.png", entity: "binary_sensor.door" };
    expect(overlayShown(door, { states: { "binary_sensor.door": st("on") } } as never)).toBe(true);
    expect(overlayShown(door, { states: {} } as never)).toBe(false);
    expect(overlayShown({ image: "g.png", entity: "cover.g", state: ["open", "opening"] }, { states: { "cover.g": st("opening") } } as never)).toBe(true);
  });
  it("shows always without an entity, never without an image", () => {
    expect(overlayShown({ image: "x.png" }, undefined)).toBe(true);
    expect(overlayShown({ image: "" }, undefined)).toBe(false);
  });
  it("carries its own light, mixed like the floor's", () => {
    const hass = { states: { "person.car": st("home"), "light.porch": st("on", { brightness: 255 }) } } as never;
    const out = overlayPaints({ overlays: [{ ...car, lightLayers: [{ image: "car_porch.png", entity: "light.porch" }] }] }, {}, hass);
    expect(out).toEqual([{ href: "car.png", shown: true, paints: [{ href: "car_porch.png", gain: [1, 1, 1] }] }]);
  });
  it("lists hidden overlays too, marked not shown, so the card can fade them", () => {
    const hass = { states: { "person.car": st("not_home") } } as never;
    expect(overlayPaints({ overlays: [car, { image: "" }] }, {}, hass)).toEqual([{ href: "car.png", shown: false, paints: [] }]);
  });
  it("watches the overlay entity and its light entities", () => {
    const w = lightLayerWatch({ overlays: [{ ...car, lightLayers: [{ image: "a", entity: "light.porch" }, { image: "b", sun: 120 }] }] });
    expect(w.entities).toEqual(["person.car", "light.porch"]);
    expect(w.sun).toBe(true);
  });
});

describe("constant layers", () => {
  it("a layer with neither entity nor sun is always on at its intensity", () => {
    expect(lightLayerPaints({ lightLayers: [{ image: "fill.jpg", intensity: 0.1 }] }, {}, { states: {} } as never)).toEqual([
      { href: "fill.jpg", gain: [0.1, 0.1, 0.1] },
    ]);
  });
});

describe("layer state", () => {
  it("shows while the entity is in the given state, at its intensity", () => {
    const moon = { image: "moon.jpg", entity: "sun.sun", state: "below_horizon", intensity: 0.6 };
    expect(entityLayerGain(moon, { states: { "sun.sun": st("below_horizon", { brightness: 10 }) } } as never)).toEqual([0.6, 0.6, 0.6]);
    expect(entityLayerGain(moon, { states: { "sun.sun": st("above_horizon") } } as never)).toBeUndefined();
    expect(entityLayerGain({ ...moon, state: ["a", "below_horizon"] }, { states: { "sun.sun": st("below_horizon") } } as never)).toEqual([0.6, 0.6, 0.6]);
  });
});

describe("moon layers", () => {
  const loc = { latitude: 32.7, longitude: -117.1 };
  const night = { states: { "sun.sun": st("below_horizon", { elevation: -30, azimuth: 0 }) } } as never;
  const layer = { lightLayers: [{ image: "moon.jpg", sun: "moon" as const, intensity: 2 }] };

  it("follows the card's own moon: height, phase, dark — scaled to a full moon high up", () => {
    // Find an hour in December 2026 with the moon up over San Diego.
    let t = Date.UTC(2026, 11, 1);
    let m: ReturnType<typeof moonlightOf>;
    for (let h = 0; h < 24 * 31; h++, t += 3600_000) {
      m = moonlightOf({}, t, loc, -30);
      if (m && m.strength > 0.1) break;
    }
    expect(m!).toBeDefined();
    const out = lightLayerPaints(layer, {}, night, { time: t, location: loc });
    expect(out[0].gain[0]).toBeCloseTo((m!.strength / MOON_STRENGTH) * 2, 5);
  });

  it("no moonlight in daylight or without a location", () => {
    const day = { states: { "sun.sun": st("above_horizon", { elevation: 30, azimuth: 180 }) } } as never;
    expect(lightLayerPaints(layer, {}, day, { time: Date.UTC(2026, 11, 24, 8), location: loc })).toEqual([]);
    expect(lightLayerPaints(layer, {}, night, { time: Date.UTC(2026, 11, 24, 8) })).toEqual([]);
  });

  it("a moon layer subscribes to sun.sun", () => {
    expect(lightLayerWatch({ lightLayers: [{ image: "m", sun: "moon" }] }).sun).toBe(true);
  });
});

describe("layer range", () => {
  it("a numeric sensor drives the layer linearly between range[0] and range[1]", () => {
    const l = { image: "room.jpg", entity: "sensor.lux", range: [2, 22] as [number, number], intensity: 2 };
    const g = (v: string) => entityLayerGain(l, { states: { "sensor.lux": st(v) } } as never);
    expect(g("1")).toBeUndefined();
    expect(g("12")).toEqual([1, 1, 1]);
    expect(g("50")).toEqual([2, 2, 2]);
    expect(g("unavailable")).toBeUndefined();
  });
});

describe("flicker", () => {
  it("marks a flickering layer for the card", () => {
    const out = lightLayerPaints({ lightLayers: [{ image: "tv.jpg", entity: "media_player.tv", state: ["playing", "idle"], flicker: true }] }, {}, { states: { "media_player.tv": st("idle") } } as never);
    expect(out).toEqual([{ href: "tv.jpg", gain: [1, 1, 1], flicker: true }]);
  });
});
