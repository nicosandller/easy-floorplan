import { describe, it, expect } from "vitest";
import { normalizeOverlayScale } from "./render";
import {
  emptyConfig,
  newPlanConfig,
  makeFloor,
  getFloors,
  resolveSnap,
  snapToGridPercent,
  gridPercentToSnap,
  trackerAxisFraction,
  trackerPresenceDetected,
  isSensorOutage,
  haFloorsOf,
  haAreasOf,
  matchHaAreaByName,
  areaNamePatch,
  entityHaAreaId,
  entityIdsInHaArea,
  areaFiltersEntities,
  uid,
  configsEqual,
  moveFloor,
  getFloorRoofs,
  resolveFloorLevel,
} from "./types";
import type { FloorplanCardConfig, TrackerSensor, Roof } from "./types";

describe("resolveSnap", () => {
  it("falls back to the grid when snap is unset (the new default)", () => {
    expect(resolveSnap(undefined, 20)).toBe(20);
    expect(resolveSnap(null, 20)).toBe(20);
  });

  it("returns 0 for free placement when snap is explicitly 0", () => {
    expect(resolveSnap(0, 20)).toBe(0);
  });

  it("returns the custom step when snap is a positive number", () => {
    expect(resolveSnap(5, 20)).toBe(5);
    expect(resolveSnap(25, 20)).toBe(25);
  });
});

describe("snapToGridPercent / gridPercentToSnap", () => {
  it("expresses a snap step as a percentage of the grid", () => {
    expect(snapToGridPercent(10, 20)).toBe(50);
    expect(snapToGridPercent(20, 20)).toBe(100);
    expect(snapToGridPercent(40, 20)).toBe(200); // coarser than the grid
    expect(snapToGridPercent(5, 20)).toBe(25);
  });

  it("converts a percentage of the grid back into an absolute step", () => {
    expect(gridPercentToSnap(50, 20)).toBe(10);
    expect(gridPercentToSnap(100, 20)).toBe(20);
    expect(gridPercentToSnap(200, 20)).toBe(40);
  });

  it("clamps the resulting step to at least 1 unit", () => {
    expect(gridPercentToSnap(1, 20)).toBe(1); // 0.2 -> clamped
    expect(gridPercentToSnap(0, 20)).toBe(1);
  });

  it("round-trips common values", () => {
    for (const pct of [25, 50, 100, 200]) {
      expect(snapToGridPercent(gridPercentToSnap(pct, 20), 20)).toBe(pct);
    }
  });

  it("guards against a zero grid", () => {
    expect(snapToGridPercent(10, 0)).toBe(100);
  });
});

describe("emptyConfig", () => {
  it("produces a blank, valid single-floor config", () => {
    const c = emptyConfig("custom:easy-floorplan-card");
    expect(c.type).toBe("custom:easy-floorplan-card");
    expect(c.width).toBe(1000);
    expect(c.height).toBe(600);
    expect(c.grid).toBe(20);
    expect(c.walls).toEqual([]);
    expect(c.openings).toEqual([]);
    expect(c.items).toEqual([]);
    expect(c.trackers).toEqual([]);
  });

  it("backfills nothing about how the plan is laid out", () => {
    // It runs over *every* config the editor is handed, existing plans
    // included, so anything stated here is stated about all of them. The
    // overlay mode in particular: put it here and every plan ever drawn
    // acquires the new default the next time its author opened the editor,
    // which is the shape of issue #192.
    expect(emptyConfig("t").overlayScale).toBeUndefined();
  });
});

describe("newPlanConfig (issue #192)", () => {
  it("states the new default rather than leaving it to be inferred", () => {
    // Canvas units are what a plan wants (#179), so a new plan is created with
    // them — written down, so the choice belongs to that plan.
    expect(newPlanConfig().overlayScale).toBe("plan");
  });

  it("reaches new plans and only new plans", () => {
    // The pair that has to hold: a created plan renders in canvas units, and a
    // config that predates the option renders in the pixels it was drawn in.
    // 1.5.0 had one lever for both and moved everybody.
    expect(normalizeOverlayScale(newPlanConfig().overlayScale)).toBe("plan");
    expect(normalizeOverlayScale(emptyConfig("t").overlayScale)).toBe("fixed");
  });
});

