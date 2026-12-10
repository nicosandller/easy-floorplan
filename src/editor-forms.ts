import { windowPanes, MAX_WINDOW_PANES } from "./window-panes";
import { normalizeHeight3d, normalizeElevationFrom } from "./symbol-model";
/**
 * Schema-driven form definitions for the editor: one `FormSpec` per element
 * kind, rendered either through HA's `<ha-form>` (native selectors) or the
 * editor's plain-input fallback. Everything here is pure and unit-tested;
 * the editor owns rendering, history routing, and hass-dependent side
 * effects (device-class inference, grid/snap rescale).
 */
import { MAX_FOCUS_INTERVAL, normalizeRoomFocus } from "./room-focus";
import { normalizeAppearance } from "./line-art";
import type {
  Area,
  Floor,
  FloorItem,
  FloorText,
  FloorplanCardConfig,
  Furniture,
  Opening,
  OverlayScale,
  Roof,
  SliderStyle,
  Tracker,
  Wall,
} from "./types";
import {
  BUILTIN_SYMBOLS,
  findSymbol,
  symbolList,
  type SymbolCatalog,
  type SymbolDef,
} from "./symbols";
import {
  DEFAULT_AREA_OPACITY,
  DEFAULT_AREA_LABEL_SIZE,
  MAX_AREA_ZOOM,
  MAX_AREA_ZOOM_FIT,
  DEFAULT_ZOOMED_OVERLAY_SCALE,
  DEFAULT_GRID,
  DEFAULT_ITEM_SIZE,
  DEFAULT_RIPPLE_SIZE,
  DEFAULT_GLOW_RADIUS,
  DEFAULT_STRIP_LENGTH,
  MIN_STRIP_LENGTH,
  MIN_SPOT_WIDTH,
  DEFAULT_TEXT_SIZE,
  DEFAULT_TRACKER_DOT_SIZE,
  DEFAULT_SUN_MIN,
  DEFAULT_SUN_MAX,
  DEFAULT_PRESS_EFFECT,
  DEFAULT_OFFLINE_STYLE,
  DEFAULT_RIPPLE_DIRECTION,
  DEFAULT_RIPPLE_WIDTH,
} from "./types";
import {
  DEFAULT_LABEL_SIZE,
  WALL_THICKNESS,
  badgeContentOf,
  badgeFillRange,
  DEFAULT_FILL_MIN,
  DEFAULT_FILL_MAX,
  domainIconAnimation,
  entitySupportsGlow,
  stripRun,
  spotCone,
  isRippleEntity,
  normalizeOverlayScale,
  normalizeOverlayMinWidth,
  MAX_OVERLAY_MIN_WIDTH,
  normalizePlanRotation,
  openingActionForGesture,
  openingMotion,
  skylightWidth,
  skylightCeilingHeight,
  MIN_SASH_SPAN,
  openingHasTwoLeaves,
  openingCanTilt,
  DEFAULT_TILT_THRESHOLD,
  DEFAULT_TILT_FULL,
  sliderStyleHasTwoLeaves,
  pressEffectOf,
  labelPositionOf,
  itemReadings,
  badgeEntityIndex,
  badgeDecimalsOf,
  offlineStyleOf,
  sliderStyleOf,
  shutterStyleOf,
  shutterMarkDefault,
  DEFAULT_SUN_BEARING,
  SUN_REACH,
  openingSash,
  defaultSash,
  openingIsGlazed,
  openingIsPassage,
} from "./render";
import {
  normalizeProjection,
  normalizeWallHeight,
  furnitureSectionHeight,
  normalizeWallOpacity,
  openingSill,
  MAX_SILL,
  MAX_WALL_HEIGHT,
  SILL_FRACTION,
  defaultRoofHeight,
} from "./projection";
import { defaultItemAction } from "./actions";
import { cssNumber } from "./css-safe";
import { DEFAULT_SKIN, SKINS, findSkin, MAX_SKIN_WALL_WIDTH } from "./skins";
import { roomTintsOf } from "./room-tints";

/** One ha-form schema item, extended with our label/helper (read by computeLabel). */
export interface FormField {
  name: string;
  label: string;
  helper?: string;
  required?: boolean;
  /**
   * Angle only: a full turn stays 360 instead of wrapping to 0. On badges and
   * text, 360 turns with a rotated display while 0 stays upright (issue #387).
   */
  keepFullTurn?: boolean;
  selector: Record<string, unknown>;
}

/**
 * The suffix on a field measured in canvas units: wall thickness and height,
 * a tracker's dot. The header of a selected wall already says "units"
 * (issue #431).
 */
export const CANVAS_UNITS = "units";

/**
 * The suffix on an overlay measure — a badge, its label, a room name, free
 * text, a ripple. Those are canvas units under `overlayScale: plan` and screen
 * pixels under `fixed` (see `overlayLength` in render.ts), so the suffix
 * follows the plan's setting. An absent setting is `fixed`, as the card reads
 * it.
 */
export function overlayUnit(scale: OverlayScale | undefined): string {
  return normalizeOverlayScale(scale) === "plan" ? CANVAS_UNITS : "px";
}

/** Continuous controls (typing, sliders) — routed through the burst-history path. */
export function isLiveField(f: FormField): boolean {
  return "text" in f.selector || "number" in f.selector;
}

/** The changed schema keys from ha-form's full-object value-changed payload. */
export function diffFormValue(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
  fields: readonly FormField[]
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const f of fields) {
    if (next[f.name] !== prev[f.name]) patch[f.name] = next[f.name];
  }
  return patch;
}

/**
 * Per-field cleanup between the form and the config: empty optional strings
 * become undefined; invalid required numbers are dropped (keep the old
 * value); numbers clamp to the selector range; angle wraps to 0..360, with
 * a full turn kept as 360 on keepFullTurn fields.
 */
export function normalizeFormPatch(
  patch: Record<string, unknown>,
  fields: readonly FormField[]
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (!(field.name in patch)) continue;
    let v = patch[field.name];
    if (
      "text" in field.selector ||
      "icon" in field.selector ||
      "entity" in field.selector ||
      "attribute" in field.selector
    ) {
      if (v === "" || v == null) v = field.required ? "" : undefined;
    } else if ("number" in field.selector) {
      const n = typeof v === "string" && v !== "" ? Number(v) : (v as number | undefined);
      if (typeof n !== "number" || !Number.isFinite(n)) {
        if (field.required) continue;
        v = undefined;
      } else {
        const sel = field.selector.number as { min?: number; max?: number };
        let num = n;
        if (field.name === "angle") {
          num = ((n % 360) + 360) % 360;
          if (num === 0 && n !== 0 && field.keepFullTurn) num = 360;
        }
        if (sel.min !== undefined && num < sel.min) num = sel.min;
        if (sel.max !== undefined && num > sel.max) num = sel.max;
        v = num;
      }
    } else if ("boolean" in field.selector) {
      v = !!v;
    }
    out[field.name] = v;
  }
  return out;
}

// ---- per-kind form specs ---------------------------------------------------

export interface FormSpec {
  fields: FormField[];
  /** The form's view of the element — effective values, derived fields. */
  data: Record<string, unknown>;
  /** Map a normalized form patch back to config partials. */
  toPatch(patch: Record<string, unknown>): Record<string, unknown>;
}

const identity = (patch: Record<string, unknown>) => patch;

/**
 * What an opening's leaf can be bound to.
 *
 * `lock` joined with issue #176: a door with a smart lock and no contact
 * sensor knows perfectly well whether it is shut, and `locked` / `unlocked` is
 * the domain's way of saying so. See `resolveOpeningOpen`, which reads those
 * states through the same domain table the badges use.
 *
 * The shutter's picker is deliberately *not* this list — a shutter is a cover
 * or a reed contact, and a lock on one would not mean anything.
 */
const OPENING_ENTITY_DOMAINS = ["binary_sensor", "cover", "lock"] as const;

/**
 * The named fields of `spec`, in the order given, sharing its data and its
 * `toPatch` — one group of a panel that is otherwise one form.
 *
 * The device panel was split into real per-group specs because its groups
 * interleave with hand-rolled rows and each group's patch logic was separable.
 * The other elements are not like that: an opening's `toPatch` is one chain of
 * interdependent clears (drop the shutter, and its style, side, invert, badge
 * and second contact go with it), and cutting that into six pieces to gain a
 * heading would be trading a real invariant for a cosmetic one.
 *
 * So grouping them is presentation only. Every group renders the same `data`
 * and the same `toPatch`; only the visible field list differs. `ha-form` reads
 * just the keys in its own schema, and `diffFormValue` diffs against the slice,
 * so a group cannot emit a key it does not show.
 *
 * A field named here that the spec did not produce is skipped — the forms are
 * conditional, and a group asking for "shutterStyle" on an opening with no
 * shutter should render nothing rather than crash. The reverse (a field the
 * spec produced that no group names) would silently hide a control, which is
 * why `everyFieldIsGrouped` in the tests exists.
 */
export function formSlice(spec: FormSpec, names: readonly string[]): FormSpec {
  const fields = names
    .map((n) => spec.fields.find((f) => f.name === n))
    .filter((f): f is FormField => !!f);
  return { fields, data: spec.data, toPatch: spec.toPatch };
}

/**
 * The tap/hold/double-tap fields of a form, which the Behavior group can show
 * as YAML instead (issue #314): some actions — a popup card's, say — exist only
 * in YAML, and the whole card's code editor is a long way to go for one press.
 */
export function actionFieldNames(spec: FormSpec): string[] {
  return spec.fields.filter((f) => "ui_action" in f.selector).map((f) => f.name);
}

/**
 * Turn what the Behavior code editor parsed into a patch for `names`. A key
 * that is missing clears that action, as deleting its lines should. Anything
 * that is not one of `names`, or not an action, is refused as a whole rather
 * than half-applied, and the message says which line to look at.
 */
export function actionYamlPatch(
  value: unknown,
  names: readonly string[]
): { patch: Record<string, unknown> } | { error: string } {
  if (value == null) value = {};
  if (typeof value !== "object" || Array.isArray(value)) {
    return { error: `Expected ${names.join(", ")} as keys.` };
  }
  const doc = value as Record<string, unknown>;
  const unknownKeys = Object.keys(doc).filter((k) => !names.includes(k));
  if (unknownKeys.length) {
    return { error: `Only ${names.join(", ")} belong here, not ${unknownKeys.join(", ")}.` };
  }
  const patch: Record<string, unknown> = {};
  for (const name of names) {
    const action = doc[name];
    if (action == null) {
      patch[name] = undefined;
      continue;
    }
    if (typeof action !== "object" || Array.isArray(action) ||
        typeof (action as Record<string, unknown>).action !== "string") {
      return { error: `${name} needs an "action:" line.` };
    }
    patch[name] = action;
  }
  return { patch };
}

const angleField = (keepFullTurn = false): FormField => ({
  name: "angle",
  label: "Angle",
  ...(keepFullTurn ? { keepFullTurn } : {}),
  selector: { number: { min: 0, max: 360, step: 1, mode: "slider", unit_of_measurement: "°" } },
});

const opt = (value: string, label: string) => ({ value, label });
const dropdown = (...options: { value: string; label: string }[]) => ({
  select: { mode: "dropdown", options },
});

/**
 * Every symbol the picker and the type dropdown offer, grouped by room and
 * alphabetical inside each group.
 *
 * Derived from the catalogue rather than hand-listed (issue #90). The two lists
 * that used to live here — an ordering array and a label map — had to be edited
 * for every new glyph, and only the label map was exhaustiveness-checked: a type
 * added to the union but forgotten in the array simply never appeared in the
 * editor, silently. A symbol now carries its own name and category.
 */
export function furnitureChoices(catalog: SymbolCatalog = BUILTIN_SYMBOLS): SymbolDef[] {
  return symbolList(catalog);
}

/** A symbol's display name, falling back to its raw id for an unknown type. */
export function furnitureLabel(type: string, catalog: SymbolCatalog = BUILTIN_SYMBOLS): string {
  return findSymbol(catalog, type)?.name ?? type;
}

/**
 * `featuresOf` reads an entity's `supported_features`, the one hass-derived
 * fact this form needs: it decides whether a tap on a `cover` toggles it or
 * opens more-info, so it is what lets the Tap field name the default the card
 * would *actually* take rather than a guess. Defaults to "no features", which
 * is what a form rendered without hass can honestly say.
 */
