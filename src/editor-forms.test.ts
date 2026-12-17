import { describe, it, expect } from "vitest";
it("edits badge mounting height without changing its plan position", () => {
  const form = itemBadgeForm({ id: "lamp", entity: "light.lamp", kind: "light", x: 20, y: 30, elevation: { from: 80 } });
  expect(form.data.elevationFrom).toBe(80);
  expect(form.toPatch!({ elevationFrom: 130 })).toEqual({ elevation: { from: 130 } });
  expect(form.toPatch!({ elevationFrom: 0 })).toEqual({ elevation: { from: 0 } });
  for (const value of ["", -1, Infinity, NaN, 10001]) {
    expect(form.toPatch!({ elevationFrom: value })).toEqual({ elevation: { from: undefined } });
  }
});
import {
  isLiveField,
  diffFormValue,
  normalizeFormPatch,
  openingForm,
  formSlice,
  itemEntityForm,
  itemIdentityForm,
  itemShowStateForm,
  itemLabelForm,
  itemBadgeForm,
  itemEffectsForm,
  itemBehaviourForm,
  textForm,
  furnitureForm,
  trackerForm,
  wallForm,
  projectForm,
  projectDisplayForm,
  projectPressForm,
  projectSkinForm,
  projectRoomTintsForm,
  projectSunForm,
  projectReliefForm,
  projectDeadSpaceForm,
  floorImageForm,
  areaForm,
  areaNameForm,
  itemGroup7aForm,
  roofForm,
  defaultRoofHeight,
} from "./editor-forms";
import { itemHasLabel } from "./render";
import type { FormField } from "./editor-forms";
import type { Area, FloorText, Opening, FloorItem, Floor, Furniture, Tracker, FloorplanCardConfig, Roof } from "./types";
import {
  DEFAULT_GLOW_RADIUS,
  DEFAULT_STRIP_LENGTH,
  DEFAULT_PRESS_EFFECT,
  MAX_AREA_ZOOM_FIT,
  DEFAULT_ZOOMED_OVERLAY_SCALE,
} from "./types";
import { DEFAULT_SKIN, SKINS, MAX_SKIN_WALL_WIDTH } from "./skins";
import { DEFAULT_SUN_BEARING, SUN_REACH } from "./render";
import { MAX_WALL_HEIGHT } from "./projection";

const fields: FormField[] = [
  { name: "name", label: "Name", selector: { text: {} } },
  { name: "text", label: "Text", required: true, selector: { text: {} } },
  { name: "size", label: "Size", selector: { number: { min: 16, max: 160, mode: "slider" } } },
  { name: "length", label: "Length", required: true, selector: { number: { min: 1, mode: "box" } } },
  { name: "angle", label: "Angle", selector: { number: { min: 0, max: 360, mode: "slider" } } },
  { name: "display", label: "Display", selector: { select: { options: [] } } },
  { name: "showIcon", label: "Show icon", selector: { boolean: {} } },
  { name: "icon", label: "Icon", selector: { icon: {} } },
  { name: "entity", label: "Entity", selector: { entity: {} } },
];
const f = (n: string) => fields.find((x) => x.name === n)!;

describe("isLiveField", () => {
  it("marks text and number selectors live, others discrete", () => {
    expect(isLiveField(f("name"))).toBe(true);
    expect(isLiveField(f("size"))).toBe(true);
    expect(isLiveField(f("display"))).toBe(false);
    expect(isLiveField(f("showIcon"))).toBe(false);
    expect(isLiveField(f("entity"))).toBe(false);
    expect(isLiveField(f("icon"))).toBe(false);
  });
});

describe("diffFormValue", () => {
  it("returns only schema keys whose value identity changed", () => {
    const prev = { name: "a", size: 20, id: "x" };
    const next = { name: "b", size: 20, id: "y" };
    expect(diffFormValue(prev, next, fields)).toEqual({ name: "b" });
  });

  it("empty diff for identical payloads", () => {
    const data = { name: "a", size: 20 };
    expect(Object.keys(diffFormValue(data, { ...data }, fields)).length).toBe(0);
  });
});

describe("normalizeFormPatch", () => {
  it("maps empty optional strings to undefined, keeps required ones", () => {
    const out = normalizeFormPatch({ name: "" }, fields);
    expect("name" in out).toBe(true);
    expect(out.name).toBeUndefined();
    expect(normalizeFormPatch({ text: "" }, fields).text).toBe("");
    const icon = normalizeFormPatch({ icon: "" }, fields);
    expect("icon" in icon).toBe(true);
    expect(icon.icon).toBeUndefined();
  });

  it("drops invalid required numbers (keep-old), passes undefined optionals through", () => {
    expect("length" in normalizeFormPatch({ length: undefined }, fields)).toBe(false);
    expect("length" in normalizeFormPatch({ length: Number.NaN }, fields)).toBe(false);
    const out = normalizeFormPatch({ size: undefined }, fields);
    expect("size" in out).toBe(true);
    expect(out.size).toBeUndefined();
  });

  it("clamps numbers to the selector range and wraps angle", () => {
    expect(normalizeFormPatch({ length: 0 }, fields).length).toBe(1);
    expect(normalizeFormPatch({ size: 999 }, fields).size).toBe(160);
    expect(normalizeFormPatch({ angle: 360 }, fields).angle).toBe(0);
    expect(normalizeFormPatch({ angle: -30 }, fields).angle).toBe(330);
  });

  it("keeps a full turn as 360 on badge and text angles (issue #387)", () => {
    // 360 turns the badge or text with a rotated display; 0 keeps it upright,
    // so the slider's end stop must not save as 0.
    const item = { id: "i", entity: "light.a", kind: "light", x: 0, y: 0 } as FloorItem;
    const text = { id: "t", x: 0, y: 0, text: "hi" } as FloorText;
    for (const spec of [itemBadgeForm(item), textForm(text)]) {
      expect(normalizeFormPatch({ angle: 360 }, spec.fields).angle).toBe(360);
      expect(normalizeFormPatch({ angle: 0 }, spec.fields).angle).toBe(0);
      expect(normalizeFormPatch({ angle: 370 }, spec.fields).angle).toBe(10);
    }
    // Elsewhere 360 and 0 look the same, so a full turn still wraps.
    const door = { id: "o", type: "door", x: 0, y: 0, length: 90, angle: 0 } as Opening;
    expect(normalizeFormPatch({ angle: 360 }, openingForm(door).fields).angle).toBe(0);
  });

  it("parses numeric strings from plain-input fallbacks", () => {
    expect(normalizeFormPatch({ length: "42" }, fields).length).toBe(42);
  });

  it("coerces booleans", () => {
    expect(normalizeFormPatch({ showIcon: undefined }, fields).showIcon).toBe(false);
    expect(normalizeFormPatch({ showIcon: true }, fields).showIcon).toBe(true);
  });

  it("ignores keys not in the schema", () => {
    expect("id" in normalizeFormPatch({ id: "z" }, fields)).toBe(false);
  });
});

const door = { id: "o1", type: "door", x: 0, y: 0, length: 90, angle: 0 } as Opening;

describe("openingForm", () => {
  it("swing door shows hinge + opens, no slide fields", () => {
    const names = openingForm(door).fields.map((x) => x.name);
    expect(names).toContain("hinge");
    expect(names).toContain("opens");
    expect(names).not.toContain("style");
    expect(names).not.toContain("slide");
  });

  it("offers Fixed on a window and not on a door (issue #218)", () => {
    // A door that cannot open is a wall; offering it would only invite one.
    const optsOf = (o: Opening) => {
      const f = openingForm(o).fields.find((x) => x.name === "motion")!;
      return (f.selector as { select: { options: { value: string }[] } }).select.options.map(
        (x) => x.value,
      );
    };
    expect(optsOf({ ...door, type: "window" } as Opening)).toContain("fixed");
    expect(optsOf(door)).not.toContain("fixed");
  });

  it("asks for the sash's share only where there is a leftover pane (issue #218)", () => {
    const win = { ...door, type: "window" } as Opening;
    const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);
    expect(names({ ...win, sash: "single" } as Opening)).toContain("sashSpan");
    // A double already splits the frame between its two leaves.
    expect(names({ ...win, sash: "double" } as Opening)).not.toContain("sashSpan");
    // Sliders, roll-ups and a fixed pane have nothing that swings.
    expect(names({ ...win, motion: "slide" } as Opening)).not.toContain("sashSpan");
    expect(names({ ...win, motion: "fixed" } as Opening)).not.toContain("sashSpan");
  });

  it("asks for a sill on a window, and nowhere else", () => {
    const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);
    expect(names({ ...door, type: "window" } as Opening)).toContain("sill");
    expect(names(door)).not.toContain("sill");
    expect(names({ ...door, type: "passage" } as Opening)).not.toContain("sill");
    expect(names({ ...door, type: "skylight" } as Opening)).not.toContain("sill");
  });

  it("keeps the default sill out of the YAML and 0 in it", () => {
    const form = openingForm({ ...door, type: "window" } as Opening);
    expect(form.data.sill).toBe(0.35);
    expect(form.toPatch({ sill: 0.35 })).toEqual({ sill: undefined });
    expect(form.toPatch({ sill: 0 })).toEqual({ sill: 0 });
    expect(form.toPatch({ sill: 0.6 })).toEqual({ sill: 0.6 });
    expect(openingForm({ ...door, type: "window", sill: 0 } as Opening).data.sill).toBe(0);
  });

  it("drops the sill when a window becomes something that has none", () => {
    const form = openingForm({ ...door, type: "window", sill: 0 } as Opening);
    expect(form.toPatch({ type: "door" })).toMatchObject({ type: "door", sill: undefined });
    expect(form.toPatch({ type: "skylight" })).toMatchObject({ sill: undefined });
    expect(form.toPatch({ type: "passage" })).toMatchObject({ sill: undefined });
  });

  it.each(["door", "passage", "skylight"] as const)("drops a hand-written sill when a %s becomes a window", (type) => {
    const form = openingForm({ ...door, type, sill: 0.6 } as Opening);
    expect(form.toPatch({ type: "window" })).toMatchObject({ type: "window", sill: undefined });
  });

  it("keeps the sill when a window stays a window", () => {
    const form = openingForm({ ...door, type: "window", sill: 0.6 } as Opening);
    expect(form.toPatch({ type: "window" })).not.toHaveProperty("sill");
  });

  it("names the field for the opening it is on (review of #218)", () => {
    // Offered on doors as well — a sidelight door is ordinary — but a door's
    // remainder is a panel, not glass, so the wording has to follow the type.
    const win = openingForm({ ...door, type: "window", sash: "single" } as Opening);
    const dr = openingForm({ ...door, sash: "single" } as Opening);
    const f = (spec: ReturnType<typeof openingForm>) =>
      spec.fields.find((x) => x.name === "sashSpan")!;
    expect(f(win).label).toBe("Sash width");
    expect(f(win).helper).toContain("glass");
    expect(f(dr).label).toBe("Leaf width");
    expect(f(dr).helper).toContain("panel");
    expect(f(dr).helper).not.toContain("glass");
  });

  it("keeps a full-width sash and a swing motion out of the YAML (issue #218)", () => {
    const form = openingForm({ ...door, type: "window", sash: "single" } as Opening);
    expect(form.toPatch({ sashSpan: 1 })).toEqual({ sashSpan: undefined });
    expect(form.toPatch({ sashSpan: 0.4 })).toEqual({ sashSpan: 0.4 });
  });

  it("drops the sash's share when the opening stops swinging (issue #218)", () => {
    const win = { ...door, type: "window", sash: "single", sashSpan: 0.4 } as Opening;
    const form = openingForm(win);
    expect(form.toPatch({ motion: "fixed" })).toMatchObject({
      motion: "fixed",
      sashSpan: undefined,
    });
    expect(form.toPatch({ motion: "slide" })).toMatchObject({ sashSpan: undefined });
    // A patch says only what changes, so "cleared" is the key present and
    // undefined — while *absent* means the sash keeps the width it had. Still
    // swinging is the second of those, and asserting it loosely would not
    // tell the two apart.
    expect("sashSpan" in form.toPatch({ motion: "swing" })).toBe(false);
    // And a second sash leaves no remainder to describe.
    const twoSash = form.toPatch({ sash: "double" });
    expect("sashSpan" in twoSash).toBe(true);
    expect(twoSash.sashSpan).toBeUndefined();
  });

  it("sliding opening shows slide + style, hides hinge; biparting hides slide", () => {
    const slide = openingForm({ ...door, motion: "slide" } as Opening).fields.map((x) => x.name);
    expect(slide).toContain("slide");
    expect(slide).toContain("style");
    expect(slide).not.toContain("hinge");
    expect(slide).not.toContain("opens");
    const bi = openingForm({ ...door, motion: "slide", sliderStyle: "biparting" } as Opening);
    expect(bi.fields.map((x) => x.name)).not.toContain("slide");
  });

  it("names the roll-up motion after the door, not the shutter it isn't", () => {
    // "Roll up (garage / shutter)" read as the place to set up an external
    // shutter, which is the Shutter field further down and works on any motion.
    const motionField = openingForm(door).fields.find((x) => x.name === "motion")!;
    const labels = (
      motionField.selector as { select: { options: { label: string; value: string }[] } }
    ).select.options.map((o) => o.label);
    expect(labels).toEqual(["Swing", "Slide", "Roll up (garage)"]);
  });

  it("roll-up opening hides swing and slide fields (issue #45)", () => {
    const motionField = openingForm(door).fields.find((x) => x.name === "motion")!;
    const opts = (motionField.selector as { select: { options: { value: string }[] } }).select
      .options.map((o) => o.value);
    expect(opts).toEqual(["swing", "slide", "roll"]);
    const roll = openingForm({ ...door, motion: "roll" } as Opening).fields.map((x) => x.name);
    expect(roll).not.toContain("hinge");
    expect(roll).not.toContain("opens");
    expect(roll).not.toContain("slide");
    expect(roll).not.toContain("style");
    expect(openingForm(door).toPatch({ motion: "roll" })).toEqual({
      motion: "roll",
      sliderStyle: undefined,
    });
  });

  it("invert is offered whether or not an entity is bound; the picker takes contacts, covers and locks", () => {
    // Unbound, invert flips the type default (openingDefaultOpen) instead of
    // a sensor reading — still worth offering, so it carries its own helper
    // explaining what it does with nothing bound.
    const unbound = openingForm(door).fields.find((x) => x.name === "invert")!;
    expect(unbound).toBeDefined();
    expect(unbound.helper).toContain("No sensor bound");
    const bound = openingForm({ ...door, entity: "cover.x" } as Opening);
    expect(bound.fields.map((x) => x.name)).toContain("invert");
    expect(bound.fields.find((x) => x.name === "invert")!.helper).toBeUndefined();
    const entity = bound.fields.find((x) => x.name === "entity")!;
    // `lock` joined with issue #176 — a door with a smart lock and no contact.
    expect(entity.selector).toEqual({
      entity: { filter: [{ domain: ["binary_sensor", "cover", "lock"] }] },
    });
    // …and the helper says so, because nothing else would: a lock is neither
    // a contact nor a cover and its states look nothing like open/closed.
    expect(entity.helper).toContain("lock");
  });

  it("maps view-model patches back to config shape", () => {
    const form = openingForm(door);
    expect(form.toPatch({ motion: "swing" })).toEqual({ motion: undefined, sliderStyle: undefined });
    expect(form.toPatch({ motion: "slide" })).toEqual({ motion: "slide" });
    expect(form.toPatch({ hinge: "right" })).toEqual({ flipH: true });
    expect(form.toPatch({ hinge: "left" })).toEqual({ flipH: undefined });
    expect(form.toPatch({ opens: "other" })).toEqual({ flipV: true });
    expect(form.toPatch({ slide: "left" })).toEqual({ flipH: undefined });
    expect(form.toPatch({ style: "single" })).toEqual({ sliderStyle: undefined });
    expect(form.toPatch({ style: "bypass" })).toEqual({ sliderStyle: "bypass" });
    expect(form.toPatch({ invert: false })).toEqual({ invert: undefined });
    expect(form.toPatch({ invert: true })).toEqual({ invert: true });
    expect(form.toPatch({ entity: undefined })).toEqual({ entity: undefined });
    expect(form.toPatch({ length: 50, angle: 10 })).toEqual({ length: 50, angle: 10 });
  });

  it("exposes derived view-model values in data", () => {
    const d = openingForm({ ...door, flipH: true } as Opening).data;
    expect(d.motion).toBe("swing");
    expect(d.hinge).toBe("right");
    expect(d.opens).toBe("this");
    expect(d.style).toBe("single");
  });
});

describe("openingForm — two-panel sliders (issue #145)", () => {
  const slider = (extra: Partial<Opening> = {}) =>
    ({ ...door, motion: "slide", ...extra }) as Opening;
  const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);
  // Every style with a second moving panel for `secondaryEntity` to drive.
  const TWO_PANEL = ["biparting", "biparting-bypass", "converging"] as const;

  it("offers every slider style", () => {
    const styleField = openingForm(slider()).fields.find((x) => x.name === "style")!;
    const opts = (styleField.selector as { select: { options: { value: string }[] } }).select
      .options.map((o) => o.value);
    expect(opts).toEqual(["single", "bypass", "biparting", "biparting-bypass", "converging"]);
  });

  it("hides the slide direction for each of them — both panels move", () => {
    for (const sliderStyle of TWO_PANEL) {
      expect(names(slider({ sliderStyle }))).not.toContain("slide");
    }
    expect(names(slider({ sliderStyle: "bypass" }))).toContain("slide");
  });

  it("offers a second panel entity only on a bound two-panel slider", () => {
    // Nothing to bind without a first entity, or with only one moving panel.
    expect(names(slider({ sliderStyle: "biparting" }))).not.toContain("secondaryEntity");
    expect(names(slider({ sliderStyle: "bypass", entity: "binary_sensor.a" })))
      .not.toContain("secondaryEntity");
    expect(names({ ...door, entity: "binary_sensor.a" } as Opening))
      .not.toContain("secondaryEntity");
    for (const sliderStyle of TWO_PANEL) {
      const bound = openingForm(slider({ sliderStyle, entity: "binary_sensor.a" }));
      expect(bound.fields.map((x) => x.name)).toContain("secondaryEntity");
      const field = bound.fields.find((x) => x.name === "secondaryEntity")!;
      // Same pickers as the first leaf: a contact, a cover or a lock per leaf.
      expect(field.selector).toEqual({
        entity: { filter: [{ domain: ["binary_sensor", "cover", "lock"] }] },
      });
    }
  });

  it("carries the bound second entity in data", () => {
    const d = openingForm(
      slider({ sliderStyle: "biparting", entity: "binary_sensor.a", secondaryEntity: "binary_sensor.b" })
    ).data;
    expect(d.secondaryEntity).toBe("binary_sensor.b");
    expect(openingForm(slider({ sliderStyle: "biparting" })).data.secondaryEntity).toBe("");
  });

  it("drops the second entity when the opening stops having two panels", () => {
    const form = openingForm(
      slider({ sliderStyle: "biparting", entity: "binary_sensor.a", secondaryEntity: "binary_sensor.b" })
    );
    // Leaving biparting, or leaving sliding altogether, strips the now-dead
    // binding — the same rule that already drops sliderStyle.
    expect(form.toPatch({ style: "single" }).secondaryEntity).toBeUndefined();
    expect(form.toPatch({ style: "bypass" }).secondaryEntity).toBeUndefined();
    expect(form.toPatch({ motion: "swing" }).secondaryEntity).toBeUndefined();
    expect(form.toPatch({ motion: "roll" }).secondaryEntity).toBeUndefined();
    // Switching between two-panel styles keeps it: they all have a second leaf.
    for (const sliderStyle of TWO_PANEL) {
      expect(form.toPatch({ style: sliderStyle })).toEqual({ sliderStyle });
    }
    expect(form.toPatch({ secondaryEntity: "binary_sensor.c" })).toEqual({
      secondaryEntity: "binary_sensor.c",
    });
  });
});