describe("trackerAxisFraction", () => {
  const s: TrackerSensor = { entity: "sensor.x", min: 0, max: 5 };

  it("maps the reading linearly into 0..1 across [min, max]", () => {
    expect(trackerAxisFraction(s, 0)).toBe(0);
    expect(trackerAxisFraction(s, 5)).toBe(1);
    expect(trackerAxisFraction(s, 2.5)).toBe(0.5);
  });

  it("clamps readings outside [min, max] into the unit interval", () => {
    expect(trackerAxisFraction(s, -10)).toBe(0);
    expect(trackerAxisFraction(s, 999)).toBe(1);
  });

  it("respects invert by flipping the fraction", () => {
    expect(trackerAxisFraction({ ...s, invert: true }, 0)).toBe(1);
    expect(trackerAxisFraction({ ...s, invert: true }, 5)).toBe(0);
  });

  it("returns null for missing sensor, missing reading, NaN, or zero span", () => {
    expect(trackerAxisFraction(undefined, 1)).toBeNull();
    expect(trackerAxisFraction(s, null)).toBeNull();
    expect(trackerAxisFraction(s, undefined)).toBeNull();
    expect(trackerAxisFraction(s, NaN)).toBeNull();
    expect(trackerAxisFraction({ entity: "sensor.x", min: 3, max: 3 }, 3)).toBeNull();
  });

  it("supports min greater than max via the negative span", () => {
    const reversed: TrackerSensor = { entity: "sensor.x", min: 5, max: 0 };
    expect(trackerAxisFraction(reversed, 5)).toBe(0);
    expect(trackerAxisFraction(reversed, 0)).toBe(1);
  });
});

describe("trackerPresenceDetected", () => {
  const states = {
    "binary_sensor.occ": { state: "on" },
    "binary_sensor.clear": { state: "off" },
    "binary_sensor.detected": { state: "detected" },
    "binary_sensor.open": { state: "open" },
    "binary_sensor.dead": { state: "unavailable" },
    "binary_sensor.unknown": { state: "unknown" },
  };

  it("returns null when no presence gate is configured (caller treats as ungated)", () => {
    expect(trackerPresenceDetected(states, undefined)).toBeNull();
    expect(trackerPresenceDetected(states, null)).toBeNull();
  });

  it("maps common detected states to true", () => {
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.occ" })).toBe(true);
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.detected" })).toBe(true);
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.open" })).toBe(true);
  });

  it("maps clear / off to false", () => {
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.clear" })).toBe(false);
  });

  it("fails closed on unavailable / unknown / missing entity", () => {
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.dead" })).toBe(false);
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.unknown" })).toBe(false);
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.missing" })).toBe(false);
    expect(trackerPresenceDetected(undefined, { entity: "binary_sensor.occ" })).toBe(false);
  });

  it("honors invert for on/off mapping", () => {
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.occ", invert: true })).toBe(false);
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.clear", invert: true })).toBe(true);
  });

  it("never inverts unavailable / unknown — those always gate the marker off", () => {
    // 'unknown' shouldn't ever resolve to 'detected' just because invert is set —
    // we genuinely don't know whether anyone's there.
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.dead", invert: true })).toBe(false);
    expect(trackerPresenceDetected(states, { entity: "binary_sensor.missing", invert: true })).toBe(false);
  });
});

describe("isSensorOutage", () => {
  it("is true only for the exact unavailable and unknown states", () => {
    expect(isSensorOutage("unavailable")).toBe(true);
    expect(isSensorOutage("unknown")).toBe(true);
    for (const state of ["on", "off", "", "Unavailable", " unknown", "none", undefined, null, 0]) {
      expect(isSensorOutage(state)).toBe(false);
    }
  });
});

describe("makeFloor", () => {
  it("creates a named floor with a unique id and empty element arrays", () => {
    const f = makeFloor("Upstairs");
    expect(f.name).toBe("Upstairs");
    expect(f.id).toMatch(/^floor_/);
    expect(f.walls).toEqual([]);
    expect(f.openings).toEqual([]);
    expect(f.trackers).toEqual([]);
  });

  it("seeds the floor with the provided walls", () => {
    const walls = [{ id: "w1", x1: 0, y1: 0, x2: 10, y2: 0 }];
    expect(makeFloor("F", walls).walls).toBe(walls);
  });

  it("gives each floor a distinct id", () => {
    expect(makeFloor("a").id).not.toBe(makeFloor("b").id);
  });
});