export function openingForm(o: Opening, featuresOf: (entityId: string) => number = () => 0): FormSpec {
  const motion = openingMotion(o);
  const style = sliderStyleOf(o);
  const twoLeaves = openingHasTwoLeaves(o);
  // A roof window answers a different set of questions from a wall one, and
  // the interesting part is which questions it does *not* answer: motion (it
  // is top-hung and cannot be anything else), leaves, sash width, hinge jamb,
  // slide direction and slider style all describe a sash travelling across a
  // floor, which is not a thing a hole in a ceiling has. Left in, every one of
  // them would have been a control that changed nothing on screen.
  //
  // What it gains is a second side and a ceiling height — see below.
  const skylight = o.type === "skylight";
  // A passage is the gap with nothing in it (issue #309), so it skips every
  // question below that describes what fills one: motion, leaves and their
  // width, glass, hinge, which side it opens to, and the invert that flips a
  // sensor's reading of a leaf. What it keeps is what any opening has without
  // a leaf — a length, the sunlight switch, an entity to badge and act on.
  const passage = openingIsPassage(o);
  const fields: FormField[] = [
    {
      name: "type",
      label: "Type",
      selector: dropdown(
        opt("door", "Door"),
        opt("passage", "Passage (no door)"),
        opt("window", "Window"),
        opt("skylight", "Skylight")
      ),
    },
  ];
  if (!skylight && !passage) {
    fields.push({
      name: "motion",
      label: "Motion",
      selector: dropdown(
        opt("swing", "Swing"),
        opt("slide", "Slide"),
        // Not "garage / shutter": an external shutter is the Shutter field
        // below, a layer over any opening, and naming it here read as the
        // place to set one up.
        opt("roll", "Roll up (garage)"),
        // Windows only (issue #218). A bay or picture window is an ordinary
        // thing to draw; a door that cannot open is a wall, and offering it
        // here would only invite drawing one. A hand-written config may still
        // set it on a door, and the card draws that honestly as a sealed
        // panel — this is about what the editor suggests, not what it allows.
        // Windows only, for the same reason `fixed` is (issue #272): a
        // top-hung sash is a window, and a top-hung door is not a thing.
        ...(o.type === "window"
          ? [opt("fixed", "Fixed (does not open)"), opt("awning", "Top-hinged (awning)")]
          : [])
      ),
    });
  }
  fields.push({
    name: "length",
    label: "Length",
    helper: skylight ? "The roof window's long side" : undefined,
    required: true,
    selector: { number: { min: 1, mode: "box" } },
  });
  if (skylight) {
    // The second side. Only a skylight has one, and it is not optional in any
    // useful sense — a rectangle needs both — so it sits next to the length
    // rather than under a fold.
    fields.push({
      name: "width",
      label: "Width",
      helper: "The short side; the patch of sun it lays is this rectangle, moved",
      required: true,
      selector: { number: { min: 1, mode: "box" } },
    });
    // How far the light slides on the way down. A slider rather than a box
    // because it is a judgement about how the plan reads, not a measurement:
    // the plan has no vertical unit, so what this scales is the distance
    // between the roof light and its patch. See Opening.ceilingHeight.
    fields.push({
      name: "ceilingHeight",
      label: "Ceiling height",
      helper: "1 is an ordinary storey; higher throws the patch of sun further across the room",
      selector: { number: { min: 0.2, max: 4, step: 0.1, mode: "slider" } },
    });
  }
  // How high the glass starts. Windows only: a door, a passage and a skylight
  // have no sill. A slider rather than a box for the same reason as the
  // skylight's ceiling height — the plan has no vertical unit, so this is a
  // share of the wall height, and only the 3D view draws it.
  if (o.type === "window") {
    fields.push({
      name: "sill",
      label: "Sill height",
      helper: "Share of the wall height under the glass, in the 3D view — 0 is floor-to-ceiling",
      selector: { number: { min: 0, max: MAX_SILL, step: 0.05, mode: "slider" } },
    });
  }
  if (o.type === "window") {
    fields.push({ name: "openingHeight", label: "Glass height (plan units)",
      helper: "Use the same scale as wall height; leave empty for the default height",
      selector: { number: { min: 0, mode: "box" } } });
    fields.push({ name: "paneCount", label: "Window – Multipane",
      helper: "0 keeps the ordinary window; panes are ordered bottom to top",
      selector: { number: { min: 0, max: MAX_WINDOW_PANES, step: 1, mode: "box" } } });
    windowPanes(o).forEach((_p, i) => {
      const label = `Pane ${i + 1} (${i === 0 ? "bottom" : i === windowPanes(o).length - 1 ? "top" : "middle"})`;
      fields.push({ name: `pane${i}Height`, label: `${label}: relative height`, selector: { number: { min: 0.01, mode: "box" } } },
        { name: `pane${i}Motion`, label: `${label}: motion`, selector: dropdown(opt("fixed", "Fixed"), opt("swing", "Side-hinged"), opt("awning", "Top-hinged"), opt("slide-up", "Slide up"), opt("slide-down", "Slide down")) },
        { name: `pane${i}Entity`, label: `${label}: sensor / cover`, selector: { entity: { filter: [{ domain: ["binary_sensor", "cover"] }] } } },
        { name: `pane${i}Invert`, label: `${label}: invert`, selector: { boolean: {} } });
    });
  }
  if (o.type === "door") {
    fields.push({ name: "doorPanelCount", label: "Door panels (bottom to top)", selector: { number: { min: 0, max: 8, step: 1, mode: "box" } } });
    (o.panels ?? []).slice(0, 8).forEach((_p, i) => fields.push(
      { name: `doorPanel${i}Height`, label: `Panel ${i + 1}: relative height`, selector: { number: { min: 0.01, mode: "box" } } },
      { name: `doorPanel${i}Material`, label: `Panel ${i + 1}: material`, selector: dropdown(opt("solid", "Solid infill"), opt("glass", "Glass")) }));
  }
  // Leaf count, for anything hinged. Offered on doors too: a double door is
  // as ordinary as a double casement, and was previously undrawable — every
  // door came out as one leaf spanning the whole opening, however wide.
  if (!skylight && !passage && motion === "swing") {
    const door = o.type === "door";
    fields.push({
      name: "sash",
      label: door ? "Leaves" : "Sashes",
      helper: door
        ? "Double = two leaves meeting in the middle, hinged at each jamb"
        : "Single = one full-width sash",
      selector: door
        ? dropdown(opt("single", "Single (one leaf)"), opt("double", "Double (two leaves)"))
        : dropdown(opt("double", "Double (two leaves)"), opt("single", "Single sash")),
    });
  }
  // How much of the frame actually opens (issue #218). Only a single leaf has
  // a remainder to be fixed: a double already splits the opening between its
  // two. Left at 1 it writes nothing, so this appears in no YAML that has not
  // asked for it.
  //
  // Offered on doors as well as windows, unlike `fixed` above. A door leaf
  // narrower than its frame is an ordinary sidelight door, not a degenerate
  // case, and `renderOpening` already draws that remainder as a solid panel
  // rather than glass — so the only thing that would be window-only here is
  // the wording, which is why the wording is what varies.
  if (!passage && motion === "swing" && openingSash(o) === "single") {
    fields.push({
      name: "sashSpan",
      label: o.type === "door" ? "Leaf width" : "Sash width",
      helper:
        o.type === "door"
          ? "Share of the opening that actually swings — the rest is a fixed panel"
          : "Share of the opening that actually opens — the rest is fixed glass",
      selector: { number: { min: MIN_SASH_SPAN, max: 1, step: 0.05, mode: "slider" } },
    });
  }
  // Glass, for a door and for a skylight. A window never needs asking, and
  // the only thing that reads it is the sunlight — a patio door left opaque
  // keeps the sunniest side of a house dark.
  //
  // The two are offered for opposite reasons, which is why they are worded
  // differently. A door is opaque and this is how you say it is not. A
  // skylight is glass and this is how you say it is not — the roof hatch, the
  // loft door, the smoke vent — and it is also the answer to the question
  // everyone asks first: bind the sash to a cover, notice the light does not
  // change, and this is why. Glazed, only the blind can darken the room,
  // which is the truth about a velux; switched off, the sash itself does.
  if (o.type === "door" || skylight) {
    fields.push({
      name: "glazed",
      label: "Glazed",
      helper: skylight
        ? "On (a roof window): only the blind stops the light. Off (a hatch): the sash does"
        : "Lets sunlight through even when shut — a patio or French door",
      selector: { boolean: {} },
    });
  }
  // The way out of "the plan draws it open, so the sun comes in" (issue #177).
  // Offered on every opening rather than only the unbound ones: a sensor can
  // say a door is open without the author wanting daylight through it.
  fields.push({
    name: "sunlight",
    label: "Lets sunlight in",
    helper: "Off makes it wall to the sun — for a solid door the plan draws open",
    selector: { boolean: {} },
  });
  // Hinge applies to anything with ONE hinged leaf. A double is hinged at both
  // jambs, so there is no side left to choose.
  if (!passage && motion === "swing" && openingSash(o) === "single") {
    fields.push({
      name: "hinge",
      label: "Hinge",
      selector: dropdown(opt("left", "Left"), opt("right", "Right")),
    });
  }
  if (!skylight && !passage && motion === "swing") {
    fields.push({
      name: "opens",
      label: "Opens",
      selector: dropdown(opt("this", "This side"), opt("other", "Other side")),
    });
  }
  // The same flag under a name that means something for a roof window. A
  // velux is hung at one edge and the sash foreshortens toward it as it opens
  // — and the blind rolls down from the same edge — so which edge it is, is
  // visible in the symbol and worth being able to turn.
  if (skylight) {
    fields.push({
      name: "opens",
      label: "Hinged at",
      helper: "Which edge the sash is hung from, and the edge its blind comes down from",
      selector: dropdown(opt("this", "Top edge"), opt("other", "Bottom edge")),
    });
  }
  if (!skylight && !passage && motion === "slide") {
    // A two-panel slider moves both ways at once, so there is no direction to
    // pick — `flipH` only swaps which panel each sensor drives (issue #145).
    if (!twoLeaves) {
      fields.push({
        name: "slide",
        label: "Slide",
        selector: dropdown(opt("left", "To left"), opt("right", "To right")),
      });
    }
    fields.push({
      name: "style",
      label: "Style",
      selector: dropdown(
        opt("single", "Single"),
        opt("bypass", "Bypass (stack)"),
        opt("biparting", "Biparting (into the walls)"),
        opt("biparting-bypass", "Biparting (over fixed panels)"),
        opt("converging", "Converging (both panels stack in the middle)")
      ),
    });
  }
  fields.push({
    name: "entity",
    label: "Entity",
    // Says locks are usable, because nothing else would: a lock is neither a
    // contact nor a cover, and its states are `locked` / `unlocked` rather
    // than anything that looks like open/closed (issue #176).
    // The device-class promise is a wall opening's. A skylight is deliberately
    // exempt from that inference (see `editor.ts`, where the guard is) —
    // Home Assistant has no roof-window class, so a velux binds to a `cover`
    // with `device_class: window`, the very class that would turn it back into
    // one. Repeating the promise here told a skylight author the opposite of
    // what the card does.
    helper: skylight
      ? "Contact or cover for the sash. A roof window keeps its type whatever the entity's device class says"
      : passage
        ? "Optional. A passage is always open, so this only badges it and takes its tap actions"
        : twoLeaves
          ? "Contact, cover or lock. Drives the first leaf; type and motion follow its device class"
          : "Contact, cover or lock — a lock reads unlocked as open. Type and motion follow its device class",
    selector: { entity: { filter: [{ domain: OPENING_ENTITY_DOMAINS }] } },
  });
  // One sensor per leaf (issues #145, #159). Only a two-leaved opening has a
  // second leaf to drive — a two-panel slider, or a hinged double — and only
  // once the first is bound: an opening whose *second* leaf alone has a sensor
  // would be more confusing than useful.
  if (twoLeaves && o.entity) {
    fields.push({
      name: "secondaryEntity",
      label: "Second leaf",
      helper: "Its own sensor for the other leaf — leave empty to move both together",
      selector: { entity: { filter: [{ domain: OPENING_ENTITY_DOMAINS }] } },
    });
  }
  // Tilt-and-turn (issue #409): a hinged window only. The threshold is asked
  // only of an angle sensor; a contact is tilted or it is not.
  if (openingCanTilt(o)) {
    fields.push({
      name: "tiltEntity",
      label: "Tilt sensor",
      helper: "Tilt-and-turn: an angle sensor or a contact that reads tilted. A handle sensor that reports tilted needs none",
      selector: { entity: { filter: [{ domain: ["sensor", "binary_sensor"] }] } },
    });
    if (o.tiltEntity?.startsWith("sensor.")) {
      fields.push({
        name: "tiltThreshold",
        label: "Tilted from",
        helper: "The angle at which the sash counts as tilted",
        selector: { number: { min: 0.5, max: 45, step: 0.5, mode: "box", unit_of_measurement: "°" } },
      });
      fields.push({
        name: "tiltFull",
        label: "Fully tilted at",
        helper: "The angle the sensor reads against the tilt stop. Smaller angles lean it in proportion",
        selector: { number: { min: 0.5, max: 90, step: 0.5, mode: "box", unit_of_measurement: "°" } },
      });
    }
  }
  // Offered on doors too: French doors and patio doors get shutters as well.
  // A hinged shutter usually reports through a contact sensor, so binary
  // sensors belong in the picker next to covers (issue #74).
  fields.push({
    name: "shutterEntity",
    label: skylight ? "Blind" : "Shutter",
    helper: skylight
      // Named for what it is on a roof window, and sold on what it does: with
      // the glass left glazed this is the only thing in the plan that can
      // darken the room under it.
      ? "Blackout blind over the glass — a cover, or a contact sensor. This is what stops the light"
      : "External shutter over this opening — a cover, or a contact sensor",
    selector: { entity: { filter: [{ domain: ["cover", "binary_sensor"] }] } },
  });
  if (o.shutterEntity) {
    // A roof window's blind has one shape and one direction: a sheet drawn
    // down over the glass from the head. There is no hinged variant to pick (a
    // shutter that folds back against a roof is not a thing), no side of a
    // wall to hang it on, and so no second panel to bind either — which is
    // why the next three fields are the wall opening's alone. Inverting it
    // is not: a contact on a roof blind reads backwards exactly as often.
    if (!skylight)
      fields.push({
        name: "shutterStyle",
        label: "Shutter type",
        helper: "Hinged panels fold back against the wall; roll-up slats disappear upward",
        selector: dropdown(opt("swing", "Hinged (louvered panels)"), opt("roll", "Roll-up (slats)")),
      });
    // Which face of the wall hinged panels hang on. Only asked for hinged
    // shutters: the roll curtain is drawn symmetrically about the wall line,
    // so the answer would change nothing on screen.
    if (!skylight && shutterStyleOf(o) === "swing") {
      fields.push({
        name: "shutterSide",
        label: "Shutter side",
        helper: "Which side of the wall the panels hang on",
        selector: dropdown(opt("far", "Away from the sash"), opt("near", "Same side as the sash")),
      });
    }
    // One contact per shutter panel (issue #159), on the same terms as the
    // opening's own second leaf above: only a hinged pair *has* a second panel
    // — a roll curtain is one piece — and only once the first is bound.
    if (!skylight && shutterStyleOf(o) === "swing") {
      fields.push({
        name: "shutterSecondaryEntity",
        label: "Second shutter panel",
        helper: "Its own contact for the other panel — leave empty to fold both together",
        selector: { entity: { filter: [{ domain: ["binary_sensor", "cover"] }] } },
      });
    }
    // Its own switch, not the opening's: a reed contact on a hinged shutter
    // routinely reads `on` when the panels are shut, while the window behind
    // it reads the other way round. Both switches say which animation they
    // invert, because with a shutter bound they sit one above the other and
    // "Invert" / "Invert shutter" left you guessing which was which.
    fields.push({
      name: "shutterInvert",
      label: skylight ? "Invert blind animation" : "Invert shutter animation",
      selector: { boolean: {} },
    });
  }
  // Named after what it flips — the opening's own leaf, which is a door or a
  // sash depending on what this is, the same way Leaves / Sashes above.
  // Offered whether or not an entity is bound: with one, it flips which
  // sensor reading counts as open; without one, it flips the type default a
  // door or window draws with no sensor to ask (openingDefaultOpen) — so an
  // unbound door can be drawn shut, or an unbound window drawn open.
  if (!passage) {
    fields.push({
      name: "invert",
      label:
        o.type === "door"
          ? "Invert door animation"
          : skylight
            ? "Invert skylight animation"
            : "Invert window animation",
      helper: o.entity
        ? undefined
        : // Only a swing door draws open with no sensor to ask
          // (openingDefaultOpen) — everything else, door, window or roof light,
          // draws shut.
          o.type === "door" && openingMotion(o) === "swing"
          ? "No sensor bound — draws shut instead of open"
          : "No sensor bound — draws open instead of shut",
      selector: { boolean: {} },
    });
  }
  fields.push(angleField());
  // The opening's own badge (issue #154 follow-up). Offered for any bound
  // opening, but sold on the case that needs it: a raised roll-up has nothing
  // left on the plan but a coloured line.
  if (o.entity) {
    fields.push({
      name: "showIcon",
      label: "Show icon",
      helper:
        openingMotion(o) === "roll"
          ? "A raised roll-up leaves only a line — this puts its state beside it, and opens its dialog when tapped"
          : "Shows this opening's state beside it, and opens its dialog when tapped",
      selector: { boolean: {} },
    });
    // Same bargain as the shutter's: only worth asking once the badge is
    // drawn, and an override trades the entity's open/closed pair for one
    // glyph, so it is not the default.
    if (o.showIcon) {
      fields.push({
        name: "icon",
        label: "Icon",
        helper: "Overrides the entity's own icon, which changes with its state",
        selector: { icon: {} },
      });
    }
  }
  if (o.shutterEntity) {
    // The shutter's badge. With the opening bound too it is what makes the
    // second entity visible, so it starts on and the switch is for a plan where
    // every window has one and they start to shout. With the shutter alone it
    // starts off, and is sold the way the opening's own badge is (issue #293).
    fields.push({
      name: "showShutterIcon",
      label: "Shutter icon",
      helper:
        !o.entity && shutterStyleOf(o) === "roll"
          ? "A raised roll-up leaves only a line — this puts the shutter's state beside it, and opens it when tapped"
          : "Shows the shutter's state beside the opening, and opens it when tapped",
      selector: { boolean: {} },
    });
    // Only worth asking once the badge is actually drawn. Left empty the badge
    // follows the entity, whose default glyph changes with the state — an
    // override is one glyph for both, which is why it is not the default.
    if (o.showShutterIcon ?? shutterMarkDefault(o)) {
      fields.push({
        name: "shutterIcon",
        label: "Icon",
        helper: "Overrides the shutter entity's own icon, which changes with its state",
        selector: { icon: {} },
      });
    }
  }
  // With both bound, which one a press leads with. Only a real question when
  // there are two entities to choose between — and the reason it exists: the
  // shutter used to be reachable by hold alone, which is not discoverable and
  // is awkward on a wall tablet.
  if (o.entity && o.shutterEntity) {
    fields.push({
      name: "tapTarget",
      label: "Tap opens",
      helper: "The other one moves to press-and-hold. Opens the dialog; use Tap action below to move the shutter itself",
      selector: dropdown(
        opt(
          "opening",
          o.type === "door"
            ? "The door"
            : skylight
              ? "The skylight"
              : passage
                ? "The passage"
                : "The window"
        ),
        opt("shutter", skylight ? "The blind" : "The shutter")
      ),
    });
  }
  // Actions, once there is anything to act on. The tap default names what the
  // card would do untouched — toggle for an open/close cover, more-info
  // otherwise — so the field never claims a default the card doesn't take.
  if (o.entity || o.shutterEntity) {
    fields.push(
      {
        name: "tap_action",
        label: "Tap action",
        selector: {
          ui_action: {
            default_action:
              openingActionForGesture(o, "tap", featuresOf)?.config.action ?? "none",
          },
        },
      },
      {
        name: "hold_action",
        label: "Hold action",
        // With both bound, holding reaches whichever entity the tap does not.
        // With only one, there is nothing left for hold to open.
        helper: o.entity && o.shutterEntity ? "Opens the entity the tap doesn't" : undefined,
        selector: {
          ui_action: {
            default_action: o.entity && o.shutterEntity ? "more-info" : "none",
          },
        },
      },
      {
        name: "double_tap_action",
        label: "Double-tap action",
        selector: { ui_action: { default_action: "none" } },
      }
    );
  }
  return {
    fields,
    data: {
      type: o.type,
      motion,
      length: o.length,
      // The *effective* pair, not the raw ones: a skylight placed without a
      // stated width still has one (SKYLIGHT_WIDTH_RATIO of its length), and
      // a Width box that opened empty on a rectangle plainly drawn on the
      // canvas would be a box claiming the drawing has no width.
      width: skylightWidth(o),
      ceilingHeight: skylightCeilingHeight(o),
      sill: openingSill(o),
      openingHeight: o.openingHeight,
      paneCount: windowPanes(o).length,
      doorPanelCount: o.panels?.length ?? 0,
      ...Object.fromEntries((o.panels ?? []).slice(0, 8).flatMap((p, i) => [[`doorPanel${i}Height`, p.height ?? 1], [`doorPanel${i}Material`, p.material ?? "solid"]])),
      ...Object.fromEntries(windowPanes(o).flatMap((p, i) => [
        [`pane${i}Height`, p.height], [`pane${i}Motion`, p.motion],
        [`pane${i}Entity`, p.entity ?? ""], [`pane${i}Invert`, p.invert ?? false],
      ])),
      hinge: o.flipH ? "right" : "left",
      opens: o.flipV ? "other" : "this",
      slide: o.flipH ? "right" : "left",
      style,
      sash: openingSash(o),
      entity: o.entity ?? "",
      secondaryEntity: o.secondaryEntity ?? "",
      tiltEntity: o.tiltEntity ?? "",
      tiltThreshold: o.tiltThreshold ?? DEFAULT_TILT_THRESHOLD,
      tiltFull: o.tiltFull ?? DEFAULT_TILT_FULL,
      glazed: openingIsGlazed(o),
      sunlight: o.sunlight ?? true,
      shutterEntity: o.shutterEntity ?? "",
      shutterSecondaryEntity: o.shutterSecondaryEntity ?? "",
      shutterStyle: shutterStyleOf(o),
      shutterSide: o.shutterFlipV ? "near" : "far",
      shutterInvert: o.shutterInvert ?? false,
      showShutterIcon: o.showShutterIcon ?? shutterMarkDefault(o),
      shutterIcon: o.shutterIcon ?? "",
      showIcon: o.showIcon ?? false,
      icon: o.icon ?? "",
      tapTarget: o.tapTarget ?? "opening",
      invert: o.invert ?? false,
      angle: o.angle,
      tap_action: o.tap_action,
      hold_action: o.hold_action,
      double_tap_action: o.double_tap_action,
    },
    toPatch(patch) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (k === "doorPanelCount" || /^doorPanel\d+(Height|Material)$/.test(k)) continue;
        if (k === "paneCount" || /^pane\d+(Height|Motion|Entity|Invert)$/.test(k)) continue;
        if (k === "openingHeight") {
          out.openingHeight = typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;
        } else if (k === "shutterEntity") {
          out.shutterEntity = v;
          // Everything that only means something *with* a shutter goes with
          // it. Left behind, a stale invert or side would silently reapply to
          // whatever shutter is bound next.
          if (!v) {
            out.shutterStyle = undefined;
            out.shutterFlipV = undefined;
            out.shutterInvert = undefined;
            out.shutterActiveColor = undefined;
            // Including the other panel's contact (issue #159): a shutter that
            // isn't there has no second panel.
            out.shutterSecondaryEntity = undefined;
            // Nothing left to lead with, so the choice goes too — otherwise it
            // would silently point the tap at the next shutter bound here.
            out.tapTarget = undefined;
            // Same for the badge and its glyph: there is nothing to badge.
            out.showShutterIcon = undefined;
            out.shutterIcon = undefined;
          }
        } else if (k === "sunlight") {
          // On is the default, so only "off" is worth writing down.
          out.sunlight = v ? undefined : false;
        } else if (k === "glazed") {
          // Only an answer that differs from the type's own default is worth
          // writing down, and the two types that ask default opposite ways: a
          // door is opaque until it says otherwise, a skylight is glass until
          // it does. A window never asks — it is glass by definition — so its
          // answer is always the default and always dropped.
          out.glazed =
            o.type === "door" ? (v ? true : undefined) : skylight ? (v ? undefined : false) : undefined;
        } else if (k === "width") {
          // Skylights only, and always written: it is half of what the
          // rectangle is, so leaving it to the default ratio the moment
          // someone types the length it already has would silently resize it.
          out.width = skylight && typeof v === "number" && v > 0 ? v : undefined;
        } else if (k === "ceilingHeight") {
          // An ordinary storey is the default, so it stays out of the YAML.
          out.ceilingHeight =
            skylight && typeof v === "number" && v !== 1 ? v : undefined;
        } else if (k === "entity") {
          out.entity = v;
          // The badge and its glyph only mean something with an entity to
          // badge, exactly as the shutter's pair above. Left behind, they
          // would reappear on whatever gets bound here next.
          if (!v) {
            out.showIcon = undefined;
            out.icon = undefined;
          }
        } else if (k === "shutterSide") out.shutterFlipV = v === "near" || undefined;
        else if (k === "shutterInvert") out.shutterInvert = v || undefined;
        // The opening is the default, so it stays out of the YAML.
        else if (k === "tapTarget") out.tapTarget = v === "shutter" ? "shutter" : undefined;
        // showShutterIcon is settled after the loop, against the entity this
        // patch leaves behind rather than the one it found.
        else if (k === "showShutterIcon") continue;
        // The opening's badge defaults the other way round, so only "on" is.
        // Switching it off takes the glyph with it: kept, it would silently
        // reapply the next time someone turned the badge back on.
        else if (k === "showIcon") {
          out.showIcon = v ? true : undefined;
          if (!v) out.icon = undefined;
        }
        else if (k === "motion") {
          const motion =
            v === "slide" || v === "roll" || v === "fixed" || v === "awning"
              ? (v as "slide" | "roll" | "fixed" | "awning")
              : undefined;
          out.motion = motion;
          // sliderStyle only applies while sliding — drop it when switching
          // away (issue #145).
          if (v !== "slide") out.sliderStyle = undefined;
          // Nothing swings any more, so the sash's share of the frame has
          // nothing left to describe (issue #218).
          if (v !== "swing") out.sashSpan = undefined;
          // The second leaf's sensor goes only if the opening this *becomes*
          // has no second leaf. Asked of the result rather than of the motion,
          // because since issue #159 a hinged double has one too: a two-sensor
          // slider turned into a casement pair keeps both contacts.
          if (!openingHasTwoLeaves({
            ...o,
            motion,
            sliderStyle: v === "slide" ? o.sliderStyle : undefined,
          } as Opening))
            out.secondaryEntity = undefined;
        } else if (k === "sill") {
          // The sill every window stood on before this field is the default,
          // so it stays out of the YAML.
          out.sill =
            o.type === "window" && typeof v === "number" && v !== SILL_FRACTION ? v : undefined;
        } else if (k === "sashSpan") {
          // A full-width sash is what every opening drew before this field,
          // so it is the default and stays out of the YAML (issue #218).
          out.sashSpan = typeof v === "number" && v < 1 ? v : undefined;
        } else if (k === "sash") {
          // The two types default the other way round — a window opens with
          // two sashes, a door with one leaf — so only the value that is *not*
          // this type's default is worth writing down.
          out.sash = v === defaultSash(o.type) ? undefined : v;
          // Dropping to one leaf leaves nothing for the second sensor to
          // drive (issue #159).
          if (!openingHasTwoLeaves({ ...o, sash: v as "single" | "double" } as Opening))
            out.secondaryEntity = undefined;
          // Two sashes already split the opening between them, so there is no
          // leftover pane for `sashSpan` to describe (issue #218).
          if (v === "double") out.sashSpan = undefined;
        } else if (k === "shutterStyle") {
          out.shutterStyle = v;
          // Only a hinged pair has a second panel — a roll curtain is one
          // piece — so switching to slats drops its contact (issue #159).
          if (v !== "swing") out.shutterSecondaryEntity = undefined;
        }
        else if (k === "hinge" || k === "slide") out.flipH = v === "right" || undefined;
        // Switching type is the one edit that can leave a field describing
        // something the opening no longer is. Both directions have to be swept
        // — a door turned into a roof light carries a slider style and a hinge
        // jamb it can never use again, and a roof light turned into a window
        // carries a second side and a ceiling height that would come back the
        // day someone turned it into a skylight again, at whatever size it
        // used to be. Left behind, both are invisible in the editor (their
        // fields are not even rendered) and plainly wrong in the YAML.
        else if (k === "opens") out.flipV = v === "other" || undefined;
        else if (k === "style") {
          out.sliderStyle = v === "single" ? undefined : v;
          // Only a two-panel style has a second moving panel to bind. Asked of
          // the style itself, so a style added later can't be forgotten here.
          if (!sliderStyleHasTwoLeaves(v as SliderStyle)) out.secondaryEntity = undefined;
        }
        else if (k === "invert") out.invert = v || undefined;
        else if (k === "tiltEntity") {
          out.tiltEntity = v || undefined;
          // A contact has no angle to compare.
          if (typeof v !== "string" || !v.startsWith("sensor.")) {
            out.tiltThreshold = undefined;
            out.tiltFull = undefined;
          }
        } else if (k === "tiltThreshold") {
          out.tiltThreshold = typeof v === "number" && v > 0 && v !== DEFAULT_TILT_THRESHOLD ? v : undefined;
        } else if (k === "tiltFull") {
          out.tiltFull = typeof v === "number" && v > 0 && v !== DEFAULT_TILT_FULL ? v : undefined;
        }
        else if (k === "type") {
          out.type = v;
          // Only a window stands on a sill; anything else would carry it as
          // noise until it became a window again.
          if (v !== "window" || o.type !== "window") out.sill = undefined;
          if (v === "skylight") {
            out.motion = undefined;
            out.sliderStyle = undefined;
            out.sashSpan = undefined;
            out.sash = undefined;
            out.secondaryEntity = undefined;
            out.shutterStyle = undefined;
            out.shutterFlipV = undefined;
            out.shutterSecondaryEntity = undefined;
            // Its default glazing is the opposite of a door's, so a door's
            // `glazed: true` would read as "a glazed skylight", which is
            // every skylight, and survive as noise.
            out.glazed = undefined;
          } else if (skylight) {
            out.width = undefined;
            out.ceilingHeight = undefined;
            out.glazed = undefined;
            // …and the wall-opening fields a skylight was *ignoring* rather
            // than lacking. Nothing in the editor can put them on one — the
            // form does not offer them — but a hand-written plan can, and a
            // skylight carrying `motion: slide` is harmless right up until the
            // moment it becomes a window and the slider wakes up. The sweep
            // has to run both ways or it only half works.
            //
            // `flipH` is the deliberate omission, in both directions. It is a
            // mirror rather than a mechanism: on a wall opening it picks the
            // hinge jamb or the slide direction, on a roof light it turns a
            // symmetrical rectangle and so changes nothing anyone can see.
            // Clearing it would mean a window turned into a skylight and back
            // came home hinged on the other side, which is a worse surprise
            // than the one it would prevent — there is nothing to prevent,
            // because the flag cannot do any harm while it is a skylight.
            out.motion = undefined;
            out.sliderStyle = undefined;
            out.sashSpan = undefined;
            out.sash = undefined;
            out.secondaryEntity = undefined;
            out.shutterStyle = undefined;
            out.shutterFlipV = undefined;
            out.shutterSecondaryEntity = undefined;
          }
          // A door turned into a passage has lost its leaf (issue #309), and
          // everything that described the leaf goes with it: left behind it
          // is hidden from the form and would come back as a hinge, a slider
          // or an inverted sensor the day the gap became a door again. Both
          // ways, as for the skylight: a hand-written passage can carry a
          // leaf it is ignoring, and it would wake the moment the passage
          // became a door. The shutter stays — it hangs over the gap, not off
          // the leaf — and so does `flipH`, for the reason given above.
          if (v === "passage" || passage) {
            out.motion = undefined;
            out.sliderStyle = undefined;
            out.sashSpan = undefined;
            out.sash = undefined;
            out.secondaryEntity = undefined;
            out.glazed = undefined;
            out.invert = undefined;
          }
        }
        else out[k] = v;
      }
      if (Object.keys(patch).some(k => k === "doorPanelCount" || /^doorPanel\d+(Height|Material)$/.test(k))) {
        const n = typeof patch.doorPanelCount === "number" && Number.isFinite(patch.doorPanelCount) ? Math.max(0, Math.min(8, Math.round(patch.doorPanelCount))) : o.panels?.length ?? 0;
        out.panels = n ? Array.from({ length: n }, (_, i) => {
          const height = patch[`doorPanel${i}Height`] ?? o.panels?.[i]?.height ?? 1;
          const material = patch[`doorPanel${i}Material`] ?? o.panels?.[i]?.material;
          return { height: typeof height === "number" && Number.isFinite(height) && height > 0 ? height : 1, material: material === "glass" ? "glass" : "solid" };
        }) : undefined;
      }
      if ("type" in out && out.type !== "door") out.panels = undefined;
      if (Object.keys(patch).some((k) => k === "paneCount" || /^pane\d+(Height|Motion|Entity|Invert)$/.test(k))) {
        const previous = windowPanes(o);
        const raw = patch.paneCount;
        const count = typeof raw === "number" && Number.isFinite(raw)
          ? Math.max(0, Math.min(MAX_WINDOW_PANES, Math.round(raw))) : previous.length;
        const panes = Array.from({ length: count }, (_, i) => ({ ...previous[i] }));
        for (let i = 0; i < count; i++) {
          const p = panes[i];
          for (const [field, key] of [["Height", "height"], ["Motion", "motion"], ["Entity", "entity"], ["Invert", "invert"]] as const) {
            const k = `pane${i}${field}`;
            if (k in patch) (p as Record<string, unknown>)[key] = patch[k];
          }
        }
        out.panes = count ? windowPanes({ ...o, panes }) : undefined;
      }
      if ("type" in out && out.type !== "window") {
        out.panes = undefined;
        out.openingHeight = undefined;
      }
      // Only the answer that differs from the default is worth writing down —
      // "off" beside a bound opening, "on" for a shutter alone (issue #293) —
      // and the default follows the opening's entity. So it is judged against
      // the entity after this patch, and binding or clearing that entity
      // drops a stored answer that has just become the default: a shutter-only
      // `true` once a window contact is bound, a `false` once it is cleared.
      // A cleared shutter has already taken the switch with it, above.
      //
      // A badge this patch leaves hidden takes its glyph override too, the way
      // Show icon takes `icon`: the field disappears with the badge, and a kept
      // override would silently reapply the next time it was switched on. That
      // covers the switch turned off and, since the default moves with the
      // entity, a contact cleared from under a badge that was only on by default.
      // Only a hinged window tilts (issue #409): a type or motion change that
      // makes it anything else takes the tilt sensor with it.
      if (("type" in out || "motion" in out) && !openingCanTilt({
        type: ("type" in out ? out.type : o.type) as Opening["type"],
        motion: ("motion" in out ? out.motion : o.motion) as Opening["motion"],
      })) {
        out.tiltEntity = undefined;
        out.tiltThreshold = undefined;
        out.tiltFull = undefined;
      }
      if (!("shutterEntity" in patch && !patch.shutterEntity)) {
        const after = { entity: "entity" in out ? (out.entity as string | undefined) : o.entity };
        const byDefault = shutterMarkDefault(after);
        if ("showShutterIcon" in patch) {
          const v = !!patch.showShutterIcon;
          out.showShutterIcon = v === byDefault ? undefined : v;
          if (!v) out.shutterIcon = undefined;
        } else if ("entity" in out) {
          if (o.showShutterIcon === byDefault) out.showShutterIcon = undefined;
          if (o.shutterIcon && !(o.showShutterIcon ?? byDefault)) out.shutterIcon = undefined;
        }
      }
      return out;
    },
  };
}