describe("openingForm — a hinged double's second leaf (issue #159)", () => {
  const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);
  const bound = { entity: "binary_sensor.a" };
  // The two shapes with two hinged leaves, each by its own type's default.
  const casement = { ...door, type: "window", ...bound } as Opening;
  const doubleDoor = { ...door, sash: "double", ...bound } as Opening;

  it("offers the second leaf on a bound hinged double", () => {
    expect(names(casement)).toContain("secondaryEntity");
    expect(names(doubleDoor)).toContain("secondaryEntity");
  });

  it("does not offer it where there is only one leaf", () => {
    expect(names({ ...door, ...bound } as Opening)).not.toContain("secondaryEntity");
    expect(names({ ...casement, sash: "single" } as Opening)).not.toContain("secondaryEntity");
    // A roll-up curtain is one piece, whatever sash is left lying on it.
    expect(names({ ...casement, motion: "roll" } as Opening)).not.toContain("secondaryEntity");
  });

  it("waits for the first leaf to be bound, as the slider does", () => {
    expect(names({ ...door, type: "window" } as Opening)).not.toContain("secondaryEntity");
  });

  it("talks about leaves, not panels — a sash is not a panel", () => {
    const field = openingForm(casement).fields.find((x) => x.name === "secondaryEntity")!;
    expect(field.label).toBe("Second leaf");
    expect(field.helper).toContain("other leaf");
    expect(openingForm(casement).fields.find((x) => x.name === "entity")!.helper).toContain(
      "first leaf"
    );
  });

  it("drops the second entity when the double becomes a single", () => {
    const form = openingForm({ ...casement, secondaryEntity: "binary_sensor.b" } as Opening);
    expect(form.toPatch({ sash: "single" }).secondaryEntity).toBeUndefined();
    // …and keeps it while there are still two.
    expect("secondaryEntity" in form.toPatch({ sash: "double" })).toBe(false);
    // Rolling up leaves one curtain, so the binding goes with it.
    expect(form.toPatch({ motion: "roll" }).secondaryEntity).toBeUndefined();
  });

  it("carries the binding across a change that keeps two leaves", () => {
    // A two-sensor biparting slider turned into a casement pair keeps both
    // contacts — the point of asking the *result*, not the motion.
    const form = openingForm({
      ...door,
      type: "window",
      motion: "slide",
      sliderStyle: "biparting",
      entity: "binary_sensor.a",
      secondaryEntity: "binary_sensor.b",
    } as Opening);
    expect("secondaryEntity" in form.toPatch({ motion: "swing" })).toBe(false);
    // A door has one leaf by default, so the same switch does drop it there.
    const doorForm = openingForm({
      ...door,
      motion: "slide",
      sliderStyle: "biparting",
      entity: "binary_sensor.a",
      secondaryEntity: "binary_sensor.b",
    } as Opening);
    expect(doorForm.toPatch({ motion: "swing" }).secondaryEntity).toBeUndefined();
  });
});

describe("openingForm — a hinged shutter's second panel (issue #159)", () => {
  const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);
  const hinged = {
    ...door,
    shutterEntity: "binary_sensor.persiana",
    shutterStyle: "swing",
  } as Opening;

  it("offers it for a hinged shutter only", () => {
    expect(names(hinged)).toContain("shutterSecondaryEntity");
    expect(names({ ...hinged, shutterStyle: "roll" } as Opening)).not.toContain(
      "shutterSecondaryEntity"
    );
    expect(names(door)).not.toContain("shutterSecondaryEntity");
  });

  it("is its own key, not the opening's second leaf", () => {
    // A double casement behind a pair of shutters has four leaves; both
    // fields appear at once and neither stands in for the other.
    const both = { ...hinged, type: "window", entity: "binary_sensor.win" } as Opening;
    expect(names(both)).toContain("secondaryEntity");
    expect(names(both)).toContain("shutterSecondaryEntity");
  });

  it("carries the binding in data", () => {
    expect(openingForm(hinged).data.shutterSecondaryEntity).toBe("");
    expect(
      openingForm({ ...hinged, shutterSecondaryEntity: "binary_sensor.b" } as Opening).data
        .shutterSecondaryEntity
    ).toBe("binary_sensor.b");
  });

  it("drops it with the shutter, and when the shutter starts rolling", () => {
    const form = openingForm({
      ...hinged,
      shutterSecondaryEntity: "binary_sensor.b",
    } as Opening);
    expect(form.toPatch({ shutterEntity: "" }).shutterSecondaryEntity).toBeUndefined();
    expect(form.toPatch({ shutterStyle: "roll" }).shutterSecondaryEntity).toBeUndefined();
    // Staying hinged keeps it.
    expect("shutterSecondaryEntity" in form.toPatch({ shutterStyle: "swing" })).toBe(false);
  });
});