describe("getFloors", () => {
  it("returns the floors when present and non-empty (normalized copies)", () => {
    const floors = [makeFloor("A"), makeFloor("B")];
    const c = { ...emptyConfig("x"), floors } as FloorplanCardConfig;
    expect(getFloors(c)).toStrictEqual(floors);
  });

  it("wraps a legacy flat config into a single implicit floor", () => {
    const c = {
      ...emptyConfig("x"),
      walls: [{ id: "w1", x1: 0, y1: 0, x2: 10, y2: 0 }],
    } as FloorplanCardConfig;
    const floors = getFloors(c);
    expect(floors).toHaveLength(1);
    expect(floors[0].id).toBe("floor_main");
    expect(floors[0].walls).toEqual(c.walls);
  });

  it("wraps legacy top-level areas into the implicit floor", () => {
    const c = {
      ...emptyConfig("x"),
      areas: [{ id: "a1", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] }],
    } as FloorplanCardConfig;
    const [f] = getFloors(c);
    expect(f.areas).toEqual(c.areas);
  });

  it("wraps top-level panels into the implicit floor", () => {
    const c = {
      ...emptyConfig("x"),
      panels: [
        {
          id: "p1",
          x: 100,
          y: 100,
          targetType: "floor",
          metrics: [{ entity: "sensor.temp" }],
        },
      ],
    } as FloorplanCardConfig;
    const [f] = getFloors(c);
    expect(f.panels).toEqual(c.panels);
  });

  it("treats an empty floors array as legacy (wraps flat arrays)", () => {
    const c = { ...emptyConfig("x"), floors: [] } as FloorplanCardConfig;
    expect(getFloors(c)).toHaveLength(1);
  });

  it("backfills element arrays missing from hand-written floors", () => {
    // A minimal hand-written multi-floor config: only walls provided. Every
    // other element array must come back as [] so render paths can map over
    // them without crashing.
    const c = {
      ...emptyConfig("x"),
      floors: [
        {
          id: "f1",
          name: "Hand-written",
          walls: [{ id: "w1", x1: 0, y1: 0, x2: 10, y2: 0 }],
        } as unknown,
      ],
    } as FloorplanCardConfig;
    const [f] = getFloors(c);
    expect(f.walls).toHaveLength(1);
    expect(f.openings).toEqual([]);
    expect(f.items).toEqual([]);
    expect(f.texts).toEqual([]);
    expect(f.furniture).toEqual([]);
    expect(f.trackers).toEqual([]);
    expect(f.areas).toEqual([]);
    expect(f.roofs).toEqual([]);
    expect(f.panels).toEqual([]);
  });

  it("preserves extra floor fields (image, opacity) while backfilling", () => {
    const c = {
      ...emptyConfig("x"),
      floors: [{ id: "f1", name: "F", image: "/local/plan.png", imageOpacity: 0.5 } as unknown],
    } as FloorplanCardConfig;
    const [f] = getFloors(c);
    expect(f.image).toBe("/local/plan.png");
    expect(f.imageOpacity).toBe(0.5);
    expect(f.trackers).toEqual([]);
  });
});

describe("haFloorsOf", () => {
  const hass = {
    floors: {
      up: { floor_id: "up", name: "Upstairs", level: 1 },
      ground: { floor_id: "ground", name: "Ground floor", level: 0 },
      cellar: { floor_id: "cellar", name: "Cellar", level: -1 },
    },
  };

  it("lists HA floors sorted by level then name", () => {
    expect(haFloorsOf(hass).map((f) => f.floor_id)).toEqual(["cellar", "ground", "up"]);
  });

  it("sorts same-level floors by name and tolerates a missing level", () => {
    const h = {
      floors: {
        b: { floor_id: "b", name: "B wing" },
        a: { floor_id: "a", name: "A wing" },
      },
    };
    expect(haFloorsOf(h).map((f) => f.name)).toEqual(["A wing", "B wing"]);
  });

  it("returns [] for hass objects without a floor registry (older HA, dev harness)", () => {
    expect(haFloorsOf({})).toEqual([]);
    expect(haFloorsOf(undefined)).toEqual([]);
    expect(haFloorsOf(null)).toEqual([]);
    expect(haFloorsOf({ floors: "bogus" })).toEqual([]);
  });

  it("drops malformed registry entries", () => {
    expect(haFloorsOf({ floors: { x: { floor_id: "x" }, ok: { floor_id: "ok", name: "Ok" } } })).toEqual([
      { floor_id: "ok", name: "Ok" },
    ]);
  });
});