/**
 * When `it` sits inside a Home Assistant area-linked {@link Area} on the
 * plan, `areaScope` narrows the `entity`/`secondaryEntity` pickers to that HA
 * area's entities — but never to an empty list, and never hiding the entity
 * already bound (see {@link areaScopedEntity}). `include_entities` on the entity selector is the
 * assumed-but-unverified `<ha-form>` equivalent of `ha-entity-picker`'s own
 * `.includeEntities` property — see areas.md decision #5.
 */
/**
 * Scoping applied to an element's entity pickers because it sits inside an
 * Area linked to a Home Assistant area (issue #83). `name` is shown to the
 * user so the narrowed list is never a mystery.
 */
export interface AreaEntityScope {
  entities: string[];
  name?: string;
}

/**
 * Entity selector for an element inside a linked Area.
 *
 * Two rules keep the scoping from becoming a trap:
 * - an **empty** area list means "don't filter at all". `include_entities: []`
 *   renders a picker with *nothing* in it — not even searchable — which is
 *   what happens whenever the linked HA area has no entities assigned (very
 *   common: many setups assign areas to devices only, or not at all).
 * - the currently bound entity is **always** included, so opening an existing
 *   element never shows an empty box just because that entity lives elsewhere.
 */
function areaScopedEntity(
  scope: AreaEntityScope | undefined,
  current?: string
): Record<string, unknown> {
  if (!scope?.entities.length) return { entity: {} };
  const include = current && !scope.entities.includes(current)
    ? [...scope.entities, current]
    : scope.entities;
  return { entity: { include_entities: include } };
}

/** Helper text telling the user their picker is area-scoped, and how to undo it. */
function areaScopeHelper(scope: AreaEntityScope | undefined, base?: string): string | undefined {
  if (!scope?.entities.length) return base;
  const where = scope.name ? `the ${scope.name} area` : "this area";
  const note = `Only entities in ${where} — turn off “Filter entities” on the room to see all`;
  return base ? `${base}. ${note}` : note;
}

/**
 * The badge as one choice (issue #127), collapsing the three switches that
 * used to spell it out — `display`, `badgeContent` and `iconAnimation`.
 *
 * They were never three independent questions: `iconAnimation` only means
 * something while the badge holds an icon, `badgeContent` means nothing at all
 * while `display: ripple` draws no badge, and picking "Value" left an "Animate
 * icon" dropdown on screen that did nothing. What is left is one question —
 * *what is in the badge* — with the animation as three of its answers.
 *
 * The ring is the one genuinely separate axis (a spinning fan icon inside a
 * ripple is a real combination), so it stays its own toggle rather than
 * becoming options that would multiply this list by two.
 *
 * There is no `auto`: "auto" is a fact about the config format, not about what
 * the user is looking at. The dropdown names the animation the card is
 * actually playing — a fan reads *spinning*, a media player *pulsing* — by
 * resolving `auto` through {@link domainIconAnimation}. Nothing about the card
 * changes; `auto` stays the default `render.ts` applies to configs nobody has
 * touched.
 *
 * The config keys are untouched: this is the editor's view of them, so every
 * existing YAML — including combinations this dropdown cannot name — keeps
 * rendering exactly as before.
 */
export type BadgeMode = "icon" | "spin" | "pulse" | "value" | "picture" | "none";

/** Domains whose state carries a profile picture (issue #420). */
const PICTURE_DOMAINS = new Set(["person", "device_tracker"]);

/** {@link BadgeMode} for an item, reading the three keys it stands in for. */
function badgeModeOf(it: FloorItem): BadgeMode {
  // A ripple-only device draws no badge, whatever `badgeContent` says.
  if ((it.display ?? "badge") === "ripple") return "none";
  const content = badgeContentOf(it);
  if (content !== "icon") return content;
  const anim = it.iconAnimation ?? "auto";
  if (anim === "spin" || anim === "pulse") return anim;
  // "auto" (and an absent key) shows as whatever it resolves to for this
  // entity, so the menu never says one thing while the badge does another.
  return anim === "auto" ? (domainIconAnimation(it.entity) ?? "icon") : "icon";
}