describe("itemForm", () => {
  const item = { id: "i", entity: "light.a", kind: "light", x: 0, y: 0 } as FloorItem;
  // What a real light publishes, including while it is off. The effects group
  // is offered from this, not from the entity's domain.
  const bulb = { state: "off", attributes: { supported_color_modes: ["onoff"] } };

  // The device panel is seven groups now rather than one form, but almost
  // every question below is about the panel as a whole — "is this control
  // offered", "what does it open on". These two view it that way, so the tests
  // keep asking what they always asked and stay indifferent to which group a
  // control ended up in.
  const groups = (
    it: FloorItem,
    deviceClass?: string,
    badgeSource?: Parameters<typeof itemBadgeForm>[1],
    entity?: Parameters<typeof itemEffectsForm>[2]
  ) =>
    [
      itemIdentityForm(it),
      itemEntityForm(it),
      itemShowStateForm(it),
      itemHasLabel(it) ? itemLabelForm(it) : undefined,
      itemBadgeForm(it, badgeSource),
      itemEffectsForm(it, deviceClass, entity),
      itemBehaviourForm(it),
    ].filter((g): g is NonNullable<typeof g> => !!g);
  const itemForm = (
    it: FloorItem,
    deviceClass?: string,
    badgeSource?: Parameters<typeof itemBadgeForm>[1],
    entity?: Parameters<typeof itemEffectsForm>[2]
  ) => {
    const gs = groups(it, deviceClass, badgeSource, entity);
    return {
      fields: gs.flatMap((g) => g.fields),
      data: Object.assign({}, ...gs.map((g) => g.data)) as Record<string, unknown>,
      /** Routed to whichever group owns the key, as the editor routes it. */
      toPatch: (patch: Record<string, unknown>) => {
        const owner =
          gs.find((g) => g.fields.some((f) => f.name in patch)) ?? gs[gs.length - 1];
        return owner.toPatch(patch);
      },
    };
  };

  it("groups the panel, in the order the questions get asked", () => {
    // The panel is two dozen controls; this pins the shape of it, because the
    // order is a design decision and not an accident of what was added when.
    const sensor = { ...item, entity: "sensor.t", kind: "sensor" } as FloorItem;
    expect(groups(sensor).map((g) => g.fields.map((f) => f.name))).toEqual([
      ["name", "showName"], // 1. Identity — what it is
      ["entity", "attribute"], // 2. What it reads…
      ["showState"], //         …including whether its own state shows
      ["labelPosition", "labelSize", "disableLabelColor"], // 3. Label
      ["badgeMode", "elevationFrom", "size", "angle"], // 4. Badge
      // 5. Colour and the readings list are hand-rolled rows, not ha-form
      //    fields, so they do not appear here — the editor slots them into
      //    their groups.
      // 6. Effects is absent: a plain sensor neither rings nor casts light.
      ["hideWhenInactive", "tap_action", "moreInfoEntity", "hold_action", "double_tap_action"], // 7. Behaviour
    ]);
  });

  it("leaves out the groups a device has nothing to put in", () => {
    // A light casts, so Effects appears; a sensor does not.
    const light = { ...item, glow: true } as FloorItem;
    expect(itemEffectsForm(light)?.fields.map((f) => f.name)).toEqual([
      "glow",
      "glowRadius",
      "glowColor",
      "strip",
      "glowWidth",
    ]);
    expect(itemEffectsForm({ ...item, kind: "sensor", entity: "sensor.t" } as FloorItem)).toBeUndefined();
    // …and the Label group is skipped entirely while nothing labels the device.
    expect(groups(item).some((g) => g.fields.some((f) => f.name === "labelPosition"))).toBe(false);
    expect(
      groups({ ...item, showName: true } as FloorItem).some((g) =>
        g.fields.some((f) => f.name === "labelPosition")
      )
    ).toBe(true);
  });

  it("offers Cast light when the entity can be on, with its controls behind the toggle (#6)", () => {
    const names = (it: FloorItem, entity?: Parameters<typeof itemEffectsForm>[2]) =>
      itemForm(it, undefined, undefined, entity).fields.map((x) => x.name);
    const offLight = { state: "off", attributes: { supported_color_modes: ["onoff"] } };
    expect(names(item, offLight)).toContain("glow");
    // Radius/colour would be noise on a device that isn't casting yet.
    expect(names(item, offLight)).not.toContain("glowRadius");
    // Colour modes stay published while the bulb is unavailable.
    expect(
      names(item, { state: "unavailable", attributes: { supported_color_modes: ["brightness"] } })
    ).toContain("glow");
    const lit = { ...item, glow: true } as FloorItem;
    expect(names(lit, offLight)).toContain("glowRadius");
    expect(names(lit, offLight)).toContain("glowColor");
    expect(itemForm(lit, undefined, undefined, offLight).data.glowRadius).toBe(DEFAULT_GLOW_RADIUS);
    // A switch publishes no colour modes. On and off are the signal the pool reads.
    const sw = { ...item, kind: "switch", entity: "switch.lamp" } as FloorItem;
    const plug = { state: "off", attributes: {} };
    expect(names(sw, plug)).toContain("glow");
    expect(names(sw, plug)).not.toContain("glowRadius");
    expect(names(sw, plug)).not.toContain("ripple");
    expect(names(sw, { state: "on", attributes: { device_class: "outlet" } })).toContain("glow");
    const litSwitch = { ...sw, glow: true } as FloorItem;
    expect(names(litSwitch, plug)).toContain("glowRadius");
    expect(names(litSwitch, plug)).toContain("glowColor");
    expect(itemForm(litSwitch, undefined, undefined, plug).data.glowRadius).toBe(DEFAULT_GLOW_RADIUS);
    // A sensor's reading is not an on-state, so it is never offered.
    const sensor = { ...item, kind: "sensor", entity: "sensor.temp" } as FloorItem;
    const reading = { state: "21.5", attributes: { unit_of_measurement: "°C", device_class: "temperature" } };
    expect(names(sensor, reading)).not.toContain("glow");
    expect(
      itemEffectsForm({ ...item, kind: "sensor", entity: "sensor.t" } as FloorItem, undefined, {
        state: "on",
        attributes: { device_class: "motion" },
      })
    ).toBeUndefined();
    // A pool already turned on stays editable after the entity drops out.
    expect(names(litSwitch)).toContain("glow");
  });

  it("narrows a cast light into a spot's cone and back (#388)", () => {
    const lamp = { ...item, glow: true } as FloorItem;
    const fields = (it: FloorItem) => itemEffectsForm(it)!.fields.map((f) => f.name);
    // A pool all round offers the width; the direction waits until it narrows.
    expect(fields(lamp)).toContain("glowWidth");
    expect(fields(lamp)).not.toContain("glowDirection");
    expect(itemEffectsForm(lamp)!.data).toMatchObject({ glowWidth: 360, glowDirection: 0 });
    expect(itemEffectsForm(lamp)!.toPatch({ glowWidth: 60 })).toEqual({ glowWidth: 60 });

    const spot = { ...lamp, glowWidth: 60, glowDirection: 135 } as FloorItem;
    expect(fields(spot)).toEqual(expect.arrayContaining(["glowWidth", "glowDirection"]));
    // Opened back to 360°, it is the ordinary pool again, with no keys left.
    expect(itemEffectsForm(spot)!.toPatch({ glowWidth: 360 })).toEqual({
      glowWidth: undefined,
      glowDirection: undefined,
    });
    // A strip has a direction of its own, so it offers no cone.
    expect(fields({ ...spot, stripLength: 200 } as FloorItem)).not.toContain("glowWidth");
  });

  it("turns a cast light into an LED strip and back (#298)", () => {
    const lamp = { ...item, glow: true } as FloorItem;
    const fields = (it: FloorItem) => itemEffectsForm(it)!.fields.map((f) => f.name);
    // The run's own settings wait behind the toggle.
    expect(fields(lamp)).toContain("strip");
    expect(fields(lamp)).not.toContain("stripLength");
    expect(itemEffectsForm(lamp)!.toPatch({ strip: true })).toEqual({ stripLength: DEFAULT_STRIP_LENGTH });

    const run = { ...lamp, stripLength: 240, stripAngle: 90, stripSide: "left" } as FloorItem;
    expect(fields(run)).toEqual(expect.arrayContaining(["stripLength", "stripAngle", "stripSide"]));
    expect(itemEffectsForm(run)!.data).toMatchObject({ strip: true, stripLength: 240, stripSide: "left" });
    // An unset side reads "auto", not "both", and choosing Auto unsets it
    // again, so a drag may still pick (second review on #372).
    expect(itemEffectsForm(lamp)!.data.stripSide).toBe("auto");
    expect(itemEffectsForm(run)!.toPatch({ stripSide: "auto" })).toEqual({ stripSide: undefined });
    expect(itemEffectsForm(run)!.toPatch({ stripSide: "both" })).toEqual({ stripSide: "both" });
    // Off clears the run, so the device is a point lamp again — not one with
    // a stale length waiting to come back.
    expect(itemEffectsForm(run)!.toPatch({ strip: false })).toEqual({
      stripLength: undefined,
      stripAngle: undefined,
      stripSide: undefined,
    });
  });

  it("offers Ripple on detecting devices only, sized behind the toggle (#127, #202)", () => {
    const motion = { ...item, entity: "binary_sensor.hall", kind: "binary_sensor" } as FloorItem;
    const names = (it: FloorItem, dc?: string) => itemForm(it, dc).fields.map((x) => x.name);
    // A light is not something that detects anything, whatever it can do.
    expect(names(item)).not.toContain("ripple");
    expect(names(item, "motion")).not.toContain("ripple");
    // Nor is a binary sensor whose class says door / leak / nothing at all.
    expect(names(motion)).not.toContain("ripple");
    expect(names(motion, "door")).not.toContain("ripple");
    // vibration is offered alongside the presence classes (issue #202): a
    // vibration sensor on a door marks that spot the way motion marks a room.
    for (const dc of ["motion", "occupancy", "presence", "vibration"]) {
      expect(names(motion, dc)).toContain("ripple");
    }
    expect(names({ ...item, entity: "device_tracker.phone" } as FloorItem)).toContain("ripple");
    // Size only once the ring is actually on, exactly like Cast light's radius.
    expect(names(motion, "motion")).not.toContain("rippleSize");
    const ringed = { ...motion, display: "iconRipple" } as FloorItem;
    expect(names(ringed, "motion")).toContain("rippleSize");
    // A ring set on something else still reads back, so toPatch keeps it.
    expect(itemForm({ ...item, display: "iconRipple" } as FloorItem, undefined, undefined, bulb).data.ripple).toBe(true);
  });

  it("offers Show name, and Label size only while a label line renders (#61, #59)", () => {
    // A light shows no label by default → no size slider.
    const light = itemForm(item);
    expect(light.fields.map((x) => x.name)).toContain("showName");
    expect(light.fields.map((x) => x.name)).not.toContain("labelSize");
    // Sensors label by default; showName or showState also reveal the slider.
    const sensor = itemForm({ ...item, entity: "sensor.a", kind: "sensor" } as FloorItem);
    expect(sensor.fields.map((x) => x.name)).toContain("labelSize");
    const namedLight = itemForm({ ...item, showName: true } as FloorItem);
    expect(namedLight.fields.map((x) => x.name)).toContain("labelSize");
    expect(namedLight.data.showName).toBe(true);
    expect(namedLight.data.labelSize).toBe(12);
    expect(
      itemForm({ ...item, showName: true, labelSize: 20 } as FloorItem).data.labelSize
    ).toBe(20);
  });

  it("reveals the label controls for a device labelled by its readings alone (#180)", () => {
    const names = (it: FloorItem) => itemForm(it).fields.map((x) => x.name);
    // Both toggles off, so before #180 this device had no label — and now it
    // has one made of nothing but extra readings.
    const byReadings = { ...item, readings: [{ entity: "sensor.power" }] } as FloorItem;
    expect(names(byReadings)).toContain("labelSize");
    expect(names(byReadings)).toContain("labelPosition");
    // A row that names nothing is not a label, so the controls stay away.
    expect(names({ ...item, readings: [{}] } as FloorItem)).not.toContain("labelPosition");
    expect(names(item)).not.toContain("labelPosition");
  });

  it("offers the label positions, keeping the default out of the YAML (#180)", () => {
    const labelled = { ...item, showName: true } as FloorItem;
    const form = itemForm(labelled);
    const field = form.fields.find((x) => x.name === "labelPosition")!;
    const opts = (field.selector as { select: { options: { value: string }[] } }).select.options.map(
      (o) => o.value
    );
    expect(opts).toEqual(["below", "above", "left", "right", "auto"]);
    expect(form.data.labelPosition).toBe("below");
    expect(
      itemForm({ ...labelled, labelPosition: "left" } as FloorItem).data.labelPosition
    ).toBe("left");
    // Below is the default, so it is not worth writing down.
    expect(form.toPatch({ labelPosition: "below" }).labelPosition).toBeUndefined();
    expect(form.toPatch({ labelPosition: "right" }).labelPosition).toBe("right");
    expect(form.toPatch({ labelPosition: "auto" }).labelPosition).toBe("auto");
    expect(
      itemForm({ ...labelled, labelPosition: "above" } as FloorItem).data.labelPosition
    ).toBe("above");
    // A hand-edited junk value reads back as what it renders as.
    expect(
      itemForm({ ...labelled, labelPosition: "atop" } as unknown as FloorItem).data.labelPosition
    ).toBe("below");
  });

  it("asks which entity a more-info tap opens", () => {
    const names = (it: FloorItem) => itemForm(it).fields.map((x) => x.name);
    // A sensor's tap already opens more-info, so the target is asked up front.
    const sensor = { ...item, entity: "sensor.temp", kind: "sensor" } as FloorItem;
    expect(names(sensor)).toContain("moreInfoEntity");
    expect(itemForm(sensor).data.moreInfoEntity).toBe("");
    // A light toggles, so the question waits until the tap is more-info.
    expect(names(item)).not.toContain("moreInfoEntity");
    const info = { ...item, tap_action: { action: "more-info", entity: "light.shelf" } } as FloorItem;
    expect(names(info)).toContain("moreInfoEntity");
    expect(itemForm(info).data.moreInfoEntity).toBe("light.shelf");
    // Picking a target writes it onto the tap, including a sensor that had none stored.
    expect(itemForm(sensor).toPatch({ moreInfoEntity: "light.shelf" }).tap_action).toEqual({
      action: "more-info",
      entity: "light.shelf",
    });
    // Clearing it on a sensor returns to the default, which already opens this device.
    expect(
      itemForm({ ...sensor, tap_action: { action: "more-info", entity: "light.shelf" } } as FloorItem).toPatch({
        moreInfoEntity: undefined,
      }).tap_action
    ).toBeUndefined();
    // A light told to open more-info keeps that after the target is cleared.
    expect(itemForm(info).toPatch({ moreInfoEntity: undefined }).tap_action).toEqual({ action: "more-info" });
  });

  it("offers the three action fields with behavior-preserving defaults", () => {
    const fs = itemForm(item).fields;
    expect(fs.find((x) => x.name === "tap_action")!.selector).toEqual({
      ui_action: { default_action: "toggle" },
    });
    expect(fs.find((x) => x.name === "hold_action")!.selector).toEqual({
      ui_action: { default_action: "none" },
    });
    const sensor = itemForm({ ...item, entity: "sensor.a" } as FloorItem).fields;
    expect(sensor.find((x) => x.name === "tap_action")!.selector).toEqual({
      ui_action: { default_action: "more-info" },
    });
  });

  it("data presents effective defaults", () => {
    const d = itemForm(item, undefined, undefined, bulb).data;
    expect(d.badgeMode).toBe("icon");
    expect(d.ripple).toBe(false);
    expect(d.showState).toBe(false);
    expect(d.angle).toBe(0);
  });

  it("merges Display, Animate icon and Badge shows into one dropdown (#127)", () => {
    const names = itemForm(item).fields.map((x) => x.name);
    // The three switches it stands in for are gone from the form…
    expect(names).not.toContain("display");
    expect(names).not.toContain("iconAnimation");
    expect(names).not.toContain("badgeContent");
    expect(names).not.toContain("showIcon");
    expect(names).toContain("badgeMode");
    const f = itemForm(item).fields.find((x) => x.name === "badgeMode")!;
    const opts = (f.selector as { select: { options: { value: string }[] } }).select.options.map(
      (o) => o.value
    );
    // No "auto": the menu names the animation, never the config's word for
    // "whatever this domain does" (#127).
    expect(opts).toEqual(["icon", "spin", "pulse", "value", "none"]);
  });

  it("shows the animation auto resolves to, not the word auto (#127)", () => {
    const mode = (entity: string, it: Partial<FloorItem> = {}) =>
      itemForm({ ...item, entity, ...it } as FloorItem).data.badgeMode;
    // Untouched configs: the dropdown reads what the card is already playing.
    expect(mode("fan.ceiling")).toBe("spin");
    expect(mode("media_player.tv")).toBe("pulse");
    expect(mode("vacuum.robo")).toBe("pulse");
    expect(mode("light.a")).toBe("icon");
    // An explicit "auto" reads the same as no key at all…
    expect(mode("fan.ceiling", { iconAnimation: "auto" })).toBe("spin");
    // …while "none" is the user saying "still", even on a fan.
    expect(mode("fan.ceiling", { iconAnimation: "none" })).toBe("icon");
    // Picking "still" writes the key that turns the domain default off.
    expect(itemForm({ ...item, entity: "fan.ceiling" } as FloorItem).toPatch({ badgeMode: "icon" })
      .iconAnimation).toBe("none");
  });

  it("reads the badge mode off the three keys it replaced (#127)", () => {
    const mode = (it: Partial<FloorItem>) => itemForm({ ...item, ...it } as FloorItem).data.badgeMode;
    expect(mode({})).toBe("icon");
    expect(mode({ iconAnimation: "none" })).toBe("icon");
    expect(mode({ iconAnimation: "spin" })).toBe("spin");
    expect(mode({ iconAnimation: "pulse" })).toBe("pulse");
    expect(mode({ badgeContent: "value" })).toBe("value");
    expect(mode({ badgeContent: "none" })).toBe("none");
    // A legacy showIcon: false still reads as "no badge" (issue #106).
    expect(mode({ showIcon: false })).toBe("none");
    // Ripple-only draws no badge at all, whatever badgeContent says.
    expect(mode({ display: "ripple", badgeContent: "icon" })).toBe("none");
    expect(mode({ display: "iconRipple", iconAnimation: "spin" })).toBe("spin");
    // The ring is read off `display` alone.
    expect(itemForm({ ...item, display: "iconRipple" } as FloorItem, undefined, undefined, bulb).data.ripple).toBe(true);
    expect(itemForm({ ...item, display: "ripple" } as FloorItem, undefined, undefined, bulb).data.ripple).toBe(true);
  });

  it("expands the merged dropdown back into display/animation/content (#127)", () => {
    const f = itemForm(item);
    expect(f.toPatch({ badgeMode: "spin" })).toEqual({
      badgeContent: "icon",
      iconAnimation: "spin",
      display: "badge",
      showIcon: undefined,
    });
    // "Still" is an animation choice, not a missing one.
    expect(f.toPatch({ badgeMode: "icon" }).iconAnimation).toBe("none");
    // Value/Nothing say nothing about animation, so the stored one survives a
    // trip through them.
    expect(f.toPatch({ badgeMode: "value" })).toEqual({
      badgeContent: "value",
      display: "badge",
      showIcon: undefined,
    });
    // The ring toggle alone is still a complete statement about `display`: the
    // mode comes off the item. It lives in the Effects group and is offered
    // only to a presence device, which is the only device that can emit it.
    const ring = { ...item, entity: "binary_sensor.hall", kind: "binary_sensor" } as FloorItem;
    const rf = (extra: Partial<FloorItem> = {}) =>
      itemEffectsForm({ ...ring, ...extra } as FloorItem, "motion")!;
    expect(rf().toPatch({ ripple: true }).display).toBe("iconRipple");
    expect(rf({ badgeContent: "none" }).toPatch({ ripple: true }).display).toBe("ripple");
    expect(rf({ display: "iconRipple" }).toPatch({ ripple: false }).display).toBe("badge");
    // Unrelated edits pass through untouched, in whichever group owns them.
    expect(f.toPatch({ size: 40 })).toEqual({ size: 40 });
    expect(f.toPatch({ size: 40, badgeMode: "value" }).size).toBe(40);
  });

  describe("Badge shows Picture (#420)", () => {
    const person = { ...item, entity: "person.someone", kind: "sensor" } as FloorItem;
    const options = (it: FloorItem) =>
      (itemBadgeForm(it).fields.find((x) => x.name === "badgeMode")!.selector as {
        select: { options: { value: string }[] };
      }).select.options.map((o) => o.value);
    const names = (it: FloorItem) => itemBadgeForm(it).fields.map((x) => x.name);

    it("is offered on presence entities, before Nothing", () => {
      expect(options(person)).toEqual(["icon", "spin", "pulse", "value", "picture", "none"]);
      expect(options({ ...person, entity: "device_tracker.phone" } as FloorItem)).toContain("picture");
    });

    it("is offered wherever the device already shows one, so the menu can name it", () => {
      expect(options({ ...item, badgeContent: "picture" } as FloorItem)).toContain("picture");
      expect(options({ ...item, picture: "/local/guest.png" } as FloorItem)).toContain("picture");
      expect(itemBadgeForm({ ...item, badgeContent: "picture" } as FloorItem).data.badgeMode).toBe("picture");
    });

    it("writes badgeContent: picture and leaves the stored animation alone", () => {
      expect(itemBadgeForm(person).toPatch({ badgeMode: "picture" })).toEqual({
        badgeContent: "picture",
        display: "badge",
        showIcon: undefined,
      });
    });

    it("keeps the picture when the ring is toggled, on any domain", () => {
      // The Effects group re-derives the badge keys from the item; a picture
      // badge hand-written onto a motion sensor must not become an icon.
      const ring = { ...item, entity: "binary_sensor.hall", kind: "binary_sensor", badgeContent: "picture" } as FloorItem;
      const patch = itemEffectsForm(ring, "motion")!.toPatch({ ripple: true });
      expect(patch.badgeContent).toBe("picture");
      expect(patch.display).toBe("iconRipple");
      expect(patch.iconAnimation).toBeUndefined();
    });

    it("offers a Picture URL field only while the badge shows a picture", () => {
      expect(names(person)).not.toContain("picture");
      const pic = { ...person, badgeContent: "picture" } as FloorItem;
      expect(names(pic)).toContain("picture");
      expect(itemBadgeForm(pic).data.picture).toBe("");
      expect(itemBadgeForm(pic).toPatch({ picture: "/local/guest.png" })).toEqual({ picture: "/local/guest.png" });
      // Cleared, it is no key at all, so the entity's own picture shows again.
      expect(itemBadgeForm({ ...pic, picture: "/local/guest.png" }).toPatch({ picture: "" })).toEqual({
        picture: undefined,
      });
    });
  });

  // Issue #136: which of a device's two entities the value badge reads.
  describe("Badge reads (#136)", () => {
    const plug = {
      ...item,
      entity: "switch.plug",
      secondaryEntity: "sensor.plug_power",
      badgeContent: "value",
    } as FloorItem;
    const names = (it: FloorItem, src?: Parameters<typeof itemForm>[2]) =>
      itemForm(it, undefined, src).fields.map((x) => x.name);

    it("appears only when the badge shows a value AND there is another reading", () => {
      expect(names(plug)).toContain("badgeEntity");
      // Nothing to choose between with one entity.
      expect(names({ ...plug, secondaryEntity: undefined } as FloorItem)).not.toContain(
        "badgeEntity",
      );
      // Nothing to read at all when the badge holds an icon or nothing.
      expect(names({ ...plug, badgeContent: "icon" } as FloorItem)).not.toContain("badgeEntity");
      expect(names({ ...plug, badgeContent: "none" } as FloorItem)).not.toContain("badgeEntity");
      // A ripple-only device draws no badge, so the question is moot there too.
      expect(names({ ...plug, display: "ripple" } as FloorItem)).not.toContain("badgeEntity");
    });

    it("opens on the entity the badge is actually reading, not a bare default", () => {
      // The trap: this plug's badge shows its power sensor through the
      // fallback, with no badgeEntity stored. A form defaulting to "primary"
      // would name the switch while the badge shows watts — and the next
      // unrelated edit would save that and drop the reading to an icon.
      const asRead = itemForm(plug, undefined, { source: 0 });
      expect(asRead.data.badgeEntity).toBe("0");
      // A stored choice always wins over the live reading.
      expect(
        itemForm({ ...plug, badgeEntity: "primary" } as FloorItem, undefined, {
          source: 0,
        }).data.badgeEntity,
      ).toBe("primary");
      // …including the legacy spelling, which means index 0.
      expect(
        itemForm({ ...plug, badgeEntity: "secondary" } as FloorItem, undefined, {
          source: "primary",
        }).data.badgeEntity,
      ).toBe("0");
    });

    it("names the entities, with no 'Automatic' among them (#127's precedent)", () => {
      const field = itemForm(plug, undefined, {
        source: 0,
        primaryLabel: "Kitchen plug",
        readingLabels: ["Kitchen plug power"],
      }).fields.find((x) => x.name === "badgeEntity")!;
      const opts = (field.selector as { select: { options: { value: string; label: string }[] } })
        .select.options;
      expect(opts.map((o) => o.value)).toEqual(["primary", "0"]);
      expect(opts.map((o) => o.label)).toEqual(["Kitchen plug", "Kitchen plug power"]);
      expect(opts.map((o) => o.value)).not.toContain("auto");
    });

    it("offers one option per reading, not just the second (#180)", () => {
      const many = {
        ...plug,
        secondaryEntity: undefined,
        readings: [
          { entity: "sensor.plug_power" },
          { entity: "sensor.plug_lqi" },
          { attribute: "battery" },
        ],
      } as FloorItem;
      const field = itemForm(many).fields.find((x) => x.name === "badgeEntity")!;
      const opts = (field.selector as { select: { options: { value: string; label: string }[] } })
        .select.options;
      expect(opts.map((o) => o.value)).toEqual(["primary", "0", "1", "2"]);
      // A reading with no entity of its own is read off this device, and the
      // label says so rather than leaving the row nameless.
      expect(opts[3].label).toContain("battery");
    });

    it("falls back to entity ids when hass has no friendly names", () => {
      const field = itemForm(plug).fields.find((x) => x.name === "badgeEntity")!;
      const opts = (field.selector as { select: { options: { label: string }[] } }).select.options;
      expect(opts.map((o) => o.label)).toEqual(["switch.plug", "sensor.plug_power"]);
    });

    it("stores the choice as an index, so the legacy spelling stops spreading", () => {
      expect(itemForm(plug).toPatch({ badgeEntity: "0" }).badgeEntity).toBe(0);
      expect(itemForm(plug).toPatch({ badgeEntity: "2" }).badgeEntity).toBe(2);
      expect(itemForm(plug).toPatch({ badgeEntity: "primary" }).badgeEntity).toBe("primary");
    });
  });

  // Issue #452: how many decimals a value badge prints.
  describe("Badge decimals (#452)", () => {
    const thermostat = {
      ...item,
      entity: "climate.hall",
      kind: "climate",
      badgeContent: "value",
    } as FloorItem;
    const names = (it: FloorItem) => itemForm(it).fields.map((x) => x.name);

    it("appears only while the badge shows a value", () => {
      expect(names(thermostat)).toContain("badgeDecimals");
      // No second reading needed, unlike "Badge reads".
      expect(names(thermostat)).not.toContain("badgeEntity");
      expect(names({ ...thermostat, badgeContent: "icon" } as FloorItem)).not.toContain("badgeDecimals");
      expect(names({ ...thermostat, badgeContent: "none" } as FloorItem)).not.toContain("badgeDecimals");
      expect(names({ ...thermostat, display: "ripple" } as FloorItem)).not.toContain("badgeDecimals");
    });

    it("sits after the reading choice and before the size", () => {
      const fields = itemBadgeForm({ ...thermostat, secondaryEntity: "sensor.t" } as FloorItem)
        .fields.map((f) => f.name);
      expect(fields).toEqual(["badgeMode", "badgeEntity", "badgeDecimals", "elevationFrom", "size", "angle"]);
    });

    it("offers the default, the entity's precision and 0..3", () => {
      const field = itemForm(thermostat).fields.find((x) => x.name === "badgeDecimals")!;
      const opts = (field.selector as { select: { options: { value: string }[] } }).select.options;
      expect(opts.map((o) => o.value)).toEqual(["default", "auto", "0", "1", "2", "3"]);
    });

    it("opens on what the badge draws", () => {
      const data = (badgeDecimals: unknown) =>
        itemForm({ ...thermostat, badgeDecimals } as FloorItem).data.badgeDecimals;
      expect(data(undefined)).toBe("default");
      expect(data(1)).toBe("1");
      expect(data(0)).toBe("0");
      expect(data("auto")).toBe("auto");
      // A value the badge ignores reads as the default it actually draws.
      expect(data(7)).toBe("default");
      expect(data("1")).toBe("default");
    });

    it("stores a number, 'auto', or no key at all for the default", () => {
      const patch = (badgeDecimals: string) => itemForm(thermostat).toPatch({ badgeDecimals });
      expect(patch("1").badgeDecimals).toBe(1);
      expect(patch("0").badgeDecimals).toBe(0);
      expect(patch("auto").badgeDecimals).toBe("auto");
      const cleared = patch("default");
      expect("badgeDecimals" in cleared && cleared.badgeDecimals !== undefined).toBe(false);
    });
  });

  it("moves the icon out of the form, next to the rules that override it (#127)", () => {
    expect(itemForm(item).fields.map((x) => x.name)).not.toContain("icon");
    expect(itemForm(item).data.icon).toBeUndefined();
  });

  it("scopes the entity picker to the area's entities when given", () => {
    const unscoped = itemEntityForm(item);
    expect(unscoped.fields.find((x) => x.name === "entity")!.selector).toEqual({ entity: {} });
    const scoped = itemEntityForm({ ...item, entity: "light.kitchen" } as FloorItem, {
      entities: ["light.kitchen", "switch.kitchen"],
      name: "Kitchen",
    });
    expect(scoped.fields.find((x) => x.name === "entity")!.selector).toEqual({
      entity: { include_entities: ["light.kitchen", "switch.kitchen"] },
    });
    // There is no second entity *field* to scope any more (issue #180) — the
    // readings rows are hand-rolled, and the editor scopes their pickers off
    // the same _areaEntitiesAt call.
    expect(scoped.fields.map((x) => x.name)).toEqual(["entity", "attribute"]);
  });

  it("an empty area list does NOT filter — an empty picker would hide everything", () => {
    // Regression: `[]` is truthy, so the old code emitted
    // `include_entities: []` and the picker listed nothing at all — the
    // common case when a linked HA area has no entities assigned.
    const scoped = itemEntityForm(item, { entities: [], name: "Kitchen" });
    expect(scoped.fields.find((x) => x.name === "entity")!.selector).toEqual({ entity: {} });
    expect(scoped.fields.find((x) => x.name === "entity")!.helper).toBeUndefined();
  });

  it("always keeps the bound entity pickable, even from another area", () => {
    const scoped = itemEntityForm({ ...item, entity: "light.hallway" } as FloorItem, {
      entities: ["light.kitchen"],
      name: "Kitchen",
    });
    expect(scoped.fields.find((x) => x.name === "entity")!.selector).toEqual({
      entity: { include_entities: ["light.kitchen", "light.hallway"] },
    });
  });

  it("says why the list is short, and how to widen it", () => {
    const scoped = itemEntityForm(item, { entities: ["light.kitchen"], name: "Kitchen" });
    const helper = scoped.fields.find((x) => x.name === "entity")!.helper!;
    expect(helper).toContain("Kitchen");
    expect(helper).toContain("Filter entities");
  });
});

describe("areaNameForm", () => {
  const area = (extra: Partial<Area> = {}): Area => ({
    id: "a",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
    ...extra,
  });

  it("offers the HA areas as a typeable dropdown (so HA renders it natively)", () => {
    const name = areaNameForm(area(), ["Bedroom", "Living Room"]).fields[0];
    expect(name.selector).toEqual({
      select: {
        options: [
          { value: "Bedroom", label: "Bedroom" },
          { value: "Living Room", label: "Living Room" },
        ],
        custom_value: true,
        mode: "dropdown",
        sort: false,
      },
    });
  });

  it("degrades to a plain text field when there are no HA areas to offer", () => {
    expect(areaNameForm(area()).fields[0].selector).toEqual({ text: {} });
  });

  it("carries the current name as its data", () => {
    expect(areaNameForm(area({ name: "Kitchen" })).data).toEqual({ name: "Kitchen" });
    expect(areaNameForm(area()).data).toEqual({ name: "" });
  });
});

describe("areaForm", () => {
  const area = (extra: Partial<Area> = {}): Area => ({
    id: "a",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
    ...extra,
  });

  it("data presents effective defaults (showName true, DEFAULT_AREA_OPACITY)", () => {
    const d = areaForm(area()).data;
    expect(d).toMatchObject({ showName: true, opacity: 0.25, labelSize: 14 });
  });

  it("name size appears only while the name renders", () => {
    const names = (a: Area) => areaForm(a).fields.map((f) => f.name);
    expect(names(area())).toContain("labelSize");
    expect(names(area({ showName: false }))).not.toContain("labelSize");
  });

  it("the conditional-color controls appear once an entity is bound (issue #6)", () => {
    const names = (a: Area) => areaForm(a).fields.map((f) => f.name);
    // The Entity picker shipped without these, so binding an entity in the
    // editor resolved no color and the whole feature looked unimplemented.
    expect(names(area())).not.toContain("activeOpacity");
    expect(names(area())).not.toContain("highlight");
    const bound = names(area({ entity: "binary_sensor.occ" }));
    expect(bound).toContain("activeOpacity");
    expect(bound).toContain("highlight");
  });

  it("active opacity falls back to the resting opacity, highlight to fill", () => {
    const d = areaForm(area({ entity: "binary_sensor.occ", opacity: 0.1 })).data;
    expect(d).toMatchObject({ activeOpacity: 0.1, highlight: "fill" });
    const set = areaForm(area({ entity: "x", activeOpacity: 0.4, highlight: "border" })).data;
    expect(set).toMatchObject({ activeOpacity: 0.4, highlight: "border" });
  });

  it("drops the default highlight from the config instead of writing it out", () => {
    const { toPatch } = areaForm(area({ entity: "binary_sensor.occ" }));
    expect(toPatch({ highlight: "fill" }).highlight).toBeUndefined();
    expect(toPatch({ highlight: "border" }).highlight).toBe("border");
    // Untouched keys survive — it rewrites one field, not the form.
    expect(toPatch({ highlight: "fill", activeOpacity: 0.5 }).activeOpacity).toBe(0.5);
  });

  it("data reflects an explicit showName/opacity", () => {
    const d = areaForm(area({ name: "Kitchen", showName: false, opacity: 0.5 })).data;
    expect(d).toMatchObject({ showName: false, opacity: 0.5 });
  });

  it("keeps name out of the style form — it's its own form, above the link status", () => {
    expect(areaForm(area({ name: "Kitchen" })).fields.some((x) => x.name === "name")).toBe(false);
  });

  it("opacity field is a 0..1 slider", () => {
    const f = areaForm(area()).fields.find((x) => x.name === "opacity")!;
    expect(f.selector).toEqual({ number: { min: 0, max: 1, step: 0.05, mode: "slider" } });
  });

  it("clamps an out-of-range opacity patch via normalizeFormPatch", () => {
    const fields = areaForm(area()).fields;
    expect(normalizeFormPatch({ opacity: 5 }, fields)).toEqual({ opacity: 1 });
    expect(normalizeFormPatch({ opacity: -1 }, fields)).toEqual({ opacity: 0 });
  });
});