describe("haAreasOf", () => {
  it("lists HA areas sorted by name", () => {
    const hass = {
      areas: {
        kitchen: { area_id: "kitchen", name: "Kitchen" },
        bedroom: { area_id: "bedroom", name: "Bedroom" },
      },
    };
    expect(haAreasOf(hass).map((a) => a.area_id)).toEqual(["bedroom", "kitchen"]);
  });

  it("returns [] for hass objects without an area registry (older HA, dev harness)", () => {
    expect(haAreasOf({})).toEqual([]);
    expect(haAreasOf(undefined)).toEqual([]);
    expect(haAreasOf(null)).toEqual([]);
    expect(haAreasOf({ areas: "bogus" })).toEqual([]);
  });

  it("drops malformed registry entries", () => {
    expect(
      haAreasOf({ areas: { x: { area_id: "x" }, ok: { area_id: "ok", name: "Ok" } } })
    ).toEqual([{ area_id: "ok", name: "Ok" }]);
  });
});

describe("matchHaAreaByName", () => {
  const areas = [
    { area_id: "bedroom", name: "Bedroom" },
    { area_id: "living_room", name: "Living Room" },
  ];

  it("matches an exact name", () => {
    expect(matchHaAreaByName(areas, "Living Room")?.area_id).toBe("living_room");
  });

  it("matches case-insensitively and tolerates stray whitespace", () => {
    expect(matchHaAreaByName(areas, "living room")?.area_id).toBe("living_room");
    expect(matchHaAreaByName(areas, "  LIVING   ROOM ")?.area_id).toBe("living_room");
  });

  it("returns undefined for a free-text name that matches nothing", () => {
    expect(matchHaAreaByName(areas, "Lounge")).toBeUndefined();
  });

  it("returns undefined for empty/whitespace-only input", () => {
    expect(matchHaAreaByName(areas, "")).toBeUndefined();
    expect(matchHaAreaByName(areas, "   ")).toBeUndefined();
    expect(matchHaAreaByName(areas, undefined)).toBeUndefined();
  });

  it("returns undefined when there are no HA areas at all", () => {
    expect(matchHaAreaByName([], "Living Room")).toBeUndefined();
  });

  it("prefers the exact-case area when two names differ only by case", () => {
    const dupes = [
      { area_id: "lower", name: "office" },
      { area_id: "title", name: "Office" },
    ];
    expect(matchHaAreaByName(dupes, "Office")?.area_id).toBe("title");
    expect(matchHaAreaByName(dupes, "office")?.area_id).toBe("lower");
  });

  it("picks the first of two identically named areas (names can't disambiguate)", () => {
    const dupes = [
      { area_id: "bath_up", name: "Bathroom" },
      { area_id: "bath_down", name: "Bathroom" },
    ];
    expect(matchHaAreaByName(dupes, "Bathroom")?.area_id).toBe("bath_up");
  });
});

describe("areaNamePatch", () => {
  const areas = [
    { area_id: "bedroom", name: "Bedroom" },
    { area_id: "living_room", name: "Living Room" },
  ];

  it("links (and canonicalizes) when the new name matches an HA area", () => {
    expect(areaNamePatch({ name: "living room" }, areas)).toEqual({
      name: "Living Room",
      haArea: "living_room",
    });
  });

  it("clears the link for a free-text name", () => {
    expect(areaNamePatch({ name: "Lounge" }, areas)).toEqual({
      name: "Lounge",
      haArea: undefined,
    });
  });

  it("drops an emptied name entirely (and its link)", () => {
    expect(areaNamePatch({ name: "  " }, areas)).toEqual({ name: undefined, haArea: undefined });
  });

  it("passes through patches that don't touch the name", () => {
    const patch = { showName: false, opacity: 0.4 };
    expect(areaNamePatch(patch, areas)).toBe(patch);
  });

  it("preserves other keys in a patch that does touch the name", () => {
    expect(areaNamePatch({ name: "Bedroom", showName: false }, areas)).toEqual({
      name: "Bedroom",
      haArea: "bedroom",
      showName: false,
    });
  });
});