/** Whether the device draws a ripple ring — the other half of `display`. */
export function itemHasRipple(it: FloorItem): boolean {
  return (it.display ?? "badge") !== "badge";
}

/** The three config keys implied by a badge mode + ring choice. */
function badgeModePatch(mode: BadgeMode, ripple: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {
    badgeContent: mode === "value" || mode === "picture" || mode === "none" ? mode : "icon",
    // Touching the badge retires the `showIcon` boolean it replaced (issue
    // #106), so a migrated config carries one setting rather than two that
    // could later be edited into disagreeing. Configs nobody touches keep
    // working through badgeContentOf's fallback.
    showIcon: undefined,
    display: !ripple ? "badge" : mode === "none" ? "ripple" : "iconRipple",
  };
  // Only the icon modes say anything about animation; "Value"/"Picture"/
  // "Nothing" leave the stored setting alone, so switching away and back does
  // not lose it.
  if (mode === "icon" || mode === "spin" || mode === "pulse")
    out.iconAnimation = mode === "icon" ? "none" : mode;
  return out;
}

/**
 * What the badge is reading *right now*, for the "Badge reads" row (issue
 * #136). Resolved off `hass` at the call site, like {@link itemEffectsForm}'s
 * `deviceClass`, because this file stays pure.
 *
 * `source` is load-bearing rather than cosmetic. A plug whose badge shows its
 * power sensor through {@link badgeReading}'s fallback has no `badgeEntity`
 * stored, so a dropdown defaulting to "primary" would name the switch while
 * the badge shows watts — and the next unrelated edit would write that down
 * and drop the reading to an icon.
 */
export interface BadgeSourceInfo {
  /** Where the badge's number is coming from right now. */
  source: "primary" | number;
  /** Friendly names, falling back to the entity ids when hass has none. */
  primaryLabel?: string;
  /** One per reading, positionally, so the dropdown can name each. */
  readingLabels?: (string | undefined)[];
}

/**
 * The device's own entity and attribute — the first reading, and the one
 * `showState` governs.
 *
 * Its own group so the editor can slot the repeatable "Other entities" rows
 * *directly beneath it* (issue #180), which is where the old "Second entity" /
 * "2nd attribute" pair used to sit. Everything a device reads is then in one
 * place and in the order it appears on the label, rather than the second
 * reading being a form field and the third onwards being a list further down.
 */
export function itemEntityForm(it: FloorItem, areaScope?: AreaEntityScope): FormSpec {
  return {
    fields: [
      {
        name: "entity",
        label: "Entity",
        required: true,
        helper: areaScopeHelper(areaScope),
        selector: areaScopedEntity(areaScope, it.entity),
      },
      {
        name: "attribute",
        label: "Attribute",
        helper: "Show this attribute instead of the state (e.g. current_temperature)",
        selector: { attribute: { entity_id: it.entity } },
      },
    ],
    data: { entity: it.entity ?? "", attribute: it.attribute ?? "" },
    toPatch: identity,
  };
}

// ---- the device panel, in groups (issue #180 follow-up) --------------------
//
// A section header rather than a doc comment: it describes the seven functions
// below rather than any one of them, and the repo spells that with a banner.
//
// It had grown to two dozen controls in one flat run — Name between Attribute
// and Badge shows, Show state eleven rows below the entity it describes — and
// the order was the order things had been added in rather than any order you
// would look for them in. So the panel is now seven groups, each rendered with
// its own heading and rule by the editor, and each of these functions is one
// of them.
//
// They are separate `FormSpec`s rather than one form with dividers because the
// hand-rolled rows (the readings list, the icon, the colour pickers) have to
// interleave with the `ha-form` fields, and `ha-form` renders one flat block.
// Same reason {@link areaNameForm} and {@link areaForm} are two.
//
// Group order, and the reasoning:
//
// 1. **Identity** — Name, Show name. What the thing *is*, and it is the first
//    question anyone answers.
// 2. **What it reads** — Entity, Attribute, Show state, then the other
//    entities. Show state sits with the entity whose state it shows.
// 3. **Label** — position and size, offered only while a label renders.
// 4. **Badge** — the circle: what it holds, which reading, its glyph and size.
// 5. **Colour** — the active colour and the state rules that supersede it.
// 6. **Effects** — ripple and cast light, each offered only where it means
//    something.
// 7. **Behaviour** — when it is drawn at all, and what a press does.
//

/** Group 1: what this device is called. */
export function itemIdentityForm(it: FloorItem): FormSpec {
  return {
    fields: [
      { name: "name", label: "Name", selector: { text: {} } },
      {
        name: "showName",
        label: "Show name",
        helper: "Adds the name to the label line",
        selector: { boolean: {} },
      },
    ],
    data: { name: it.name ?? "", showName: it.showName ?? false },
    toPatch: identity,
  };
}

/**
 * Group 2, second half: whether the device's own state joins the label.
 *
 * Its own one-field spec so the editor can put it directly under the entity
 * and attribute it describes, with the readings list below it — the whole of
 * "what this device reads", in the order the label prints it.
 */
export function itemShowStateForm(it: FloorItem): FormSpec {
  return {
    fields: [
      {
        name: "showState",
        label: "Show state",
        helper: "Adds this entity's own state to the label line",
        selector: { boolean: {} },
      },
    ],
    data: { showState: it.showState ?? it.kind === "sensor" },
    toPatch: identity,
  };
}

/** Group 3: where the label sits and how big it is. */
export function itemLabelForm(it: FloorItem, overlayScale?: OverlayScale): FormSpec {
  const fields: FormField[] = [
    {
      name: "labelPosition",
      label: "Label position",
      helper: "Beside the badge, a long reading grows one way only. Auto picks the side that stays clear of walls and other labels",
      selector: dropdown(
        opt("below", "Below"),
        opt("above", "Above"),
        opt("left", "Left"),
        opt("right", "Right"),
        opt("auto", "Auto")
      ),
    },
    {
      name: "labelSize",
      label: "Label size",
      selector: { number: { min: 8, max: 40, step: 1, mode: "slider", unit_of_measurement: overlayUnit(overlayScale) } },
    },
    {
      name: "disableLabelColor",
      label: "Disable label color",
      helper: "Keeps the text in its default color even if the icon changes color",
      selector: { boolean: {} },
    },
  ];

  if (it.disableLabelColor) {
    fields.push({
      name: "useCustomLabelColor",
      label: "Own color",
      helper: "Override the theme default with a fixed custom color",
      selector: { boolean: {} },
    });
  }

  return {
    fields,
    data: {
      labelPosition: labelPositionOf(it),
      labelSize: it.labelSize ?? DEFAULT_LABEL_SIZE,
      disableLabelColor: it.disableLabelColor ?? false,
      useCustomLabelColor: it.useCustomLabelColor ?? false,
      labelCustomColor: it.labelCustomColor ?? "",
    },
    toPatch: (p) => {
      const out = { ...p };

      // IMPORTANT: Determine the actual future state
      const isDisable = out.disableLabelColor ?? it.disableLabelColor ?? false;
      const isCustom = out.useCustomLabelColor ?? it.useCustomLabelColor ?? false;

      if (out.labelPosition === "below") out.labelPosition = undefined;
      if (out.disableLabelColor === false) out.disableLabelColor = undefined;
      if (out.useCustomLabelColor === false) out.useCustomLabelColor = undefined;

      // Clean up based on the ACTUAL state
      if (!isDisable) {
        out.useCustomLabelColor = undefined;
        out.labelCustomColor = undefined;
      } else if (!isCustom) {
        out.labelCustomColor = undefined;
      }

      if (out.labelCustomColor === "") out.labelCustomColor = undefined;

      return out;
    },
  };
}
/**
 * Group 4: the badge — what it holds, which reading, and how big it is.
 *
 * `badgeSource` is a hass-derived fact resolved at the call site rather than
 * here: what the badge is reading *right now*, so "Badge reads" can open on it
 * instead of on a guess. See {@link BadgeSourceInfo}.
 *
 * `numericReading` is the other hass-derived fact: whether the device's
 * reading is a number right now. The icon fill (issue #421) is offered only
 * then, or while it is already on, so a switch or a door contact is never
 * shown a control that could only draw an empty or a full icon.
 */
export function itemBadgeForm(
  it: FloorItem,
  badgeSource?: BadgeSourceInfo,
  overlayScale?: OverlayScale,
  numericReading?: boolean,
): FormSpec {
  const mode = badgeModeOf(it);
  // "Picture" (issue #420) is offered where there is a picture to show: the
  // presence domains, whose state carries the person's profile photo, or a
  // device already set to it (a custom picture, or YAML on another domain),
  // so the menu can always name what the badge is doing.
  const offerPicture = mode === "picture" || !!it.picture || PICTURE_DOMAINS.has(it.entity?.split(".")[0] ?? "");
  const fields: FormField[] = [
    {
      name: "badgeMode",
      label: "Badge shows",
      helper:
        "Animations play only while the entity is active. Value puts the reading in the badge, falling back to the icon when there is no number" +
        (offerPicture ? ". Picture shows the person's profile picture, falling back to the icon when there is none" : ""),
      selector: dropdown(
        opt("icon", "Icon, still"),
        opt("spin", "Icon, spinning"),
        opt("pulse", "Icon, pulsing"),
        opt("value", "Value"),
        ...(offerPicture ? [opt("picture", "Picture")] : []),
        opt("none", "Nothing")
      ),
    },
  ];
  if (mode === "picture") {
    fields.push({
      name: "picture",
      label: "Picture URL",
      helper:
        "Leave empty to use the entity's own picture. Falls back to the icon when there is none or the entity is offline",
      selector: { text: {} },
    });
  }
  // Which reading the value comes from (issue #136) — offered only where it is
  // a real question: the badge has to be showing a value, and the device has to
  // have more than one reading to choose between. Most devices never see this.
  //
  // The options name the entities rather than offering an "Automatic", the
  // precedent from #127's dropdown: "auto" is a fact about the config format,
  // not about what the user is looking at. One option per reading, not just
  // "the second one" — a plug showing power, link quality and battery can badge
  // whichever it likes (issue #180).
  const readings = itemReadings(it);
  if (mode === "value" && readings.length) {
    fields.push({
      name: "badgeEntity",
      label: "Badge reads",
      helper: "Which of this device's readings the badge shows",
      selector: dropdown(
        opt("primary", badgeSource?.primaryLabel || it.entity || "Main entity"),
        ...readings.map((r, i) =>
          opt(
            String(i),
            badgeSource?.readingLabels?.[i] ||
              r.entity ||
              (r.attribute ? `${it.entity || "this device"} · ${r.attribute}` : `Reading ${i + 1}`)
          )
        )
      ),
    });
  }
  // How the number is rounded (issue #452) — only while there is a number.
  if (badgeModeOf(it) === "value") {
    fields.push({
      name: "badgeDecimals",
      label: "Badge decimals",
      helper:
        "Entity's precision follows the display precision set in Home Assistant, for readings of an entity's state",
      selector: dropdown(
        opt("default", "Rounded (default)"),
        opt("auto", "Entity's precision"),
        opt("0", "0"),
        opt("1", "1"),
        opt("2", "2"),
        opt("3", "3")
      ),
    });
  }
  // The icon fill (issue #421): an icon badge only, since a value badge already
  // shows the number and a badge showing nothing has no glyph to fill.
  const fillRange = badgeFillRange(it.fill);
  if ((mode === "icon" || mode === "spin" || mode === "pulse") && (numericReading || fillRange)) {
    fields.push({
      name: "fill",
      label: "Fill the icon by its reading",
      helper: "The icon fills from the bottom: empty at the lowest reading, full at the highest",
      selector: { boolean: {} },
    });
    if (fillRange)
      fields.push(
        { name: "fillMin", label: "Empty at", selector: { number: { mode: "box", step: "any" } } },
        { name: "fillMax", label: "Full at", selector: { number: { mode: "box", step: "any" } } }
      );
  }
  fields.push(
    {
      name: "elevationFrom",
      label: "Height above floor",
      helper: "Badge height in canvas units in isometric view, displayed no higher than the wall cut. Leave empty for floor level. The 2D position and floor lighting stay unchanged.",
      selector: { number: { min: 0, max: 10000, step: 1, mode: "box" } },
    },
    {
      name: "size",
      label: "Size",
      selector: { number: { min: 16, max: 160, step: 2, mode: "slider", unit_of_measurement: overlayUnit(overlayScale) } },
    },
    angleField(true)
  );
  return {
    fields,
    data: {
      badgeMode: mode,
      picture: it.picture ?? "",
      fill: !!fillRange,
      fillMin: fillRange?.min ?? DEFAULT_FILL_MIN,
      fillMax: fillRange?.max ?? DEFAULT_FILL_MAX,
      // The dropdown's values are strings, so the stored index (or the legacy
      // "secondary") is spelled the same way here; toPatch turns it back into
      // a number. Opens on what the badge is *actually* reading when nothing
      // is chosen, which is the whole point of badgeSource (issue #136).
      badgeEntity: String(badgeEntityIndex(it.badgeEntity) ?? badgeSource?.source ?? "primary"),
      // A value the dropdown does not offer (hand-written YAML) is one the
      // badge ignores too, so it opens on what is actually drawn.
      badgeDecimals: String(badgeDecimalsOf(it.badgeDecimals) ?? "default"),
      size: it.size ?? DEFAULT_ITEM_SIZE,
      elevationFrom: it.elevation?.from,
      angle: it.angle ?? 0,
    },
    // "Badge shows" is the editor's spelling of three config keys (issue
    // #127) — expand it back, carrying the ripple state off the item since
    // that control lives in another group now.
    toPatch: (p) => {
      let out = p;
      if ("elevationFrom" in out) {
        const { elevationFrom, ...rest } = out;
        out = { ...rest, elevation: { from: normalizeElevationFrom(elevationFrom) } };
      }
      // The dropdown speaks strings; the config stores "primary" or an index.
      // Written as a number so the legacy "secondary" spelling stops spreading
      // to configs that never had it.
      if ("badgeEntity" in out && typeof out.badgeEntity === "string" && out.badgeEntity !== "primary")
        out = { ...out, badgeEntity: Number(out.badgeEntity) };
      // A cleared URL is no key, not an empty one.
      if ("picture" in out && !(typeof out.picture === "string" && out.picture.trim()))
        out = { ...out, picture: undefined };
      // Same for the decimals: "default" is no key at all, digits a number.
      if ("badgeDecimals" in out)
        out = {
          ...out,
          badgeDecimals:
            out.badgeDecimals === "auto" ? "auto" : out.badgeDecimals === "default" || out.badgeDecimals == null
              ? undefined
              : Number(out.badgeDecimals),
        };
      // The fill's three controls are one config key (issue #421): `true` for
      // the percentage range, the range itself only when it differs from it.
      if ("fill" in out || "fillMin" in out || "fillMax" in out) {
        const { fill: on, fillMin, fillMax, ...rest } = out as Record<string, unknown>;
        const now = badgeFillRange(it.fill);
        const enabled = on === undefined ? !!now : on === true;
        const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
        const min = num(fillMin, now?.min ?? DEFAULT_FILL_MIN);
        const max = num(fillMax, now?.max ?? DEFAULT_FILL_MAX);
        out = {
          ...rest,
          fill: !enabled
            ? undefined
            : min === DEFAULT_FILL_MIN && max === DEFAULT_FILL_MAX
              ? true
              : { min, max },
        };
      }
      if (!("badgeMode" in out)) return out;
      const { badgeMode, ...rest } = out;
      return {
        ...rest,
        ...badgeModePatch((badgeMode as BadgeMode | undefined) ?? badgeModeOf(it), itemHasRipple(it)),
      };
    },
  };
}

/**
 * Group 6: the optional visual extras, each offered only where it means
 * something — a ring on a thermostat says "someone is here", which is a lie,
 * and a pool of colour belongs to an entity that can actually be on.
 *
 * Returns `undefined` when this device qualifies for neither, so the editor
 * can leave the whole group out rather than print an empty heading.
 *
 * `deviceClass` and `entity` are resolved off `hass` at the call site, as the
 * openings already do theirs. The class separates a motion sensor from a door
 * contact, and so decides whether the ring is offered at all (issue #127).
 * The state object is what {@link entitySupportsGlow} reads — colour modes, or
 * a plain on/off state — rather than the entity's domain.
 */
