import { windowPanes, paneOpening } from "./window-panes";
import { rotationBasis } from "./rotation";
import { svg, html, nothing, type SVGTemplateResult, type TemplateResult } from "lit";
import {
  BUILTIN_SYMBOLS,
  FALLBACK_SYMBOL,
  findSymbol,
  renderSymbolParts,
  type SymbolCatalog,
  type SymbolPart,
} from "./symbols";
import type {
  FloorplanCardConfig,
  Floor,
  Opening,
  OpeningType,
  SliderStyle,
  ItemKind,
  IconAnimation,
  StateColorRule,
  BadgeContent,
  BadgeDecimals,
  BadgeEntity,
  BadgeFill,
  ItemReading,
  LabelPosition,
  PressEffect,
  OfflineStyle,
  Furniture,
  Tracker,
  Area,
  AreaPoint,
  Wall,
  WallKind,
  RenderHass,
  HassEntity,
  FloorItem,
  FloorText,
  OverlayScale,
  ActionConfig,
  OutdoorZoneKind,
  StripSide,
} from "./types";
import {
  floorPanels,
  FURNITURE_COLOR,
  DEFAULT_TRACKER_DOT_SIZE,
  DEFAULT_RIPPLE_SIZE,
  DEFAULT_AREA_OPACITY,
  MAX_AREA_ZOOM_FIT,
  MAX_AREA_ZOOM,
  DEFAULT_ZOOMED_OVERLAY_SCALE,
  DEFAULT_AREA_LABEL_SIZE,
  DEFAULT_AREA_BORDER_WIDTH,
  SUN_ELEVATION_NIGHT,
  SUN_ELEVATION_DAY,
  DEFAULT_SUN_MIN,
  DEFAULT_SUN_MAX,
  DEFAULT_GLOW_RADIUS,
  MIN_STRIP_LENGTH,
  MIN_SPOT_WIDTH,
  DEFAULT_GLOW_COLOR,
  DEFAULT_ITEM_SIZE,
  GLOW_MIN_OPACITY,
  GLOW_MAX_OPACITY,
  GLOW_MIN_RADIUS,
  DEFAULT_PRESS_EFFECT,
  DEFAULT_OFFLINE_STYLE,
  BADGE_MIN_LIGHTNESS,
  FURNITURE_GLOW_TRANSMISSION,
  getFloors,
  trackerAxisFraction,
  DEFAULT_RIPPLE_DIRECTION,
  DEFAULT_RIPPLE_WIDTH,
} from "./types";
import { cssColor, cssColorOr, cssNumber, cssIdent, cssEntityId, cssIcon } from "./css-safe";
import { actionTargetEntity, hasAction } from "./actions";
import { SKIN_ACCENT, SKIN_PAPER, SKIN_WALL, MAX_SKIN_WALL_WIDTH } from "./skins";
// The same tolerance #141 uses to decide an opening sits on a wall, so "this
// door is in this wall" means one thing across the card.
import { OPENING_ON_WALL_EPS, distToSegment } from "./dead-space";
import { projectPlanPoint, projectedCanvasSize, type DisplayFrame } from "./projection";
// Defined beside the type union it reads rather than here with the rest of the
// opening helpers, because `dead-space` needs it too and this module already
// imports from there — the same trade `pointInPolygon` made in the other
// direction. Re-exported so it reads as one of these helpers at every call
// site, which is what it is.
import { openingIsPassage, openingIsSkylight } from "./types";
import { isSensorOutage } from "./types";
import { moonIllumination, moonPosition } from "./moon";
import { collectConditionEntities } from "./furniture-visibility";
export { openingIsPassage, openingIsSkylight };

export const WALL_THICKNESS = 8;

/**
 * The narrowest an operable sash may be drawn, as a fraction of its opening
 * (issue #218). Not zero: a sash of no width is a fixed pane, which
 * `motion: "fixed"` says outright, and one drawn at a hair's width would read
 * as a rendering fault rather than as a choice.
 */
export const MIN_SASH_SPAN = 0.05;

/** Shown in place of a reading when an entity is unset or absent from `hass`. */
const NO_STATE = "—";

/**
 * An entity's state as HA itself would render it, or "—" when there is none.
 *
 * A state carries the sensor's full precision; the decimals to display live in
 * the entity registry, as do the locale's number format, the blank before a
 * unit, and the wording of `unavailable`. Only HA can resolve all of that.
 */
export function entityStateText(
  hass: RenderHass | undefined,
  entityId: string | undefined,
): string {
  if (!entityId || !hass) return NO_STATE;
  const stateObj = hass.states[entityId];
  if (!stateObj) return NO_STATE;
  return hass.formatEntityState(stateObj);
}

/**
 * Whether a fresh `hass` can change anything this plan draws.
 *
 * Readings are worded by `hass.formatEntityState`, which HA rebuilds — as a new
 * function, on a later tick — whenever the registry, locale, translations or
 * config change. Its identity is the signal that arrives *with* the new
 * wording; watching the registry instead would render while the formatter is
 * still the old one, then skip the update that carries the new one.
 */
export function hassRenderInputsChanged(
  prev: RenderHass,
  next: RenderHass,
  watchedEntities: Iterable<string>,
): boolean {
  if (prev.formatEntityState !== next.formatEntityState) return true;
  // Both formatters, because a plan can be built entirely out of attribute
  // readings and would otherwise be watching a function it never calls.
  if (prev.formatEntityAttributeValue !== next.formatEntityAttributeValue) return true;
  // And the name formatter: a device renamed in the registry renames every
  // unnamed item on the plan, with no state of theirs having to change.
  if (prev.formatEntityName !== next.formatEntityName) return true;
  // Dark mode picks the light or dark side of every room tint, and HA flips it
  // on a live card (an auto theme at sunset) without any entity changing.
  if (prev.themes?.darkMode !== next.themes?.darkMode) return true;
  for (const id of watchedEntities) {
    if (prev.states[id] !== next.states[id]) return true;
  }
  return false;
}

/**
 * Entities that appear in an accessible name but never in the drawing.
 *
 * A furniture action can name its own target, and `furnitureAccessibleName`
 * reads that entity's friendly name to label the button. Nothing about it is
 * drawn, so it has no business in `collectWatchedEntities`: that set is what
 * `buildRenderHass` exposes, and a replay would start fetching history for an
 * entity the plan never shows. But a card that never re-renders when it
 * changes would go on announcing the name it first saw — or the raw entity id
 * it fell back to while the entity did not exist yet.
 *
 * So: watched for the purpose of *updating*, absent from what gets *drawn*.
 */
export function collectNamedEntities(c: FloorplanCardConfig): Set<string> {
  const ids = new Set<string>();
  for (const f of getFloors(c)) {
    for (const piece of f.furniture ?? []) {
      for (const g of ["tap", "hold", "double_tap"] as const) {
        const p = furnitureActionForGesture(piece, g);
        const id = p && actionTargetEntity({ entity: p.entity }, p.config);
        if (id) ids.add(id);
      }
    }
  }
  return ids;
}

/** Every entity id whose state can change what a plan draws (all floors). */
export function collectWatchedEntities(c: FloorplanCardConfig): Set<string> {
  const ids = new Set<string>();
  // Anything that reads the real sun has to watch it. Miss this and the plan
  // is drawn once and then frozen at whatever the sun was doing when the card
  // loaded — the same trap entity-bound furniture (#82) and areas (#6) each
  // fell into, and in its worst form (#145) it is not even frozen: it lurches
  // forward whenever some *other* watched entity moves, so it reads as
  // intermittent rather than broken. HA replaces the state object when an
  // attribute moves, so identity comparison in hassRenderInputsChanged
  // catches it.
  //
  // Sun dimming (#113) and ambient daylight read the elevation. Sunlight reads
  // both halves — the azimuth for the direction, the elevation for whether
  // there is any light — but only while it follows the real sun: a pinned
  // sunBearing reads neither (see sunBearingOf and sunlightStrengthOf), so it
  // needs no subscription.
  if (c.sunDimming || c.ambientDaylight || (c.sunlight && !sunIsPinned(c))) ids.add("sun.sun");
  // The clouds over that sun (issue #201), for the layers that read them.
  const cloud = cloudCoverEntityOf(c);
  if (cloud) ids.add(cloud);
  for (const f of getFloors(c)) {
    // Rendered light layers: each lamp's picture follows its entity, and the
    // sun pictures follow sun.sun — the same freeze trap as everything below.
    const ll = lightLayerWatch(f);
    for (const id of ll.entities) ids.add(id);
    if (ll.sun) {
      ids.add("sun.sun");
      if (typeof c.cloudCoverEntity === "string" && c.cloudCoverEntity.trim()) ids.add(c.cloudCoverEntity.trim());
    }
    for (const o of f.openings) {
      if (o.entity) ids.add(o.entity);
      for (const pane of windowPanes(o)) if (pane.entity) ids.add(pane.entity);
      if (o.shutterEntity) ids.add(o.shutterEntity);
      // The opening's second leaf (issues #145, #159). Exactly the trap named
      // above, and the worst version of it: the leaf is not frozen, it catches
      // up whenever some *other* watched entity moves, so it reads as
      // intermittent rather than broken.
      if (o.secondaryEntity) ids.add(o.secondaryEntity);
      if (o.shutterSecondaryEntity) ids.add(o.shutterSecondaryEntity);
      // The tilt sensor (issue #409): the contact reads open whether tilted
      // or swung, so only this one moves between the two.
      if (o.tiltEntity) ids.add(o.tiltEntity);
    }
    // Screens (Floor.screens): the picture changes with the entity.
    for (const sc of f.screens ?? []) if (sc?.entity) ids.add(sc.entity);
    for (const it of f.items) {
      if (it.entity) ids.add(it.entity);
      // The room a device follows (FloorItem.follow).
      if (it.follow?.entity) ids.add(it.follow.entity);
      // Every reading beyond the device's own state (issue #180), legacy
      // second entity included — one pool, so one loop. Same trap as the
      // opening's second leaf above: miss one and that line of the label is
      // not frozen but *intermittent*, catching up only when some other
      // watched entity happens to move.
      if (it.hideEntity) ids.add(it.hideEntity);
      if (it.hideStateEntity) ids.add(it.hideStateEntity);
      if (it.hideBadgeEntity) ids.add(it.hideBadgeEntity);
      for (const r of itemReadings(it)) if (r.entity) ids.add(r.entity);
      // Visibility conditions (issue #407), same reason as furniture's below.
      if (it.visibility) {
        for (const ent of collectConditionEntities(it.visibility)) ids.add(ent);
      }
    }
    // Entity-bound text (issue #225). Same trap as the furniture below and the
    // areas after it: miss this and the number is painted once and then frozen,
    // catching up only when some *other* watched entity happens to move.
    for (const t of f.texts) {
      if (t.entity) ids.add(t.entity);
    }
    // Entity-bound furniture (issue #82) and conditional visibility (issue #310) —
    // without these the card never re-renders when the bound entity or condition sensor moves.
    for (const fu of f.furniture) {
      if (fu.entity) ids.add(fu.entity);
      if (fu.visibility) {
        for (const ent of collectConditionEntities(fu.visibility, fu.entity)) ids.add(ent);
      }
    }
    // Entity-bound areas (issue #6) — same reasoning as furniture above: miss
    // these and a room's color is painted once and then frozen, because
    // shouldUpdate drops every hass tick that only moved an unwatched entity.
    for (const a of f.areas) {
      if (a.entity) ids.add(a.entity);
    }
    for (const tr of f.trackers) {
      for (const s of [tr.xSensor, tr.ySensor]) {
        if (s?.entity) ids.add(s.entity);
        if (s?.presence?.entity) ids.add(s.presence.entity);
      }
    }
    for (const p of floorPanels(f)) {
      for (const m of p.metrics ?? []) {
        if (m.entity) ids.add(m.entity);
      }
    }
    if (f.summary?.temperatureEntity) ids.add(f.summary.temperatureEntity);
    if (f.summary?.humidityEntity) ids.add(f.summary.humidityEntity);
    if (f.summary?.presenceEntity) ids.add(f.summary.presenceEntity);
  }
  return ids;
}

/**
 * An entity attribute's value as HA would render it, or "—" when there is
 * none (issue #70). Uses HA's `formatEntityAttributeValue` when the running
 * frontend provides it (2023.9+); otherwise the raw value, stringified.
 */
export function entityAttributeText(
  hass: RenderHass | undefined,
  entityId: string | undefined,
  attribute: string,
): string {
  if (!entityId || !hass) return NO_STATE;
  const stateObj = hass.states[entityId];
  if (!stateObj) return NO_STATE;
  const fmt = hass.formatEntityAttributeValue;
  if (typeof fmt === "function") return fmt(stateObj, attribute);
  const raw = (stateObj.attributes as Record<string, unknown>)?.[attribute];
  return raw === undefined || raw === null || raw === "" ? NO_STATE : String(raw);
}

/**
 * An entity's name as HA's own cards show it, or `undefined` when there is
 * nothing to call it (issue #417) — no entity, no state object, or no name.
 *
 * This is only ever the fallback behind a name set in the config, so it
 * answers `undefined` rather than `""` or the entity id: each caller keeps its
 * own last resort (`?? id`, `|| item.entity`), exactly as before.
 *
 * Uses HA's `formatEntityName` from HA 2026.4 (see
 * {@link nameFormatterUsable}), so an unnamed item reads the same as an
 * unnamed tile next to it; otherwise the `friendly_name` attribute, which is
 * what every HA before the 2026.11 naming change showed.
 */
export function entityNameText(
  hass: RenderHass | undefined,
  entityId: string | undefined,
): string | undefined {
  if (!entityId || !hass) return undefined;
  const stateObj = hass.states[entityId];
  if (!stateObj) return undefined;
  const friendly = stateObj.attributes?.friendly_name as string | undefined;
  const fmt = hass.formatEntityName;
  if (typeof fmt !== "function" || !nameFormatterUsable(hass.config?.version)) {
    return friendly || undefined;
  }
  // An empty answer counts as no answer, so a blank never beats a name.
  return fmt(stateObj) || friendly || undefined;
}

/**
 * Whether this HA's `formatEntityName` can be called with the state object
 * alone and answer what HA's own cards show for an entity nobody has named.
 *
 * The function is older than that behaviour, so finding it on `hass` proves
 * nothing. Read from the frontend each release shipped:
 *
 * - 2025.10 requires a second argument and throws without one;
 * - 2025.11 to 2026.3 answer "device name, entity name", while HA's own cards
 *   still showed the friendly name;
 * - 2026.4 on answers what HA's cards show: the friendly name up to 2026.10,
 *   the name composed from the registries since 2026.11.
 *
 * A version that cannot be read counts as too old. The friendly name is never
 * broken there, only possibly out of step.
 */
function nameFormatterUsable(version: string | undefined): boolean {
  const [year, month] = (version ?? "").split(".").map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return false;
  return year > 2026 || (year === 2026 && month >= 4);
}

/**
 * One {@link ItemReading}'s text (issue #180), or `""` when the row says
 * nothing yet.
 *
 * The empty answer is load-bearing: the editor adds a reading as a blank row
 * for you to fill in, and a blank row that rendered `entityStateText`'s "—"
 * would put a dash on the plan the moment you clicked "+". So a row with
 * neither an entity nor an attribute draws nothing at all, and only a row that
 * names *something* gets to fail visibly.
 */
export function itemReadingText(
  hass: RenderHass | undefined,
  item: { entity?: string },
  reading: ItemReading,
): string {
  // An attribute with no entity of its own means "this device's own entity",
  // which is what lets one climate show four of its attributes (issue #70's
  // trick, generalised).
  const entity = reading.entity || (reading.attribute ? item.entity : undefined);
  if (!entity) return "";
  return reading.attribute
    ? entityAttributeText(hass, entity, reading.attribute)
    : entityStateText(hass, entity);
}

/**
 * Every reading a device carries **beyond its own state**, as one list
 * (issue #180).
 *
 * There used to be two mechanisms with two different rules: `secondaryEntity`
 * / `secondaryAttribute` — one extra reading, joined to the state line and
 * shown only while `showState` was on — and then `readings`, any number of
 * them, shown always. Two ways to say the same thing, one of them capped at
 * one, is a distinction nothing outside the config format cared about.
 *
 * So there is one pool, and this builds it: the legacy pair first (it was
 * always the *second* reading, so it keeps that place), then `readings` in
 * order. Everything downstream — the label, the badge, the watched-entity set,
 * the editor — reads this rather than either key, which is what makes the
 * legacy pair a spelling rather than a special case.
 *
 * `secondaryAttribute` with no `secondaryEntity` meant "that attribute of this
 * device's own entity"; an {@link ItemReading} with an attribute and no entity
 * means exactly the same thing, so it survives the translation unchanged.
 */
export function itemReadings(item: {
  secondaryEntity?: string;
  secondaryAttribute?: string;
  readings?: ItemReading[];
}): ItemReading[] {
  const legacy: ItemReading[] =
    item.secondaryEntity || item.secondaryAttribute
      ? [{ entity: item.secondaryEntity, attribute: item.secondaryAttribute }]
      : [];
  return [...legacy, ...(item.readings ?? [])];
}

/**
 * A device's own state as text: its `state`, or its `attribute` when one is
 * named (issue #70).
 *
 * The *primary* reading only. Everything else the device shows comes from
 * {@link itemReadings} and is appended by {@link itemBadgeLabel} — this is the
 * one `showState` gates, because it is the one that is the device's own state.
 */
export function itemStateText(
  hass: RenderHass | undefined,
  item: { entity: string; attribute?: string },
): string {
  return item.attribute
    ? entityAttributeText(hass, item.entity, item.attribute)
    : entityStateText(hass, item.entity);
}

/**
 * What a free text label actually draws (issue #225).
 *
 * Unbound it is the words as typed, which is every text on every plan drawn
 * before this existed. Bound to an entity it is that entity's reading —
 * formatted the way Home Assistant formats it anywhere else, so a power sensor
 * reads `1.2 kW` and its display precision is the entity's own setting rather
 * than something to configure again here.
 *
 * With **both**, the words are a prefix: `PV` and a reading of `1.2 kW` draw
 * `PV 1.2 kW`. One rule rather than a placeholder syntax to learn, and it
 * covers the two things people write — a bare number, or a number with a word
 * in front of it saying which number it is.
 *
 * A joining space, not the ` · ` a device's label uses between its own
 * readings: this is one reading with a name, not a list.
 */
export function textLabel(
  hass: RenderHass | undefined,
  t: Pick<FloorText, "text" | "entity" | "attribute">,
): string {
  // `?? ""` rather than `t.text`: an emptied optional text field is stored as
  // absent, so an unbound label with no words has no `text` at all — and this
  // returns a string to every caller, always.
  if (!t.entity) return t.text ?? "";
  const value = t.attribute
    ? entityAttributeText(hass, t.entity, t.attribute)
    : entityStateText(hass, t.entity);
  return t.text ? `${t.text} ${value}` : value;
}

/**
 * The colour for a value (issues #68, #79, #82), or undefined for "use the
 * theme default". Precedence:
 *
 * 1. an exact `state` match (case-insensitive) — a cover "open", a light "on";
 * 2. otherwise the highest matching `above` threshold;
 * 3. otherwise the default rule (neither `above` nor `state`).
 *
 * A `state` rule is checked against the raw value stringified, so `state: "on"`
 * works for a boolean-ish reading too. Non-numeric values (a climate saying
 * "heat") never match an `above` rule. The returned color is config-supplied —
 * callers MUST pass it through cssColor/cssColorOr before it reaches a style
 * attribute.
 */
export function resolveStateColor(
  rules: readonly StateColorRule[] | undefined,
  raw: unknown,
): string | undefined {
  return matchStateRule(rules, raw)?.color;
}

/**
 * The rule that applies to a value, by the precedence documented on
 * {@link resolveStateColor} — which is now a one-line wrapper around this.
 *
 * Split out for issue #106: a rule can carry an `icon` as well as a `color`,
 * and both must come from the *same* matched rule. Re-running the precedence
 * once per property would be two chances to drift apart, and would quietly
 * allow one rule's colour beside another rule's icon.
 */
export function matchStateRule(
  rules: readonly StateColorRule[] | undefined,
  raw: unknown,
): StateColorRule | undefined {
  if (!rules?.length) return undefined;
  const n = typeof raw === "number" ? raw : Number(raw);
  const numeric = typeof raw !== "boolean" && raw !== "" && raw != null && Number.isFinite(n);
  const text = raw == null ? "" : String(raw).trim().toLowerCase();
  let exact: StateColorRule | undefined;
  let best: StateColorRule | undefined;
  let fallback: StateColorRule | undefined;
  for (const rule of rules) {
    if (!rule || typeof rule !== "object" || typeof rule.color !== "string") continue;
    if (typeof rule.state === "string" && rule.state !== "") {
      // First matching state rule wins, so an earlier rule shadows a later
      // duplicate — the same "first one listed" reading as the default rule.
      if (exact === undefined && text !== "" && rule.state.trim().toLowerCase() === text) {
        exact = rule;
      }
    } else if (typeof rule.above === "number") {
      if (numeric && n > rule.above && (!best || rule.above > (best.above ?? -Infinity))) {
        best = rule;
      }
    } else if (fallback === undefined) {
      fallback = rule;
    }
  }
  return exact ?? best ?? fallback;
}

/**
 * The color a piece of furniture should draw in (issue #82), or undefined to
 * keep its configured/static color. Rules first, then the active color while
 * the entity is on — so a plant can go red below 50% moisture, and a cabinet
 * with a contact sensor can go amber while its door is open.
 *
 * Returns a value already through the style-injection allowlist (#64), because
 * it flows straight into `stroke`/`fill` attributes.
 */
export function furnitureColor(f: Furniture, state: string | undefined): string | undefined {
  if (!f.entity) return undefined;
  const rule = resolveStateColor(f.stateColor, state);
  if (rule) return cssColor(rule);
  if (f.activeColor && entityIsActive(f.entity, state)) return cssColor(f.activeColor);
  return undefined;
}

/**
 * Resolve the live fill color for an {@link Area} bound to an entity (issue #6),
 * mirroring {@link furnitureColor}: `stateColor` rules win, then `activeColor`
 * while the entity is active, else undefined so the static `color` applies.
 *
 * Returns a value already through the style-injection allowlist (#64), because
 * it flows straight into a `fill` attribute.
 */
export function areaColor(a: Area, state: string | undefined): string | undefined {
  if (!a.entity) return undefined;
  const rule = resolveStateColor(a.stateColor, state);
  if (rule) return cssColor(rule);
  if (a.activeColor && entityIsActive(a.entity, state)) return cssColor(a.activeColor);
  return undefined;
}

/**
 * Whether this entity can drive a cast-light pool.
 *
 * {@link glowPaint} draws a pool while the entity's state is `on`. A light
 * publishes that it has such a state through `supported_color_modes`
 * (`onoff`, `brightness`, or a colour mode), and those modes stay on the
 * entity while it is off or unavailable. A switch publishes no colour modes;
 * on and off are its whole state, which is the same signal the pool reads.
 * A plug's device class is `outlet` or `switch`, and those are still that
 * on/off state. A reading — a unit, an HVAC mode, any other device class —
 * is not a lamp.
 */
export function entitySupportsGlow(
  entity: { state?: string; attributes?: Record<string, unknown> } | null | undefined,
): boolean {
  if (!entity) return false;
  const attrs = entity.attributes ?? {};
  const modes = attrs.supported_color_modes;
  if (Array.isArray(modes) && modes.length > 0) return true;
  if (typeof attrs.unit_of_measurement === "string" && attrs.unit_of_measurement.length > 0) {
    return false;
  }
  if (attrs.hvac_modes != null) return false;
  const deviceClass = attrs.device_class;
  // Home Assistant's switch device classes stay on/off controls even while the
  // entity is unavailable. Any other class is a reading (motion, door,
  // temperature) whose "on" is not a lamp.
  if (deviceClass === "outlet" || deviceClass === "switch") return true;
  if (typeof deviceClass === "string" && deviceClass.length > 0) return false;
  return entity.state === "on" || entity.state === "off";
}

/** The light a device casts right now: a color and how strong at the center. */
export interface GlowPaint {
  /** Already through the style-injection allowlist (#64). */
  color: string;
  /** Opacity at the center of the pool, fading to 0 at the rim. */
  opacity: number;
  /**
   * How far the pool actually reaches, in canvas units (issue #123): the
   * configured `glowRadius` scaled by the lamp's brightness.
   *
   * Carried on the paint rather than recomputed by each caller so the pool and
   * the sun-dimming clearing cannot disagree about the same lamp's size — they
   * are documented as the same shape by construction, and two copies of this
   * arithmetic is exactly how that stops being true.
   */
  radius: number;
}

/**
 * What a light contributes as a cast pool (issue #6), or undefined for "casts
 * nothing".
 *
 * Lights vary in what they can report, so this degrades in rungs rather than
 * demanding `rgb_color` and doing nothing without it — on a real install most
 * lights are brightness-only or plain on/off switches:
 *
 * 1. **color-capable** — its own `rgb_color`. Home Assistant derives one even
 *    for `color_temp`-only bulbs, so warm white still reads as amber.
 * 2. **brightness-only** — `glowColor` (a warm white by default), with
 *    `brightness` driving the strength.
 * 3. **on/off-only** — `glowColor` at full strength.
 *
 * A light that is off, `unavailable` or `unknown` casts nothing — failing
 * closed like every other state reader here, so a dead bulb never leaves a
 * pool of light lying on the floor.
 *
 * Brightness drives the pool's **reach** as well as its strength (issue #123):
 * dimming a lamp draws the light in rather than only thinning it, which is what
 * dimming actually looks like. The configured `glowRadius` is the full-brightness
 * size, so nothing changes for a lamp at 100% or for a bulb that reports no
 * brightness at all.
 */
export function glowPaint(
  item: Pick<FloorItem, "glowColor" | "glowRadius">,
  light: HassEntity | undefined,
): GlowPaint | undefined {
  if (!light || light.state !== "on") return undefined;
  const attrs = (light.attributes ?? {}) as Record<string, unknown>;

  // brightness is 0-255, and absent on on/off-only lights where "on" is full.
  const raw = attrs.brightness;
  const bright =
    typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.min(255, raw)) : undefined;
  const opacity =
    bright === undefined
      ? GLOW_MAX_OPACITY
      : GLOW_MIN_OPACITY + (GLOW_MAX_OPACITY - GLOW_MIN_OPACITY) * (bright / 255);
  // Same shape as the opacity band above, and a floor for the same reason: a
  // lamp dimmed to 10% should read as dim, not as switched off.
  const radius =
    cssNumber(item.glowRadius, DEFAULT_GLOW_RADIUS) *
    (bright === undefined ? 1 : GLOW_MIN_RADIUS + (1 - GLOW_MIN_RADIUS) * (bright / 255));

  const rgb = attrs.rgb_color;
  if (Array.isArray(rgb) && rgb.length >= 3) {
    const [r, g, b] = rgb;
    if ([r, g, b].every((c) => typeof c === "number" && Number.isFinite(c))) {
      const chan = (c: number) => Math.max(0, Math.min(255, Math.round(c)));
      // Built from clamped integers, so it cannot carry a payload — but it
      // still goes through the allowlist, as every color here does.
      const color = cssColor(`rgb(${chan(r as number)}, ${chan(g as number)}, ${chan(b as number)})`);
      if (color) return { color, opacity, radius };
    }
  }
  return { color: cssColorOr(item.glowColor, DEFAULT_GLOW_COLOR), opacity, radius };
}

/**
 * The colour a light's **badge** should wear (issue #106, @ombre33): its own
 * `rgb_color`, darkened toward black in step with `brightness`, or `undefined`
 * to leave the badge exactly as it is today.
 *
 * Deliberately *not* {@link glowPaint}, which looks almost identical. That one
 * falls back to `glowColor` / {@link DEFAULT_GLOW_COLOR} so a pool always has a
 * colour to cast; reusing it here would turn every plain on/off bulb's badge
 * warm amber — a look change on installs that never asked for one. Only a
 * light that genuinely reports a colour changes appearance.
 *
 * Brightness scales the channels rather than the alpha on purpose: a
 * translucent badge composites against the *plan* behind it, so the same lamp
 * would read differently over a dark room than over a light one.
 */
export function lightBadgePaint(light: HassEntity | undefined): string | undefined {
  if (!light || light.state !== "on") return undefined;
  const attrs = (light.attributes ?? {}) as Record<string, unknown>;
  const rgb = attrs.rgb_color;
  if (!Array.isArray(rgb) || rgb.length < 3) return undefined;
  const [r, g, b] = rgb;
  if (![r, g, b].every((c) => typeof c === "number" && Number.isFinite(c))) return undefined;

  const raw = attrs.brightness;
  const bright =
    typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.min(255, raw)) : undefined;
  const factor =
    bright === undefined
      ? 1
      : BADGE_MIN_LIGHTNESS + (1 - BADGE_MIN_LIGHTNESS) * (bright / 255);

  const chan = (c: number) => Math.max(0, Math.min(255, Math.round((c as number) * factor)));
  // Built from clamped integers, so it cannot carry a payload — but it still
  // goes through the allowlist, as every colour here does.
  return cssColor(`rgb(${chan(r as number)}, ${chan(g as number)}, ${chan(b as number)})`);
}

/**
 * {@link glowPaint} as the **editor** should apply it (issue #108).
 *
 * The editor must trust the entity when there is one — an off light draws
 * nothing, exactly as on the card. Only a glow with no readable state at all
 * (no hass, or an entity hass does not know) previews lit, so the feature is
 * still visible outside Home Assistant. v1.1.0 shipped the fallback applied
 * unconditionally, and every off light washed the canvas at full strength.
 */
export function editorGlowPaint(
  item: Pick<FloorItem, "glowColor" | "glowRadius">,
  state: HassEntity | undefined,
): GlowPaint | undefined {
  if (state) return glowPaint(item, state);
  return {
    color: cssColorOr(item.glowColor, DEFAULT_GLOW_COLOR),
    opacity: GLOW_MAX_OPACITY,
    radius: cssNumber(item.glowRadius, DEFAULT_GLOW_RADIUS),
  };
}

/**
 * A light's cast pool: a radial gradient fading from `paint.color` at the
 * device's position to fully transparent at `glowRadius`.
 *
 * Each pool carries `mix-blend-mode: screen` so overlapping lights **add**
 * rather than the topmost one winning — two lamps in one room brighten where
 * they meet, and a warm and a cool lamp blend between them, which is how real
 * light behaves. The caller must isolate the layer (see `.fp-glows` in the
 * card) so the pools mix with each other and not with the plan beneath.
 */
/** Perpendicular distance from a point to a wall segment. */
function pointWallDist(x: number, y: number, w: Wall): number {
  return distToSegment(x, y, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
}

/** Distance along a ray from (cx,cy) toward (dx,dy) to a segment, or undefined. */
function rayWallHit(cx: number, cy: number, dx: number, dy: number, w: Wall): number | undefined {
  const sx = w.x2 - w.x1;
  const sy = w.y2 - w.y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-12) return undefined; // parallel
  const qx = w.x1 - cx;
  const qy = w.y1 - cy;
  const t = (qx * sy - qy * sx) / denom; // along the ray
  const u = (qx * dy - qy * dx) / denom; // along the wall
  if (t <= 1e-9 || u < 0 || u > 1) return undefined;
  return t;
}

/**
 * Clip a segment to an axis-aligned box (Liang–Barsky), or undefined when it
 * falls entirely outside. Used by {@link glowReach} — see the note there on
 * why the sweep needs the clipped wall rather than the configured one.
 */
function clipWallToBox(
  w: Wall,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): Wall | undefined {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const p = [-dx, dx, -dy, dy];
  const q = [w.x1 - minX, maxX - w.x1, w.y1 - minY, maxY - w.y1];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return undefined; // parallel to this edge and outside it
      continue;
    }
    const t = q[i] / p[i];
    if (p[i] < 0) {
      if (t > t1) return undefined;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return undefined;
      if (t < t1) t1 = t;
    }
  }
  return {
    ...w,
    x1: w.x1 + t0 * dx,
    y1: w.y1 + t0 * dy,
    x2: w.x1 + t1 * dx,
    y2: w.y1 + t1 * dy,
  };
}

/**
 * How far a light at (cx,cy) actually reaches (issue #108): the visibility
 * polygon of the walls that fall inside its radius, so a pool stops at a wall
 * instead of washing into the next room. Classic angular sweep — a ray toward
 * each wall endpoint (and just past it, so light grazes corners), cut at the
 * nearest wall it hits; a bounding box just beyond the radius keeps every ray
 * finite, and the circle itself still bounds the final shape.
 *
 * **Blocking walls are clipped to that box first (issue #123).** The sweep's
 * only vertices are the angles of the segment endpoints it is given, and the
 * boundary between two of them is drawn as a straight chord. An ordinary room
 * wall runs well past the pool, so its *declared* endpoints sit outside the
 * box at the wrong angle entirely, and no ray is ever cast where the wall
 * actually enters the lit region — the point where the boundary hands over
 * from the box to the wall. The chord spanning that gap sliced a wedge out of
 * the pool beside every long wall: the reported artifact. Clipping makes the
 * wall's endpoints *be* those hand-over points, so the sweep samples them.
 * A wall already inside the box is unchanged, which is why short walls never
 * showed this.
 *
 * The wall the lamp is mounted on must not black out its own pool, so walls
 * closer than one wall thickness are treated as non-blocking. Returns
 * undefined when no wall is in reach — the common case, drawn as the plain
 * circle with no clip at all.
 */
/**
 * How much of an opening's width is actually clear, 0–1 — what {@link
 * wallsLightPassesThrough} cuts out of the wall for light to pass through.
 *
 * Not simply the leaf's `amount`, for two reasons that both arrived with the
 * two-panel sliders (issue #145):
 *
 * **Both panels count.** A door with a sensor per leaf and only its *second*
 * panel open was drawing that panel open while still blocking light outright,
 * because the light asked `entity` and nothing else.
 *
 * **Travel is not the same as clearance.** `biparting` sends each leaf out into
 * a wall, so two open leaves clear the whole opening. The patio styles keep
 * their leaves inside it — each travels a quarter — so even wide open they
 * clear only half. Reading `amount` alone would have `converging` letting
 * through twice the light it draws.
 *
 *  | style                    | both open | one open |
 *  | ------------------------ | --------- | -------- |
 *  | `biparting`              | all of it | half     |
 *  | `biparting-bypass`       | half      | a quarter|
 *  | `converging`             | half      | a quarter|
 *  | hinged double            | all of it | half     |
 *
 * The hinged double joined the table with issue #159, and swings the same way
 * `biparting` slides: each leaf covers its own half of the opening and clears
 * it completely when open, so one open sash of a casement pair lets through
 * half the light.
 *
 * Every other opening keeps `amount` untouched, so a single-leaf swing door, a
 * roll-up and a single-panel slider all behave exactly as they did — as does a
 * single-sensor `biparting` or double sash, where both leaves share one amount
 * and the mean of it is itself.
 */
export function openingClearFraction(o: Opening, amount: number, secondAmount?: number): number {
  // Nothing in the gap, so all of it is always clear (issue #309) — the
  // mirror of the fixed pane below, and asked first for the same reason: a
  // bound sensor must not be able to shut it.
  if (openingIsPassage(o)) return 1;
  // Nothing moves, so nothing is ever clear — whatever a bound sensor says
  // (issue #218). Asked before `amount` is even read, because a fixed pane
  // with a contact on it is exactly the case that would otherwise open.
  if (openingMotion(o) === "fixed") return 0;
  const a1 = Math.max(0, Math.min(1, amount));
  const a2 = Math.max(0, Math.min(1, secondAmount ?? amount));
  // A sash narrower than its frame clears only its own share of the opening
  // (issue #218): swung fully open, a half-width sash leaves half the glass
  // still in place. `openingSashSpan` is 1 for everything else, so this is
  // the identity for every opening that has always filled its frame.
  if (openingMotion(o) === "swing")
    return openingSash(o) === "double" ? (a1 + a2) / 2 : a1 * openingSashSpan(o);
  // A top-hinged sash leaves the plan rather than sweeping across it (issue
  // #272), so nothing of it is left in the gap: open it and the whole width is
  // clear. One leaf, so `secondAmount` has nothing to average with.
  if (openingMotion(o) === "awning") return a1;
  switch (sliderStyleOf(o)) {
    case "biparting":
      // Each leaf recesses into its own wall, so between them they can clear
      // the opening completely.
      return (a1 + a2) / 2;
    case "biparting-bypass":
    case "converging":
      // Each leaf is a quarter wide and travels a quarter, and stays in the
      // frame — so the pair tops out at half the opening however wide open.
      return (a1 + a2) / 4;
    default:
      return a1;
  }
}

/**
 * How much of an opening's gap a lamp's cast pool passes through — the same
 * question {@link openingClearFraction} answers, except that clear glass
 * admits its whole gap however its sash is sitting.
 *
 * Which openings count as clear glass is {@link openingGlassIsClear}, the one
 * rule sunlight reads too ({@link openingSunFraction}) — including its
 * roll-motion exception, which sunlight was missing until that helper existed.
 * Read its docs for the rule and for the blind/shade/curtain gap it leaves.
 *
 * A shutter — the separate `shutterEntity` layered over an opening — overrides
 * the glass, same priority {@link openingSunFraction} gives it: rolled down,
 * it blocks a lamp's pool same as it blocks the sun, whatever glass sits
 * behind it. `shutter` is `undefined` where none is bound, so an opening
 * without one is judged on itself alone. Unlike the glass rule above, this
 * one is not window-only — any opening with a `shutterEntity` reads it.
 *
 * Every other opening — an ordinary door, an opaque slider, a roll-up —
 * keeps {@link openingClearFraction}'s answer untouched; only real glass,
 * open or shut, is pinned to fully clear.
 */
export function glowClearFraction(
  o: Opening,
  amount: number,
  secondAmount?: number,
  shutter?: number,
): number {
  if (shutter !== undefined && shutter <= 0) return 0;
  if (openingGlassIsClear(o)) return 1;
  return openingClearFraction(o, amount, secondAmount);
}

/**
 * The same answer as {@link glowClearFraction}, placed: which part of the
 * opening the pool comes through, for {@link wallsLightPassesThrough}.
 *
 * Glass and a shut shutter are whole-opening answers and need no placing —
 * all of it or none of it. Everything else defers to {@link
 * openingClearSpan}, which is where a double door's open leaf stops being
 * drawn as a gap in the middle (issue #219).
 */
export function glowClearSpan(
  o: Opening,
  amount: number,
  secondAmount?: number,
  shutter?: number,
): [number, number] {
  if (shutter !== undefined && shutter <= 0) return [0, 0];
  if (openingGlassIsClear(o)) return [0, 1];
  return openingClearSpan(o, amount, secondAmount);
}

/**
 * Where the clear part of an opening actually is, as a `[start, end]` pair of
 * fractions along its own length — 0 at the jamb the symbol is drawn from, 1
 * at the other, mirrored by `flipH` exactly as the drawing is.
 *
 * {@link openingClearFraction} says how *much* is clear; this says *where*,
 * and the two always agree on the amount (`end - start` is that fraction).
 *
 * It exists for the double door with a sensor on each leaf (issue #219). Each
 * leaf covers its own half and swings out of it from the middle, so one leaf
 * open clears the half that leaf was covering — not the middle. Placed
 * centrally, as the wall gap always was, a lamp in the next room threw its
 * pool through the shut half of the doorway and half of the open half, which
 * is what the reporter saw.
 *
 * Everything else keeps the centred gap it has always had. That is still an
 * approximation for a slider — a single panel really clears the side it slid
 * away from — but it is one this function is not being asked to fix, and
 * moving those would change how every existing plan lights up. A double door
 * with unequal leaves is the case where centring is not close: it is off by a
 * quarter of the opening, and the door is drawn plainly showing which half is
 * open.
 */
export function openingClearSpan(
  o: Opening,
  amount: number,
  secondAmount?: number,
): [number, number] {
  const clear = openingClearFraction(o, amount, secondAmount);
  const centred: [number, number] = [(1 - clear) / 2, (1 + clear) / 2];
  // A sash narrower than its frame is hinged at one jamb with fixed glass
  // beside it, so what it clears is at *that* jamb — never in the middle,
  // where the pane is (issue #218). Placed rather than centred because it can
  // be: `sashSpan` is new config, so no existing plan can light up
  // differently for it, which is exactly the argument that keeps the centred
  // approximation for everything below.
  if (openingSashSpan(o) < 1) {
    const span: [number, number] = [0, clear];
    return o.flipH ? [1 - span[1], 1 - span[0]] : span;
  }
  if (openingMotion(o) !== "swing" || openingSash(o) !== "double") return centred;
  // Each leaf is hinged at its own jamb and covers its own half, so its
  // projection on the wall shrinks toward that jamb as it swings: the first
  // leaf clears outward from the middle to `0.5 - a1/2`, the second to
  // `0.5 + a2/2`. Both open by the same amount and this *is* the centred
  // span, which is why a single-sensor double door is untouched.
  const a1 = Math.max(0, Math.min(1, amount));
  const a2 = Math.max(0, Math.min(1, secondAmount ?? amount));
  const span: [number, number] = [0.5 - a1 / 2, 0.5 + a2 / 2];
  // `flipH` swaps which jamb each leaf hangs on, so the clear half swaps with
  // it — the same mirror {@link openingMirror} applies to the symbol.
  return o.flipH ? [1 - span[1], 1 - span[0]] : span;
}

/**
 * The walls as **light** meets them (issue #143): the plan's walls with a gap
 * cut wherever an opening is currently open.
 *
 * Walls and openings are stored independently — an opening is a rect that sits
 * *on* a wall, and the wall layer only appears cut because {@link renderWallMask}
 * punches the pixels out. {@link glowReach} was handed the uncut segments, so a
 * pool stopped dead at a doorway that the plan draws as a hole. As the reporter
 * put it: doors acted as walls regardless of open/closed status.
 *
 * The rule is that **light agrees with the picture** — it passes exactly where
 * the plan shows a gap. That falls out of using the same `amount` the leaf is
 * drawn from, so a closed door still blocks, a door opening on its sensor lets
 * light through as it swings, and an unbound door — which this card draws open,
 * with its swing arc — lights the room beyond it without anything to configure.
 *
 * A window is the one exception, and it is the caller's rule rather than this
 * function's: a lamp's pool admits light however the sash is sitting, so a
 * caller wanting that reaches for {@link glowClearFraction} instead of {@link
 * openingClearFraction}. This function itself stays agnostic — it just cuts
 * the gap it is handed.
 *
 * The caller supplies how much of each opening is clear — see
 * {@link openingClearFraction} and {@link glowClearFraction}, which is where a
 * two-panel slider's two sensors are reconciled into one number.
 *
 * It may supply **where** instead: a `[start, end]` pair of fractions along
 * the opening places the gap exactly (see {@link openingClearSpan}), which is
 * what a double door with one leaf open needs — the clear half is that leaf's
 * half, not the middle (issue #219). A plain number is still centred, which is
 * what every caller that has no better answer wants.
 *
 * Centring is an approximation worth naming wherever it is still used. A
 * half-open slider really clears the side it slid away from; `converging` is
 * the sharpest case, since its two leaves stack in the centre and what
 * actually clears is a quarter at each jamb — so the gap is the right *size*
 * and the wrong *place*. Those want more than one interval per opening, which
 * this function's one-gap-per-opening shape still cannot say; the amount of
 * light through the wall is right and where it lands is approximate, which a
 * soft radial pool hides most of.
 */
export function wallsLightPassesThrough(
  walls: readonly Wall[],
  openings: readonly Opening[],
  openAmount: (o: Opening) => number | readonly [number, number],
): Wall[] {
  // Resolve each opening once, not once per wall. `openAmount` reads hass on
  // every call, and asking it inside the wall loop made that walls × openings
  // state lookups per render — hundreds, on a plan of any size, to answer the
  // same handful of questions.
  const open: Array<{ o: Opening; span: [number, number] }> = [];
  for (const o of openings) {
    // A skylight is a hole in the ceiling, so it is a gap in no wall at all —
    // and the test below is only "does its centre lie on this wall", which a
    // roof light drawn over one passes by coincidence. Left in, a velux
    // hanging above a partition sawed that partition in half for every lamp
    // and every beam of sun in the plan.
    if (openingIsSkylight(o)) continue;
    const answer = openAmount(o);
    // A number is a width with no opinion about placement, so it centres; a
    // pair is a placement already worked out. Both are clamped here rather
    // than trusted, since either can arrive from a caller's own arithmetic.
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const span: [number, number] =
      typeof answer === "number"
        ? [(1 - clamp(answer)) / 2, (1 + clamp(answer)) / 2]
        : [clamp(Math.min(answer[0], answer[1])), clamp(Math.max(answer[0], answer[1]))];
    if (span[1] > span[0]) open.push({ o, span });
  }
  // Nothing open is the common case — a plan of shut doors, or one with no
  // openings at all. Hand back the same array, so a caller can compare
  // identity to know the light sees exactly the walls it always did.
  if (!open.length) return walls as Wall[];

  const out: Wall[] = [];
  for (const w of walls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) {
      out.push(w);
      continue;
    }
    const len = Math.sqrt(len2);

    // Where each open opening sits along this wall, as a [0,1] interval.
    const gaps: Array<[number, number]> = [];
    for (const { o, span } of open) {
      // Openings snap onto walls, but they are stored free of them, so an
      // opening belongs to this wall only if it actually lies on it.
      if (pointWallDist(o.x, o.y, w) > OPENING_ON_WALL_EPS) continue;
      const tc = ((o.x - w.x1) * dx + (o.y - w.y1) * dy) / len2;
      // The span runs along the opening's own axis, and the wall may run the
      // other way: a doorway drawn at 180° has its first jamb at the wall's
      // far end. Project the opening's +x onto the wall to find out which,
      // or a placed gap lands mirrored — invisible until one leaf opens.
      const dirSign =
        Math.cos((o.angle * Math.PI) / 180) * dx + Math.sin((o.angle * Math.PI) / 180) * dy >= 0
          ? 1
          : -1;
      const off = (s: number) => (dirSign * (s - 0.5) * o.length) / len;
      // Running the wall backwards flips the span's ends past each other, so
      // order them after projecting rather than before: taken as given, `b >
      // a` fails and the gap is silently dropped — a doorway that stops
      // letting light through because of the direction its wall was drawn.
      const t0 = tc + off(span[0]);
      const t1 = tc + off(span[1]);
      const a = Math.max(0, Math.min(t0, t1));
      const b = Math.min(1, Math.max(t0, t1));
      if (b > a) gaps.push([a, b]);
    }
    if (!gaps.length) {
      out.push(w);
      continue;
    }

    // Merge overlapping gaps, then keep what is left of the wall between them.
    gaps.sort((p, q) => p[0] - q[0]);
    const merged: Array<[number, number]> = [gaps[0]!];
    for (const g of gaps.slice(1)) {
      const last = merged[merged.length - 1]!;
      if (g[0] <= last[1]) last[1] = Math.max(last[1], g[1]);
      else merged.push(g);
    }
    const at = (t: number) => ({ x: w.x1 + dx * t, y: w.y1 + dy * t });
    let cursor = 0;
    let piece = 0;
    const emit = (t0: number, t1: number) => {
      // Sub-wall-thickness slivers block nothing you could see and only cost
      // the sweep rays.
      if ((t1 - t0) * len < WALL_THICKNESS / 2) return;
      const p0 = at(t0);
      const p1 = at(t1);
      out.push({ id: `${w.id}#${piece++}`, x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y });
    };
    for (const [a, b] of merged) {
      emit(cursor, a);
      cursor = b;
    }
    emit(cursor, 1);
  }
  return out;
}

export function glowReach(
  cx: number,
  cy: number,
  r: number,
  walls: readonly Wall[],
  /** Lamps ignore their mounting wall; daylight must also see nearby partitions. */
  wallClearance = WALL_THICKNESS,
): Array<{ x: number; y: number }> | undefined {
  const blocking = walls.filter((w) => {
    const d = pointWallDist(cx, cy, w);
    return d < r && d > wallClearance;
  });
  if (!blocking.length) return undefined;
  const m = r * 1.01;
  const bounds: Wall[] = [
    { id: "b1", x1: cx - m, y1: cy - m, x2: cx + m, y2: cy - m },
    { id: "b2", x1: cx + m, y1: cy - m, x2: cx + m, y2: cy + m },
    { id: "b3", x1: cx + m, y1: cy + m, x2: cx - m, y2: cy + m },
    { id: "b4", x1: cx - m, y1: cy + m, x2: cx - m, y2: cy - m },
  ];
  // Trim each wall to the swept region so its endpoints land where it enters
  // that region — those are the silhouette vertices the sweep has to sample.
  const clipped = blocking
    .map((w) => clipWallToBox(w, cx - m, cy - m, cx + m, cy + m))
    .filter((w): w is Wall => w !== undefined);
  if (!clipped.length) return undefined;
  const all = [...clipped, ...bounds];
  const pts: Array<{ x: number; y: number; a: number }> = [];
  for (const s of all) {
    for (const [ex, ey] of [
      [s.x1, s.y1],
      [s.x2, s.y2],
    ]) {
      const base = Math.atan2(ey - cy, ex - cx);
      for (const a of [base - 1e-4, base, base + 1e-4]) {
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        let best = Infinity;
        for (const seg of all) {
          const t = rayWallHit(cx, cy, dx, dy, seg);
          if (t !== undefined && t < best) best = t;
        }
        if (best < Infinity) {
          pts.push({ x: cx + dx * best, y: cy + dy * best, a });
        }
      }
    }
  }
  pts.sort((p, q) => p.a - q.a);
  const round = (v: number) => Math.round(v * 100) / 100;
  return pts.map(({ x, y }) => ({ x: round(x), y: round(y) }));
}

export function renderGlow(
  item: FloorItem,
  paint: GlowPaint,
  gradientId: string,
  walls?: readonly Wall[],
): SVGTemplateResult {
  // Brightness-scaled (issue #123), computed once on the paint so the pool and
  // the sun-dimming clearing are the same size for the same lamp.
  const r = paint.radius;
  // An LED strip (issue #298) casts along its run rather than from a point.
  const run = stripRun(item);
  if (run) {
    const reachAlong = walls?.length ? stripReach(run, r, walls) : undefined;
    return renderStripPool(run, r, paint.color, paint.opacity, gradientId, reachAlong, "fp-glow");
  }
  // Walls block light (issue #108): clip the pool to what the lamp can see.
  const reach = walls?.length ? glowReach(item.x, item.y, r, walls) : undefined;
  const clipId = `${gradientId}-clip`;
  // A spot (issue #388) lights a cone of the same pool.
  const cone = spotCone(item);
  const coneId = `${gradientId}-cone`;
  return svg`
    ${
      reach
        ? svg`<clipPath id=${clipId}>
                <polygon points=${reach.map((p) => `${p.x},${p.y}`).join(" ")} />
              </clipPath>`
        : nothing
    }
    ${cone ? renderConeMask(coneId, item.x, item.y, r, cone) : nothing}
    <radialGradient id=${gradientId} gradientUnits="userSpaceOnUse"
                    cx=${item.x} cy=${item.y} r=${r}>
      <stop offset="0" stop-color=${paint.color} stop-opacity=${paint.opacity} />
      <stop offset="1" stop-color=${paint.color} stop-opacity="0" />
    </radialGradient>
    <circle class="fp-glow" cx=${item.x} cy=${item.y} r=${r}
            fill=${`url(#${gradientId})`}
            clip-path=${reach ? `url(#${clipId})` : nothing}
            mask=${cone ? `url(#${coneId})` : nothing} />`;
}

/**
 * A spot's cone (issue #388): which way it points, as a bearing on the plan
 * (0° up, clockwise, like a ripple's), and how wide it opens. Undefined for
 * the ordinary pool all round — no width, 360° or more — and for a strip,
 * whose run already says which way it lights.
 */
export interface SpotCone {
  bearing: number;
  width: number;
}

export function spotCone(
  item: Pick<FloorItem, "glowWidth" | "glowDirection" | "stripLength">,
): SpotCone | undefined {
  if (cssNumber(item.stripLength, 0) >= MIN_STRIP_LENGTH) return undefined;
  const width = cssNumber(item.glowWidth, 360);
  if (!(width < 360)) return undefined;
  const bearing = cssNumber(item.glowDirection, 0);
  return { bearing: ((bearing % 360) + 360) % 360, width: Math.max(MIN_SPOT_WIDTH, width) };
}

/**
 * The points of a wedge from (cx, cy) out to radius `r`, centred on `bearing`
 * and `half` degrees either side of it: the apex, then the arc. A half of 180
 * or more is the whole disc.
 */
export function conePoints(
  cx: number,
  cy: number,
  r: number,
  bearing: number,
  half: number,
): Array<{ x: number; y: number }> {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: round2(cx + Math.sin(a) * r), y: round2(cy - Math.cos(a) * r) };
  };
  if (half >= 180) {
    return Array.from({ length: 36 }, (_, i) => at(i * 10));
  }
  // An arc point every 10° or so keeps the curve round at any width.
  const steps = Math.max(2, Math.ceil((half * 2) / 10));
  const arc = Array.from({ length: steps + 1 }, (_, i) => at(bearing - half + (2 * half * i) / steps));
  return [{ x: round2(cx), y: round2(cy) }, ...arc];
}

/** Layers in a cone's soft edge: enough that the steps do not show. */
const CONE_EDGE_LAYERS = 20;

/**
 * The `<mask>` that shapes a pool into a spot's cone (issue #388), with a soft
 * edge rather than a hard cut. SVG has no conic gradient, so the edge is a
 * stack of nested wedges, each a little narrower than the last. Opacities
 * compound, so the widest gets 1/n, the next 1/(n-1), and so on to the
 * narrowest at 1: a point inside the widest m of them is then exactly m/n
 * opaque, an even fade across the edge and the whole light inside it.
 * The light fades along the cone on its own, from the pool's radial falloff.
 */
export function renderConeMask(
  id: string,
  cx: number,
  cy: number,
  r: number,
  cone: SpotCone,
): SVGTemplateResult {
  const half = cone.width / 2;
  // The edge's spread scales with the cone, so a narrow beam stays narrow.
  const feather = Math.max(2, Math.min(12, cone.width * 0.15));
  // The fade is centred on the nominal edge, so the beam reads as the width
  // it was given.
  const inner = Math.max(0.5, half - feather);
  const outer = half + feather;
  const R = r * 1.02;
  const n = CONE_EDGE_LAYERS;
  const wedges = Array.from({ length: n }, (_, i) => {
    // Widest first; i counts in from the outside.
    const h = outer - ((outer - inner) * i) / (n - 1);
    return {
      points: conePoints(cx, cy, R, cone.bearing, h)
        .map((p) => `${p.x},${p.y}`)
        .join(" "),
      opacity: round2(1 / (n - i)),
    };
  });
  return svg`<mask id=${id} maskUnits="userSpaceOnUse"
                   x=${round2(cx - R)} y=${round2(cy - R)} width=${round2(R * 2)} height=${round2(R * 2)}>
    ${wedges.map((w) => svg`<polygon points=${w.points} fill="#fff" fill-opacity=${w.opacity} />`)}
  </mask>`;
}

/**
 * An LED strip's run on the plan (issue #298): where its two ends are, the way
 * it runs, and which side of it is lit.
 */
export interface StripRun {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Unit vector from the first end to the second. */
  dx: number;
  dy: number;
  length: number;
  side: StripSide;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * The run a device casts along, or undefined for an ordinary point lamp — no
 * length, or one too short to have a direction worth lighting across.
 *
 * Centred on the device, so the icon sits at the strip's middle and dragging
 * the device carries the whole run with it.
 */
export function stripRun(
  item: Pick<FloorItem, "x" | "y" | "stripLength" | "stripAngle" | "stripSide">,
): StripRun | undefined {
  const length = cssNumber(item.stripLength, 0);
  if (!(length >= MIN_STRIP_LENGTH)) return undefined;
  const a = (cssNumber(item.stripAngle, 0) * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const h = length / 2;
  return {
    x1: round2(item.x - dx * h),
    y1: round2(item.y - dy * h),
    x2: round2(item.x + dx * h),
    y2: round2(item.y + dy * h),
    dx,
    dy,
    length,
    side: item.stripSide === "left" || item.stripSide === "right" ? item.stripSide : "both",
  };
}

/**
 * The inverse of {@link stripRun}: the device fields that put a strip's ends
 * at these two points. The editor drags an end and writes this back.
 */
export function stripFromEnds(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Pick<FloorItem, "x" | "y" | "stripLength" | "stripAngle"> {
  const deg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return {
    x: round2((x1 + x2) / 2),
    y: round2((y1 + y2) / 2),
    stripLength: round2(Math.hypot(x2 - x1, y2 - y1)),
    stripAngle: round2(((deg % 360) + 360) % 360),
  };
}

/** The normal a strip lights along: its left as it runs, or its right. */
function stripNormal(run: StripRun): { nx: number; ny: number } {
  // y points down on the plan, so "left" of (dx, dy) is (dy, -dx).
  return run.side === "right" ? { nx: -run.dy, ny: run.dx } : { nx: run.dy, ny: -run.dx };
}

/** Most points a strip's wall occlusion is sampled from, however long it runs. */
const STRIP_SAMPLES_MAX = 16;

/** One piece of what a strip can see: a {@link glowReach} polygon, or a whole disc. */
export type StripReachPart =
  | { points: Array<{ x: number; y: number }> }
  | { cx: number; cy: number; r: number };

/**
 * What an LED strip can see past the walls (issue #298): the union of
 * {@link glowReach} from points along its run, or undefined when no wall gets
 * in the way of any of them.
 *
 * A point lamp's sweep needs one centre, and a strip has none — so it is
 * sampled, and every sample's reach is widened by the gap to the next one, so
 * the union always covers the pool between them. Samples stop short of each
 * end by more than a wall's width: a strip run into a room corner sits on the
 * wall that crosses there, and from on top of a wall the sweep ignores it — the
 * end cap would light the room behind the corner.
 *
 * A one-sided strip is sampled a wall's width out on its lit side, off the
 * wall it is mounted on, so the walls it runs between still count. The pool's
 * own shape already stops at the run, so the mounting wall needs no help to
 * keep the far room dark.
 */
export function stripReach(
  run: StripRun,
  r: number,
  walls: readonly Wall[],
): StripReachPart[] | undefined {
  const inset = Math.min(WALL_THICKNESS * 1.5, run.length / 2);
  const span = run.length - inset * 2;
  const count =
    span <= 0
      ? 1
      : Math.min(STRIP_SAMPLES_MAX, Math.ceil(span / Math.max(r / 2, WALL_THICKNESS)) + 1);
  const gap = count > 1 ? span / (count - 1) : 0;
  const off = run.side === "both" ? 0 : WALL_THICKNESS;
  const { nx, ny } = stripNormal(run);
  // Every point of the pool is within `r` of the run, every point of the run
  // within max(inset, gap / 2) of a sample, and each sample `off` from the run.
  const reachR = r + Math.max(inset, gap / 2) + off;
  const parts: StripReachPart[] = [];
  let blocked = false;
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? inset + gap * i : run.length / 2;
    const cx = run.x1 + run.dx * t + nx * off;
    const cy = run.y1 + run.dy * t + ny * off;
    const points = glowReach(cx, cy, reachR, walls);
    if (points) blocked = true;
    parts.push(points ? { points } : { cx: round2(cx), cy: round2(cy), r: round2(reachR) });
  }
  return blocked ? parts : undefined;
}

/**
 * An LED strip's pool (issue #298): the point lamp's falloff swept along a run.
 *
 * A capsule — a band with a gradient across it, and a disc at each end with
 * the lamp's own radial gradient — so the light fades the same way at every
 * edge. A row of point pools instead reads as beads, and where screen-blended
 * pools overlap the strip's middle would outshine its ends.
 *
 * The pieces only build the **falloff**, as an opaque grey mask, and the light
 * itself is one rectangle drawn through it. Painting the pieces translucent and
 * side by side left a seam at each end (a review on #372): each piece's edge
 * at the join is anti-aliased on its own, so the backdrop shows through the
 * shared pixel — a hairline across the whole depth of the pool. Opaque pieces
 * cover rather than add. The caps go down first, each clipped to its own half
 * of the run so they do not paint over each other on a short strip, and the
 * band covers the join last, so at an edge pixel it blends with a cap that
 * already holds almost the same value. What is left is a fraction of a pixel's
 * error beside the run line, under the strip's own stroke.
 *
 * One-sided, the band runs from the strip out to its lit side only, and the
 * end caps are quarter discs.
 *
 * Shared by the glow and the sun-dimming mask, which paint the same shape in a
 * colour and in black — `cls` is the glow's blend class, left off in the mask.
 */
export function renderStripPool(
  run: StripRun,
  r: number,
  color: string,
  opacity: number,
  gid: string,
  reach: readonly StripReachPart[] | undefined,
  cls?: string,
): SVGTemplateResult {
  const { nx, ny } = stripNormal(run);
  const { x1, y1, x2, y2, dx, dy } = run;
  const both = run.side === "both";
  // How far the pool reaches back across the run: as far as forward for a
  // free strip, not at all for one on a wall.
  const back = both ? r : 0;
  const pt = (x: number, y: number) => `${round2(x)},${round2(y)}`;
  const band = [
    pt(x1 - nx * back, y1 - ny * back),
    pt(x2 - nx * back, y2 - ny * back),
    pt(x2 + nx * r, y2 + ny * r),
    pt(x1 + nx * r, y1 + ny * r),
  ].join(" ");
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  // An end's half of the plane, from the middle of the run out past its end;
  // (sx, sy) points away from the strip. Its edge at the middle lies under
  // the band, which is what keeps it from showing.
  const cap = (ex: number, ey: number, sx: number, sy: number) =>
    [
      pt(mx - nx * back, my - ny * back),
      pt(mx + nx * r, my + ny * r),
      pt(ex + nx * r + sx * r, ey + ny * r + sy * r),
      pt(ex - nx * back + sx * r, ey - ny * back + sy * r),
    ].join(" ");
  // The mask's region and the light's rectangle: the run, r out on every side.
  const box = {
    x: round2(Math.min(x1, x2) - r - 1),
    y: round2(Math.min(y1, y2) - r - 1),
    w: round2(Math.abs(x2 - x1) + r * 2 + 2),
    h: round2(Math.abs(y2 - y1) + r * 2 + 2),
  };
  const clipId = `${gid}-clip`;
  const capGradient = (k: string, ex: number, ey: number) => svg`
    <radialGradient id=${`${gid}-${k}`} gradientUnits="userSpaceOnUse"
                    cx=${ex} cy=${ey} r=${r}>
      <stop offset="0" stop-color="#fff" />
      <stop offset="1" stop-color="#000" />
    </radialGradient>`;
  return svg`
    ${
      reach
        ? svg`<clipPath id=${clipId}>
                ${reach.map((p) =>
                  "points" in p
                    ? svg`<polygon points=${p.points.map((q) => `${q.x},${q.y}`).join(" ")} />`
                    : svg`<circle cx=${p.cx} cy=${p.cy} r=${p.r} />`
                )}
              </clipPath>`
        : nothing
    }
    <linearGradient id=${`${gid}-run`} gradientUnits="userSpaceOnUse"
                    x1=${round2(mx - nx * back)} y1=${round2(my - ny * back)}
                    x2=${round2(mx + nx * r)} y2=${round2(my + ny * r)}>
      ${
        both
          ? svg`<stop offset="0" stop-color="#000" />
                <stop offset="0.5" stop-color="#fff" />`
          : svg`<stop offset="0" stop-color="#fff" />`
      }
      <stop offset="1" stop-color="#000" />
    </linearGradient>
    ${capGradient("a", x1, y1)}
    ${capGradient("b", x2, y2)}
    <clipPath id=${`${gid}-ca`}><polygon points=${cap(x1, y1, -dx, -dy)} /></clipPath>
    <clipPath id=${`${gid}-cb`}><polygon points=${cap(x2, y2, dx, dy)} /></clipPath>
    <mask id=${`${gid}-fall`} maskUnits="userSpaceOnUse"
          x=${box.x} y=${box.y} width=${box.w} height=${box.h}>
      <circle cx=${x1} cy=${y1} r=${r} fill=${`url(#${gid}-a)`} clip-path=${`url(#${gid}-ca)`} />
      <circle cx=${x2} cy=${y2} r=${r} fill=${`url(#${gid}-b)`} clip-path=${`url(#${gid}-cb)`} />
      <polygon points=${band} fill=${`url(#${gid}-run)`} />
    </mask>
    <g class=${cls ?? nothing} clip-path=${reach ? `url(#${clipId})` : nothing}>
      <rect x=${box.x} y=${box.y} width=${box.w} height=${box.h}
            fill=${color} fill-opacity=${opacity} mask=${`url(#${gid}-fall)`} />
    </g>`;
}

/**
 * The strip itself (issue #298), drawn along its run so it reads as a light
 * source rather than as structure: a thin line in the light's own colour while
 * it is on, and a dashed one while it is off — the pool is gone then, and the
 * strip should not vanish with it.
 *
 * A one-sided strip draws just in front of its wall, a wall's width out on its
 * lit side, rather than down the centreline: there it shows which side it
 * lights, and the isometric view's standing walls do not bury it (review on
 * #372) — half a width would put it exactly on the foot of the wall's face.
 * Only the line moves; the pool is still cast from the run.
 *
 * `color` is the paint's, already through the allowlist; undefined is off. A
 * style rather than a `stroke` attribute, which the stylesheet's own would beat.
 */
export function renderStripLine(run: StripRun, color: string | undefined): SVGTemplateResult {
  const { nx, ny } = stripNormal(run);
  const off = run.side === "both" ? 0 : WALL_THICKNESS;
  return svg`<line class=${color ? "fp-strip on" : "fp-strip"}
                   x1=${round2(run.x1 + nx * off)} y1=${round2(run.y1 + ny * off)}
                   x2=${round2(run.x2 + nx * off)} y2=${round2(run.y2 + ny * off)}
                   style=${color ? `stroke: ${color}` : nothing} />`;
}

/**
 * The outline of a strip's pool at radius `r`, as a path — the editor's guide
 * for a selected strip, as the dashed circle is for a point lamp (issue #108).
 * Traces the shape {@link renderStripPool} fills: a capsule, or half of one.
 */
export function stripOutline(run: StripRun, r: number): string {
  const { nx, ny } = stripNormal(run);
  const { x1, y1, x2, y2, dx, dy } = run;
  const p = (x: number, y: number) => `${round2(x)} ${round2(y)}`;
  // Arcs turn the same way the normal does: clockwise on screen from the left.
  const sweep = run.side === "right" ? 0 : 1;
  const arc = (x: number, y: number) => `A ${round2(r)} ${round2(r)} 0 0 ${sweep} ${p(x, y)}`;
  if (run.side === "both") {
    return [
      `M ${p(x1 + nx * r, y1 + ny * r)}`,
      `L ${p(x2 + nx * r, y2 + ny * r)}`,
      arc(x2 - nx * r, y2 - ny * r),
      `L ${p(x1 - nx * r, y1 - ny * r)}`,
      arc(x1 + nx * r, y1 + ny * r),
      "Z",
    ].join(" ");
  }
  return [
    `M ${p(x1 - dx * r, y1 - dy * r)}`,
    arc(x1 + nx * r, y1 + ny * r),
    `L ${p(x2 + nx * r, y2 + ny * r)}`,
    arc(x2 + dx * r, y2 + dy * r),
    "Z",
  ].join(" ");
}

/**
 * A `<mask>` for the sun-dimming layer that lets lit rooms hold back the night
 * (issue #113).
 *
 * The dim is one flat black rect, and a flat overlay multiplies the *whole*
 * image — including the contrast between a lit room and an unlit one. Measured
 * on the unmasked build, a lamp's pool read at 45% of its daytime contrast
 * after dark, i.e. exactly `1 - dimOpacity`: lamps became *less* visible at
 * night, the reverse of both physics and expectation.
 *
 * So rather than dimming over the light, the light withholds the dim. Each
 * Cast-light lamp that is on paints a black radial falloff into this mask —
 * black hides the dim — full clearing at the pool's centre, diffusing to full
 * dim at its `glowRadius`. Same centre, same radius, same falloff as
 * {@link renderGlow}, so the clearing and the pool are the same shape by
 * construction.
 *
 * Strength tracks brightness the way the glow does: a full-brightness lamp
 * clears completely, a lamp dimmed to nothing clears about a third.
 *
 * Only Cast-light devices qualify — they are the ones that define a radius.
 * Returns `nothing` when no lamp does, so an ordinary plan pays for no mask.
 *
 * `extra` is anything else that holds the night back, painted in black over
 * the lamps — the moon's patches (issue #201), which clear the dim where they
 * land the way a lamp's pool does.
 */
export function renderSunDimMask(
  items: readonly FloorItem[],
  states: Record<string, HassEntity | undefined> | undefined,
  width: number,
  height: number,
  id: string,
  walls?: readonly Wall[],
  extra: SVGTemplateResult | typeof nothing = nothing,
): SVGTemplateResult | typeof nothing {
  // Strength per item, by INDEX — undefined where the lamp contributes nothing.
  // Deliberately not compacted: see the map below.
  const clearings = items.map((it) => {
    if (!it.glow) return undefined;
    const paint = glowPaint(it, states?.[it.entity]);
    if (!paint) return undefined;
    return {
      // Normalized against the glow's own ceiling, so a full-brightness lamp
      // clears the dim entirely and a dim one clears proportionally.
      strength: Math.max(0, Math.min(1, paint.opacity / GLOW_MAX_OPACITY)),
      // Straight off the paint, so the clearing tracks the pool as it shrinks
      // with brightness (issue #123) instead of staying at the configured size.
      radius: paint.radius,
    };
  });
  if (!clearings.some((v) => v !== undefined) && extra === nothing) return nothing;

  const pad = WALL_THICKNESS;
  return svg`
    <defs>
      <mask id=${id} maskUnits="userSpaceOnUse"
            x=${-pad} y=${-pad} width=${width + pad * 2} height=${height + pad * 2}>
        <rect x=${-pad} y=${-pad} width=${width + pad * 2} height=${height + pad * 2}
              fill="white" />
        ${items.map((it, i) => {
          // One slot per item, holes included — exactly how the glow layer
          // itself is emitted. Compacting the list instead shifts every later
          // lamp's DOM position when one toggles, which rewrites the `id` on
          // an existing <radialGradient> and leaves the circle that referenced
          // it pointing at a paint server the browser has already cached under
          // that name. The symptom is a lamp suddenly clearing the dim as a
          // hard-edged disc at full strength rather than a soft falloff, and
          // it only bites lamps positioned *after* the one that toggled —
          // which is what made it look intermittent.
          const clearing = clearings[i];
          if (clearing === undefined) return nothing;
          const { strength, radius: r } = clearing;
          const gid = `${id}-${i}`;
          // A strip clears the night along its run, the same shape its pool
          // takes (issue #298), and walls stop it the same way.
          const run = stripRun(it);
          if (run) {
            const reachAlong = walls?.length ? stripReach(run, r, walls) : undefined;
            return renderStripPool(run, r, "#000", strength, gid, reachAlong);
          }
          // Walls stop the clearing exactly as they stop the pool (issue #108),
          // reusing the same visibility polygon — otherwise a lit room lifts
          // the darkness in the room next door, through the wall between them.
          // The clip id hangs off `gid`, so it is pinned to the item index and
          // stays stable when another lamp toggles (issue #119).
          const reach = walls?.length ? glowReach(it.x, it.y, r, walls) : undefined;
          const clipId = `${gid}-clip`;
          // A spot clears the night only inside its cone (issue #388).
          const cone = spotCone(it);
          const coneId = `${gid}-cone`;
          return svg`
            ${
              reach
                ? svg`<clipPath id=${clipId}>
                        <polygon points=${reach.map((pt) => `${pt.x},${pt.y}`).join(" ")} />
                      </clipPath>`
                : nothing
            }
            ${cone ? renderConeMask(coneId, it.x, it.y, r, cone) : nothing}
            <radialGradient id=${gid} gradientUnits="userSpaceOnUse"
                            cx=${it.x} cy=${it.y} r=${r}>
              <stop offset="0" stop-color="#000" stop-opacity=${strength} />
              <stop offset="1" stop-color="#000" stop-opacity="0" />
            </radialGradient>
            <circle cx=${it.x} cy=${it.y} r=${r} fill=${`url(#${gid})`}
                    clip-path=${reach ? `url(#${clipId})` : nothing}
                    mask=${cone ? `url(#${coneId})` : nothing} />`;
        })}
        ${extra}
      </mask>
    </defs>`;
}

/**
 * A `<mask>` for the whole glow layer that **dims** the light where furniture
 * stands, by painting each piece's own symbol geometry into the mask (see
 * {@link renderFurnitureMask}). The dimmed area follows the piece's outline —
 * the notch of an L-shaped sectional dims as floor, not the rectangle around
 * it (issue #248) — and a config's own symbols get the same treatment as the
 * built-ins.
 *
 * This is a dial with a reported bug at each end, which is why it is a grey
 * and not `black` ({@link FURNITURE_GLOW_TRANSMISSION}):
 *
 * - Full light (no mask at all) was **#108**. Furniture line art fills at ~0.12
 *   opacity and draws *above* this layer, so a warm pool shone straight through
 *   and every sofa in the room read as highlighted-active.
 * - No light (a solid `black` hole, the first fix for that) turned furniture
 *   into a *shadow* — a lit table came out darker than the floor around it,
 *   which is what @MrMcFlyy reported on #106.
 *
 * Half-strength keeps both away: light visibly lands on a table, while the
 * furniture's own gray still reads as gray rather than taking the pool's hue.
 *
 * The region is stated explicitly rather than inherited — the viewport
 * default clipped walls under rotation once already (issue #102).
 */
export function renderGlowMask(
  furniture: readonly Furniture[],
  width: number,
  height: number,
  id: string,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
): SVGTemplateResult {
  const pad = WALL_THICKNESS;
  return svg`
    <defs>
      <mask id=${id} maskUnits="userSpaceOnUse"
            x=${-pad} y=${-pad} width=${width + pad * 2} height=${height + pad * 2}>
        <rect x=${-pad} y=${-pad} width=${width + pad * 2} height=${height + pad * 2}
              fill="white" />
        ${furniture.map((f) => {
          // A mask's luminance is its transmission, and the region is already
          // white ("all the light"). So furniture paints *black* at the share
          // it blocks, leaving the share it lets through.
          const blocked = 1 - FURNITURE_GLOW_TRANSMISSION;

          return renderFurnitureMask(f, "#000", "#000", blocked, catalog);
        })}
      </mask>
    </defs>`;
}

/**
 * A furniture piece drawn as mask geometry: the same parts the glyph shows,
 * painted at the share it blocks. {@link renderGlowMask} uses this so the
 * dimmed footprint matches the piece's real outline — a rectangular crate, a
 * round table, an L-shaped sectional — rather than the bounding box the mask
 * used to cut (issue #248).
 *
 * A mask's luminance is its transmission, so the piece paints **black** at the
 * share `overrideOp` it blocks. Only closed geometry (rect, circle, ellipse, a
 * filled polygon, a path whose every subpath is sealed with `Z`) casts a
 * shadow across its interior; open line work — a sofa's seat separators, a
 * tub's rim — blocks just the light its strokes cover, fill or no fill. So a
 * piece drawn purely as open strokes must have a closed shape outermost for
 * the mask to read; the `furniture/` authors' note in the README warns about
 * exactly that.
 *
 * The overrides are optional because the same helper can drive a plain
 * rendering; `color` doubles as the stroke color, `overrideFill` as the fill,
 * and `overrideOp` as the fill's opacity — passing it is what marks the call
 * as a mask, which is when open parts lose their fill.
 */
export function renderFurnitureMask(
  f: Furniture,
  overrideColor?: string,
  overrideFill?: string,
  overrideOp?: number,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
): SVGTemplateResult {
  const color = overrideColor ?? f.color ?? FURNITURE_COLOR;
  let symbol = findSymbol(catalog, f.type) ?? FALLBACK_SYMBOL;

  if (overrideOp !== undefined) {
    // `findSymbol` hands back a reference into the (possibly global) catalog,
    // so copy the symbol before writing to it — otherwise the mask's opacity
    // leaks into the furniture the card draws on top.
    symbol = structuredClone(symbol);

    symbol.parts = symbol.parts.map((p) => {
      // Only sealed, closed shapes have an interior for the mask to dim. An
      // open stroke is forced back to no fill at all — SVG fills an open path
      // by implicitly closing it, so a `role: "body"` path left with its own
      // fill opacity would smear a wedge the glyph never draws (the tub's rim
      // in #248's cover image). Zeroing it here, rather than in
      // `partTemplate`, keeps ordinary furniture rendering untouched.
      p.style.fillOpacity = closedGeometry(p) ? overrideOp : 0;
      return p;
    });
  }

  const parts = renderSymbolParts(symbol, f.w, f.h, color, overrideFill);

  // `hand: "left"` is the same symbol reflected, not a second drawing \u2014 which is
  // what the L-shaped sectional's two hands always were, and it now works on any
  // symbol. A mirror is uniform in |scale|, so strokes keep their width.
  const mirror = f.hand === "left" ? " scale(-1 1)" : "";

  // No `data-id`/`data-entity` here, unlike `renderFurniture`: this group is
  // mask *source* geometry, and an unscoped card-mod rule like
  // `[data-entity="light.kitchen"] { filter: … }` would then repaint the mask
  // itself, bending the light pool it cuts.
  return svg`<g class=${`fp-furniture-mask fp-furniture-mask-${cssIdent(f.type) ?? "unknown"}`}
                transform="translate(${f.x} ${f.y}) rotate(${f.angle ?? 0})${mirror}">${parts}</g>`;
}

/**
 * Whether a part is closed geometry a mask can dim across its interior. Open
 * line work (and an unsealed path) only blocks the light its stroke covers.
 */
function closedGeometry(p: SymbolPart): boolean {
  switch (p.kind) {
    case "rect":
    case "circle":
    case "ellipse":
      return true;
    case "poly":
      return p.closed;
    case "path": {
      // Every subpath must be sealed, not just the last one: SVG fills an open
      // subpath by closing it implicitly, so `M … Z M …` (a trailing open
      // stroke) and `M … M … Z` (a leading one) both smear a wedge the glyph
      // never draws. A fresh `M` while the previous subpath is still open is
      // that second case, so walk the commands rather than reading the last.
      let open = false;
      for (const c of p.cmds) {
        if (c[0] === "M") {
          if (open) return false;
          open = true;
        } else if (c[0] === "Z") {
          open = false;
        }
      }
      return !open;
    }
    case "line":
      return false;
  }
}

/**
 * Whether a device should be omitted from the **live card** right now
 * (issue #55): it asked to appear only while active, and it isn't. An item
 * with no entity can never be active, so a hide-when-inactive item without
 * one stays hidden rather than becoming permanently invisible furniture the
 * user forgot about — the editor still shows it, dimmed.
 */
export function itemHiddenWhenInactive(
  item: Partial<FloorItem>, // Fixes strict Pick<> forcing entity in tests
  state: string | undefined,
  hass?: RenderHass
): boolean {
  // Advanced hiding logic
  if (item.enableHideByEntity) {
    const targetEntity = item.hideEntity || item.entity;

    // Read state or specific attribute (fixes ignored hideAttribute)
    let evalState: string | number | undefined = state;
    if (targetEntity && hass && hass.states[targetEntity]) {
      evalState = item.hideAttribute
        ? hass.states[targetEntity].attributes[item.hideAttribute]
        : hass.states[targetEntity].state;
    }

    return checkHideCondition(
      evalState,
      item.hideMode,
      item.hideState,
      item.hideOperator as "<" | "<=" | "==" | "!=" | ">=" | ">" | undefined,
      item.hideThreshold,
      item.hideInvert
    );
  }

  // Legacy fallback
  if (!item.hideWhenInactive) return false;
  // No entity, nothing that can be active — hide.
  if (!item.entity) return true;
  return !entityIsActive(item.entity, state);
}

/**
 * Whether a device asked to appear only inside its own room, and the plan is
 * not in that room right now (issue #222, item 1).
 *
 * A dense plan cannot show every minor sensor at full zoom without becoming
 * unreadable, and the room zoom is already the gesture that says "I care about
 * this room". So this is not a second hiding mechanism so much as a place to
 * put the ones that only make sense up close: they drop out of the overview and
 * come back when the room is tapped.
 *
 * Which room a device is in is answered geometrically, from the polygon the
 * plan already draws — a device sitting inside the room *is* in the room, with
 * nothing to keep in step when either one moves. `area` overrides that, by the
 * room's id or its name, for the sensor that belongs to a room but is not drawn
 * inside it: a doorbell on the porch, a thermostat out in the hall.
 *
 * A device with the flag set and no room to be in — no `area`, and not inside
 * any polygon — never appears on the card. That is the honest reading of what
 * it asked for, and the editor still draws it, so it stays findable and
 * fixable rather than becoming furniture the user cannot get back.
 */
export function itemHiddenUntilZoomed(
  item: Pick<FloorItem, "showOnlyWhenZoomed" | "area" | "x" | "y">,
  zoomedArea: Area | undefined
): boolean {
  if (!item.showOnlyWhenZoomed) return false;
  if (!zoomedArea) return true;
  // Named room wins over geometry: it is the explicit answer, and it is the
  // only one available for a device drawn outside every polygon.
  if (item.area) return item.area !== zoomedArea.id && item.area !== zoomedArea.name;
  return !pointInPolygon(zoomedArea.points ?? [], item.x, item.y);
}

export function itemBadgeHidden(
  item: Partial<FloorItem>,
  state: string | undefined,
  hass?: RenderHass
): boolean {
  if (!item.enableHideBadgeByEntity) return false;

  let evalState: string | number | undefined = state;
  if (hass) {
    const evalEntity = item.hideBadgeEntity || item.entity;
    if (evalEntity && hass.states[evalEntity]) {
      evalState = item.hideBadgeAttribute && hass.states[evalEntity].attributes
        ? String(hass.states[evalEntity].attributes[item.hideBadgeAttribute])
        : hass.states[evalEntity].state;
    }
  }

  return checkHideCondition(
    evalState,
    item.hideBadgeMode,
    item.hideBadgeMatch, // Ensure this property is correctly mapped in your types, or use hideBadgeState
    item.hideBadgeOperator,
    item.hideBadgeThreshold,
    item.hideBadgeInvert
  );
}

/** Default label font size (px) for an item's name/state line. */
export const DEFAULT_LABEL_SIZE = 12;


/**
 * The label line under an item's badge, or "" for none: the name (issue #61)
 * and/or the state, per the item's toggles. `showState` keeps its historic
 * default (sensors only); `showName` defaults off. Both together read
 * "Name · state". No entity, no state line (issue #39) — an unbound device's
 * label can only be its configured name.
 */
export function itemBadgeLabel(
  hass: RenderHass | undefined,
  item: Partial<FloorItem>
): string {
  const parts: string[] = [];
  if (item.showName) {
    const name = item.name || entityNameText(hass, item.entity) || item.entity;
    if (name) parts.push(name);
  }

  // Check hide condition for the state label
  let hideStateText = false;
  if (item.enableHideStateByEntity && hass) {
    const evalEntity = item.hideStateEntity || item.entity;
    let evalValue: string | number | undefined;

    if (evalEntity && hass.states[evalEntity]) {
      evalValue = item.hideStateAttribute && hass.states[evalEntity].attributes
        ? hass.states[evalEntity].attributes[item.hideStateAttribute]
        : hass.states[evalEntity].state;
    }

    hideStateText = checkHideCondition(
      evalValue,
      item.hideStateMode,
      item.hideStateMatch,
      item.hideStateOperator,
      item.hideStateThreshold,
      item.hideStateInvert
    );
  }

  // Add primary state only if showState is active and condition is NOT met
  if (!!item.entity && (item.showState ?? item.kind === "sensor") && !hideStateText) {
    // Assuming itemStateText accepts Partial<FloorItem> or is cast correctly
    parts.push(itemStateText(hass, item as FloorItem));
  }

  // Add additional readings ONLY if the hide condition does NOT apply
  if (!hideStateText) {
    for (const reading of itemReadings(item as FloorItem)) {
      if (reading.showState === false) continue;

      const text = itemReadingText(hass, item as FloorItem, reading);
      if (text) parts.push(text);
    }
  }

  return parts.join(" · ");
}

/**
 * Whether a hide condition — threshold or state match — is currently met.
 * Shared by the whole-item, badge and state-text variants so a fix lands once
 * instead of three times.
 *
 * The rule everywhere here is that an *unevaluable* condition never hides. A
 * device disappearing is the one outcome a user cannot debug from the plan:
 * there is nothing left on screen to point at. So a missing value, a missing
 * threshold, an operator the editor never offered, or a sensor that dropped
 * out all leave the device visible — and `invert` does not get to flip that,
 * because it is not a "no" to be negated, it is the absence of an answer.
 *
 * The one exception is an outage the user *named*. "Hide the badge while the
 * sensor is unavailable" is a real rule people write, so a `stateMatch` of
 * `unavailable`/`unknown` is honoured. Only an unnamed outage is ignored,
 * which keeps "hide unless the sensor says X" from quietly deleting the
 * device the day that sensor is renamed.
 */
export function checkHideCondition(
  evalState: string | number | undefined,
  mode: string = "state",
  stateMatch: string | undefined,
  operator: string = "==",
  threshold: number | undefined,
  invert: boolean = false
): boolean {
  // `== null` on purpose: an attribute read straight off hass can be null as
  // easily as undefined, and neither is something to compare against.
  if (evalState == null || evalState === "") return false;

  let isMet = false;

  if (mode === "threshold") {
    // No threshold, no rule — fail to nothing rather than fall through to
    // state matching, which would compare against something unrelated.
    if (threshold === undefined || threshold === null) return false;
    // Number() covers the outage states too: they are not numbers, so a
    // threshold rule on a dead sensor simply does not fire.
    const numericState = Number(evalState);
    if (!Number.isFinite(numericState)) return false;

    switch (operator) {
      case "<": isMet = numericState < threshold; break;
      case "<=": isMet = numericState <= threshold; break;
      case "==": isMet = numericState === threshold; break;
      case "!=": isMet = numericState !== threshold; break;
      case ">=": isMet = numericState >= threshold; break;
      case ">": isMet = numericState > threshold; break;
      // Not an operator the editor offers. Guessing one would hide devices
      // for a reason the config does not state.
      default: return false;
    }
  } else {
    // State mode. Nothing to match against is nothing to act on — without
    // this, flipping the operator to "!=" before typing a match hides the
    // device, since every state differs from "".
    if (stateMatch == null || String(stateMatch).trim() === "") return false;

    // Same normalisation as matchStateRule (trim, then lowercase), so a hide
    // rule and a colour rule agree about a state with stray whitespace.
    const strState = String(evalState).trim().toLowerCase();
    const strMatch = String(stateMatch).trim().toLowerCase();

    // An outage counts only when it is what the user asked for.
    if (isSensorOutage(strState) && !isSensorOutage(strMatch)) {
      return false;
    }

    isMet = operator === "!=" ? strState !== strMatch : strState === strMatch;
  }

  return invert ? !isMet : isMet;
}

/**
 * Whether a device draws a label line at all.
 *
 * Was `showName || (showState ?? kind === "sensor")` written out at each call
 * site, which stopped being the whole truth with issue #180: a device can now
 * have a label from its extra readings alone, both toggles off. The editor
 * offers the label's size and position off this, so getting it wrong hides the
 * controls for a label that is on screen.
 *
 * Deliberately *not* "would `itemBadgeLabel` return something": that depends
 * on live state, and a control that vanishes when a sensor drops out is worse
 * than one that is occasionally offered for an empty line.
 */
export function itemHasLabel(item: {
  kind: ItemKind;
  showName?: boolean;
  showState?: boolean;
  secondaryEntity?: string;
  secondaryAttribute?: string;
  readings?: ItemReading[];
}): boolean {
  if (item.showName) return true;
  if (item.showState ?? item.kind === "sensor") return true;
  // Only the readings that actually print count: a device whose every extra
  // entity is bound for the badge alone draws no label, and should not be
  // offered a label's size and position.
  return itemReadings(item).some((r) => r.showState !== false && (r.entity || r.attribute));
}

/**
 * Where a device's label sits (issue #180), resolving anything unrecognised to
 * the historic `below`.
 *
 * Checked rather than trusted for the same reason {@link pressEffectOf} is: the
 * value becomes a class name, so a hand-edited typo would otherwise land as
 * `label-blow`, match no rule, and leave the label in whatever position the
 * base stylesheet happens to give it.
 */
export function labelPositionOf(item: { labelPosition?: LabelPosition }): LabelPosition {
  const v = item.labelPosition;
  return v === "left" || v === "right" || v === "above" || v === "auto" ? v : "below";
}

/**
 * The label the **editor canvas** puts under a device (issue #135), and whether
 * it is the card's own (`live`) or an editor-only stand-in.
 *
 * The canvas used to draw `name || entity || kind` always, so a device read
 * `light.kitchen` here and `21.5 °C` on the card, and turning "Show state" on
 * changed nothing you could see without leaving the editor. So it draws the
 * card's line whenever the card draws one.
 *
 * When the card draws nothing — both label toggles off — the canvas still needs
 * something, or a plan of unnamed devices becomes a field of identical circles
 * with nothing to tell them apart while dragging. That stand-in is rendered
 * dimmed, the same way a `hideWhenInactive` device is faded: the signal is
 * "this is a note to you, the card will not draw it".
 *
 * Lives here rather than in the editor so the rule is pinned by a test —
 * `editor.ts` has no render-test harness.
 */
export function editorItemLabel(
  hass: RenderHass | undefined,
  item: Parameters<typeof itemBadgeLabel>[1] & { kind: ItemKind },
): { text: string; live: boolean } {
  const card = itemBadgeLabel(hass, item);
  if (card) return { text: card, live: true };
  return { text: item.name || item.entity || item.kind, live: false };
}

/**
 * Clamp a config `labelSize` to the editor's 8–40 px range at the render
 * sink. The editor already clamps, but a hand-edited / imported config
 * bypasses it — and this value lands in an inline `style` attribute.
 * Coercion goes through {@link cssNumber} (the shared style-sink guard from
 * #65), so a string like `"20px;color:red"` becomes the default, never
 * markup; this adds only the range clamp on top.
 */
export function itemLabelSize(v: unknown): number {
  return Math.min(40, Math.max(8, cssNumber(v, DEFAULT_LABEL_SIZE)));
}
/**
 * Resolves the label color for an item, respecting disableLabelColor,
 * useCustomLabelColor, and any custom color set.
 */
export function itemLabelColor(
  item: { disableLabelColor?: boolean; useCustomLabelColor?: boolean; labelCustomColor?: string },
  stateColor: string | undefined
): string | undefined {
  if (!item.disableLabelColor) return stateColor;
  if (!item.useCustomLabelColor) return undefined;
  return cssColor(item.labelCustomColor) ?? undefined;
}

/** Clamp a config area `labelSize` to the same 8–40 range item labels use. */
export function areaLabelSize(v: unknown): number {
  return Math.min(40, Math.max(8, cssNumber(v, DEFAULT_AREA_LABEL_SIZE)));
}

/**
 * Clamp a config wall `thickness` to the skin-safe range at the render sink:
 * at least 2 units, and never past {@link MAX_SKIN_WALL_WIDTH} — the same
 * ceiling a skin's `--fp-skin-wall-width` observes, and for the same reason
 * (see that constant's comment): a wall wider than the doorway mask's cut
 * would not be fully cleared by its own door or window. The editor's slider
 * already stays inside this range; this guards a hand-edited or imported
 * config that doesn't. Falls back to {@link WALL_THICKNESS} for anything
 * unset or unreadable, via `cssNumber`'s shared style-sink guard.
 */
export function wallThickness(v: unknown): number {
  return Math.min(MAX_SKIN_WALL_WIDTH, Math.max(2, cssNumber(v, WALL_THICKNESS)));
}

/**
 * The `stroke-width` declaration for a wall, or `""` to leave it to the
 * skin. A skin sets `--fp-skin-wall-width` on `.wall` (issue #122), and a
 * CSS declaration always beats an SVG presentation attribute — so writing
 * `stroke-width=` directly on the element, the pre-skins approach, has no
 * effect any more. Same fix {@link areaLabelFontSize} used for `.area-label`:
 * write the value inline only when it says something the skin doesn't, so an
 * untouched wall keeps following the skin and an explicit thickness
 * overrides it.
 */
export function wallStrokeStyle(thickness: unknown, kind?: WallKind): string {
  if (thickness === undefined) return "";
  const weight = wallThickness(thickness);
  return kind === "railing"
    ? `stroke-width:${Math.round(weight * RAILING_WEIGHT * 100) / 100};`
    : `stroke-width:${weight};`;
}

/** Shared divider style for rectangle room side walls. */
export function dividerStrokeStyle(): string {
  return "stroke-width:2; stroke-dasharray:2 12; opacity:0.7;";
}

/**
 * A railing's stroke as a share of the wall weight it would otherwise have
 * (issue #182) — thin enough to read as a barrier rather than structure next
 * to the walls around it. The card's and the editor's `.wall.railing` rule
 * applies the same share to a skin's weight.
 */
export const RAILING_WEIGHT = 0.4;

/** Whether a wall is a railing rather than a full-height wall (issue #182). */
export function isRailing(w: Pick<Wall, "kind">): boolean {
  return w.kind === "railing";
}

const blockingWallsMemo = new WeakMap<readonly Wall[], Wall[]>();

/**
 * The walls that stand in the way of light and seal off space: all of them but
 * the railings (issue #182).
 *
 * Hands back the **same array** when there are no railings, and the same
 * filtered array for the same input after that. Both matter: the dead-space
 * cache and `wallsLightPassesThrough`'s callers key on array identity, and this
 * runs on every state change the card takes.
 */
export function wallsThatBlock(walls: readonly Wall[]): Wall[] {
  if (!walls.some(isRailing)) return walls as Wall[];
  let hit = blockingWallsMemo.get(walls);
  if (!hit) {
    hit = walls.filter((w) => !isRailing(w));
    blockingWallsMemo.set(walls, hit);
  }
  return hit;
}

// ---- overlay scaling --------------------------------------------------------
//
// The card draws in two layers. The SVG is a viewBox scaled to the stage, so
// walls and furniture are resolution-independent. The overlay on top is HTML —
// it has to be, so badges stay upright under rotation and take pointer events —
// and its measures were plain screen pixels. The two only agree when the card
// renders at roughly its canvas size; at half that, every badge and label is
// twice the size the drawing expects and rooms fill up with colliding text.
//
// `overlayScale: plan` expresses those measures in canvas units instead. The
// plan box becomes a query container and `--fp-u` (declared on the overlay
// inside it, see the card's stylesheet) is one canvas unit as a length, so
// `calc(14 * var(--fp-u))` is 14 canvas units however large the card ends up.

/**
 * Coerce a config `overlayScale`. An **absent** value means `fixed`, which is
 * how every plan drawn before the option existed was laid out.
 *
 * Canvas units are the better default and new plans get them — but they get
 * them *written down* ({@link FloorplanCard.getStubConfig}), not inferred from
 * silence. 1.5.0 changed this function's answer for the missing key instead,
 * and that is not a default for new plans: it is a restyle of every plan in
 * the field, applied on upgrade with nothing on screen to say so. It landed
 * hardest where nobody could have opted out — the editor wrote no key at all
 * for `fixed`, being the default at the time, so *choosing* the old behaviour
 * and never touching the setting left identical YAML, and both flipped
 * together. Badges came out at a third of their size on a card narrower than
 * its canvas, and the number in the editor no longer matched the drawing
 * (issue #192).
 *
 * The rule that follows, and the reason {@link projectDisplayForm} now records
 * whichever value is chosen rather than omitting the default: **a config says
 * what it renders as.** A stored `overlayScale` is immune to whatever this
 * function is ever made to answer for silence.
 */
export function normalizeOverlayScale(v: unknown): OverlayScale {
  return v === "plan" ? "plan" : "fixed";
}

/** Largest supported minimum card width, shared with the editor. */
export const MAX_OVERLAY_MIN_WIDTH = 4000;

/** Zero, empty and invalid settings leave overlay scaling unrestricted. */
export function normalizeOverlayMinWidth(v: unknown): number | undefined {
  if (typeof v !== "number" && typeof v !== "string") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_OVERLAY_MIN_WIDTH) : undefined;
}

/**
 * A CSS length for one overlay measure: screen px under `fixed`, canvas units
 * under `plan`. `units` is already coerced by the caller (cssNumber and the
 * per-measure clamps), which is what makes this safe to drop into an inline
 * `style` — it interpolates a number, never a config string.
 *
 * The `1px` fallback only matters if a caller ever renders outside `.items`,
 * where `--fp-u` is undefined: without it the whole property is invalid at
 * computed-value time and the measure silently inherits. A wrong-but-visible
 * size is the better failure.
 */
export function overlayLength(units: number, scale: OverlayScale): string {
  return scale === "plan" ? `calc(${units} * var(--fp-u, 1px))` : `${units}px`;
}

/**
 * The `font-size` declaration for a room name, or `""` to leave it to the
 * stylesheet.
 *
 * Room names are the one overlay measure with no config option before
 * `overlayScale` landed, so `card-mod` on `.area-label` was the only way to
 * resize them — and an inline style beats any non-`!important` rule. So the
 * size is written inline only when it says something the stylesheet cannot:
 * canvas units under `plan`, or an explicit `labelSize`. An untouched card
 * keeps its rule, and the override that worked before keeps working.
 */
export function areaLabelFontSize(labelSize: unknown, scale: OverlayScale): string {
  if (scale !== "plan" && labelSize === undefined) return "";
  return `font-size:${overlayLength(areaLabelSize(labelSize), scale)};`;
}

/** Default mdi icon per item kind, used when neither config nor entity supplies one. */
export function defaultIcon(kind: ItemKind): string {
  switch (kind) {
    case "light":
      return "mdi:lightbulb";
    case "switch":
      return "mdi:toggle-switch";
    case "sensor":
      return "mdi:gauge";
    case "binary_sensor":
      return "mdi:radiobox-marked";
    case "climate":
      return "mdi:thermostat";
    case "cover":
      return "mdi:window-shutter";
    case "media_player":
      return "mdi:television";
    case "fan":
      return "mdi:fan";
    case "camera":
      return "mdi:cctv";
    case "lock":
      return "mdi:lock";
    case "humidifier":
      return "mdi:air-humidifier";
    case "vacuum":
      return "mdi:robot-vacuum";
    default:
      return "mdi:circle";
  }
}

/**
 * State-aware icons for domains that carry their meaning in the domain rather
 * than in a device class. A `media_player` has no device class, so without this
 * a television and a doorbell both render `mdi:circle`.
 */
const DOMAIN_STATE_ICONS: Record<string, { on: string; off: string }> = {
  media_player: { on: "mdi:television-play", off: "mdi:television-off" },
  fan: { on: "mdi:fan", off: "mdi:fan-off" },
  lock: { on: "mdi:lock-open-variant", off: "mdi:lock" },
  camera: { on: "mdi:cctv", off: "mdi:cctv-off" },
  humidifier: { on: "mdi:air-humidifier", off: "mdi:air-humidifier-off" },
  vacuum: { on: "mdi:robot-vacuum", off: "mdi:robot-vacuum-variant" },
};

/**
 * Two media_player states differ from its plain on/off pair above (issue
 * #206 follow-up): "paused" is on but not mid-playback, and "idle" is on
 * with nothing loaded at all. mdi:television-play used to claim both, which
 * reads as "playing" for a device doing neither.
 */
const MEDIA_PLAYER_STATE_ICONS: Record<string, string> = {
  paused: "mdi:television-pause",
  idle: "mdi:television",
};

/**
 * A climate entity's icon per HVAC mode (issue #206) — its state carries the
 * mode directly, unlike the on/off domains {@link DOMAIN_STATE_ICONS} covers,
 * so a single on/off pair cannot say "cool" from "heat". Every mode HA's own
 * climate.HVACMode enum defines.
 */
const CLIMATE_MODE_ICONS: Record<string, string> = {
  off: "mdi:power",
  heat: "mdi:fire",
  cool: "mdi:snowflake",
  heat_cool: "mdi:sun-snowflake-variant",
  auto: "mdi:thermostat-auto",
  dry: "mdi:water-percent",
  fan_only: "mdi:fan",
};

/**
 * A weather entity's icon per condition (issue #206) — again a state that
 * carries more than on/off, and one this card had no mapping for at all: a
 * weather item drew the bare `defaultIcon` fallback (a plain circle)
 * whatever the sky was doing. Every condition HA's own weather integrations
 * report (`ATTR_CONDITION_*`).
 */
const WEATHER_CONDITION_ICONS: Record<string, string> = {
  "clear-night": "mdi:weather-night",
  cloudy: "mdi:weather-cloudy",
  exceptional: "mdi:alert-circle-outline",
  fog: "mdi:weather-fog",
  hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy",
  partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring",
  rainy: "mdi:weather-rainy",
  snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy",
  sunny: "mdi:weather-sunny",
  windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};

/**
 * State-aware icons per `binary_sensor` device class ("show as" in the HA UI),
 * mirroring Home Assistant's own device-class icon set. `on` is the
 * device-class's active state (open / detected / unlocked / …).
 */
const BINARY_SENSOR_CLASS_ICONS: Record<string, { on: string; off: string }> = {
  battery: { on: "mdi:battery-alert", off: "mdi:battery" },
  battery_charging: { on: "mdi:battery-charging", off: "mdi:battery" },
  carbon_monoxide: { on: "mdi:smoke-detector-alert", off: "mdi:smoke-detector" },
  cold: { on: "mdi:snowflake", off: "mdi:thermometer" },
  connectivity: { on: "mdi:check-network-outline", off: "mdi:close-network-outline" },
  door: { on: "mdi:door-open", off: "mdi:door-closed" },
  garage_door: { on: "mdi:garage-open", off: "mdi:garage" },
  gas: { on: "mdi:alert-circle", off: "mdi:check-circle" },
  heat: { on: "mdi:fire", off: "mdi:thermometer" },
  light: { on: "mdi:brightness-7", off: "mdi:brightness-5" },
  lock: { on: "mdi:lock-open", off: "mdi:lock" },
  moisture: { on: "mdi:water", off: "mdi:water-off" },
  motion: { on: "mdi:motion-sensor", off: "mdi:motion-sensor-off" },
  occupancy: { on: "mdi:home", off: "mdi:home-outline" },
  opening: { on: "mdi:square-outline", off: "mdi:square" },
  plug: { on: "mdi:power-plug", off: "mdi:power-plug-off" },
  power: { on: "mdi:power-plug", off: "mdi:power-plug-off" },
  presence: { on: "mdi:home", off: "mdi:home-outline" },
  problem: { on: "mdi:alert-circle", off: "mdi:check-circle" },
  running: { on: "mdi:play", off: "mdi:stop" },
  safety: { on: "mdi:alert-circle", off: "mdi:check-circle" },
  smoke: { on: "mdi:smoke-detector-variant-alert", off: "mdi:smoke-detector-variant" },
  sound: { on: "mdi:music-note", off: "mdi:music-note-off" },
  tamper: { on: "mdi:vibrate", off: "mdi:check-circle" },
  vibration: { on: "mdi:vibrate", off: "mdi:crop-portrait" },
  window: { on: "mdi:window-open", off: "mdi:window-closed" },
};

/** Icons per `sensor` device class (not state-dependent). */
const SENSOR_CLASS_ICONS: Record<string, string> = {
  temperature: "mdi:thermometer",
  humidity: "mdi:water-percent",
  battery: "mdi:battery",
  power: "mdi:flash",
  energy: "mdi:lightning-bolt",
  illuminance: "mdi:brightness-5",
  pressure: "mdi:gauge",
  carbon_dioxide: "mdi:molecule-co2",
  pm25: "mdi:air-filter",
  signal_strength: "mdi:wifi",
  voltage: "mdi:sine-wave",
  current: "mdi:current-ac",
};

/** State-aware icons per `cover` device class. */
const COVER_CLASS_ICONS: Record<string, { on: string; off: string }> = {
  garage: { on: "mdi:garage-open", off: "mdi:garage" },
  garage_door: { on: "mdi:garage-open", off: "mdi:garage" },
  door: { on: "mdi:door-open", off: "mdi:door-closed" },
  gate: { on: "mdi:gate-open", off: "mdi:gate" },
  window: { on: "mdi:window-open", off: "mdi:window-closed" },
  blind: { on: "mdi:blinds-open", off: "mdi:blinds" },
  shade: { on: "mdi:roller-shade", off: "mdi:roller-shade-closed" },
  shutter: { on: "mdi:window-shutter-open", off: "mdi:window-shutter" },
  curtain: { on: "mdi:curtains", off: "mdi:curtains-closed" },
  awning: { on: "mdi:awning-outline", off: "mdi:awning-outline" },
};

/** The generic on/off test: state is `on`, `open`, `home`, or `playing`. */
export function isEntityOn(state: string | undefined): boolean {
  return state === "on" || state === "open" || state === "home" || state === "playing";
}

/**
 * States that mean "this thing is doing something", for the domains that do not
 * say `on`.
 *
 * A lock is `locked` / `unlocked`; a vacuum is `docked` / `cleaning`; a camera is
 * `idle` / `recording`. None of them ever reads `on`, so the generic on/off test
 * calls every one of them off, forever — and their state-dependent icons
 * (`DOMAIN_STATE_ICONS`, above) can never show their active half.
 */
const ACTIVE_STATES: Record<string, ReadonlySet<string>> = {
  lock: new Set(["unlocked", "unlocking", "open", "opening"]),
  vacuum: new Set(["cleaning", "returning"]),
  camera: new Set(["recording", "streaming"]),
  // A climate entity's state *is* its HVAC mode (issue #206) — "cool",
  // "heat", "dry"… never the generic "on" the fallback test looks for, so
  // every mode but the literal "off" read as off forever: the active
  // highlight never lit, and a configured iconAnimation never played on a
  // unit that was very much running. Every mode HA's own climate.HVACMode
  // enum defines, off excluded.
  climate: new Set(["auto", "cool", "dry", "fan_only", "heat", "heat_cool"]),
  // Same trap, one domain over: a paused or idle player is still switched
  // on, just not mid-playback, and "playing" alone left everything else
  // reading as off. "standby" is the one state that means the device itself
  // dropped to low power, so it stays out.
  media_player: new Set(["on", "idle", "playing", "paused", "buffering"]),
};

/**
 * Whether an entity is in its active state, by the rules of its own domain.
 * Every domain not in {@link ACTIVE_STATES} falls back to the generic on/off
 * test, unchanged. An unavailable or unknown state is never active, whatever
 * the domain — a stale "unlocked" during a sensor dropout is worse than
 * showing locked.
 */
export function entityIsActive(entityId: string | undefined, state: string | undefined): boolean {
  if (!state || isSensorOutage(state)) return false;
  const domain = entityId?.split(".")[0] ?? "";
  const active = ACTIVE_STATES[domain];
  return active ? active.has(state) : isEntityOn(state);
}

/**
 * Domains whose icons move by default while active (issue #48), mirroring the
 * feel of HA's own Tile card: a running fan spins; playback and a working
 * vacuum breathe. Everything else stays still unless the config asks.
 */
const AUTO_ICON_ANIMATION: Record<string, "spin" | "pulse"> = {
  fan: "spin",
  media_player: "pulse",
  vacuum: "pulse",
};

/**
 * What `iconAnimation: "auto"` means for an entity — the animation its domain
 * plays by default, or undefined for the domains that stay still.
 *
 * Exported so the editor can *name* it (issue #127): its dropdown offers no
 * "auto" option, and instead shows a fan as "spinning" and a media player as
 * "pulsing" — the animation the card is already playing. Both sides therefore
 * read the domain defaults from this one table.
 */
export function domainIconAnimation(entity: string | undefined): "spin" | "pulse" | undefined {
  return AUTO_ICON_ANIMATION[entity?.split(".")[0] ?? ""];
}

/**
 * The `hvac_action` values that mean a climate entity is switched on but not
 * moving any air or heat right now — HA's own HVACAction enum, whose other
 * members (heating, cooling, drying, preheating, defrosting, fan) all
 * describe work in progress.
 */
const CLIMATE_IDLE_ACTIONS = new Set(["idle", "off"]);

/**
 * Whether a climate entity is doing something *right now*, as opposed to
 * merely being set to a mode (issue #235, @GhislainC). Its state is the mode
 * the user asked for — a thermostat sitting at temperature reads "cool" all
 * night — while `hvac_action` is what the hardware is doing about it, so a
 * unit that has reached its setpoint reports `cool` / `idle` together.
 *
 * An entity that reports no `hvac_action` at all is treated as working: the
 * attribute is optional in HA, and the alternative is to silently stop
 * animating every integration that omits it.
 */
function climateIsWorking(attributes: Record<string, unknown> | undefined): boolean {
  const action = attributes?.["hvac_action"];
  if (typeof action !== "string") return true;
  return !CLIMATE_IDLE_ACTIONS.has(action);
}

/**
 * Which animation an item's icon should play right now, or undefined for
 * none. Shared by card and editor. Never animates an inactive (or
 * unavailable) entity — including when the config forces "spin"/"pulse": a
 * spinning fan icon is a claim that the fan is running, so it obeys the same
 * fail-closed rule as the active highlight ({@link entityIsActive}).
 *
 * A climate entity extends that same claim one step further (issue #235): its
 * mode is a *setting*, not a fact about moving air, so an idle unit holding
 * "cool" animates nothing however `iconAnimation` is set. The badge still
 * lights — {@link entityIsActive} is untouched, so the AC still reads as on,
 * it just stops pretending to blow. Only the animation is gated, and only
 * when the entity actually reports `hvac_action`.
 *
 * A climate entity in `fan_only` spins regardless of `iconAnimation`
 * (issue #206 follow-up) — its own fan is what's actually running, the same
 * physical fact that makes a `fan` domain entity spin by default, just
 * decided from this entity's *state* rather than its domain. `none` still
 * wins over it: that is a decision to show no animation at all, not a
 * preference between spin and pulse for this one to override. It is gated by
 * `hvac_action` like every other mode: a fan that has stopped is not spinning
 * whatever the mode says.
 */
export function resolveIconAnimation(
  item: { entity?: string; iconAnimation?: IconAnimation },
  state: string | undefined,
  attributes?: Record<string, unknown>,
): "spin" | "pulse" | undefined {
  const mode = item.iconAnimation ?? "auto";
  if (mode === "none") return undefined;
  if (!entityIsActive(item.entity, state)) return undefined;
  if (item.entity?.split(".")[0] === "climate") {
    if (!climateIsWorking(attributes)) return undefined;
    if (state === "fan_only") return "spin";
  }
  if (mode === "spin" || mode === "pulse") return mode;
  return domainIconAnimation(item.entity);
}

/**
 * Device classes a ripple ring is offered for (issue #127). `motion` and
 * `occupancy` are HA's own binary-sensor classes for someone being there;
 * `presence` is the home/away one. `vibration` joins them (issue #202,
 * @GhislainC): a vibration sensor on a door reports the same thing a ring
 * says — something happened at this spot on the plan — so the ring is as true
 * of it as of a motion sensor.
 */
const RIPPLE_DEVICE_CLASSES = new Set(["motion", "occupancy", "presence", "vibration"]);

/**
 * Whether a device detects something happening where it sits, and so should be
 * offered the ripple ring (issue #127) — the same shape of gate as "Cast
 * light" on a `light`.
 *
 * A `device_tracker` or `person` qualifies on its domain alone; a
 * `binary_sensor` needs the device class to say so, which is what separates a
 * motion or vibration sensor from a door contact or a leak detector. A binary
 * sensor with no device class set therefore does not qualify: it could be
 * anything, and guessing from the entity id would ring doorbells and smoke
 * alarms.
 */
export function isRippleEntity(
  entity: string | undefined,
  deviceClass: string | undefined,
): boolean {
  const domain = entity?.split(".")[0];
  if (domain === "device_tracker" || domain === "person") return true;
  return domain === "binary_sensor" && !!deviceClass && RIPPLE_DEVICE_CLASSES.has(deviceClass);
}

/**
 * Icon implied by an entity's `device_class` — HA's "show as" setting (issue
 * #29). A `binary_sensor` shown as a Lock gets `mdi:lock` / `mdi:lock-open`,
 * matching what HA itself renders. Returns `undefined` when the domain /
 * device class has no mapping so callers can fall back to the kind default.
 * An explicit config `icon` or a per-entity `attributes.icon` still wins —
 * this only replaces the generic kind fallback.
 */
export function entityDefaultIcon(
  entityId: string,
  deviceClass: string | undefined,
  on: boolean,
  state?: string,
): string | undefined {
  const domain = entityId.split(".")[0];
  // Climate and weather carry more than on/off in their state (issue #206):
  // a climate's state is its HVAC mode, and a weather entity's is its
  // condition, so a single on/off pair — even a correct one — can only ever
  // say two things about a domain with five or fifteen. Checked ahead of
  // the plain on/off table below, and falling back to it (or, for weather,
  // to state === undefined too) covers a state this card doesn't recognise
  // rather than drawing nothing.
  if (domain === "climate")
    return CLIMATE_MODE_ICONS[state ?? ""] ?? (on ? "mdi:thermostat" : "mdi:power");
  if (domain === "weather") return WEATHER_CONDITION_ICONS[state ?? ""] ?? "mdi:weather-cloudy";
  // paused and idle are both "on" by entityIsActive's own rule (issue #206
  // follow-up) — correctly so — but the play glyph the on/off pair below
  // would give both reads as "playing" for a device doing neither. Checked
  // ahead of that pair; every other active state (playing, buffering, the
  // literal "on") still falls through to it.
  if (domain === "media_player" && state) {
    const stateIcon = MEDIA_PLAYER_STATE_ICONS[state];
    if (stateIcon) return stateIcon;
  }
  // These domains carry their meaning in the domain, not a device class, so the
  // device-class guard below would skip them entirely.
  const byDomain = DOMAIN_STATE_ICONS[domain];
  if (byDomain) return on ? byDomain.on : byDomain.off;

  if (!deviceClass) return undefined;
  if (domain === "binary_sensor") {
    const m = BINARY_SENSOR_CLASS_ICONS[deviceClass];
    return m ? (on ? m.on : m.off) : undefined;
  }
  if (domain === "sensor") return SENSOR_CLASS_ICONS[deviceClass];
  if (domain === "cover") {
    const m = COVER_CLASS_ICONS[deviceClass];
    return m ? (on ? m.on : m.off) : undefined;
  }
  return undefined;
}

/**
 * The value an item's rules are judged on: the chosen `attribute` when set
 * (issue #70), else the plain state. Shared by card and editor so the colour
 * and the icon can never be resolved from two different readings.
 */
export function itemRawValue(
  item: { entity?: string; attribute?: string },
  st: { state: string; attributes: Record<string, unknown> } | undefined,
): unknown {
  if (!st) return undefined;
  return item.attribute ? st.attributes?.[item.attribute] : st.state;
}

/**
 * Icon precedence shared by card and editor: matching state rule's icon →
 * config override → the user's entity-registry icon → entity's explicit icon →
 * device_class-implied icon ("show as") → the kind default. The on-state comes
 * from {@link entityIsActive}, so domains that never say "on" (lock/vacuum/camera)
 * reach their active icons here.
 *
 * A state rule's icon (issue #106) sits *above* the config `icon` for the same
 * reason its colour already beats `activeColor`: it is the more specific
 * statement about what this device looks like right now. It also undoes a trap
 * — setting a config `icon` used to return early here, freezing the glyph and
 * silently disabling every state-dependent icon below.
 *
 * The registry override lives at `hass.entities[id].icon` and never reaches
 * `attributes.icon`, so a user who set an icon in Settings → Entities sees it
 * everywhere in HA except here. HA's own `entityIcon()` prefers it over the
 * integration's icon; so must we. `registryIcon` is passed in because this helper
 * takes the state object, not `hass`.
 */
export function resolveItemIcon(
  item: {
    entity?: string;
    kind: ItemKind;
    icon?: string;
    attribute?: string;
    stateColor?: StateColorRule[];
  },
  st: { state: string; attributes: Record<string, unknown> } | undefined,
  registryIcon?: string,
): string {
  // Config strings, so the icon goes through the allowlist (#106): an
  // unusable value falls through to the next candidate rather than rendering
  // an empty box.
  const ruleIcon = cssIcon(matchStateRule(item.stateColor, itemRawValue(item, st))?.icon);
  if (ruleIcon) return ruleIcon;
  const configIcon = cssIcon(item.icon);
  if (configIcon) return configIcon;
  // No entity bound (issue #39: devices that exist physically but not in HA):
  // nothing to derive from, fall straight through to the kind default.
  if (!item.entity) return defaultIcon(item.kind);
  if (registryIcon) return registryIcon;
  const attrIcon = st?.attributes?.icon as string | undefined;
  if (attrIcon) return attrIcon;
  return (
    entityDefaultIcon(
      item.entity,
      st?.attributes?.device_class as string | undefined,
      entityIsActive(item.entity, st?.state),
      st?.state,
    ) ?? defaultIcon(item.kind)
  );
}

/**
 * Icon size for an item badge, shared by card and editor. ~62% of the badge,
 * nudged to the badge's parity so the flex-centering slack on each side is a
 * whole pixel — an 11px icon in an 18px badge sits on a half-pixel and the
 * glyph renders visibly off-center at small sizes (issue #39). The 34px
 * default badge still gets its familiar 22px icon.
 */
export function itemIconSize(badgeSize: number): number {
  const b = Math.round(badgeSize);
  let s = Math.round(b * 0.62);
  if (s % 2 !== b % 2) s += 1;
  return Math.max(2, s);
}

/**
 * What a device's badge holds, resolving {@link FloorItem.badgeContent} against
 * the `showIcon` boolean it replaced (issue #106). One function so the card,
 * the editor canvas and the form cannot drift on the migration rule: an
 * explicit `badgeContent` wins, else a legacy `showIcon: false` means "no
 * badge", else the icon as always.
 */
export function badgeContentOf(item: {
  badgeContent?: BadgeContent;
  showIcon?: boolean;
}): BadgeContent {
  const v = item.badgeContent;
  if (v === "icon" || v === "value" || v === "picture" || v === "none") return v;
  return item.showIcon === false ? "none" : "icon";
}

/** The range a `fill: true` badge reads against (issue #421): a percentage. */
export const DEFAULT_FILL_MIN = 0;
export const DEFAULT_FILL_MAX = 100;

/**
 * The range an item's badge fills over, or `undefined` when it does not fill
 * (issue #421). `true` is the percentage range; an object overrides either end.
 * A non-finite end falls back to its default rather than poisoning the maths.
 */
export function badgeFillRange(fill: boolean | BadgeFill | undefined): { min: number; max: number } | undefined {
  if (!fill) return undefined;
  const o = fill === true ? {} : fill;
  const min = typeof o.min === "number" && Number.isFinite(o.min) ? o.min : DEFAULT_FILL_MIN;
  const max = typeof o.max === "number" && Number.isFinite(o.max) ? o.max : DEFAULT_FILL_MAX;
  return { min, max };
}

/**
 * How full a device's icon is drawn, 0 to 1, or `undefined` for the plain icon
 * (issue #421). `raw` is {@link itemRawValue}, the reading the colour rules
 * already judge, so a drop that turns red above 70 % is also 70 % full.
 *
 * Anything that is not a number answers `undefined`: an offline sensor must
 * not be drawn as an empty one, which would say "0 %" where the truth is "no
 * reading". A range given the wrong way round (`min` above `max`) fills as the
 * reading falls, which is what a battery-style "remaining" sensor wants; equal
 * ends fill completely at or past them and not at all below.
 */
export function badgeFillFraction(
  item: { fill?: boolean | BadgeFill; badgeContent?: BadgeContent; showIcon?: boolean },
  raw: unknown,
): number | undefined {
  const range = badgeFillRange(item.fill);
  if (!range || badgeContentOf(item) !== "icon") return undefined;
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return undefined;
  const { min, max } = range;
  if (min === max) return n >= max ? 1 : 0;
  return Math.min(1, Math.max(0, (n - min) / (max - min)));
}

/**
 * How far down the icon box the fill's clip starts, as a percentage, for a
 * fraction from {@link badgeFillFraction}. Material Design icons are drawn on a
 * 24-unit grid inside a 2-unit margin, so the glyph spans 2–22 of the box, not
 * all of it: mapping onto that span puts 50 % at the glyph's middle rather
 * than a little low, and makes 0 % and 100 % look empty and full rather than
 * nearly so.
 */
export function badgeFillClipTop(fraction: number): number {
  const f = Math.min(1, Math.max(0, fraction));
  return Math.round(((2 + 20 * (1 - f)) / 24) * 10000) / 100;
}

/**
 * The glyph of a filling badge (issue #421), shared by the card and the editor
 * canvas so the preview cannot disagree with the plan: the icon twice, a dim
 * copy for the empty part and a full one clipped to the reading. Both take
 * the badge's ink, so every rule that recolours a badge carries the fill too.
 *
 * The icon size is set on each copy, not the wrapper: both stylesheets give
 * `ha-icon` its own `--mdc-icon-size`, which beats an inherited one. The
 * wrapper is pinned to the icon box so the clip's percentages are of the box.
 *
 * Only a pulse is passed on. A spin would turn the clip with the glyph and
 * pour the level round the badge, so a filling icon holds still instead.
 */
export function renderBadgeFill(
  icon: string,
  fraction: number,
  iconSize: string,
  anim: string | undefined,
): TemplateResult {
  const top = badgeFillClipTop(fraction);
  const pct = Math.round(fraction * 100);
  return html`<span
    class="badge-fill ${anim === "pulse" ? "anim-pulse" : ""}"
    data-fill=${pct}
    style="position:relative;display:inline-flex;width:${iconSize};height:${iconSize};line-height:0;"
  >
    <ha-icon icon=${icon} style="--mdc-icon-size:${iconSize};opacity:0.35;"></ha-icon>
    <ha-icon
      class="badge-fill-level"
      icon=${icon}
      style="--mdc-icon-size:${iconSize};position:absolute;inset:0;clip-path:inset(${top}% 0 0 0);"
    ></ha-icon>
  </span>`;
}

/**
 * The image a `badgeContent: "picture"` badge draws (issue #420), or
 * `undefined` for "draw the icon instead". One function so the card and the
 * editor canvas agree on when a face replaces the glyph.
 *
 * The item's own {@link FloorItem.picture} wins, else the entity's
 * `entity_picture` — a person's profile photo, but also a media player's
 * artwork or a camera still, so this is not limited to presence domains.
 *
 * An offline device gets its icon back even if it has a picture: the offline
 * marking (issue #162) says "we have no reading", and a smiling face would
 * say the opposite. That covers an entity gone from `hass` too.
 *
 * `entity_picture` is usually a bare path (`/api/image/serve/…`), so paths are
 * passed through `hassUrl` when the frontend provides one, exactly as HA's own
 * badges do. Inside a dashboard that is the same origin anyway; the raw path
 * is the fallback.
 */
export function badgePictureOf(
  item: { badgeContent?: BadgeContent; showIcon?: boolean; entity?: string; picture?: string },
  st: { state: string; attributes?: Record<string, unknown> } | undefined,
  hassUrl?: (path: string) => string,
): string | undefined {
  if (badgeContentOf(item) !== "picture") return undefined;
  if (itemIsOffline(item, st?.state)) return undefined;
  const own = typeof item.picture === "string" ? item.picture.trim() : "";
  const attr = st?.attributes?.entity_picture;
  const url = own || (typeof attr === "string" ? attr.trim() : "");
  if (!url) return undefined;
  return hassUrl && url.startsWith("/") && !url.startsWith("//") ? hassUrl(url) : url;
}

/**
 * Which press effect a plan uses (issue #134), resolving anything unrecognised
 * to the default rather than to nothing.
 *
 * The value becomes a class name, so an unchecked string would land as
 * `press-whatever`, match no rule, and silently mean "no feedback" — a
 * hand-edited typo would look like the feature was never implemented.
 */
export function pressEffectOf(c: { pressEffect?: PressEffect }): PressEffect {
  const v = c.pressEffect;
  return v === "scale" || v === "ripple" || v === "flash" || v === "none"
    ? v
    : DEFAULT_PRESS_EFFECT;
}

/**
 * Which floor a piece of furniture's click leads to (issues #121, #327), or
 * `undefined` when it leads nowhere.
 *
 * `floors` is bottom-to-top, so `up` is the next entry and `down` the
 * previous. Nothing at that end of the list means no target, and the card
 * draws the piece as ordinary furniture: a staircase on the top floor is still
 * a staircase, but it is not a button, because a button that does nothing is
 * worse than no button.
 *
 * Deliberately not wrapping. A plan's floors are a building, and the top of a
 * building is not above the basement — a stair click that teleported you from
 * the loft to the cellar would be a bug report, not a feature.
 * Direct destinations may skip floors. Main follows the configured default,
 * and an explicit id survives renaming or reordering the floors.
 */
export function furnitureFloorTarget(
  f: Pick<Furniture, "goToFloor">,
  floors: readonly { id: string }[],
  activeFloorId: string | undefined,
  defaultFloor?: string,
): string | undefined {
  const i = floors.findIndex((x) => x.id === activeFloorId);
  if (i < 0) return undefined;
  const target = f.goToFloor;
  let next: { id: string } | undefined;
  if (target && typeof target === "object") {
    next = floors.find((x) => x.id === target.floor);
  } else {
    switch (target) {
      case "up": next = floors[i + 1]; break;
      case "down": next = floors[i - 1]; break;
      case "top": next = floors[floors.length - 1]; break;
      case "bottom": next = floors[0]; break;
      case "main": next = floors.find((x) => x.id === defaultFloor) ?? floors[0]; break;
    }
  }
  return next && next.id !== activeFloorId ? next.id : undefined;
}

/**
 * The floor a `?floor=` URL value names: by id, else by `haFloor`, which reads
 * better in a link than a generated id.
 */
export function floorFromUrl(
  floors: readonly { id: string; haFloor?: string }[],
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  return (floors.find((f) => f.id === value) ?? floors.find((f) => f.haFloor === value))?.id;
}

/**
 * Which offline treatment a plan uses (issue #162), resolving anything
 * unrecognised to the default — the value becomes a class name, exactly as
 * {@link pressEffectOf}'s does, so an unchecked string would silently mean
 * "no treatment".
 */
export function offlineStyleOf(c: { offlineStyle?: OfflineStyle }): OfflineStyle {
  const v = c.offlineStyle;
  return v === "dim" || v === "strike" || v === "none" ? v : DEFAULT_OFFLINE_STYLE;
}

/**
 * Whether a device's entity has dropped out (issue #162) — the reporter's
 * "offline" ceiling light. Three things count, because on the plan they are
 * the same thing:
 *
 * - `unavailable` — the integration says the device is not answering;
 * - `unknown` — it is answering but has no reading, which is Home Assistant's
 *   other half of the same story (`isSensorOutage`, and the rule every other
 *   fail-closed reader in this file already follows);
 * - **no state at all** — the entity id is not in `hass`. Renamed, deleted, or
 *   from an integration that failed to load. Today that draws a perfectly
 *   ordinary "off" badge for something that does not exist.
 *
 * A device with no entity bound at all is *not* offline: those are the plain
 * markers issue #39 added, and there is nothing about them to be wrong.
 *
 * The caller passes the state string it already looked up, so this stays pure
 * and the card does not resolve the same entity twice. A card with no `hass`
 * yet must not call this — before the first state arrives everything would
 * read as offline, and the plan would flash grey on load.
 */
export function itemIsOffline(item: { entity?: string }, state: string | undefined): boolean {
  if (!item.entity) return false;
  return state === undefined || isSensorOutage(state);
}

/**
 * The reading a domain shows in its badge when the config does not name one,
 * with the compact unit that goes with it (issue #106). A thermostat's *state*
 * is its mode — "heat" — so without this the one device the issue was opened
 * about would have no number to show.
 *
 * The unit is spelled out here rather than read from the entity: `climate` has
 * no `unit_of_measurement` attribute at all (HA carries the temperature unit on
 * the system config), so there is nothing to read.
 */
const DOMAIN_BADGE_READING: Record<string, { attribute: string; unit: string }> = {
  climate: { attribute: "current_temperature", unit: "°" },
  water_heater: { attribute: "current_temperature", unit: "°" },
  humidifier: { attribute: "current_humidity", unit: "%" },
};

/**
 * Attributes the badge cannot print as the number on the wire, keyed by the
 * domain of the entity being read. A light's `brightness` is 0-255, and HA's
 * own attribute formatter, the one a label reads through, words it as
 * `Math.round((value / 255) * 100)` with a `%`. The badge deliberately skips
 * that formatter ({@link badgeValue}: display precision and full units do not
 * fit in a circle), so it has to apply the conversion itself: the same reading
 * must not read "50%" in a label and "128" in a badge (issue #359).
 *
 * Entries are conversions HA itself defines for that domain's attribute,
 * nothing invented here, but the table covers only what has been added so
 * far, not every conversion HA defines. A `brightness` reading off any other
 * domain stays raw.
 */
const DOMAIN_ATTRIBUTE_BADGE_TEXT: Record<string, Record<string, (n: number) => string>> = {
  light: {
    brightness: (n) => `${Math.round((n / 255) * 100)}%`,
  },
};

/**
 * One attribute's badge text under its own domain's conversion, or undefined
 * when the attribute has none and the number is printed as it stands.
 */
function attributeBadgeText(entity: string, attribute: string, n: number): string | undefined {
  return DOMAIN_ATTRIBUTE_BADGE_TEXT[entity.split(".")[0]]?.[attribute]?.(n);
}

/** A finite number from a state/attribute value, or undefined. Booleans and blanks are not readings. */
function numericReading(raw: unknown): number | undefined {
  if (raw == null || typeof raw === "boolean") return undefined;
  if (typeof raw === "string" && raw.trim() === "") return undefined;
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * A unit short enough to sit inside a 34px circle, or "" to drop it. Degrees
 * collapse to `°` (the C/F is not in doubt on your own floorplan) and
 * concentrations lose their unit entirely — CO₂ reads `780`, because `780ppm`
 * does not fit and the number alone is what people recognise. Anything longer
 * than three characters is dropped rather than shrinking the number to fit.
 */
function compactUnit(unit: unknown): string {
  if (typeof unit !== "string") return "";
  const u = unit.trim();
  if (u === "°C" || u === "°F" || u === "K") return "°";
  if (u === "ppm" || u === "ppb") return "";
  return u.length <= 3 ? u : "";
}

/** Round for the badge: whole numbers, keeping one decimal only where it carries meaning. */
function compactNumber(n: number): string {
  return Math.abs(n) < 10 && !Number.isInteger(n) ? n.toFixed(1) : String(Math.round(n));
}

/**
 * Fold a big reading into the next unit up, so a plug reads `1.2kW` instead of
 * `1240W`. Four digits and a unit letter is the widest thing a badge ever has
 * to hold, and power sensors report watts, so this is the common case rather
 * than an exotic one. Only W→kW: it is the pair this card actually meets, and
 * a general unit-prefix engine would be guessing at units it has never seen.
 */
function scaleUnit(n: number, unit: string): { n: number; unit: string } {
  if (unit === "W" && Math.abs(n) >= 1000) return { n: n / 1000, unit: "kW" };
  return { n, unit };
}

/**
 * The most decimals a badge prints. Three already makes `18.375°` a five-digit
 * reading, the widest a default badge holds legibly; a registry precision past
 * this is capped rather than shrinking the number into a smudge.
 */
const MAX_BADGE_DECIMALS = 3;

/**
 * How many decimals {@link FloorItem.badgeDecimals} asks for (issue #452):
 * a whole number 0..3, `"auto"`, or undefined for "round as always". Anything
 * else — a string "1" from hand-written YAML, 1.5, a negative — counts as
 * unset, so a typo leaves the badge as it was rather than doing something odd.
 * Exported so the editor's dropdown opens on the same reading of it.
 */
export function badgeDecimalsOf(v: unknown): number | "auto" | undefined {
  if (v === "auto") return "auto";
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_BADGE_DECIMALS ? v : undefined;
}

/**
 * The entity's display precision as the registry exposes it, capped for the
 * badge, or undefined when HA has none for it (the user never set one and the
 * integration suggests none).
 */
function registryPrecision(hass: RenderHass, entity: string): number | undefined {
  const p = hass.entities?.[entity]?.display_precision;
  return typeof p === "number" && Number.isInteger(p) && p >= 0 ? Math.min(p, MAX_BADGE_DECIMALS) : undefined;
}

/**
 * A badge number to `decimals` places, or rounded the default way when that is
 * undefined. `toFixed` keeps trailing zeros, so a forced one decimal reads
 * `18.0°` — the same as HA shows a 0.1-precision sensor at 18. A reading that
 * rounds to zero loses its sign: `-0.0°` is not a temperature anyone has.
 */
function badgeNumber(n: number, decimals: number | undefined): string {
  if (decimals === undefined) return compactNumber(n);
  const s = n.toFixed(decimals);
  return Number(s) === 0 ? (0).toFixed(decimals) : s;
}

/**
 * A reading and its own unit, compacted and scaled for the badge.
 *
 * `decimals` is the forced count, applied to the number as shown (after W→kW);
 * `precision` is the entity's registry display precision, which describes the
 * number in the entity's *own* unit — so it is used only when no scaling
 * happened: a 0-precision watt sensor at 1240 W would otherwise read `1kW`,
 * losing what the default `1.2kW` shows.
 */
function formatReading(
  n: number,
  rawUnit: unknown,
  decimals?: number,
  precision?: number,
): string {
  const unit = compactUnit(rawUnit);
  const scaled = scaleUnit(n, unit);
  const places = decimals ?? (scaled.unit === unit ? precision : undefined);
  return badgeNumber(scaled.n, places) + scaled.unit;
}

/**
 * The number to draw inside a device's badge (issue #106), or undefined when
 * the device has no numeric reading — in which case the badge keeps its icon,
 * so turning this on can never leave an empty circle.
 *
 * Candidates are tried in order and the first *numeric* one wins:
 *
 * 1. the configured `attribute`;
 * 2. the domain's default reading ({@link DOMAIN_BADGE_READING});
 * 3. the entity's state;
 * 4. the secondary entity's reading — which is what makes a smart plug work: a
 *    `switch` item with `secondaryEntity: sensor.plug_power` shows `1.2kW` and
 *    still toggles the switch on tap.
 *
 * The numeric gate at every step is what makes step 1 safe to put first. The
 * thermostat in the issue is coloured by `attribute: hvac_action`, whose value
 * is "heating" — text, so it falls through and the badge still shows the
 * temperature. Colouring by one reading and displaying another needs no extra
 * config because of this.
 *
 * Deliberately *not* routed through `hass.formatEntityState`: that applies the
 * user's display precision and the full unit ("21.5 °C"), which is exactly what
 * does not fit in a badge. This is the one place reading `state` raw is correct.
 * The precision alone can be asked for with {@link FloorItem.badgeDecimals}
 * (issue #452), which keeps the compact unit: `18.4°`, not `18.4 °C`.
 */
export function badgeValue(
  hass: RenderHass | undefined,
  item: BadgeReadingItem,
): string | undefined {
  return badgeReading(hass, item)?.text;
}

/** The shape {@link badgeReading} needs off a {@link FloorItem}. */
export interface BadgeReadingItem {
  entity?: string;
  attribute?: string;
  secondaryEntity?: string;
  secondaryAttribute?: string;
  readings?: ItemReading[];
  badgeEntity?: BadgeEntity;
  badgeDecimals?: BadgeDecimals;
}

/** What a badge is showing, and which of the device's readings it came from. */
export interface BadgeReading {
  text: string;
  /** `"primary"`, or the index into {@link itemReadings} that supplied it. */
  source: "primary" | number;
}

/**
 * Which reading {@link FloorItem.badgeEntity} points at, as an index into
 * {@link itemReadings} — or `"primary"` for the device's own entity, or
 * `undefined` for "work it out".
 *
 * One place translates the stored value, so the historic `"secondary"` (index
 * 0, from when a device had exactly two entities) and a modern index arrive at
 * the same answer and the card and the editor cannot disagree about it. An
 * index past the end of the pool resolves to nothing rather than silently
 * sliding to another reading — a config that names a reading which no longer
 * exists should show its icon, not a number off some other sensor.
 */
export function badgeEntityIndex(v: BadgeEntity | undefined): "primary" | number | undefined {
  if (v === "primary") return "primary";
  if (v === "secondary") return 0;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined;
}

/**
 * {@link badgeValue}, plus **which entity it read** (issue #136).
 *
 * The editor needs the source, not just the text: its "Badge reads" dropdown
 * has to open on the entity the badge is actually showing. Defaulting that
 * dropdown to "primary" would state the opposite of what is on screen for a
 * plug whose reading arrives through the fallback below — and the first
 * unrelated edit would save that as fact and drop the reading to an icon.
 *
 * So this is the one resolution and {@link badgeValue} is a wrapper over it,
 * the same shape as {@link matchStateRule} / {@link resolveStateColor} in this
 * file and for the same reason: two copies of a precedence chain are two
 * chances for the badge and the form to disagree about it.
 */
export function badgeReading(
  hass: RenderHass | undefined,
  item: BadgeReadingItem,
): BadgeReading | undefined {
  if (!hass || !item.entity) return undefined;

  // The other readings, resolved from the same pool the label line uses
  // ({@link itemReadings}), so the badge and the label can never disagree
  // about which entity a reading comes from.
  const readings = itemReadings(item);

  // Decimals (issue #452). A number applies to every reading alike; "auto"
  // asks the entity registry, which describes an entity's *state* only, so
  // attribute readings — the domain default among them — keep today's
  // rounding under it. Unset is today's rounding everywhere.
  const setting = badgeDecimalsOf(item.badgeDecimals);
  const forced = typeof setting === "number" ? setting : undefined;
  const precisionOf = (entity: string): number | undefined =>
    setting === "auto" ? registryPrecision(hass, entity) : undefined;

  const primary = (): string | undefined => {
    const st = hass.states[item.entity as string];
    const attrs = st?.attributes as Record<string, unknown> | undefined;
    const entity = item.entity as string;
    const reading = DOMAIN_BADGE_READING[entity.split(".")[0]];
    if (item.attribute) {
      const n = numericReading(attrs?.[item.attribute]);
      // A unit only when we know it belongs to *this* attribute:
      // `unit_of_measurement` describes the state, not an arbitrary attribute,
      // so borrowing it here would label a battery percentage "°C".
      if (n !== undefined) {
        // A domain-worded attribute (a light's brightness) brings its own
        // text, unit included; only the rest borrow a unit from the table.
        const worded = attributeBadgeText(entity, item.attribute, n);
        if (worded !== undefined) return worded;
        return badgeNumber(n, forced) + (item.attribute === reading?.attribute ? reading.unit : "");
      }
    }
    if (reading) {
      const n = numericReading(attrs?.[reading.attribute]);
      if (n !== undefined) return badgeNumber(n, forced) + reading.unit;
    }
    const own = numericReading(st?.state);
    return own === undefined
      ? undefined
      : formatReading(own, attrs?.unit_of_measurement, forced, precisionOf(entity));
  };

  /** The numeric value of one reading in the pool, or undefined. */
  const readingAt = (i: number): string | undefined => {
    const r = readings[i];
    if (!r) return undefined;
    const entity = r.entity || (r.attribute ? item.entity : undefined);
    if (!entity) return undefined;
    const st = hass.states[entity];
    const attrs = st?.attributes as Record<string, unknown> | undefined;
    if (r.attribute) {
      const n = numericReading(attrs?.[r.attribute]);
      if (n === undefined) return undefined;
      // Same domain wording as the configured attribute above, so a brightness
      // reading in the pool (the issue's config) reads percent too.
      return attributeBadgeText(entity, r.attribute, n) ?? badgeNumber(n, forced);
    }
    const n = numericReading(st?.state);
    return n === undefined
      ? undefined
      : formatReading(n, attrs?.unit_of_measurement, forced, precisionOf(entity));
  };

  // An explicit choice reads that entity and stops. Falling through to another
  // would quietly show a different device than the one asked for; no number at
  // all is honest, and the badge draws its icon instead.
  const chosen = badgeEntityIndex(item.badgeEntity);
  if (chosen === "primary") {
    const text = primary();
    return text === undefined ? undefined : { text, source: "primary" };
  }
  if (typeof chosen === "number") {
    const text = readingAt(chosen);
    return text === undefined ? undefined : { text, source: chosen };
  }

  // Nothing chosen: the first candidate with a number wins, the device's own
  // entity first. A plug that reads "on" falls through to its power sensor
  // without anything being configured.
  const own = primary();
  if (own !== undefined) return { text: own, source: "primary" };
  for (let i = 0; i < readings.length; i++) {
    const text = readingAt(i);
    if (text !== undefined) return { text, source: i };
  }
  return undefined;
}

/**
 * Advance width per character, in units of font-size, for the badge's 600-weight
 * face. Measured off the rendered card rather than guessed, and rounded *up* at
 * every entry so the estimate errs wide and the text never overflows the circle.
 *
 * Character width is what matters here, not character count: `45%` is wider
 * than `9999`, and `21°` is narrower than `782`. Sizing by string length — the
 * obvious first approach — put `1240W` 3.2px outside an 18px badge.
 */
const GLYPH_WIDTH: Record<string, number> = { ".": 0.28, "-": 0.38, "°": 0.45, "%": 1.0, k: 0.58 };
/**
 * Taken at the *small* end: a font's advance width per font-pixel grows as the
 * size shrinks (a digit measures 0.637 at 16px but 0.688 at 6px), so the large
 * figure would under-budget exactly the badges with least room to spare.
 */
const DIGIT_WIDTH = 0.7;
/** Unit letters (W, A, V, lx…) — uppercase is the wide case, so assume it. */
const LETTER_WIDTH = 0.85;

function estimatedWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    w += GLYPH_WIDTH[ch] ?? (ch >= "0" && ch <= "9" ? DIGIT_WIDTH : LETTER_WIDTH);
  }
  return w;
}

/**
 * Font size for a value badge, shared by card and editor: the largest size at
 * which the reading still fits inside the circle, capped so a short value like
 * `9°` does not balloon. Uses the same parity nudge as {@link itemIconSize} so
 * the text box centres on a whole pixel.
 *
 * The default 34px badge reads `21°` at 16px, `45%` at 12px and `1240W` at 8px.
 *
 * The 6px floor is a legibility floor, not a fitting one: below it nothing is
 * readable anyway, so a long reading in a very small badge is allowed to reach
 * the rim rather than shrinking into a smudge. A 5-glyph value wants a badge of
 * about 30px or more.
 */
export function badgeValueSize(badgeSize: number, text: string): number {
  const b = Math.round(cssNumber(badgeSize, DEFAULT_ITEM_SIZE));
  // The 1.5px border each side, plus breathing room off the curve.
  const usable = Math.max(0, b - 6);
  const fit = estimatedWidth(text) > 0 ? usable / estimatedWidth(text) : b;
  let s = Math.round(Math.min(b * 0.46, fit));
  // Nudge *down* to the badge's parity, where itemIconSize nudges up: this
  // size was just clamped to a width budget, and rounding up would spend a
  // pixel the reading does not have. (9999 in a 24px badge overflowed by 1.1px
  // when this went the other way.)
  if (s % 2 !== b % 2) s -= 1;
  return Math.max(6, s);
}

/** Infer a sensible item kind from an entity id's domain. */
export function kindFromEntity(entity: string): ItemKind {
  const domain = entity.split(".")[0];
  switch (domain) {
    case "light":
    case "switch":
    case "sensor":
    case "binary_sensor":
    case "climate":
    case "cover":
    case "media_player":
    case "fan":
    case "camera":
    case "lock":
    case "humidifier":
    case "vacuum":
      return domain as ItemKind;
    default:
      return "generic";
  }
}

/**
 * The proportion a skylight's second side takes when it is not stated — the
 * upright portrait shape of an ordinary roof window, rather than a square.
 */
export const SKYLIGHT_WIDTH_RATIO = 0.62;

/**
 * A skylight's second plan dimension, across its {@link Opening.length} — see
 * {@link Opening.width}.
 *
 * Bounded below rather than merely coerced. This is a rectangle's side and it
 * ends up in a polygon's coordinates and in a gradient's scale, and both of
 * those go strange at zero: a patch of light with no width is invisible, which
 * on screen is indistinguishable from the skylight not working. Anything a
 * plan can hand it that is not a usable number falls back to the default
 * proportion, the way a missing one does.
 *
 * Answers 0 for a door or a window, which have no such side. Callers that
 * would divide by it are all skylight-only, but a caller that asks anyway
 * gets an honest "there isn't one" rather than a proportion of the length.
 */
export function skylightWidth(o: Pick<Opening, "type" | "length" | "width">): number {
  if (!openingIsSkylight(o)) return 0;
  const fallback = Math.abs(o.length) * SKYLIGHT_WIDTH_RATIO;
  const raw = o.width;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) return Math.max(1, fallback);
  return Math.max(1, raw);
}

/**
 * How an opening moves — `swing` (hinged door / casement window), `slide`
 * (panels travelling along the wall), `roll` (a curtain leaving the floor
 * plane), `fixed` (issue #218: it does not) or `awning` (issue #272: hinged at
 * the head, swung out at the sill). Defaults to `swing`.
 *
 * A **skylight** is an `awning` and cannot be told otherwise: a roof window is
 * hinged at its head and swings out of the plan, which is what `awning`
 * already means, and none of the other four describe anything a hole in a
 * ceiling does. Pinning it here rather than defaulting it is what keeps the
 * rest of the file from having to ask twice — the clear-fraction arithmetic,
 * the sash count and the leaf count all read the motion, and a skylight that
 * had inherited the `swing` default would have arrived at each of them
 * carrying a hinge jamb and a quarter-circle arc across the floor.
 */
export function openingMotion(
  o: Pick<Opening, "motion" | "type">,
): "swing" | "slide" | "roll" | "fixed" | "awning" {
  if (openingIsSkylight(o)) return "awning";
  return o.motion ?? "swing";
}

/**
 * How much of a single-sash opening its sash covers, 0..1 (issue #218).
 * Clamped, and 1 for everything that has no leftover pane to speak of: a
 * double sash splits the opening between its two leaves, and sliders and
 * roll-ups have panel arithmetic of their own.
 *
 * A `sashSpan` of 0 would be a window with no opening part, which is what
 * `motion: "fixed"` says properly — so it clamps to the smallest sash that
 * still draws rather than silently becoming a fixed pane.
 */
export function openingSashSpan(o: Opening): number {
  if (openingMotion(o) !== "swing" || openingSash(o) !== "single") return 1;
  const raw = o.sashSpan;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 1;
  return Math.max(MIN_SASH_SPAN, Math.min(1, raw));
}

/**
 * Default open/closed state for an opening with no associated entity: only a
 * swing door is drawn open (the familiar swing symbol); windows and sliding
 * openings are drawn closed (intact glass / panels filling the gap). This
 * preserves the look of a static floor plan — a slider drawn open would read as
 * a hole rather than a door.
 *
 * `invert` flips this picture same as it flips a bound entity's reading
 * ({@link resolveOpeningOpen}) — an unbound opening has no sensor to invert,
 * but the intent is the same either way: "the opposite of what this would
 * otherwise draw." A swing door marked `invert: true` and left unbound draws
 * shut; an unbound window marked the same way draws open.
 *
 * A passage is open and `invert` does not reach it: there is nothing in the
 * gap that could be drawn shut (issue #309).
 */
export function openingDefaultOpen(o: Opening): boolean {
  if (openingIsPassage(o)) return true;
  const natural = o.type === "door" && openingMotion(o) === "swing";
  return o.invert ? !natural : natural;
}

/**
 * Scale factors that mirror an opening within its own local frame: `flipH`
 * reflects across the wall's length (hinge jamb / slide direction), `flipV`
 * across the wall line (which room the door opens into). Applied as a single
 * `scale(sx sy)` wrapper so the base symbol is drawn once and reused for all
 * four orientations.
 */
export function openingMirror(o: Opening): { sx: 1 | -1; sy: 1 | -1 } {
  return { sx: o.flipH ? -1 : 1, sy: o.flipV ? -1 : 1 };
}

/**
 * Resolve a sliding opening's panel arrangement. Only meaningful while sliding
 * (swinging openings always resolve to `single`), defaulting to `single`.
 */
export function sliderStyleOf(o: Opening): SliderStyle {
  return openingMotion(o) === "slide" ? (o.sliderStyle ?? "single") : "single";
}

/**
 * Whether a slider style draws **two** moving panels, and so has a second leaf
 * for `secondaryEntity` to drive (issue #145). `single` and `bypass` both move
 * one panel — bypass's other panel is fixed — so neither qualifies.
 *
 * Takes the style rather than the opening because the editor asks about a style
 * the user has just picked, before it is on any opening.
 */
export function sliderStyleHasTwoLeaves(style: SliderStyle): boolean {
  return style === "biparting" || style === "biparting-bypass" || style === "converging";
}

/**
 * Whether an opening has **two** moving leaves, and so a second one for
 * `secondaryEntity` to drive. The single predicate everything downstream keys
 * off — the editor's field, the card's resolver, which drawing reads the
 * second amount — so widening it is what gives a new shape per-leaf sensors
 * (issue #159).
 *
 * Two shapes qualify, for the same reason:
 *
 * - a **hinged double** — a casement window's two sashes, or the double door
 *   #168 added — each leaf on its own jamb, each with its own contact;
 * - a **two-panel slider** (issue #145), by {@link sliderStyleHasTwoLeaves}.
 *
 * A single-leaf swing door does not: there is nothing to split. Nor does a
 * roll-up, whose curtain is one piece, or a passage, which has no leaf at all.
 */
export function openingHasTwoLeaves(o: Opening): boolean {
  if (openingIsPassage(o)) return false;
  return openingMotion(o) === "swing"
    ? openingSash(o) === "double"
    : sliderStyleHasTwoLeaves(sliderStyleOf(o));
}

/**
 * The second leaf as an opening in its own right, so it can go through
 * {@link resolveOpeningAmount} / {@link openingIsActive} unchanged rather than
 * threading a "which leaf" argument down the whole resolver chain (issue #145).
 * Shares the geometry and `invert`; only the bound entity differs. Callers must
 * check {@link openingHasTwoLeaves} and a set `secondaryEntity` first — with no
 * entity this resolves to the type default, not to the first leaf's state.
 */
export function secondLeafOf(o: Opening): Opening {
  return { ...o, entity: o.secondaryEntity };
}

/**
 * How many hinged leaves an opening has, when nothing is stated: a window
 * opens with two casement sashes, a door with one leaf.
 *
 * Two different defaults for one field, because they are the two ordinary
 * cases. A window drawn with a single sash is the exception (issue #73); a
 * double door is the exception the other way round, and until now not
 * expressible at all — every door was drawn as one leaf across the whole
 * opening, however wide.
 */
export function defaultSash(type: OpeningType): "single" | "double" {
  return type === "window" ? "double" : "single";
}

/**
 * The leaf count the swing symbol draws. Only hinged openings have leaves, so
 * a slider or a roller reports its type's default and nothing reads it.
 *
 * Supersedes `windowSash`, which answered this for windows only and told
 * doors they were "double" — harmless while the door branch ignored it, and
 * wrong the moment a door could have two leaves.
 */
export function openingSash(o: Opening): "single" | "double" {
  return openingMotion(o) === "swing" ? (o.sash ?? defaultSash(o.type)) : defaultSash(o.type);
}

/**
 * How far open an external roller shutter is drawn, 0..1 (issue #74). Cover
 * position when published, else open-ish states = 1. Fails closed on an
 * outage — a stale "open" shutter is worse than drawing it shut.
 */
/**
 * How an opening's external shutter is drawn (issue #74). An explicit
 * `shutterStyle` wins; otherwise the bound entity decides: a `binary_sensor`
 * only reports open/closed — what a hinged shutter (persiana) can say — so it
 * defaults to `swing`, while a `cover` carries a position and defaults to the
 * roller curtain (tapparella).
 */
export function shutterStyleOf(o: Pick<Opening, "shutterEntity" | "shutterStyle">): "roll" | "swing" {
  if (o.shutterStyle === "roll" || o.shutterStyle === "swing") return o.shutterStyle;
  return o.shutterEntity?.split(".")[0] === "binary_sensor" ? "swing" : "roll";
}

export function shutterAmount(
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
  invert = false,
): number {
  // The outage check comes first, before `invert` can touch anything: a
  // dropout must fail closed, and inverting one would turn "we don't know"
  // into a shutter drawn wide open (see {@link isSensorOutage}).
  if (!state || isSensorOutage(state.state)) return 0;
  const pos = state.attributes?.current_position;
  if (typeof pos === "number" && Number.isFinite(pos)) {
    const frac = Math.max(0, Math.min(1, pos / 100));
    return invert ? 1 - frac : frac;
  }
  const open =
    state.state === "open" || state.state === "opening" || state.state === "closing" ||
    state.state === "on";
  return (invert ? !open : open) ? 1 : 0;
}

/**
 * Whether the shutter layer wears the accent — drawn (partly) open or still in
 * transit, matching {@link openingIsActive}'s "active = open" semantics.
 *
 * `invert` flips the reading, not the motion: a cover reporting `opening` or
 * `closing` is active either way round, because something is moving out there
 * whichever end of the travel the contact calls "open".
 */
export function shutterActive(
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
  invert = false,
): boolean {
  if (!state || isSensorOutage(state.state)) return false;
  return shutterAmount(state, invert) > 0 || state.state === "opening" || state.state === "closing";
}

/** HA `cover` / `binary_sensor` device classes that read as a window (glass). */
const WINDOW_DEVICE_CLASSES = new Set(["window", "blind", "shade", "shutter", "curtain", "awning"]);
/** Device classes whose panels travel along the wall. */
const SLIDING_DEVICE_CLASSES = new Set(["blind", "shade", "curtain"]);
/** Device classes whose curtain rolls up out of the floor plane (issue #45). */
const ROLLING_DEVICE_CLASSES = new Set(["garage", "garage_door", "shutter"]);

/**
 * Default opening `type` and `motion` inferred from a bound entity's HA
 * `device_class` (mirrors how HA itself picks icons/behaviour from it). Window-
 * like classes render as a window; blinds/shades/curtains default to `slide`;
 * garage doors and roller shutters to `roll`. Unknown / missing classes fall
 * back to a swing door. `motion: undefined` means swing (the default).
 */
export function openingFromDeviceClass(deviceClass: string | undefined): {
  type: Opening["type"];
  motion: "slide" | "roll" | undefined;
} {
  const dc = deviceClass ?? "";
  return {
    type: WINDOW_DEVICE_CLASSES.has(dc) ? "window" : "door",
    motion: ROLLING_DEVICE_CLASSES.has(dc)
      ? "roll"
      : SLIDING_DEVICE_CLASSES.has(dc)
        ? "slide"
        : undefined,
  };
}

/**
 * What binding `entity` to an opening should change about the opening itself —
 * {@link openingFromDeviceClass}, except where the author has already answered.
 *
 * The exception is the skylight, and it is not a refinement: without it,
 * binding the entity is what **deletes** the roof light. Home Assistant has no
 * roof-window device class, so a velux is bound to a `cover` with
 * `device_class: window` — the very class that infers `type: "window"`. The
 * skylight then turns back into a wall opening, snaps to nothing, keeps its
 * `width` as dead YAML, and the patch of sun on the floor disappears. The type
 * was chosen by hand; a guess must not overrule one.
 *
 * Its own exported function rather than a condition inside the editor's entity
 * handler, which is where it lived and where nothing could reach it. A guard
 * against silently destroying an element is worth being able to test.
 */
export function openingDeviceClassPatch(
  o: Pick<Opening, "type">,
  deviceClass: string | undefined,
): { type?: Opening["type"]; motion?: "slide" | "roll" | undefined } {
  if (!deviceClass) return {};
  if (openingIsSkylight(o)) return {};
  // Same for a passage (issue #309): whatever is bound to it — a motion
  // sensor in the doorway, say — did not make it a door, and a guess that
  // turned it into one would hang a leaf back in a gap drawn empty on purpose.
  if (openingIsPassage(o)) return {};
  return openingFromDeviceClass(deviceClass);
}

/** Cover feature bits: OPEN = 1, CLOSE = 2 (a cover with either can be toggled). */
const COVER_OPEN_CLOSE = 0b11;

/**
 * What tapping an entity-bound opening should do: `cover-toggle` for a `cover`
 * that supports open/close, otherwise `more-info` (read-only `binary_sensor`s
 * and position-only covers open the entity dialog instead of a blind toggle).
 */
export function openingClickAction(
  entityId: string,
  supportedFeatures: number,
): "cover-toggle" | "more-info" {
  const domain = entityId.split(".")[0];
  return domain === "cover" && (supportedFeatures & COVER_OPEN_CLOSE) !== 0
    ? "cover-toggle"
    : "more-info";
}

/** An opening's two bindable entities, and the actions it may carry. */
type PressableOpening = Pick<
  Opening,
  "entity" | "shutterEntity" | "tapTarget" | "tap_action" | "hold_action" | "double_tap_action"
>;

/** What a gesture on an opening resolves to: an action, and what it acts on. */
export interface OpeningPress {
  /** The entity the action targets. Absent for an action that needs none (navigate, url). */
  entity?: string;
  config: ActionConfig;
}

/**
 * Which action a gesture on an opening performs, and on **which** of its two
 * entities (issue #74 follow-up). An opening can bind the window/door itself
 * and its external shutter; only the first was ever reachable.
 *
 * The rule that shapes the rest: a tap is never *silently* retargeted at the
 * shutter motor. Tapping is the gesture people make by accident, the shutter
 * is real hardware that takes seconds to travel, and moving it because the
 * plan quietly decided the shutter was the more interesting entity is exactly
 * the accidental-hardware-move that issue #47 took out of the device defaults.
 * So by default the tap stays on the opening and the shutter is reached by
 * holding — until {@link Opening.tapTarget} says otherwise, which is a
 * decision rather than an accident.
 *
 * - A configured `*_action` always wins. Its own `entity` picks which of the
 *   two it acts on; without one it acts on the primary.
 * - **primary** is the opening's `entity`, falling back to the shutter, so a
 *   shutter-only opening is pressable at all. `tapTarget: "shutter"` swaps the
 *   two over, but only when both are bound.
 * - **secondary** is whichever one the primary is not, and only exists when
 *   both are bound — otherwise it would be the same entity under another name.
 * - Tap defaults to toggling an open/close-capable `cover`, else more-info
 *   ({@link openingClickAction}); hold defaults to more-info on the secondary;
 *   double-tap defaults to nothing.
 */
export function openingActionForGesture(
  o: PressableOpening,
  gesture: "tap" | "hold" | "double_tap",
  featuresOf: (entityId: string) => number,
): OpeningPress | undefined {
  const opening = o.entity || undefined;
  const shutter = o.shutterEntity || undefined;
  // Only a genuine choice: with one entity bound there is nothing to swap.
  const leadsWithShutter = !!(opening && shutter && o.tapTarget === "shutter");
  const primary = leadsWithShutter ? shutter : (opening ?? shutter);
  const secondary = opening && shutter ? (leadsWithShutter ? opening : shutter) : undefined;
  const configured =
    gesture === "tap" ? o.tap_action : gesture === "hold" ? o.hold_action : o.double_tap_action;
  if (configured) return { entity: configured.entity ?? primary, config: configured };
  if (gesture === "tap") {
    if (!primary) return undefined;
    return {
      entity: primary,
      config: {
        action:
          // Pointing the tap at the shutter opens its dialog; it does not
          // drive the motor. Choosing *which* entity answers is not the same
          // as choosing to move hardware on a tap, and that second decision
          // stays where it is explicit — `tap_action: toggle` (issue #47).
          !leadsWithShutter &&
          openingClickAction(primary, featuresOf(primary)) === "cover-toggle"
            ? "toggle"
            : "more-info",
      },
    };
  }
  // Hold reaches whichever entity the tap left alone.
  if (gesture === "hold" && secondary) return { entity: secondary, config: { action: "more-info" } };
  return undefined;
}

/**
 * What a gesture on a room resolves to (issue #181), or `undefined` for
 * "nothing configured".
 *
 * Tap is the one with a prior claim: an area has zoomed to itself on tap since
 * zooming existed, and plans rely on it. So this answers only for *configured*
 * actions, and the card falls back to the zoom when tap resolves to nothing —
 * which keeps every existing plan behaving exactly as it did, and leaves hold
 * and double-tap free for a room that wants both.
 *
 * The action's own `entity` wins, else the area's. A room bound to a presence
 * sensor can therefore say `tap_action: { action: toggle }` and mean it,
 * without naming the entity twice.
 */
export function areaActionForGesture(
  a: Pick<Area, "entity" | "tap_action" | "hold_action" | "double_tap_action">,
  gesture: "tap" | "hold" | "double_tap",
): { entity?: string; config: ActionConfig } | undefined {
  const configured =
    gesture === "tap" ? a.tap_action : gesture === "hold" ? a.hold_action : a.double_tap_action;
  if (!configured) return undefined;
  return { entity: configured.entity ?? a.entity, config: configured };
}

/**
 * What a gesture on a piece of furniture should do (issue #284), or
 * `undefined` for "whatever it did before actions existed".
 *
 * The mirror of {@link areaActionForGesture}, and deliberately so: a room's tap
 * falls back to its zoom, a piece's falls back to its {@link
 * Furniture.goToFloor}. Returning `undefined` rather than synthesising the
 * fallback keeps that decision with the caller, which is the only place that
 * knows whether a floor in that direction actually exists.
 */
export function furnitureActionForGesture(
  f: Pick<Furniture, "entity" | "tap_action" | "hold_action" | "double_tap_action">,
  gesture: "tap" | "hold" | "double_tap",
): { entity?: string; config: ActionConfig } | undefined {
  const configured =
    gesture === "tap" ? f.tap_action : gesture === "hold" ? f.hold_action : f.double_tap_action;
  if (!configured) return undefined;
  return { entity: configured.entity ?? f.entity, config: configured };
}

/**
 * What to call a piece of furniture out loud.
 *
 * A piece that answers gestures is a button, and `renderFurniture` contributes
 * paths and nothing else — so unless the floor-change tooltip happens to be
 * naming it, a screen reader is handed a button with no name at all.
 *
 * The entity the gesture will actually act on is the most useful thing to call
 * it — which is the action's own `entity` where it names one, not the piece's:
 * a shelf drawn as a plain box whose `tap_action` points at the light on it is
 * "Shelf light", and calling it "box" would name the drawing instead of the
 * thing the button does. Failing that the symbol it is drawn as, because that
 * is what everyone else is looking at. Ids are hyphenated (`double-bed`),
 * which is not how anything should be read aloud.
 *
 * Gestures can disagree about their target, and then there is no right answer,
 * only a predictable one: tap, then hold, then double-tap — named after the
 * gesture people reach for first. Only gestures that could actually run are
 * considered, and only the kinds that act on an entity: an unusable
 * `more-info` with nothing to show must not win over a working hold, and a
 * `navigate` acts on a path rather than on anything nameable.
 *
 * The piece's own `entity` is still the fallback, whatever its gestures do. It
 * is what the drawing is bound to — the plant's soil sensor, the shelf's light
 * — so it names the *thing*, which is the right answer for a button whose
 * action has no subject of its own.
 *
 * Failing both, the symbol — by the name its own definition carries, not by
 * its id. The ids are written for configs, not for reading aloud
 * (`cornerShowerCurved`), and the catalogue already holds the words for them
 * ("curved corner shower"), user-contributed symbols included. Only an id
 * nothing in the catalogue answers to falls back to unpicking the id itself.
 */
export function furnitureAccessibleName(
  f: Pick<Furniture, "type" | "entity" | "tap_action" | "hold_action" | "double_tap_action">,
  hass?: RenderHass,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
): string {
  const target =
    (["tap", "hold", "double_tap"] as const)
      .map((g) => furnitureActionForGesture(f, g))
      .map((p) => (p ? actionTargetEntity({ entity: p.entity }, p.config) : undefined))
      .find((e) => e) ?? f.entity;
  return (
    entityNameText(hass, target) || target || findSymbol(catalog, f.type)?.name || humanSymbolId(f.type) || "Furniture"
  );
}

/**
 * An unknown symbol id, said as close to English as an id can be got.
 *
 * Only for a `type` the catalogue has no definition for — a symbol from a
 * config that has since been removed, or a typo. Separators become spaces and
 * camelCase is split at the hump, because `fishTank` read out verbatim is not
 * a name.
 */
function humanSymbolId(type: unknown): string {
  return String(type ?? "")
    .replace(/[-_]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .trim();
}

/**
 * Whether a room does anything a plain zoom would not — i.e. whether any of
 * its three gestures is configured.
 *
 * The card uses it for the `button` role and the tab stop. Not for the *hit
 * target*: every area is already tappable because every area zooms, so unlike
 * an opening there is no affordance here that has to be earned.
 */
export function areaHasActions(
  a: Pick<Area, "tap_action" | "hold_action" | "double_tap_action">,
): boolean {
  return (["tap", "hold", "double_tap"] as const).some((g) =>
    hasAction(areaActionForGesture(a, g)?.config),
  );
}

/**
 * Whether pressing an opening does anything at all — the mirror of
 * {@link itemIsInteractive}, and used for the same things: the hit target, the
 * `button` role and the tab stop. An opening with nothing bound draws no
 * affordance it cannot honour, and a shutter-only opening finally gets one.
 */
export function openingIsPressable(
  o: PressableOpening,
  featuresOf: (entityId: string) => number,
): boolean {
  return (["tap", "hold", "double_tap"] as const).some((g) =>
    hasAction(openingActionForGesture(o, g, featuresOf)?.config),
  );
}

/**
 * Resolve whether an opening should be drawn open, from the raw state string of
 * its bound entity (or `undefined` when it has no entity / no state yet). A
 * contact `binary_sensor` or `cover` reads open on `on`/`open`; `invert` flips
 * that. With no entity / no state yet we fall back to the type default (see
 * {@link openingDefaultOpen}); an `unavailable`/`unknown` outage fails closed
 * regardless of `invert`. Shared by doors, windows and sliders — a slider bound
 * to a `cover` resolves exactly like a swing door.
 */
export function resolveOpeningOpen(o: Opening, state: string | undefined): boolean {
  if (!o.entity || state === undefined) return openingDefaultOpen(o);
  // Fail closed before applying invert — a stale "open" while we have no
  // reliable reading is worse than showing closed.
  if (openingReadingFailsClosed(o.entity, state)) return false;
  const open = openingEntityReadsOpen(o.entity, state);
  return o.invert ? !open : open;
}

/**
 * States that mean "no reliable reading", so the opening draws shut and
 * `invert` does not get to flip that into a door standing open.
 *
 * The outages every entity can report, plus one the lock domain adds:
 * **`jammed`**, which is a lock that tried to move and could not. The bolt is
 * neither thrown nor withdrawn — or is, and the lock does not know — so it is
 * the same "we do not know" the dropouts are, not a third open/closed reading.
 * Treating it as merely "not unlocked" would leave `invert: true` drawing a
 * jammed front door wide open, which is the one picture a jam must not paint.
 *
 * Lock-domain only: no other domain reports `jammed`, and a hypothetical
 * `sensor.jammed` reading the literal word should keep meaning whatever its
 * own domain says.
 */
function openingReadingFailsClosed(entityId: string, state: string): boolean {
  if (isSensorOutage(state)) return true;
  return entityId.split(".")[0] === "lock" && state === "jammed";
}

/**
 * Whether a bound entity's raw state means "open", by the rules of its domain.
 *
 * A **lock** says it the domain's own way (issue #176): `locked` is a shut
 * door and `unlocked` an open one, and neither word is `on` or `open`, so the
 * generic test called every lock closed forever. The states that count come
 * from {@link entityIsActive} rather than a second list here — that table
 * already answers "is this lock doing its active thing" for devices, and two
 * copies of it would be two chances for a door and its badge to disagree about
 * the same entity.
 *
 * Everything else keeps the generic reading: `on`/`open` are open, and
 * `opening`/`closing` are transient cover states — the cover is in motion and
 * not fully closed, so it draws open.
 */
function openingEntityReadsOpen(entityId: string, state: string): boolean {
  if (entityId.split(".")[0] === "lock") return entityIsActive(entityId, state);
  return state === "on" || state === "open" || state === "opening" || state === "closing";
}

/** A `cover` in transit. Its `current_position` may not have caught up yet. */
export function openingInMotion(state: string | undefined): boolean {
  return state === "opening" || state === "closing";
}

/**
 * How far open an opening should be drawn, as a fraction 0..1, driving partial
 * swing / slide for position-aware `cover` entities. When the entity exposes a
 * numeric `current_position` (0–100) that maps linearly to the fraction (with
 * `invert` flipping it); otherwise it collapses to the binary
 * {@link resolveOpeningOpen} (0 or 1). With no entity/state it uses the type
 * default; an `unavailable`/`unknown` outage fails closed (0), ignoring any
 * stale position.
 *
 * A live position wins over the `opening`/`closing` state even when the two
 * disagree: a cover that has begun opening genuinely still sits at 0, and
 * overriding that would snap the leaf open and back on every cover that streams
 * its position. {@link openingIsActive} carries the motion instead.
 */
export function resolveOpeningAmount(
  o: Opening,
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
): number {
  if (!o.entity || !state) return openingDefaultOpen(o) ? 1 : 0;
  // Fail closed on an outage before reading position — a cover that dropped out
  // can leave a stale current_position that would otherwise render it open.
  if (isSensorOutage(state.state)) return 0;
  const pos = state.attributes?.current_position;
  if (typeof pos === "number" && Number.isFinite(pos)) {
    const frac = Math.max(0, Math.min(1, pos / 100));
    return o.invert ? 1 - frac : frac;
  }
  return resolveOpeningOpen(o, state.state) ? 1 : 0;
}

/**
 * Whether an entity-bound opening should wear its accent colour. Drawn-open
 * covers do, and so does one still in transit: a cover reports `opening` at
 * position 0 for as long as it takes to move — a full second on a garage door,
 * the whole travel on a cover that only publishes position at rest. Without
 * this the leaf sits shut and unaccented and a tap reads as having done
 * nothing. An outage is never active (see {@link isSensorOutage}).
 */
export function openingIsActive(
  o: Opening,
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
): boolean {
  if (!o.entity || !state || isSensorOutage(state.state)) return false;
  // A handle sensor's `tilted` is open, just not swung (issue #409).
  if (state.state === "tilted" && openingCanTilt(o)) return true;
  return openingInMotion(state.state) || resolveOpeningAmount(o, state) > 0;
}

/**
 * A tilted sash seen from above (issue #409): its head leaning in over the
 * room on the side the casement opens to, and the dashed V of the tilt
 * symbol, from the jambs at the hinged sill up to the middle of the head. The leaf itself stays shut on the
 * wall line, which is what tells tilted from swung at a glance. `width` is
 * the first leaf's, hinged at the −x jamb like everything else here.
 */
function tiltMark(
  o: Opening,
  tilt: number | undefined,
  width: number,
  half: number,
  tone: string,
): SVGTemplateResult | typeof nothing {
  const t = o.type === "window" ? Math.max(0, Math.min(1, cssNumber(tilt, 0))) : 0;
  if (t <= 0) return nothing;
  // Deeper than a real tilt, which is a hand's width: drawn true it would be
  // a hairline beside the wall at any card size.
  const depth = Math.min(width * 0.22, 26) * t;
  const x0 = -half;
  const x1 = -half + width;
  const mid = (x0 + x1) / 2;
  // Faded in over the first part of the lean only, so a partial tilt reads
  // as a shallower lean rather than a fainter one.
  return svg`<g class="fp-tilt" style="opacity:${Math.min(1, t * 4)};">
      <line x1=${x0} y1=${-depth} x2=${x1} y2=${-depth}
            stroke-width="2" stroke-linecap="round" style="stroke:${tone};" />
      <polyline points="${x0},0 ${mid},${-depth} ${x1},0"
                fill="none" stroke-width="1.5" stroke-dasharray="4 3"
                style="stroke:${tone};" />
    </g>`;
}

/** Degrees at or above which an angle sensor reads a sash as tilted (issue #409). */
export const DEFAULT_TILT_THRESHOLD = 2;

/**
 * Degrees at which an angle sensor reads a sash as fully tilted (issue #409):
 * what the reporter's Shelly BLU Door/Window reads against the tilt stop.
 */
export const DEFAULT_TILT_FULL = 5;

/**
 * How much of its gap a tilted sash clears for the light layers (issue #409):
 * a hand's width at the head of the window, not the opening.
 */
export const TILT_CLEAR_FRACTION = 0.1;

/**
 * Whether an opening can tilt (issue #409): a hinged window. A door, a slider,
 * a top-hung window and a roof light all move some other way.
 */
export function openingCanTilt(o: Pick<Opening, "type" | "motion">): boolean {
  return o.type === "window" && openingMotion(o) === "swing";
}

/**
 * How far a tilt sensor's state says the sash leans, 0..1. A number is an
 * angle in degrees, either way round: nothing below `threshold`, then in
 * proportion up to fully tilted at `full`. Anything else is an on/off reading,
 * all or nothing. An outage is never tilted.
 */
export function tiltLean(
  state: string | undefined,
  threshold = DEFAULT_TILT_THRESHOLD,
  full = DEFAULT_TILT_FULL,
): number {
  if (state === undefined || isSensorOutage(state)) return 0;
  const deg = state.trim() === "" ? NaN : Math.abs(Number(state));
  if (Number.isFinite(deg)) return deg < threshold ? 0 : Math.min(1, deg / Math.max(full, threshold));
  return state === "on" || state === "open" || state === "tilted" ? 1 : 0;
}

/** Whether a tilt sensor's state says tilted at all. See {@link tiltLean}. */
export function tiltReading(state: string | undefined, threshold = DEFAULT_TILT_THRESHOLD): boolean {
  return tiltLean(state, threshold) > 0;
}

/**
 * Whether a window is tilted rather than shut or swung open (issue #409).
 *
 * The open contact has the first word. Shut is shut, whatever the tilt sensor
 * says, because a sash cannot lean in from a closed frame and an angle sensor
 * can drift; an outage on it fails closed like every other opening. A handle
 * sensor that reports `tilted` itself needs nothing else. Otherwise the
 * contact reads open, and {@link Opening.tiltEntity} decides between tilted
 * and swung. A window with a tilt sensor and no contact is shut until it tilts.
 */
export function resolveOpeningTilted(
  o: Opening,
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
  tiltState: { state: string } | undefined,
): boolean {
  return resolveOpeningTilt(o, state, tiltState) > 0;
}

/**
 * How far a window is tilted, 0..1, on the rules of {@link
 * resolveOpeningTilted}: an angle sensor leans it in proportion, up to
 * {@link Opening.tiltFull}; a contact or a handle's `tilted` leans it fully.
 */
export function resolveOpeningTilt(
  o: Opening,
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
  tiltState: { state: string } | undefined,
): number {
  if (!openingCanTilt(o)) return 0;
  if (o.entity) {
    if (!state || isSensorOutage(state.state)) return 0;
    if (state.state === "tilted") return 1;
    if (resolveOpeningAmount(o, state) === 0) return 0;
  }
  if (!o.tiltEntity) return 0;
  const positive = (v: number | undefined, d: number) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? v : d;
  return tiltLean(
    tiltState?.state,
    positive(o.tiltThreshold, DEFAULT_TILT_THRESHOLD),
    positive(o.tiltFull, DEFAULT_TILT_FULL),
  );
}

/**
 * The slatted roll curtain (band + slat ticks) scaled by how far open, shared
 * by roll-up openings and the window shutter layer (issue #74). Centered on
 * the track line; callers draw their own jambs/track.
 */
function rollCurtain(length: number, tone: string, amt: number): SVGTemplateResult {
  const half = length / 2;
  const bandT = 5;
  const slats = Math.max(3, Math.round(length / 12));
  const ticks: SVGTemplateResult[] = [];
  for (let i = 1; i < slats; i++) {
    const x = -half + (length * i) / slats;
    ticks.push(
      svg`<line x1=${x} y1=${-bandT / 2} x2=${x} y2=${bandT / 2}
            stroke=${SKIN_PAPER} stroke-width="0.75" />`
    );
  }
  return svg`<g class="fp-roll-curtain" style="transform:scaleY(${1 - amt});">
      <rect x=${-half} y=${-bandT / 2} width=${length} height=${bandT}
            style="fill:${tone};" />
      ${ticks}
    </g>`;
}

/**
 * A skylight's blind, drawn over the aperture (issue #285).
 *
 * The one shutter you see face-on. Every other one in this file is edge-on —
 * a band on the wall line for a roller, folded panels beside the jambs for a
 * pair of persiane — because a wall opening is a line in plan and its shutter
 * is a line over a line. A roof light is a rectangle you are looking straight
 * down into, so its blind is a rectangle over a rectangle, and how far down it
 * is, is something you can actually see. Which is also why the sunlight takes
 * a skylight's blind as a fraction and every other one as up-or-down: the
 * light has to agree with a picture the viewer is reading directly (see
 * {@link openingSunFraction}).
 *
 * Drawn from the head edge — the same edge the sash is hinged at — so the
 * blind and the sash share a top and the symbol reads as one object. `amt` is
 * how far **open** it is, so 0 covers the whole aperture and 1 leaves it
 * clear, matching every other `amount` in this file.
 */
function skylightBlind(
  length: number,
  width: number,
  tone: string,
  amt: number,
): SVGTemplateResult {
  const halfL = length / 2;
  const halfW = width / 2;
  const covered = width * (1 - Math.max(0, Math.min(1, amt)));
  // Nothing to draw rather than a zero-height rect: a rect of no height still
  // strokes, so a blind fully up left a hard line across the head of the
  // glass that read as a half-closed one.
  if (covered <= 0.5) return svg``;
  const slats = Math.max(2, Math.round(covered / 7));
  const ticks: SVGTemplateResult[] = [];
  for (let i = 1; i < slats; i++) {
    const y = -halfW + (covered * i) / slats;
    ticks.push(
      svg`<line x1=${-halfL} y1=${y} x2=${halfL} y2=${y}
            stroke=${SKIN_PAPER} stroke-width="0.75" />`
    );
  }
  return svg`<g class="fp-skylight-blind">
      <rect x=${-halfL} y=${-halfW} width=${length} height=${covered}
            style="fill:${tone};" opacity="0.85" />
      ${ticks}
    </g>`;
}

/**
 * Hinged external shutters (issue #74) — the louvered panels you fold back
 * against the façade, not a roller curtain. Two leaves hinged at the jambs,
 * drawn just **outside** the wall band so they never collide with the
 * window's own casement sashes (which swing to the near side), rotating
 * outward as they open. Closed, they cover the opening.
 *
 * `side` picks which face of the wall they hang on: `1` (default) is the far
 * side from the sashes, `-1` the sash's own side, for a window whose outside
 * is the near side of the wall. It flips both the offset and the fold
 * direction, so the panels still swing *away* from the wall either way.
 *
 * `tone2` / `amt2` are the right-hand panel's, for a shutter with a contact on
 * each panel (issue #159). They default to the left's, so a single-sensor
 * shutter folds symmetrically exactly as it always has.
 */
function swingShutter(
  length: number,
  cutH: number,
  tone: string,
  amt: number,
  side: 1 | -1 = 1,
  tone2: string = tone,
  amt2: number = amt
): SVGTemplateResult {
  const half = length / 2;
  const t = 3;
  // Sit the panels beyond the wall band, clear of the sashes on their side.
  const y0 = side * (cutH / 2 + t / 2);
  /** Slat ticks across a panel whose rect starts at `x0` and runs `w` wide. */
  const louvers = (x0: number, w: number): SVGTemplateResult[] => {
    const out: SVGTemplateResult[] = [];
    const n = Math.max(2, Math.round(w / 14));
    for (let i = 1; i < n; i++) {
      const x = x0 + (w * i) / n;
      out.push(
        svg`<line x1=${x} y1=${-t / 2} x2=${x} y2=${t / 2}
              stroke=${SKIN_PAPER} stroke-width="0.75" />`
      );
    }
    return out;
  };
  // Reuses the door-leaf transition classes: same hinge semantics, so the
  // panels animate with the rest of the plan for free.
  return svg`
      <g transform="translate(${-half} ${y0})">
        <g class="fp-door-leaf" style="transform:rotate(${side * 90 * amt}deg);">
          <rect x="0" y=${-t / 2} width=${half} height=${t} style="fill:${tone};" />
          ${louvers(0, half)}
        </g>
      </g>
      <g transform="translate(${half} ${y0})">
        <g class="fp-leaf-r" style="transform:rotate(${-side * 90 * amt2}deg);">
          <rect x=${-half} y=${-t / 2} width=${half} height=${t} style="fill:${tone2};" />
          ${louvers(-half, half)}
        </g>
      </g>`;
}

/**
 * How far off the wall centre line the shutter badge sits, in canvas units.
 * Clear of the wall band, the hinged panels (which reach ~9) and the roll
 * curtain, so it never lands on the thing it is describing.
 */
export const SHUTTER_MARK_OFFSET = 22;

/**
 * A second offset for the badge, in **screen pixels**, applied on top of
 * {@link SHUTTER_MARK_OFFSET}.
 *
 * Two offsets because two things have to be cleared, and they are measured in
 * different units. The wall and the shutter panels are canvas units and shrink
 * with the plan; the badge is a fixed 22px and does not. With only the canvas
 * offset, a plan drawn on a large canvas in a narrow card pulls the badge so
 * close that its own circle covers the opening underneath — and the opening is
 * a tap target, so it stops being comfortably hittable.
 *
 * Sized against the badge's own radius (11px) plus air, so the opening stays
 * clear at any scale.
 */
export const SHUTTER_MARK_PIXEL_OFFSET = 14;

/**
 * The badge's own size, and its glyph's. In the same unit as
 * {@link SHUTTER_MARK_PIXEL_OFFSET} — screen pixels by default, canvas units
 * under `overlayScale: plan` (#148), which is why the offset above is sized
 * against it: both have to answer to the same choice or the badge lands on the
 * opening at one scale and floats away at another.
 */
export const SHUTTER_MARK_SIZE = 22;
export const SHUTTER_MARK_ICON_SIZE = 15;

/**
 * The direction the shutter badge is pushed, as a unit vector in **screen**
 * space — the opening's normal, mirrored by `flipV` like the drawn shutter,
 * then turned by the plan's own display rotation (issue #33), since the badge
 * lives in the HTML overlay and does not rotate with the SVG.
 */
export function shutterMarkNormal(
  o: Pick<Opening, "angle" | "flipV">,
  rot: number = 0,
): { x: number; y: number } {
  const s = o.flipV ? -1 : 1;
  const rad = (o.angle * Math.PI) / 180;
  const n = { x: -Math.sin(rad) * s, y: Math.cos(rad) * s };
  // The linear half of rotatePlanPoint: (x,y) → (−y,x) at 90°, and so on.
  if (rot === 90) return { x: -n.y, y: n.x };
  if (rot === 180) return { x: -n.x, y: -n.y };
  if (rot === 270) return { x: n.y, y: -n.x };
  const { cos, sin } = rotationBasis(rot);
  return { x: n.x * cos - n.y * sin, y: n.x * sin + n.y * cos };
}

/**
 * Where an opening's shutter badge sits, in plan coordinates (issue #74
 * follow-up).
 *
 * The badge is HTML, not SVG — it holds a real `ha-icon` and has to stay
 * upright and screen-sized — so the position is worked out here rather than
 * falling out of the symbol's own transform. It follows the shutter to the
 * outside of the wall: the offset is taken along the opening's normal and
 * mirrored by `flipV`, which is what moves the drawn shutter too.
 */
export function shutterMarkPoint(
  o: Pick<Opening, "x" | "y" | "angle" | "flipV" | "type" | "length" | "width">,
  offset: number = openingMarkOffset(o),
): { x: number; y: number } {
  const dy = (o.flipV ? -1 : 1) * offset;
  const rad = (o.angle * Math.PI) / 180;
  return { x: o.x - Math.sin(rad) * dy, y: o.y + Math.cos(rad) * dy };
}

/**
/**
 * The rectangle a transparent hit target has to cover for `o`, centred on it
 * and turned by its own `angle`.
 *
 * Every opening needs one, because the symbol itself is strokes — thin lines
 * and an arc — and `visiblePainted` hit-testing means a tap only counts when
 * it lands on a line. What differs is the shape: a wall opening's target is
 * its gap by a wall's thickness, which is the hole it stands in; a skylight's
 * is the rectangle it *is*. Sized off the wall for a skylight, the target was
 * a strip across the middle of a roof light three times as wide, so most of
 * the symbol you can plainly see was not the button.
 */
export function openingHitSize(
  o: Pick<Opening, "type" | "length" | "width">,
): { width: number; height: number } {
  return {
    width: Math.abs(o.length),
    height: openingIsSkylight(o) ? skylightWidth(o) : WALL_THICKNESS + 4,
  };
}

/**
 * How far off centre a badge has to sit to clear the symbol it describes.
 *
 * {@link SHUTTER_MARK_OFFSET} for anything in a wall, whose symbol is a band
 * a wall thick and whose shutter reaches a little past that — the offset is
 * measured to clear exactly those. A **skylight** has no such fixed extent: it
 * is a rectangle as wide as its author drew it, and a badge 22 units off its
 * centre lands squarely on the glass of any roof light bigger than a hatch,
 * covering the very thing it is reporting on and stealing its taps.
 *
 * So the skylight's is measured from its own edge instead, which keeps the
 * badge the same distance clear of the symbol at every size.
 */
export function openingMarkOffset(
  o: Pick<Opening, "type" | "length" | "width">,
): number {
  return openingIsSkylight(o) ? SHUTTER_MARK_OFFSET + skylightWidth(o) / 2 : SHUTTER_MARK_OFFSET;
}

/**
 * Whether an opening's shutter badge is shown when nobody has said: on with
 * both entities bound, off with the shutter alone (issue #293).
 *
 * With both bound the badge exists because the second entity is otherwise
 * invisible — the plan draws the shutter, but nothing says the symbol answers
 * to two different things, so press-and-hold is a gesture you would have to
 * already know about to find. A discoverability aid nobody switches on helps
 * nobody, so it is on.
 *
 * With the shutter alone there is no second thing to reveal, so it is opt-in,
 * on the terms of the opening's own badge ({@link hasOpeningMark}): a raised
 * roll-up leaves nothing on the plan but its track line. Defaulting it on here
 * would have put an icon beside every shutter-only window on plans that never
 * asked for one.
 */
export function shutterMarkDefault(o: Pick<Opening, "entity">): boolean {
  return !!o.entity;
}

/**
 * Whether an opening draws a shutter badge: a shutter bound, and the badge
 * switched on — see {@link shutterMarkDefault} for what unset means (issue #74
 * follow-up). Off is for the plan where every window has a shutter and the
 * icons become the loudest thing on it; the gestures keep working either way.
 */
export function hasShutterMark(
  o: Pick<Opening, "entity" | "shutterEntity" | "showShutterIcon">,
): boolean {
  return !!o.shutterEntity && (o.showShutterIcon ?? shutterMarkDefault(o));
}

/** Last-resort shutter glyphs, for an entity with no device class of its own. */
const SHUTTER_FALLBACK_ICON = { on: "mdi:window-shutter-open", off: "mdi:window-shutter" };

/**
 * The same, for an opening's own badge — a door reads as a door, glass as
 * glass.
 *
 * A skylight borrows the window's `-variant` pair rather than getting a glyph
 * of its own, because Material Design Icons has no roof window: the nearest
 * candidates are all buildings seen from outside, which say "house" where this
 * has to say "open or shut". The variant pair is the same sash drawn at an
 * angle, which is at least the right object — and a plan that wants better can
 * name one with {@link Opening.icon}.
 */
const OPENING_FALLBACK_ICON: Record<OpeningType, { on: string; off: string }> = {
  door: { on: "mdi:door-open", off: "mdi:door-closed" },
  window: { on: "mdi:window-open", off: "mdi:window-closed" },
  skylight: { on: "mdi:window-open-variant", off: "mdi:window-closed-variant" },
  // One glyph for both: a passage is never shut, so there is no pair to pick
  // from — the badge's colour still says what its entity is doing.
  passage: { on: "mdi:arrow-expand-horizontal", off: "mdi:arrow-expand-horizontal" },
};

/**
 * The badge glyph for one bound entity: the author's override first, then the
 * entity's **own** icon resolved exactly as Home Assistant resolves it —
 * registry override, then the icon on the state, then the domain/device-class
 * default — and a state-aware pair as the last resort.
 *
 * Shared by both badges an opening can draw, because "show whatever this
 * entity shows everywhere else in HA" is the same promise either time. `open`
 * is the already-inverted reading, so a sensor wired the other way round still
 * picks the right half of every pair.
 */
function markIcon(
  entityId: string,
  configured: string | undefined,
  st: { state: string; attributes?: Record<string, unknown> } | undefined,
  open: boolean,
  fallback: { on: string; off: string },
  registryIcon?: string,
): string {
  // The author's own choice first, as it is for a device (issue #106) — the
  // one candidate that is a decision rather than a default.
  const chosen = cssIcon(configured);
  if (chosen) return chosen;
  const registry = cssIcon(registryIcon);
  if (registry) return registry;
  const attr = cssIcon(st?.attributes?.icon);
  if (attr) return attr;
  return (
    entityDefaultIcon(entityId, st?.attributes?.device_class as string | undefined, open) ??
    (open ? fallback.on : fallback.off)
  );
}

/**
 * The glyph for an opening's shutter badge — the shutter entity's **own**
 * icon, resolved exactly as Home Assistant resolves it, so the badge shows
 * whatever that entity shows everywhere else in HA: the registry override
 * first, then the icon on the state, then the domain/device-class default.
 *
 * State-aware at every level: HA's own defaults are pairs (a `shutter` cover
 * reads `window-shutter-open` while open), so the glyph itself carries the
 * open/closed reading rather than only its colour. `open` is the already
 * inverted reading from {@link shutterAmount}, so a reed contact wired the
 * other way round still picks the right half of the pair.
 */
export function shutterMarkIcon(
  o: Pick<Opening, "shutterEntity" | "shutterIcon">,
  st: { state: string; attributes?: Record<string, unknown> } | undefined,
  open: boolean,
  registryIcon?: string,
): string {
  return markIcon(
    o.shutterEntity ?? "",
    o.shutterIcon,
    st,
    open,
    SHUTTER_FALLBACK_ICON,
    registryIcon,
  );
}

/**
 * Whether an opening draws a badge for its **own** entity (issue #154
 * follow-up).
 *
 * Off unless asked for, unlike the shutter's: the symbol already carries the
 * state for anything that stays on screen while it moves. A roll-up is the
 * case that doesn't — its curtain leaves the floor plane, so wide open there
 * is only a coloured track line left, which is a lot to read across a room.
 */
export function hasOpeningMark(o: Pick<Opening, "entity" | "showIcon">): boolean {
  return !!o.entity && (o.showIcon ?? false);
}

/**
 * The glyph for that badge — the opening entity's own icon, on the same terms
 * as the shutter's, falling back to a door/window pair for an entity with no
 * device class to speak for it.
 */
export function openingMarkIcon(
  o: Pick<Opening, "type" | "entity" | "icon">,
  st: { state: string; attributes?: Record<string, unknown> } | undefined,
  open: boolean,
  registryIcon?: string,
): string {
  return markIcon(
    o.entity ?? "",
    o.icon,
    st,
    open,
    OPENING_FALLBACK_ICON[o.type] ?? OPENING_FALLBACK_ICON.door,
    registryIcon,
  );
}

/**
 * Where that badge sits, and which way it is pushed: the mirror image of the
 * shutter's, on the other face of the wall.
 *
 * Not a style choice — it is what keeps the two badges apart. A shutter hangs
 * outside, so its badge follows it there; the opening belongs to the room, so
 * its own badge sits inside. An opening drawing both then has one on each
 * side, at any angle and under any `flipV`, without either having to know the
 * other exists.
 */
export function openingMarkPoint(
  o: Pick<Opening, "x" | "y" | "angle" | "flipV" | "type" | "length" | "width">,
): { x: number; y: number } {
  return shutterMarkPoint(o, -openingMarkOffset(o));
}

export function openingMarkNormal(
  o: Pick<Opening, "angle" | "flipV">,
  rot: number = 0,
): { x: number; y: number } {
  const n = shutterMarkNormal(o, rot);
  return { x: -n.x, y: -n.y };
}

/** Style options for {@link renderOpening}. */
export interface OpeningStyle {
  /** Independently resolved bottom-to-top multipane states. */
  panes?: { amount: number; active?: boolean; positionAware?: boolean }[];
  positionAware?: boolean;
  /** Base color of the jambs / leaf / swing arc. */
  color: string;
  /** Whether the opening is drawn open (default `true`). */
  open?: boolean;
  /**
   * How far open, 0..1, for partial rendering from a position-aware `cover`.
   * When omitted it falls back to the binary `open` (1 when open, else 0), so
   * existing callers are unaffected. See {@link resolveOpeningAmount}.
   */
  amount?: number;
  /**
   * How far a tilt-and-turn sash leans in (issue #409), 0..1: 1 tilted, 0 not.
   * A number rather than a flag so the card eases it like any other travel.
   * Hinged windows only, on the first leaf, which stays shut in its frame
   * while it leans. See {@link resolveOpeningTilted}.
   */
  tilt?: number;
  /** Entity-driven "actively open" state: tints the moving parts with `accent`. */
  active?: boolean;
  /**
   * Accent color used while `active`. Defaults to {@link SKIN_ACCENT} — the
   * skin's accent, falling back to the HA primary color when unskinned.
   */
  accent?: string;
  /**
   * Color of the moving parts while **not** `active` (issue #228). Defaults to
   * `color`, which is what every opening drew before this existed.
   *
   * Deliberately separate from `color` rather than reusing it: `color` also
   * draws the jambs and the static frame, and those must stay the wall's colour
   * whichever way the door is — recolouring them would turn the symbol from a
   * hole in a wall into a coloured shape. This is the leaf, the sash, the swing
   * arc, and a shutter that is down.
   */
  inactive?: string;
  /**
   * External roller shutter layered over the opening (issue #74): how far
   * open (0..1, see {@link shutterAmount}) and whether it wears the accent.
   * Rendered as the roll curtain on top of the sash.
   *
   * `accent` is the shutter's own — it may read differently from the sash it
   * covers — and falls back to the opening's. `flip` hangs hinged panels on
   * the sash's own side of the wall; the roll curtain ignores it, being drawn
   * symmetrically about the wall line.
   */
  shutter?: {
    amount: number;
    active?: boolean;
    style?: "roll" | "swing";
    accent?: string;
    flip?: boolean;
    /**
     * The hinged shutter's **other** panel, when it has a contact of its own
     * (issue #159) — the second half of a pair of persiane, one folded back
     * and one still across the glass. Omitted, both panels share `amount` and
     * `active`, which is what a single-sensor shutter has always drawn. The
     * roll curtain ignores it: a rolling slat band is one piece.
     */
    second?: { amount: number; active?: boolean };
  };
  /**
   * The opening's second leaf, when it has a sensor of its own — a biparting
   * slider's other panel (issue #145), or the other sash of a hinged double
   * (issue #159). Omitted — the only case before those issues — leaves both
   * leaves sharing `amount` and `active`, so a single-entity opening moves
   * symmetrically exactly as it always has. Ignored by anything with one leaf.
   */
  second?: { amount: number; active?: boolean };
}

/**
 * Render an opening as an SVG group centered at the origin, then translated
 * and rotated into place. The wall behind the opening is cut away by the host via
 * an SVG mask (see {@link renderWallMask}), so this draws only the symbol — jambs,
 * swing arc and the moving leaf/sash, which carry CSS classes so the host's styles
 * can transition them smoothly between open and closed.
 */
export function renderOpening(o: Opening, style: OpeningStyle): SVGTemplateResult {
  const panes = windowPanes(o);
  if (panes.length) {
    // A plan cannot show stacked glazing: show the most-open moving sash.
    const i = panes.reduce((best, p, n) =>
      p.motion !== "fixed" && (best < 0 || (style.panes?.[n]?.amount ?? 0) > (style.panes?.[best]?.amount ?? 0)) ? n : best, -1);
    const pane = panes[Math.max(0, i)];
    const state = { ...style, ...style.panes?.[Math.max(0, i)], panes: undefined };
    const symbol = renderOpening(paneOpening(o, pane), state);
    // Vertical sash travel disappears when viewed from above. An arrow marks
    // an open sash and its travel direction without changing its 3D geometry.
    const sliding = pane.motion === "slide-up" || pane.motion === "slide-down";
    const amount = Math.max(0, Math.min(1, state.amount ?? (state.open ? 1 : 0)));
    if (!sliding || amount === 0) return symbol;
    const direction = pane.motion === "slide-up" ? 1 : -1;
    return svg`${symbol}<g class="fp-pane-slide-direction" transform="translate(${o.x} ${o.y}) rotate(${o.angle})"
      stroke=${cssColorOr(state.active ? state.accent ?? SKIN_ACCENT : state.color, SKIN_ACCENT)}
      stroke-width="2" fill="none" pointer-events="none">
      <path transform="scale(1 ${direction})" d="M 0 8 L 0 -8 M -4 -3 L 0 -8 L 4 -3" />
    </g>`;
  }
  const { color, open = true, active = false, accent = SKIN_ACCENT } = style;
  const half = o.length / 2;
  const cutH = WALL_THICKNESS + 4;
  // The moving parts take the accent color when actively open (sensor-driven).
  // Sanitised: color/accent are config-supplied and land in `style="stroke/fill:…"`.
  // Sanitised here rather than left to `cssColorOr` below, which falls back to
  // the *accent* — the colour this symbol wears when it is open. `inactive` is
  // documented to default to `color`, so a value cssColor refuses has to land
  // on the wall colour; passing it through raw drew a shut door as an open one
  // on nothing worse than a typo.
  const shut = cssColor(style.inactive) ?? color;
  // Fraction open (0..1) drives partial swing/slide. Defaults to the binary
  // `open` so callers that don't pass `amount` render exactly as before.
  const amt = Math.max(0, Math.min(1, style.amount ?? (open ? 1 : 0)));
  // The second leaf's own state, when it has a sensor of its own (issues #145,
  // #159). Omitted it mirrors the first, which is what every opening drew
  // before there was a second sensor to read. Resolved here rather than inside
  // a branch because two shapes now have two leaves — sliding panels and a
  // hinged double — and both read the same pair.
  const amt2 = style.second ? Math.max(0, Math.min(1, style.second.amount)) : amt;
  /**
   * The colour a leaf wears, from what it is *doing* rather than from what its
   * sensor says (issue #228).
   *
   * `active` and "drawn shut" agree for every entity-bound opening, which is
   * why this started life as `active ? accent : shut`. They come apart with no
   * entity: a swing door with no sensor is drawn **open** by the static
   * floor-plan convention ({@link openingDefaultOpen}) and is never active, so
   * reading "not active" as "closed" painted a wide-open door in the colour
   * that is documented to mean shut.
   *
   * Asking the amount instead makes the option mean what it says on all four
   * corners: an unbound window (drawn shut) wears it, an unbound door (drawn
   * open) does not, and a bound opening is unchanged either way. It also gets
   * the per-leaf case right for free — a double with one sash open and one shut
   * paints each from its own amount, which a single `active` flag could not
   * express.
   */
  const leafTone = (isActive: boolean, a: number) =>
    cssColorOr(isActive ? accent : a === 0 ? shut : color, SKIN_ACCENT);
  const tone = leafTone(active, amt);
  const tone2 = style.second ? leafTone(!!style.second.active, amt2) : tone;

  let body: SVGTemplateResult;
  if (openingIsSkylight(o)) {
    // A hole in the ceiling, seen from below. The only opening in this file
    // with two plan dimensions, and the only one drawn *over* the floor rather
    // than in a gap sawn out of a wall — nothing cuts the wall band for it,
    // because it stands in no wall (see renderWallMask).
    //
    // Four marks, and each is doing a job:
    //
    // - the **kerb**, a plain rectangle in the wall's own colour, because that
    //   is what the hole is lined with and what makes it read as structure
    //   rather than as a rug;
    // - the **diagonals**, dashed. This is the convention that says "above the
    //   cut plane" on a floor plan, and it is the only thing in the symbol
    //   that distinguishes a roof light from a rectangular piece of furniture
    //   at a glance. Dashed, because everything overhead is;
    // - the **sash**, which foreshortens as it opens. A velux is hinged at its
    //   head and swings out, so from directly below you do not see it sweep
    //   anywhere — you see it get shorter, until wide open it is the edge-on
    //   sliver next to its own hinge. That is the whole animation, and it is
    //   the honest one: a plan view of a top-hung sash has nowhere else to go.
    //   The same reasoning as the awning branch below, one axis further round;
    // - the **hinge line**, thicker, along the head edge, so a shut skylight
    //   still says which way it opens. `flipV` turns the sash to the other
    //   edge, exactly as it does for every other opening.
    const halfL = half;
    const halfW = skylightWidth(o) / 2;
    // The glass sits inside the kerb, and the inset is a fraction of the
    // smaller side rather than a constant: a constant swallowed a small roof
    // light whole and was invisible on a large one.
    const inset = Math.max(1.5, Math.min(4, Math.min(halfL, halfW) * 0.18));
    const gl = Math.max(0.5, halfL - inset);
    const gw = Math.max(0.5, halfW - inset);
    // How much of the aperture the sash still covers. Not down to zero: fully
    // open it is a sash seen edge-on, which is a sliver and not nothing, and
    // a pane that vanished read as a skylight that had been deleted.
    const paneH = gw * 2 * (1 - amt * 0.82);
    body = svg`
        <!-- the kerb -->
        <rect x=${-halfL} y=${-halfW} width=${halfL * 2} height=${halfW * 2}
              fill="none" stroke=${color} stroke-width="2" />
        <!-- "above you": the plan convention for anything overhead -->
        <line x1=${-gl} y1=${-gw} x2=${gl} y2=${gw}
              stroke=${color} stroke-width="1" stroke-dasharray="4 4" opacity="0.55" />
        <line x1=${-gl} y1=${gw} x2=${gl} y2=${-gw}
              stroke=${color} stroke-width="1" stroke-dasharray="4 4" opacity="0.55" />
        <!-- the sash, foreshortening toward its hinge as it swings out -->
        <rect x=${-gl} y=${-gw} width=${gl * 2} height=${paneH}
              fill="none" stroke=${tone} stroke-width="1.5"
              stroke-dasharray=${amt > 0.02 ? "5 4" : nothing} />
        <!-- the head it is hung from -->
        <line x1=${-gl} y1=${-halfW} x2=${gl} y2=${-halfW}
              stroke=${tone} stroke-width="2.5" />`;
  } else if (openingIsPassage(o)) {
    // A gap with nothing in it (issue #309). The wall mask has already cut
    // the hole, and the hole is the whole symbol: no jambs, no leaf, no arc.
    // The group is still emitted, so the gap keeps its `data-id` for CSS and
    // anything layered over it — a shutter — still has a frame to sit in.
    body = svg``;
  } else if (openingMotion(o) === "swing") {
    // One symbol for every hinged opening. A single-sash window (issue #73)
    // and a plain door draw the same thing; so do a double door and a pair of
    // casement leaves. The differences are the leaf count and the jambs, so
    // those are what this branch decides — rather than three near-copies of
    // the same markup, which is how the door came to have no way of being a
    // double at all.
    const two = openingSash(o) === "double";
    // One leaf spans the opening; two split it. A single sash may also be
    // narrower than its frame (issue #218), the rest of which is fixed glass.
    // The arc radius follows, because it is the path the leaf's own tip
    // sweeps — a half-width sash sweeps a half-width quarter-circle.
    const span = openingSashSpan(o);
    const leafW = two ? half : o.length * span;
    const arcLen = (Math.PI / 2) * leafW;
    // Revealed via stroke-dashoffset so each arc "draws on" as its leaf opens.
    // Each arc is drawn from its own leaf's state, so a pair of casement sashes
    // with a contact each traces two different arcs (issue #159).
    const arc = (d: string, tn: string, a: number) => svg`<path class="fp-door-arc" d=${d}
              fill="none" stroke-width="1.5" stroke-dasharray=${arcLen}
              style="stroke:${tn};stroke-dashoffset:${arcLen * (1 - a)};" />`;
    // Jambs are what say "glass": a door is drawn by its leaf and arc alone,
    // and that is what tells the two symbols apart at a glance.
    const jambs =
      o.type === "window"
        ? svg`
        <line x1=${-half} y1=${-cutH / 2} x2=${-half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <line x1=${half} y1=${-cutH / 2} x2=${half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />`
        : nothing;
    body = svg`
        ${jambs}
        ${
          two
            ? // Two leaves hinged at opposite jambs, meeting in the middle when
              // shut and each tracing its own quarter circle outward.
              svg`${arc(`M 0 0 A ${half} ${half} 0 0 0 ${-half} ${-half}`, tone, amt)}${arc(
                `M 0 0 A ${half} ${half} 0 0 1 ${half} ${-half}`,
                tone2,
                amt2
              )}`
            : // Hinged at the −x jamb, so the tip starts `leafW` along the wall
              // and ends `leafW` out from it. At full span that is exactly the
              // arc this drew before `sashSpan` existed.
              arc(`M ${-half + leafW} 0 A ${leafW} ${leafW} 0 0 0 ${-half} ${-leafW}`, tone, amt)
        }
        ${
          // The pane the sash does not cover: fixed glass, drawn in the base
          // colour because it never opens and so is never the active part.
          // Nothing at full span, which is every opening that predates this.
          span < 1
            ? svg`<line x1=${-half + leafW} y1="0" x2=${half} y2="0"
              stroke=${color} stroke-width=${o.type === "window" ? 1.5 : 2.5} />`
            : nothing
        }
        ${tiltMark(o, style.tilt, two ? half : leafW, half, tone)}
        <!-- leaf hinged at the left jamb (flipH mirrors it to the right one) -->
        <g transform="translate(${-half} 0)">
          <g class="fp-door-leaf" style="transform:rotate(${-90 * amt}deg);">
            <rect x="0" y="-1.25" width=${leafW} height="2.5" style="fill:${tone};" />
          </g>
        </g>
        ${
          two
            ? // The other leaf, on its own sensor when it has one (issue #159):
              // a casement pair with a contact per sash draws left-open /
              // right-shut, exactly as a two-sensor slider parts unevenly.
              svg`<g transform="translate(${half} 0)">
          <g class="fp-leaf-r" style="transform:rotate(${90 * amt2}deg);">
            <rect x=${-half} y="-1.25" width=${half} height="2.5" style="fill:${tone2};" />
          </g>
        </g>`
            : nothing
        }
      `;
  } else if (openingMotion(o) === "fixed") {
    // A window that does not open (issue #218): a bay window, a picture
    // window, a sealed pane. Jambs and glass, no leaf, no arc, no track —
    // there is nothing here that could move, which is the whole statement.
    //
    // Drawn from `color` rather than `tone` on purpose: `tone` is the accent a
    // moving part wears while it is open, and this one is never either. A
    // fixed pane with a contact bound to it (people do bind them, for the tap
    // target and the badge) must not light up as though it had swung.
    const t = o.type === "window" ? 1.5 : 2.5; // glass vs solid panel
    body = svg`
        ${
          o.type === "window"
            ? svg`
        <line x1=${-half} y1=${-cutH / 2} x2=${-half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <line x1=${half} y1=${-cutH / 2} x2=${half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />`
            : nothing
        }
        <line x1=${-half} y1="0" x2=${half} y2="0"
              stroke=${color} stroke-width=${t} />`;
  } else if (openingMotion(o) === "awning") {
    // Top-hinged window (issue #272): hinged at its head, swinging out at the
    // sill. "My windows are hinged at the top and swing out at the bottom."
    //
    // Every other opening we draw rotates *within* the plan — a casement
    // sweeps an arc across the floor, a slider travels along the wall. This one
    // rotates about a horizontal axis and leaves the plan altogether, so the
    // plan view is the sash seen edge-on: a blade projecting from the wall,
    // narrowing as it goes because you are looking along it, with the hinge
    // knuckles left behind on the wall line and the glass it vacated drawn as
    // a broken line.
    //
    // Only `amount` drives it. `sash` and `flipH` are meaningless here (there
    // is no hinge jamb to pick and no second leaf to hang), while `flipV` falls
    // out of the mirror every opening already gets — which is also how you draw
    // a bottom-hinged hopper that opens inward.
    const hingeW = Math.min(12, o.length * 0.16);
    const hingeH = 5;
    // Knuckle centres, tucked just inside each jamb.
    const hx = half - hingeW / 2 - 1;
    // The blade spans between the knuckles, and projects with `amt`. Capped
    // against the opening's own half-length so a wide window does not throw a
    // blade halfway across the room.
    const bx = Math.max(0, hx - hingeW / 2);
    const depth = Math.min(half * 0.62, 34) * amt;
    // Capped against the blade's own half-width. A tiny opening leaves almost
    // no room between the knuckles — `bx` reaches 0 below about 3.5 units —
    // and an uncapped taper then pulls the far corners past each other, so the
    // "trapezoid" crosses itself and draws inverted. Nothing that small is
    // legible on a plan, but the editor's Length field allows it, and a shape
    // that folds through itself is not a drawing of anything. The cap only
    // engages under ~4.5 units; at every size you would actually draw, the
    // taper is well under it.
    const taper = Math.min(depth * 0.16, bx * 0.4);
    const openNow = amt > 0.02;
    body = svg`
        <!-- jambs, as any window -->
        <line x1=${-half} y1=${-cutH / 2} x2=${-half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <line x1=${half} y1=${-cutH / 2} x2=${half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <!-- The glass line: solid while the sash is shut and sitting in it,
             broken once the sash has swung out and left the gap behind. -->
        <line x1=${-half} y1="0" x2=${half} y2="0"
              stroke=${tone} stroke-width="1.5"
              stroke-dasharray=${openNow ? "6 4" : nothing} />
        ${
          openNow
            ? // A polyline, not a polygon, and that is the whole point of the
              // broken line above it. A closed shape strokes its own base back
              // along y=0 — straight over the dashes, solid — and the only
              // glass left uncovered would be the sliver outside `bx`, which
              // is exactly where the knuckles sit. The line would have been
              // dashed in the markup and solid on the screen at every size.
              svg`<polyline
                    points="${-bx},0 ${-bx + taper},${-depth} ${bx - taper},${-depth} ${bx},0"
                    fill="none" stroke=${tone} stroke-width="1.5"
                    stroke-linejoin="round" />`
            : nothing
        }
        <!-- Hinge knuckles, drawn whether or not it is open: they are what says
             this window is top-hung rather than fixed when it happens to be
             shut, and the request asked for them by name. -->
        ${[-hx, hx].map(
          (cx) => svg`
          <rect x=${cx - hingeW / 2} y=${-hingeH / 2} width=${hingeW} height=${hingeH}
                fill="none" stroke=${tone} stroke-width="1.25" />
          <line x1=${cx} y1=${-hingeH / 2} x2=${cx} y2=${hingeH / 2}
                stroke=${tone} stroke-width="1.25" />`
        )}`;
  } else if (openingMotion(o) === "roll") {
    // Roll-up cover — garage door, roller shutter (issues #45 / #47). Unlike a
    // slider nothing travels along the wall: the curtain leaves the floor
    // plane, so the slatted band thins toward the track line as it opens and
    // vanishes fully open, leaving jambs + track. Distinct at a glance from
    // both the giant swing leaf and the slide panel.
    body = svg`
        <!-- jambs -->
        <line x1=${-half} y1=${-cutH / 2} x2=${-half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <line x1=${half} y1=${-cutH / 2} x2=${half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <!-- Track: stays when the curtain is up so the gap still reads as an
             opening — and wears the accent while the cover is open or moving
             (issue #154). Wide open the curtain has scaled away to nothing, so
             this line is the *only* mark left: drawn in the base colour it read
             exactly like a shut garage, which is the one thing it must not do.
             Full strength when accented, since a 0.6 tint of the accent reads
             as neither colour. -->
        <line x1=${-half} y1="0" x2=${half} y2="0"
              stroke=${tone} stroke-width="0.75" opacity=${active ? 1 : 0.6} />
        ${rollCurtain(o.length, tone, amt)}`;
  } else {
    // Sliding — the last of the three motions, so the fallback.
    // A sliding door / window: panel(s) sit in the opening and travel *along* the
    // wall. Closed, they fill the gap; open, they slide aside (single), stack
    // (bypass) or part (biparting). No swing arc. A sliding *window*'s panels are
    // drawn as a thin glass line so it reads as glass rather than a solid door.
    const t = o.type === "window" ? 1.5 : 2.5; // glass vs solid panel
    const jambs = svg`
        <line x1=${-half} y1=${-cutH / 2} x2=${-half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />
        <line x1=${half} y1=${-cutH / 2} x2=${half} y2=${cutH / 2}
              stroke=${color} stroke-width="2" />`;
    const sliderStyle = sliderStyleOf(o);
    if (sliderStyle === "bypass") {
      // Double bypass: two half-width panels on parallel tracks. The moving
      // (back) panel slides left to stack behind the fixed (front) panel.
      const off = 1.75; // half the gap between the two tracks
      const shift = -half * amt;
      body = svg`
        ${jambs}
        <!-- tracks -->
        <line x1=${-half} y1=${-off} x2=${half} y2=${-off}
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <line x1=${-half} y1=${off} x2=${half} y2=${off}
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <!-- fixed panel: left half, front track -->
        <rect x=${-half} y=${off - t / 2} width=${half} height=${t} style="fill:${tone};" />
        <!-- moving panel: right half, back track -->
        <g class="fp-slide-panel" style="transform:translateX(${shift}px);">
          <rect x="0" y=${-off - t / 2} width=${half} height=${t} style="fill:${tone};" />
        </g>`;
    } else if (sliderStyle === "biparting") {
      // Biparting: two half-width panels meet at the centre and part, each
      // recessing into the wall on its own side (left panel → left, right → right).
      body = svg`
        ${jambs}
        <!-- track -->
        <line x1=${-half} y1="0" x2=${half} y2="0"
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <g class="fp-slide-panel" style="transform:translateX(${-half * amt}px);">
          <rect x=${-half} y=${-t / 2} width=${half} height=${t} style="fill:${tone};" />
        </g>
        <g class="fp-slide-panel" style="transform:translateX(${half * amt2}px);">
          <rect x="0" y=${-t / 2} width=${half} height=${t} style="fill:${tone2};" />
        </g>`;
    } else if (sliderStyle === "biparting-bypass") {
      // Biparting over fixed panels (issue #145) — the patio / bay slider. The
      // opening divides into four: a fixed panel at each jamb on the front
      // track, and two moving panels on the back track that meet in the middle
      // and part until each sits over the fixed panel on its side. Nothing
      // recesses into the wall, so travel is a quarter of the opening rather
      // than half, and even wide open the outer quarters stay glazed — which is
      // the whole difference from `biparting` and the reason it can't be faked
      // by clamping that one's travel.
      const off = 1.75; // half the gap between the two tracks, as in bypass
      const q = half / 2; // one panel: the opening splits into four
      body = svg`
        ${jambs}
        <!-- tracks -->
        <line x1=${-half} y1=${-off} x2=${half} y2=${-off}
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <line x1=${-half} y1=${off} x2=${half} y2=${off}
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <!-- fixed panels: outer quarters, front track. Never accented, even
             wide open — the accent marks what has moved, and lighting these
             would accent exactly the half that is still glazed shut. -->
        <rect x=${-half} y=${off - t / 2} width=${q} height=${t} fill=${color} />
        <rect x=${half - q} y=${off - t / 2} width=${q} height=${t} fill=${color} />
        <!-- moving panels: inner quarters, back track -->
        <g class="fp-slide-panel" style="transform:translateX(${-q * amt}px);">
          <rect x=${-q} y=${-off - t / 2} width=${q} height=${t} style="fill:${tone};" />
        </g>
        <g class="fp-slide-panel" style="transform:translateX(${q * amt2}px);">
          <rect x="0" y=${-off - t / 2} width=${q} height=${t} style="fill:${tone2};" />
        </g>`;
    } else if (sliderStyle === "converging") {
      // Two moving panels and nothing else (issue #145) — the slider whose
      // leaves are both operable. They ride parallel tracks, so neither blocks
      // the other, and they travel *toward* each other until they stack over
      // the middle half: the mirror image of `biparting-bypass`, which clears
      // the middle and leaves the ends glazed.
      //
      // Travel is a quarter, not a panel's full width, and that is the whole
      // design of this style. A leaf physically can slide its own width, right
      // across its neighbour — but then two open leaves simply swap sides and
      // cover the opening again, which is the one thing a floor plan must not
      // draw. Parking each at the halfway point makes both-open the case it
      // reads as: stacked in the middle, a quarter clear at each jamb. The
      // price is that a single open leaf draws a quarter clear rather than the
      // half it could reach, and that is the right way round — under-promising
      // the gap you can walk through beats inventing one that isn't there.
      const off = 1.75; // half the gap between the two tracks, as in bypass
      const q = half / 2; // each panel parks over the middle half
      body = svg`
        ${jambs}
        <!-- tracks -->
        <line x1=${-half} y1=${-off} x2=${half} y2=${-off}
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <line x1=${-half} y1=${off} x2=${half} y2=${off}
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <!-- both panels move, so both take the accent on their own state:
             front track travels right, back track left, and they meet. -->
        <g class="fp-slide-panel" style="transform:translateX(${q * amt}px);">
          <rect x=${-half} y=${off - t / 2} width=${half} height=${t} style="fill:${tone};" />
        </g>
        <g class="fp-slide-panel" style="transform:translateX(${-q * amt2}px);">
          <rect x="0" y=${-off - t / 2} width=${half} height=${t} style="fill:${tone2};" />
        </g>`;
    } else {
      // Single panel: fills the opening closed, slides fully aside when open.
      const shift = o.length * amt;
      body = svg`
        ${jambs}
        <!-- track -->
        <line x1=${-half} y1="0" x2=${half} y2="0"
              stroke=${color} stroke-width="0.75" opacity="0.6" />
        <g class="fp-slide-panel" style="transform:translateX(${shift}px);">
          <rect x=${-half} y=${-t / 2} width=${o.length} height=${t} style="fill:${tone};" />
        </g>`;
    }
  }
  // Orientation mirrors are applied as a single scale wrapper inside the
  // place-into-position transform, so the base symbol (drawn once, centered at
  // the origin) reflects into any of the four hinge/swing orientations.
  // External shutter layer (issue #74): the roll curtain rides on top of the
  // sash so a shut shutter visibly covers an open window. Its own
  // active/accent state is independent of the window's.
  if (style.shutter) {
    // A shutter that is down follows the opening's closed colour, the way one
    // that is up follows its accent (issue #228).
    const shutterAmt = Math.max(0, Math.min(1, style.shutter.amount));
    // Same rule as the leaf above, with the shutter's own accent: a shutter is
    // "shut" when it is down, not merely when its contact is quiet.
    const shutterLeaf = (isActive: boolean | undefined, a: number) =>
      cssColorOr(isActive ? (style.shutter!.accent ?? accent) : a === 0 ? shut : color, SKIN_ACCENT);
    const shutterTone = shutterLeaf(style.shutter.active, shutterAmt);
    // The hinged pair's other panel, on its own contact when it has one
    // (issue #159); without one it folds with the first, as before.
    const second = style.shutter.second;
    const shutterAmt2 = second ? Math.max(0, Math.min(1, second.amount)) : shutterAmt;
    const shutterTone2 = second ? shutterLeaf(second.active, shutterAmt2) : shutterTone;
    body = svg`${body}${
      // A roof light's blind is neither of the wall shapes: it is neither a
      // band on the wall line nor a pair of panels beside the jambs, but a
      // sheet drawn across the aperture you are looking down into. It also
      // ignores `shutterStyle` — there is only the one way a velux blind
      // travels, and offering a hinged one would be offering a shutter that
      // folds back against a roof.
      openingIsSkylight(o)
        ? skylightBlind(o.length, skylightWidth(o), shutterTone, shutterAmt)
        : style.shutter.style === "swing"
        ? swingShutter(
            o.length,
            cutH,
            shutterTone,
            shutterAmt,
            style.shutter.flip ? -1 : 1,
            shutterTone2,
            shutterAmt2
          )
        : svg`${
            // Up or moving, the track wears the shutter's accent (issue #375),
            // as a roll-up door's does (#154): fully raised the curtain has
            // scaled away, and without this line the colour only ever showed
            // part-way down. Shut, the band covers the line, so none is drawn.
            style.shutter.active
              ? svg`<line x1=${-half} y1="0" x2=${half} y2="0"
                    stroke=${shutterTone} stroke-width="0.75" />`
              : nothing
          }${rollCurtain(o.length, shutterTone, shutterAmt)}`
    }`;
  }
  const { sx, sy } = openingMirror(o);
  return svg`<g class=${`fp-opening fp-opening-${cssIdent(o.type) ?? "unknown"}`}
                data-id=${cssIdent(o.id) ?? nothing}
                data-entity=${cssEntityId(o.entity) ?? nothing}
                transform="translate(${o.x} ${o.y}) rotate(${o.angle})">
      <g transform="scale(${sx} ${sy})">${body}</g>
    </g>`;
}

// ---- whole-plan rotation (issue #33) ---------------------------------------
//
// The card can display the plan rotated in 90° steps — a landscape plan on a
// portrait wall tablet — without touching any stored coordinate. The SVG
// layers rotate via one group transform; the HTML overlay (badges, labels,
// text) is repositioned point-by-point instead, so icons and text stay
// upright. The editor always shows the plan as drawn.

export type PlanRotation = 0 | 90 | 180 | 270;

/** Coerce a config `rotation` to a supported step; anything else means 0. */
export function normalizePlanRotation(v: unknown): PlanRotation {
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  const r = ((v % 360) + 360) % 360;
  return r === 90 || r === 180 || r === 270 ? r : 0;
}

/**
 * The rotation a plan is actually drawn at, given which way the screen is
 * (issue #237).
 *
 * `rotation` is the answer for both orientations until one of the two
 * overrides says otherwise, so a config that sets neither behaves exactly as
 * it did before this existed — including a config that sets no rotation at
 * all, which is most of them. An override written with no value at all
 * (`rotationPortrait:`, which YAML parses to `null`) counts as not set.
 *
 * `portrait` is `undefined` where the question cannot be asked (a card
 * rendered without a window, which is every test in this suite and the
 * server-side pass in some setups). That falls back to `rotation` rather than
 * guessing an orientation, because guessing wrong rotates the plan.
 */
export function resolvePlanRotation(
  c: Pick<FloorplanCardConfig, "rotation" | "rotationPortrait" | "rotationLandscape">,
  portrait?: boolean
): PlanRotation {
  const base = normalizePlanRotation(c.rotation);
  if (portrait === undefined) return base;
  const override = portrait ? c.rotationPortrait : c.rotationLandscape;
  // `== null`, not `=== undefined`: a key written with no value —
  // `rotationPortrait:` — parses to `null`, and the card's own numeric guard
  // lets it through (it only rejects non-numbers that are not nullish, the
  // same way an empty `trackers:` is treated as unset rather than malformed).
  // Read as a value it would normalize to 0 and *silently override* the base
  // rotation, which is the one thing an unset override must never do.
  return override == null ? base : normalizePlanRotation(override);
}

/**
 * The angle a device badge or text is drawn at on a plan displayed at `rot`
 * (issue #387).
 *
 * Unturned, a badge stays upright under rotation, so a rotated plan is still
 * readable. A badge given an angle of its own was turned to line up with
 * something in the drawing — an LED strip along a diagonal wall — and that
 * line turns with the plan, so the badge has to turn with it. Any angle but 0
 * counts, including 360: that is the way to have a badge drawn straight along
 * a horizontal wall follow the plan too, since 0 cannot tell "upright" from
 * "aligned with the x axis".
 */
export function overlayAngle(angle: number, rot: number): number {
  return angle === 0 ? 0 : angle + rot;
}

/**
 * {@link overlayAngle} for text, which also has to stay readable: turned with
 * the plan, a label drawn along a wall can end up upside down, so it is
 * flipped half a turn to read along the same line the right way up. Only on a
 * rotated display — on the plan as drawn the angle is exactly what was set.
 */
export function textOverlayAngle(angle: number, rot: number): number {
  const a = overlayAngle(angle, rot);
  if (a === 0 || rot % 360 === 0) return a;
  const r = (((a + 180) % 360) + 360) % 360 - 180; // -180 ≤ r < 180
  return r > 90 ? r - 180 : r < -90 ? r + 180 : r;
}

/**
 * The two ways a `MediaQueryList` can be listened to. Duck-typed rather than
 * taking the DOM interface, so this is reachable from a node test — which is
 * the whole reason it is a function instead of four lines inside the card's
 * `connectedCallback` (issue #237).
 */
export interface OrientationQuery {
  addEventListener?: (type: "change", fn: (e: { matches: boolean }) => void) => void;
  removeEventListener?: (type: "change", fn: (e: { matches: boolean }) => void) => void;
  addListener?: (fn: (e: { matches: boolean }) => void) => void;
  removeListener?: (fn: (e: { matches: boolean }) => void) => void;
}

/**
 * Subscribe to a media query, returning the matching unsubscribe (issue #237).
 *
 * `MediaQueryList` has only been an `EventTarget` since Safari 14 / Chrome 39;
 * older WebViews carry the deprecated `addListener` alone. That matters here
 * more than it usually would, because the devices this feature exists for —
 * wall tablets, an old phone propped in a hallway — are exactly the ones
 * likely to be running one, and calling a missing method would throw out of
 * `connectedCallback` and take the card's whole render with it.
 *
 * Add and remove are chosen the same way, so a listener registered through the
 * legacy API is removed through it too: crossing them leaves the listener
 * attached to a card that is gone.
 *
 * Where neither exists this subscribes to nothing and returns a no-op. The
 * card reads the query's current value *before* calling this, so that case is
 * still right on load — it just stops following the device being turned.
 */
export function subscribeOrientation(
  q: OrientationQuery,
  fn: (e: { matches: boolean }) => void
): () => void {
  if (typeof q.addEventListener === "function") {
    q.addEventListener("change", fn);
    return () => q.removeEventListener?.("change", fn);
  }
  if (typeof q.addListener === "function") {
    q.addListener(fn);
    return () => q.removeListener?.(fn);
  }
  return () => {};
}

/**
 * Where the floor switcher should be anchored (issue #281), or `undefined` for
 * the top-right corner it has always used.
 *
 * A position is only usable if both halves are real numbers — a half-written
 * `floorSwitcher: { x: 100 }` is not a point, and placing it at an implied 0
 * would drop the switcher in the top-left corner with nothing saying why.
 */
export function floorSwitcherAnchor(
  c: Pick<FloorplanCardConfig, "floorSwitcher">,
): { x: number; y: number } | undefined {
  const p = c.floorSwitcher;
  if (!p || typeof p !== "object") return undefined;
  const x = switcherCoord(p.x);
  const y = switcherCoord(p.y);
  return x === undefined || y === undefined ? undefined : { x, y };
}

/**
 * One coordinate, or `undefined` if it is not a number anyone wrote on purpose.
 *
 * Checks the type before coercing, because `Number()` is far too willing:
 * `null`, `""`, `false` and `[]` all come back as 0. YAML produces the first
 * two for a key written with no value — `floorSwitcher: { x:, y: 100 }` — and
 * reading that as 0 would silently park the switcher on the left edge while
 * the guard above claimed to have rejected it. A numeric *string* is still
 * accepted: YAML hands those over freely and they are a real number someone
 * typed.
 */
function switcherCoord(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string" || v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Axis-aligned bounds of the rotated plan, including intermediate orbit angles. */
export function rotatedCanvasSize(
  w: number,
  h: number,
  rot: number
): { w: number; h: number } {
  const { cos, sin } = rotationBasis(rot);
  return { w: Math.abs(cos) * w + Math.abs(sin) * h, h: Math.abs(sin) * w + Math.abs(cos) * h };
}

/**
 * Map a plan *direction* into the rotated (displayed) frame (issue #280).
 *
 * The overlay is HTML, so unlike the SVG it is never transformed as a whole —
 * each anchor is remapped instead, which is what keeps badges and labels
 * upright at any rotation. That is right for a glyph and wrong for a bearing:
 * an angle like a motion sensor's ripple direction describes where the sensor
 * looks *in the room*, so when the plan turns under it the angle has to turn
 * too, or the cone points at a different wall than the one it was aimed at.
 *
 * Degrees clockwise from plan-north, matching how {@link rotatePlanPoint} turns
 * the plan: at 90° the top of the plan becomes the right of the screen, so a
 * bearing of 0 becomes 90. The result is normalised into 0..360 so callers can
 * hand it straight to CSS.
 */
export function rotatePlanAngle(angle: number, rot: number): number {
  const a = cssNumber(angle, 0) + rot;
  return ((a % 360) + 360) % 360;
}

/** Map a plan point into the rotated (displayed) frame. */
export function rotatePlanPoint(
  x: number,
  y: number,
  w: number,
  h: number,
  rot: number
): { x: number; y: number } {
  switch (rot) {
    case 90:
      return { x: h - y, y: x };
    case 180:
      return { x: w - x, y: h - y };
    case 270:
      return { x: y, y: w - x };
    case 0:
      return { x, y };
    default: {
      const { cos, sin } = rotationBasis(rot);
      const d = rotatedCanvasSize(w, h, rot);
      return { x: (x - w / 2) * cos - (y - h / 2) * sin + d.w / 2,
        y: (x - w / 2) * sin + (y - h / 2) * cos + d.h / 2 };
    }
  }
}

/**
 * SVG group transform realizing {@link rotatePlanPoint} for whole layers, or
 * "" for the unrotated plan. Matches the point mapping exactly — the overlay
 * (HTML, remapped per point) and the drawing (SVG, one transform) must land
 * on the same pixels or badges drift off their walls.
 */
export function planRotationTransform(w: number, h: number, rot: number): string {
  switch (rot) {
    case 90:
      return `translate(${h} 0) rotate(90)`;
    case 180:
      return `translate(${w} ${h}) rotate(180)`;
    case 270:
      return `translate(0 ${w}) rotate(-90)`;
    case 0:
      return "";
    default: {
      const d = rotatedCanvasSize(w, h, rot);
      return `translate(${d.w / 2} ${d.h / 2}) rotate(${rot}) translate(${-w / 2} ${-h / 2})`;
    }
  }
}

/**
 * How bright the plan should be for a given sun elevation (issue #113).
 *
 * `sun.sun`'s `elevation` is the signal rather than sunrise/sunset timestamps:
 * Home Assistant already computes it continuously from the instance's own
 * latitude, longitude and clock, so it is smooth by construction and it comes
 * from the **server**. A phone in another timezone showing the same dashboard
 * therefore sees the same picture, which is the point of the issue.
 *
 * The ramp spans civil twilight ({@link SUN_ELEVATION_NIGHT} to
 * {@link SUN_ELEVATION_DAY}) — roughly the hour around sunrise and sunset when
 * the light outside actually changes. Smoothstepped rather than linear so the
 * rate eases in and out instead of cornering at each end.
 *
 * A missing or unreadable elevation returns `max`: an outage should leave the
 * plan at full brightness, never stuck dark with no way to tell why.
 */
export function sunBrightness(
  elevation: unknown,
  min: number = DEFAULT_SUN_MIN,
  max: number = DEFAULT_SUN_MAX,
): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  // Allowlist the input rather than enumerate the coercions: Number(null),
  // Number(""), Number(false) and Number([]) are every one of them 0 — finite,
  // and 0° is the *middle* of this ramp. Left unguarded a dead sun.sun would
  // not fail bright at all, it would quietly settle the plan at half light and
  // read as a dusk that never ends. Same trap cssNumber documents.
  const usable =
    typeof elevation === "number" ||
    (typeof elevation === "string" && elevation.trim() !== "");
  if (!usable) return hi;
  const e = typeof elevation === "number" ? elevation : Number(elevation);
  if (!Number.isFinite(e)) return hi;
  const span = SUN_ELEVATION_DAY - SUN_ELEVATION_NIGHT;
  const t = Math.max(0, Math.min(1, (e - SUN_ELEVATION_NIGHT) / span));
  const eased = t * t * (3 - 2 * t);
  return lo + (hi - lo) * eased;
}

// ---- where the light comes from ------------------------------------------

/** Where the sun sits when nothing says otherwise — south-east, a low morning. */
export const DEFAULT_SUN_BEARING = 135;

/**
 * Elevation at which the light is at full strength. Between the horizon and
 * here it fades in, so sunrise and sunset are a ramp rather than a switch —
 * and a sun one degree up does not throw the same light as a midday one.
 */
export const SUN_ELEVATION_FULL = 12;

/**
 * A live `sun.sun` attribute as a number, or `undefined` when it is not a
 * reading at all.
 *
 * The allowlist is the whole point, and it is why this is one function rather
 * than two: `Number(null)`, `Number("")` and `Number(false)` are all **0**,
 * and 0 is a meaningful value for both attributes an outage can hand us — the
 * horizon exactly for the elevation, due north for the azimuth. Coercing
 * blindly turns "we do not know" into a confident wrong answer, so each
 * caller gets `undefined` and applies its own fail-bright default.
 */
export function liveSunAttribute(value: unknown): number | undefined {
  const usable = typeof value === "number" || (typeof value === "string" && value.trim() !== "");
  if (!usable) return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * How much sunlight there is, 0..1, from `sun.sun`'s **elevation**.
 *
 * The azimuth says where the light comes from; only the elevation says
 * whether there is any. Without it a plan kept its beams all night, pointing
 * at a sun that had set hours ago — the picture was of a sun that never moved
 * below the horizon, only around it.
 *
 * Below the horizon: nothing. It reads `sun.sun` whether or not the bearing
 * was pinned, because pinning an angle says *where* the sun is, not
 * *whether* it is up.
 *
 * A missing or unreadable elevation returns full strength, matching
 * {@link sunBrightness}: an outage should leave the plan lit and legible, not
 * stuck in a night that never ends. {@link liveSunAttribute} is what keeps 0
 * — the horizon exactly — from being confused with a reading that never came.
 */
export function sunlightStrength(elevation: unknown): number {
  const e = liveSunAttribute(elevation);
  if (e === undefined) return 1;
  if (e <= 0) return 0;
  if (e >= SUN_ELEVATION_FULL) return 1;
  const t = e / SUN_ELEVATION_FULL;
  return t * t * (3 - 2 * t);
}

/**
 * A compass bearing as a direction vector in **plan** space, given where north
 * is on this plan.
 *
 * Bearings are clockwise from north (0 = N, 90 = E), the convention Home
 * Assistant's `sun.sun` azimuth already uses. `north` is the plan's own
 * orientation, also clockwise, so a plan drawn with north to the right sets
 * `north: 90` and every bearing turns with it. Without that, a sun angle would
 * be a statement about the drawing rather than about the house, and the same
 * house drawn sideways would be lit from the wrong side.
 */
export function planDirection(bearing: number, north = 0): { x: number; y: number } {
  const t = ((bearing + north) * Math.PI) / 180;
  // North is up the canvas (0, −1) before the plan's own rotation.
  return { x: Math.sin(t), y: -Math.cos(t) };
}

/**
 * The sun's compass bearing for the relief: an explicit `sunBearing` when the
 * plan states one, else `sun.sun`'s live azimuth, else {@link
 * DEFAULT_SUN_BEARING}.
 *
 * Config first, deliberately. A live sun is the better picture — shadows swing
 * through the day, which is most of the charm — but it is also a picture that
 * changes while you are trying to lay a plan out, and at night there is no
 * sensible answer at all. Stating an angle is how you get a plan that looks
 * the same every time you open it.
 */
export function sunBearingOf(cfg: Pick<FloorplanCardConfig, "sunBearing">, azimuth?: unknown): number {
  if (sunIsPinned(cfg)) return cfg.sunBearing as number;
  // Through the same allowlist as the elevation, and for a sharper reason:
  // Number(null) is 0, and 0 is due north — a real bearing. Coerced blindly,
  // a dead sun.sun does not fall back, it lights the house from the north
  // and looks entirely deliberate while doing it.
  return liveSunAttribute(azimuth) ?? DEFAULT_SUN_BEARING;
}

/** Whether the plan states its own sun angle rather than following the real one. */
export function sunIsPinned(cfg: Pick<FloorplanCardConfig, "sunBearing">): boolean {
  return typeof cfg.sunBearing === "number" && Number.isFinite(cfg.sunBearing);
}

/**
 * How strong the light is for this plan: the sky's answer while the plan
 * follows the real sun, and **always full** once it pins its own angle.
 *
 * A stated bearing is a decision about the picture rather than a reading of
 * the sky — it says where the light goes and, by saying so, that it stays.
 * Fading such a plan out at dusk would half-follow a sun it had already
 * declined to follow, and leave a plan that is simply dark all evening with
 * no control on screen that explains why.
 */
export function sunlightStrengthOf(
  cfg: Pick<FloorplanCardConfig, "sunBearing">,
  elevation: unknown,
): number {
  return sunIsPinned(cfg) ? 1 : sunlightStrength(elevation);
}

/**
 * How much of the sun gets through the clouds for this plan (issue #201):
 * `cover` is what {@link cloudCover} read, and no reading dims nothing.
 *
 * Separate from {@link sunlightStrengthOf} because it does a different job.
 * That one says whether it is day at all and fades the whole layer, shade
 * included, since a plan does not keep its shadows after sunset. Clouds only
 * hide the sun, so they fade what the sun lights and leave the shade where it
 * was — see {@link SunlightOptions.direct}. A pinned plan ignores them, as it
 * ignores the sun's height: both are readings of a sky it declined to follow.
 */
export function sunThroughCloud(
  cfg: Pick<FloorplanCardConfig, "sunBearing">,
  cover: number | undefined,
): number {
  return sunIsPinned(cfg) ? 1 : cloudFactor(cover, CLOUD_DIRECT_MIN);
}

// ---- clouds -----------------------------------------------------------------

/**
 * What full cloud cover leaves of the **direct** light (issue #201).
 *
 * Not zero, although a thick overcast does hide the sun outright. A cover
 * reading cannot tell that overcast from a veil of high cirrus, which Met.no
 * reports as cover just the same and which the sun still throws an edged
 * patch through. Drawn as no sun at all, a plan would be wrong on exactly the
 * days it is most often looked at. A quarter still reads as "not much sun
 * today" at a glance.
 */
export const CLOUD_DIRECT_MIN = 0.25;

/**
 * What full cloud cover leaves of the **diffuse** sky light — far more than
 * the direct light keeps. Clouds hide the sun, not the sky, and an overcast
 * sky is roughly as bright as a clear one away from the sun. What makes a grey
 * day read dim is the missing sun patches, and the direct layer already takes
 * those away.
 */
export const CLOUD_DIFFUSE_MIN = 0.7;

/**
 * Cloud cover, 0..1, from {@link FloorplanCardConfig.cloudCoverEntity} — or
 * `undefined` when there is no reading.
 *
 * A `weather` entity carries it as the `cloud_coverage` attribute; its state
 * is the condition ("rainy"), not a number. Anything else is read from its
 * state, which is how integrations that split the weather into sensors report
 * it. Both are percentages. Through {@link liveSunAttribute} for the reason
 * that function exists: `Number(null)` is 0, and 0 here is a confidently clear
 * sky.
 */
export function cloudCover(
  entityId: string | undefined,
  hass: Pick<RenderHass, "states"> | undefined,
): number | undefined {
  if (typeof entityId !== "string" || !entityId) return undefined;
  const st = hass?.states[entityId];
  if (!st) return undefined;
  const pct = liveSunAttribute(
    entityId.startsWith("weather.") ? st.attributes?.cloud_coverage : st.state
  );
  return pct === undefined ? undefined : Math.max(0, Math.min(100, pct)) / 100;
}

/**
 * How much of a light the clouds leave, 0..1: all of it under a clear sky,
 * `min` of it under full cover, and linear between — the share of the day the
 * sun spends behind a cloud grows with the share of the sky that is cloud.
 *
 * No reading dims nothing. Each layer keeps its own policy for a *sun* it
 * cannot read; an unreadable weather only means the plan does not know about
 * the clouds, and drawing it as it was before it knew is the honest answer.
 */
export function cloudFactor(cover: number | undefined, min: number): number {
  return cover === undefined ? 1 : 1 - (1 - min) * cover;
}

// ---- moonlight --------------------------------------------------------------

/**
 * Colour of moonlight: a cool white, against the sun's warm one. Skins restyle
 * it through `--fp-skin-moonlight`, as they do the sun's.
 */
export const MOON_LIGHT_COLOR = "var(--fp-skin-moonlight, #c4d6ff)";

/**
 * How strong a full moon high in a dark sky is drawn, where the sun is 1.
 *
 * Not to scale — the real ratio is about 1 to 400,000, and a plan drawn to it
 * would show nothing. What it has to be is clearly weaker than any sun, so a
 * moonlit room never reads as a sunny one.
 */
export const MOON_STRENGTH = 0.6;

/**
 * How often the card redraws while moonlight is on: about a degree of the
 * moon's travel across the sky, the cadence Home Assistant itself updates
 * `sun.sun` at through the day.
 */
export const MOON_TICK_MS = 4 * 60_000;

/**
 * Whether the plan draws moonlight: `moonlight` on, as an add-on to sunlight
 * that follows the real sun. A pinned sun never sets, so there is no night
 * for a moon to light.
 */
export function moonlightOn(
  c: Pick<FloorplanCardConfig, "moonlight" | "sunlight" | "sunBearing">,
): boolean {
  return c.moonlight === true && c.sunlight === true && !sunIsPinned(c);
}

/**
 * How much of the night there is for the moon, 0..1, from `sun.sun`'s
 * elevation: none while the sun is up, all of it once the sun is
 * {@link SUN_ELEVATION_NIGHT} below the horizon — where Follow the sun reaches
 * its night brightness — and eased between.
 *
 * It starts where the sunlight ends. The sun's patches are gone at the
 * horizon (see {@link sunlightStrength}), so dusk hands the light from one to
 * the other rather than drawing both at once; the moon could not compete with
 * a twilight sky anyway.
 *
 * An unreadable sun means no moonlight. The direct sun fails bright, so an
 * outage already looks like day, and a moon drawn over it would say it was
 * night as well.
 */
export function moonNightFactor(sunElevation: unknown): number {
  const e = liveSunAttribute(sunElevation);
  if (e === undefined || e >= 0) return 0;
  if (e <= SUN_ELEVATION_NIGHT) return 1;
  const t = e / SUN_ELEVATION_NIGHT;
  return t * t * (3 - 2 * t);
}

/**
 * The moon's light on this plan at `time`, or `undefined` when there is none
 * to draw: the moon below the horizon, the sun up, a new moon, or no location
 * to find the moon from.
 *
 * `dir` is the way the light travels, as {@link sunLightDirection} gives it
 * for the sun; `altitude` is what the reach scales by, exactly as the sun's
 * elevation does, since a patch is as deep as the opening is tall over the
 * tangent of the light's angle whatever is shining.
 */
export function moonlightOf(
  c: Pick<FloorplanCardConfig, "north"> & { sectionFacing?: number },
  time: number,
  location: { latitude?: unknown; longitude?: unknown } | undefined,
  sunElevation: unknown,
  cover?: number,
): { dir: { x: number; y: number }; strength: number; altitude: number } | undefined {
  const lat = location?.latitude;
  const lon = location?.longitude;
  if (typeof lat !== "number" || !Number.isFinite(lat)) return undefined;
  if (typeof lon !== "number" || !Number.isFinite(lon)) return undefined;
  if (!Number.isFinite(time)) return undefined;
  const night = moonNightFactor(sunElevation);
  if (!(night > 0)) return undefined;
  const moon = moonPosition(time, lat, lon);
  // The same climb out of the horizon the sun's light makes: nothing below
  // it, full by SUN_ELEVATION_FULL.
  const strength =
    MOON_STRENGTH *
    sunlightStrength(moon.altitude) *
    moonIllumination(time) *
    night *
    cloudFactor(cover, CLOUD_DIRECT_MIN);
  if (!(strength > 0)) return undefined;
  return {
    // On a section the moon's height is its direction, as the sun's is.
    dir:
      sectionFacingOf(c) === undefined
        ? planDirection(moon.bearing + 180, c.north ?? 0)
        : sectionLightDirection(c.sectionFacing as number, moon.bearing, moon.altitude),
    strength,
    altitude: moon.altitude,
  };
}

/**
 * The cloud entity, when a layer is going to read it. Direct sunlight reads
 * the sky only while it follows the real sun; ambient daylight always does.
 */
export function cloudCoverEntityOf(
  c: Pick<FloorplanCardConfig, "cloudCoverEntity" | "sunlight" | "sunBearing" | "ambientDaylight">,
): string | undefined {
  const id = typeof c.cloudCoverEntity === "string" ? c.cloudCoverEntity.trim() : "";
  if (!id) return undefined;
  return c.ambientDaylight || (c.sunlight && !sunIsPinned(c)) ? id : undefined;
}

// ---- sunlight through the openings ----------------------------------------
//
// The sun is far enough away that its rays arrive parallel, which is what
// makes this exact rather than an impression: a wall's shadow is precisely
// that wall translated along the light, and the patch a window admits is
// precisely its gap translated the same way. No ray casting, no per-pixel
// work — two polygon families and a mask.

/**
 * How far light reaches into the plan, as a fraction of its shorter side, for
 * a sun at {@link SUN_REACH_REF} degrees.
 *
 * A patch of sun on a floor is bounded by the room, not by the drawing: it is
 * about as deep as the opening is tall divided by the tangent of the sun's
 * angle, which for an ordinary window and an ordinary sun is a stripe a few
 * paces long — not one that crosses the whole house (issue #185). This used
 * to be 0.55 of the plan and flat all the way, so a single window lit every
 * room in line with it at exactly the brightness it lit the first.
 */
export const SUN_REACH = 0.34;
/**
 * The sun angle {@link SUN_REACH} describes — a mid-morning sun. Reach is
 * scaled from here by {@link sunReachScale}.
 */
export const SUN_REACH_REF = 30;
/**
 * How far the falloff spreads ACROSS the beam, as a multiple of **half** the
 * gap's width — the other half of the ellipse the light dies into.
 *
 * Half, because a gradient's `gradientTransform` scales its *semi*-axes: the
 * ellipse reaches this far from the beam's middle, and the beam only has half
 * its width to give on each side. Handed the whole width it ran nearly twice
 * as wide as the polygon carrying it, so the outline sliced through light at
 * about half strength all the way up both flanks — the hard diagonal edge in
 * issue #206. Anything above 1 puts that edge back.
 *
 * The falloff is an ellipse fitted to the beam, not a circle. That is the
 * whole difference between a rounded tip and a flat one, and it took four
 * attempts to find because a circle centred on the opening is nearly a
 * straight edge by the time it has travelled far enough to matter: on the
 * plan that reopened issue #185, a radius of 163 bowed 13px across a 129-wide
 * window, 10% of the width. An ellipse squashed to the beam's own proportions
 * curves on the scale of its WIDTH instead, which is what reads as round.
 *
 * A shade under 1 means the light has died just inside the gap's own edges,
 * so the patch has soft flanks as well as a soft tip.
 */
export const SUN_ACROSS = 0.95;
/** How dark the plan goes where no sunlight lands. */
export const SUN_SHADE = 0.16;
/** How strongly the sunlit patches are tinted. */
export const SUN_PATCH_OPACITY = 0.37;
/**
 * Default colours: the same warm white a lamp with no colour of its own casts
 * (issue #6), and a plain black for the shade so it darkens whatever is under
 * it rather than tinting it. Both skinnable, both overridable per plan.
 */
export const SUN_LIGHT_COLOR = "var(--fp-skin-sunlight, #ffd9a0)";
export const SUN_SHADE_COLOR = "var(--fp-skin-sunshade, #000)";

/**
 * A usable reach fraction: {@link cssNumber}'s coercion, then bounded.
 *
 * The lower bound is not zero. A reach of zero is a beam with no length,
 * which is a gradient with no extent and a polygon folded onto its own mouth
 * — legal SVG that draws nothing, and indistinguishable on screen from the
 * feature being broken. The upper bound is what keeps a typo like `40` from
 * asking the browser for a polygon sixteen thousand units long.
 */
export function sunReachFraction(value: unknown): number {
  return Math.max(0.02, Math.min(1.5, cssNumber(value, SUN_REACH)));
}

/**
 * How far a skylight's patch of light slides from the skylight itself, as a
 * fraction of the reach a wall opening gets — see
 * {@link FloorplanCardConfig.skylightDrop} for why it is stated against the
 * reach and not in plan units.
 *
 * 0.55 puts the patch a bit over half a room's depth downwind of the roof
 * light at the reference sun, which is what an ordinary storey height looks
 * like from above: far enough that you can see it is not simply a glowing
 * hole, near enough that the patch and the skylight still read as belonging
 * to each other.
 */
export const SKYLIGHT_DROP = 0.55;

/**
 * How far the patch spreads past the skylight's own rectangle before the
 * light has died to nothing, as a multiple of its half-sides.
 *
 * The same trick the beams use ({@link SUN_ACROSS}): the polygon is drawn out
 * to here and the falloff reaches zero at exactly the same place, so what
 * bounds the patch is the light giving out rather than the edge of a shape.
 * Drawn at its true size with a gradient inside it, a skylight patch had a
 * hard rectangular border with the wall shadows visibly cutting corners off
 * it — the flat far edge issue #206 is about, in two dimensions instead of
 * one.
 *
 * 2.1 is a little over twice the patch, which is about as far as light spills
 * off a bright rectangle before it stops being visible against the floor. It
 * is the outer half of a pair: the patch itself is painted by
 * {@link SKYLIGHT_CORE}, and this only carries what escapes past its edge.
 */
export const SKYLIGHT_SPREAD = 2.1;

/**
 * The other half of that: how far the **core** gradient reaches, as a multiple
 * of the patch's half-sides.
 *
 * A patch of sun on a floor has an edge. That is the one place a skylight
 * genuinely parts company with the beams, and it is worth being explicit
 * about because the beams' rule is the opposite: a shaft of light through a
 * window has no edge — it fades along its length — so its outline is drawn
 * past the point the light has died and you never see a straight cut. A patch
 * is not a shaft. It is a rectangle of sun lying on the floor, and being able
 * to see that it is a *rectangle* is the whole of what makes it read as a roof
 * light rather than as a lamp someone left on.
 *
 * So the core is painted on the rectangle itself, with the ellipse
 * **circumscribing** it rather than inscribed: √2 is what reaches the corners,
 * and the little over is what keeps them from going out entirely. The patch is
 * then evenly lit corner to corner, and its edge is its own outline.
 *
 * What keeps that edge from being a hard cut is the halo underneath, at
 * {@link SKYLIGHT_SPREAD} — the light spilling past the patch, which is what a
 * bright rectangle on a floor actually does to the floor around it. One
 * gradient could not do both: bright to the edge and soft past it are opposite
 * instructions to the same curve, which is why the first attempt at this drew
 * an oval and read as a glow.
 */
export const SKYLIGHT_CORE = 1.5;

/**
 * A usable drop fraction: {@link cssNumber}'s coercion, then bounded.
 *
 * Zero is allowed here, unlike {@link sunReachFraction}'s lower bound, and it
 * means something real: a sun directly overhead drops its patch straight down
 * the shaft, so the light lands on the floor exactly under the skylight. That
 * is a picture, not a bug — where a reach of zero is a beam with no length,
 * which draws nothing at all.
 *
 * The ceiling is what keeps a typo from throwing the patch off the plan
 * entirely, which for a skylight is the failure that looks most like the
 * feature being broken: the roof light is right there, and its light is
 * nowhere.
 */
export function skylightDropFraction(value: unknown): number {
  return Math.max(0, Math.min(4, cssNumber(value, SKYLIGHT_DROP)));
}

/**
 * A skylight's ceiling height, as a multiple of an ordinary one — see
 * {@link Opening.ceilingHeight}.
 *
 * Clamped rather than merely defaulted, and the lower bound is not zero: a
 * ceiling of no height is a skylight lying on the floor, and it would put the
 * patch of light exactly on top of the symbol, where it reads as the drawing
 * having gone wrong rather than as a very low roof.
 */
export function skylightCeilingHeight(o: Pick<Opening, "ceilingHeight">): number {
  const raw = o.ceilingHeight;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 1;
  return Math.max(0.1, Math.min(8, raw));
}

/**
 * The half-sides of the patch a skylight lays on the floor, along and across
 * its own axis.
 *
 * The patch is the **same size as the opening**, and that is not an
 * approximation — it is what parallel light does. A horizontal rectangle
 * projected onto a horizontal floor by parallel rays is that rectangle moved,
 * congruent whatever the angle: only its *position* depends on the sun. That
 * is why a skylight needs no swept polygon and no reach along the light the
 * way a wall opening does, and why {@link skylightPatchPolygon} is four
 * corners of arithmetic rather than a sweep.
 *
 * `clear` narrows it across, not along, because that is the way the blind
 * travels — down the pane — and it is drawn doing exactly that. On a wall
 * opening the shutter is edge-on and the plan can only say up or down; here
 * you are looking straight at it, so half a blind is visibly half a blind and
 * the light has to agree with the picture.
 *
 * Only half of that agreement lives here. Narrowing says *how much* light gets
 * through; it does not say **where on the glass**, and a roof light never
 * narrows from both sides — see {@link skylightPatchCenter}, which slides the
 * patch to the edge that is still clear.
 */
export function skylightPatchHalfSides(
  o: Pick<Opening, "type" | "length" | "width">,
  clear = 1,
): { along: number; across: number } {
  const f = Math.max(0, Math.min(1, clear));
  return { along: Math.abs(o.length) / 2, across: (skylightWidth(o) * f) / 2 };
}

/**
 * Where a skylight's patch of light lands: the skylight, moved along the light
 * by however far it falls on the way down.
 *
 * `drop` is that distance in plan units, and the caller works it out from the
 * reach, which already carries the sun's height — see
 * {@link FloorplanCardConfig.skylightDrop}. A patch two storeys up slides
 * twice as far, which is {@link skylightCeilingHeight}'s whole job.
 */
export function skylightPatchCenter(
  o: Pick<Opening, "x" | "y" | "type" | "length" | "width" | "angle" | "flipV" | "ceilingHeight">,
  dir: { x: number; y: number },
  drop: number,
  /**
   * How much of the pane is clear, 0..1. Below 1 the patch also slides
   * **across** — see below.
   */
  clear = 1,
): AreaPoint {
  const d = drop * skylightCeilingHeight(o);
  // …and across, toward whichever edge of the glass is still clear.
  //
  // This is the half of "the light has to agree with the picture" that the
  // first version missed. It narrowed the patch and left it centred, but
  // nothing about a roof light narrows from both sides: the blind comes down
  // from the head edge and the sash foreshortens toward the same edge, so what
  // is still open is always the strip at the *far* edge. Centred, a patch
  // under a blind three-quarters down sat mostly beneath the slats — the plan
  // drawing light coming through the part it had just drawn covered.
  //
  // The clear strip runs from `-halfW + covered` to `+halfW`, so its middle is
  // `covered / 2` off centre, which is `halfW × (1 − clear)`. `flipV` turns the
  // symbol over and takes the head edge with it, so the offset turns too.
  const f = Math.max(0, Math.min(1, clear));
  const across = (skylightWidth(o) / 2) * (1 - f) * (o.flipV ? -1 : 1);
  // The opening's own +y in plan: its across-axis, before the light is
  // considered at all. The drop and this are independent — one is where the
  // sun puts the light, the other is where on the glass the light got in.
  const rad = (o.angle * Math.PI) / 180;
  return {
    x: o.x + dir.x * d - Math.sin(rad) * across,
    y: o.y + dir.y * d + Math.cos(rad) * across,
  };
}

/**
 * The patch of light a skylight admits: its own rectangle, moved to where the
 * light lands and grown by {@link SKYLIGHT_SPREAD} so the falloff, not this
 * outline, is what ends it.
 *
 * Rotated by the skylight's own `angle` rather than aligned to the sun,
 * because a translation does not turn anything: a roof light set square to the
 * house lays a patch square to the house at every hour of the day. Aligning it
 * to the light was the first thing tried and it looked wrong in a way that
 * took a while to name — the patch swung round through the afternoon like a
 * searchlight, when what it should do is slide.
 *
 * `grow` is 1 for the patch itself and {@link SKYLIGHT_SPREAD} for the halo
 * spilling past it — the same four corners at two sizes, so the two can never
 * disagree about where the light is.
 */
export function skylightPatchPolygon(
  o: Pick<
    Opening,
    "type" | "x" | "y" | "length" | "width" | "angle" | "flipV" | "ceilingHeight"
  >,
  dir: { x: number; y: number },
  drop: number,
  clear = 1,
  grow = 1,
): AreaPoint[] {
  const c = skylightPatchCenter(o, dir, drop, clear);
  const { along, across } = skylightPatchHalfSides(o, clear);
  const rad = (o.angle * Math.PI) / 180;
  const ux = Math.cos(rad) * along * grow;
  const uy = Math.sin(rad) * along * grow;
  const vx = -Math.sin(rad) * across * grow;
  const vy = Math.cos(rad) * across * grow;
  return [
    { x: c.x - ux - vx, y: c.y - uy - vy },
    { x: c.x + ux - vx, y: c.y + uy - vy },
    { x: c.x + ux + vx, y: c.y + uy + vy },
    { x: c.x - ux + vx, y: c.y - uy + vy },
  ];
}

/**
 * How far the light from `o` actually travels before a wall stops it, capped
 * at `max`.
 *
 * The falloff has to be measured against this rather than against a fraction
 * of the plan, or a room shallower than the reach gets a patch that is still
 * at full brightness when the far wall cuts it — a hard bar across the floor,
 * which is the thing issue #185 keeps being reopened about. Fading over the
 * distance the light has to cross means the patch is always faint by the time
 * it ends, whatever size the room is.
 *
 * The same idea as {@link glowReach} for a lamp, but a single ray rather than
 * a visibility polygon: the beam is already bounded sideways by the wall
 * shadows, so the only unknown is how far down the middle it gets.
 */
export function sunTravelDistance(
  o: Opening,
  dir: { x: number; y: number },
  walls: readonly Wall[],
  max: number,
): number {
  let nearest = max;
  for (const w of walls) {
    const t = rayWallHit(o.x, o.y, dir.x, dir.y, w);
    // A wall the opening itself sits in reports a hit at ~0; the epsilon in
    // rayWallHit already drops those, but a gap's own wall can still graze.
    if (t !== undefined && t > 1 && t < nearest) nearest = t;
  }
  return nearest;
}

/**
 * How far the light reaches for a sun at `elevation`, as a multiple of the
 * base reach.
 *
 * The steeper the sun, the shorter the patch — that is the whole reason a
 * midday sun does not lay a stripe across the house, and it is the reason
 * issue #185 gives for the beams looking wrong. Depth goes as `1/tan(e)`, so
 * this is that ratio against {@link SUN_REACH_REF}: a 30° sun reaches exactly
 * the base, a 60° one a little over half as far, a 10° evening sun nearly
 * twice as far and raking.
 *
 * Clamped at both ends. Near the horizon the tangent runs away to infinity
 * and would throw a beam of unbounded length for a sun that is barely up;
 * near the zenith it collapses to nothing, and a patch that vanishes entirely
 * at noon reads as a bug rather than as physics.
 *
 * An unreadable elevation returns 1 — the base reach — for the same reason
 * {@link sunlightStrength} returns full strength: an outage should leave the
 * plan looking ordinary.
 */
export function sunReachScale(elevation: unknown): number {
  const e = liveSunAttribute(elevation);
  if (e === undefined) return 1;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const scale = Math.tan(rad(SUN_REACH_REF)) / Math.tan(rad(Math.max(1, Math.min(89, e))));
  return Math.max(0.45, Math.min(1.9, scale));
}

/**
 * **How much** of an opening lets sunlight in, 0..1 of its gap.
 *
 * A fraction rather than a yes/no, because a door open a crack is not a door
 * standing open: read as a boolean it flooded the room exactly as if it were,
 * since both the wall gap and the beam were then taken at full width. The
 * three rules, in the order they override each other:
 *
 * - a **shutter** that is all the way down stops everything, whatever the
 *   glass says — that is what a shutter is for, and a window behind a closed
 *   one is as dark as a wall;
 * - **clear glass** ({@link openingGlassIsClear}) admits its whole gap however
 *   its sash is sitting, which is the reason this cannot reuse the lamp rule
 *   ({@link wallsLightPassesThrough}'s `openAmount`) unchanged: that one asks
 *   whether there is a *hole*, and a closed window is not a hole. A roller
 *   shutter bound as the window's own entity is not clear glass, which is why
 *   this asks that helper rather than {@link openingIsGlazed} directly;
 * - anything **opaque** admits exactly as far as it is open.
 *
 * Feed it a clear fraction rather than a raw `amount` ({@link
 * openingClearFraction}) and the sliding styles come out right too — the
 * travel a leaf has is not the gap it clears.
 */
export function openingSunFraction(
  o: Pick<Opening, "type" | "glazed" | "sunlight" | "motion">,
  amount: number,
  /** How far the external shutter is open, or `undefined` when none is bound. */
  shutter?: number,
): number {
  // Above every other rule, because it is the one that is a decision rather
  // than a reading: an opening switched out of the sunlight is wall to it,
  // however open, however glazed (issue #177).
  if (o.sunlight === false) return 0;
  if (shutter !== undefined && shutter <= 0) return 0;
  // A skylight is the one opening whose blind you see face-on, so it is the
  // one whose blind can be half down on the plan. Everything above is a wall
  // opening seen edge-on: however far its shutter has travelled, the drawing
  // can only say up or down, so the light says the same. Here the slats are
  // drawn across the pane at exactly the fraction the cover reports, and a
  // patch that ignored that would contradict a picture the viewer is looking
  // straight at. `openingSunFraction` is what narrows the patch, so the two
  // stay one number rather than two that have to be kept in step.
  //
  // It asks `openingGlassIsClear` rather than `openingIsGlazed` for the reason
  // that helper was extracted: one rule to be right rather than two to keep in
  // step. The two answers happen to coincide here — a skylight's motion is
  // pinned to `awning`, so the roll-up exception can never fire on one — and
  // that is exactly why the shared question is the one worth asking. A rule
  // that agrees today and is reached by its own route is a rule that drifts.
  if (openingIsSkylight(o)) {
    const pane = openingGlassIsClear(o) ? 1 : Math.max(0, Math.min(1, amount));
    return pane * (shutter === undefined ? 1 : Math.max(0, Math.min(1, shutter)));
  }
  if (openingGlassIsClear(o)) return 1;
  return Math.max(0, Math.min(1, amount));
}

/**
 * Whether an opening lets any sunlight in at all — {@link
 * openingSunFraction} above zero. Kept as its own name because "does this let
 * light in" is the question most callers are actually asking.
 */
export function openingAdmitsSun(
  o: Pick<Opening, "type" | "glazed" | "sunlight" | "motion">,
  amount: number,
  shutter?: number,
): boolean {
  return openingSunFraction(o, amount, shutter) > 0;
}

/**
 * Whether an opening is glass. A window is, by definition, and so is a
 * skylight — a roof window is glazed or it is a hole in your roof. A door is
 * not, unless it says so — which patio and French doors do. They are drawn as
 * doors because that is how they swing, and treating them as opaque left the
 * sunniest side of a house dark: every one of them is a wall of glass.
 *
 * Overridable in both directions on a skylight, and the direction that matters
 * is `false`. It is what makes a roof **hatch** — a loft door, a smoke vent, a
 * lantern with a solid flap — behave the way its owner expects: light only
 * while it is actually open. Glazed, the sash makes no difference to the
 * light and only the blind over it does, which is the truth about a velux and
 * a surprise to anyone who bound the sash expecting a switch.
 */
export function openingIsGlazed(o: Pick<Opening, "type" | "glazed">): boolean {
  // A passage is not, whatever it says: there is nothing in it to be glass
  // (issue #309). It lets all the light through anyway, as a hole.
  if (openingIsPassage(o)) return false;
  return o.glazed ?? o.type !== "door";
}

/**
 * Whether an opening's glass should be read as **clear whatever its sash is
 * doing** — the one rule behind both natural and artificial light, so the two
 * cannot drift apart.
 *
 * Glass admits its whole gap open or shut. That is the whole of the rule for
 * an ordinary window or a patio door, and it is why neither {@link
 * openingSunFraction} nor {@link glowClearFraction} can simply reuse {@link
 * openingClearFraction}: that one asks whether there is a *hole*, and a closed
 * window is not a hole.
 *
 * The exception is a **roll-motion** window. A roller shutter bound as the
 * opening's own entity (an auto-detected `device_class`, see {@link
 * openingFromDeviceClass}) is a covering standing in for the glass behind it,
 * not the glass itself. Glazed by the same default every window gets, it would
 * otherwise read as always-clear no matter how far down it actually is,
 * defeating the one thing binding it was for.
 *
 * Both light paths ask this same question, because `glazed` means one thing —
 * is this opening glass — and the sun and a lamp passing through it is that
 * one fact read twice, not two rules that happen to agree. They diverged
 * before this existed: a roller shutter closed over a window stopped a lamp's
 * pool and let the midday sun straight through.
 *
 * **Known gap.** The covering test is `motion`, which is the only signal that
 * survives to render time. A blind, shade or curtain defaults to `slide`
 * rather than `roll` ({@link openingFromDeviceClass}), so a closed one still
 * reads as clear glass to both layers. Fixing that needs a covering flag of
 * its own on {@link Opening} rather than a motion the drawing also depends on,
 * which is a change of its own.
 */
export function openingGlassIsClear(o: Pick<Opening, "type" | "glazed" | "motion">): boolean {
  return openingIsGlazed(o) && openingMotion(o) !== "roll";
}

/** The two ends of an opening's gap, in plan coordinates. */
function openingEnds(o: Opening): [AreaPoint, AreaPoint] {
  const rad = (o.angle * Math.PI) / 180;
  const hx = (Math.cos(rad) * o.length) / 2;
  const hy = (Math.sin(rad) * o.length) / 2;
  return [
    { x: o.x - hx, y: o.y - hy },
    { x: o.x + hx, y: o.y + hy },
  ];
}

/**
 * A railing as the gap the sun comes in by: an opening spanning it end to end.
 * Only its position, length and angle are read — it is never asked how far it
 * is open, since a railing is always clear.
 */
function railingGap(w: Wall): Opening {
  return {
    id: w.id,
    type: "window",
    x: (w.x1 + w.x2) / 2,
    y: (w.y1 + w.y2) / 2,
    length: Math.hypot(w.x2 - w.x1, w.y2 - w.y1),
    angle: (Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI,
  };
}

/**
 * Ray-casting point-in-polygon test. Points exactly on an edge may resolve
 * either way (not a documented guarantee) — every caller only needs an
 * approximate "did this land inside" answer, not exact edge semantics.
 *
 * Here rather than in `editor-geometry`, which is where it started and which
 * still re-exports it: it moved when the sunlight needed it, and while the
 * sunlight has since stopped asking (see {@link sunReachesOpening}), moving it
 * back would only churn that module's imports for nothing.
 */
export function pointInPolygon(points: readonly AreaPoint[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const pi = points[i]!;
    const pj = points[j]!;
    const intersects =
      pi.y > y !== pj.y > y && x < ((pj.x - pi.x) * (y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Whether the sun reaches this opening's outside face at all — the test that
 * decides whether it is a *source* (issues #177 / #178).
 *
 * The sun is outside the building, so the only openings that admit it are the
 * ones it shines on directly: trace back along the light from the opening's
 * centre and if that ray meets a wall, this opening is standing behind
 * something. Interior doors are, always — there is a façade between them and
 * the sky. So are the openings on the shaded side of the house.
 *
 * Deliberately against the **uncut** walls, not the ones {@link
 * wallsLightPassesThrough} has opened up: a doorway lined up with a window is
 * not a second sun. Light does reach it, and it does go through — the beam
 * from the window carries on through the gap, because that wall's shadow has
 * the same gap cut in it. What must not happen is the doorway *re-emitting* at
 * its own full width, which is how a 20-wide sliver came out the other side of
 * a 120-wide door as a 120-wide flood, and how a window on the dark façade
 * came to throw a patch of sunlight out into the garden.
 *
 * The one wall that must not count is the opening's **own**, since the ray
 * starts on that wall's centre line and so meets it at zero distance. That is
 * the test — a hit right at the ray's origin, on a wall this opening lies on —
 * and not merely "a wall within a wall's thickness", which would also wave
 * through the wall meeting it at a corner. An opening a few units from a
 * corner then answered "the sun reaches me" to a sun the return wall was
 * squarely in front of, and threw its beam back out of the house: the very
 * bug above, in the one place the shortcut applied.
 */
export function sunReachesOpening(
  o: Pick<Opening, "x" | "y">,
  walls: readonly Wall[],
  dir: { x: number; y: number },
): boolean {
  for (const w of walls) {
    // `dir` is a unit vector, so the hit distance is in plan units.
    const hit = rayWallHit(o.x, o.y, -dir.x, -dir.y, w);
    if (hit === undefined) continue;
    const own = hit <= OPENING_ON_WALL_EPS && pointWallDist(o.x, o.y, w) <= OPENING_ON_WALL_EPS;
    if (!own) return false;
  }
  return true;
}

/**
 * Which way the light **travels**, as a plan-space vector.
 *
 * A bearing says where the sun *is*; the light goes the other way, so this is
 * the far side of the compass from it. Getting that backwards is not a subtle
 * error — it lights the house from precisely the wrong side, and it did: with
 * the sun in the south-west, the beams came in through the north-east windows.
 */
export function sunLightDirection(
  cfg: Pick<FloorplanCardConfig, "north" | "sunBearing">,
  azimuth?: unknown,
): { x: number; y: number } {
  return planDirection(sunBearingOf(cfg, azimuth) + 180, cfg.north ?? 0);
}

/**
 * Which way the light travels on a **vertical section** (issue #414): a floor
 * drawn as a cut through the building, sky at the top of the canvas and the
 * ground at the bottom, seen looking toward the compass bearing `facing`.
 *
 * A plan only needs the sun's bearing, because its canvas is the ground: the
 * height of the sun shows up as how far a patch carries, not which way it
 * points. A section turns that round. Its canvas is upright, so the sun's
 * height *is* the direction — a noon sun comes down steeply, an evening one
 * nearly level — and its bearing only decides from which side, and how
 * steeply the light looks once it is flattened onto the drawing. Treated as a
 * plan, a section was lit as if the sun stood at the top of the page and
 * swung left and right through the day.
 *
 * The light vector is the sun's direction reversed, projected onto the
 * drawing: right is the bearing a quarter turn clockwise from `facing`, down
 * is down. A sun straight behind or in front of the viewer has no sideways
 * part left, so its light falls straight down the page.
 */
export function sectionLightDirection(
  facing: number,
  bearing: number,
  elevation: number,
): { x: number; y: number } {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  // Clear of the horizon, where the light would run flat along the floor and
  // never reach it, and of the zenith, where it would not matter which side.
  const e = rad(Math.max(1, Math.min(89, elevation)));
  const x = -Math.cos(e) * Math.sin(rad(bearing - facing));
  const y = Math.sin(e);
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/**
 * The sun's light direction for a floor, plan or section, and whether its
 * reach should still be shortened by the elevation.
 *
 * On a section the elevation is already in the angle (see
 * {@link sectionLightDirection}), so the reach is left alone — scaling it too
 * would count the sun's height twice. A pinned sun on a section keeps
 * {@link SUN_REACH_REF} as its height, the same mid-morning sun the pinned
 * reach already describes; a live one with no readable elevation does too.
 */
export function floorSunLight(
  cfg: Pick<FloorplanCardConfig, "north" | "sunBearing">,
  floor: Pick<Floor, "sectionFacing"> | undefined,
  azimuth?: unknown,
  elevation?: unknown,
): { dir: { x: number; y: number }; scaleReach: boolean } {
  const facing = sectionFacingOf(floor);
  if (facing === undefined) return { dir: sunLightDirection(cfg, azimuth), scaleReach: true };
  const height = sunIsPinned(cfg) ? SUN_REACH_REF : (liveSunAttribute(elevation) ?? SUN_REACH_REF);
  return {
    dir: sectionLightDirection(facing, sunBearingOf(cfg, azimuth), height),
    scaleReach: false,
  };
}

/** The bearing a section floor looks toward, or undefined for a plan. */
export function sectionFacingOf(floor: Pick<Floor, "sectionFacing"> | undefined): number | undefined {
  const f = floor?.sectionFacing;
  return typeof f === "number" && Number.isFinite(f) ? f : undefined;
}

/** A segment swept along the light: the shape both a beam and a shadow are. */
function sweep(a: AreaPoint, b: AreaPoint, dir: { x: number; y: number }, reach: number): AreaPoint[] {
  return [
    a,
    b,
    { x: b.x + dir.x * reach, y: b.y + dir.y * reach },
    { x: a.x + dir.x * reach, y: a.y + dir.y * reach },
  ];
}

/**
 * The patch of light an opening admits: its gap, swept along the sun.
 *
 * Swept in one direction only — the way the light travels — so an opening on
 * the sunlit side of the house throws its patch into the room, and one on the
 * shaded side throws it out of the house, where it lands on ground that is lit
 * anyway. That asymmetry is the sun's, not an approximation of it.
 */
export function sunBeamPolygon(
  o: Opening,
  dir: { x: number; y: number },
  reach: number,
  /**
   * How much of the gap is clear, 0..1 — see {@link openingSunFraction}. The
   * patch narrows about the opening's centre, matching the gap {@link
   * wallsLightPassesThrough} leaves in the wall for the same fraction.
   */
  clear = 1,
): AreaPoint[] {
  const [a, b] = openingEnds(o);
  const f = Math.max(0, Math.min(1, clear));
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const at = (p: AreaPoint) => ({ x: mx + (p.x - mx) * f, y: my + (p.y - my) * f });
  return sweep(at(a), at(b), dir, reach);
}

/**
 * The shadow a wall casts: the wall, swept along the sun. Exact for parallel
 * light, which is why the beams can simply be cut by these rather than traced.
 *
 * Feed it the walls {@link wallsLightPassesThrough} hands back rather than the
 * raw ones, and an open doorway stops casting a shadow across the room behind
 * it — the same treatment a lamp already gets (#143).
 */
export function sunShadowPolygon(
  w: Wall,
  dir: { x: number; y: number },
  reach: number,
): AreaPoint[] {
  return sweep({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }, dir, reach);
}

/** `points` for an SVG polygon. */
function polyPoints(pts: readonly AreaPoint[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(" ");
}

/**
 * Sunlight falling through the windows and doors (and the shade everywhere it
 * does not reach).
 *
 * Two layers over one geometry:
 * - a **shade** across the plan, punched through wherever light lands, so the
 *   rooms the sun never enters read as the darker ones;
 * - the **patches** themselves, tinted warm.
 *
 * Both are cut by the wall shadows, so a wall standing in the light shades
 * what is behind it. The wall band is drawn thick, so the shadow polygons are
 * widened to match — otherwise light would leak along every wall's edge.
 *
 * `pointer-events: none` on the group is not optional: this spans the canvas,
 * and without it every tappable opening underneath stops answering. Same
 * lesson as the sun-dim rect (#108).
 */
/** Everything the sunlight layer needs that isn't the plan's own geometry. */
export interface SunlightOptions {
  /** Which way the light travels — see {@link sunLightDirection}. */
  dir: { x: number; y: number };
  openAmount: (o: Opening) => number;
  /** How far each opening's shutter is open, or undefined where none is bound. */
  shutterOpen: (o: Opening) => number | undefined;
  /**
   * How strong the light is, 0..1 — see {@link sunlightStrength}. At 0 there
   * is no layer at all rather than a transparent one.
   */
  strength?: number;
  /**
   * How much of that light reaches the floor as direct sun, 0..1 — what the
   * clouds leave of it (see {@link sunThroughCloud}). Default 1.
   *
   * It fades the patches and the holes they cut in the shade, and leaves the
   * shade itself alone. That is the difference from `strength`: clouds hide
   * the sun, they do not lift the shade it left. Scaling the shade with them
   * made an overcast plan read *brighter* than a sunny one — the shade went
   * with the sun, and nothing darker came in its place.
   */
  direct?: number;
  /**
   * How far the light carries, as a fraction of the plan's shorter side.
   * Defaults to {@link SUN_REACH}; the card scales it by the sun's height
   * (see {@link sunReachScale}).
   */
  reach?: number;
  /**
   * How far a **skylight's** patch slides from the skylight, as a fraction of
   * the reach. Defaults to {@link SKYLIGHT_DROP}; see
   * {@link FloorplanCardConfig.skylightDrop} for why it is stated that way.
   */
  drop?: number;
  /**
   * The plan's railings. They are not in the `walls` handed to
   * {@link renderSunlight} — the sun goes over them — but they are where it
   * comes in: each one admits light along its whole length, as a gap that is
   * always clear. Without them a balcony behind a railing stayed dark while
   * the glass door at its back lit the room beyond, the sun having come over
   * the railing for the door and nowhere else.
   */
  railings?: readonly Wall[];
  light?: string;
  /**
   * `null` draws the light without darkening anything else — the patches
   * alone, on a plan that stays as bright as it was. The shade is the half
   * that changes how the *whole* plan reads, so it is the half worth being
   * able to decline.
   */
  shade?: string | null;
}

export function renderSunlight(
  walls: readonly Wall[],
  openings: readonly Opening[],
  width: number,
  height: number,
  id: string,
  opts: SunlightOptions,
): SVGTemplateResult | typeof nothing {
  const { dir, openAmount, shutterOpen, strength = 1, railings = [] } = opts;
  const direct =
    typeof opts.direct === "number" && Number.isFinite(opts.direct)
      ? Math.max(0, Math.min(1, opts.direct))
      : 1;
  const paint = {
    light: opts.light ?? SUN_LIGHT_COLOR,
    // `?? ` would swallow the explicit null that means "no shade at all".
    shade: opts.shade === undefined ? SUN_SHADE_COLOR : opts.shade,
  };
  // Below the horizon there is nothing to let in, so there is nothing to draw
  // — not a layer at zero opacity, which would still cost every polygon.
  if (strength <= 0) return nothing;
  // Coerced and bounded at the sink, so no caller can put a NaN into a
  // coordinate. `sunReach` is hand-editable YAML: "wide" or a stray NaN made
  // every far corner NaN — in the polygon *and* in the gradient that fades
  // it — and a negative one did something quieter and worse, sweeping the
  // beam backwards so the light left through the wall it came in by.
  const reach = Math.min(width, height) * sunReachFraction(opts.reach);
  // Doorways already subtracted, so an open door casts no shadow across the
  // room behind it. Windows too — glass casts none whatever its sash is doing.
  // How much of each gap is clear, asked once and used for both families —
  // the wall keeps whatever the opening does not clear, and the beam is
  // exactly what it does. Read as a yes/no this let a door open a crack pass
  // the light of one standing wide open, since both the gap and the patch
  // were then taken at full width.
  const clear = (o: Opening) => openingSunFraction(o, openAmount(o), shutterOpen(o));
  const blockers = wallsLightPassesThrough(walls, openings, clear);
  const shadowPolys = blockers.map((w) => sunShadowPolygon(w, dir, reach));
  // How far a skylight's patch slides from the skylight before it reaches the
  // floor. Off the same reach as everything else, so it carries the sun's
  // height for free — see FloorplanCardConfig.skylightDrop.
  const drop = reach * skylightDropFraction(opts.drop);
  /**
   * The walls that can shade a **skylight's** patch: the ones downwind of it
   * along the light, and only those.
   *
   * This is the one place the sun does something different to a hole in a
   * ceiling than to a hole in a wall, and it is not a refinement — without it
   * the feature does not work at all. A wall opening's light starts *at* a
   * wall, so every wall in the plan is fair game to shade it and the one
   * global shadow mask does the job. A skylight's light starts at the ceiling,
   * which is to say above every wall in the house: a wall standing between the
   * roof light and the sun cannot shade it, because at that wall's position
   * the ray was still outside the building, over the roof. Only after the ray
   * has passed through the glass is it below ceiling height and so blockable —
   * and being below ceiling height, a full-height wall then blocks it
   * completely. Downwind or nothing; there is no half-answer.
   *
   * Handed the global shadows instead, a velux with a partition a couple of
   * metres upwind of it lost its patch entirely, which is the arrangement
   * almost every real roof light is in.
   *
   * A wall straddling the skylight — part upwind, part downwind — is **cut**
   * at the skylight's own along-light coordinate, and only the downwind piece
   * casts. Taking the whole wall instead was the first version, on the
   * argument that the error was confined to a wedge behind the upwind half
   * that the patch was never going to land in. That argument is wrong, and
   * wrong in the ordinary case rather than a corner one: a room's perimeter
   * walls all run *past* a skylight rather than stopping at it, so every one
   * of the four had a far end projecting downwind and every one of them was
   * taken whole. Their shadows then swept the floor from the wrong side, and a
   * roof light near its own outside wall lost the patch it should have laid —
   * measured, not guessed: at `ceilingHeight` 0.6 the patch centre sat inside
   * the shadow of the wall two metres *upwind* of it.
   */
  const downwindShadows = (o: Opening): string[] => {
    // Swept far enough to actually reach this skylight's patch, rather than
    // reused from the plan's own shadows. Those are `reach` long, which is the
    // distance a *beam* carries; the patch sits `drop x ceilingHeight` from
    // the skylight, and past about two and a half storeys that is beyond the
    // end of the sweep. The polygon was still there, so a test asking whether
    // the mask had one passed — while the wall shaded nothing and the patch
    // lay in full sun on the far side of it. The editor's slider goes to 4.
    //
    // The extra half-diagonal covers the patch's own corners: the centre
    // being inside a shadow is not enough when the rectangle around it is what
    // gets painted.
    const span = drop * skylightCeilingHeight(o) + Math.hypot(o.length, skylightWidth(o)) / 2;
    const reachFor = Math.max(span, reach);
    const out: string[] = [];
    for (const w of blockers) {
      const s1 = (w.x1 - o.x) * dir.x + (w.y1 - o.y) * dir.y;
      const s2 = (w.x2 - o.x) * dir.x + (w.y2 - o.y) * dir.y;
      if (Math.max(s1, s2) <= 0) continue;
      // The piece of it that is actually downwind. Whole when both ends are;
      // otherwise cut where the wall crosses the skylight's own along-light
      // coordinate, which is where the ray stops being outside the building.
      let cut = w;
      if (Math.min(s1, s2) < 0) {
        const t = s1 / (s1 - s2);
        const mx = w.x1 + (w.x2 - w.x1) * t;
        const my = w.y1 + (w.y2 - w.y1) * t;
        cut =
          s1 > 0
            ? { ...w, x2: mx, y2: my }
            : { ...w, x1: mx, y1: my };
      }
      out.push(polyPoints(sunShadowPolygon(cut, dir, reachFor)));
    }
    return out;
  };
  // Only the openings the sun actually shines on are sources — see
  // {@link sunReachesOpening}, which asks it of the *uncut* walls. Testing the
  // cut ones (which is what standing in a shadow polygon amounts to) made a
  // second sun of every opening that happened to line up with a window: the
  // doorway behind it re-emitted at its own full width, and a window on the
  // shaded façade threw a patch out of the house (issues #177 / #178).
  // One slot per opening, holes included — NOT compacted, for exactly the
  // reason renderSunDimMask spells out above (issue #119). Filtering to the
  // lit ones renumbers every later beam the moment a door opens, which
  // rewrites the `id` on an existing <linearGradient> and leaves the polygon
  // that referenced it pointing at a paint server the browser has already
  // cached under that name. Here the symptom would be this very feature
  // failing: a beam painted flat and full-length again, and only the ones
  // *after* the door that moved — the fade looking intermittent rather than
  // broken. Emitting the holes in place keeps DOM positions stable too.
  //
  // Each beam keeps the opening it came from: the fade runs from that
  // opening's own centre along the light, so every patch dims over its own
  // length rather than sharing one gradient across the plan.
  // Railings stand in the way here, and only here. Light that reached a door
  // over a railing is the railing's beam, carried on through the door's gap —
  // the door is not a second sun, any more than a doorway behind a window is
  // (#177 / #178). Counted as a source too, it lit the room beyond twice.
  const sourceWalls = railings.length ? [...walls, ...railings] : walls;
  /** The beam through a gap in a wall — an opening's, or a railing's — clear by `f`. */
  const gapBeam = (
    o: Opening,
    ids: { lightId: string; shadeId: string; fadeId: string; shadowMaskId: string; clipId: string },
    f: number,
  ) => {
    if (!sunReachesOpening(o, sourceWalls, dir)) return undefined;
    // How far the light gets before a wall stops it. The falloff is measured
    // against this, so a patch is faint by the time it ends however deep or
    // shallow the room is.
    const along = sunTravelDistance(o, dir, blockers, reach);
    // …and how wide it is, measured across the light rather than along the
    // wall: a gap seen obliquely admits a narrower beam than its own length.
    const [ga, gb] = openingEnds(o);
    const gx = gb.x - ga.x;
    const gy = gb.y - ga.y;
    const width = Math.abs(gx * dir.y - gy * dir.x) * f;
    // Half of it, because the gradient below is scaled by *semi*-axes: the
    // ellipse reaches `across` from the beam's middle, and the beam only has
    // half its width to give on each side (issue #206).
    const halfWidth = width / 2;
    return {
      ...ids,
      sky: false,
      // The outline runs past the falloff, so the ellipse is what bounds the
      // patch and never the polygon's flat far edge.
      points: polyPoints(sunBeamPolygon(o, dir, along + o.length, f)),
      cx: o.x,
      cy: o.y,
      along,
      across: Math.max(1, halfWidth * SUN_ACROSS),
      angle: (Math.atan2(dir.y, dir.x) * 180) / Math.PI,
      // A beam has no edge to soften — it fades along its own length — so it
      // has no second polygon, and no shadow set of its own either: the wall
      // openings all share the one global shadow mask.
      haloPoints: "",
      halo: undefined as undefined | { cx: number; cy: number; angle: number; along: number; across: number },
      haloLightId: "",
      haloShadeId: "",
      shadows: [] as string[],
    };
  };
  const beams = openings.map((o, i) => {
    const ids = {
      lightId: `${id}-b${i}`,
      shadeId: `${id}-s${i}`,
      fadeId: `${id}-f${i}`,
      shadowMaskId: `${id}-k${i}`,
      clipId: `${id}-c${i}`,
    };
    const f = clear(o);
    if (!(f > 0)) return undefined;
    // A skylight is never asked whether the sun reaches it. Nothing in a floor
    // plan stands between a roof and the sky — that test is about which façade
    // the sun is on, and a skylight is on none of them. It is also the reason
    // a skylight has no `sunlight: false` case worth worrying about beyond the
    // one every opening has: it is a source whenever it is glass and the blind
    // is not down, at every hour the sun is up.
    if (openingIsSkylight(o)) {
      const c = skylightPatchCenter(o, dir, drop, f);
      const half = skylightPatchHalfSides(o, f);
      // The skylight's own rotation, not the light's: a translation turns
      // nothing, so the patch stays square to the house all day.
      const at = (grow: number) => ({
        cx: c.x,
        cy: c.y,
        angle: o.angle,
        along: Math.max(1, half.along * grow),
        across: Math.max(1, half.across * grow),
      });
      return {
        ...ids,
        sky: true,
        // Its own rectangle, moved — not a sweep. See skylightPatchPolygon.
        // Twice: the patch at its true size, and the halo spilling past it,
        // which is what keeps the edge from being a hard cut. See
        // SKYLIGHT_CORE for why one gradient cannot do both jobs.
        points: polyPoints(skylightPatchPolygon(o, dir, drop, f)),
        haloPoints: polyPoints(skylightPatchPolygon(o, dir, drop, f, SKYLIGHT_SPREAD)),
        // The core's own ellipse rides on the record itself, so the shared
        // gradient helper reads a skylight exactly as it reads a beam.
        ...at(SKYLIGHT_CORE),
        halo: at(SKYLIGHT_SPREAD),
        haloLightId: `${id}-h${i}`,
        haloShadeId: `${id}-hs${i}`,
        shadows: downwindShadows(o),
      };
    }
    // An opening in a railing adds nothing: the railing's own beam below
    // already covers its whole length, and a second one over the same gap
    // drew that stretch of floor twice as bright as the rest of the balcony.
    if (railings.some((w) => pointWallDist(o.x, o.y, w) <= OPENING_ON_WALL_EPS)) return undefined;
    return gapBeam(o, ids, f);
  });
  // The railings after the openings, under ids of their own: numbered in with
  // the openings, adding a window would renumber every railing's gradient —
  // the stale-paint-server failure the comment above is about.
  const railingBeams = railings.map((w, j) =>
    gapBeam(railingGap(w), {
      lightId: `${id}-rb${j}`,
      shadeId: `${id}-rs${j}`,
      fadeId: `${id}-rf${j}`,
      shadowMaskId: `${id}-rk${j}`,
      clipId: `${id}-rc${j}`,
    }, 1),
  );
  beams.push(...railingBeams);
  if (!beams.some((b) => b !== undefined)) return nothing;
  const shadows = shadowPolys.map(polyPoints);
  const pad = WALL_THICKNESS;
  const shadeId = `${id}-shade`;
  const shadowId = `${id}-shadow`;
  const x = -pad;
  const y = -pad;
  const w = width + pad * 2;
  const h = height + pad * 2;
  // A whole tag per call. Emitting a half-open `<rect …` from one template and
  // its remaining attributes from another does not concatenate: lit parses
  // every template on its own, so the tag never closes and the rest lands as
  // stray text — which is how both masks came to have no white ground at all,
  // and so hid the very layers they were meant to shape.
  const cover = (fill: string, extra: SVGTemplateResult | typeof nothing = nothing) =>
    svg`<rect x=${x} y=${y} width=${w} height=${h} fill=${fill}>${extra}</rect>`;
  // Widened by a wall's own width: the polygon starts at the centre line, and
  // without this the light leaks along both edges of every wall it passes.
  const shadowPoly = (p: string, paint: string) =>
    svg`<polygon points=${p} fill=${paint} stroke=${paint} stroke-width=${WALL_THICKNESS} />`;
  // The falloff, as an ellipse fitted to the beam rather than a circle.
  //
  // A unit circle is mapped onto the beam's own frame — rotated to point down
  // the light, stretched to its reach along, squashed to the gap's width
  // across. So its iso-lines curve on the scale of the beam's WIDTH, which is
  // what makes the tip read as round; a true circle centred on the opening is
  // nearly a straight edge by the time it gets there, which is what every
  // earlier attempt drew and what kept reading as a hard stop.
  //
  // It reaches zero at the far end, so nothing bounds the patch except the
  // light giving out — and the flanks dim too, because SUN_ACROSS is under 1.
  //
  // The two families fade differently, because they are different shapes. A
  // **beam** is long and thin and genuinely dims along its length, so it gives
  // up most of its strength in the first half — that is what a shaft of light
  // through a window looks like from above. A **skylight patch** is a
  // rectangle of even light with a soft edge, so it holds nearly full strength
  // out to its own outline and does all its fading in the halo beyond: the
  // rectangle's edges land around two thirds, its corners faint, which is what
  // reads as a soft-cornered rectangle rather than as a plain oval.
  const fade = (
    b: { cx: number; cy: number; along: number; across: number; angle: number },
    gid: string,
    color: string,
    kind: "beam" | "core" | "halo" = "beam",
    // Scales every stop — how deep a hole this cuts when it is drawn into the
    // shade mask, which is how clouds thin a patch there too.
    depth = 1,
  ) => svg`<radialGradient id=${gid} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"
              gradientTransform=${`translate(${b.cx} ${b.cy}) rotate(${b.angle}) scale(${b.along} ${b.across})`}>
          ${
            kind === "core"
              ? // Even, corner to corner: the ellipse circumscribes the
                // rectangle, so what ends this patch is the rectangle's own
                // outline. See SKYLIGHT_CORE.
                svg`<stop offset="0" stop-color=${color} stop-opacity=${depth} />
          <stop offset="0.66" stop-color=${color} stop-opacity=${0.92 * depth} />
          <stop offset="1" stop-color=${color} stop-opacity=${0.62 * depth} />`
              : kind === "halo"
                ? // …and the spill past it, which is what keeps that outline
                  // from reading as a cut. Never full strength: it is the
                  // light around the patch, not the patch.
                  svg`<stop offset="0" stop-color=${color} stop-opacity=${0.5 * depth} />
          <stop offset="0.48" stop-color=${color} stop-opacity=${0.38 * depth} />
          <stop offset="1" stop-color=${color} stop-opacity="0" />`
                : svg`<stop offset="0" stop-color=${color} stop-opacity=${depth} />
          <stop offset="0.45" stop-color=${color} stop-opacity=${0.55 * depth} />
          <stop offset="1" stop-color=${color} stop-opacity="0" />`
          }
        </radialGradient>`;
  // Only built when it is going to be used: the shade mask is the one that
  // needs every beam *and* every shadow, so declining the shade halves the
  // shapes this emits rather than hiding them behind an opacity of zero.
  const shade =
    paint.shade === null
      ? nothing
      : svg`
      <!-- Where the shade shows: everywhere, minus the patches of light, plus
           back wherever a wall stands in one. The order is the whole logic. -->
      <mask id=${shadeId} maskUnits="userSpaceOnUse" x=${x} y=${y} width=${w} height=${h}>
        ${cover("#fff")}
        ${beams.map((b) =>
          b ? fade(b, b.shadeId, "#000", b.sky ? "core" : "beam", direct) : nothing
        )}
        ${beams.map((b) =>
          b && b.halo ? fade(b.halo, b.haloShadeId, "#000", "halo", direct) : nothing
        )}
        ${beams.map((b) =>
          b && !b.sky
            ? svg`<polygon points=${b.points} fill=${`url(#${b.shadeId})`} />`
            : nothing
        )}
        ${shadows.map((p) => shadowPoly(p, "#fff"))}
        <!-- Skylights come after the wall shade has been put back, each with
             only its OWN downwind walls restored over it. Every other wall in
             the plan is upwind of the roof light and so cannot shade it — see
             downwindShadows above.
             Each one is CLIPPED to its own halo, and that is what keeps them
             from interfering. Unclipped, a roof light's white restoration ran
             the whole width of the canvas and landed on whatever a *later*
             skylight had already punched — so a partition upwind of the lower
             of two roof lights shaded it anyway, by being downwind of the
             upper one, and swapping the two round in the openings array
             changed the drawing.
             Clipped, a skylight contributes nothing outside its own light, so
             the only arrangement left where array order decides anything is
             two patches genuinely overlapping — which is one roof light
             shining through another's floor, and has no right answer to get
             wrong. -->
        ${beams.map((b) =>
          b && b.sky
            ? svg`<g clip-path=${`url(#${b.clipId})`}>
                <polygon points=${b.haloPoints} fill=${`url(#${b.haloShadeId})`} />
                <polygon points=${b.points} fill=${`url(#${b.shadeId})`} />
                ${b.shadows.map((p) => shadowPoly(p, "#fff"))}
              </g>`
            : nothing
        )}
      </mask>`;
  return svg`
    <defs>
      ${shade}
      <!-- The wall shadows again, for the warm patches themselves. -->
      <mask id=${shadowId} maskUnits="userSpaceOnUse" x=${x} y=${y} width=${w} height=${h}>
        ${cover("#fff")}
        ${shadows.map((p) => shadowPoly(p, "#000"))}
      </mask>
      <!-- The halo rectangle of each skylight, so its contribution to the
           shade mask above can be confined to its own light. Same reason the
           masks below are per-skylight: what one roof light does is nobody
           else's business. -->
      ${beams.map((b) =>
        b && b.sky
          ? svg`<clipPath id=${b.clipId} clipPathUnits="userSpaceOnUse">
              <polygon points=${b.haloPoints} />
            </clipPath>`
          : nothing
      )}
      <!-- …and one per skylight, carrying its downwind walls alone. A mask
           each rather than a shared one because "downwind" is measured from
           the roof light, so no two skylights have the same answer. -->
      ${beams.map((b) =>
        b && b.sky
          ? svg`<mask id=${b.shadowMaskId} maskUnits="userSpaceOnUse"
                      x=${x} y=${y} width=${w} height=${h}>
              ${cover("#fff")}
              ${b.shadows.map((p) => shadowPoly(p, "#000"))}
            </mask>`
          : nothing
      )}
    </defs>
    <g class="fp-sunlight">
      ${
        paint.shade === null
          ? nothing
          : svg`<rect x=${x} y=${y} width=${w} height=${h}
            style=${`fill:${cssColorOr(paint.shade, SUN_SHADE_COLOR)};`}
            opacity=${SUN_SHADE * strength} mask=${`url(#${shadeId})`} />`
      }
      ${beams.map((b) =>
        b
          ? fade(b, b.lightId, cssColorOr(paint.light, SUN_LIGHT_COLOR), b.sky ? "core" : "beam")
          : nothing
      )}
      ${beams.map((b) =>
        b && b.halo
          ? fade(b.halo, b.haloLightId, cssColorOr(paint.light, SUN_LIGHT_COLOR), "halo")
          : nothing
      )}
      <g mask=${`url(#${shadowId})`} opacity=${SUN_PATCH_OPACITY * strength * direct}>
        ${beams.map((b) =>
          b && !b.sky
            ? svg`<polygon class="fp-sunbeam" points=${b.points}
                            fill=${`url(#${b.lightId})`} />`
            : nothing
        )}
      </g>
      <!-- Each roof light through a mask of its own, carrying the walls
           downwind of it and no others — the reason spelled out above. -->
      ${beams.map((b) =>
        b && b.sky
          ? svg`<g mask=${`url(#${b.shadowMaskId})`} opacity=${SUN_PATCH_OPACITY * strength * direct}>
              <polygon class="fp-sunbeam fp-skylight-halo" points=${b.haloPoints}
                       fill=${`url(#${b.haloLightId})`} />
              <polygon class="fp-sunbeam fp-skylight-patch" points=${b.points}
                       fill=${`url(#${b.lightId})`} />
            </g>`
          : nothing
      )}
    </g>`;
}

/**
 * Whether Home Assistant is showing its dark theme. `themes.darkMode` is the
 * resolved answer — "auto" already settled against the device — but it is
 * newer than the helper library's types, hence the cast.
 */
export function hassDarkMode(hass: unknown): boolean {
  return !!(hass as { themes?: { darkMode?: boolean } } | undefined)?.themes?.darkMode;
}

/**
 * Which background image a floor shows, and how, in light or dark mode
 * (issue #366). A dark image of its own wins; otherwise the light one, inverted
 * if asked. A floor with only a dark image shows nothing in light mode.
 */
export function floorImage(
  floor: Pick<Floor, "image" | "imageDark" | "imageInvertDark">,
  dark: boolean
): { href: string; filter?: string } | undefined {
  if (dark && floor.imageDark) return { href: floor.imageDark };
  if (!floor.image) return undefined;
  // invert() alone would turn a red radiator cyan; turning the hue back round
  // keeps colours roughly what they were while light and dark swap.
  if (dark && floor.imageInvertDark) return { href: floor.image, filter: "invert(1) hue-rotate(180deg)" };
  return { href: floor.image };
}

/**
 * Render direct sunlight & building wall shadows cast on outdoor floors (isOutdoor: true).
 */
export function renderOutdoorSunlight(
  walls: readonly Wall[],
  width: number,
  height: number,
  id: string,
  opts: SunlightOptions,
): SVGTemplateResult | typeof nothing {
  const { dir, strength = 1 } = opts;
  const direct =
    typeof opts.direct === "number" && Number.isFinite(opts.direct)
      ? Math.max(0, Math.min(1, opts.direct))
      : 1;
  if (strength <= 0) return nothing;

  const reach = Math.min(width, height) * sunReachFraction(opts.reach);
  const shadeColor = opts.shade === undefined ? SUN_SHADE_COLOR : opts.shade;
  if (shadeColor === null) return nothing;

  const shadowPolys = walls.map((w) => ({
    poly: polyPoints(sunShadowPolygon(w, dir, reach)),
    thickness: wallThickness(w.thickness),
  }));
  if (shadowPolys.length === 0) return nothing;

  const opacity = SUN_SHADE * strength * direct;

  return svg`
    <g class="fp-sunlight fp-outdoor-sunlight" id=${id}>
      ${shadowPolys.map((s) =>
        svg`<polygon class="fp-outdoor-shadow" points=${s.poly} fill=${cssColorOr(shadeColor, SUN_SHADE_COLOR)} opacity=${opacity} stroke=${cssColorOr(shadeColor, SUN_SHADE_COLOR)} stroke-width=${s.thickness} />`
      )}
    </g>`;
}

/**
 * `preserveAspectRatio` for a floor's background image (issue #86).
 *
 * SVG already knows how to do this, so the fit option is a straight mapping
 * rather than any arithmetic of ours: `none` stretches, `meet` fits inside
 * (letterbox), `slice` fills and crops. Centred in both directions.
 *
 * This governs only how the bitmap maps into its own rect — the rect still
 * spans the canvas, so element coordinates are untouched and a plan traced
 * over the image keeps its alignment with everything else.
 */
export function imageFitRatio(fit: Floor["imageFit"]): string {
  switch (fit) {
    case "contain":
      return "xMidYMid meet";
    case "cover":
      return "xMidYMid slice";
    default:
      // Unset and any stray value fall back to the historical behaviour.
      return "none";
  }
}

/**
 * Build an SVG `<mask>` (white field with a black rect at each opening) that, when
 * applied to the wall layer, removes the wall pixels behind doors/windows so a gap
 * shows through — including any background image. Shared by the live card and the
 * editor so both cut walls identically. Wrap the wall strokes in
 * `<g mask="url(#id)">` (or set `mask="url(#id)"` on each wall line).
 *
 * The mask's own region is stated explicitly (issue #102). Left unset it defaults
 * to -10%..110% *of the viewport*, and the rotated card (issue #33) swaps the
 * viewport's width and height while the mask content stays in plan coordinates —
 * so on a 1000x600 plan turned 90°, the region ended at 110% of 600 and every
 * wall past x=660 was masked away. Only walls, because only walls wear the mask.
 * A margin of one wall thickness keeps strokes that sit on the canvas edge whole.
 */
export function renderWallMask(
  openings: Opening[],
  width: number,
  height: number,
  id: string
): SVGTemplateResult {
  const cutH = WALL_THICKNESS + 4;
  const pad = WALL_THICKNESS;
  return svg`
    <defs>
      <mask id=${id} maskUnits="userSpaceOnUse"
            x=${-pad} y=${-pad} width=${width + pad * 2} height=${height + pad * 2}>
        <rect x=${-pad} y=${-pad} width=${width + pad * 2} height=${height + pad * 2}
              fill="white" />
        ${openings.map((o) => {
          // Nothing to cut: a skylight stands in no wall, and one drawn over
          // one would rub a hole in it that no symbol then fills.
          if (openingIsSkylight(o)) return nothing;
          const half = o.length / 2;
          return svg`<rect x=${o.x - half} y=${o.y - cutH / 2}
                           width=${o.length} height=${cutH} fill="black"
                           transform="rotate(${o.angle} ${o.x} ${o.y})" />`;
        })}
      </mask>
    </defs>`;
}

/**
 * Arithmetic-mean centroid of a polygon's vertices. Not an exact
 * center-of-mass for a non-convex shape, but that precision isn't needed
 * here — it's only used for approximate editor positions and marquee/click
 * hit-testing (see `elementsInRect` in editor-geometry.ts).
 */
export function polygonCentroid(points: readonly AreaPoint[]): { x: number; y: number } {
  if (!points.length) return { x: 0, y: 0 };
  const sum = points.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

/**
 * Area-weighted centroid — the polygon's centre of *mass* by the shoelace
 * formula — or undefined when the polygon encloses no area (fewer than three
 * points, or all of them collinear), where the quantity is not defined.
 *
 * Winding does not matter: signed area appears in both the numerator and the
 * denominator, so a clockwise polygon and its counter-clockwise twin return
 * the same point.
 */
function polygonAreaCentroid(points: readonly AreaPoint[]): { x: number; y: number } | undefined {
  if (points.length < 3) return undefined;
  let twiceArea = 0;
  let x = 0;
  let y = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const pi = points[i]!;
    const pj = points[j]!;
    const cross = pj.x * pi.y - pi.x * pj.y;
    twiceArea += cross;
    x += (pj.x + pi.x) * cross;
    y += (pj.y + pi.y) * cross;
  }
  if (twiceArea === 0) return undefined;
  return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
}

/**
 * Centre room labels by floor area, rather than the number of vertices on each
 * side. Keep the previous placement when the area centroid is outside a concave
 * room or the polygon has no area. This fallback does not guarantee an interior
 * label for every concave polygon.
 */
export function areaLabelPoint(points: readonly AreaPoint[]): { x: number; y: number } {
  const centroid = polygonAreaCentroid(points);
  if (centroid && pointInPolygon(points, centroid.x, centroid.y)) return centroid;
  return polygonCentroid(points);
}

/** Neutral (unzoomed) result of {@link areaZoomTransform} — identity view. */
export const IDENTITY_ZOOM: AreaZoomTransform = { scale: 1, txPercent: 0, tyPercent: 0 };

export interface AreaZoomTransform {
  /** Uniform scale applied to the whole plan. */
  scale: number;
  /** Translation as a percentage of the transformed element's own box (so it
   *  is resolution-independent — see the CSS `translate()` percentage rule). */
  txPercent: number;
  tyPercent: number;
}

/**
 * A CSS `translate(%) scale()` pair that frames an area's bounding box inside
 * the `w`×`h` canvas ("zoom in to an area on tap"). Applied with
 * `transform-origin: 0 0` to a wrapper around both the SVG and the HTML
 * overlay, so both layers — which are positioned in two different ways —
 * reframe identically instead of drifting apart.
 *
 * Uses `rotatePlanPoint` on the area's own points rather than the raw
 * `points` array so this lines up with a rotated plan (issue #33): the
 * overlay already remaps every point through the same function, and the SVG
 * layer carries the matching group transform.
 *
 * `padFrac` pads the bounding box (as a fraction of its own larger
 * dimension) so the zoomed room isn't cropped edge-to-edge; `maxScale`
 * caps how far a small room can zoom in. Never zooms *out* past 1x — an
 * area bigger than the canvas simply fills it edge-to-edge.
 *
 * The pan is clamped so the plan's own edge never moves inside the visible
 * box — centering a room near a corner would otherwise pan the wrapper past
 * the canvas and show bare card background where the plan should be. At
 * `scale === 1` the clamp range collapses to exactly `[0, 0]`, so a room too
 * big to zoom into (taller or wider than the canvas) reports no pan either —
 * without this, tapping such a room would slide the plan sideways for no
 * zoom at all.
 */
export function areaZoomTransform(
  points: readonly AreaPoint[],
  w: number,
  h: number,
  rot: number,
  padFrac = 0.15,
  maxScale = MAX_AREA_ZOOM_FIT,
  /**
   * A room's own zoom, overriding the fit (issue #222). Undefined keeps the
   * fitted scale, which is every room that has not asked for something else.
   * Pass it through {@link resolveAreaZoom} rather than raw config.
   */
  explicitScale?: number,
  /**
   * The frame the plan is displayed in (issue #261). Under the isometric
   * view the room is framed where it is drawn — where its projected outline
   * lands — rather than where it sits on the flat plan. Absent means flat.
   */
  frame?: DisplayFrame
): AreaZoomTransform {
  if (!points.length) return IDENTITY_ZOOM;
  const rd = rotatedCanvasSize(w, h, rot);
  const f: DisplayFrame = frame ?? { w: rd.w, h: rd.h, projection: "plan", wallHeight: 0 };
  const rotated = points.map((p) => {
    const r = rotatePlanPoint(p.x, p.y, w, h, rot);
    return projectPlanPoint(r.x, r.y, f);
  });
  const d = projectedCanvasSize(f);
  const xs = rotated.map((p) => p.x);
  const ys = rotated.map((p) => p.y);
  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys) - (f.projection === "iso" ? f.wallHeight : 0);
  let maxY = Math.max(...ys);
  if (f.projection === "iso" && f.orbitSpan !== undefined) {
    // Keep a focused room at one scale throughout its orbit, just like the
    // whole floor. Its enclosing circle fits even at the widest midway angle.
    const left = Math.min(...points.map((p) => p.x));
    const right = Math.max(...points.map((p) => p.x));
    const top = Math.min(...points.map((p) => p.y));
    const bottom = Math.max(...points.map((p) => p.y));
    const centre = rotatePlanPoint((left + right) / 2, (top + bottom) / 2, w, h, rot);
    const at = projectPlanPoint(centre.x, centre.y, f);
    const bounds = projectedCanvasSize({ ...f, padding: 0,
      orbitSpan: Math.SQRT2 * Math.hypot(right - left, bottom - top) });
    minX = at.x - bounds.w / 2;
    maxX = at.x + bounds.w / 2;
    minY = at.y - (bounds.h - f.wallHeight) / 2 - f.wallHeight;
    maxY = at.y + (bounds.h - f.wallHeight) / 2;
  }
  const pad = Math.max(maxX - minX, maxY - minY) * padFrac;
  const bw = Math.max(maxX - minX + pad * 2, 1);
  const bh = Math.max(maxY - minY + pad * 2, 1);
  // The room's own zoom wins over the fit when it has one: the fit is a guess
  // at a good framing, and this is someone saying the guess was wrong.
  // Centring is unaffected — this sets how close, not where (issue #222).
  const fitted = Math.max(1, Math.min(maxScale, Math.min(d.w / bw, d.h / bh)));
  const scale = explicitScale ?? fitted;
  // A non-finite input (NaN/Infinity coordinates from a hand-edited config)
  // must never reach the style sink: --fp-inv-zoom:NaN invalidates the whole
  // custom property, and .item's transform is built from it, so every device
  // badge on the plan would lose its centering along with the scale.
  if (!Number.isFinite(scale)) return IDENTITY_ZOOM;
  const cxFrac = (minX + maxX) / 2 / d.w;
  const cyFrac = (minY + maxY) / 2 / d.h;
  // Range collapses to [0, 0] at scale === 1, so an unzoomable room (bigger
  // than the canvas along its binding axis) reports no pan.
  const clamp = (t: number) => Math.min(0, Math.max(100 * (1 - scale), t));
  return {
    scale,
    txPercent: clamp(50 - scale * cxFrac * 100),
    tyPercent: clamp(50 - scale * cyFrac * 100),
  };
}

/**
 * A room's configured zoom, clamped, or `undefined` when it has none and the
 * fit should stand (issue #222).
 *
 * Below 1 is clamped **to 1**, not honoured and not refused: it would zoom
 * *out* past the whole plan, which is what the zoom-out button is for, and 1
 * is the nearest thing to it that means anything. A non-finite value is the
 * one case that does fall back to the fit, on the same reasoning as {@link
 * areaZoomTransform}'s own guard — a NaN scale reaches a style sink and takes
 * the overlay's centring down with it.
 */
export function resolveAreaZoom(a: Pick<Area, "zoom">): number | undefined {
  const raw = a.zoom;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined;
  return Math.max(1, Math.min(MAX_AREA_ZOOM, raw));
}

/**
 * What the overlay counter-scales by while the plan is zoomed — the value
 * behind `--fp-inv-zoom` (issue #222).
 *
 * `1 / zoomScale` is the counter-scale that holds the overlay at the size it
 * has at full plan, which is what zooming has always done. `zoomedOverlayScale`
 * multiplies that, so 1 keeps today's behaviour exactly and 1.5 draws every
 * badge, label and tracker half again as large *while zoomed only*.
 *
 * Unzoomed it returns 1 rather than the multiplier: the setting is about the
 * zoomed view, and applying it at full plan would resize every plan that set
 * it the moment it was set. A non-finite or non-positive multiplier is
 * ignored for the same reason the transform guards its own scale — this value
 * lands in a custom property that the badge transform is built from.
 *
 * `auto` is the multiplier nobody can write down: the zoom itself. Badges then
 * scale with the drawing, so they are bigger by exactly the factor the room
 * was zoomed by and no more — which is the one setting that makes a device
 * easier to read without crowding its neighbours any worse than the full plan
 * already did. A fixed number cannot express it, because the fitted zoom is a
 * property of each room's shape: the same 2 that suits a small bathroom
 * overshoots a living room that only zooms 1.3x, and overshooting is what
 * makes badges overlap.
 */
export function zoomedOverlayScale(zoomScale: number, multiplier?: number | "auto"): number {
  if (!Number.isFinite(zoomScale) || zoomScale <= 1) return 1;
  // Cancel the counter-scale entirely: the overlay rides the zoom transform.
  if (multiplier === "auto") return 1;
  const m =
    typeof multiplier === "number" && Number.isFinite(multiplier) && multiplier > 0
      ? multiplier
      : DEFAULT_ZOOMED_OVERLAY_SCALE;
  return (1 / zoomScale) * m;
}

/**
 * Diagonal hatching, at 45°, spaced in canvas units so it keeps the same weight
 * on the plan whatever size the card is drawn at.
 */
export const DEAD_SPACE_HATCH_GAP = 12;
export const DEAD_SPACE_HATCH_WIDTH = 1.5;
/**
 * Deliberately faint. A dead space is an absence — the plan should read "there
 * is nothing here", not draw the eye to it the way a lit room or an active
 * device does.
 */
export const DEAD_SPACE_HATCH_OPACITY = 0.4;

/**
 * The `<pattern>` the dead-space polygons fill with (issue #88): one vertical
 * line per tile, with the whole tile turned 45°, which is what makes the
 * hatching continuous across tile edges — a diagonal line drawn corner to
 * corner inside an upright tile shows a seam wherever the tiles meet.
 *
 * `patternUnits="userSpaceOnUse"` ties the spacing to canvas units rather than
 * to each polygon's bounding box, so a broom cupboard and a sealed courtyard
 * hatch at the same pitch instead of the small one looking finely cross-hatched.
 *
 * Rendered once per plan; `id` must be unique per card instance, since several
 * cards can share a document.
 */
export function renderDeadSpaceHatch(id: string): SVGTemplateResult {
  return svg`
    <defs>
      <pattern id=${id} width=${DEAD_SPACE_HATCH_GAP} height=${DEAD_SPACE_HATCH_GAP}
               patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line class="fp-dead-space-line" x1="0" y1="0" x2="0" y2=${DEAD_SPACE_HATCH_GAP}
              stroke=${SKIN_WALL} stroke-width=${DEAD_SPACE_HATCH_WIDTH} />
      </pattern>
    </defs>`;
}

/**
 * One dead space, hatched (issue #88). The ring comes from `deadSpaces()` and
 * runs down the centrelines of the walls that seal the region, so the hatching
 * reaches under the walls and is trimmed by them being drawn on top — which is
 * exactly how it should meet them.
 *
 * `fill-rule="nonzero"` (the default, stated for the reason) matters here: a
 * region with a stub wall poking into it comes back as a ring that walks out
 * along the stub and back, and evenodd would read that zero-width spike as a
 * hole and leave a scratch across the hatching.
 */
export function renderDeadSpace(
  points: readonly AreaPoint[],
  patternId: string
): SVGTemplateResult {
  const pts = points.map((p) => `${p.x},${p.y}`).join(" ");
  return svg`<polygon class="fp-dead-space" points=${pts}
                      fill=${`url(#${patternId})`} fill-rule="nonzero"
                      fill-opacity=${DEAD_SPACE_HATCH_OPACITY} stroke="none" />`;
}

export function outdoorZoneDefaultColor(kind?: OutdoorZoneKind): string | undefined {
  switch (kind) {
    case "lawn":
      return "#4CAF50";
    case "patio":
      return "#9E9E9E";
    case "pool":
      return "#2196F3";
    case "terrace":
      return "#A1887F";
    case "driveway":
      return "#607D8B";
    case "garden":
      return "#8BC34A";
    case "courtyard":
      return "#D7CCC8";
    default:
      return undefined;
  }
}

/**
 * A room's translucent fill polygon, with no stroke of its own — the outline
 * is a separate pass, drawn above the walls by {@link renderAreaBorder}.
 * `color`/`opacity` are config-supplied style values, so they go through the
 * same injection allowlist as every other color/number field (see css-safe.ts).
 *
 * `rest` is the automatic room tint (`roomTints: auto`, see room-tints.ts):
 * what an uncoloured room rests at instead of the accent. It never applies to a
 * room with its own `color` — the caller passes none for one — and a live fill
 * still wins over it, so state colouring and `highlight` behave as before.
 */
export function renderArea(
  a: Area,
  liveColor?: string,
  rest?: { color: string; opacity: number }
): SVGTemplateResult {
  const pts = a.points.map((p) => `${p.x},${p.y}`).join(" ");
  // `liveColor` has already been through the allowlist by areaColor(). When it
  // is present the area is "live" and `highlight` decides whether that color
  // lands on the fill, the outline, or both.
  const liveFill = liveColor !== undefined && (a.highlight ?? "fill") !== "border";

  // activeOpacity is a fill concern, so it only applies when the fill is live.
  // A room's own colour always beats a tint, whatever the caller passed, and
  // so does an outdoor zone's default colour: a lawn stays lawn green.
  const zoneColor = outdoorZoneDefaultColor(a.zoneKind);
  const tint = a.color || zoneColor ? undefined : rest;
  const opacity = liveFill ? a.activeOpacity ?? a.opacity : tint ? tint.opacity : a.opacity;
  // A tint is a library constant built by roomTintFill, not config, so it
  // needs no allowlist pass; the room's own colour still goes through one.
  const restFill = tint ? tint.color : cssColorOr(a.color, zoneColor ?? SKIN_ACCENT);

  // Stroke stays pinned off rather than omitted: this element is reused across
  // live/rest updates, and stating it keeps the fill pass unable to draw an
  // outline no matter what the border pass above the walls is doing.
  return svg`<polygon class="fp-area" data-id=${cssIdent(a.id) ?? nothing}
                       data-entity=${cssEntityId(a.entity) ?? nothing}
                       points=${pts}
                       fill=${liveFill ? liveColor : restFill}
                       fill-opacity=${cssNumber(opacity, DEFAULT_AREA_OPACITY)}
                       stroke="none"
                       stroke-width="0" />`;
}

/**
 * A room's outline — drawn as its own pass **above the walls**.
 *
 * An area polygon almost always traces the room it encloses, which means it
 * runs down the centerline of that room's walls. Walls are stroked at
 * {@link WALL_THICKNESS} over the top of the fills, so an outline drawn with
 * the fill lands underneath the very wall it follows and cannot be seen at
 * all. That left `highlight: "border"` (#107) inert on any plan whose areas
 * follow its walls, which is very nearly all of them.
 *
 * Drawn above, the outline colors the room's own walls: an occupied or lit
 * room announces itself along its boundary instead of tinting everything
 * inside it, which is what `highlight: "border"` was for. The caller draws
 * this inside the wall mask, so doorways and windows stay cut out of the
 * outline exactly as they are cut out of the wall.
 *
 * A **live** border is clipped to its own room (`clipId` names the clip path
 * the caller must keep unique). Rooms share walls, and an unclipped stroke
 * straddles the boundary and paints the neighbour's face as well as its own —
 * so on a wall between two live rooms whichever area sits later in `areas:`
 * simply wins the whole wall, and reordering the config silently changes what
 * the plan says. Clipped, each room paints its own side and a corner where
 * several rooms meet splits between them. A **static** `borderColor` is drawn
 * as authored — centered on the polygon, unclipped — since it is decoration
 * placed deliberately rather than a per-room signal.
 *
 * Carries the same `data-id` / `data-entity` hooks as the fill (#111) under its
 * own `fp-area-border` class, so a rule can target a room's outline and its
 * fill separately. They go on the drawn polygon only: a `<clipPath>` is never
 * rendered, so a rule matching one would look like it silently does nothing.
 *
 * Returns `nothing` when there is no outline to draw — the default.
 */
export function renderAreaBorder(
  a: Area,
  liveColor?: string,
  clipId?: string
): SVGTemplateResult | typeof nothing {
  const liveBorder = liveColor !== undefined && (a.highlight ?? "fill") !== "fill";
  const stroke = liveBorder
    ? liveColor
    : a.borderColor
      ? cssColorOr(a.borderColor, "none")
      : undefined;
  if (stroke === undefined || stroke === "none") return nothing;

  const pts = a.points.map((p) => `${p.x},${p.y}`).join(" ");
  // `borderWidth` is always the width actually seen. A live border defaults to
  // half the wall: the wall is centered on the same line the polygon follows,
  // so the room only owns the inner half of it. Anything wider runs past the
  // wall's inner face onto the floor, over any furniture standing against that
  // wall, and — since the opening mask only cuts WALL_THICKNESS + 4 — out
  // through the doorways as a sliver either side of the cut. A static border is
  // decoration and keeps its thinner default.
  const width = cssNumber(
    a.borderWidth,
    liveBorder ? WALL_THICKNESS / 2 : DEFAULT_AREA_BORDER_WIDTH
  );

  if (!liveBorder || clipId === undefined) {
    return svg`<polygon class="fp-area-border" data-id=${cssIdent(a.id) ?? nothing}
                        data-entity=${cssEntityId(a.entity) ?? nothing}
                        points=${pts} fill="none"
                        stroke=${stroke} stroke-width=${width} />`;
  }

  // Clipping keeps only the inner half of the stroke, so it is drawn at twice
  // the width to leave `width` showing on this room's own side.
  return svg`
    <clipPath id=${clipId}><polygon points=${pts} /></clipPath>
    <polygon class="fp-area-border" data-id=${cssIdent(a.id) ?? nothing}
             data-entity=${cssEntityId(a.entity) ?? nothing}
             points=${pts} fill="none" clip-path=${`url(#${clipId})`}
             stroke=${stroke} stroke-width=${width * 2} />`;
}

/**
 * A furniture diagram: the symbol named by `f.type`, drawn as line art inside
 * its w\u00d7h box, centered at the origin and then translated and rotated into
 * place. Defaults to gray so it reads differently from black walls.
 *
 * Every glyph is data now (issue #90) \u2014 one JSON file per symbol under
 * `furniture/`, plus whatever a config's own `symbols:` adds. `override` is the
 * entity-driven color resolved by the caller (issue #82) \u2014 see
 * {@link furnitureColor}; the editor passes nothing and keeps the static look
 * while you are drawing.
 *
 * An unknown type draws the plain box with no detail, which is what the old
 * hand-written `switch`'s `default` case did: a config naming a symbol that was
 * never installed leaves a placeholder you can see and move, rather than an
 * invisible hole in the plan.
 */
export function renderFurniture(
  f: Furniture,
  override?: string,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
): SVGTemplateResult {
  const color = override ?? f.color ?? FURNITURE_COLOR;
  const parts = renderSymbolParts(findSymbol(catalog, f.type) ?? FALLBACK_SYMBOL, f.w, f.h, color);

  // `hand: "left"` is the same symbol reflected, not a second drawing \u2014 which is
  // what the L-shaped sectional's two hands always were, and it now works on any
  // symbol. A mirror is uniform in |scale|, so strokes keep their width.
  const mirror = f.hand === "left" ? " scale(-1 1)" : "";

  return svg`<g class=${`fp-furniture fp-furniture-${cssIdent(f.type) ?? "unknown"}`}
                data-id=${cssIdent(f.id) ?? nothing}
                data-entity=${cssEntityId(f.entity) ?? nothing}
                transform="translate(${f.x} ${f.y}) rotate(${f.angle ?? 0})${mirror}">${parts}</g>`;
}

/**
 * The piece as it stands right now (issue #196). A symbol with an `extend`
 * — the awning, the curtain — is drawn at its config size only when fully
 * extended; otherwise the moving side shrinks toward its start edge, down to
 * the symbol's `min`, and the centre moves with it so that edge stays put on
 * the wall. Every other piece, and one with no entity, comes back unchanged:
 * an unbound awning draws extended, which is also how the editor shows it.
 *
 * The cover's position is read the way a shutter's is ({@link shutterAmount}),
 * so a dropout reads as a closed cover rather than a guess: an awning draws
 * retracted, and a curtain (`open: "retracted"`) draws fully across.
 * `invert` turns the position round (issue #410) but never the dropout.
 */
export function shownFurniture(
  f: Furniture,
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
): Furniture {
  const ext = findSymbol(catalog, f.type)?.extend;
  if (!ext || !f.entity) return f;
  const open = shutterAmount(state, f.invert === true);
  const out = ext.open === "extended" ? open : 1 - open;
  const k = ext.min + (1 - ext.min) * out;
  if (k >= 1) return f;
  const full = ext.axis === "w" ? f.w : f.h;
  const shift = (full * (1 - k)) / 2;
  // In the piece's own frame: toward the far edge along the moving axis. A
  // mirrored piece starts from the right, so a curtain can gather either way.
  const lx = ext.axis === "w" ? (f.hand === "left" ? -shift : shift) : 0;
  const ly = ext.axis === "h" ? shift : 0;
  const rad = ((f.angle ?? 0) * Math.PI) / 180;
  return {
    ...f,
    x: f.x - (lx * Math.cos(rad) - ly * Math.sin(rad)),
    y: f.y - (lx * Math.sin(rad) + ly * Math.cos(rad)),
    ...(ext.axis === "w" ? { w: full * k } : { h: full * k }),
  };
}

/**
 * The piece as it is drawn right now, as one or more parts. A curtain with
 * `hand: center` is a pair that meets in the middle and gathers at both ends
 * (issue #196): each half is the same curtain, half as wide, gathering at its
 * own end. Everything else is the single piece {@link shownFurniture} gives.
 * Both halves keep the piece's id, so they stay one thing to tap and to style.
 */
export function shownPieces(
  f: Furniture,
  state: { state: string; attributes?: Record<string, unknown> } | undefined,
  catalog: SymbolCatalog = BUILTIN_SYMBOLS,
): Furniture[] {
  if (f.hand !== "center" || findSymbol(catalog, f.type)?.extend?.axis !== "w") {
    return [shownFurniture(f, state, catalog)];
  }
  const q = f.w / 4;
  const rad = ((f.angle ?? 0) * Math.PI) / 180;
  const half = (side: -1 | 1): Furniture => ({
    ...f,
    x: f.x + side * q * Math.cos(rad),
    y: f.y + side * q * Math.sin(rad),
    w: f.w / 2,
    // The left half gathers at the left end, the right half mirrored at the right.
    hand: side < 0 ? "right" : "left",
  });
  return [shownFurniture(half(-1), state, catalog), shownFurniture(half(1), state, catalog)];
}

/**
 * Concentric pulsing rings for presence/movement devices. When `active`, the rings
 * animate (CSS keyframes `fp-ripple`, defined in each component's styles); when idle
 * only the faint center dot shows.
 */
export function renderRipple(
  active: boolean,
  color: string,
  sizePx: number,
  direction: number,
  width: number,
  rings = 3,
  scale: OverlayScale = "fixed"
): TemplateResult {
  function wrapAngle(value: number): number {
    return ((value % 360) + 360) % 360
  }
  function clamp(value: number, min: number, max: number): number {
    return Math.max(Math.min(value, max), min);
  }

  const size = overlayLength(cssNumber(sizePx, DEFAULT_RIPPLE_SIZE), scale);

  // direction gets wrapped, since 0° and 360° are actually the same
  const direction_ = wrapAngle(cssNumber(direction, DEFAULT_RIPPLE_DIRECTION));

  // width gets clamped, since a width of 0° and 360° is not the same and should not wrap
  const width_ = clamp(cssNumber(width, DEFAULT_RIPPLE_WIDTH), 0, 360);

  return html`
    <div
      class="ripple ${active ? "active" : ""}"
      style="width:${size};height:${size};--fp-ripple-color:${cssColorOr(color, SKIN_ACCENT)};--fp-ripple-direction:${direction_};--fp-ripple-width:${width_}"
    >
      <span class="dot"></span>
      ${Array.from(
        { length: rings },
        (_, i) => html`<span class="ring" style="animation-delay:${(i * 0.6).toFixed(2)}s;"></span>`
      )}
    </div>
  `;
}

/** Read a tracker sensor's current numeric value from HA, returning null when unavailable. */
export function trackerSensorReading(
  states: Record<string, { state: string } | undefined> | undefined,
  entity: string | undefined,
): number | null {
  if (!entity || !states) return null;
  const raw = states[entity]?.state;
  if (raw == null || isSensorOutage(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** Options for {@link renderTracker}. */
export interface TrackerRenderOptions {
  /**
   * Whether the tracker is being rendered inside the editor. In the editor the
   * zone rectangle is drawn (semi-transparent fill + dashed stroke) so the user
   * can see / grab the tracked area. In the live card it is invisible — only
   * the tracked-object animation renders.
   */
  editing: boolean;
  /** Live X-axis sensor reading (null when unavailable). */
  xReading: number | null;
  /** Live Y-axis sensor reading (null when unavailable). */
  yReading: number | null;
  /**
   * Tri-state presence gate per axis:
   * - `null` / undefined — no presence sensor configured for that axis (don't gate).
   * - `true` — presence detected, allow the marker.
   * - `false` — presence clear (or unavailable / unknown), hide the marker.
   *
   * If **any** configured gate is `false`, the whole marker hides — that's the
   * "either presence sensor reports clear, so we don't trust the position"
   * semantics. The zone outline still renders when `editing` so the user can
   * find and re-configure the tracker.
   */
  xPresent?: boolean | null;
  yPresent?: boolean | null;
}

/**
 * Render a Tracker as an SVG group: an optional editor-only zone outline plus a
 * live tracked-object marker driven by 1 or 2 distance sensors. Two-sensor mode
 * shows a pulsating triangle at the resolved `(x, y)` with concentric ripples;
 * one-sensor mode shows a faint pulsating line spanning the unknown axis with
 * ripple bands. CSS keyframes `fp-tracker-pulse`, `fp-tracker-ring` and
 * `fp-tracker-band` are provided by the host component's styles.
 */
export function renderTracker(t: Tracker, opts: TrackerRenderOptions): SVGTemplateResult {
  const color = t.color ?? SKIN_ACCENT;
  const dotR = (t.dotSize ?? DEFAULT_TRACKER_DOT_SIZE) / 2;
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  const angle = t.angle ?? 0;

  const fx = trackerAxisFraction(t.xSensor, opts.xReading);
  const fy = trackerAxisFraction(t.ySensor, opts.yReading);
  const hasX = fx != null;
  const hasY = fy != null;

  // Presence gate: hide the marker if any configured presence sensor reports
  // "not detected" (false). A null/undefined here means no gate is configured
  // for that axis, so it doesn't veto. With both gates unset the behaviour is
  // unchanged from before this feature landed.
  const presenceGated = opts.xPresent === false || opts.yPresent === false;

  // Local (centered) coordinates so a rotation around the rect center is trivial.
  const hw = t.w / 2;
  const hh = t.h / 2;

  // Zone outline — editor only.
  const zone = opts.editing
    ? svg`<rect class="tracker-zone ${presenceGated ? "presence-gated" : ""}"
                x=${-hw} y=${-hh} width=${t.w} height=${t.h}
                fill=${color} fill-opacity="0.08" stroke=${color} stroke-width="1.5"
                stroke-dasharray="6 4" rx="4" pointer-events="none" />`
    : svg``;

  let marker: SVGTemplateResult;
  if (presenceGated) {
    // A presence gate is configured AND reports clear → hide the marker.
    // The zone outline (editor only) above still renders, so the user can
    // tell the tracker exists, but no pulsating triangle / line distracts
    // when nobody is there. Runtime view shows nothing.
    marker = svg``;
  } else if (hasX && hasY) {
    // 2-sensor: pulsating triangle + ripple rings at the resolved (x, y).
    const mx = -hw + fx! * t.w;
    const my = -hh + fy! * t.h;
    // Equilateral-ish triangle pointing up, sized in user units (≈ dotR scale).
    const tri = `0,${-dotR} ${dotR * 0.9},${dotR * 0.7} ${-dotR * 0.9},${dotR * 0.7}`;
    const ringMax = Math.max(dotR * 3.5, Math.min(t.w, t.h) * 0.45);
    marker = svg`
      <g class="tracker-marker" style="transform:translate(${mx}px, ${my}px);">
        <circle class="tracker-ring" cx="0" cy="0" r="0"
                fill="none" stroke=${color} stroke-width="1.5"
                style="--fp-tracker-ring-max:${ringMax}px;" />
        <circle class="tracker-ring" cx="0" cy="0" r="0"
                fill="none" stroke=${color} stroke-width="1.5"
                style="--fp-tracker-ring-max:${ringMax}px; animation-delay:0.7s;" />
        <polygon class="tracker-dot" points=${tri} fill=${color} />
      </g>`;
  } else if (hasX || hasY) {
    // 1-sensor: faint pulsating line + ripple bands along the unknown axis.
    if (hasX) {
      // Vertical line at the X position, spanning full height.
      const lx = -hw + fx! * t.w;
      marker = svg`
        <g class="tracker-line" style="transform:translate(${lx}px, 0);">
          <line class="tracker-line-stroke" x1="0" y1=${-hh} x2="0" y2=${hh}
                stroke=${color} stroke-width="1.5" />
          <line class="tracker-band" x1="0" y1=${-hh} x2="0" y2=${hh}
                stroke=${color} stroke-width="3" stroke-linecap="round" />
          <line class="tracker-band" x1="0" y1=${-hh} x2="0" y2=${hh}
                stroke=${color} stroke-width="3" stroke-linecap="round"
                style="animation-delay:0.8s;" />
        </g>`;
    } else {
      // Horizontal line at the Y position, spanning full width.
      const ly = -hh + fy! * t.h;
      marker = svg`
        <g class="tracker-line tracker-line-h" style="transform:translate(0, ${ly}px);">
          <line class="tracker-line-stroke" x1=${-hw} y1="0" x2=${hw} y2="0"
                stroke=${color} stroke-width="1.5" />
          <line class="tracker-band" x1=${-hw} y1="0" x2=${hw} y2="0"
                stroke=${color} stroke-width="3" stroke-linecap="round" />
          <line class="tracker-band" x1=${-hw} y1="0" x2=${hw} y2="0"
                stroke=${color} stroke-width="3" stroke-linecap="round"
                style="animation-delay:0.8s;" />
        </g>`;
    }
  } else if (opts.editing) {
    // Editor placeholder: a faint center dot so the user can still see the tracker.
    marker = svg`<circle class="tracker-placeholder" cx="0" cy="0" r=${dotR}
                          fill=${color} fill-opacity="0.25" />`;
  } else {
    // Runtime + no sensors → render nothing.
    marker = svg``;
  }

  return svg`
    <g class="tracker fp-tracker ${opts.editing ? "editing" : ""}"
       data-id=${cssIdent(t.id) ?? nothing}
       transform="translate(${cx} ${cy}) rotate(${angle})">
      ${zone}${marker}
    </g>`;
}

/**
 * Project point (px,py) onto the nearest wall and return the snapped position +
 * the wall's angle (degrees). Returns null if no wall is within `threshold`.
 */
export function snapToWall(
  px: number,
  py: number,
  walls: { x1: number; y1: number; x2: number; y2: number }[],
  threshold: number
): { x: number; y: number; angle: number } | null {
  let best: { x: number; y: number; angle: number } | null = null;
  let bestDist = threshold;
  for (const w of walls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) continue;
    let t = ((px - w.x1) * dx + (py - w.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const sx = w.x1 + t * dx;
    const sy = w.y1 + t * dy;
    const dist = Math.hypot(px - sx, py - sy);
    if (dist < bestDist) {
      bestDist = dist;
      best = { x: sx, y: sy, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
    }
  }
  return best;
}

/** The layer and overlay entities and whether any layer follows the sun (for the watch list). */
export function lightLayerWatch(floor: Pick<Floor, "lightLayers" | "overlays">): { entities: string[]; sun: boolean } {
  const entities: string[] = [];
  let sun = false;
  const all = [...(floor.lightLayers ?? [])];
  for (const o of floor.overlays ?? []) {
    if (o?.entity) entities.push(o.entity);
    all.push(...(o?.lightLayers ?? []));
  }
  for (const l of all) {
    if (l?.entity) entities.push(l.entity);
    if (l && (l.sun === "sky" || l.sun === "moon" || typeof l.sun === "number")) sun = true;
  }
  return { entities, sun };
}