describe("entityHaAreaId / entityIdsInHaArea", () => {
  const hass = {
    entities: {
      // Entity-level override wins over its device's area.
      "light.override": { device_id: "dev1", area_id: "office" },
      // No override -> falls back to the device's area.
      "light.by_device": { device_id: "dev1" },
      // Device with no area, no entity override -> unresolved.
      "light.orphan_device": { device_id: "dev2" },
      // No device_id at all -> unresolved.
      "light.no_device": {},
    },
    devices: {
      dev1: { area_id: "living_room" },
      dev2: {},
    },
  };

  it("prefers the entity's own area_id override", () => {
    expect(entityHaAreaId(hass, "light.override")).toBe("office");
  });

  it("falls back to the device's area when the entity has no override", () => {
    expect(entityHaAreaId(hass, "light.by_device")).toBe("living_room");
  });

  it("returns undefined when neither the entity nor its device has an area", () => {
    expect(entityHaAreaId(hass, "light.orphan_device")).toBeUndefined();
    expect(entityHaAreaId(hass, "light.no_device")).toBeUndefined();
  });

  it("returns undefined for an entity with no registry entry at all", () => {
    expect(entityHaAreaId(hass, "light.missing")).toBeUndefined();
    expect(entityHaAreaId(undefined, "light.missing")).toBeUndefined();
  });

  it("entityIdsInHaArea collects every entity resolving to that area", () => {
    expect(entityIdsInHaArea(hass, "living_room")).toEqual(["light.by_device"]);
    expect(entityIdsInHaArea(hass, "office")).toEqual(["light.override"]);
    expect(entityIdsInHaArea(hass, "nonexistent")).toEqual([]);
  });

  it("entityIdsInHaArea returns [] without an entity registry", () => {
    expect(entityIdsInHaArea({}, "living_room")).toEqual([]);
    expect(entityIdsInHaArea(undefined, "living_room")).toEqual([]);
  });
});

describe("areaFiltersEntities", () => {
  it("filters by default once an HA area is linked", () => {
    expect(areaFiltersEntities({ haArea: "living_room" })).toBe(true);
  });

  it("respects an explicit filterEntities: false", () => {
    expect(areaFiltersEntities({ haArea: "living_room", filterEntities: false })).toBe(false);
  });

  it("an explicit filterEntities: true has no effect without a linked haArea", () => {
    expect(areaFiltersEntities({ filterEntities: true })).toBe(false);
  });

  it("returns false for an unlinked area or undefined", () => {
    expect(areaFiltersEntities({})).toBe(false);
    expect(areaFiltersEntities(undefined)).toBe(false);
  });
});

describe("uid", () => {
  it("prefixes the id and stays unique", () => {
    expect(uid("wall")).toMatch(/^wall_/);
    expect(uid("x")).not.toBe(uid("x"));
  });
});