export function itemEffectsForm(
  it: FloorItem,
  deviceClass?: string,
  entity?: { state?: string; attributes?: Record<string, unknown> } | null,
  overlayScale?: OverlayScale,
): FormSpec | undefined {
  const ripple = itemHasRipple(it);
  const canRipple = isRippleEntity(it.entity, deviceClass);
  // A pool already turned on stays editable when the entity has dropped out
  // of hass, so the control that turns it off does not vanish with it.
  const casts = entitySupportsGlow(entity) || !!it.glow;
  if (!canRipple && !casts) return undefined;
  const strip = stripRun(it) !== undefined;
  const spot = spotCone(it) !== undefined;
  const fields: FormField[] = [];
  if (canRipple) {
    fields.push({
      name: "ripple",
      label: "Ripple",
      // "Detected" rather than "the sensor is on": this is offered to a
      // device_tracker and a person too, and neither of those is a sensor.
      // It stays vague about *what* is detected because a vibration sensor
      // rings for a knock, not for presence (issue #202).
      helper: "Draws a pulsing ring while this device detects something",
      selector: { boolean: {} },
    });
    if (ripple) {
      fields.push({
        name: "rippleSize",
        label: "Ripple size",
        selector: {
          number: { min: 40, max: 400, step: 4, mode: "slider", unit_of_measurement: overlayUnit(overlayScale) },
        },
      });
      fields.push({
        name: "rippleDirection",
        label: "Ripple direction",
        selector: {
          number: { min: 0, max: 360, step: 1, mode: "slider", unit_of_measurement: "°" },
        },
      });
      fields.push({
        name: "rippleWidth",
        label: "Ripple width",
        selector: {
          number: { min: 0, max: 360, step: 1, mode: "slider", unit_of_measurement: "°" },
        },
      });
    }
  }
  if (casts) {
    fields.push({
      name: "glow",
      label: "Cast light",
      helper: "Pools the light's own color onto the plan; overlapping lights mix",
      selector: { boolean: {} },
    });
    if (it.glow) {
      fields.push(
        {
          name: "glowRadius",
          label: "Light radius",
          selector: { number: { min: 20, max: 600, step: 10, mode: "slider" } },
        },
        {
          name: "glowColor",
          label: "Light color",
          helper: "Only for bulbs that can't report a color; others use their own",
          selector: { text: {} },
        },
        {
          name: "strip",
          label: "LED strip",
          helper: "Casts along a run centred on the device; drag its ends on the plan",
          selector: { boolean: {} },
        }
      );
      // A spot (issue #388): a cone of the same pool. A strip already has a
      // direction of its own, so the two are offered one at a time.
      if (!strip) {
        fields.push({
          name: "glowWidth",
          label: "Beam width",
          helper: "Under 360° lights a cone, for spots and wall washers; drag its tip on the plan to aim it",
          selector: {
            number: { min: MIN_SPOT_WIDTH, max: 360, step: 5, mode: "slider", unit_of_measurement: "°" },
          },
        });
        if (spot)
          fields.push({
            name: "glowDirection",
            label: "Beam direction",
            selector: {
              number: { min: 0, max: 360, step: 1, mode: "slider", unit_of_measurement: "°" },
            },
          });
      }
      if (strip) {
        fields.push(
          {
            name: "stripLength",
            label: "Strip length",
            selector: { number: { min: MIN_STRIP_LENGTH, max: 2000, step: 1, mode: "box" } },
          },
          {
            name: "stripAngle",
            label: "Strip direction",
            selector: {
              number: { min: 0, max: 360, step: 1, mode: "slider", unit_of_measurement: "°" },
            },
          },
          {
            name: "stripSide",
            label: "Lit side",
            // The review on #372: the editor is where strips get laid out, so
            // the warning belongs here and not only in the docs.
            helper:
              "On a wall, Left or Right, or it lights the room behind it too. Auto picks one when both ends are dragged onto a wall. Seen from its first end",
            selector: {
              select: {
                mode: "dropdown",
                // "Auto" is the unset side, which lights both until a drag lays
                // the strip onto a wall. It is spelled out rather than shown
                // as "Both sides", which would read as a choice the editor then
                // overrides (second review on #372).
                options: [
                  { value: "auto", label: "Auto (both until laid on a wall)" },
                  { value: "both", label: "Both sides" },
                  { value: "left", label: "Left" },
                  { value: "right", label: "Right" },
                ],
              },
            },
          }
        );
      }
    }
  }
  return {
    fields,
    data: {
      ripple,
      rippleSize: it.rippleSize ?? DEFAULT_RIPPLE_SIZE,
      rippleDirection: it.rippleDirection ?? DEFAULT_RIPPLE_DIRECTION,
      rippleWidth: it.rippleWidth ?? DEFAULT_RIPPLE_WIDTH,
      glow: it.glow ?? false,
      glowRadius: it.glowRadius ?? DEFAULT_GLOW_RADIUS,
      glowColor: it.glowColor ?? "",
      strip,
      stripLength: it.stripLength ?? DEFAULT_STRIP_LENGTH,
      stripAngle: it.stripAngle ?? 0,
      stripSide: it.stripSide ?? "auto",
      glowWidth: it.glowWidth ?? 360,
      glowDirection: it.glowDirection ?? 0,
    },
    toPatch: (p) => {
      let out = p;
      // "LED strip" is a length, not a key of its own (issue #298): turning it
      // on starts the run at a default length along the plan's x axis, and
      // turning it off clears the run so the device is a point lamp again.
      if ("strip" in out) {
        const { strip: on, ...rest } = out;
        out = on
          ? { ...rest, stripLength: strip ? it.stripLength : DEFAULT_STRIP_LENGTH }
          : { ...rest, stripLength: undefined, stripAngle: undefined, stripSide: undefined };
      }
      // "Auto" is no key at all: the side a drag may still choose.
      if (out.stripSide === "auto") out = { ...out, stripSide: undefined };
      // Opened all the way round, a spot is the ordinary pool again: no keys.
      if ("glowWidth" in out && !(cssNumber(out.glowWidth, 360) < 360))
        out = { ...out, glowWidth: undefined, glowDirection: undefined };
      // "Ripple" is the other half of #127's three-key spelling — same
      // expansion as the badge group's, with the badge mode read off the item.
      if (!("ripple" in out)) return out;
      const { ripple: ring, ...rest } = out;
      return { ...rest, ...badgeModePatch(badgeModeOf(it), !!ring) };
    },
  };
}

export function itemGroup7aForm(it: FloorItem): FormSpec {
  const fields: FormField[] = [
    {
      name: "showOnlyWhenZoomed",
      label: "Only show when zoomed into its room",
      helper:
        "Hidden on the full plan, and shown once the room it sits in is zoomed into",
      selector: { boolean: {} },
    },
    {
      name: "enableHideByEntity",
      label: "Hide by condition (Entire Object)",
      selector: { boolean: {} },
    },
  ];

  // 1. Hide the whole device.
  if (it.enableHideByEntity) {
    const evalEntity = it.hideEntity || it.entity;

    fields.push(
      {
        name: "hideEntity",
        label: "Evaluation Entity (Optional)",
        helper: "Leave empty to use the main object entity",
        selector: { entity: {} },
      },
      {
        name: "hideAttribute",
        label: "Evaluation Attribute (Optional)",
        helper: "Leave empty to use the entity's state instead of an attribute",
        selector: { attribute: { entity_id: evalEntity } },
      },
      {
        name: "hideMode",
        label: "Condition Type",
        selector: { select: { mode: "dropdown", options: [{ value: "state", label: "State Match" }, { value: "threshold", label: "Numeric Threshold" }] } },
      },
      {
        name: "hideOperator",
        label: "Operator",
        selector: {
          select: {
            mode: "dropdown",
            options: it.hideMode === "threshold"
              ? [{ value: "<", label: "<" }, { value: "<=", label: "<=" }, { value: "==", label: "==" }, { value: "!=", label: "!=" }, { value: ">=", label: ">=" }, { value: ">", label: ">" }]
              : [{ value: "==", label: "==" }, { value: "!=", label: "!=" }]
          }
        },
      }
    );

    if (it.hideMode === "threshold") {
      fields.push({
        name: "hideThreshold",
        label: "Threshold Value",
        selector: { number: { mode: "box", step: "any" } },
      });
    } else {
      fields.push({
        name: "hideState",
        label: "Hide State",
        helper: it.hideAttribute
          ? "Enter the exact attribute value that triggers the hide action"
          : "Select the state that triggers the hide action",
        selector: (it.hideAttribute || !evalEntity)
          ? { text: {} }
          : { state: { entity_id: evalEntity } },
      });
    }

    fields.push({
      name: "hideInvert",
      label: "Invert condition",
      helper: "Hide when condition is NOT met",
      selector: { boolean: {} },
    });
  }

  // 2. Hide the state text only.
  fields.push({
    name: "enableHideStateByEntity",
    label: "Hide State by condition",
    helper: "Hides only the state text below the icon based on a condition",
    selector: { boolean: {} },
  });

  if (it.enableHideStateByEntity) {
    const evalStateEntity = it.hideStateEntity || it.entity;

    fields.push(
      {
        name: "hideStateEntity",
        label: "State Eval. Entity (Optional)",
        helper: "Leave empty to use the main object entity",
        selector: { entity: {} },
      },
      {
        name: "hideStateAttribute",
        label: "State Eval. Attribute (Optional)",
        helper: "Leave empty to use the entity's state instead of an attribute",
        selector: { attribute: { entity_id: evalStateEntity } },
      },
      {
        name: "hideStateMode",
        label: "Condition Type",
        selector: { select: { mode: "dropdown", options: [{ value: "state", label: "State Match" }, { value: "threshold", label: "Numeric Threshold" }] } },
      },
      {
        name: "hideStateOperator",
        label: "Operator",
        selector: {
          select: {
            mode: "dropdown",
            options: it.hideStateMode === "threshold"
              ? [{ value: "<", label: "<" }, { value: "<=", label: "<=" }, { value: "==", label: "==" }, { value: "!=", label: "!=" }, { value: ">=", label: ">=" }, { value: ">", label: ">" }]
              : [{ value: "==", label: "==" }, { value: "!=", label: "!=" }]
          }
        },
      }
    );

    if (it.hideStateMode === "threshold") {
      fields.push({
        name: "hideStateThreshold",
        label: "Threshold Value",
        selector: { number: { mode: "box", step: "any" } },
      });
    } else {
      fields.push({
        name: "hideStateMatch",
        label: "Hide State Match",
        helper: it.hideStateAttribute
          ? "Enter the exact attribute value that triggers hiding the text"
          : "Select the state that triggers hiding the text",
        selector: (it.hideStateAttribute || !evalStateEntity)
          ? { text: {} }
          : { state: { entity_id: evalStateEntity } },
      });
    }

    fields.push({
      name: "hideStateInvert",
      label: "Invert condition",
      helper: "Hide text when condition is NOT met",
      selector: { boolean: {} },
    });
  }

  // 3. Hide the badge (icon/bubble) only.
  fields.push({
    name: "enableHideBadgeByEntity",
    label: "Hide Badge by condition",
    helper: "Hides only the badge (icon/bubble) based on a condition",
    selector: { boolean: {} },
  });

  if (it.enableHideBadgeByEntity) {
    const evalBadgeEntity = it.hideBadgeEntity || it.entity;

    fields.push(
      {
        name: "hideBadgeEntity",
        label: "Badge Eval. Entity (Optional)",
        helper: "Leave empty to use the main object entity",
        selector: { entity: {} },
      },
      {
        name: "hideBadgeAttribute",
        label: "Badge Eval. Attribute (Optional)",
        helper: "Leave empty to use the entity's state instead of an attribute",
        selector: { attribute: { entity_id: evalBadgeEntity } },
      },
      {
        name: "hideBadgeMode",
        label: "Condition Type",
        selector: { select: { mode: "dropdown", options: [{ value: "state", label: "State Match" }, { value: "threshold", label: "Numeric Threshold" }] } },
      },
      {
        name: "hideBadgeOperator",
        label: "Operator",
        selector: {
          select: {
            mode: "dropdown",
            options: it.hideBadgeMode === "threshold"
              ? [{ value: "<", label: "<" }, { value: "<=", label: "<=" }, { value: "==", label: "==" }, { value: "!=", label: "!=" }, { value: ">=", label: ">=" }, { value: ">", label: ">" }]
              : [{ value: "==", label: "==" }, { value: "!=", label: "!=" }]
          }
        },
      }
    );

    if (it.hideBadgeMode === "threshold") {
      fields.push({
        name: "hideBadgeThreshold",
        label: "Threshold Value",
        selector: { number: { mode: "box", step: "any" } },
      });
    } else {
      fields.push({
        name: "hideBadgeMatch",
        label: "Hide Badge Match",
        helper: it.hideBadgeAttribute
          ? "Enter the exact attribute value that triggers hiding the badge"
          : "Select the state that triggers hiding the badge",
        selector: (it.hideBadgeAttribute || !evalBadgeEntity)
          ? { text: {} }
          : { state: { entity_id: evalBadgeEntity } },
      });
    }

    fields.push({
      name: "hideBadgeInvert",
      label: "Invert condition",
      helper: "Hide badge when condition is NOT met",
      selector: { boolean: {} },
    });
  }

  return {
    fields,
    data: {
      showOnlyWhenZoomed: it.showOnlyWhenZoomed ?? false,
      enableHideByEntity: it.enableHideByEntity ?? false,
      hideEntity: it.hideEntity ?? "",
      hideAttribute: it.hideAttribute ?? "",
      hideMode: it.hideMode ?? "state",
      hideState: it.hideState ?? "",
      hideOperator: it.hideOperator ?? "==",
      hideThreshold: it.hideThreshold ?? 0,
      hideInvert: it.hideInvert ?? false,

      enableHideStateByEntity: it.enableHideStateByEntity ?? false,
      hideStateEntity: it.hideStateEntity ?? "",
      hideStateAttribute: it.hideStateAttribute ?? "",
      hideStateMode: it.hideStateMode ?? "state",
      hideStateMatch: it.hideStateMatch ?? "",
      hideStateOperator: it.hideStateOperator ?? "==",
      hideStateThreshold: it.hideStateThreshold ?? 0,
      hideStateInvert: it.hideStateInvert ?? false,

      enableHideBadgeByEntity: it.enableHideBadgeByEntity ?? false,
      hideBadgeEntity: it.hideBadgeEntity ?? "",
      hideBadgeAttribute: it.hideBadgeAttribute ?? "",
      hideBadgeMode: it.hideBadgeMode ?? "state",
      hideBadgeMatch: it.hideBadgeMatch ?? "",
      hideBadgeOperator: it.hideBadgeOperator ?? "==",
      hideBadgeThreshold: it.hideBadgeThreshold ?? 0,
      hideBadgeInvert: it.hideBadgeInvert ?? false,
    },
    // Off is the default, so it leaves no key behind — an untouched device's
    // YAML stays as short as it was before this switch existed.
    //
    // Only when the user actually touched it, though. `_renderForm` diffs the
    // form against the event and passes on just the keys that changed, and
    // `_updateItem` merges with a spread — so a key that is merely *present*
    // and undefined overwrites what the config had. Writing it unconditionally
    // meant every one of this group's two dozen other fields silently switched
    // this one off. The sibling forms all prune inside a walk of
    // `Object.entries(patch)`, which has the same guard built in.
    toPatch: (patch) =>
      "showOnlyWhenZoomed" in patch
        ? { ...patch, showOnlyWhenZoomed: patch.showOnlyWhenZoomed || undefined }
        : patch,
  };
}
/** Group 7: when the device is drawn at all, and what a press does. */
export function itemBehaviourForm(it: FloorItem): FormSpec {
  // HA's action editor has no entity field for more-info. The card already
  // opens `tap_action.entity` when one is set, so the editor asks for it here,
  // beside the dropdown, and only while a tap actually opens more-info.
  const tapOpensMoreInfo =
    (it.tap_action?.action ?? defaultItemAction(it.entity).action) === "more-info";
  return {
    fields: [
      {
        name: "hideWhenInactive",
        label: "Only when active",
        helper: "Hide on the card while the entity is off/idle (still editable here)",
        selector: { boolean: {} },
      },
      {
        name: "tap_action",
        label: "Tap action",
        selector: { ui_action: { default_action: defaultItemAction(it.entity).action } },
      },
      ...(tapOpensMoreInfo
        ? [
            {
              name: "moreInfoEntity",
              label: "Open more info for",
              helper: "Leave empty to open this device",
              selector: { entity: {} },
            },
          ]
        : []),
      { name: "hold_action", label: "Hold action", selector: { ui_action: { default_action: "none" } } },
      {
        name: "double_tap_action",
        label: "Double-tap action",
        selector: { ui_action: { default_action: "none" } },
      },
    ],
    data: {
      hideWhenInactive: it.hideWhenInactive ?? false,
      tap_action: it.tap_action,
      ...(tapOpensMoreInfo
        ? { moreInfoEntity: it.tap_action?.entity ?? "" }
        : {}),
      hold_action: it.hold_action,
      double_tap_action: it.double_tap_action,
    },
    toPatch: (p) => {
      if (!("moreInfoEntity" in p)) return p;
      const { moreInfoEntity, ...rest } = p;
      if (!tapOpensMoreInfo) return rest;
      const entity = typeof moreInfoEntity === "string" && moreInfoEntity ? moreInfoEntity : undefined;
      const next: Record<string, unknown> = { ...(it.tap_action ?? {}), action: "more-info" };
      if (entity) next.entity = entity;
      else delete next.entity;
      // A sensor's tap already opens its own more-info. Writing that down with
      // no other entity would only lengthen the YAML.
      const bare =
        next.action === defaultItemAction(it.entity).action &&
        Object.keys(next).every((k) => k === "action" || next[k] == null);
      return { ...rest, tap_action: bare ? undefined : next };
    },
  };
}


/**
 * `areaScope` narrows the entity picker to the room the label sits in, exactly
 * as it does for a device or a piece of furniture — a reading placed in the
 * kitchen is usually a kitchen entity.
 */