describe("textForm / furnitureForm / trackerForm", () => {
  it("text is required while nothing else fills the label (issue #225)", () => {
    const req = (t: Partial<FloorText>) =>
      textForm({ id: "t", x: 0, y: 0, text: "hi", ...t } as FloorText).fields.find(
        (x) => x.name === "text"
      )!.required;
    // No entity: words are the only thing that can be on screen.
    expect(req({})).toBe(true);
    // A bound reading fills it, so the words become an optional prefix.
    expect(req({ entity: "sensor.pv" })).toBe(false);
  });

  it("furniture type options carry human labels", () => {
    const form = furnitureForm({ id: "f", type: "roundTable", x: 0, y: 0, w: 10, h: 10 } as never);
    const type = form.fields.find((x) => x.name === "type")!;
    const options = (type.selector.select as { options: { value: string; label: string }[] }).options;
    expect(options.find((o) => o.value === "roundTable")!.label).toBe("round table");
  });

  it("tracker exposes rounded position", () => {
    const d = trackerForm({ id: "t", x: 1.6, y: 2.2, w: 20, h: 20 } as never).data;
    expect(d).toMatchObject({ x: 2, y: 2, w: 20, h: 20 });
  });

  // Issue #82: furniture can bind an entity so the drawing goes live.
  it("furniture offers an optional entity, empty when unbound", () => {
    const form = furnitureForm({ id: "f", type: "plant", x: 0, y: 0, w: 10, h: 10 } as never);
    const entity = form.fields.find((x) => x.name === "entity")!;
    expect(entity.required).toBeUndefined();
    expect(entity.selector).toEqual({ entity: {} });
    expect(form.data.entity).toBe("");
  });

  it("furniture entity picker scopes to a linked HA area when given one", () => {
    const form = furnitureForm({ id: "f", type: "plant", x: 0, y: 0, w: 10, h: 10 } as never, {
      entities: ["sensor.soil"],
      name: "Living room",
    });
    expect(form.fields.find((x) => x.name === "entity")!.selector).toEqual({
      entity: { include_entities: ["sensor.soil"] },
    });
  });

  it("sectional keeps its chaise-side field alongside the entity", () => {
    const form = furnitureForm({
      id: "f",
      type: "sectional",
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      entity: "binary_sensor.x",
    } as never);
    expect(form.fields.map((x) => x.name)).toContain("hand");
    expect(form.data).toMatchObject({ hand: "right", entity: "binary_sensor.x" });
  });

  // Issue #284: furniture answers tap, hold and double-tap like a room does.
  it("furniture offers all three action fields, on every piece", () => {
    // Not gated on an entity or on `goToFloor`: a piece with neither can still
    // navigate or call a service, and requiring one first would rule that out.
    const form = furnitureForm({ id: "f", type: "table", x: 0, y: 0, w: 10, h: 10 } as never);
    const names = form.fields.map((x) => x.name);
    for (const n of ["tap_action", "hold_action", "double_tap_action"]) {
      expect(names).toContain(n);
      // `none` as the stated default, so the field never claims the card will
      // do something a piece with no action configured does not do.
      expect(form.fields.find((x) => x.name === n)!.selector).toEqual({
        ui_action: { default_action: "none" },
      });
    }
  });

  it("furniture warns that a tap replaces the floor change, but only on a staircase", () => {
    const helper = (extra: Record<string, unknown>) =>
      furnitureForm({ id: "f", type: "stairs", x: 0, y: 0, w: 10, h: 10, ...extra } as never)
        .fields.find((x) => x.name === "tap_action")!.helper;
    // Nothing to replace on an ordinary piece — saying otherwise would
    // describe a staircase this is not.
    expect(helper({})).toBeUndefined();
    expect(helper({ goToFloor: "up" })).toContain("Replaces the floor change");
  });

  it("furniture leaves an unconfigured action unset rather than inventing one", () => {
    // `undefined` is what `furnitureActionForGesture` reads as "whatever it did
    // before actions existed" — a default written into the form here would turn
    // every ordinary piece into a configured one on the first save.
    const d = furnitureForm({ id: "f", type: "table", x: 0, y: 0, w: 10, h: 10 } as never).data;
    expect(d.tap_action).toBeUndefined();
    expect(d.hold_action).toBeUndefined();
    expect(d.double_tap_action).toBeUndefined();
  });

  it("furniture carries stored actions back into the form", () => {
    const d = furnitureForm({
      id: "f",
      type: "stairs",
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      goToFloor: "up",
      tap_action: { action: "more-info", entity: "light.shelf" },
      hold_action: { action: "toggle" },
      double_tap_action: { action: "none" },
    } as never).data;
    expect(d).toMatchObject({
      goToFloor: "up",
      tap_action: { action: "more-info", entity: "light.shelf" },
      hold_action: { action: "toggle" },
      // `none` round-trips as itself: it is a configured action, and the card
      // reads it as "stop changing floor on tap".
      double_tap_action: { action: "none" },
    });
  });

  it("furniture keeps an action through the patch that clears goToFloor", () => {
    // `toPatch` rewrites the empty floor option to `undefined`; it must not
    // take the actions with it.
    const { toPatch } = furnitureForm({
      id: "f",
      type: "stairs",
      x: 0,
      y: 0,
      w: 10,
      h: 10,
    } as never);
    const out = toPatch({ goToFloor: "", tap_action: { action: "toggle" } } as never);
    expect(out.goToFloor).toBeUndefined();
    expect(out.tap_action).toEqual({ action: "toggle" });
  });

  it("furniture toPatch normalizes visibility array", () => {
    const form = furnitureForm({ id: "f", type: "table", x: 0, y: 0, w: 10, h: 10 } as never);
    expect(form.toPatch({ visibility: [] } as never).visibility).toBeUndefined();
    expect(form.toPatch({ visibility: [{ condition: "state", entity: "car.1", state: "home" }] } as never).visibility)
      .toEqual([{ condition: "state", entity: "car.1", state: "home" }]);
  });

  // Issue #362: the round action icon can be hidden.
  it("furniture offers the action icon toggle only once there is an action to show", () => {
    const names = (extra: Record<string, unknown>) =>
      furnitureForm({ id: "f", type: "table", x: 0, y: 0, w: 10, h: 10, ...extra } as never)
        .fields.map((x) => x.name);
    expect(names({})).not.toContain("showIcon");
    expect(names({ goToFloor: "up" })).toContain("showIcon");
    expect(names({ tap_action: { action: "more-info" } })).toContain("showIcon");
    expect(names({ hold_action: { action: "toggle" } })).toContain("showIcon");
    expect(names({ double_tap_action: { action: "toggle" } })).toContain("showIcon");
  });

  it("furniture writes the action icon down only when it is switched off", () => {
    const piece = { id: "f", type: "table", x: 0, y: 0, w: 10, h: 10, tap_action: { action: "toggle" } };
    const form = furnitureForm(piece as never);
    expect(form.data.showIcon).toBe(true);
    expect(furnitureForm({ ...piece, showIcon: false } as never).data.showIcon).toBe(false);
    expect(form.toPatch({ showIcon: false } as never)).toEqual({ showIcon: false });
    // On is the default, so turning it back on clears the key.
    expect(form.toPatch({ showIcon: true } as never)).toEqual({ showIcon: undefined });
  });

  it("areaForm exposes zoneKind data and patches it", () => {
    const form = areaForm({ id: "a", points: [], zoneKind: "lawn" } as never);
    expect(form.data.zoneKind).toBe("lawn");
    expect(form.toPatch({ zoneKind: "lawn" } as never)).toEqual({ zoneKind: "lawn" });
    expect(form.toPatch({ zoneKind: "indoor" } as never)).toEqual({ zoneKind: undefined });
  });

  it("areaForm names the object a room, keeping the zone kinds as its types (issue #432)", () => {
    const field = areaForm({ id: "a", points: [] } as never).fields.find((x) => x.name === "zoneKind")!;
    expect(field.label).toBe("Room type");
    const opts = (field.selector as { select: { options: { value: string; label: string }[] } }).select.options;
    expect(opts[0]).toEqual({ value: "indoor", label: "Indoor" });
    expect(opts.map((o) => o.value)).toEqual(["indoor", "lawn", "patio", "pool", "terrace", "driveway", "garden", "courtyard"]);
    const zoomed = itemGroup7aForm({ id: "i", kind: "sensor", x: 0, y: 0 } as FloorItem).fields
      .find((x) => x.name === "showOnlyWhenZoomed")!;
    expect(zoomed.label).toBe("Only show when zoomed into its room");
    // Home Assistant's own area keeps its name; the switch lives on the room.
    const scoped = itemEntityForm({ id: "i", kind: "sensor", x: 0, y: 0 } as FloorItem, {
      name: "Kitchen",
      entities: ["sensor.k"],
    }).fields.find((x) => x.name === "entity")!;
    expect(scoped.helper).toBe("Only entities in the Kitchen area — turn off “Filter entities” on the room to see all");
  });

  it("floorImageForm exposes isOutdoor data and patches it", () => {
    const form = floorImageForm({ id: "f", name: "Courtyard", isOutdoor: true } as never);
    expect(form.data.isOutdoor).toBe(true);
    expect(form.toPatch({ isOutdoor: true } as never)).toEqual({ isOutdoor: true });
    expect(form.toPatch({ isOutdoor: false } as never)).toEqual({ isOutdoor: undefined });
  });


  it("non-sectional furniture has no chaise-side field or data", () => {
    const form = furnitureForm({ id: "f", type: "table", x: 0, y: 0, w: 10, h: 10 } as never);
    expect(form.fields.map((x) => x.name)).not.toContain("hand");
    expect("hand" in form.data).toBe(false);
  });
});

describe("field suffixes say what the value is measured in (issue #431)", () => {
  const unit = (spec: { fields: FormField[] } | undefined, name: string) =>
    (spec!.fields.find((x) => x.name === name)!.selector.number as { unit_of_measurement?: string })
      .unit_of_measurement;
  const wall = { id: "w", x1: 0, y1: 0, x2: 1, y2: 1 };
  const item = { id: "i", kind: "sensor", x: 0, y: 0, entity: "sensor.t" } as FloorItem;
  const motion = { id: "m", kind: "binary_sensor", x: 0, y: 0, entity: "binary_sensor.m", display: "iconRipple" } as FloorItem;
  const text = { id: "t", x: 0, y: 0, text: "hi" } as FloorText;
  const area = { id: "a", points: [] } as unknown as Area;
  const plan = (overlayScale?: "plan" | "fixed") =>
    ({ type: "t", width: 1000, height: 600, overlayScale }) as FloorplanCardConfig;

  it("canvas measures always say units", () => {
    expect(unit(wallForm(wall), "thickness")).toBe("units");
    expect(unit(wallForm(wall), "height")).toBe("units");
    expect(unit(trackerForm({ id: "t", x: 0, y: 0, w: 20, h: 20 } as Tracker), "dotSize")).toBe("units");
  });

  it("the minimum card width is screen pixels whatever the overlay scale", () => {
    expect(unit(projectDisplayForm(plan("plan")), "overlayMinWidth")).toBe("px");
  });

  it("overlay measures say units under overlayScale: plan", () => {
    expect(unit(itemLabelForm(item, "plan"), "labelSize")).toBe("units");
    expect(unit(itemBadgeForm(item, undefined, "plan"), "size")).toBe("units");
    expect(unit(itemEffectsForm(motion, "motion", undefined, "plan"), "rippleSize")).toBe("units");
    expect(unit(textForm(text, undefined, "plan"), "size")).toBe("units");
    expect(unit(areaForm(area, "plan"), "labelSize")).toBe("units");
  });

  it("overlay measures say px under overlayScale: fixed, and when it is absent", () => {
    for (const scale of ["fixed", undefined] as const) {
      expect(unit(itemLabelForm(item, scale), "labelSize")).toBe("px");
      expect(unit(itemBadgeForm(item, undefined, scale), "size")).toBe("px");
      expect(unit(itemEffectsForm(motion, "motion", undefined, scale), "rippleSize")).toBe("px");
      expect(unit(textForm(text, undefined, scale), "size")).toBe("px");
      expect(unit(areaForm(area, scale), "labelSize")).toBe("px");
    }
  });
});