describe("configsEqual", () => {
  it("treats missing key and undefined value as equal", () => {
    expect(configsEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
  });

  it("compares nested arrays/objects structurally", () => {
    expect(configsEqual({ f: [{ x: 1 }] }, { f: [{ x: 1 }] })).toBe(true);
    expect(configsEqual({ f: [{ x: 1 }] }, { f: [{ x: 2 }] })).toBe(false);
  });

  it("detects added/removed keys and length changes", () => {
    expect(configsEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(configsEqual({ f: [1] }, { f: [1, 2] })).toBe(false);
  });

  it("handles primitives and nulls", () => {
    expect(configsEqual(1, 1)).toBe(true);
    expect(configsEqual(null, null)).toBe(true);
    expect(configsEqual(null, {})).toBe(false);
    expect(configsEqual("a", "b")).toBe(false);
  });
});

describe("floor id repair via getFloors (issue #66)", () => {
  const floor = (id: string | undefined, name: string) =>
    ({ id, name, walls: [], openings: [], items: [], texts: [], furniture: [], trackers: [] });
  const cfg = (floors: unknown[]) =>
    ({ type: "t", width: 1000, height: 600, floors }) as unknown as FloorplanCardConfig;

  it("leaves well-formed ids untouched (same order, same values)", () => {
    const out = getFloors(cfg([floor("a", "A"), floor("b", "B")]));
    expect(out.map((f) => f.id)).toEqual(["a", "b"]);
  });

  it("backfills missing ids deterministically by position", () => {
    const out = getFloors(cfg([floor(undefined, "A"), floor(undefined, "B")]));
    expect(out.map((f) => f.id)).toEqual(["floor_1", "floor_2"]);
    // Stable: a second call yields the same ids, so lookups don't churn.
    const again = getFloors(cfg([floor(undefined, "A"), floor(undefined, "B")]));
    expect(again.map((f) => f.id)).toEqual(["floor_1", "floor_2"]);
  });

  it("de-duplicates copy-pasted ids, keeping the first occurrence", () => {
    const out = getFloors(cfg([floor("a", "One"), floor("a", "Two"), floor("a", "Three")]));
    expect(out[0]!.id).toBe("a");
    expect(new Set(out.map((f) => f.id)).size).toBe(3);
    // Names stay with their floors — only the colliding ids change.
    expect(out.map((f) => f.name)).toEqual(["One", "Two", "Three"]);
  });
});

describe("moveFloor (issue #66)", () => {
  const floors = [
    makeFloor("Basement"),
    makeFloor("Ground"),
    makeFloor("Roof"),
  ].map((f, i) => ({ ...f, id: `f${i}` }));

  it("moves a floor one step and leaves the input untouched", () => {
    const up = moveFloor(floors, "f2", -1)!;
    expect(up.map((f) => f.id)).toEqual(["f0", "f2", "f1"]);
    const down = moveFloor(floors, "f0", 1)!;
    expect(down.map((f) => f.id)).toEqual(["f1", "f0", "f2"]);
    expect(floors.map((f) => f.id)).toEqual(["f0", "f1", "f2"]);
  });

  it("returns null at the ends and for unknown ids", () => {
    expect(moveFloor(floors, "f0", -1)).toBeNull();
    expect(moveFloor(floors, "f2", 1)).toBeNull();
    expect(moveFloor(floors, "missing", 1)).toBeNull();
    expect(moveFloor([], "f0", 1)).toBeNull();
  });
});

describe("getFloorRoofs", () => {
  it("returns dedicated floor.roofs when present", () => {
    const r: Roof = {
      id: "r1",
      type: "gable",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
      height: 40,
    };
    const f = { ...makeFloor("Main"), roofs: [r] };
    expect(getFloorRoofs(f)).toEqual([r]);
  });

  it("returns an empty array when floor.roofs is empty or unset", () => {
    const f = makeFloor("Main");
    expect(getFloorRoofs(f)).toEqual([]);
    expect(getFloorRoofs({ ...f, roofs: undefined })).toEqual([]);
  });
});

describe("resolveFloorLevel", () => {
  it("prioritizes explicit level on the floor", () => {
    const f = { ...makeFloor("Basement"), level: -1 };
    expect(resolveFloorLevel(f, [f])).toBe(-1);
    const g = { ...makeFloor("Ground"), level: 0 };
    expect(resolveFloorLevel(g, [g])).toBe(0);
    const u = { ...makeFloor("Upper"), level: 2 };
    expect(resolveFloorLevel(u, [u])).toBe(2);
  });

  it("falls back to Home Assistant registry floor level", () => {
    const f = { ...makeFloor("First"), haFloor: "floor_1" };
    const hass = {
      floors: {
        floor_1: { floor_id: "floor_1", name: "First Floor", level: 1 },
      },
    };
    expect(resolveFloorLevel(f, [f], hass)).toBe(1);
  });

  it("falls back to index among indoor floors when haFloor has no registry match", () => {
    const f0 = { ...makeFloor("First"), haFloor: "custom_floor" };
    const f1 = { ...makeFloor("Second"), haFloor: "2" };
    expect(resolveFloorLevel(f0, [f0, f1])).toBe(0);
    expect(resolveFloorLevel(f1, [f0, f1])).toBe(1);
  });

  it("falls back to index among indoor floors", () => {
    const f0 = { ...makeFloor("Ground") };
    const outdoor = { ...makeFloor("Garden"), isOutdoor: true };
    const f1 = { ...makeFloor("Upper") };
    const all = [f0, outdoor, f1];

    expect(resolveFloorLevel(f0, all)).toBe(0);
    expect(resolveFloorLevel(f1, all)).toBe(1);
  });
});