export function textForm(t: FloorText, areaScope?: AreaEntityScope, overlayScale?: OverlayScale): FormSpec {
  const fields: FormField[] = [
    {
      name: "text",
      label: "Text",
      // Required only while nothing else fills the label. A text with no words
      // and no entity is an invisible element, which is what this guarded
      // against; with a reading bound the words are optional, and demanding
      // them for a label that is only ever a number would be asking for a
      // placeholder to delete.
      required: !t.entity,
      helper: t.entity ? "Shown in front of the reading — leave empty for the value alone" : undefined,
      selector: { text: {} },
    },
    {
      name: "entity",
      label: "Entity",
      helper: areaScopeHelper(areaScope, "Shows this entity's value, formatted as HA formats it"),
      selector: areaScopedEntity(areaScope, t.entity),
    },
  ];
  // Only once there is an entity to take an attribute from.
  if (t.entity) {
    fields.push({
      name: "attribute",
      label: "Attribute",
      helper: "Show this attribute instead of the state (e.g. current_temperature)",
      selector: { attribute: { entity_id: t.entity } },
    });
  }
  fields.push(
    {
      name: "size",
      label: "Size",
      selector: { number: { min: 8, max: 200, mode: "slider", unit_of_measurement: overlayUnit(overlayScale) } },
    },
    angleField(true)
  );
  return {
    fields,
    data: {
      text: t.text ?? "",
      entity: t.entity ?? "",
      attribute: t.attribute ?? "",
      size: t.size ?? DEFAULT_TEXT_SIZE,
      angle: t.angle ?? 0,
    },
    toPatch: (p) => {
      // Unbinding the entity takes the attribute with it: left behind, it would
      // silently reapply to whatever gets bound here next.
      if ("entity" in p && !p.entity) return { ...p, attribute: undefined };
      return p;
    },
  };
}

/**
 * `areaEntities` scopes the entity picker to a linked HA area, exactly as in
 * {@link itemEntityForm} — a plant drawn inside the Living Room offers the Living
 * Room's sensors first.
 */
export function furnitureForm(
  f: Furniture,
  areaScope?: AreaEntityScope,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
  floors: readonly Pick<Floor, "id" | "name">[] = [],
  detailedModels = false,
): FormSpec {
  const choices = furnitureChoices(catalog);
  // A piece whose symbol this install doesn't have keeps its own id in the
  // list, so opening the form doesn't silently retype it to whatever sorts
  // first — the config would then be quietly rewritten on the next commit.
  const options = choices.some((s) => s.id === f.type)
    ? choices.map((s) => ({ value: s.id, label: s.name }))
    : [{ value: f.type, label: `${f.type} (missing)` }, ...choices.map((s) => ({ value: s.id, label: s.name }))];
  // A prefixed selector value keeps floor ids such as "up" distinct from the
  // relative destinations. The config stores the explicit target as an object.
  const namedFloor = f.goToFloor && typeof f.goToFloor === "object" && typeof f.goToFloor.floor === "string"
    ? f.goToFloor.floor
    : undefined;
  const floorOptions = floors.map((floor) => opt(`floor:${floor.id}`, `Go to ${floor.name} (${floor.id})`));
  if (namedFloor !== undefined && !floors.some((floor) => floor.id === namedFloor)) {
    floorOptions.push(opt(`floor:${namedFloor}`, `Missing floor: ${namedFloor}`));
  }
  return {
    fields: [
      {
        name: "type",
        label: "Type",
        selector: { select: { mode: "dropdown", options } },
      },
      // L-shaped sectional only (#40): which side the chaise extends on,
      // facing the sofa from the front. Conditional, in the same shape
      // openingForm uses for its hinge / slide fields.
      ...(f.type === "sectional"
        ? [
            {
              name: "hand",
              label: "Chaise side",
              helper: "Facing the sofa from the front",
              selector: dropdown(opt("right", "right"), opt("left", "left")),
            },
          ]
        : []),
      // A curtain gathers at one end when open (issue #196). The symbol is
      // drawn from its left edge, so mirroring it gathers it at the right.
      ...(findSymbol(catalog, f.type)?.extend?.axis === "w"
        ? [
            {
              name: "hand",
              label: "Gathers at",
              helper: "Which end it bunches up at when open. Both ends: a pair that meets in the middle",
              selector: dropdown(opt("right", "left"), opt("left", "right"), opt("center", "both ends")),
            },
          ]
        : []),
      { name: "w", label: "Width", required: true, selector: { number: { min: 10, mode: "box" } } },
      { name: "h", label: "Height", required: true, selector: { number: { min: 10, mode: "box" } } },
      ...(detailedModels && catalog[f.type]?.model3d ? [
        { name: "elevationFrom", label: "Height above floor", helper: "Bottom height in canvas units. Leave empty to use the symbol default. Zero places it on the floor.", selector: { number: { min: 0, max: 10000, step: 0.1, mode: "box" } } },
        { name: "height3d", label: "3D height", helper: "Optional height in canvas units. Leave empty to use the model height. Applied before cutting.", selector: { number: { min: 0.1, max: 10000, step: 0.1, mode: "box" } } },
      ] : []),
      angleField(),
      // Optional entity that makes the drawing live (issue #82) — a soil
      // sensor on a plant, a contact sensor on a cabinet. Last, because most
      // furniture is decoration and never binds anything.
      {
        name: "entity",
        label: "Entity",
        helper: areaScopeHelper(
          areaScope,
          // An awning or curtain is what the entity is for (issue #196).
          findSymbol(catalog, f.type)?.extend
            ? `The cover that moves it: drawn at its position, full size at ${
                (findSymbol(catalog, f.type)!.extend!.open === "extended") !== (f.invert === true) ? "100" : "0"} %`
            : "Optional — lets the drawing change color with a sensor"
        ),
        selector: areaScopedEntity(areaScope, f.entity),
      },
      // Some covers report 100 % where the awning is rolled in (issue #410).
      ...(findSymbol(catalog, f.type)?.extend
        ? [
            {
              name: "invert",
              label: "Invert cover position",
              helper: "For a cover that reports 100 % where this is fully retracted",
              selector: { boolean: {} },
            },
          ]
        : []),
      // Clicking it changes floor (issue #121). Offered on any piece rather
      // than only on the built-in `stairs`, because a plan can draw its own
      // staircase and a rule keyed on one symbol id would leave those out.
      // Empty on everything by default, so it is a row and not a nag.
      {
        name: "goToFloor",
        label: "Go to floor",
        helper: "Tap the icon to change floor. Main uses the default floor, or the first floor",
        selector: dropdown(
          opt("", "Nothing"), opt("up", "Up one floor"), opt("down", "Down one floor"),
          opt("top", "Top floor"), opt("bottom", "Bottom floor"), opt("main", "Main floor"),
          ...floorOptions,
        ),
      },
      // Actions on the piece itself (issue #284), offered on every piece the
      // way a room's actions are — furniture with no entity can still navigate or call
      // a service, and requiring one first would rule that out.
      //
      // The tap helper names what it replaces, but only when there is
      // something to replace: on an ordinary piece a tap does nothing today,
      // and claiming it "replaces the floor change" would describe a staircase
      // this piece is not.
      {
        name: "tap_action",
        label: "Tap action",
        helper: f.goToFloor
          ? "Replaces the floor change. Put an action on hold or double-tap to keep both"
          : undefined,
        selector: { ui_action: { default_action: "none" } },
      },
      { name: "hold_action", label: "Hold action", selector: { ui_action: { default_action: "none" } } },
      {
        name: "double_tap_action",
        label: "Double-tap action",
        selector: { ui_action: { default_action: "none" } },
      },
      // Whether those gestures get a visible icon (issue #362). Only asked
      // once there is something for an icon to stand for: on decorative
      // furniture the toggle would switch nothing.
      ...(f.goToFloor || f.tap_action || f.hold_action || f.double_tap_action
        ? [
            {
              name: "showIcon",
              label: "Action icon",
              helper: "Off: tap the furniture itself instead of the round icon",
              selector: { boolean: {} },
            },
          ]
        : []),
    ],
    data: {
      type: f.type,
      ...(f.type === "sectional" || findSymbol(catalog, f.type)?.extend?.axis === "w"
        ? { hand: f.hand ?? "right" }
        : {}),
      w: f.w,
      h: f.h,
      height3d: f.height3d,
      elevationFrom: f.elevation?.from,
      angle: f.angle ?? 0,
      entity: f.entity ?? "",
      ...(findSymbol(catalog, f.type)?.extend ? { invert: f.invert ?? false } : {}),
      goToFloor: namedFloor !== undefined
        ? `floor:${namedFloor}`
        : typeof f.goToFloor === "string" ? f.goToFloor : "",
      tap_action: f.tap_action,
      hold_action: f.hold_action,
      double_tap_action: f.double_tap_action,
      showIcon: f.showIcon ?? true,
      visibility: f.visibility,
    },
    toPatch: (raw) => {
      if ("elevationFrom" in raw) {
        const { elevationFrom, ...rest } = raw;
        const from = normalizeElevationFrom(elevationFrom);
        const elevation = { ...f.elevation, from };
        raw = { ...rest, elevation: from === undefined && elevation.to === undefined ? undefined : elevation };
      }
      if ("height3d" in raw) raw = { ...raw, height3d: normalizeHeight3d(raw.height3d) };
      // On is the default, so only "off" is worth writing down; the reverse for invert.
      let p = "showIcon" in raw ? { ...raw, showIcon: raw.showIcon === false ? false : undefined } : raw;
      if ("invert" in p) p = { ...p, invert: p.invert === true ? true : undefined };
      if ("visibility" in p) {
        const v = Array.isArray(p.visibility) && p.visibility.length > 0 ? p.visibility : undefined;
        p = { ...p, visibility: v };
      }
      if (!("goToFloor" in p)) return p;
      const value = p.goToFloor;
      return {
        ...p,
        goToFloor: typeof value === "string" && value.startsWith("floor:")
          ? { floor: value.slice("floor:".length) }
          : value || undefined,
      };
    },
  };
}

export function trackerForm(tr: Tracker): FormSpec {
  return {
    fields: [
      { name: "w", label: "Width", required: true, selector: { number: { min: 10, mode: "box" } } },
      { name: "h", label: "Height", required: true, selector: { number: { min: 10, mode: "box" } } },
      { name: "x", label: "X", required: true, selector: { number: { mode: "box" } } },
      { name: "y", label: "Y", required: true, selector: { number: { mode: "box" } } },
      angleField(),
      {
        name: "dotSize",
        label: "Dot size",
        // Drawn in the SVG, so always canvas units.
        selector: { number: { min: 6, max: 80, mode: "slider", unit_of_measurement: CANVAS_UNITS } },
      },
    ],
    data: {
      w: tr.w,
      h: tr.h,
      x: Math.round(tr.x),
      y: Math.round(tr.y),
      angle: tr.angle ?? 0,
      dotSize: tr.dotSize ?? DEFAULT_TRACKER_DOT_SIZE,
    },
    toPatch: identity,
  };
}

/**
 * Name/visibility/opacity fields for an Area (a room polygon). Only the color
 * stays a bespoke row in the editor's selection editor, same as every other
 * color field in this file (see `textForm`'s caller).
 *
 * The name doubles as the HA-area link, so with `haAreaNames` it's a `select`
 * with `custom_value` — HA renders that as a combo box you can also type into,
 * which is what makes the field look and behave like the rest of the form
 * (a bespoke row outside `ha-form` can't match HA's own field rendering).
 * Without any HA areas to offer there's nothing to pick from, so it degrades
 * to a plain text field rather than an empty dropdown.
 */
export function areaNameForm(a: Area, haAreaNames: readonly string[] = []): FormSpec {
  const nameSelector = haAreaNames.length
    ? {
        select: {
          options: haAreaNames.map((n) => ({ value: n, label: n })),
          custom_value: true,
          mode: "dropdown",
          sort: false,
        },
      }
    : { text: {} };
  return {
    fields: [{ name: "name", label: "Name", selector: nameSelector }],
    data: { name: a.name ?? "" },
    toPatch: identity,
  };
}

/**
 * The Area's remaining style fields. Split from {@link areaNameForm} so the
 * editor can slot the HA-link status line directly beneath the name it
 * describes; both halves still render through `ha-form`.
 */
export function areaForm(a: Area, overlayScale?: OverlayScale): FormSpec {
  return {
    fields: [
      {
        name: "zoneKind",
        label: "Room type",
        helper: "Indoor, or an outdoor space (lawn, patio, pool, driveway, terrace)",
        selector: dropdown(
          opt("indoor", "Indoor"),
          opt("lawn", "Lawn"),
          opt("patio", "Patio"),
          opt("pool", "Pool"),
          opt("terrace", "Terrace"),
          opt("driveway", "Driveway"),
          opt("garden", "Garden"),
          opt("courtyard", "Courtyard")
        ),
      },
      { name: "showName", label: "Show name", selector: { boolean: {} } },
      // Only while the name renders — same rule the item form uses for its
      // label size.
      ...((a.showName ?? true)
        ? [
            {
              name: "labelSize",
              label: "Name size",
              selector: {
                number: { min: 8, max: 40, step: 1, mode: "slider" as const, unit_of_measurement: overlayUnit(overlayScale) },
              },
            },
          ]
        : []),
      {
        name: "opacity",
        label: "Fill opacity",
        selector: { number: { min: 0, max: 1, step: 0.05, mode: "slider" } },
      },
      // How close tapping the room goes (issue #222). Only worth asking while
      // a tap still zooms: an area with its own `tap_action` has replaced the
      // zoom outright, and a number that does nothing is worse than no number.
      //
      // A toggle *and* a slider, rather than the slider alone resting at the
      // fit's ceiling. That earlier shape made "fit" and an explicit 4 the
      // same position, so a room whose fit is 1.15 — the ordinary case, and
      // the one this feature exists for — could not be told to zoom to 4 at
      // all. "Fit" is not a number on this scale; it is the absence of one,
      // and it needs its own control to say so.
      ...(a.tap_action
        ? []
        : [
            {
              name: "fitZoom",
              label: "Fit the room to the card",
              helper: "Off lets you set how close a tap goes",
              selector: { boolean: {} },
            },
            ...(a.zoom === undefined
              ? []
              : [
                  {
                    name: "zoom",
                    label: "Zoom level",
                    helper: "How close a tap goes",
                    selector: {
                      number: {
                        min: 1,
                        max: MAX_AREA_ZOOM,
                        step: 0.5,
                        mode: "slider" as const,
                      },
                    },
                  },
                ]),
          ]),
      // Optional entity that makes the room itself live (issue #6) — a presence
      // sensor that lights the room while it is occupied. Last, because most
      // areas are just outlines and never bind anything.
      {
        name: "entity",
        label: "Entity",
        helper: "Optional — lets the room fill change color with a sensor",
        selector: { entity: {} },
      },
      // Only meaningful once something drives the colour. Offered here rather
      // than in the editor's colour rows because both are plain selectors, and
      // "Active opacity" belongs beside "Fill opacity".
      ...(a.entity
        ? [
            {
              name: "activeOpacity",
              label: "Active opacity",
              helper: "Fill opacity while the entity resolves a color",
              selector: { number: { min: 0, max: 1, step: 0.05, mode: "slider" } },
            },
            {
              name: "highlight",
              label: "Highlight",
              helper: "Border only outlines the room without tinting what's inside",
              selector: dropdown(
                opt("fill", "Fill"),
                opt("border", "Border only"),
                opt("both", "Fill and border")
              ),
            },
          ]
        : []),
      // Actions on the room itself (issue #181). Tap already does something —
      // it zooms — so its default is named here rather than left blank: the
      // dropdown says "Zoom to room", which is what leaving it alone gives
      // you, on the same principle as the opening's "Tap opens".
      {
        name: "tap_action",
        label: "Tap action",
        helper: "Replaces the zoom. Put an action on hold or double-tap to keep both",
        selector: { ui_action: { default_action: "none" } },
      },
      { name: "hold_action", label: "Hold action", selector: { ui_action: { default_action: "none" } } },
      {
        name: "double_tap_action",
        label: "Double-tap action",
        selector: { ui_action: { default_action: "none" } },
      },
    ],
    data: {
      showName: a.showName ?? true,
      zoneKind: a.zoneKind ?? "indoor",
      labelSize: a.labelSize ?? DEFAULT_AREA_LABEL_SIZE,
      opacity: a.opacity ?? DEFAULT_AREA_OPACITY,
      entity: a.entity ?? "",
      activeOpacity: a.activeOpacity ?? a.opacity ?? DEFAULT_AREA_OPACITY,
      highlight: a.highlight ?? "fill",
      // "Fit" is the absence of a number, so it gets its own boolean; the
      // slider only appears once that is off, and then always shows a real
      // stored value.
      fitZoom: a.zoom === undefined,
      zoom: a.zoom ?? MAX_AREA_ZOOM_FIT,
      tap_action: a.tap_action,
      hold_action: a.hold_action,
      double_tap_action: a.double_tap_action,
    },
    toPatch: (p) => {
      let out = p;
      if ("zoneKind" in out && (out.zoneKind === "indoor" || !out.zoneKind)) out = { ...out, zoneKind: undefined };
      // "fill" is the default, so keep it out of the YAML.
      if ("highlight" in out && out.highlight === "fill") out = { ...out, highlight: undefined };
      // The toggle is a form-only control: it says whether `zoom` is written
      // at all, and must never reach the config itself (issue #222).
      if ("fitZoom" in out) {
        const { fitZoom, ...rest } = out;
        // Turning the fit off has to leave a number behind for the slider that
        // is about to appear — the fit's own ceiling is the natural opening
        // bid, and unlike before it is now a real, re-selectable value.
        out = { ...rest, zoom: fitZoom ? undefined : MAX_AREA_ZOOM_FIT };
      }
      return out;
    },
  };
}

export { defaultRoofHeight };