describe("wallForm / projectForm / floorImageForm", () => {
  it("wall exposes rounded coordinates", () => {
    const d = wallForm({ id: "w", x1: 1.4, y1: 2.6, x2: 3, y2: 4 }).data;
    expect(d).toMatchObject({ x1: 1, y1: 3, x2: 3, y2: 4 });
  });

  it("wall defaults thickness to WALL_THICKNESS and strips it back out at the default", () => {
    const form = wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1 });
    expect(form.data.thickness).toBe(8);
    expect(form.toPatch({ thickness: 8 })).toEqual({ thickness: undefined });
    expect(form.toPatch({ thickness: 5 })).toEqual({ thickness: 5 });
  });

  it("wall kind rests at Wall and writes down only a railing (issue #182)", () => {
    const form = wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1 });
    expect(form.data.kind).toBe("wall");
    expect(form.fields.map((f) => f.name)).toContain("kind");
    expect(form.toPatch({ kind: "railing" })).toEqual({ kind: "railing" });
    expect(form.toPatch({ kind: "wall" })).toEqual({ kind: undefined });
    // Untouched fields stay out of the patch.
    expect(form.toPatch({ x1: 5 })).toEqual({ x1: 5 });
    expect(wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1, kind: "railing" }).data.kind).toBe(
      "railing"
    );
  });

  it("wall reflects a custom thickness in its data", () => {
    const d = wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1, thickness: 10 }).data;
    expect(d.thickness).toBe(10);
  });

  it("wall's thickness slider is capped at MAX_SKIN_WALL_WIDTH", () => {
    const field = wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1 }).fields.find(
      (f) => f.name === "thickness"
    )!;
    expect((field.selector.number as { max: number }).max).toBe(MAX_SKIN_WALL_WIDTH);
  });

  it("wall reflects a custom height in its data and patches it", () => {
    const form = wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1, height: 120 });
    expect(form.data.height).toBe(120);
    expect(form.toPatch({ height: 120 })).toEqual({ height: 120 });
    expect(form.toPatch({ height: undefined })).toEqual({ height: undefined });
  });

  it("wall's height slider is capped at MAX_WALL_HEIGHT", () => {
    const field = wallForm({ id: "w", x1: 0, y1: 0, x2: 1, y2: 1 }).fields.find(
      (f) => f.name === "height"
    )!;
    expect((field.selector.number as { max: number }).max).toBe(MAX_WALL_HEIGHT);
  });

  it("project fields are required numbers with min 1", () => {
    const form = projectForm({ type: "t", width: 1000, height: 600 } as FloorplanCardConfig);
    const width = form.fields.find((x) => x.name === "width")!;
    expect(width.required).toBe(true);
    expect((width.selector.number as { min: number }).min).toBe(1);
  });

  it("rests both orientation overrides at \"same as above\" (issue #237)", () => {
    const form = projectDisplayForm({ type: "t", width: 1000, height: 600 } as FloorplanCardConfig);
    expect(form.data.rotationPortrait).toBe("");
    expect(form.data.rotationLandscape).toBe("");
    // Back to "same as above" clears the override.
    expect(form.toPatch({ rotationPortrait: "" })).toEqual({ rotationPortrait: undefined });
    expect(form.toPatch({ rotationPortrait: "270" })).toEqual({ rotationPortrait: 270 });
    // 0 is kept, unlike `rotation` — on a rotated plan it is a real answer.
    expect(form.toPatch({ rotationLandscape: "0" })).toEqual({ rotationLandscape: 0 });
  });

  it("reads an override written with no value as unset, not 0°", () => {
    // `rotationPortrait:` in YAML parses to null. Shown as 0° the editor would
    // not just display the wrong thing — saving this panel would write that 0
    // back as a real override, turning a stray empty key into an instruction
    // the plan never had. Same `== null` reasoning as resolvePlanRotation.
    const form = projectDisplayForm({
      type: "t",
      width: 1000,
      height: 600,
      rotation: 270,
      rotationPortrait: null,
      rotationLandscape: null,
    } as unknown as FloorplanCardConfig);
    expect(form.data.rotationPortrait).toBe("");
    expect(form.data.rotationLandscape).toBe("");
    // The base angle is untouched by the stray key.
    expect(form.data.rotation).toBe("270");
  });

  it("shows an override the config already has (issue #237)", () => {
    const form = projectDisplayForm({
      type: "t",
      width: 1000,
      height: 600,
      rotation: 270,
      rotationLandscape: 0,
    } as FloorplanCardConfig);
    expect(form.data.rotation).toBe("270");
    expect(form.data.rotationLandscape).toBe("0");
    expect(form.data.rotationPortrait).toBe("");
  });

  it("offers the zoom controls only while a tap still zooms (issue #222)", () => {
    const area = { id: "a", points: [{ x: 0, y: 0 }] } as Area;
    expect(areaForm(area).fields.map((x) => x.name)).toContain("fitZoom");
    // Its own tap_action has replaced the zoom, so a zoom level would be a
    // number that does nothing.
    const acting = { ...area, tap_action: { action: "toggle" } } as Area;
    const names = areaForm(acting).fields.map((x) => x.name);
    expect(names).not.toContain("fitZoom");
    expect(names).not.toContain("zoom");
  });

  it("shows the slider only once the room has stopped fitting (issue #222)", () => {
    const area = { id: "a", points: [{ x: 0, y: 0 }] } as Area;
    // Fitting: the toggle is on and there is no number to show.
    const fitted = areaForm(area);
    expect(fitted.data.fitZoom).toBe(true);
    expect(fitted.fields.map((x) => x.name)).not.toContain("zoom");
    // Chosen: the toggle is off and the slider shows what was chosen.
    const chosen = areaForm({ ...area, zoom: 8 } as Area);
    expect(chosen.data.fitZoom).toBe(false);
    expect(chosen.fields.map((x) => x.name)).toContain("zoom");
    expect(chosen.data.zoom).toBe(8);
  });

  it("lets a room pick an explicit 4, which the old sentinel could not (review of #222)", () => {
    // The bug this shape replaces: "fit" and an explicit 4 were the same
    // slider position, so a room whose fit is 1.15 — the ordinary case, and
    // the one the feature exists for — could never be told to zoom to 4.
    const area = { id: "a", points: [{ x: 0, y: 0 }], zoom: 4 } as Area;
    const form = areaForm(area);
    expect(form.data.fitZoom).toBe(false);
    expect(form.data.zoom).toBe(4);
    // And 4 survives a round trip instead of being stripped as a default.
    expect(form.toPatch({ zoom: 4 })).toEqual({ zoom: 4 });
  });

  it("keeps the fit toggle itself out of the config (issue #222)", () => {
    const form = areaForm({ id: "a", points: [{ x: 0, y: 0 }], zoom: 8 } as Area);
    // Turning the fit back on clears the number; the toggle never lands.
    expect(form.toPatch({ fitZoom: true })).toEqual({ zoom: undefined });
    // Turning it off leaves a real value behind for the slider to show.
    expect(form.toPatch({ fitZoom: false })).toEqual({ zoom: MAX_AREA_ZOOM_FIT });
    for (const p of [{ fitZoom: true }, { fitZoom: false }])
      expect("fitZoom" in form.toPatch(p)).toBe(false);
  });

  it("keeps a zoomed overlay scale of 1 out of the YAML (issue #222)", () => {
    const cfg = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    const form = projectDisplayForm(cfg);
    expect(form.data.zoomedOverlayScale).toBe(DEFAULT_ZOOMED_OVERLAY_SCALE);
    expect(form.toPatch({ zoomedOverlayScale: 1 })).toEqual({ zoomedOverlayScale: undefined });
    expect(form.toPatch({ zoomedOverlayScale: 1.5 })).toEqual({ zoomedOverlayScale: 1.5 });
  });

  it("rotation lives in the bottom-row display form, defaults to 0°, and patches as a number", () => {
    const form = projectDisplayForm({ type: "t", width: 1000, height: 600 } as FloorplanCardConfig);
    expect(form.fields.map((x) => x.name)).toEqual([
      "view",
      "appearance",
      "showViewControls",
      "showExport",
      "rotation",
      "rotationPortrait",
      "rotationLandscape",
      "overlayScale",
      "compactHeader",
      "zoomedOverlayAuto",
      "zoomedOverlayScale",
      "roomFocusControls",
      "roomFocusInterval",
      "zoomControls",
      "navigation3d",
      "offlineStyle",
    ]);
    expect(form.data.rotation).toBe("0");
    // 0 comes back as undefined so an unrotated plan stays out of the YAML.
    expect(form.toPatch({ rotation: "0" })).toEqual({ rotation: undefined });
    expect(form.toPatch({ rotation: "90" })).toEqual({ rotation: 90 });
    const rotated = projectDisplayForm({
      type: "t",
      width: 1000,
      height: 600,
      rotation: 270,
    } as FloorplanCardConfig);
    expect(rotated.data.rotation).toBe("270");
  });

  it("compact header is off by default and stays out of the YAML (issue #152)", () => {
    const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    expect(projectDisplayForm(base).data.compactHeader).toBe(false);
    expect(
      projectDisplayForm({ ...base, compactHeader: true } as FloorplanCardConfig).data
        .compactHeader
    ).toBe(true);
    expect(projectDisplayForm(base).toPatch({ compactHeader: false })).toEqual({
      compactHeader: undefined,
    });
    expect(projectDisplayForm(base).toPatch({ compactHeader: true })).toEqual({
      compactHeader: true,
    });
  });

  it("offline devices default to dimmed, which stays out of the YAML (issue #162)", () => {
    const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    const form = projectDisplayForm(base);
    expect(form.data.offlineStyle).toBe("dim");
    // Every mode the reporter's two mock-ups asked for, plus the way out.
    const field = form.fields.find((x) => x.name === "offlineStyle")!;
    const opts = (field.selector as { select: { options: { value: string }[] } }).select.options.map(
      (o) => o.value
    );
    expect(opts).toEqual(["dim", "strike", "none"]);
    expect(form.toPatch({ offlineStyle: "dim" })).toEqual({ offlineStyle: undefined });
    expect(form.toPatch({ offlineStyle: "strike" })).toEqual({ offlineStyle: "strike" });
    expect(form.toPatch({ offlineStyle: "none" })).toEqual({ offlineStyle: "none" });
    // A hand-edited junk value reads back as the default it renders as.
    expect(
      projectDisplayForm({ ...base, offlineStyle: "sparkle" } as unknown as FloorplanCardConfig).data
        .offlineStyle
    ).toBe("dim");
  });

  it("skin offers every built-in and keeps the default out of the YAML", () => {
    const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    const form = projectSkinForm(base);
    expect(form.fields.map((x) => x.name)).toEqual(["skin"]);
    const options = (form.fields[0].selector.select as { options: { value: string }[] }).options;
    expect(options.map((o) => o.value)).toEqual(SKINS.map((s) => s.id));
    expect(form.data.skin).toBe(DEFAULT_SKIN);
    expect(form.toPatch({ skin: DEFAULT_SKIN })).toEqual({ skin: undefined });
    expect(form.toPatch({ skin: "tron" })).toEqual({ skin: "tron" });
  });

  it("press effect offers all four and keeps the default out of the YAML (#134)", () => {
    const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    const form = projectPressForm(base);
    expect(form.fields.map((x) => x.name)).toEqual(["pressEffect"]);
    const options = (form.fields[0].selector.select as { options: { value: string; label: string }[] })
      .options;
    expect(options.map((o) => o.value)).toEqual(["scale", "ripple", "flash", "none"]);
    // A device already has its own "Ripple" toggle (the presence ring), so
    // this one is named apart from it.
    expect(options.find((o) => o.value === "ripple")!.label).toBe("Ink ripple");
    expect(form.data.pressEffect).toBe(DEFAULT_PRESS_EFFECT);
    expect(form.toPatch({ pressEffect: DEFAULT_PRESS_EFFECT })).toEqual({ pressEffect: undefined });
    expect(form.toPatch({ pressEffect: "ripple" })).toEqual({ pressEffect: "ripple" });
    // "None" is a choice, not an absence — it has to be written down.
    expect(form.toPatch({ pressEffect: "none" })).toEqual({ pressEffect: "none" });
  });

  it("press effect reads a junk value back as the default it renders as (#134)", () => {
    const form = projectPressForm({
      type: "t",
      width: 1000,
      height: 600,
      pressEffect: "sparkle",
    } as never);
    expect(form.data.pressEffect).toBe(DEFAULT_PRESS_EFFECT);
  });

  it("room tints offers off and automatic, and keeps off out of the YAML", () => {
    const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    const form = projectRoomTintsForm(base);
    expect(form.fields.map((x) => x.name)).toEqual(["roomTints"]);
    const options = (form.fields[0].selector.select as { options: { value: string }[] }).options;
    expect(options.map((o) => o.value)).toEqual(["off", "auto"]);
    expect(form.data.roomTints).toBe("off");
    expect(projectRoomTintsForm({ ...base, roomTints: "auto" }).data.roomTints).toBe("auto");
    expect(form.toPatch({ roomTints: "auto" })).toEqual({ roomTints: "auto" });
    expect(form.toPatch({ roomTints: "off" })).toEqual({ roomTints: undefined });
  });

  it("skin reads back a skin we don't ship as the default, matching what it renders as", () => {
    const form = projectSkinForm({
      type: "t",
      width: 1000,
      height: 600,
      skin: "nintendo",
    } as FloorplanCardConfig);
    expect(form.data.skin).toBe(DEFAULT_SKIN);
  });

  it("skin's helper describes the skin currently selected", () => {
    const tron = SKINS.find((s) => s.id === "tron")!;
    const form = projectSkinForm({
      type: "t",
      width: 1000,
      height: 600,
      skin: "tron",
    } as FloorplanCardConfig);
    expect(form.fields[0].helper).toBe(tron.description);
  });

  it("overlay scale shares that form, and records whichever value is chosen", () => {
    const form = projectDisplayForm({ type: "t", width: 1000, height: 600 } as FloorplanCardConfig);
    // A config with no key is an older plan, and shows the pixels it is drawn in.
    expect(form.data.overlayScale).toBe("fixed");
    // Neither value is omitted as "the default" — that habit is what let a
    // changed default restyle every plan in the field (issue #192). A plan says
    // how it renders, so opening this panel pins whatever it is already doing.
    expect(form.toPatch({ overlayScale: "plan" })).toEqual({ overlayScale: "plan" });
    expect(form.toPatch({ overlayScale: "fixed" })).toEqual({ overlayScale: "fixed" });
    // Patching one field must not invent a value for the other.
    expect(form.toPatch({ rotation: "90" })).toEqual({ rotation: 90 });
    const pinned = projectDisplayForm({
      type: "t",
      width: 1000,
      height: 600,
      overlayScale: "plan",
    } as FloorplanCardConfig);
    expect(pinned.data.overlayScale).toBe("plan");
    // Canvas units still lead the dropdown: they are what a new plan is made
    // with and what a plan generally wants.
    const field = form.fields.find((x) => x.name === "overlayScale")!;
    const opts = (field.selector as { select: { options: { value: string }[] } }).select.options.map(
      (o) => o.value
    );
    expect(opts).toEqual(["plan", "fixed"]);
  });

  it("does not invent an overlayScale for a plan that never set one", () => {
    // The whole editing lifecycle, because the claim "opening Display pins the
    // mode" turned out to be wrong and worth pinning down as a test rather than
    // as prose (review of #193). ha-form re-emits its whole data object; the
    // editor diffs that against `data` and patches only what changed. `data`
    // already carries the *normalized* mode, so an untouched dropdown never
    // differs from itself and nothing about the overlay reaches the config.
    const legacy = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
    const form = projectDisplayForm(legacy);
    const emitted = { ...form.data, rotation: "90" };
    const diff = diffFormValue(form.data, emitted, form.fields);
    expect(diff).toEqual({ rotation: "90" });
    expect(form.toPatch(diff)).toEqual({ rotation: 90 });
    // Opening and closing it, changing nothing, is a no-op all the way down.
    expect(diffFormValue(form.data, { ...form.data }, form.fields)).toEqual({});
    // Which is the behaviour to want: a plan's YAML gains a key when someone
    // chooses one, not because they looked at the panel. Choosing is what
    // records it — including choosing the mode the plan is already in.
    expect(form.toPatch({ overlayScale: "fixed" })).toEqual({ overlayScale: "fixed" });
  });

  it("image opacity appears only when an image is set", () => {
    expect(floorImageForm({ image: "x.png" } as Floor).fields.map((x) => x.name)).toContain(
      "imageOpacity"
    );
    expect(floorImageForm({} as Floor).fields.map((x) => x.name)).not.toContain("imageOpacity");
  });

  it("offers the fit only alongside an image, defaulting to stretch (issue #86)", () => {
    const withImage = floorImageForm({ image: "x.png" } as Floor);
    expect(withImage.fields.map((x) => x.name)).toContain("imageFit");
    expect(withImage.data.imageFit).toBe("stretch");
    expect(floorImageForm({} as Floor).fields.map((x) => x.name)).not.toContain("imageFit");
    expect(floorImageForm({ image: "x.png", imageFit: "contain" } as Floor).data.imageFit).toBe(
      "contain"
    );
  });

  it("drops the default fit from the config instead of writing it out", () => {
    const { toPatch } = floorImageForm({ image: "x.png" } as Floor);
    expect(toPatch({ imageFit: "stretch" }).imageFit).toBeUndefined();
    expect(toPatch({ imageFit: "cover" }).imageFit).toBe("cover");
    // Untouched keys must survive the patch — it rewrites one field, not the form.
    expect(toPatch({ imageFit: "stretch", imageOpacity: 0.5 }).imageOpacity).toBe(0.5);
  });
});

describe("openingForm — sash and shutter (issues #73 / #74)", () => {
  const win = { id: "w1", type: "window", x: 0, y: 0, length: 90, angle: 0 } as Opening;

  it("offers glazing on doors only — a window is glass by definition", () => {
    expect(openingForm(door).fields.map((x) => x.name)).toContain("glazed");
    expect(openingForm(win).fields.map((x) => x.name)).not.toContain("glazed");
    expect(openingForm(door).data.glazed).toBe(false);
    expect(openingForm(win).data.glazed).toBe(true);
    expect(openingForm({ ...door, glazed: true } as Opening).data.glazed).toBe(true);
    // Only a door's yes is worth writing down; its no is the default.
    expect(openingForm(door).toPatch({ glazed: true })).toEqual({ glazed: true });
    expect(openingForm(door).toPatch({ glazed: false })).toEqual({ glazed: undefined });
  });

  it("offers the sunlight switch on every opening, defaulting to letting it in", () => {
    // Unlike glazing, this one is not a fact about the material — it is the
    // author overruling the drawing, so both types can want it (#177).
    for (const o of [win, door]) {
      expect(openingForm(o).fields.map((x) => x.name)).toContain("sunlight");
      expect(openingForm(o).data.sunlight).toBe(true);
    }
    expect(openingForm({ ...door, sunlight: false } as Opening).data.sunlight).toBe(false);
    // On is the default, so only "off" reaches the YAML.
    expect(openingForm(door).toPatch({ sunlight: false })).toEqual({ sunlight: false });
    expect(openingForm(door).toPatch({ sunlight: true })).toEqual({ sunlight: undefined });
  });

  it("every swing opening offers a leaf count; only sliders and rollers don't", () => {
    const names = openingForm(win).fields.map((x) => x.name);
    expect(names).toContain("sash");
    // Doors too now: a double door is as ordinary as a double casement.
    expect(openingForm(door).fields.map((x) => x.name)).toContain("sash");
    expect(
      openingForm({ ...win, motion: "slide" } as Opening).fields.map((x) => x.name)
    ).not.toContain("sash");
    expect(
      openingForm({ ...win, motion: "roll" } as Opening).fields.map((x) => x.name)
    ).not.toContain("sash");
  });

  it("names the leaf count after what it is, and opens on this type's default", () => {
    const field = (o: Opening) => openingForm(o).fields.find((x) => x.name === "sash")!;
    expect(field(win).label).toBe("Sashes");
    expect(field(door).label).toBe("Leaves");
    expect(openingForm(win).data.sash).toBe("double");
    expect(openingForm(door).data.sash).toBe("single");
  });

  it("the hinge is offered only where there is one leaf to hang", () => {
    // A double is hinged at both jambs, so there is no side left to choose.
    expect(openingForm(win).fields.map((x) => x.name)).not.toContain("hinge");
    expect(openingForm(door).fields.map((x) => x.name)).toContain("hinge");
    expect(
      openingForm({ ...win, sash: "single" } as Opening).fields.map((x) => x.name)
    ).toContain("hinge");
    expect(
      openingForm({ ...door, sash: "double" } as Opening).fields.map((x) => x.name)
    ).not.toContain("hinge");
  });

  it("writes down only the value that isn't this type's default", () => {
    // The defaults run opposite ways, so the same patch means different things.
    expect(openingForm(win).toPatch({ sash: "single" })).toEqual({ sash: "single" });
    expect(openingForm(win).toPatch({ sash: "double" })).toEqual({ sash: undefined });
    expect(openingForm(door).toPatch({ sash: "double" })).toEqual({ sash: "double" });
    expect(openingForm(door).toPatch({ sash: "single" })).toEqual({ sash: undefined });
  });

  it("every opening offers a Shutter picker taking covers or contact sensors", () => {
    // Doors get shutters too (French/patio doors), and a hinged shutter
    // usually reports through a binary_sensor rather than a cover (#74).
    for (const o of [win, door]) {
      const f = openingForm(o).fields.find((x) => x.name === "shutterEntity");
      expect(f).toBeDefined();
      expect(f!.selector).toEqual({
        entity: { filter: [{ domain: ["cover", "binary_sensor"] }] },
      });
    }
  });

  it("the shutter type appears only once one is bound, and defaults per domain", () => {
    expect(openingForm(win).fields.map((x) => x.name)).not.toContain("shutterStyle");
    const contact = openingForm({ ...win, shutterEntity: "binary_sensor.shutter" } as Opening);
    expect(contact.fields.map((x) => x.name)).toContain("shutterStyle");
    expect(contact.data.shutterStyle).toBe("swing");
    const roller = openingForm({ ...win, shutterEntity: "cover.tapparella" } as Opening);
    expect(roller.data.shutterStyle).toBe("roll");
    // An explicit choice overrides the domain default either way.
    expect(
      openingForm({ ...win, shutterEntity: "cover.x", shutterStyle: "swing" } as Opening).data
        .shutterStyle
    ).toBe("swing");
  });

  it("patches map back to config shape (double stays out of the YAML)", () => {
    const form = openingForm(win);
    expect(form.toPatch({ sash: "single" })).toEqual({ sash: "single" });
    expect(form.toPatch({ sash: "double" })).toEqual({ sash: undefined });
    expect(form.data.sash).toBe("double");
    expect(openingForm({ ...win, sash: "single" } as Opening).data.sash).toBe("single");
  });
});

describe("openingForm — shutter invert and side (issue #74 follow-up)", () => {
  const win = { id: "w1", type: "window", x: 0, y: 0, length: 90, angle: 0 } as Opening;
  const hinged = { ...win, shutterEntity: "binary_sensor.persiana" } as Opening;
  const roller = { ...win, shutterEntity: "cover.tapparella" } as Opening;
  const names = (o: Opening) => openingForm(o).fields.map((f) => f.name);

  it("offers Invert shutter only once a shutter is bound", () => {
    expect(names(win)).not.toContain("shutterInvert");
    expect(names(hinged)).toContain("shutterInvert");
    expect(names(roller)).toContain("shutterInvert");
  });

  it("keeps it separate from the opening's own Invert", () => {
    // A reed contact on the shutter and the window's own sensor routinely
    // disagree about which way round `on` means open.
    const both = { ...hinged, entity: "binary_sensor.win" } as Opening;
    expect(names(both)).toContain("invert");
    expect(names(both)).toContain("shutterInvert");
    expect(openingForm({ ...both, shutterInvert: true, invert: false } as Opening).data)
      .toMatchObject({ shutterInvert: true, invert: false });
  });

  it("says which animation each invert flips, so the pair can be told apart", () => {
    // Stacked one above the other, "Invert" and "Invert shutter" left you
    // guessing which switch drove which layer.
    const both = { ...hinged, entity: "binary_sensor.win" } as Opening;
    const labels = new Map(openingForm(both).fields.map((f) => [f.name, f.label]));
    expect(labels.get("invert")).toBe("Invert window animation");
    expect(labels.get("shutterInvert")).toBe("Invert shutter animation");
    // …and the opening's own switch is named after what it actually moves.
    const door = { ...both, type: "door" } as Opening;
    expect(new Map(openingForm(door).fields.map((f) => [f.name, f.label])).get("invert")).toBe(
      "Invert door animation"
    );
  });

  it("offers the opening's own badge, opt-in and only once bound", () => {
    const bound = { ...win, entity: "cover.garage" } as Opening;
    expect(names(win)).not.toContain("showIcon");
    expect(names(bound)).toContain("showIcon");
    // The glyph override is only worth asking once the badge is drawn.
    expect(names(bound)).not.toContain("icon");
    expect(names({ ...bound, showIcon: true } as Opening)).toContain("icon");
    // Off is the default, so only "on" is worth writing down — the mirror of
    // the shutter badge, which defaults the other way.
    const { toPatch, data } = openingForm(bound);
    expect(data.showIcon).toBe(false);
    expect(toPatch({ showIcon: true })).toEqual({ showIcon: true });
    expect(toPatch({ showIcon: false })).toEqual({ showIcon: undefined, icon: undefined });
  });

  it("drops the badge with the entity it was badging", () => {
    const { toPatch } = openingForm({ ...win, entity: "cover.garage", showIcon: true } as Opening);
    expect(toPatch({ entity: "" })).toEqual({
      entity: "",
      showIcon: undefined,
      icon: undefined,
    });
    // Binding a different entity keeps it: the badge is still wanted.
    expect(toPatch({ entity: "cover.other" })).toEqual({ entity: "cover.other" });
  });

  it("asks which side only for hinged panels", () => {
    // The roll curtain is symmetric about the wall line, so the answer would
    // change nothing on screen.
    expect(names(hinged)).toContain("shutterSide");
    expect(names(roller)).not.toContain("shutterSide");
    // …and it follows the explicit style, not just the entity's domain.
    expect(names({ ...roller, shutterStyle: "swing" } as Opening)).toContain("shutterSide");
    expect(names({ ...hinged, shutterStyle: "roll" } as Opening)).not.toContain("shutterSide");
  });

  it("reads the side back off shutterFlipV", () => {
    expect(openingForm(hinged).data.shutterSide).toBe("far");
    expect(openingForm({ ...hinged, shutterFlipV: true } as Opening).data.shutterSide).toBe("near");
  });

  it("patches the side and the invert back into config keys", () => {
    const { toPatch } = openingForm(hinged);
    expect(toPatch({ shutterSide: "near" })).toEqual({ shutterFlipV: true });
    // "far" is the default, so it stays out of the YAML.
    expect(toPatch({ shutterSide: "far" })).toEqual({ shutterFlipV: undefined });
    expect(toPatch({ shutterInvert: true })).toEqual({ shutterInvert: true });
    expect(toPatch({ shutterInvert: false })).toEqual({ shutterInvert: undefined });
  });

  it("clearing the shutter clears everything that only meant something with it", () => {
    const decorated = {
      ...hinged,
      shutterStyle: "swing",
      shutterFlipV: true,
      shutterInvert: true,
      shutterActiveColor: "#ff0000",
    } as Opening;
    // Left behind, a stale invert or side would silently reapply to whatever
    // shutter is bound next.
    expect(openingForm(decorated).toPatch({ shutterEntity: undefined })).toEqual({
      shutterEntity: undefined,
      shutterStyle: undefined,
      shutterFlipV: undefined,
      shutterInvert: undefined,
      shutterActiveColor: undefined,
    });
  });

  it("binding a different shutter keeps its settings", () => {
    expect(openingForm(hinged).toPatch({ shutterEntity: "cover.other" })).toEqual({
      shutterEntity: "cover.other",
    });
  });
});

describe("openingForm — actions (issue #74 follow-up)", () => {
  const win = { id: "w1", type: "window", x: 0, y: 0, length: 90, angle: 0 } as Opening;
  const names = (o: Opening) => openingForm(o).fields.map((f) => f.name);
  const gestures = ["tap_action", "hold_action", "double_tap_action"];
  /** A cover that can open and close; everything else reports no features. */
  const toggleable = (id: string) => (id.startsWith("cover.") ? 3 : 0);
  const defaultOf = (o: Opening, name: string, featuresOf?: (id: string) => number) =>
    (openingForm(o, featuresOf).fields.find((f) => f.name === name)!.selector as {
      ui_action: { default_action: string };
    }).ui_action.default_action;

  it("offers no actions until there is something to act on", () => {
    for (const g of gestures) expect(names(win)).not.toContain(g);
  });

  it("offers all three once either entity is bound", () => {
    for (const g of gestures) {
      expect(names({ ...win, entity: "binary_sensor.win" } as Opening)).toContain(g);
      // A shutter-only opening is pressable too, so it gets them as well.
      expect(names({ ...win, shutterEntity: "cover.tapparella" } as Opening)).toContain(g);
    }
  });

  it("the tap default names what the card would actually do", () => {
    const cover = { ...win, entity: "cover.win" } as Opening;
    expect(defaultOf(cover, "tap_action", toggleable)).toBe("toggle");
    // Without a features lookup the form can only say "no features", and a
    // cover it cannot open reads more-info — same as the card would do.
    expect(defaultOf(cover, "tap_action")).toBe("more-info");
    expect(defaultOf({ ...win, entity: "binary_sensor.win" } as Opening, "tap_action", toggleable))
      .toBe("more-info");
    // A shutter-only opening taps its shutter, since nothing else is bound.
    expect(
      defaultOf({ ...win, shutterEntity: "cover.tapparella" } as Opening, "tap_action", toggleable)
    ).toBe("toggle");
  });

  it("hold defaults to more-info only when there is a shutter to reach", () => {
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    expect(defaultOf(both, "hold_action", toggleable)).toBe("more-info");
    expect(defaultOf({ ...win, entity: "binary_sensor.win" } as Opening, "hold_action")).toBe("none");
    expect(defaultOf({ ...win, shutterEntity: "cover.s" } as Opening, "hold_action")).toBe("none");
  });

  it("offers the icon switch whenever a shutter is bound, and the glyph only while it is on", () => {
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    const alone = { ...win, shutterEntity: "cover.s" } as Opening;
    expect(names({ ...win, entity: "binary_sensor.win" } as Opening)).not.toContain("showShutterIcon");
    // A shutter with no window contact behind it (issue #293): the switch is
    // offered, off, and the glyph waits for it.
    expect(names(alone)).toContain("showShutterIcon");
    expect(names(alone)).not.toContain("shutterIcon");
    expect(names({ ...alone, showShutterIcon: true } as Opening)).toContain("shutterIcon");
    expect(names(both)).toContain("showShutterIcon");
    expect(names(both)).toContain("shutterIcon");
    // Nothing drawn, nothing to restyle.
    expect(names({ ...both, showShutterIcon: false } as Opening)).not.toContain("shutterIcon");
    expect(names({ ...both, showShutterIcon: false } as Opening)).toContain("showShutterIcon");
  });

  it("reads the switch back as its default unless it was turned the other way", () => {
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    const alone = { ...win, shutterEntity: "cover.s" } as Opening;
    expect(openingForm(alone).data.showShutterIcon).toBe(false);
    expect(openingForm({ ...alone, showShutterIcon: true } as Opening).data.showShutterIcon).toBe(
      true
    );
    expect(openingForm(both).data.showShutterIcon).toBe(true);
    expect(openingForm({ ...both, showShutterIcon: false } as Opening).data.showShutterIcon).toBe(
      false
    );
    expect(openingForm(both).data.shutterIcon).toBe("");
    expect(openingForm({ ...both, shutterIcon: "mdi:mine" } as Opening).data.shutterIcon).toBe(
      "mdi:mine"
    );
  });

  it("writes down only the off switch, and drops both with the shutter", () => {
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    const { toPatch } = openingForm(both);
    // Off takes the glyph override with it, as Show icon takes `icon`.
    expect(toPatch({ showShutterIcon: false })).toEqual({
      showShutterIcon: false,
      shutterIcon: undefined,
    });
    expect(toPatch({ showShutterIcon: true })).toEqual({ showShutterIcon: undefined });
    expect(toPatch({ shutterIcon: "mdi:mine" })).toEqual({ shutterIcon: "mdi:mine" });
    // A shutter alone defaults the other way, so only "on" is written (issue #293).
    const alone = openingForm({ ...win, shutterEntity: "cover.s" } as Opening).toPatch;
    expect(alone({ showShutterIcon: true })).toEqual({ showShutterIcon: true });
    expect(alone({ showShutterIcon: false })).toEqual({
      showShutterIcon: undefined,
      shutterIcon: undefined,
    });
    const cleared = openingForm({
      ...both,
      showShutterIcon: false,
      shutterIcon: "mdi:mine",
    } as Opening).toPatch({ shutterEntity: undefined });
    expect(cleared.showShutterIcon).toBeUndefined();
    expect(cleared.shutterIcon).toBeUndefined();
  });

  it("judges the stored switch against the entity the patch leaves behind (#304 review)", () => {
    const aloneOn = { ...win, shutterEntity: "cover.s", showShutterIcon: true } as Opening;
    const bothOff = {
      ...win,
      entity: "binary_sensor.win",
      shutterEntity: "cover.s",
      showShutterIcon: false,
    } as Opening;
    // Binding the window contact makes "on" the default, so the stored true goes.
    expect(openingForm(aloneOn).toPatch({ entity: "binary_sensor.win" })).toEqual({
      entity: "binary_sensor.win",
      showShutterIcon: undefined,
    });
    // Clearing it makes "off" the default, so the stored false goes.
    expect(openingForm(bothOff).toPatch({ entity: undefined })).toMatchObject({
      entity: undefined,
      showShutterIcon: undefined,
    });
    // A stored answer that still differs from the new default is left alone.
    expect(
      openingForm({ ...aloneOn, showShutterIcon: false } as Opening).toPatch({
        entity: "binary_sensor.win",
      })
    ).toEqual({ entity: "binary_sensor.win" });
    // Both in one consolidated patch: the switch is judged by the new entity.
    const alone = openingForm({ ...win, shutterEntity: "cover.s" } as Opening);
    expect(alone.toPatch({ entity: "binary_sensor.win", showShutterIcon: true })).toEqual({
      entity: "binary_sensor.win",
      showShutterIcon: undefined,
    });
    expect(alone.toPatch({ entity: "binary_sensor.win", showShutterIcon: false })).toEqual({
      entity: "binary_sensor.win",
      showShutterIcon: false,
      shutterIcon: undefined,
    });
  });

  it("drops the shutter glyph override with a badge the patch hides (#304 review)", () => {
    const both = {
      ...win,
      entity: "binary_sensor.win",
      shutterEntity: "cover.s",
      shutterIcon: "mdi:mine",
    } as Opening;
    // Switched off, and switched off in the same breath as a new glyph: off wins.
    expect(openingForm(both).toPatch({ showShutterIcon: false }).shutterIcon).toBeUndefined();
    expect(
      openingForm(both).toPatch({ showShutterIcon: false, shutterIcon: "mdi:other" })
    ).toMatchObject({ shutterIcon: undefined });
    // The contact cleared from under a badge that was only on by default: it
    // hides, so the glyph goes.
    const cleared = openingForm(both).toPatch({ entity: undefined });
    expect("shutterIcon" in cleared && cleared.shutterIcon === undefined).toBe(true);
    // …but not from under one switched on explicitly, which stays shown.
    expect(
      openingForm({ ...both, showShutterIcon: true } as Opening).toPatch({ entity: undefined })
    ).not.toHaveProperty("shutterIcon");
    // Turning it on, or binding a contact that shows it, leaves the glyph alone.
    expect(openingForm(both).toPatch({ showShutterIcon: true })).not.toHaveProperty("shutterIcon");
    expect(
      openingForm({ ...win, shutterEntity: "cover.s", showShutterIcon: true, shutterIcon: "mdi:mine" } as Opening)
        .toPatch({ entity: "binary_sensor.win" })
    ).not.toHaveProperty("shutterIcon");
  });

  it("offers the tap target only with two entities to choose between", () => {
    expect(names({ ...win, entity: "binary_sensor.win" } as Opening)).not.toContain("tapTarget");
    expect(names({ ...win, shutterEntity: "cover.s" } as Opening)).not.toContain("tapTarget");
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    expect(names(both)).toContain("tapTarget");
    expect(openingForm(both).data.tapTarget).toBe("opening");
    expect(openingForm({ ...both, tapTarget: "shutter" } as Opening).data.tapTarget).toBe("shutter");
  });

  it("names the opening's own half after what it is", () => {
    const label = (o: Opening) =>
      (openingForm(o).fields.find((f) => f.name === "tapTarget")!.selector as {
        select: { options: { value: string; label: string }[] };
      }).select.options[0].label;
    const bound = { entity: "binary_sensor.x", shutterEntity: "cover.s" };
    expect(label({ ...win, ...bound } as Opening)).toBe("The window");
    expect(label({ ...win, ...bound, type: "door" } as Opening)).toBe("The door");
  });

  it("the tap default follows the chosen target", () => {
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    expect(defaultOf(both, "tap_action", toggleable)).toBe("more-info");
    // Pointing it at an open/close cover still reads more-info: the choice
    // opens the shutter's dialog rather than driving the motor.
    expect(defaultOf({ ...both, tapTarget: "shutter" } as Opening, "tap_action", toggleable)).toBe(
      "more-info"
    );
  });

  it("keeps the default out of the YAML and drops it with the shutter", () => {
    const both = { ...win, entity: "binary_sensor.win", shutterEntity: "cover.s" } as Opening;
    const { toPatch } = openingForm(both);
    expect(toPatch({ tapTarget: "shutter" })).toEqual({ tapTarget: "shutter" });
    expect(toPatch({ tapTarget: "opening" })).toEqual({ tapTarget: undefined });
    // Unbinding the shutter leaves nothing to lead with.
    expect(
      openingForm({ ...both, tapTarget: "shutter" } as Opening).toPatch({ shutterEntity: undefined })
        .tapTarget
    ).toBeUndefined();
  });

  it("double-tap always defaults to nothing", () => {
    const both = { ...win, entity: "cover.win", shutterEntity: "cover.s" } as Opening;
    expect(defaultOf(both, "double_tap_action", toggleable)).toBe("none");
  });

  it("round-trips the configured actions untouched", () => {
    const tap = { action: "toggle", entity: "cover.s" };
    const o = { ...win, entity: "binary_sensor.win", tap_action: tap } as Opening;
    expect(openingForm(o).data.tap_action).toBe(tap);
    expect(openingForm(o).data.hold_action).toBeUndefined();
    expect(openingForm(o).toPatch({ tap_action: tap })).toEqual({ tap_action: tap });
    // A configured tap replaces the default the field would otherwise name.
    expect(defaultOf(o, "tap_action", toggleable)).toBe("toggle");
  });
});

describe("area scoping never traps you (issue reported on #83)", () => {
  const item = { id: "i", entity: "", kind: "light", x: 0, y: 0 } as FloorItem;

  it("outside every area, and inside an empty one, nothing is filtered", () => {
    // No scope at all — the element sits outside every area.
    expect(itemEntityForm(item).fields.find((x) => x.name === "entity")!.selector).toEqual({
      entity: {},
    });
    // Inside an area whose HA area has no entities: same, unfiltered.
    expect(
      itemEntityForm(item, { entities: [], name: "Spare" }).fields.find((x) => x.name === "entity")!
        .selector
    ).toEqual({ entity: {} });
  });
});

describe("projectDeadSpaceForm (issue #88)", () => {
  const cfg = (extra = {}) =>
    ({ type: "custom:home-plan-card", width: 100, height: 100, ...extra }) as FloorplanCardConfig;

  it("reads back off by default", () => {
    expect(projectDeadSpaceForm(cfg()).data).toEqual({ showDeadSpaces: false });
    expect(projectDeadSpaceForm(cfg({ showDeadSpaces: true })).data).toEqual({
      showDeadSpaces: true,
    });
  });

  it("keeps the option out of the YAML while it is off", () => {
    const { toPatch } = projectDeadSpaceForm(cfg({ showDeadSpaces: true }));
    expect(toPatch({ showDeadSpaces: false })).toEqual({ showDeadSpaces: undefined });
    expect(toPatch({ showDeadSpaces: true })).toEqual({ showDeadSpaces: true });
  });
});

describe("projectReliefForm", () => {
  const cfg = (extra = {}) =>
    ({ type: "custom:home-plan-card", width: 100, height: 100, ...extra }) as FloorplanCardConfig;
  const names = (c: FloorplanCardConfig) => projectReliefForm(c).fields.map((f) => f.name);

  it("asks only whether to let the light in, until it is let in", () => {
    expect(names(cfg())).toEqual(["ambientDaylight", "sunlight"]);
  });

  it("reveals north and the sun once the light is let in", () => {
    expect(names(cfg({ sunlight: true }))).toEqual([
      "ambientDaylight",
      "sunlight",
      "north",
      "sunShade",
      "sunReach",
      "sunFollows",
      // A sun that sets leaves a night for the moon (issue #201)…
      "moonlight",
      // …and following it reads the sky, so its clouds can be asked for.
      "cloudCoverEntity",
    ]);
    // The angle itself only appears once the light is pinned — while it
    // follows the sun, the angle is not ours to choose.
    expect(names(cfg({ sunlight: true, sunBearing: 120 }))).toContain("sunBearing");
    expect(projectReliefForm(cfg({ sunlight: true })).data.sunFollows).toBe(true);
    expect(projectReliefForm(cfg({ sunlight: true, sunBearing: 120 })).data.sunFollows).toBe(false);
  });

  it("switching to the real sun is the *absence* of a bearing", () => {
    const { toPatch } = projectReliefForm(cfg({ sunlight: true, sunBearing: 120 }));
    expect(toPatch({ sunFollows: true })).toEqual({ sunBearing: undefined });
    // Turning it back off restores the stated angle rather than inventing one.
    expect(toPatch({ sunFollows: false })).toEqual({ sunBearing: 120 });
    expect(projectReliefForm(cfg({ sunlight: true })).toPatch({ sunFollows: false })).toEqual({
      sunBearing: DEFAULT_SUN_BEARING,
    });
  });

  it("offers the reach as a slider, and keeps its default out of the YAML", () => {
    // The whole point of #185 is that the right distance is a matter of taste,
    // so it has to be reachable without hand-editing YAML.
    const f = projectReliefForm(cfg({ sunlight: true }));
    expect(f.data.sunReach).toBe(SUN_REACH);
    expect(f.toPatch({ sunReach: SUN_REACH })).toStrictEqual({ sunReach: undefined });
    expect(f.toPatch({ sunReach: 0.6 })).toStrictEqual({ sunReach: 0.6 });
    // Nothing to reach with the light off.
    expect(projectReliefForm(cfg({})).fields.map((x) => x.name)).not.toContain("sunReach");
  });

  it("shutting the sun out takes everything it aimed and painted with it", () => {
    // Left behind they would sit in the YAML meaning nothing, and come back
    // stale the next time the light is let in. The colours are the ones worth
    // pinning: they are set by their own rows rather than by this form, so
    // nothing else is watching this switch on their behalf.
    expect(
      projectReliefForm(
        cfg({
          sunlight: true,
          north: 90,
          sunBearing: 10,
          sunShade: false,
          sunlightColor: "#ff0",
          sunShadeColor: "#00f",
        })
      ).toPatch({ sunlight: false })
      // toStrictEqual, not toEqual: toEqual treats a key whose value is
      // undefined as absent, so it cannot tell "cleared" from "never
      // mentioned" — which is the only thing this test is about, and it
      // passed against the unfixed code until it was written this way.
    ).toStrictEqual({
      sunlight: undefined,
      north: undefined,
      sunBearing: undefined,
      sunReach: undefined,
      sunShade: undefined,
      sunlightColor: undefined,
      sunShadeColor: undefined,
      moonlight: undefined,
      // With ambient daylight off too, nothing is left to read the clouds.
      cloudCoverEntity: undefined,
    });
  });

  it("says what following the sun costs, since it is what turns the light off", () => {
    const f = projectReliefForm(cfg({ sunlight: true })).fields.find((x) => x.name === "sunFollows")!;
    expect(f.helper).toContain("night");
  });

  it("can draw the light without the shade, and only writes that down", () => {
    expect(projectReliefForm(cfg({ sunlight: true })).data.sunShade).toBe(true);
    expect(projectReliefForm(cfg({ sunlight: true, sunShade: false })).data.sunShade).toBe(false);
    const { toPatch } = projectReliefForm(cfg({ sunlight: true }));
    expect(toPatch({ sunShade: true })).toEqual({ sunShade: undefined });
    expect(toPatch({ sunShade: false })).toEqual({ sunShade: false });
  });

  it("keeps due north out of the YAML, being the default", () => {
    const { toPatch } = projectReliefForm(cfg({ sunlight: true }));
    expect(toPatch({ north: 0 })).toEqual({ north: undefined });
    expect(toPatch({ north: 45 })).toEqual({ north: 45 });
    expect(toPatch({ wallHeight: 60 })).toEqual({ wallHeight: 60 });
  });
});

describe("projectSunForm (issue #113)", () => {
  const cfg = (extra = {}) =>
    ({ type: "custom:home-plan-card", width: 100, height: 100, ...extra }) as FloorplanCardConfig;

  it("hides the brightness sliders until the option is on", () => {
    const names = (c: FloorplanCardConfig) => projectSunForm(c).fields.map((f) => f.name);
    expect(names(cfg())).toEqual(["sunDimming"]);
    expect(names(cfg({ sunDimming: true }))).toEqual([
      "sunDimming",
      "sunBrightnessMin",
      "sunBrightnessMax",
    ]);
  });

  it("presents the effective defaults", () => {
    expect(projectSunForm(cfg()).data).toMatchObject({
      sunDimming: false,
      sunBrightnessMin: 0.45,
      sunBrightnessMax: 1,
    });
    expect(projectSunForm(cfg({ sunDimming: true, sunBrightnessMin: 0.2 })).data)
      .toMatchObject({ sunDimming: true, sunBrightnessMin: 0.2 });
  });

  it("switching off clears the sliders it dragged along, not just the toggle", () => {
    const { toPatch } = projectSunForm(cfg({ sunDimming: true }));
    expect(toPatch({ sunDimming: false })).toEqual({
      sunDimming: undefined,
      sunBrightnessMin: undefined,
      sunBrightnessMax: undefined,
    });
    // Leaving them behind would resurrect stale values on re-enable.
    expect(toPatch({ sunDimming: true }).sunDimming).toBe(true);
    expect(toPatch({ sunBrightnessMin: 0.3 })).toEqual({ sunBrightnessMin: 0.3 });
  });
});