export function roofForm(r: Roof, defaultWallHeight = 60): FormSpec {
  const isShed = r.type === "shed";
  const isHipOrGable = r.type === "gable" || r.type === "hip";
  const isFlat = r.type === "flat";
  const defaultHeight = defaultRoofHeight(r.type ?? "gable", defaultWallHeight);

  return {
    fields: [
      {
        name: "type",
        label: "Roof style",
        helper:
          r.points && r.points.length > 4 && r.type !== "flat"
            ? "Pitched roofs span their rectangular bounding box; combine intersecting rectangular roofs for complex footprints"
            : "Roof geometry (rendered in 3D on outdoor floors)",
        selector: dropdown(
          opt("flat", "Flat slab"),
          opt("gable", "Gable pitch"),
          opt("hip", "Hip roof"),
          opt("shed", "Shed (mono-pitch)")
        ),
      },
      ...(isShed
        ? [
            {
              name: "highSide",
              label: "High side",
              helper: "Which side slopes up to the ridge height",
              selector: dropdown(
                opt("top", "Top / North"),
                opt("bottom", "Bottom / South"),
                opt("right", "Right / East"),
                opt("left", "Left / West")
              ),
            },
          ]
        : []),
      ...(isHipOrGable
        ? [
            {
              name: "ridge",
              label: "Ridge orientation",
              helper: "Ridge line direction across the roof",
              selector: dropdown(
                opt("auto", "Auto (longer side)"),
                opt("horizontal", "Horizontal (X-axis)"),
                opt("vertical", "Vertical (Y-axis)")
              ),
            },
          ]
        : []),
      ...(!isFlat
        ? [
            {
              name: "height",
              label: "Ridge height",
              helper: "Ridge height above eaves across footprint bounding box (canvas units)",
              selector: { number: { min: 0, max: 200, step: 5, mode: "slider" as const } },
            },
          ]
        : []),
      {
        name: "overhang",
        label: "Overhang / Eaves",
        helper: "Horizontal eaves projection beyond the footprint",
        selector: { number: { min: 0, max: 50, step: 1, mode: "slider" as const } },
      },
    ],
    data: {
      type: r.type ?? "gable",
      highSide: r.highSide ?? "top",
      ridge: r.ridge ?? "auto",
      height: r.height ?? defaultHeight,
      overhang: r.overhang ?? 0,
    },
    toPatch: (p) => {
      let out = p;
      if ("type" in out) {
        if (out.type === "flat") {
          out = { ...out, highSide: undefined, ridge: undefined };
        } else if (out.type !== "shed") {
          out = { ...out, highSide: undefined };
        }
      }
      if ("ridge" in out && (out.ridge === "auto" || !out.ridge)) {
        out = { ...out, ridge: undefined };
      }
      if ("overhang" in out && (out.overhang === 0 || out.overhang === undefined)) {
        out = { ...out, overhang: undefined };
      }
      return out;
    },
  };
}

export function wallForm(w: Wall): FormSpec {
  const coord = (name: string, label: string): FormField => ({
    name,
    label,
    required: true,
    selector: { number: { mode: "box" } },
  });
  return {
    fields: [
      coord("x1", "Start X"),
      coord("y1", "Start Y"),
      coord("x2", "End X"),
      coord("y2", "End Y"),
      {
        name: "thickness",
        label: "Thickness",
        // Capped at MAX_SKIN_WALL_WIDTH, not a rounder number: past that a
        // wall stops being fully cleared by its own door or window (the
        // doorway mask's cut is sized off the shared WALL_THICKNESS
        // constant, not per-wall — see render.ts's wallThickness).
        selector: {
          number: { min: 2, max: MAX_SKIN_WALL_WIDTH, step: 1, mode: "slider", unit_of_measurement: CANVAS_UNITS },
        },
      },
      {
        name: "height",
        label: "Height",
        helper: "Override height for 3D view (leave empty to use default card wall height)",
        selector: {
          number: { min: 0, max: MAX_WALL_HEIGHT, step: 1, mode: "slider", unit_of_measurement: CANVAS_UNITS },
        },
      },
      // Issue #182. A dropdown rather than a switch: a railing is one kind of
      // line that is not a wall, and open-plan dividers are the next one asked
      // about (#288).
      {
        name: "kind",
        label: "Kind",
        helper:
          (w.kind ?? "wall") === "railing"
            ? "Drawn thin; lamp light and sunlight carry on over it, and it seals off no dead space"
            : "A railing is the low edge of a balcony, terrace or gallery",
        selector: dropdown(opt("wall", "Wall"), opt("railing", "Railing")),
      },
    ],
    data: {
      x1: Math.round(w.x1),
      y1: Math.round(w.y1),
      x2: Math.round(w.x2),
      y2: Math.round(w.y2),
      thickness: w.thickness ?? WALL_THICKNESS,
      height: w.height,
      kind: w.kind ?? "wall",
    },
    // Keep the defaults out of the YAML so untouched walls stay terse.
    toPatch: (p) => {
      const out = { ...p };
      if ("thickness" in p && p.thickness === WALL_THICKNESS) out.thickness = undefined;
      if ("height" in p && (p.height === undefined || p.height === null || typeof p.height !== "number")) out.height = undefined;
      if ("kind" in p) out.kind = p.kind === "railing" ? "railing" : undefined;
      return out;
    },
  };
}

export function projectForm(c: FloorplanCardConfig): FormSpec {
  return {
    fields: [
      { name: "title", label: "Title", selector: { text: {} } },
      { name: "width", label: "Canvas width", required: true, selector: { number: { min: 1, mode: "box" } } },
      { name: "height", label: "Canvas height", required: true, selector: { number: { min: 1, mode: "box" } } },
      {
        name: "grid",
        label: "Grid size",
        required: true,
        helper: `Gap between grid lines, in canvas units (canvas is ${c.width}×${c.height}). Smaller = finer grid.`,
        selector: { number: { min: 1, mode: "box" } },
      },
    ],
    data: { title: c.title ?? "", width: c.width, height: c.height, grid: c.grid ?? DEFAULT_GRID },
    toPatch: identity,
  };
}

/**
 * How a device answers a press (issue #134). Its own one-field form for the
 * same reason the skin has one — the editor places it in the Project section,
 * and it belongs to the plan rather than to any element.
 *
 * "Ink ripple" rather than plain "Ripple": a device already has a **Ripple**
 * toggle of its own, the presence ring, and two controls in one editor sharing
 * a name would be a genuinely confusing pair.
 */
export function projectPressForm(c: FloorplanCardConfig): FormSpec {
  return {
    fields: [
      {
        name: "pressEffect",
        label: "Press effect",
        helper: "Feedback when a device is pressed. Only devices that do something respond",
        selector: dropdown(
          opt("scale", "Press in"),
          opt("ripple", "Ink ripple"),
          opt("flash", "Flash"),
          opt("none", "None")
        ),
      },
    ],
    data: { pressEffect: pressEffectOf(c) },
    // The default stays out of the YAML, as the skin's does.
    toPatch: (p) =>
      "pressEffect" in p && p.pressEffect === DEFAULT_PRESS_EFFECT
        ? { ...p, pressEffect: undefined }
        : p,
  };
}

/**
 * Project-level replay toggle. Keeps replay optional and explicit in config.
 */
export function projectReplayForm(c: FloorplanCardConfig): FormSpec {
  const enabled = c.historyReplay?.enabled ?? false;
  return {
    fields: [
      {
        name: "historyReplayEnabled",
        label: "Enable history replay",
        helper: "Shows replay controls and loads mapped-entity history from Home Assistant",
        selector: { boolean: {} },
      },
    ],
    data: { historyReplayEnabled: enabled },
    toPatch: (p) => {
      if (!("historyReplayEnabled" in p)) return {};
      if (!p.historyReplayEnabled) return { historyReplay: undefined };
      return {
        historyReplay: {
          enabled: true,
          lookbackSeconds: c.historyReplay?.lookbackSeconds,
          defaultSpeed: c.historyReplay?.defaultSpeed,
        },
      };
    },
  };
}

/**
 * Built-in skins (issue #122). Its own one-field form so the editor can put it
 * at the top of the Project section, directly above the Background colour it
 * interacts with — the skin supplies the paper, `background` overrides it.
 */
export function projectSkinForm(c: FloorplanCardConfig): FormSpec {
  const current = findSkin(c.skin) ?? SKINS[0];
  return {
    fields: [
      {
        name: "skin",
        label: "Skin",
        helper: current.description,
        selector: dropdown(...SKINS.map((s) => opt(s.id, s.label))),
      },
    ],
    // An id we don't ship reads back as Default, matching what it renders as.
    data: { skin: current.id },
    toPatch: (p) =>
      // Default is the absence of a skin, so it stays out of the YAML.
      "skin" in p && p.skin === DEFAULT_SKIN ? { ...p, skin: undefined } : p,
  };
}

/**
 * Automatic room tints. A dropdown rather than a toggle because the stored
 * value is `auto` — room for a second strategy later without a migration.
 * Off is the absence of the key, so it stays out of the YAML.
 */
export function projectRoomTintsForm(c: FloorplanCardConfig): FormSpec {
  return {
    fields: [
      {
        name: "roomTints",
        label: "Room tints",
        helper: "Automatic gives each room without its own color a soft tint, different from its neighbors",
        selector: dropdown(opt("off", "Off"), opt("auto", "Automatic")),
      },
    ],
    data: { roomTints: roomTintsOf(c) },
    toPatch: (p) =>
      "roomTints" in p && p.roomTints !== "auto" ? { ...p, roomTints: undefined } : p,
  };
}

/**
 * Display-only options, a separate form so the editor can render them as the
 * very last Project rows — set-once choices for how the card is shown (a wall
 * tablet's orientation, a dashboard tile's size), not day-to-day editing, so
 * they stay out of the way.
 */
export function projectDisplayForm(c: FloorplanCardConfig): FormSpec {
  return {
    fields: [
      {
        name: "view",
        label: "View",
        helper: "3D shows standing walls and openings. Editing stays in 2D",
        selector: dropdown(opt("2d", "2D plan"), opt("3d", "3D isometric")),
      },
      {
        name: "appearance", label: "Appearance",
        helper: "Line art uses crisp outlines on white while keeping devices and doors live",
        selector: dropdown(opt("normal", "Normal"), opt("line-art", "Line art")),
      },
      {
        name: "showViewControls", label: "Show view controls",
        helper: "Switch 2D/3D, appearance and viewing direction directly on the card",
        selector: { boolean: {} },
      },
      {
        name: "showExport", label: "Allow SVG download",
        helper: "Optional download of a static line-art drawing",
        selector: { boolean: {} },
      },
      ...(normalizeProjection(c.view ?? c.projection) === "iso" ? [
        {
          name: "furniture3d", label: "3D furniture",
          helper: "Show detailed furniture models instead of simple blocks",
          selector: { boolean: {} },
        },
        ...(c.furniture3d === true ? [
          {
            name: "furnitureSeparateSection", label: "Separate furniture cut height",
            helper: "Cut furniture independently of wall height",
            selector: { boolean: {} },
          },
          ...(c.furnitureSeparateSection === true ? [{
            name: "furnitureSectionHeight", label: "Furniture cut height",
            helper: "Canvas units. Furniture above this height is cut away; walls stay unchanged",
            selector: { number: { min: 0, max: MAX_WALL_HEIGHT, step: 1, mode: "box" } },
          }] : []),
        ] : []),
        {
          name: "wallHeight",
          label: "Wall height",
          helper: "Canvas units. Lower walls reveal more of each room",
          selector: { number: { min: 0, max: MAX_WALL_HEIGHT, step: 1, mode: "slider" } },
        },
        {
          name: "wallOpacity",
          label: "Wall opacity",
          helper: "1 is solid; lower values reveal the floor behind walls",
          selector: { number: { min: 0, max: 1, step: 0.05, mode: "slider" } },
        },
      ] : []),
      {
        name: "rotation",
        label: "Rotate display",
        helper: "Rotates the live card only — editing stays as drawn",
        selector: dropdown(opt("0", "0°"), opt("90", "90°"), opt("180", "180°"), opt("270", "270°")),
      },
      // Per-orientation overrides (issue #237). Two dropdowns with a "same as
      // above" default rather than a switch plus two angles: the switch would
      // be a third control whose only job is to say whether the other two
      // count, and "same as above" says that per orientation and for free.
      {
        name: "rotationPortrait",
        label: "…on a portrait screen",
        helper: "Overrides the angle above while the screen is taller than it is wide",
        selector: dropdown(
          opt("", "Same as above"),
          opt("0", "0°"),
          opt("90", "90°"),
          opt("180", "180°"),
          opt("270", "270°")
        ),
      },
      {
        name: "rotationLandscape",
        label: "…on a landscape screen",
        helper: "Overrides the angle above while the screen is wider than it is tall",
        selector: dropdown(
          opt("", "Same as above"),
          opt("0", "0°"),
          opt("90", "90°"),
          opt("180", "180°"),
          opt("270", "270°")
        ),
      },
      {
        name: "overlayScale",
        label: "Badge & label size",
        // Canvas units lead because they are what a plan wants and what a new
        // plan is created with; fixed pixels are what an older plan is still
        // laid out in, and the right answer for a card shown bigger than its
        // canvas or a wall tablet that wants a px floor under its text.
        helper: `Canvas units scale badges and labels with the drawing. Fixed pixels keep their size whatever width the card gets — suits a card rendered larger than its ${c.width}-wide canvas, or a wall tablet`,
        selector: dropdown(opt("plan", "Canvas units"), opt("fixed", "Fixed pixels")),
      },
      ...(normalizeOverlayScale(c.overlayScale) === "plan"
        ? [{
            name: "overlayMinWidth",
            label: "Stop shrinking below",
            helper: "Keeps badges and labels sized for at least this plan width. 0 allows normal scaling; larger values can cause overlaps on small cards",
            selector: { number: { min: 0, max: MAX_OVERLAY_MIN_WIDTH, step: 20, mode: "slider", unit_of_measurement: "px" } },
          }]
        : []),
      {
        name: "compactHeader",
        label: "Compact header",
        // Says what it costs as well as what it saves — the title lands on the
        // drawing, and on a plan that fills the card that is a real trade.
        helper:
          "Draws the title inside the plan and the floor buttons in a row, instead of spending a header row on them",
        selector: { boolean: {} },
      },
      {
        name: "zoomedOverlayAuto",
        label: "Grow badges with the room",
        helper:
          "Badges and labels scale with the drawing while zoomed, so a focused room reads bigger without its devices crowding each other any worse than at full plan",
        selector: { boolean: {} },
      },
      ...(c.zoomedOverlayScale === "auto" ? [] : [{
        name: "zoomedOverlayScale",
        label: "Zoomed badge size",
        helper:
          "Badges, labels and text while zoomed in to a room, as a multiple of their size at full plan. 1 keeps them the same",
        selector: { number: { min: 0.5, max: 3, step: 0.1, mode: "slider" } },
      }]),
      {
        name: "roomFocusControls",
        label: "Room arrows",
        helper:
          "Previous/next controls that walk the zoom from room to room. They also let the arrow keys do it, which is otherwise impossible — a room that only zooms is not a tab stop",
        selector: { boolean: {} },
      },
      {
        name: "roomFocusInterval",
        label: "Cycle rooms every",
        helper:
          "Seconds on each room before moving to the next. 0 only ever moves when asked; any tap or key press starts the count again, so it never moves under someone using the card",
        selector: { number: { min: 0, max: MAX_FOCUS_INTERVAL, step: 1, mode: "box", unit_of_measurement: "s" } },
      },
      {
        name: "zoomControls",
        label: "Zoom buttons and dragging",
        helper:
          "+/− buttons that zoom in steps and hold the zoom, and dragging the plan around while zoomed (mouse or one finger; Ctrl+wheel zooms too). Off, the plan only zooms to a room",
        selector: { boolean: {} },
      },
      {
        name: "navigation3d",
        label: "Navigate the 3D view",
        helper:
          "Two fingers pinch the 3D plan, the mouse wheel zooms it about the cursor with no key to hold, and a drag with either mouse button moves it (the right one opens no menu). It adds the +/− buttons, the picture stops at its own edge rather than leaving an empty band, and a swipe up or down still scrolls the page. Nothing happens in the 2D view",
        selector: { boolean: {} },
      },
      {
        name: "offlineStyle",
        label: "Offline devices",
        helper: "How a device is drawn when its entity is unavailable or missing",
        selector: dropdown(
          opt("dim", "Dimmed"),
          opt("strike", "Dimmed and crossed out"),
          opt("none", "No different")
        ),
      },
    ],
    data: {
      view: normalizeProjection(c.view ?? c.projection) === "iso" ? "3d" : "2d",
      appearance: normalizeAppearance(c.appearance),
      showViewControls: c.showViewControls ?? false,
      showExport: c.showExport ?? false,
      furniture3d: c.furniture3d === true,
      furnitureSeparateSection: c.furnitureSeparateSection === true,
      furnitureSectionHeight: furnitureSectionHeight({ ...c, furnitureSeparateSection: true }),
      wallHeight: normalizeWallHeight(c.wallHeight),
      wallOpacity: normalizeWallOpacity(c.wallOpacity),
      rotation: String(normalizePlanRotation(c.rotation)),
      // "" is "same as above" — the absence of an override, not an angle.
      // `== null` for the same reason resolvePlanRotation uses it: a key
      // written with no value (`rotationPortrait:`) parses to `null`, and
      // reading that as an angle would show 0° here — then write it into the
      // YAML as a real override the moment this panel is saved, turning a
      // stray empty key into an instruction the plan never had.
      rotationPortrait:
        c.rotationPortrait == null ? "" : String(normalizePlanRotation(c.rotationPortrait)),
      rotationLandscape:
        c.rotationLandscape == null ? "" : String(normalizePlanRotation(c.rotationLandscape)),
      overlayScale: normalizeOverlayScale(c.overlayScale),
      overlayMinWidth: normalizeOverlayMinWidth(c.overlayMinWidth) ?? 0,
      compactHeader: c.compactHeader ?? false,
      zoomedOverlayAuto: c.zoomedOverlayScale === "auto",
      zoomedOverlayScale:
        typeof c.zoomedOverlayScale === "number"
          ? c.zoomedOverlayScale
          : DEFAULT_ZOOMED_OVERLAY_SCALE,
      roomFocusControls: normalizeRoomFocus(c.roomFocus)?.controls ?? false,
      roomFocusInterval: (normalizeRoomFocus(c.roomFocus)?.intervalMs ?? 0) / 1000,
      zoomControls: c.zoomControls === true,
      navigation3d: c.navigation3d === true,
      offlineStyle: offlineStyleOf(c),
    },
    toPatch: (p) => {
      let out = p;
      if ("furnitureSectionHeight" in out)
        out = { ...out, furnitureSectionHeight: furnitureSectionHeight({ furnitureSeparateSection: true, furnitureSectionHeight: out.furnitureSectionHeight as number }) };
      // A deliberate 2D selection must also clear the prototype alias.
      if ("view" in out) out = { ...out, projection: undefined };
      if ("rotation" in out)
        // Stored as a number; 0 means "not rotated", so keep it out of the YAML.
        out = { ...out, rotation: out.rotation === "0" ? undefined : Number(out.rotation) };
      // The overrides keep their 0 (issue #237): "0° on a portrait screen" is
      // a real instruction when the plan is otherwise rotated, and dropping it
      // the way `rotation` drops its own would silently mean "same as above".
      // Only "" — no override — leaves the YAML.
      for (const k of ["rotationPortrait", "rotationLandscape"] as const)
        if (k in out) out = { ...out, [k]: out[k] === "" ? undefined : Number(out[k]) };
      // Both values are written down, which is the one field here that breaks
      // the "defaults stay out of the YAML" habit — deliberately. Omitting the
      // default is what let 1.5.0 restyle every existing plan by changing its
      // mind about what silence meant (issue #192): a plan that had *chosen*
      // fixed pixels stored nothing, so it could not be told from one that had
      // never been asked. Recording the answer makes a plan say how it renders,
      // whatever any future default decides.
      // As are the ordinary header and the dimmed offline device — every
      // default here stays out of the YAML, so a config only ever records the
      // choices someone actually made.
      if ("overlayMinWidth" in out)
        out = { ...out, overlayMinWidth: normalizeOverlayMinWidth(out.overlayMinWidth) };
      if ("compactHeader" in out && !out.compactHeader)
        out = { ...out, compactHeader: undefined };
      if ("zoomControls" in out && !out.zoomControls)
        out = { ...out, zoomControls: undefined };
      if ("navigation3d" in out && !out.navigation3d)
        out = { ...out, navigation3d: undefined };
      if ("offlineStyle" in out && out.offlineStyle === DEFAULT_OFFLINE_STYLE)
        out = { ...out, offlineStyle: undefined };
      // Same again for the zoomed overlay: 1 means "no different while zoomed",
      // which is what every plan did before this existed (issue #222).
      if ("zoomedOverlayScale" in out && out.zoomedOverlayScale === DEFAULT_ZOOMED_OVERLAY_SCALE)
        out = { ...out, zoomedOverlayScale: undefined };
      // The toggle owns the same key: on, it is the word; off, it falls back
      // to the default rather than to whatever multiplier was there before,
      // so the slider that reappears and the config agree.
      if ("zoomedOverlayAuto" in out)
        out = {
          ...out,
          zoomedOverlayScale: out.zoomedOverlayAuto ? "auto" : undefined,
          zoomedOverlayAuto: undefined,
        };
      // Two controls over one key (issue #261): the arrows and the dwell are
      // separate choices, and either can arrive on its own, so the half that
      // did not change is read back off the config rather than reset. A tour
      // written in YAML is carried through — the panel has no field for it,
      // and editing the dwell must not quietly discard it.
      if ("roomFocusControls" in out || "roomFocusInterval" in out) {
        const current = normalizeRoomFocus(c.roomFocus);
        const controls =
          "roomFocusControls" in out ? !!out.roomFocusControls : (current?.controls ?? false);
        const asked =
          "roomFocusInterval" in out
            ? Number(out.roomFocusInterval)
            : (current?.intervalMs ?? 0) / 1000;
        const interval = Number.isFinite(asked) && asked > 0 ? asked : 0;
        const rooms = current?.rooms;
        out = {
          ...out,
          roomFocus:
            !controls && !interval
              ? undefined
              : controls && !interval && !rooms?.length
                ? // The plain case says so plainly.
                  true
                : { controls, ...(interval ? { interval } : {}), ...(rooms?.length ? { rooms } : {}) },
          roomFocusControls: undefined,
          roomFocusInterval: undefined,
        };
      }
      return out;
    },
  };
}