describe("areaForm — actions on rooms (issue #181)", () => {
  const area = (extra: Partial<Area> = {}): Area =>
    ({ id: "a", points: [{ x: 0, y: 0 }], ...extra }) as Area;

  it("offers the three gestures on every room", () => {
    const names = areaForm(area()).fields.map((x) => x.name);
    expect(names).toContain("tap_action");
    expect(names).toContain("hold_action");
    expect(names).toContain("double_tap_action");
  });

  it("says what tap costs — the zoom — and how to keep it", () => {
    const tap = areaForm(area()).fields.find((x) => x.name === "tap_action")!;
    expect(tap.helper).toContain("zoom");
    expect(tap.helper).toContain("hold");
  });

  it("carries the stored actions, and leaves unset ones unset", () => {
    expect(areaForm(area()).data.tap_action).toBeUndefined();
    const d = areaForm(area({ tap_action: { action: "toggle" } })).data;
    expect(d.tap_action).toEqual({ action: "toggle" });
    expect(d.hold_action).toBeUndefined();
  });

  it("does not disturb the highlight default it shares a toPatch with", () => {
    const form = areaForm(area({ entity: "light.k" }));
    expect(form.toPatch({ highlight: "fill" })).toEqual({ highlight: undefined });
    expect(form.toPatch({ tap_action: { action: "toggle" } })).toEqual({
      tap_action: { action: "toggle" },
    });
  });
});

// The panels are grouped by lists of field names living in editor.ts. A field
// the form produces that no group names would silently stop being editable —
// it would simply never render, with nothing failing. These lists are copied
// from FloorplanCardEditor's static group tables; the test is that every field
// each form can produce appears in exactly one of them.
describe("every field lands in exactly one panel group", () => {
  const OPENING_GROUPS = [
    [
      "type",
      "motion",
      "length",
      "width",
      "ceilingHeight",
      "sill",
      "openingHeight", "paneCount", "doorPanelCount",
      ...Array.from({ length: 8 }, (_, i) => ["Height", "Material"].map(k => `doorPanel${i}${k}`)).flat(),
      ...Array.from({ length: 8 }, (_, i) => ["Height", "Motion", "Entity", "Invert"].map(k => `pane${i}${k}`)).flat(),
      "sash",
      "sashSpan",
      "hinge",
      "opens",
      "slide",
      "style",
      "angle",
    ],
    ["entity", "secondaryEntity", "tiltEntity", "tiltThreshold", "tiltFull", "invert"],
    ["glazed", "sunlight"],
    [
      "shutterEntity",
      "shutterStyle",
      "shutterSide",
      "shutterSecondaryEntity",
      "shutterInvert",
      "showShutterIcon",
      "shutterIcon",
    ],
    ["showIcon", "icon"],
    ["tapTarget", "tap_action", "hold_action", "double_tap_action"],
  ];
  const FURNITURE_GROUPS = [
    ["type", "hand", "w", "h", "height3d", "elevationFrom", "angle"],
    ["entity", "invert"],
    ["goToFloor", "tap_action", "hold_action", "double_tap_action", "showIcon"],
  ];
  const TRACKER_GROUPS = [["w", "h", "x", "y", "angle"], ["dotSize"]];
  const AREA_GROUPS = [
    ["zoneKind", "showName", "labelSize"],
    ["entity"],
    ["highlight", "opacity", "activeOpacity"],
    ["fitZoom", "zoom", "tap_action", "hold_action", "double_tap_action"],
  ];
  const ROOF_GROUPS = [["type", "highSide", "ridge", "height", "overhang", "elevation"]];

  const check = (fields: { name: string }[], groups: string[][], what: string) => {
    const grouped = groups.flat();
    const dupes = grouped.filter((n, i) => grouped.indexOf(n) !== i);
    expect({ what, dupes }).toEqual({ what, dupes: [] });
    const ungrouped = fields.map((f) => f.name).filter((n) => !grouped.includes(n));
    expect({ what, ungrouped }).toEqual({ what, ungrouped: [] });
  };

  it("covers every opening field, across every shape an opening can take", () => {
    const base = { id: "o", type: "door", x: 0, y: 0, length: 90, angle: 0 } as Opening;
    // Walk the variants that reveal conditional fields, so the union of
    // everything an opening can offer is checked rather than one example.
    for (const extra of [
      {},
      { entity: "binary_sensor.a" },
      { type: "window", entity: "binary_sensor.a" },
      { type: "window", sash: "single", entity: "binary_sensor.a" },
      { motion: "slide", sliderStyle: "biparting", entity: "binary_sensor.a" },
      { motion: "roll", entity: "cover.g" },
      { type: "window", motion: "fixed" },
      { type: "window", sash: "single", sashSpan: 0.4 },
      { type: "window", sill: 0 },
      { shutterEntity: "binary_sensor.s", shutterStyle: "swing" },
      { shutterEntity: "cover.s", shutterStyle: "roll", entity: "binary_sensor.a" },
      { entity: "binary_sensor.a", showIcon: true },
      { shutterEntity: "binary_sensor.s", showShutterIcon: true },
      // The roof light, which is the only shape offering `width` and
      // `ceilingHeight` — so without it here those two names sit in the group
      // table unchecked, and could be dropped or misspelled with nothing
      // failing while the controls quietly stopped rendering.
      { type: "skylight", width: 60 },
      { type: "skylight", width: 60, entity: "cover.velux" },
      { type: "skylight", width: 60, shutterEntity: "cover.blind", entity: "cover.velux" },
      { type: "passage" },
      { type: "passage", entity: "binary_sensor.hall_motion", showIcon: true },
    ]) {
      check(openingForm({ ...base, ...extra } as Opening).fields, OPENING_GROUPS, JSON.stringify(extra));
    }
  });

  it("covers every project field — offlineStyle is sliced away from its form", () => {
    // projectDisplayForm still owns rotation / overlayScale / compactHeader /
    // offlineStyle as one form with one toPatch, but the panel renders the
    // first three under View → Rotation and Size (issue #433) and the last
    // under "Devices". Miss it in every slice and the control silently
    // disappears.
    const VIEW = [
      "view",
      "appearance",
      "showViewControls",
      "showExport",
      "furniture3d",
      "furnitureSeparateSection",
      "furnitureSectionHeight",
      "wallHeight",
      "wallOpacity",
    ];
    const ROTATION = ["rotation", "rotationPortrait", "rotationLandscape"];
    const SIZE = ["overlayScale", "overlayMinWidth", "compactHeader"];
    const ROOMS = ["zoomedOverlayAuto", "zoomedOverlayScale", "roomFocusControls", "roomFocusInterval", "zoomControls", "navigation3d"];
    const DEVICES = ["offlineStyle"];
    // Canvas units, so the conditional overlayMinWidth field is produced too,
    // and 3D with detailed furniture cut separately, so the wall fields and
    // all three furniture fields are.
    const cfg = {
      type: "t",
      width: 1000,
      height: 600,
      overlayScale: "plan",
      view: "3d",
      furniture3d: true,
      furnitureSeparateSection: true,
    } as FloorplanCardConfig;
    check(projectDisplayForm(cfg).fields, [VIEW, ROTATION, SIZE, ROOMS, DEVICES], "project display");
    // Every slice resolves, and none can emit another's key.
    for (const slice of [VIEW, ROTATION, SIZE, ROOMS, DEVICES]) {
      expect(formSlice(projectDisplayForm(cfg), slice).fields.map((f) => f.name)).toEqual(slice);
    }
    // The slices together are the old single list, in the same order.
    expect(projectDisplayForm(cfg).fields.map((f) => f.name).filter((n) => n !== "offlineStyle")).toEqual([
      ...VIEW,
      ...ROTATION,
      ...SIZE,
      ...ROOMS,
    ]);
  });

  it("covers every furniture, tracker, area and roof field", () => {
    const f = { id: "f", type: "sofa", x: 0, y: 0, w: 40, h: 40 } as Furniture;
    check(furnitureForm(f).fields, FURNITURE_GROUPS, "furniture");
    check(
      furnitureForm({ ...f, type: "sectional", entity: "sensor.a" } as Furniture).fields,
      FURNITURE_GROUPS,
      "furniture sectional"
    );
    check(
      furnitureForm({ ...f, tap_action: { action: "toggle" } } as Furniture).fields,
      FURNITURE_GROUPS,
      "furniture with an action"
    );
    const tr = { id: "t", x: 0, y: 0, w: 10, h: 10 } as Tracker;
    check(trackerForm(tr).fields, TRACKER_GROUPS, "tracker");
    const a = { id: "a", points: [{ x: 0, y: 0 }] } as Area;
    check(areaForm(a).fields, AREA_GROUPS, "area");
    check(areaForm({ ...a, entity: "light.a", haArea: "kitchen" } as Area).fields, AREA_GROUPS, "area linked");
    const r = { id: "r", type: "gable", points: [{ x: 0, y: 0 }] } as Roof;
    check(roofForm(r).fields, ROOF_GROUPS, "roof gable");
    check(roofForm({ ...r, type: "shed" } as Roof).fields, ROOF_GROUPS, "roof shed");
    check(roofForm({ ...r, type: "flat" } as Roof).fields, ROOF_GROUPS, "roof flat");
    check(roofForm({ ...r, type: "hip" } as Roof).fields, ROOF_GROUPS, "roof hip");
  });
});

describe("formSlice", () => {
  const spec = openingForm({ id: "o", type: "door", x: 0, y: 0, length: 90, angle: 0 } as Opening);

  it("keeps the named fields, in the order named", () => {
    expect(formSlice(spec, ["length", "type"]).fields.map((f) => f.name)).toEqual([
      "length",
      "type",
    ]);
  });

  it("shares the whole data and toPatch, so a group cannot diverge", () => {
    const slice = formSlice(spec, ["type"]);
    expect(slice.data).toBe(spec.data);
    expect(slice.toPatch({ motion: "roll" })).toEqual(spec.toPatch({ motion: "roll" }));
  });

  it("skips a name the form did not produce — the forms are conditional", () => {
    // No shutter on this opening, so a Shutter group asking for its style
    // renders nothing rather than throwing.
    expect(formSlice(spec, ["shutterStyle", "type"]).fields.map((f) => f.name)).toEqual(["type"]);
    expect(formSlice(spec, []).fields).toEqual([]);
  });
});

describe("itemLabelForm — disableLabelColor and custom color state machine", () => {
  const item = { id: "i", entity: "light.a", kind: "light", x: 0, y: 0, showName: true } as FloorItem;

  it("offers disableLabelColor field when labelled", () => {
    const fields = itemLabelForm(item)?.fields.map((f) => f.name) ?? [];
    expect(fields).toContain("disableLabelColor");
  });

  it("clears custom color fields when disableLabelColor is toggled off", () => {
    const form = itemLabelForm({
      ...item,
      disableLabelColor: true,
      useCustomLabelColor: true,
      labelCustomColor: "#ff0000",
    } as FloorItem);

    // Toggling disableLabelColor OFF must clear both useCustomLabelColor and labelCustomColor
    const patch = form!.toPatch({ disableLabelColor: false });
    expect(patch).toEqual({
      disableLabelColor: undefined,
      useCustomLabelColor: undefined,
      labelCustomColor: undefined,
    });
  });

  it("clears only labelCustomColor when useCustomLabelColor is toggled off", () => {
    const form = itemLabelForm({
      ...item,
      disableLabelColor: true,
      useCustomLabelColor: true,
      labelCustomColor: "#ff0000",
    } as FloorItem);

    // Toggling useCustomLabelColor OFF must clear only labelCustomColor, keeping disableLabelColor
    const patch = form!.toPatch({ useCustomLabelColor: false });
    expect(patch).toEqual({
      useCustomLabelColor: undefined,
      labelCustomColor: undefined,
    });
  });

  it("round-trips custom color when both toggles are enabled", () => {
    const form = itemLabelForm(item);

    expect(
      form!.toPatch({
        disableLabelColor: true,
        useCustomLabelColor: true,
        labelCustomColor: "#00ff00",
      })
    ).toEqual({
      disableLabelColor: true,
      useCustomLabelColor: true,
      labelCustomColor: "#00ff00",
    });
  });
});

describe("itemGroup7aForm - showOnlyWhenZoomed", () => {
  it("includes showOnlyWhenZoomed field and handles patching correctly", () => {
    // Provide a fully compliant FloorItem mock
    const item: FloorItem = { 
      id: "test-item", 
      x: 10, 
      y: 10, 
      entity: "sensor.test", 
      kind: "sensor" 
    };
    const spec = itemGroup7aForm(item);

    // 1. Verify the field exists in the form schema
    const field = spec.fields.find((f) => f.name === "showOnlyWhenZoomed");
    expect(field).toBeDefined();
    expect(field?.selector).toEqual({ boolean: {} });

    // 2. Verify data initialization defaults to false/undefined
    expect(spec.data.showOnlyWhenZoomed).toBe(false);

    // 3. Verify toPatch keeps true values
    const patchTrue = spec.toPatch({ showOnlyWhenZoomed: true });
    expect(patchTrue.showOnlyWhenZoomed).toBe(true);

    // 4. Verify toPatch cleans up falsy/undefined values
    const patchFalse = spec.toPatch({ showOnlyWhenZoomed: false });
    expect(patchFalse.showOnlyWhenZoomed).toBeUndefined();
  });

  it("leaves the flag alone when the user is editing something else", () => {
    // `_renderForm` diffs the form's data against the event and hands `toPatch`
    // only the keys that changed, and `_updateItem` merges the result with a
    // spread — so a key merely *present* and undefined overwrites the config.
    // Group 7a holds two dozen other fields; pruning unconditionally meant
    // switching on "Hide by condition" quietly switched this off.
    //
    // Asserted on key presence, not on the value: `toBeUndefined()` passes
    // either way, which is exactly how this got through the first time.
    const on = { id: "i", x: 0, y: 0, entity: "sensor.a", kind: "sensor",
                 showOnlyWhenZoomed: true } as FloorItem;
    const patch = itemGroup7aForm(on).toPatch({ enableHideByEntity: true });
    expect("showOnlyWhenZoomed" in patch).toBe(false);
    expect({ ...on, ...patch }.showOnlyWhenZoomed).toBe(true);
  });

  it("still prunes it when the user is the one turning it off", () => {
    const on = { id: "i", x: 0, y: 0, entity: "sensor.a", kind: "sensor",
                 showOnlyWhenZoomed: true } as FloorItem;
    const patch = itemGroup7aForm(on).toPatch({ showOnlyWhenZoomed: false });
    expect("showOnlyWhenZoomed" in patch).toBe(true);
    expect({ ...on, ...patch }.showOnlyWhenZoomed).toBeUndefined();
  });
});

describe("openingForm — skylights", () => {
  const skylight = (extra: Partial<Opening> = {}) =>
    ({ ...door, type: "skylight", length: 100, width: 60, ...extra }) as Opening;
  const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);

  it("asks the questions a roof window has, and none it hasn't", () => {
    const n = names(skylight());
    // Two sides and a height, because it is a rectangle you look down into.
    expect(n).toContain("width");
    expect(n).toContain("ceilingHeight");
    // Everything below describes a sash travelling across a floor, which is
    // not something a hole in a ceiling does — left in, each would have been
    // a control that changed nothing on screen.
    for (const gone of ["motion", "sash", "sashSpan", "hinge", "slide", "style"])
      expect(n).not.toContain(gone);
    // …and no wall opening grows a second side by accident.
    expect(names(door)).not.toContain("width");
    expect(names({ ...door, type: "window" } as Opening)).not.toContain("ceilingHeight");
  });

  it("offers glazing, which is how you say 'this one is a hatch'", () => {
    // A window never asks — it is glass by definition. The other two ask for
    // opposite reasons: a door is opaque and this says it is not, a skylight
    // is glass and this says it is not.
    expect(names(skylight())).toContain("glazed");
    expect(names({ ...door, type: "window" } as Opening)).not.toContain("glazed");
  });

  it("keeps only the answer that differs from the type's own default", () => {
    const sky = skylight();
    // Glass is a skylight's default, so saying so writes nothing…
    expect(openingForm(sky).toPatch({ glazed: true }).glazed).toBeUndefined();
    // …and the hatch is what is worth writing down.
    expect(openingForm(sky).toPatch({ glazed: false }).glazed).toBe(false);
    // The door is the mirror image, and unchanged by the skylight arriving.
    expect(openingForm(door).toPatch({ glazed: true }).glazed).toBe(true);
    expect(openingForm(door).toPatch({ glazed: false }).glazed).toBeUndefined();
  });

  it("shows the width the plan actually drew, not the one it stored", () => {
    // A skylight placed without a stated width still has one, and a Width box
    // that opened empty on a rectangle plainly drawn on the canvas would be a
    // box claiming the drawing has no width.
    const bare = skylight({ width: undefined });
    expect(openingForm(bare).data.width).toBeGreaterThan(0);
    expect(openingForm(skylight()).data.width).toBe(60);
    expect(openingForm(skylight()).data.ceilingHeight).toBe(1);
  });

  it("drops an ordinary ceiling but keeps an unusual one", () => {
    const sky = skylight();
    expect(openingForm(sky).toPatch({ ceilingHeight: 1 }).ceilingHeight).toBeUndefined();
    expect(openingForm(sky).toPatch({ ceilingHeight: 2.4 }).ceilingHeight).toBe(2.4);
  });

  it("names the blind, and offers it no shape it could not have", () => {
    const bound = skylight({ shutterEntity: "cover.blind" });
    const n = names(bound);
    // A sheet drawn down over the glass is the only way a roof blind travels:
    // no hinged variant, no side of a wall to hang it on, no second panel.
    for (const gone of ["shutterStyle", "shutterSide", "shutterSecondaryEntity"])
      expect(n).not.toContain(gone);
    // Inverting it is not in that group — a contact on a roof blind reads
    // backwards exactly as often as one on a shutter.
    expect(n).toContain("shutterInvert");
    expect(openingForm(bound).fields.find((f) => f.name === "shutterEntity")!.label).toBe("Blind");
  });

  it("tells the truth about what binding an entity does", () => {
    // A wall opening's type and motion follow the bound entity's device class.
    // A skylight's deliberately does not — that inference is what would turn a
    // velux back into a window — so promising it here told a roof-light author
    // the opposite of what the card does.
    const helper = (o: Opening) =>
      openingForm(o).fields.find((f) => f.name === "entity")!.helper ?? "";
    expect(helper(door)).toContain("device class");
    expect(helper(skylight())).not.toContain("Type and motion follow");
    expect(helper(skylight())).toContain("keeps its type");
  });

  it("sweeps the fields the old type owned when the type changes", () => {
    // Both directions, because both leave a field describing something the
    // opening no longer is — and one that the editor does not even render, so
    // it survives invisibly in the YAML.
    const fromSlider = openingForm({
      ...door,
      motion: "slide",
      sliderStyle: "bypass",
      secondaryEntity: "binary_sensor.b",
    } as Opening).toPatch({ type: "skylight" });
    expect(fromSlider.type).toBe("skylight");
    expect(fromSlider.motion).toBeUndefined();
    expect(fromSlider.sliderStyle).toBeUndefined();
    expect(fromSlider.secondaryEntity).toBeUndefined();

    const toWindow = openingForm(skylight({ ceilingHeight: 2 })).toPatch({ type: "window" });
    expect(toWindow.type).toBe("window");
    expect(toWindow.width).toBeUndefined();
    expect(toWindow.ceilingHeight).toBeUndefined();

    // …including the wall-opening fields a skylight was *ignoring* rather than
    // lacking. The editor cannot put them on one, but a hand-written plan can,
    // and a skylight carrying `motion: slide` is harmless right up until the
    // moment it becomes a window and the slider wakes up.
    const handWritten = openingForm(
      skylight({
        motion: "slide",
        sliderStyle: "bypass",
        sash: "double",
        sashSpan: 0.4,
        secondaryEntity: "binary_sensor.b",
        shutterStyle: "swing",
        shutterFlipV: true,
        shutterSecondaryEntity: "binary_sensor.c",
      })
    ).toPatch({ type: "door" });
    for (const k of [
      "motion",
      "sliderStyle",
      "sash",
      "sashSpan",
      "secondaryEntity",
      "shutterStyle",
      "shutterFlipV",
      "shutterSecondaryEntity",
    ])
      expect(handWritten[k]).toBeUndefined();
  });
});

describe("openingForm — passages (issue #309)", () => {
  const passage = (extra: Partial<Opening> = {}) =>
    ({ ...door, type: "passage", ...extra }) as Opening;
  const names = (o: Opening) => openingForm(o).fields.map((x) => x.name);

  it("is offered as a type, next to the door it stands in for", () => {
    const f = openingForm(door).fields.find((x) => x.name === "type")!;
    const values = (f.selector as { select: { options: { value: string }[] } }).select.options.map(
      (x) => x.value
    );
    expect(values.slice(0, 2)).toEqual(["door", "passage"]);
  });

  it("asks nothing about a leaf it does not have", () => {
    const n = names(passage({ entity: "binary_sensor.hall_motion" }));
    for (const gone of ["motion", "sash", "sashSpan", "hinge", "opens", "slide", "style", "glazed", "invert", "secondaryEntity"])
      expect(n).not.toContain(gone);
    // What any opening has without a leaf stays.
    for (const kept of ["type", "length", "angle", "sunlight", "entity", "showIcon", "shutterEntity"])
      expect(n).toContain(kept);
    // Not even when a hand-written plan says it slides.
    expect(names(passage({ motion: "slide" }))).not.toContain("style");
  });

  it("does not promise that binding an entity changes its type", () => {
    const helper = openingForm(passage()).fields.find((f) => f.name === "entity")!.helper ?? "";
    expect(helper).not.toContain("device class");
    expect(helper).toContain("always open");
  });

  it("takes the leaf with it when a door becomes a passage", () => {
    const out = openingForm({
      ...door,
      motion: "slide",
      sliderStyle: "biparting",
      sash: "double",
      sashSpan: 0.5,
      secondaryEntity: "binary_sensor.b",
      glazed: true,
      invert: true,
    } as Opening).toPatch({ type: "passage" });
    expect(out.type).toBe("passage");
    for (const k of ["motion", "sliderStyle", "sash", "sashSpan", "secondaryEntity", "glazed", "invert"]) {
      expect(k in out).toBe(true);
      expect(out[k]).toBeUndefined();
    }
  });

  it("keeps what hangs over the gap rather than in it", () => {
    const out = openingForm({
      ...door,
      entity: "binary_sensor.a",
      shutterEntity: "cover.grille",
      shutterStyle: "roll",
      flipH: true,
    } as Opening).toPatch({ type: "passage" });
    for (const k of ["entity", "shutterEntity", "shutterStyle", "flipH"]) expect(k in out).toBe(false);
  });

  it("wakes no leaf a hand-written passage was ignoring when it becomes a door", () => {
    const out = openingForm(
      passage({ motion: "slide", sliderStyle: "biparting", sash: "double", invert: true, glazed: true })
    ).toPatch({ type: "door" });
    expect(out.type).toBe("door");
    for (const k of ["motion", "sliderStyle", "sash", "invert", "glazed"]) {
      expect(k in out).toBe(true);
      expect(out[k]).toBeUndefined();
    }
  });

  it("comes back from a round trip as a plain door, shutter and mirror kept", () => {
    const start = {
      ...door,
      motion: "slide",
      sliderStyle: "biparting",
      invert: true,
      flipH: true,
      shutterEntity: "cover.grille",
    } as Opening;
    const asPassage = { ...start, ...openingForm(start).toPatch({ type: "passage" }) } as Opening;
    const back = { ...asPassage, ...openingForm(asPassage).toPatch({ type: "door" }) } as Opening;
    expect(back.type).toBe("door");
    for (const k of ["motion", "sliderStyle", "invert"] as const) expect(back[k]).toBeUndefined();
    expect(back.flipH).toBe(true);
    expect(back.shutterEntity).toBe("cover.grille");
  });

  it("sheds a skylight's second side on the way, too", () => {
    const out = openingForm({ ...door, type: "skylight", width: 60, ceilingHeight: 2 } as Opening).toPatch({
      type: "passage",
    });
    expect(out.width).toBeUndefined();
    expect(out.ceilingHeight).toBeUndefined();
  });

  it("names itself where a tap has to choose", () => {
    const f = openingForm(passage({ entity: "binary_sensor.a", shutterEntity: "cover.grille" })).fields.find(
      (x) => x.name === "tapTarget"
    )!;
    const labels = (f.selector as { select: { options: { label: string }[] } }).select.options.map((x) => x.label);
    expect(labels).toContain("The passage");
  });
});

describe("3D display controls", () => {
  const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
  it("reads the prototype alias and lets an explicit 2D selection override it", () => {
    const form = projectDisplayForm({ ...base, projection: "iso" });
    expect(form.data.view).toBe("3d");
    const patch = form.toPatch({ view: "2d" });
    expect(patch).toEqual({ view: "2d", projection: undefined });
    expect(projectDisplayForm({ ...base, projection: "iso", ...patch }).data.view).toBe("2d");
  });
  it("exposes wall controls only in 3D and preserves a deliberately invisible wall", () => {
    const form = projectDisplayForm({ ...base, view: "3d", wallHeight: 0, wallOpacity: 0 });
    expect(form.fields.map((f) => f.name)).toEqual(expect.arrayContaining(["wallHeight", "wallOpacity"]));
    expect(form.data).toMatchObject({ wallHeight: 0, wallOpacity: 0 });
    expect(form.toPatch({ wallHeight: 0, wallOpacity: 0 })).toEqual({ wallHeight: 0, wallOpacity: 0 });
    expect(projectDisplayForm(base).fields.map((f) => f.name)).not.toContain("wallHeight");
  });
});


describe("room focus in the display form", () => {
  const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;

  it("reads the plain `true` as arrows with no cycling", () => {
    const form = projectDisplayForm({ ...base, roomFocus: true });
    expect(form.data.roomFocusControls).toBe(true);
    expect(form.data.roomFocusInterval).toBe(0);
  });

  it("writes the plain case plainly, and clears the key when both are off", () => {
    const form = projectDisplayForm(base);
    expect(form.data.roomFocusControls).toBe(false);
    expect(form.toPatch({ roomFocusControls: true })).toEqual({ roomFocus: true });
    expect(
      projectDisplayForm({ ...base, roomFocus: true }).toPatch({ roomFocusControls: false })
    ).toEqual({ roomFocus: undefined });
  });

  it("keeps the half that did not change, since either control can arrive alone", () => {
    // Turning the arrows off must not take the cycling with them…
    const cycling = projectDisplayForm({ ...base, roomFocus: { controls: true, interval: 10 } });
    expect(cycling.toPatch({ roomFocusControls: false })).toEqual({
      roomFocus: { controls: false, interval: 10 },
    });
    // …nor the other way round.
    expect(cycling.toPatch({ roomFocusInterval: 0 })).toEqual({ roomFocus: true });
    const arrows = projectDisplayForm({ ...base, roomFocus: true });
    expect(arrows.toPatch({ roomFocusInterval: 25 })).toEqual({
      roomFocus: { controls: true, interval: 25 },
    });
  });

  it("carries a YAML-authored tour through an edit the panel cannot see", () => {
    const form = projectDisplayForm({
      ...base,
      roomFocus: { interval: 5, rooms: ["kitchen", "hall"] },
    });
    expect(form.toPatch({ roomFocusInterval: 8 })).toEqual({
      roomFocus: { controls: true, interval: 8, rooms: ["kitchen", "hall"] },
    });
    // With everything switched off the key goes entirely, tour included —
    // there is nothing left for it to describe.
    expect(form.toPatch({ roomFocusControls: false, roomFocusInterval: 0 })).toEqual({
      roomFocus: undefined,
    });
  });

  it("ignores a dwell that is not a number", () => {
    const form = projectDisplayForm({ ...base, roomFocus: true });
    expect(form.toPatch({ roomFocusInterval: "soon" })).toEqual({ roomFocus: true });
    expect(form.toPatch({ roomFocusInterval: -4 })).toEqual({ roomFocus: true });
  });
});

describe("minimum overlay width in the display form", () => {
  const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;
  it("appears only with canvas-unit sizing", () => {
    expect(projectDisplayForm(base).fields.map(f => f.name)).not.toContain("overlayMinWidth");
    const form = projectDisplayForm({ ...base, overlayScale: "plan", overlayMinWidth: 800 });
    expect(form.fields.map(f => f.name)).toContain("overlayMinWidth");
    expect(form.data.overlayMinWidth).toBe(800);
    expect(form.toPatch({ overlayMinWidth: 0 })).toEqual({ overlayMinWidth: undefined });
    expect(form.toPatch({ overlayMinWidth: 800 })).toEqual({ overlayMinWidth: 800 });
    expect(form.toPatch({ overlayMinWidth: 8000 })).toEqual({ overlayMinWidth: 4000 });
  });
  it("does not erase a saved minimum when switching modes", () => {
    const form = projectDisplayForm({ ...base, overlayScale: "plan", overlayMinWidth: 800 });
    expect(form.toPatch({ overlayScale: "fixed" })).toEqual({ overlayScale: "fixed" });
    expect(projectDisplayForm({ ...base, overlayScale: "plan" }).data.overlayMinWidth).toBe(0);
  });
});


describe("growing badges with the room", () => {
  const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;

  it("offers the multiplier only while it is the thing in charge", () => {
    expect(projectDisplayForm(base).fields.map((f) => f.name)).toContain("zoomedOverlayScale");
    // Under `auto` the number would be ignored, so the panel stops offering it.
    const auto = projectDisplayForm({ ...base, zoomedOverlayScale: "auto" });
    expect(auto.fields.map((f) => f.name)).not.toContain("zoomedOverlayScale");
    expect(auto.data.zoomedOverlayAuto).toBe(true);
  });

  it("shows the default under the toggle rather than a multiplier that is not in force", () => {
    const auto = projectDisplayForm({ ...base, zoomedOverlayScale: "auto" });
    expect(auto.data.zoomedOverlayScale).toBe(DEFAULT_ZOOMED_OVERLAY_SCALE);
    expect(projectDisplayForm({ ...base, zoomedOverlayScale: 2 }).data.zoomedOverlayScale).toBe(2);
  });

  it("writes the word, and drops the key entirely when turned back off", () => {
    expect(projectDisplayForm(base).toPatch({ zoomedOverlayAuto: true })).toEqual({
      zoomedOverlayScale: "auto",
    });
    // Off returns to the default, not to a multiplier set before `auto` was —
    // the slider that comes back would otherwise disagree with the config.
    expect(
      projectDisplayForm({ ...base, zoomedOverlayScale: "auto" }).toPatch({ zoomedOverlayAuto: false })
    ).toEqual({ zoomedOverlayScale: undefined });
  });
});

describe("roofForm", () => {
  const base: Roof = {
    id: "r1",
    type: "gable",
    points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }],
    height: 40,
  };

  it("shows highSide only for shed roofs", () => {
    expect(roofForm({ ...base, type: "shed" }).fields.map((f) => f.name)).toContain("highSide");
    expect(roofForm({ ...base, type: "gable" }).fields.map((f) => f.name)).not.toContain("highSide");
    expect(roofForm({ ...base, type: "hip" }).fields.map((f) => f.name)).not.toContain("highSide");
    expect(roofForm({ ...base, type: "flat" }).fields.map((f) => f.name)).not.toContain("highSide");
  });

  it("shows ridge orientation only for gable and hip roofs", () => {
    expect(roofForm({ ...base, type: "gable" }).fields.map((f) => f.name)).toContain("ridge");
    expect(roofForm({ ...base, type: "hip" }).fields.map((f) => f.name)).toContain("ridge");
    expect(roofForm({ ...base, type: "shed" }).fields.map((f) => f.name)).not.toContain("ridge");
    expect(roofForm({ ...base, type: "flat" }).fields.map((f) => f.name)).not.toContain("ridge");
  });

  it("shows ridge height only for pitched roofs, omitting it for flat slabs", () => {
    expect(roofForm({ ...base, type: "gable" }).fields.map((f) => f.name)).toContain("height");
    expect(roofForm({ ...base, type: "hip" }).fields.map((f) => f.name)).toContain("height");
    expect(roofForm({ ...base, type: "shed" }).fields.map((f) => f.name)).toContain("height");
    expect(roofForm({ ...base, type: "flat" }).fields.map((f) => f.name)).not.toContain("height");
  });

  it("does not expose elevation in form fields (rests on wall top by default)", () => {
    expect(roofForm(base).fields.map((f) => f.name)).not.toContain("elevation");
  });

  it("cleans up irrelevant fields on type switch via toPatch without overwriting configured height", () => {
    const spec = roofForm({ ...base, type: "shed", highSide: "top", height: 45 });
    // Switching from shed to flat drops highSide and ridge, but preserves height
    const patch = spec.toPatch({ type: "flat" });
    expect(patch.type).toBe("flat");
    expect(patch.highSide).toBeUndefined();
    expect(patch.height).toBeUndefined();
  });

  it("calculates defaultRoofHeight correctly for each roof style", () => {
    expect(defaultRoofHeight("flat", 60)).toBe(8);
    expect(defaultRoofHeight("gable", 60)).toBe(36);
    expect(defaultRoofHeight("hip", 100)).toBe(60);
    expect(defaultRoofHeight("shed", 50)).toBe(30);
  });
});


describe("the icon fill controls (issue #421)", () => {
  const sensor = { id: "h", kind: "sensor", entity: "sensor.h", x: 0, y: 0 } as FloorItem;
  const names = (it: FloorItem, numeric?: boolean) => itemBadgeForm(it, undefined, undefined, numeric).fields.map((f) => f.name);

  it("is offered on a numeric reading, with its range only once it is on", () => {
    expect(names(sensor)).not.toContain("fill");
    expect(names(sensor, true)).toContain("fill");
    expect(names(sensor, true)).not.toContain("fillMin");
    expect(names({ ...sensor, fill: true } as FloorItem)).toEqual(expect.arrayContaining(["fill", "fillMin", "fillMax"]));
  });

  it("is not offered on a value badge or a badge showing nothing", () => {
    expect(names({ ...sensor, badgeContent: "value" } as FloorItem, true)).not.toContain("fill");
    expect(names({ ...sensor, badgeContent: "none" } as FloorItem, true)).not.toContain("fill");
  });

  it("writes true for the percentage range and the range otherwise", () => {
    expect(itemBadgeForm(sensor, undefined, undefined, true).toPatch({ fill: true }).fill).toBe(true);
    const on = { ...sensor, fill: true } as FloorItem;
    expect(itemBadgeForm(on).toPatch({ fillMax: 12 }).fill).toEqual({ min: 0, max: 12 });
    expect(itemBadgeForm(on).toPatch({ fill: false }).fill).toBeUndefined();
    const ranged = { ...sensor, fill: { min: 0, max: 12 } } as FloorItem;
    expect(itemBadgeForm(ranged).data).toMatchObject({ fill: true, fillMin: 0, fillMax: 12 });
    expect(itemBadgeForm(ranged).toPatch({ fillMax: 100 }).fill).toBe(true);
  });
});

describe("3D furniture display controls", () => {
  const base = { type: "custom:home-plan-card", width: 400, height: 400 } as FloorplanCardConfig;
  const names = (c: Partial<FloorplanCardConfig>) => projectDisplayForm({ ...base, ...c }).fields.map(f => f.name);
  it("reveals the opt-in, separate cut and height progressively", () => {
    expect(names({ view: "2d", furniture3d: true, furnitureSeparateSection: true })).not.toContain("furniture3d");
    expect(names({ view: "3d" })).toContain("furniture3d");
    expect(names({ view: "3d" })).not.toContain("furnitureSeparateSection");
    expect(names({ view: "3d", furniture3d: true })).toContain("furnitureSeparateSection");
    expect(names({ view: "3d", furniture3d: true })).not.toContain("furnitureSectionHeight");
    expect(names({ view: "3d", furniture3d: true, furnitureSeparateSection: true })).toContain("furnitureSectionHeight");
    expect(names({ projection: "iso" })).toContain("furniture3d");
  });
  it("starts disabled and retains the saved height when toggles change", () => {
    const form = projectDisplayForm(base);
    expect(form.data.furniture3d).toBe(false);
    expect(form.data.furnitureSeparateSection).toBe(false);
    expect(form.data.furnitureSectionHeight).toBe(180);
    const configured = projectDisplayForm({ ...base, furniture3d: true, furnitureSeparateSection: true, furnitureSectionHeight: 150 });
    expect(configured.toPatch({ furnitureSeparateSection: false })).toEqual({ furnitureSeparateSection: false });
    expect(configured.toPatch({ furniture3d: false })).toEqual({ furniture3d: false });
    expect(configured.toPatch({ furnitureSectionHeight: 220 })).toEqual({ furnitureSectionHeight: 220 });
  });
});

it("edits and clears the optional furniture 3D height", () => {
  const f = { id: "s", type: "cornerShelf", x: 0, y: 0, w: 60, h: 60, height3d: 100 };
  const form = furnitureForm(f, undefined, undefined, [], true);
  expect(form.fields.some(field => field.name === "height3d")).toBe(true);
  expect(form.data.height3d).toBe(100);
  expect(form.toPatch!({ height3d: 150 })).toMatchObject({ height3d: 150 });
  expect(form.toPatch!({ height3d: "" })).toHaveProperty("height3d", undefined);
  expect(form.toPatch!({ height3d: -1 })).toHaveProperty("height3d", undefined);
});

it("only offers 3D height for an enabled valid model without clearing saved heights", () => {
  for (const [type, enabled, visible] of [["table", true, true], ["table", false, false], ["awning", true, false], ["unknown", true, false]] as const) {
    const form = furnitureForm({ id: "x", type, x: 0, y: 0, w: 60, h: 60, height3d: 75 }, undefined, undefined, [], enabled);
    expect(form.fields.some(f => f.name === "height3d")).toBe(visible);
    expect(form.data.height3d).toBe(75);
  }
});

it("edits a placed elevation while preserving its legacy top", () => {
  const form = furnitureForm({ id: "tv", type: "tv", x: 0, y: 0, w: 90, h: 10, elevation: { from: 100, to: 0.8 } }, undefined, undefined, [], true);
  expect(form.data.elevationFrom).toBe(100);
  expect(form.toPatch!({ elevationFrom: 0 })).toEqual({ elevation: { from: 0, to: 0.8 } });
  expect(form.toPatch!({ elevationFrom: "" })).toEqual({ elevation: { from: undefined, to: 0.8 } });
});

describe("zoom controls in the display form (issue #446)", () => {
  const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;

  it("is off unless the config says so, and off stays out of the YAML", () => {
    expect(projectDisplayForm(base).data.zoomControls).toBe(false);
    expect(projectDisplayForm({ ...base, zoomControls: true }).data.zoomControls).toBe(true);
    expect(projectDisplayForm(base).toPatch({ zoomControls: true })).toEqual({ zoomControls: true });
    expect(
      projectDisplayForm({ ...base, zoomControls: true }).toPatch({ zoomControls: false })
    ).toEqual({ zoomControls: undefined });
  });
});

describe("3D navigation in the display form (navigation3d)", () => {
  const base = { type: "t", width: 1000, height: 600 } as FloorplanCardConfig;

  it("is off unless the config says so, and off stays out of the YAML", () => {
    expect(projectDisplayForm(base).data.navigation3d).toBe(false);
    expect(projectDisplayForm({ ...base, navigation3d: true }).data.navigation3d).toBe(true);
    expect(projectDisplayForm(base).toPatch({ navigation3d: true })).toEqual({ navigation3d: true });
    expect(
      projectDisplayForm({ ...base, navigation3d: true }).toPatch({ navigation3d: false })
    ).toEqual({ navigation3d: undefined });
  });

  it("survives the same save as the zoom controls, without depending on them", () => {
    const form = projectDisplayForm(base);
    expect(form.toPatch({ navigation3d: true, zoomControls: false })).toEqual({
      navigation3d: true,
      zoomControls: undefined,
    });
  });
});