/**
 * Dead spaces (issue #88). Its own one-field form for the same reason the skin
 * and rotation have theirs: it is a plan-wide drawing convention, set once,
 * rather than a property of anything on the canvas.
 */
export function projectDeadSpaceForm(c: FloorplanCardConfig): FormSpec {
  return {
    fields: [
      {
        name: "showDeadSpaces",
        label: "Mark dead spaces",
        helper:
          "Hatches any space the walls close off that no door or window opens onto",
        selector: { boolean: {} },
      },
    ],
    data: { showDeadSpaces: c.showDeadSpaces ?? false },
    // Off is the default, so it stays out of the YAML until switched on.
    toPatch: (p) =>
      "showDeadSpaces" in p && !p.showDeadSpaces ? { ...p, showDeadSpaces: undefined } : p,
  };
}

/**
 * Follow the real sun (issue #113). Its own form so the editor can put it
 * beside the other project settings, and so the two brightness sliders appear
 * only once the toggle is on — they mean nothing otherwise.
 */
export function projectSunForm(c: FloorplanCardConfig): FormSpec {
  const fields: FormField[] = [
    {
      name: "sunDimming",
      label: "Follow the sun",
      helper: "Dims the plan at night, using your Home Assistant's own sunrise and sunset",
      selector: { boolean: {} },
    },
  ];
  if (c.sunDimming) {
    fields.push(
      {
        name: "sunBrightnessMin",
        label: "Night brightness",
        selector: { number: { min: 0, max: 1, step: 0.05, mode: "slider" } },
      },
      {
        name: "sunBrightnessMax",
        label: "Day brightness",
        selector: { number: { min: 0, max: 1, step: 0.05, mode: "slider" } },
      }
    );
  }
  return {
    fields,
    data: {
      sunDimming: c.sunDimming ?? false,
      sunBrightnessMin: c.sunBrightnessMin ?? DEFAULT_SUN_MIN,
      sunBrightnessMax: c.sunBrightnessMax ?? DEFAULT_SUN_MAX,
    },
    // Off is the default, so keep the whole feature out of the YAML until it
    // is switched on — including the two sliders it drags along with it.
    toPatch: (p) =>
      "sunDimming" in p && !p.sunDimming
        ? { ...p, sunDimming: undefined, sunBrightnessMin: undefined, sunBrightnessMax: undefined }
        : p,
  };
}

/**
 * Sunlight: whether it comes in, from where, and what it looks like. Its own
 * form, like the skin and the sun dimming, because it is a plan-wide drawing
 * convention rather than a property of anything on the canvas.
 */
export function projectReliefForm(c: FloorplanCardConfig): FormSpec {
  const fields: FormField[] = [
    {
      name: "ambientDaylight",
      label: "Ambient daylight",
      helper:
        "Soft sky light through exterior windows and open or glazed doors, even when direct sun does not hit them",
      selector: { boolean: {} },
    },
    {
      name: "sunlight",
      label: "Let the sun in",
      helper:
        "Light through every window and open door; the rooms it never reaches go a shade darker",
      selector: { boolean: {} },
    },
  ];
  if (c.sunlight) {
    fields.push(
      {
        name: "north",
        label: "North",
        helper: "Which way north points on this plan, so the sun angle describes the house",
        selector: {
          number: { min: 0, max: 359, step: 1, mode: "slider", unit_of_measurement: "°" },
        },
      },
      {
        name: "sunShade",
        label: "Shade the rest",
        helper: "Darkens everywhere the light does not reach. Off shows the patches alone",
        selector: { boolean: {} },
      },
      {
        name: "sunReach",
        label: "Reach",
        helper:
          "How far a patch carries before it fades out, as a share of the plan's shorter side",
        selector: {
          number: { min: 0.05, max: 1, step: 0.01, mode: "slider" },
        },
      },
      {
        name: "sunFollows",
        label: "Follow the real sun",
        helper: "Swings through the day and goes out at night. Off keeps the light where you put it, always on",
        selector: { boolean: {} },
      }
    );
    // The moon (issue #201) only follows a sun that sets: a pinned one keeps
    // its light on all night, so there is no night for the moon to light.
    if (typeof c.sunBearing !== "number") {
      fields.push({
        name: "moonlight",
        label: "Moonlight",
        helper: "After dark the moon lets in its own cooler light, brighter the fuller it is",
        selector: { boolean: {} },
      });
    }
    // Only worth asking once the light is pinned; following the sun means the
    // angle is not ours to choose.
    if (typeof c.sunBearing === "number") {
      fields.push({
        name: "sunBearing",
        label: "Sun from",
        helper: "Compass bearing of the light: 0 = north, 90 = east, 180 = south",
        selector: {
          number: { min: 0, max: 359, step: 5, mode: "slider", unit_of_measurement: "°" },
        },
      });
    }
  }
  // Clouds (issue #201): asked only while some layer reads the real sky — the
  // same rule cloudCoverEntityOf applies, so the row is never a dead control.
  if (c.ambientDaylight || (c.sunlight && typeof c.sunBearing !== "number")) {
    fields.push({
      name: "cloudCoverEntity",
      label: "Clouds",
      helper:
        "A weather entity, or a cloud cover sensor in %. Cloud thins the sunlight, and the sky light a little",
      selector: { entity: { filter: [{ domain: ["weather", "sensor"] }] } },
    });
  }
  return {
    fields,
    data: {
      cloudCoverEntity: c.cloudCoverEntity ?? "",
      ambientDaylight: c.ambientDaylight ?? false,
      sunlight: c.sunlight ?? false,
      sunShade: c.sunShade ?? true,
      north: c.north ?? 0,
      sunReach: c.sunReach ?? SUN_REACH,
      sunFollows: typeof c.sunBearing !== "number",
      moonlight: c.moonlight ?? false,
      sunBearing: c.sunBearing ?? DEFAULT_SUN_BEARING,
    },
    toPatch: (p) => {
      let out = { ...p };
      // Ambient daylight is an independent opt-in; false is the default and
      // therefore stays out of YAML even when direct sunlight is also toggled.
      if ("ambientDaylight" in out && !out.ambientDaylight)
        out = { ...out, ambientDaylight: undefined };
      // The clouds belong to the sky light and to a sun that follows the real
      // one, so they go only once neither is left to read them — for the
      // reason the list below gives. Judged on what the patch leaves, since
      // pinning the sun hides the Clouds row as surely as switching it off.
      const sunOn = "sunlight" in out ? !!out.sunlight : !!c.sunlight;
      const skyOn = "ambientDaylight" in out ? !!out.ambientDaylight : !!c.ambientDaylight;
      const follows = "sunFollows" in out ? !!out.sunFollows : typeof c.sunBearing !== "number";
      if (!skyOn && !(sunOn && follows)) out.cloudCoverEntity = undefined;
      // Nothing left to aim or to paint, so all of the direct-sun state goes —
      // every one of these keys is read only while the light is on, and left behind they
      // would sit in the YAML meaning nothing and come back stale on
      // re-enable. The colours are set by their own rows rather than by this
      // form, which is exactly why they have to be named here: nothing else
      // is watching this switch.
      // ambientDaylight is deliberately absent from the list below: it is a
      // sibling layer with its own switch, so turning the direct sun off must
      // not silently turn the sky off with it.
      if ("sunlight" in out && !out.sunlight) {
        return {
          ...out,
          sunlight: undefined,
          north: undefined,
          sunBearing: undefined,
          sunReach: undefined,
          sunShade: undefined,
          sunlightColor: undefined,
          sunShadeColor: undefined,
          moonlight: undefined,
        };
      }
      // "Follow the sun" is the *absence* of a stated bearing (issue #113's
      // rule: the live reading wins only when nothing was decided).
      if ("sunFollows" in out) {
        out.sunBearing = out.sunFollows ? undefined : (c.sunBearing ?? DEFAULT_SUN_BEARING);
        // A pinned sun never sets, so there is no night left for the moon:
        // its switch goes with its row rather than waiting stale in the YAML.
        if (!out.sunFollows) out.moonlight = undefined;
        delete out.sunFollows;
      }
      // The defaults stay out of the YAML — shading is on unless declined.
      if ("north" in out && !out.north) out.north = undefined;
      // The default stays out of the YAML, like every other default here.
      if ("sunReach" in out && out.sunReach === SUN_REACH) out.sunReach = undefined;
      if ("sunShade" in out && out.sunShade) out.sunShade = undefined;
      if ("moonlight" in out && !out.moonlight) out.moonlight = undefined;
      return out;
    },
  };
}

export function floorImageForm(f: Floor): FormSpec {
  const fields: FormField[] = [
    {
      name: "isOutdoor",
      label: "Outdoor courtyard floor",
      helper: "Flags this floor level as an outdoor courtyard area",
      selector: { boolean: {} },
    },
    {
      name: "isSection",
      label: "Vertical section",
      helper:
        "This floor is a cut through the building, ground at the bottom, so the sun comes in at its real height",
      selector: { boolean: {} },
    },
    {
      name: "level",
      label: "Storey level",
      helper: "Vertical level index for 3D stacking (0 for ground floor, 1 for 1st floor, -1 for basement)",
      selector: { number: { step: 1, mode: "box" } },
    },
    { name: "image", label: "Background image", helper: "/local/floorplan.png or URL", selector: { text: {} } },
  ];
  // Only a section looks somewhere (issue #414).
  if (typeof f.sectionFacing === "number") {
    fields.splice(2, 0, {
      name: "sectionFacing",
      label: "Looking toward",
      helper: "Compass bearing you face when looking at this section: 0 = north, 90 = east",
      selector: {
        number: { min: 0, max: 359, step: 5, mode: "slider", unit_of_measurement: "°" },
      },
    });
  }
  // Fit and opacity apply to whichever image is drawn, the dark one included.
  if (f.image || f.imageDark) {
    fields.push({
      name: "imageFit",
      label: "Image fit",
      helper: "Per floor, so scans of different resolutions can each fit properly",
      selector: dropdown(
        opt("stretch", "Stretch to canvas (may distort)"),
        opt("contain", "Fit inside (keep proportions)"),
        opt("cover", "Fill canvas (keep proportions, crop)")
      ),
    });
    fields.push({
      name: "imageOpacity",
      label: "Image opacity",
      selector: { number: { min: 0, max: 1, step: 0.05, mode: "slider" } },
    });
  }
  // Dark mode (issue #366): a second image of your own, or the first inverted.
  // The switch only means something without a dark image, so it goes then.
  if (f.image || f.imageDark) {
    fields.push({
      name: "imageDark",
      label: "Dark mode image",
      helper: "Optional. Shown instead while Home Assistant is in dark mode",
      selector: { text: {} },
    });
  }
  if (f.image && !f.imageDark) {
    fields.push({
      name: "imageInvertDark",
      label: "Invert in dark mode",
      helper: "Dark lines on white become light lines on black",
      selector: { boolean: {} },
    });
  }
  return {
    fields,
    data: {
      isOutdoor: f.isOutdoor ?? false,
      isSection: typeof f.sectionFacing === "number",
      sectionFacing: f.sectionFacing ?? 0,
      level: f.level !== undefined ? f.level : "",
      image: f.image ?? "",
      imageFit: f.imageFit ?? "stretch",
      imageOpacity: f.imageOpacity ?? 1,
      imageDark: f.imageDark ?? "",
      imageInvertDark: f.imageInvertDark ?? false,
    },
    toPatch: (p) => {
      const out = { ...p };
      // "stretch" is the default, so keep it out of the YAML.
      if ("imageFit" in out && out.imageFit === "stretch") out.imageFit = undefined;
      // Off and empty are the defaults too.
      if ("imageInvertDark" in out && !out.imageInvertDark) out.imageInvertDark = undefined;
      if ("imageDark" in out && !out.imageDark) out.imageDark = undefined;
      if ("isOutdoor" in out && !out.isOutdoor) out.isOutdoor = undefined;
      // A section is the presence of a bearing; 0 (north) is a real one.
      if ("isSection" in out) {
        out.sectionFacing = out.isSection
          ? (typeof f.sectionFacing === "number" ? f.sectionFacing : 0)
          : undefined;
        delete out.isSection;
      }
      if ("sectionFacing" in out && out.sectionFacing !== undefined) {
        const n = Number(out.sectionFacing);
        out.sectionFacing = Number.isFinite(n) ? ((n % 360) + 360) % 360 : 0;
      }
      if ("level" in out) {
        if (out.level === "" || out.level === null || isNaN(Number(out.level))) {
          out.level = undefined;
        } else {
          out.level = Number(out.level);
        }
      }
      return out;
    },
  };
}
