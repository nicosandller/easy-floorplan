import type { HomeAssistant as BaseHomeAssistant, LovelaceCardConfig } from "custom-card-helpers";

/**
 * A single entity's state object. Reached by indexed access off the base `hass`
 * so we don't take a direct dependency on `home-assistant-js-websocket`, which
 * is only a transitive dep via `custom-card-helpers`.
 */
export type HassEntity = BaseHomeAssistant["states"][string];

/**
 * `custom-card-helpers` 1.9 predates `formatEntityState`, which real HA has
 * carried since 2023.9 and which this card relies on. Declare it rather than
 * casting at every use.
 */
export interface HomeAssistant extends BaseHomeAssistant {
  /**
   * HA's own state formatter. It applies the entity registry's display
   * precision, the locale's number format, the blank before a unit and the
   * wording of `unavailable` — none of which live on the state object. HA
   * hands out a placeholder that echoes the raw state until translations and
   * the registry load, then replaces the function whenever an input changes.
   */
  formatEntityState(stateObj: HassEntity, state?: string): string;
  /**
   * The same, for one of an entity's attributes. Carried by HA since 2023.9
   * and, like `formatEntityState`, the only thing that knows a cover position
   * is a percentage or a temperature has a degree sign — the raw attribute is
   * a bare number. Optional because a frontend older than that has none, which
   * {@link entityAttributeText} falls back for.
   */
  formatEntityAttributeValue?(stateObj: HassEntity, attribute: string): string;
  /**
   * An entity's name as HA's own cards show it when no name is set on the
   * card: composed from the entity, its device and that device's parent, out
   * of the registries. Since 2026.11 that can differ from the `friendly_name`
   * attribute, which HA plans to deprecate. Optional because a frontend older
   * than 2025.10 has none — and present is not the same as usable: called like
   * this, with the state object alone, it only answers as HA's cards do from
   * 2026.4. {@link entityNameText} holds that gate and falls back for the rest.
   */
  formatEntityName?(stateObj: HassEntity): string;
  /**
   * The entity registry as the frontend exposes it. `custom-card-helpers` does
   * not declare it, though HA has handed it to cards since 2023.4. It carries
   * the user's per-entity icon override, which never appears in the state's
   * `attributes`.
   */
  entities?: Record<string, { entity_id?: string; area_id?: string | null; device_id?: string | null; labels?: string[]; icon?: string; display_precision?: number } | undefined>;
  /** The device registry exposed by the frontend. */
  devices?: Record<string, { id?: string; area_id?: string | null; labels?: string[] } | undefined>;
  /** The area registry exposed by the frontend. */
  areas?: Record<string, { area_id?: string; floor_id?: string | null; labels?: string[] } | undefined>;
  /** The floor registry exposed by the frontend. */
  floors?: Record<string, { floor_id?: string; labels?: string[] } | undefined>;
  /**
   * HA has carried `darkMode` on `themes` since 2021; `custom-card-helpers`
   * predates it. Read by `roomTints` to pick each tint's dark side.
   */
  themes: BaseHomeAssistant["themes"] & { darkMode?: boolean };
  /**
   * Lazily loads on-demand frontend translation fragments (e.g. "config").
   */
  loadFragmentTranslation?(fragment: string): Promise<unknown>;
  /**
   * Resolves a path against the Home Assistant origin. HA's own badges pass
   * `entity_picture` through it, since that attribute is a bare path such as
   * `/api/image/serve/…`. Not declared by `custom-card-helpers`.
   */
  hassUrl?(path?: string): string;
}

/**
 * The slice of `hass` the card draws from.
 *
 * Every wording HA owns has to be listed here, not just reachable off the real
 * `hass`: this is what the card renders through, and anything missing silently
 * degrades to whatever the raw state object says. A cover position left off
 * this interface drew "50" on the card and "50%" in the editor, because the
 * editor hands the real `hass` straight to the same helper (issue #260).
 */
export interface RenderHass {
  states: Record<string, HassEntity | undefined>;
  formatEntityState(stateObj: HassEntity): string;
  formatEntityAttributeValue?(stateObj: HassEntity, attribute: string): string;
  formatEntityName?(stateObj: HassEntity): string;
  /** Read only for the version, which decides whether `formatEntityName` is usable. */
  config?: { version?: string };
  /** Read only for dark mode, which picks the side of every room tint. */
  themes?: { darkMode?: boolean };
  /**
   * The entity registry's display precision, read only by a value badge set to
   * `badgeDecimals: "auto"` (issue #452). Forwarded off the real `hass`, which
   * carries `display_precision` on `hass.entities` where one is set.
   */
  entities?: Record<string, { display_precision?: number } | undefined>;
}

/** A straight wall segment in virtual coordinate space. */
export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Divider line, drawn with the wall styling but dashed to read as a cut. */
  divider?: boolean;
  /**
   * Stroke width in virtual units. Defaults to {@link WALL_THICKNESS}
   * (render.ts) when unset, and clamped there (`wallThickness`) to at most
   * `MAX_SKIN_WALL_WIDTH` (skins.ts): the doorway mask that cuts this wall's
   * own doors and windows is sized off the shared `WALL_THICKNESS` constant,
   * not per-wall, so a wall drawn wider than that ceiling would not be fully
   * cleared by its own opening. Raise the ceiling only alongside that mask.
   */
  thickness?: number;
  /**
   * Per-wall height override in canvas units (0..MAX_WALL_HEIGHT).
   * When unset, the wall defaults to the card's overall `wallHeight` configuration.
   */
  height?: number;
  /**
   * What the line stands for (issue #182). Unset is a full-height `wall`.
   *
   * A `railing` is the low edge of a balcony, terrace or gallery: it is drawn
   * as a thin line, and it is not in the way of anything that happens above
   * waist height. Lamp light and sunlight carry on over it — a railing across
   * a balcony used to shade the balcony door behind it all day — and it seals
   * off no dead space, since what it encloses is open to the air.
   */
  kind?: WallKind;
  /**
   * Pinned in place in the editor (issue #191).
   *
   * A locked element still selects, still edits, still deletes — everything but
   * *move*. It cannot be dragged, its handles do not stretch it, and arrow keys
   * do not nudge it, alone or as part of a group. It also yields the click:
   * anything unlocked under the pointer is picked first, so an unlocked window
   * on a locked wall selects the window instead of the wall behind it.
   *
   * Both halves matter and neither is enough alone. Yielding the click without
   * pinning still lets a determined mis-click drag the wall; pinning without
   * yielding still costs a second click to get past it. Together they are what
   * the reporter asked for: "every time I want to move a window, I end up moving
   * a wall instead".
   *
   * Selectable on purpose, rather than untouchable the way a design tool's
   * locked layer is: those tools have a layers panel to unlock from and this
   * editor does not, so an element that could not be picked could never be
   * unlocked either.
   *
   * The editor writes it; nothing about the rendered card reads it.
   */
  locked?: boolean;
}

/** See {@link Wall.kind}. */
export type WallKind = "wall" | "railing";

/**
 * What kind of hole in the building this is.
 *
 * `door` and `window` are both holes in a **wall**, which is why they share
 * almost everything: a centre on a wall line, a length along it, a leaf that
 * swings or slides across the floor, and a beam of sun swept out of the gap.
 *
 * `skylight` is the one that is not (issue #285). It is a
 * hole in the **ceiling** — a velux, a roof light, a lantern — so it sits in
 * open floor rather than on a wall line, it has two plan dimensions rather
 * than one ({@link Opening.width}), and the sun does something else entirely
 * with it: no gap to sweep a beam out of, but a rectangle of light that lands
 * away from the opening by however far the light falls on its way down (see
 * `skylightPatchPolygon`).
 *
 * A third *type* rather than a fourth {@link Opening.motion}, and rather than
 * a top-level element of its own. It is a type because that is the level the
 * difference lives at — the same reason a window is not a door with the glass
 * flag set: what changes is where it sits, what the sun does with it, and what
 * it is drawn as, not how its sash travels. And it stays an {@link Opening}
 * because the other ninety per cent — an entity that says open or shut, a
 * blind over it with an entity of its own, colours, icons, gestures, actions,
 * locking, selection and drag — is exactly what an opening already is. Making
 * it a top-level array would have meant a second copy of all of it.
 *
 * `passage` is the gap with nothing in it (issue #309): an open doorway, an
 * archway, the frame an internal door was taken out of. It is a wall opening
 * like a door — it snaps to a wall, cuts the band, lets light and lamps
 * through, and is a way into a dead space — but it has no leaf, no arc and no
 * glass, and it is always open. Drawn as a door with the symbol hidden, it
 * would still carry a hinge, a swing and a sensor that could shut it; drawn
 * as two walls, it could not be measured and placed as the one width it is.
 * A type for the same reason the skylight is one: what it is drawn as and
 * what the light does with it differ, and there is no sash whose travel a
 * {@link Opening.motion} could describe.
 */
export type OpeningType = "door" | "window" | "skylight" | "passage";

/**
 * Whether this opening is a hole in the **ceiling** rather than in a wall.
 *
 * The one question every piece of wall arithmetic in the card has to ask
 * before it does anything with an opening, because all of it assumes the
 * opening is a gap in a line: the mask that cuts the wall band, the walls a
 * lamp's pool passes through, the shade a wall casts, the dead-space test that
 * reads an opening's centre as "this region has a way in". A skylight sits in
 * open floor and answers none of those; it is not on a wall to begin with, and
 * one that happened to be drawn over one would otherwise punch a hole through
 * it.
 *
 * A predicate rather than `o.type === "skylight"` spelled out at each of those
 * sites, because there are a dozen of them and every one is the same question.
 */
export function openingIsSkylight(o: Pick<Opening, "type">): boolean {
  return o.type === "skylight";
}

/**
 * Whether this opening is a plain **gap** in its wall — no leaf, no glass,
 * never shut (issue #309). See {@link OpeningType}.
 *
 * The mirror image of `motion: "fixed"`: a fixed pane is never clear whatever
 * its sensor says, and a passage is always clear whatever its sensor says. An
 * `entity` on one still badges and takes gestures, as it does on a fixed pane;
 * it just has nothing to move.
 */
export function openingIsPassage(o: Pick<Opening, "type">): boolean {
  return o.type === "passage";
}

/**
 * How a sliding opening's panels are arranged. Named as a type rather than
 * inlined on {@link Opening.sliderStyle} so the render and the editor agree on
 * the set — three of these carry a second moving panel and the list had started
 * being retyped by hand (issue #145). See that field for what each one draws.
 */
export type SliderStyle = "single" | "bypass" | "biparting" | "biparting-bypass" | "converging";

/**
 * A door, a window, a skylight or a passage. Positioned by its center point
 * and rotation so it can be dropped onto (and aligned with) a wall, but it is
 * stored independently. A skylight is in the ceiling and so snaps to no wall —
 * see {@link OpeningType}.
 */
export interface WindowPane {
  /** Relative share of the glass height. Defaults to 1. */
  height?: number;
  motion?: "fixed" | "swing" | "awning" | "slide-up" | "slide-down";
  /** Defaults to the window's entity and invert for movable panes. */
  entity?: string;
  invert?: boolean;
}

export interface Opening {
  id: string;
  /**
   * The kind of opening: a `door` (single leaf), a `window` (two leaves /
   * glass), a `skylight` (a hole in the ceiling), or a `passage` (a gap in the
   * wall with nothing in it). See {@link OpeningType}.
   */
  type: OpeningType;
  /**
   * How the opening moves. `swing` (default) is a hinged door / casement window;
   * `slide` is a sliding door / sliding window whose panel(s) travel along the
   * wall (see {@link sliderStyle}); `roll` is a roll-up cover — garage door,
   * roller shutter — whose slatted curtain leaves the floor plane (issue #45),
   * drawn thinning toward the track line as it opens.
   *
   * `fixed` is the one that does not move at all (issue #218): a bay window, a
   * picture window, a glass-brick panel — a hole in the wall filled with glass
   * and nothing hinged about it. It is a fourth *motion* rather than a flag
   * because that is what it is the fourth of, and because every other way of
   * saying it lies: a swing window with no sensor draws shut but still carries
   * a leaf and an arc, and one bound to a sensor could be told to open.
   *
   * A fixed opening ignores `entity` **for its drawing** — nothing to animate —
   * but keeps everything else an opening has: it is still tappable, still
   * badges, and still glass to the light. What it never is, is a gap: see
   * {@link openingClearFraction}, which answers 0 for it whatever a sensor says.
   *
   * `awning` is the top-hinged window (issue #272): hinged at its head, swung
   * out at the sill. A fifth motion for the same reason `fixed` is a fourth —
   * it is a different way of moving, and in plan it is a different drawing
   * entirely. A casement rotates *within* the plan and sweeps an arc across the
   * floor; an awning rotates about a horizontal axis and leaves the plan
   * altogether, so you see it edge-on projecting from the wall with the hinge
   * knuckles left behind on the wall line.
   *
   * Calling it a hinge direction on `swing` was the alternative, and it would
   * have made {@link sash} and {@link flipH} meaningless without saying so:
   * an awning has no hinge jamb to pick and no second leaf to hang. {@link flipV}
   * stays meaningful — it is which side of the wall the sash swings out to, so
   * it is also how you draw a bottom-hinged hopper opening inward.
   */
  motion?: "swing" | "slide" | "roll" | "fixed" | "awning";
  /**
   * How much of the opening the operable sash actually covers, as a fraction
   * of `length` (0..1]. Default 1 — the sash fills the opening, which is what
   * every window drew before this existed.
   *
   * The case it exists for (issue #218): a window where only part of it opens
   * and the rest is a fixed pane — one tall casement beside a wide fixed
   * light, the sash hung in a frame twice its width. Drawn shut the two are
   * indistinguishable; drawn open the difference is the whole point, because
   * a sash that swings the full width of the frame is a lie about how much
   * glass moves.
   *
   * Read by **single-leaf swing openings**, doors included — a door leaf
   * narrower than its frame is an ordinary sidelight door. The remainder
   * follows the type the rest of the symbol does: thin for a window's glass,
   * solid for a door's panel. A double is two leaves that already split the
   * opening between them, so there is no leftover to be fixed; sliders and
   * roll-ups have their own panel arithmetic. The leaf hangs at the hinge
   * jamb and the remainder beside it, so `flipH` moves both as one.
   *
   * Clamped to {@link MIN_SASH_SPAN}..1: a leaf of no width is a fixed pane,
   * which `motion: "fixed"` says properly.
   *
   * Sunlight and lamp glow are unaffected: glass admits its whole gap however
   * the sash sits, which is the rule {@link glowClearFraction} already
   * applies. What it does change is {@link openingClearFraction} — a half-width
   * sash swung fully open clears half the opening, not all of it.
   */
  sashSpan?: number;
  x: number;
  y: number;
  /** Length along the wall, in virtual units. For a skylight, its longer plan side. */
  length: number;
  /** Rotation in degrees, 0 = horizontal. */
  angle: number;
  /**
   * **Skylights only**: the other plan dimension, across {@link length}, in
   * virtual units. A wall opening has no such thing — it is a gap in a line,
   * and the wall's own thickness is all the width it has — but a roof window
   * is a rectangle you look down on, so it needs both sides.
   *
   * Defaults to {@link SKYLIGHT_WIDTH_RATIO} of `length`, which draws the
   * upright portrait proportions an ordinary velux has. Both sides matter to
   * the light and not only to the drawing: the patch a skylight lays on the
   * floor is this rectangle moved, so a long thin roof light lays a long thin
   * stripe.
   *
   * Ignored by doors and windows, which is why it is one field rather than a
   * `w`/`h` pair replacing `length`: `length` is what every existing plan
   * already stores, and a skylight's rotation still turns it the same way.
   */
  width?: number;
  /**
   * **Skylights only**: how high the ceiling is here, as a multiple of an
   * ordinary one. Default 1.
   *
   * Not a distance, because the plan has no unit for height — it is a section
   * through a house, so nothing in it is measured vertically. What this
   * actually scales is how far the patch of light **slides** from the skylight
   * before it reaches the floor, which is the only thing a ceiling height
   * changes about a plan view: light falling at an angle through a hole two
   * storeys up lands twice as far across the room as light through the same
   * hole in an ordinary ceiling.
   *
   * So `2` is a stairwell or a double-height living room, and `0.6` a low
   * attic where the velux is barely above your head. The plan-wide starting
   * point is {@link FloorplanCardConfig.skylightDrop}; this is the per-skylight
   * multiplier on it.
   */
  ceilingHeight?: number;
  /**
   * A **window**'s sill height, as a fraction of the wall height (default
   * `0.35`, what every window stood on before this existed). `0` is a
   * floor-to-ceiling window — a French window, a glazed wall — whose glass
   * starts at the floor; `0.6` a high bathroom or kitchen window.
   *
   * Only the 3D view reads it: a plan draws a window the same at any height,
   * as a plan does, and the light it lets in is worked out on the plan too.
   * Clamped to 0..{@link MAX_SILL} so there is always glass above it. Doors,
   * passages and skylights have no sill and ignore it.
   */
  sill?: number;
  /** Glass height in plan units, measured above the sill; clamped to the wall. */
  openingHeight?: number;
  /** Window – Multipane: full-width panes ordered from bottom to top. */
  panes?: WindowPane[];
  /** Door infill, bottom to top. The whole leaf moves together. */
  panels?: { height?: number; material?: "glass" | "solid" }[];
  /**
   * Optional entity (e.g. a contact `binary_sensor` or a `cover`) whose state
   * drives whether the opening is drawn open or closed. When unset, doors are
   * drawn open (swing symbol) and windows closed, matching a static floor plan.
   */
  entity?: string;
  /**
   * A second contact / `cover` driving the opening's **other** leaf, for
   * anything two-leaved with a sensor on each: a two-panel slider (issue
   * #145), or a hinged double — a casement window's two sashes, a double door
   * (issue #159). See {@link openingHasTwoLeaves} for which shapes qualify;
   * anything with one leaf ignores this.
   *
   * `entity` keeps the first leaf — the one at the −x jamb in the opening's own
   * frame, so `flipH` swaps which leaf each sensor draws, exactly as it mirrors
   * everything else. Unset (the default) leaves both on `entity`, which is what
   * a single-sensor opening has always drawn. `invert` covers both.
   */
  secondaryEntity?: string;
  /** Flip the open/closed interpretation of `entity` (for inverted sensors). */
  invert?: boolean;
  /**
   * Tilt-and-turn windows (issue #409): a sensor that tells a tilted sash from
   * one swung fully open. Either an angle in degrees — a Shelly BLU
   * Door/Window's rotation reads 0 shut, about 5 tilted and 0 again swung open
   * — or an on/off contact. While `entity` reads open and this reads tilted,
   * the sash is drawn leaning in from its head instead of swung; when
   * `entity` reads shut, the window is shut whatever this says.
   *
   * A window handle sensor needs none: an `entity` whose state is `tilted`
   * draws tilted on its own. Hinged windows only, and on a double the tilt is
   * the first leaf's, the one `entity` drives. See {@link resolveOpeningTilted}.
   */
  tiltEntity?: string;
  /**
   * Degrees at or above which a numeric {@link tiltEntity} reads tilted
   * (issue #409). Default {@link DEFAULT_TILT_THRESHOLD}. Ignored for an
   * on/off sensor.
   */
  tiltThreshold?: number;
  /**
   * Degrees at which a numeric {@link tiltEntity} reads fully tilted (issue
   * #409); between {@link tiltThreshold} and this the sash is drawn leaning
   * in proportion. Default {@link DEFAULT_TILT_FULL}. Ignored for an on/off
   * sensor, which is all or nothing.
   */
  tiltFull?: number;
  /** Color of the leaf/sash and swing arc while actively open. Falls back to the primary color. */
  activeColor?: string;
  /**
   * Color of the leaf/sash and swing arc while **closed** (issue #228). Falls
   * back to the wall color, which is what every opening drew before this
   * existed — a closed door has always been a line the same colour as the wall
   * it sits in, and that is exactly the problem when the thing you need to
   * notice is a door that is *shut*.
   *
   * The moving parts only: the jambs and the static frame stay the wall's
   * colour whether the opening is open or closed, so the symbol still reads as
   * a hole in a wall rather than a coloured shape. An external shutter follows
   * this too when it is down, the way it follows {@link activeColor} when it
   * is up.
   *
   * Applies while the leaf is **drawn shut**, which is not quite the same
   * question as "its entity is not active". The two agree for anything with a
   * contact on it; without one they part company, because a swing door with no
   * sensor is drawn open by the plan convention (see {@link
   * openingDefaultOpen}) and is never active. Each leaf of a double is asked
   * separately, so a pair with one sash open and one shut shows both colours.
   */
  inactiveColor?: string;
  /** Frame and glazing-bar color in the 3D view. */
  frameColor?: string;
  /**
   * Mirror the symbol left↔right in the opening's local frame. For a swing door
   * this moves the hinge to the other jamb; for a slider it reverses the slide
   * direction. Absent = the default orientation (hinge/anchor at the left jamb).
   */
  flipH?: boolean;
  /**
   * Mirror the symbol across the wall line, so the door opens into the room on
   * the other side. Absent = the default (swings toward the −y / "near" side).
   */
  flipV?: boolean;
  /**
   * Swing openings only: how many hinged leaves. The two types default the
   * other way round, because the ordinary cases do — a window opens with
   * `double` (two casement sashes), a door with `single` (one leaf across the
   * opening). Set it for a single-sash window (issue #73) or a double door
   * (issue #168); either way both leaves hinge at their own jamb and trace
   * their own arc, and `flipH` picks the jamb for a single. Ignored by sliding
   * and rolling openings. See {@link defaultSash} / {@link openingSash}.
   */
  sash?: "single" | "double";
  /**
   * Lets sunlight through even while shut. Defaults per type rather than to a
   * fixed value: a window is glass, a door is not.
   *
   * Both defaults are worth overriding, in opposite directions. `true` on a
   * **door** is what a patio or French door is — drawn as a door because that
   * is how it swings, but a wall of glass, and left opaque it kept the
   * sunniest side of a house dark. `false` on a **window** is the opaque
   * exception: a glass-brick panel, a hatch, a serving window with a solid
   * flap, all of which admit light only as far as they are open.
   *
   * Only the light reads this — it changes nothing about how the opening is
   * drawn. All three layers ask the same question through the same helper:
   * direct sunlight, a lamp's pool, and diffuse
   * {@link FloorplanCardConfig.ambientDaylight}. See {@link openingIsGlazed},
   * and {@link openingGlassIsClear} for the roll-motion exception they share.
   */
  glazed?: boolean;
  /**
   * Whether this opening takes part in the **natural** light at all (default
   * `true`).
   *
   * `false` makes it wall as far as the sky is concerned: no patch of its own,
   * and it stops a beam crossing it like any other stretch of wall. Both
   * outdoor layers read it — direct {@link FloorplanCardConfig.sunlight} and
   * diffuse {@link FloorplanCardConfig.ambientDaylight} — because a door the
   * sun cannot get through is not one the sky gets through either, and one
   * flag saying "shut to the outside" beats two that have to agree.
   *
   * Indoors nothing changes: it is still drawn, still tappable, and still lets
   * a lamp's pool through if it is open.
   *
   * The case it exists for (issue #177): a **solid front door with no sensor
   * bound**. The plan draws such a door open, because that is the floor-plan
   * convention and what makes an unwired door useful, and the light believes
   * the drawing — so a corridor behind the front door filled with sunshine
   * that the door has never let in. This is how you say "drawn open, but shut
   * to the sun".
   */
  sunlight?: boolean;
  /**
   * An external shutter sharing this opening's wall gap (issue #74): a
   * `cover` (roller shutter / tapparella) or a `binary_sensor` contact on a
   * hinged shutter (persiana). `entity` keeps driving the opening itself, so
   * an open window behind a closed shutter renders both truthfully.
   */
  shutterEntity?: string;
  /**
   * How that shutter is drawn (issue #74):
   * - `roll` — a slatted curtain that rolls up out of the floor plane.
   * - `swing` — louvered panels hinged at the jambs, **outside** the wall,
   *   swinging outward (the shutters you fold back against the façade).
   *
   * Defaults from the bound entity: a `binary_sensor` can only say
   * open/closed, which is what a hinged shutter reports, so it defaults to
   * `swing`; a position-carrying `cover` defaults to `roll`. Set explicitly
   * to override. See {@link shutterStyleOf}.
   */
  shutterStyle?: "roll" | "swing";
  /**
   * Flip the open/closed interpretation of {@link shutterEntity}, exactly as
   * {@link invert} does for `entity`. Not the same switch: a reed contact on a
   * hinged shutter commonly reports `on` when the panels are **shut** (the
   * magnet only meets its contact when they are folded together), while the
   * window behind it reports the other way round. One flag could not describe
   * both.
   */
  shutterInvert?: boolean;
  /**
   * A second contact driving the hinged shutter's **other** panel (issue
   * #159) — the pair of persiane with a reed switch on each, one folded back
   * and one still across the glass.
   *
   * Its own key rather than reusing {@link secondaryEntity}, because the
   * shutter is a layer over the opening rather than part of it: a double
   * casement behind a pair of shutters has four leaves and can want four
   * contacts. Read only by a `swing` shutter — a roll curtain is one piece —
   * and {@link shutterInvert} covers it, as {@link invert} covers both sashes.
   */
  shutterSecondaryEntity?: string;
  /**
   * Colour of the shutter while it is (partly) open. Falls back to
   * {@link activeColor}, then the skin accent — so a plan that only wants one
   * accent still sets one, and a plan that wants the shutter to read
   * separately from the sash it covers can say so.
   */
  shutterActiveColor?: string;
  /**
   * Hinged shutters only: put the panels on the sash's **own** side of the
   * wall instead of the far side (the default). Shutters live outside, and
   * which side of a wall "outside" is depends on the room — a window drawn
   * with `flipV` opens the other way, and its shutters follow it.
   *
   * Ignored by the roll curtain, which is drawn symmetrically about the wall
   * line and so looks identical either way.
   */
  shutterFlipV?: boolean;
  /**
   * With both entities bound, which one the gestures lead with — the
   * window/door itself (the default), or the shutter. The other one moves to
   * hold. Meaningless with only one bound, since there is nothing to choose
   * between.
   *
   * The default is the opening because a tap is the gesture people make by
   * accident and the shutter is real hardware that takes seconds to travel
   * (issue #47). Naming the shutter here is the opposite of an accident, so
   * the choice is honoured — it opens the shutter's dialog rather than driving
   * the motor. Moving it on a tap is a further step, and stays with
   * {@link tap_action}.
   */
  tapTarget?: OpeningTapTarget;
  /**
   * Draw the opening's **own** icon beside it (default false).
   *
   * The symbol usually says everything: a leaf swings, a panel slides. A
   * roll-up is the exception — its curtain leaves the floor plane, so wide
   * open there is nothing left but a coloured line, and a garage door across
   * the room is a state you want to read at a glance rather than infer from a
   * hairline (issue #154 follow-up). Off by default because a plan of swing
   * doors does not need a badge on every one of them.
   *
   * Sits on the opposite side of the wall from {@link showShutterIcon}'s
   * badge, so an opening that draws both never stacks them.
   */
  showIcon?: boolean;
  /**
   * Override that icon. Absent, it is the opening entity's own, resolved the
   * way {@link shutterIcon} describes — a **pair**, so the glyph carries
   * open/closed by itself. An override is one glyph for both states; colour
   * still reports the state.
   */
  icon?: string;
  /**
   * Draw the shutter's icon beside the opening. Defaults to true when the
   * opening's own entity is bound too: it is what makes the second entity
   * visible at all — and a control of its own, since tapping it opens the
   * shutter — but on a dense plan, or one where every window has a shutter, it
   * is a lot of icons. Turning it off leaves the gestures untouched.
   *
   * Defaults to false with the shutter bound alone, where there is no second
   * entity to reveal; `true` is for the raised roll-up that has left nothing on
   * the plan but its track line (issue #293).
   */
  showShutterIcon?: boolean;
  /**
   * Override that icon. Absent, it is the shutter entity's own — the registry
   * override, then the icon on the state, then Home Assistant's
   * domain/device-class default, which is a **pair**, so the glyph itself
   * carries open/closed. An override is a single glyph and gives that up;
   * colour still reports the state.
   */
  shutterIcon?: string;
  /**
   * Lovelace actions for the opening (issue #74 follow-up). Same shape as
   * {@link FloorItem.tap_action}; an action's own `entity` picks which of
   * `entity` / `shutterEntity` it acts on. Defaults: tap opens/toggles the
   * primary entity, hold shows more-info for the shutter when both are bound,
   * double-tap does nothing. See {@link openingActionForGesture}.
   */
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /**
   * Sliding openings only (`motion: "slide"`): how the panels are arranged.
   * - `single` (default) — one panel slides aside into the wall.
   * - `bypass` — two panels on parallel tracks; one slides behind the other
   *   (patio-door style).
   * - `biparting` — two panels meet in the middle and part, each recessing into
   *   the wall on its own side (a pocket door / galandage).
   * - `biparting-bypass` — the same two panels, but they stack over a fixed
   *   panel at each jamb instead of vanishing into the wall (issue #145), so
   *   nothing leaves the opening and at most its middle half ever clears. The
   *   common patio / bay slider.
   * - `converging` — two moving panels and nothing else (issue #145): they
   *   travel *toward* each other and stack in the middle, clearing a quarter of
   *   the opening at each jamb. The two-operable-leaf slider, and the mirror
   *   image of `biparting-bypass` — where that one clears the middle, this
   *   clears the ends.
   * Ignored for swinging openings.
   */
  sliderStyle?: SliderStyle;
  /**
   * Pinned in place in the editor (issue #191): selects and edits normally, but
   * never moves, and yields the click to anything unlocked under the pointer.
   * See {@link Wall.locked} for why it stays selectable.
   */
  locked?: boolean;
}

/**
 * Which of an opening's two entities its gestures lead with — see
 * {@link Opening.tapTarget}. Named by role rather than by entity id, like
 * {@link BadgeEntity}, so renaming an entity in Home Assistant cannot orphan
 * the choice.
 */
export type OpeningTapTarget = "opening" | "shutter";

export type ItemKind =
  | "light"
  | "switch"
  | "sensor"
  | "binary_sensor"
  | "climate"
  | "cover"
  | "media_player"
  | "fan"
  | "camera"
  | "lock"
  | "humidifier"
  | "vacuum"
  | "generic";

/**
 * One **extra** reading on a device (issue #180) — the third, fourth, fifth
 * line of text after `entity` and `secondaryEntity` have had their turn.
 *
 * Both fields are optional, and between them they say where the number comes
 * from:
 *
 * | `entity` | `attribute` | reads                                    |
 * | -------- | ----------- | ---------------------------------------- |
 * | set      | unset       | that entity's state                      |
 * | set      | set         | that attribute of that entity            |
 * | unset    | set         | that attribute of the **device's own** entity |
 * | unset    | unset       | nothing — a blank row draws no text      |
 *
 * The third row is what makes one climate device able to show four of its own
 * attributes without naming itself four times; the fourth is what keeps a row
 * the editor has just added from printing "—" before anything is picked.
 */
export interface ItemReading {
  /** Entity to read. Omitted, the device's own {@link FloorItem.entity}. */
  entity?: string;
  /** Attribute to read instead of the state. */
  attribute?: string;
  /**
   * Whether this reading's value joins the label line. Default `true`.
   *
   * `false` binds the entity to the device without printing it: the badge can
   * still be pointed at it with {@link FloorItem.badgeEntity}, and the card
   * still watches it for changes. That is the case this exists for — a smart
   * plug that badges `1.2 kW` in its circle has no use for the same number
   * repeated in text underneath.
   *
   * Hiding a reading does **not** renumber the others: `badgeEntity` indexes
   * the whole list, visible or not, so switching this off cannot silently
   * repoint the badge at a different entity.
   */
  showState?: boolean;
}

/**
 * Where a device's label sits relative to its badge (issue #180, and the
 * discussion behind it). `below` is the historic centre-under-the-icon
 * position and stays the default.
 *
 * `left` / `right` exist because a long reading under a badge grows in both
 * directions and collides with whatever is beside it, while a label hung off
 * one side grows only one way — which is what a row of devices along a wall
 * needs. `above` is the fourth side, centred over the badge.
 *
 * `auto` lets the card choose among those four once the plan is laid out:
 * whichever side covers the least wall, opening, badge, other label, room
 * name and plan edge, in the order below → right → left → above when sides
 * tie (see label-placement.ts). It falls back to `below` under the 3D view.
 */
export type LabelPosition = "below" | "left" | "right" | "above" | "auto";

/** See {@link FloorItem.follow}. */
export interface FollowRoom {
  /** Entity whose state is the room's name (or a key of `at`). */
  entity: string;
  /** Explicit position per state, checked before the room names. */
  at?: Record<string, { x: number; y: number }>;
  /** Gap between devices sharing a room, canvas units. Default 44. */
  spacing?: number;
}

/** An entity icon placed on the plan. */
export interface FloorItem {
  id: string;
  /** Badge height above the floor in canvas units; only affects isometric view. */
  elevation?: { from?: number };
  entity: string;
  /**
   * **Legacy spelling of the first {@link readings} row.** A second entity
   * shown alongside the primary — e.g. a humidity sensor paired with a
   * temperature one.
   *
   * Kept because plans in the wild use it, and still read: `itemReadings`
   * puts it at the head of the pool, where it always sat. It has no field in
   * the editor any more, and touching a device's readings rewrites it as a
   * `readings` entry. New configs should just use `readings`.
   *
   * One behaviour did change with issue #180: it used to be part of the state
   * line and so appeared only while `showState` was on. It is a reading now,
   * and readings show on their own terms — see {@link readings}.
   */
  secondaryEntity?: string;
  /**
   * Show this attribute of `entity` instead of its state (issue #70) — e.g. a
   * climate's `current_temperature` rather than "heat". Formatted through
   * HA's own attribute formatter when available.
   */
  attribute?: string;
  /**
   * Attribute for {@link secondaryEntity}, and legacy in the same way. Applies
   * to `secondaryEntity` when set, else to `entity` — so one climate device
   * could show `current_temperature · current_humidity` without a second
   * entity. A {@link ItemReading} with an attribute and no entity means
   * exactly that, which is how it translates into the pool.
   */
  secondaryAttribute?: string;
  /**
   * Threshold colors for the label line (issue #68), highest matching `above`
   * wins; an entry without `above` is the default. Evaluated against the
   * displayed value (the attribute when `attribute` is set, else the state):
   *
   * ```yaml
   * stateColor:
   *   - above: 26
   *     color: red
   *   - above: 24
   *     color: orange
   *   - color: white
   * ```
   *
   * Rules may also match an exact state instead of a threshold, for entities
   * whose value is not a number:
   *
   * ```yaml
   * stateColor:
   *   - state: open
   *     color: red
   *   - color: green
   * ```
   *
   * Colors pass through the style-injection allowlist (#64) at render time.
   */
  stateColor?: StateColorRule[];
  x: number;
  y: number;
  kind: ItemKind;
  /** Optional override icon (mdi:...). Falls back to the entity's icon. */
  icon?: string;
  /** Optional label override. Falls back to the entity's friendly name. */
  name?: string;
  /** Show the entity state next to the icon. */
  showState?: boolean;
  /**
   * Show the device's name in the label line (issue #61) — the `name`
   * override, else the entity's friendly name. Combines with `showState` as
   * "Name · state". Default false.
   */
  showName?: boolean;
  /**
   * Everything this device reads **beyond its own state** (issue #180) — a
   * temperature sensor that also reports humidity and pressure, a plug that
   * reports power, link quality and battery.
   *
   * This is *the* list. {@link secondaryEntity} is a legacy spelling of its
   * first entry rather than a parallel mechanism, so there is one pool, one
   * order (`entity`, then any legacy pair, then these) and one rule about when
   * they show. Resolve with `itemReadings`, never by reading either key
   * directly.
   *
   * **Shown whether or not the *device's* {@link FloorItem.showState} is**,
   * which is the point of them — a row's own {@link ItemReading.showState} is
   * the switch for hiding one of these. A plug
   * says on/off through its badge colour, so its owner wants Power · LQI ·
   * Battery and *not* the word "on" (I-G-1-1's case in discussion #173).
   * `showState` is about the device's *own state*; these are not it.
   */
  readings?: ItemReading[];
  /** Where the label sits relative to the badge (issue #180). Default `below`. */
  labelPosition?: LabelPosition;
  /** Label line font size in pixels (issue #59). Default 12. */
  labelSize?: number;
  /**
   * @deprecated Superseded by {@link badgeContent} (issue #106), which is the
   * same switch with a third position. Still honoured when `badgeContent` is
   * absent, so every existing config keeps rendering identically —
   * {@link badgeContentOf} owns that fallback.
   */
  showIcon?: boolean;
  /**
   * What the badge holds (issue #106):
   *
   * - `"icon"` (default) — the glyph, as always;
   * - `"value"` — the device's reading, rounded and compact, *inside* the
   *   badge: a thermostat reads `21°` in the same circle `stateColor` already
   *   paints red while it heats, instead of a text line hanging underneath.
   *   Which reading is worked out per domain by {@link badgeValue}; when
   *   nothing numeric is available the badge falls back to its icon, so this
   *   can never leave an empty circle;
   * - `"picture"` — an image filling the badge, clipped to its shape (issue
   *   #420): {@link picture} when set, else the entity's own `entity_picture`
   *   (a person's profile photo, a media player's artwork). Falls back to the
   *   icon when there is no image, the entity is offline or the image fails
   *   to load;
   * - `"none"` — no badge at all, label only (the old `showIcon: false`).
   */
  badgeContent?: BadgeContent;
  /**
   * An image URL for `badgeContent: "picture"` (issue #420), used instead of
   * the entity's `entity_picture` — e.g. `/local/people/guest.png`. Ignored
   * by every other badge content.
   */
  picture?: string;
  /**
   * Move this device to whichever room an entity names: a room-presence
   * sensor (Bermuda, ESPresense, a robot vacuum's "current room") whose state
   * is a room's name. The device sits at that room's label point, or at the
   * position `at` gives for that state, and glides there when the state
   * changes. A state that names no room (away, unknown) hides it. Several
   * devices in the same room line up side by side, `spacing` apart.
   * Combine with `badgeContent: "picture"` on a person for a photo that
   * floats in the room they are in.
   */
  follow?: FollowRoom;
  /**
   * Which of this device's own entities the badge reads while
   * `badgeContent: "value"` (issue #136) — the main `entity`, or one of its
   * other {@link readings} by index.
   *
   * Absent means "work it out", which is what {@link badgeValue} has always
   * done: the first candidate with a number wins, so a switch that reads "on"
   * already falls through to its power sensor. That guess is usually right,
   * but it is only a guess, and there was no way to overrule it when the main
   * entity happens to be numeric too.
   *
   * Set, it is the *only* reading read. No falling back to another: having
   * asked for the power sensor, being shown the switch instead would be worse
   * than being shown the icon — which is what a device with no number to
   * display falls back to anyway. An index past the end of the pool behaves
   * the same way, rather than sliding onto a neighbouring reading.
   */
  badgeEntity?: BadgeEntity;
  /**
   * How many decimals a `badgeContent: "value"` badge prints (issue #452).
   *
   * Absent is the badge's own rounding, unchanged: one decimal below 10, whole
   * numbers above, so a room at 18.4 °C reads `18°`. That suits most readings
   * but not a thermostat, where 18.4 against 18.5 is the heating on or off.
   *
   * - a **number** 0..3 — exactly that many, on every reading the badge can
   *   show: `badgeDecimals: 1` reads `18.4°`, and `18.0°` at 18 (HA's own
   *   formatting keeps the zero too). Applied to the number as shown, so a
   *   plug at 1240 W reads `1.2kW`.
   * - `"auto"` — the entity's display precision from Home Assistant's entity
   *   registry, when HA exposes one. That precision describes an entity's
   *   *state*, so it applies where the badge reads a state (a sensor, or a
   *   reading picked with {@link badgeEntity}); attribute readings — a
   *   thermostat's own `current_temperature` among them — and readings folded
   *   from W into kW keep the default rounding, as does an entity with no
   *   precision set. Capped at 3.
   *
   * Only the number changes: the unit stays the compact one (`°`, not ` °C`),
   * and a reading HA words for itself (a light's brightness as a percent)
   * keeps its wording.
   */
  badgeDecimals?: BadgeDecimals;
  /**
   * Fill the badge's icon in proportion to the reading (issue #421): the glyph
   * is drawn dim, and the part up to the reading is drawn in full, so a drop
   * shows how humid a room is and a battery how charged it is without a number.
   *
   * `true` reads 0–100, which suits a percentage; `{ min, max }` sets another
   * range, such as a day's expected kWh. The reading is the one the badge's
   * colour rules are judged on ({@link attribute} when set, else the state)
   * and is clamped to the range. Nothing numeric — offline, or a word — draws
   * the plain icon. Only an icon badge fills; a value badge keeps its number.
   */
  fill?: boolean | BadgeFill;
  /**
   * Hide this device on the live card while its entity is inactive (issue
   * #55), so a busy room only shows what is actually doing something. The
   * editor always draws it — dimmed — or it could never be selected again.
   * "Active" is the same domain-aware test the badge highlight uses
   * ({@link entityIsActive}), so a lock reads unlocked, a vacuum cleaning.
   */
  hideWhenInactive?: boolean;
  /**
   * Keep this device off the full plan and show it only while the room it
   * belongs to is zoomed into (issue #222). Which room that is comes from the
   * area polygon it sits inside, or from {@link area} when it is named.
   *
   * A device with this set and no room to be in never appears on the card. The
   * editor still draws it, so it stays selectable and fixable.
   */
  showOnlyWhenZoomed?: boolean;
  /**
   * The room this device belongs to — an {@link Area} `id` or `name` — for
   * {@link showOnlyWhenZoomed} to read instead of asking where the device is
   * drawn. For the one that belongs to a room without sitting inside it: a
   * doorbell on the porch, a thermostat out in the hall.
   */
  area?: string;
  /**
   * Home Assistant card visibility conditions (issue #407), the same schema
   * furniture uses (#310): the device is hidden on the card when any condition
   * fails. Applies on top of the older `enableHideByEntity` option below.
   * When omitted or empty, the device is always visible.
   */
  visibility?: VisibilityCondition[];
  // --- Extended hide logic for the entire item (Whole-Item) ---
  enableHideByEntity?: boolean;
  hideEntity?: string;
  /** Attribute to read instead of the state for the hide condition. */
  hideAttribute?: string;
  hideMode?: "state" | "threshold";
  hideState?: string;
  /** Hide condition operator (includes !=). */
  hideOperator?: "<" | "<=" | "==" | "!=" | ">=" | ">";
  hideThreshold?: number;
  hideInvert?: boolean;

  // --- Extended hide logic for the Badge (Icon/Bubble) ---
  enableHideBadgeByEntity?: boolean;
  hideBadgeEntity?: string;
  hideBadgeAttribute?: string;
  hideBadgeMode?: "state" | "threshold";
  /** Corresponds to the textual state match for the badge. */
  hideBadgeMatch?: string;
  hideBadgeOperator?: "<" | "<=" | "==" | "!=" | ">=" | ">";
  hideBadgeThreshold?: number;
  hideBadgeInvert?: boolean;

  // --- Extended hide logic for the State Text ---
  enableHideStateByEntity?: boolean;
  hideStateEntity?: string;
  hideStateAttribute?: string;
  hideStateMode?: "state" | "threshold";
  hideStateMatch?: string;
  hideStateOperator?: "<" | "<=" | "==" | "!=" | ">=" | ">";
  hideStateThreshold?: number;
  hideStateInvert?: boolean;
  /** End of Enable the extended hide logic */
  /** Badge diameter in pixels. Default 34. */
  size?: number;
  /** Icon rotation in degrees. Default 0. */
  angle?: number;
  /**
   * How the device is drawn. Default "badge".
   *
   * The ripple modes render on any entity. The editor only *offers* them on a
   * device that detects something where it sits (issues #127, #202) — a
   * motion, occupancy, presence or vibration sensor, or a `device_tracker` /
   * `person`, per {@link isRippleEntity} — so a ring on anything else is a
   * YAML-only choice.
   */
  display?: ItemDisplay;
  /**
   * Animate the icon while the entity is active (issue #48). "auto" (the
   * default) applies HA-like defaults per domain — a running fan spins; a
   * media player or vacuum pulses while active (for a media player that
   * means `playing` or plain `on`, matching the badge highlight);
   * "spin"/"pulse" force that animation (still only while active); "none"
   * disables it.
   *
   * "auto" has no counterpart in the editor's menu (issue #127): it shows the
   * animation auto resolves to for this entity instead of the word, and writes
   * that value out the moment the badge dropdown is touched. Editing anything
   * else leaves the key alone, so a config keeps its "auto" — and its meaning —
   * until someone actually decides about the animation.
   */
  iconAnimation?: IconAnimation;
  /**
   * Badge color while the entity is active (issue #79). Falls back to the
   * theme's active color — the yellow every device shares by default, which
   * makes lights, covers and switches hard to tell apart at a glance.
   * Same meaning as {@link Opening.activeColor}.
   */
  activeColor?: string;
  /**
   * Badge color while the entity is **not** active (issue #228) — off, closed,
   * locked, docked, whatever this domain's word for it is. Falls back to the
   * neutral badge every device has always shown when it is off.
   *
   * A {@link stateColor} rule can already paint a badge, and for a plain switch
   * `state: "off"` would do the same job. This exists because that requires
   * knowing the word: a lock says `locked`, a cover says `closed`, a vacuum
   * says `docked`, and a rule written for one is silently wrong on another.
   * `inactiveColor` is resolved through {@link entityIsActive}, which already
   * knows each domain's answer — so it means "off" for every domain at once.
   *
   * Rules still win over it, as they win over {@link activeColor}: they are the
   * more specific statement about what this device should look like right now.
   */
  inactiveColor?: string;
  /** Disables the state-driven color inheritance for the label, falling back to the default theme text color. */
  disableLabelColor?: boolean;
  /** Activates a custom color override for the label. Only applies when disableLabelColor is true. */
  useCustomLabelColor?: boolean;
  /** The specific custom color applied to the label when useCustomLabelColor is true. */
  labelCustomColor?: string;
  /** Ripple ring color (CSS/hex). Falls back to `activeColor`, then the primary color. */
  rippleColor?: string;
  /** Max ripple ring diameter in pixels. Default 80. */
  rippleSize?: number;
  /**
   * Direction of the center of the ripple if its width is not 360°, in degrees.
   * Default 0° (top).
   *
   * Measured on the **plan**, not on the screen: it says which way the sensor
   * looks in the room, so a card drawn with `rotation` turns it with the
   * drawing (issue #280). Stored unrotated, exactly as the editor shows it.
   */
  rippleDirection?: number;
  /** Width of the ripple in degrees. Default 360° (all around). */
  rippleWidth?: number;
  /**
   * Cast a pool of light onto the plan from this device's position (issue #6).
   *
   * The room is not tinted as a whole — the light falls where the device sits,
   * so several lights in one room each cast their own pool and the pools mix
   * where they overlap. That handles an open-plan room, or one lamp warm and
   * another cool, which a single room-wide fill cannot express.
   *
   * The device's own `x`/`y` are the position, so a light icon already placed
   * on the plan needs nothing but this flag.
   */
  glow?: boolean;
  /** Radius of the cast pool in canvas units. Default {@link DEFAULT_GLOW_RADIUS}. */
  glowRadius?: number;
  /**
   * Color for a light that cannot report one — a brightness-only or on/off
   * bulb. A color-capable light always paints its own `rgb_color` instead.
   * Defaults to {@link DEFAULT_GLOW_COLOR}, a warm white.
   */
  glowColor?: string;
  /**
   * Cast the light along a run instead of from a point — an LED strip
   * (issue #298). The run is centred on the device's `x`/`y`, so the icon sits
   * at its middle and moving the device moves the whole strip with it.
   *
   * A strip is a light with a length rather than an element of its own: entity
   * binding, colour, brightness, state rules, lock, copy/paste and undo are the
   * device's and need nothing new. Unset, zero or below {@link MIN_STRIP_LENGTH}
   * is the ordinary point pool. Only read while `glow` is on.
   */
  stripLength?: number;
  /**
   * Direction of the run in degrees, measured on the **plan** like
   * {@link rippleDirection}: 0° runs to the right, 90° straight down. The
   * strip's *first* end is the one behind the device, its second the one ahead.
   */
  stripAngle?: number;
  /**
   * Which side of the run it lights. A strip mounted on a wall lights one room,
   * not both; `"left"` and `"right"` are as seen walking the strip from its
   * first end to its second. Default `"both"`, for a run in free space — under
   * a cabinet, along a shelf.
   */
  stripSide?: StripSide;
  /**
   * Opening of the cast light in degrees (issue #388): a spot, a wall washer
   * or a picture light lights a cone, not a disc. Default 360 — the ordinary
   * pool all round. Below {@link MIN_SPOT_WIDTH} counts as that minimum.
   * Ignored on a strip, which already has a direction of its own.
   */
  glowWidth?: number;
  /**
   * Which way the cone points, in degrees, measured on the **plan** like
   * {@link rippleDirection}: 0° straight up, 90° to the right. Default 0.
   * Only read while {@link glowWidth} is under 360.
   */
  glowDirection?: number;
  /** Lovelace actions. Defaults: tap = toggle (controllable domains) or more-info; hold/double = none. */
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /**
   * Pinned in place in the editor (issue #191): selects and edits normally, but
   * never moves, and yields the click to anything unlocked under the pointer.
   * See {@link Wall.locked} for why it stays selectable.
   */
  locked?: boolean;
}

export type ItemDisplay = "badge" | "ripple" | "iconRipple";

/** Which side of its run an LED strip lights — see {@link FloorItem.stripSide}. */
export type StripSide = "both" | "left" | "right";

/** The range a badge fill reads against — see {@link FloorItem.fill} (issue #421). */
export interface BadgeFill {
  /** The reading drawn as an empty icon. Default 0. */
  min?: number;
  /** The reading drawn as a full icon. Default 100. */
  max?: number;
}

/** What a device badge holds — see {@link FloorItem.badgeContent} (issue #106). */
export type BadgeContent = "icon" | "value" | "picture" | "none";

/**
 * Which of a device's readings feeds its value badge — see
 * {@link FloorItem.badgeEntity} (issue #136).
 *
 * - `"primary"` — the device's own entity.
 * - a **number** — that index into the device's other readings (see
 *   `itemReadings`), so a plug with power, link quality and battery can badge
 *   whichever of them it likes.
 * - `"secondary"` — the historic spelling of index `0`, from when a device had
 *   exactly two entities and the second had a name rather than a position.
 *   Still read, so no stored config is orphaned; the editor writes indices.
 *
 * Addressed by role or position rather than by entity id, so renaming an
 * entity in Home Assistant cannot strand the choice.
 */
export type BadgeEntity = "primary" | "secondary" | number;

/**
 * How many decimals a value badge prints — see {@link FloorItem.badgeDecimals}
 * (issue #452). A whole number 0..3, or `"auto"` for the entity's own display
 * precision.
 */
export type BadgeDecimals = number | "auto";

/**
 * One colour rule for {@link FloorItem.stateColor} / {@link Furniture.stateColor}.
 *
 * A rule matches either a numeric threshold (`above`) or an exact state
 * (`state`); a rule with neither is the default. `state` covers non-numeric
 * entities — a cover reading "open", a media player "playing" (issue #79) —
 * while `above` covers readings like temperature or soil moisture (#68, #82).
 */
export interface StateColorRule {
  /** Applies when the numeric value is strictly greater. */
  above?: number;
  /** Applies when the value equals this exactly (case-insensitive). */
  state?: string;
  color: string;
  /**
   * Icon to show while this rule matches (issue #106) — "blinds open" and
   * "blinds closed" as two glyphs, not just two colours. Optional: a rule
   * without one only changes the colour, exactly as before.
   *
   * Only {@link FloorItem} reads this; furniture and areas share this rule
   * shape but draw polygons, so an `icon` on their rules is ignored.
   */
  icon?: string;
}

export type IconAnimation = "auto" | "none" | "spin" | "pulse";

/**
 * A Lovelace action (tap/hold/double_tap). Typed loosely on purpose: HA has
 * renamed fields over time (call-service→perform-action, service_data→data)
 * and unknown fields must pass through the card untouched.
 */
export interface ActionConfig {
  action: string;
  entity?: string;
  navigation_path?: string;
  url_path?: string;
  perform_action?: string;
  service?: string;
  data?: Record<string, unknown>;
  service_data?: Record<string, unknown>;
  target?: Record<string, unknown>;
  confirmation?: { text?: string } | boolean;
  [key: string]: unknown;
}

/** A free text label placed on the plan. */
export interface FloorText {
  id: string;
  x: number;
  y: number;
  /**
   * The words on the plan.
   *
   * With {@link entity} bound this becomes a **prefix** rather than the whole
   * label: `PV` plus a reading of `1.2 kW` draws `PV 1.2 kW`. Left empty, the
   * reading stands alone, which is the case issue #225 opened for — a number
   * in the corner of the plan with nothing else to say about it.
   *
   * Optional since that became possible: with an entity bound the editor lets
   * the field be emptied, and an emptied optional text field is stored as
   * absent rather than as `""` (see `normalizeFormPatch`). Read it through
   * `textLabel`, which is where the two are treated the same.
   */
  text?: string;
  /**
   * An entity whose reading this label shows (issue #225).
   *
   * Formatted the way Home Assistant would format it anywhere else, units and
   * display precision included — so a power sensor reads `1.2 kW` here for the
   * same reason it does in a Tile card, and rounding it is a matter of that
   * entity's own display-precision setting rather than anything to configure
   * twice.
   */
  entity?: string;
  /**
   * Show this attribute of {@link entity} instead of its state — a climate's
   * `current_temperature` rather than `heat`. Same field, and the same
   * formatter, as a device's `attribute` (issue #70).
   */
  attribute?: string;
  /** Font size in pixels. Default 16. */
  size?: number;
  /** Text color (CSS color / hex). Falls back to the theme text color. */
  color?: string;
  /** Rotation in degrees. Default 0. */
  angle?: number;
  /**
   * Pinned in place in the editor (issue #191): selects and edits normally, but
   * never moves, and yields the click to anything unlocked under the pointer.
   * See {@link Wall.locked} for why it stays selectable.
   */
  locked?: boolean;
}

/**
 * The symbols the card ships with, one JSON file each in `furniture/`.
 *
 * Not a closed set — {@link Furniture.type} takes any symbol id, including one
 * a config defines in its own `symbols:` block or one contributed to
 * `furniture/` (issue #90). This union is the shipped library, kept as a named
 * type so the built-ins still autocomplete; `symbols.test.ts` asserts every
 * member of it actually resolves.
 */
export type FurnitureType =
  | "table"
  | "roundTable"
  | "desk"
  | "chair"
  | "sofa"
  | "bed"
  | "bunkBed"
  | "wardrobe"
  | "dresser"
  | "tallDresser"
  | "ladderShelf"
  | "cornerShelf"
  | "bookcase"
  | "rug"
  | "plant"
  | "indoorPalm"
  | "fridge"
  | "stove"
  | "sink"
  | "toilet"
  | "stairs"
  | "tv"
  | "washer"
  | "dryer"
  | "dishwasher"
  | "waterHeater"
  | "airHandler"
  | "bathtub"
  | "vanity"
  | "sectional"
  | "fishTank"
  | "piano"
  | "grandPiano"
  | "hotTub"
  | "quarterTub"
  | "cornerShowerCurved"
  | "awning"
  | "curtain";

/**
 * Which end of an L-shaped sectional the chaise sits on, facing the sofa from
 * the front. Under the hood this mirrors the whole symbol across x, so it works
 * on any glyph with a handedness; the editor only offers it on the sectional.
 */
export type SectionalHand = "left" | "right";

/** Base shape for Home Assistant dashboard card visibility conditions (Issue #310). */
export type VisibilityCondition =
  | StateVisibilityCondition
  | NumericStateVisibilityCondition
  | ScreenVisibilityCondition
  | UserVisibilityCondition
  | TimeCondition
  | LocationCondition
  | AndVisibilityCondition
  | OrVisibilityCondition
  | NotVisibilityCondition;

export interface StateVisibilityCondition {
  condition: "state";
  entity?: string;
  entity_id?: string;
  target?: {
    entity_id?: string;
    [key: string]: unknown;
  };
  state?: string | string[];
  state_not?: string | string[];
  attribute?: string;
}

export interface NumericStateVisibilityCondition {
  condition: "numeric_state";
  entity?: string;
  entity_id?: string;
  target?: {
    entity_id?: string;
    [key: string]: unknown;
  };
  above?: number | string;
  below?: number | string;
  attribute?: string;
}

export interface ScreenVisibilityCondition {
  condition: "screen";
  media_query: string;
}

export interface UserVisibilityCondition {
  condition: "user";
  users: string[];
}

export interface TimeCondition {
  condition: "time";
  after?: string;
  before?: string;
  weekdays?: string[];
}

export interface LocationCondition {
  condition: "location";
  match_mode?: "active_zone" | "any_zone";
  target?: {
    entity_id?: string | string[];
    device_id?: string | string[];
    area_id?: string | string[];
    floor_id?: string | string[];
    label_id?: string | string[];
    exclude?: {
      entity_id?: string | string[];
      device_id?: string | string[];
      area_id?: string | string[];
      floor_id?: string | string[];
      label_id?: string | string[];
    };
    [key: string]: unknown;
  };
  locations?: string[];
  away?: boolean;
}

export interface AndVisibilityCondition {
  condition: "and";
  conditions?: VisibilityCondition[];
  and?: VisibilityCondition[];
}

export interface OrVisibilityCondition {
  condition: "or";
  conditions?: VisibilityCondition[];
  or?: VisibilityCondition[];
}

export interface NotVisibilityCondition {
  condition: "not";
  conditions?: VisibilityCondition[];
  not?: VisibilityCondition[];
}


/** A gray furniture/fixture diagram placed on the plan. */
export interface Furniture {
  /** Physical 3D height in canvas units; defaults to the model height. */
  height3d?: number;
  /** Bottom height in canvas units; overrides the symbol default for detailed models. */
  elevation?: { from?: number; to?: number };
  id: string;
  /**
   * Which symbol to draw — a built-in {@link FurnitureType}, a symbol
   * contributed to `furniture/`, or one this config defines in
   * {@link FloorplanCardConfig.symbols}. An id nothing answers to draws the
   * plain box, so a missing symbol is a visible placeholder rather than a hole.
   */
  type: FurnitureType | (string & {});
  /**
   * L-shaped sectional: which side the chaise extends on. Curtain (issue
   * #196): which side it gathers at when open, or `center` for a pair that
   * meets in the middle and gathers at both ends. `left` mirrors the symbol,
   * so it works on any glyph with a handedness. Default `right` (unmirrored).
   */
  hand?: SectionalHand | "center";
  x: number;
  y: number;
  /** Width / height in virtual units. */
  w: number;
  h: number;
  /** Rotation in degrees. Default 0. */
  angle?: number;
  /** Stroke/fill color. Defaults to gray so it reads differently from walls. */
  color?: string;
  /**
   * Clicking this changes floor (issues #121, #327). `up` / `down` move one
   * entry in `floors`; `top` / `bottom` choose the last / first entry. `main`
   * uses `defaultFloor`, falling back to the first floor if it is unset or
   * missing. `{ floor: "id" }` goes to a specific floor by its stable id.
   *
   * Written for the **stairs** symbol, which is where a plan already draws the
   * thing people expect to click: the arrow on a staircase is a promise that
   * it goes somewhere. It is not restricted to that symbol, because a plan can
   * define its own staircase (see "Drawing your own") and a rule keyed on one
   * built-in id would leave those out.
   *
   * `floors` is read bottom-to-top, so `up` is the next entry and `down` the
   * previous. At the end of the list the direction has nowhere to go: the
   * piece draws as ordinary furniture and takes no clicks, rather than
   * offering a control that does nothing. Missing destinations and links to
   * the current floor are inert too. Up/down do not wrap.
   */
  goToFloor?: "up" | "down" | "top" | "bottom" | "main" | { floor: string };
  /**
   * What a gesture on this piece does (issue #284): "I would like the option to
   * select either a floor or the tap actions like we have for areas."
   *
   * Same shape as {@link Area.tap_action}, and the same relationship to the
   * behaviour the piece already had. {@link goToFloor} is to furniture what the
   * zoom is to a room: the thing a tap does when nothing else is configured. A
   * `tap_action` replaces it; hold and double-tap are free either way, so a
   * staircase can keep changing floor on tap and still open more-info on hold.
   *
   * An action with no `entity` of its own falls back to this piece's
   * {@link entity}, exactly as a room's does — so binding a cabinet's contact
   * sensor once is enough for `more-info` to know what to show.
   */
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /**
   * Draw the round action icon at the piece's centre (default true).
   *
   * The icon is what makes a piece's gestures discoverable, and since #323 it
   * is the only thing that takes them: the drawing passes taps through to the
   * room underneath. On a plan where many pieces carry an action — a sensor
   * on every plant, more-info on every cabinet — that is a circle on every
   * one of them (issue #362). `false` drops the circle and gives the gestures
   * back to the drawing itself, the way furniture answered before the icon:
   * tapping the piece runs its action, and only the space around it reaches
   * the room.
   */
  showIcon?: boolean;
  /**
   * Optional entity that makes the drawing live (issue #82) — a soil sensor on
   * a plant, a water temperature sensor on a fish tank, a contact sensor on a
   * cabinet. Drives {@link stateColor} and {@link activeColor}, and stands in
   * as the target for any action that names none of its own (issue #284).
   */
  entity?: string;
  /**
   * Awning or curtain (issue #410): read the cover's position the other way
   * round, for a cover that reports 100 % where the piece is retracted. Only
   * pieces whose symbol has an `extend` read it. A dropout still draws the
   * piece as a closed cover would, inverted or not.
   */
  invert?: boolean;
  /**
   * Threshold/state colors for the drawing, in the same shape as
   * {@link FloorItem.stateColor}. Evaluated against `entity`'s state; takes
   * precedence over {@link activeColor} and {@link color}.
   */
  stateColor?: StateColorRule[];
  /** Color while `entity` is active. Used when no {@link stateColor} rule matches. */
  activeColor?: string;
  /**
   * Pinned in place in the editor (issue #191): selects and edits normally, but
   * never moves, and yields the click to anything unlocked under the pointer.
   * See {@link Wall.locked} for why it stays selectable.
   */
  locked?: boolean;
  /**
   * Visibility conditions for dynamic display (Issue #310).
   * Follows native Home Assistant dashboard card visibility schema.
   * If any condition evaluates to false, the furniture is hidden.
   * When omitted or empty, the piece is always visible.
   */
  visibility?: VisibilityCondition[];
}

/**
 * A live position tracker driven by 1 or 2 distance sensors aimed along
 * orthogonal axes. The user draws a rectangular tracked area on the floor
 * plan and binds an HA distance entity to each axis; the card linearly
 * maps each sensor's `[min, max]` reading to the corresponding edge-to-edge
 * span of the rectangle.
 *
 * With both sensors configured the card animates a pulsating triangle with
 * ripple rings at the resolved (x, y) inside the zone. With only one
 * sensor configured it animates a faint pulsating line spanning the
 * unknown axis (we know the target sits *somewhere* on that line).
 *
 * The zone rectangle is visible only in the editor; the live card renders
 * only the tracked-object animation.
 */
export interface Tracker {
  id: string;
  /** Top-left in virtual units. */
  x: number;
  y: number;
  /** Size in virtual units. */
  w: number;
  h: number;
  /** Rotation in degrees. Default 0. */
  angle?: number;
  /** Marker / ripple color (CSS / hex). Falls back to the primary color. */
  color?: string;
  /** Marker diameter in pixels. Default 14. */
  dotSize?: number;
  /** Distance sensor mapped to the X axis (rectangle's horizontal span). */
  xSensor?: TrackerSensor;
  /** Distance sensor mapped to the Y axis (rectangle's vertical span). */
  ySensor?: TrackerSensor;
  /**
   * Pinned in place in the editor (issue #191): selects and edits normally, but
   * never moves, and yields the click to anything unlocked under the pointer.
   * See {@link Wall.locked} for why it stays selectable.
   */
  locked?: boolean;
}

/**
 * A single distance sensor mapping. `[min, max]` reading values map
 * linearly to the edge-to-edge span of the tracker rectangle along the
 * sensor's axis. `invert: true` flips the mapping (max → min edge).
 *
 * Optionally a `presence` entity gates the marker: when any configured
 * presence on the tracker reports "not detected" the animation is hidden
 * entirely (the zone outline still shows in the editor). This handles the
 * common case where a radar / mmWave device exposes both `sensor.*_distance`
 * and `binary_sensor.*_occupancy` as siblings — gating on the latter
 * suppresses ghost markers when the room is empty.
 */
export interface TrackerSensor {
  entity: string;
  /** Sensor reading when the target is at the "near" edge. */
  min: number;
  /** Sensor reading when the target is at the "far" edge. */
  max: number;
  /** Flip the mapping so that `max` corresponds to the near edge. */
  invert?: boolean;
  /**
   * Optional binary entity (`binary_sensor.*`, `input_boolean`, etc.) whose
   * "not detected" state hides the marker animation. When unset, the marker
   * is never gated by presence — only by whether a distance reading is
   * available.
   */
  presence?: TrackerPresence;
}

/**
 * A presence / occupancy gate bound to a tracker sensor. `entity` is read as
 * a binary on/off state (with `invert` to flip inverted-logic sensors). When
 * the entity is `unavailable` / `unknown` we treat it as "not detected" —
 * better to hide a possibly-stale marker than to leave it showing during a
 * sensor outage.
 */
export interface TrackerPresence {
  entity: string;
  /** Treat "off" / "clear" as detected (for inverted-logic sensors). */
  invert?: boolean;
}

/** A vertex of an {@link Area} polygon, in virtual canvas units. */
export interface AreaPoint {
  x: number;
  y: number;
}

export const RECT_AREA_SIDES = ["top", "right", "bottom", "left"] as const;
export type RectAreaSide = (typeof RECT_AREA_SIDES)[number];
export type RectAreaSideWallState = "none" | "wall" | "divider";

/**
 * A wall/divider fragment along one edge of a rectangle room. The `start` and
 * `end` values are normalized to the open interval [0, 1] along the edge, so a
 * segment can cover the full edge or a subset of it while keeping the rest of
 * that edge untouched.
 */
export interface RectAreaSideWallSegment {
  start: number;
  end: number;
  state: RectAreaSideWallState;
}

export type RectAreaSideWallValue = RectAreaSideWallState | RectAreaSideWallSegment[];

/**
 * Rectangle room side walls: each side can be left alone, turned into a wall,
 * or drawn as a divider line (toggled by double-clicking the edge in the
 * editor). The object is optional so polygon room areas and older YAML
 * remain unchanged. A side may also carry multiple adjacent segments, which
 * allows a single edge to hold a wall segment, a divider segment, and an open
 * segment in any combination.
 */
export type RectAreaSideWalls = Partial<Record<RectAreaSide, RectAreaSideWallValue>>;

/**
 * Architectural style of a roof structure.
 */
export type RoofType = "flat" | "gable" | "hip" | "shed";

/**
 * A 3D roof structure defined on a floor.
 */
export interface Roof {
  id: string;
  type: RoofType;
  /** Vertices in drawing order, virtual canvas units. Implicitly closed. */
  points: AreaPoint[];
  /** Ridge height above eaves in canvas units (like wallHeight). */
  height: number;
  /** Optional overhang distance past perimeter. Default 0. */
  overhang?: number;
  /** Optional surface color. */
  color?: string;
  /** Which side is pitched high for a shed (mono-pitch) roof. Reuses RectAreaSide. */
  highSide?: RectAreaSide;
  /** Optional ridge orientation override (horizontal vs vertical) for square or custom footprints. */
  ridge?: "horizontal" | "vertical";
  /** Optional custom elevation Z offset (for posts/custom placement). Defaults to floor wall top. */
  elevation?: number;
  /** Locked state in editor. */
  locked?: boolean;
}

export type OutdoorZoneKind = "indoor" | "lawn" | "patio" | "pool" | "terrace" | "driveway" | "garden" | "courtyard";

/**
 * A named room polygon, drawn point-by-point in the editor and closed by
 * clicking back on the starting vertex. Distinct from a {@link Floor} (a
 * whole level/story) the same way Home Assistant's own "area" (room) sits
 * inside a "floor" — see {@link Area.haArea}.
 */
export interface Area {
  id: string;
  /** Vertices in drawing order, virtual canvas units. Implicitly closed (last -> first). */
  points: AreaPoint[];
  /** Display name. Mirrors the linked HA area's name when `haArea` is set. */
  name?: string;
  /** Categorizes the area type (e.g. indoor room vs outdoor lawn, patio, pool, driveway). */
  zoneKind?: OutdoorZoneKind;
  /** Show the name label on the plan, centered on the polygon. Default true. */
  showName?: boolean;
  /**
   * Name label font size. Px under `overlayScale: fixed`, canvas units under
   * `plan`. Default {@link DEFAULT_AREA_LABEL_SIZE}. A room name had no size
   * control at all before this, which left "hide it" as the only answer to a
   * label wider than its room.
   */
  labelSize?: number;
  /**
   * How far the plan zooms when this room is tapped (issue #222). Absent — the
   * default — fits the room to the card, capped at {@link MAX_AREA_ZOOM_FIT},
   * which is what tapping a room has always done.
   *
   * Set it when the fit is not the framing you want. A small room fits at a
   * scale that fills the card with one cupboard; a long thin one binds on its
   * long axis and barely zooms at all. Neither is wrong as a fit, and both are
   * sometimes the wrong picture, which is why this is per room rather than a
   * single number for the plan.
   *
   * The room stays centred either way — this sets how close, not where.
   * Clamped to 1..{@link MAX_AREA_ZOOM}: a value below 1 becomes 1, since
   * zooming *out* past the whole plan is what the zoom-out button does.
   */
  zoom?: number;
  /** Fill color. Falls back to the theme primary color. */
  color?: string;
  /** Fill opacity, 0-1. Default {@link DEFAULT_AREA_OPACITY}. */
  opacity?: number;
  /**
   * Optional link to a Home Assistant area (its registry `area_id`). Selecting
   * one names this Area after it (same convention as {@link Floor.haFloor}).
   * Whether it also scopes the entity picker is controlled by
   * {@link filterEntities}.
   */
  haArea?: string;
  /**
   * Per-side wall/divider override for rectangle rooms, toggled by
   * double-clicking an edge in the editor. Persisted like any other field —
   * the rendered wall/divider comes from this, not from a separate `walls`
   * entry.
   */
  sideWalls?: RectAreaSideWalls;
  /**
   * With `haArea` linked, scope the entity picker (for devices placed inside
   * this polygon) to that HA area's entities. Default true. Has no effect
   * without a linked `haArea`.
   */
  filterEntities?: boolean;
  /**
   * Optional entity that makes the room itself live (issue #6) — a presence
   * sensor that lights the room while it is occupied, an air quality sensor
   * that reddens it when readings go bad. Drives {@link stateColor} and
   * {@link activeColor}; an unbound area is still just a static polygon.
   */
  entity?: string;
  /**
   * Threshold/state colors for the fill, in the same shape as
   * {@link FloorItem.stateColor}. Evaluated against `entity`'s state; takes
   * precedence over {@link activeColor} and {@link color}.
   */
  stateColor?: StateColorRule[];
  /** Fill color while `entity` is active. Used when no {@link stateColor} rule matches. */
  activeColor?: string;
  /**
   * Fill opacity while `entity` resolves a color, 0-1. Lets a room lift out of
   * the plan while it is live without permanently darkening it when it is not.
   * Falls back to {@link opacity}.
   */
  activeOpacity?: number;
  /**
   * Static outline color for the polygon. No outline is drawn by default, so
   * existing plans render unchanged.
   */
  borderColor?: string;
  /** Outline width in canvas units. Defaults to {@link DEFAULT_AREA_BORDER_WIDTH}. */
  borderWidth?: number;
  /**
   * Where a resolved live color paints: the `fill` (default, and the only
   * behaviour before this option existed), the `border`, or `both`. Use
   * `border` for a room that outlines itself while occupied without tinting
   * everything inside it — which reads better on a busy plan.
   */
  highlight?: "fill" | "border" | "both";
  /**
   * Lovelace actions for the room itself (issue #181) — tapping the floor of a
   * room to run a scene, toggle its lights, or open a dashboard for it.
   *
   * Same shape as {@link FloorItem.tap_action}, with one difference that comes
   * from a room already doing something when you tap it: **tap defaults to
   * zoom-to-room**, which is what an area has done since zooming existed.
   * Setting `tap_action` replaces that zoom; leaving it unset keeps it. Hold
   * and double-tap have no default and are free.
   *
   * So a room can zoom *and* act: put the action on hold or double-tap. A room
   * that should act on tap and never zoom sets `tap_action`; a room that should
   * do neither sets `tap_action: { action: "none" }`.
   *
   * An action's `entity` falls back to the area's own {@link entity}, so a room
   * already bound to a presence sensor needs no second mention of it. With no
   * entity anywhere, only actions that need none (navigate, url, call-service)
   * do anything. See `areaActionForGesture`.
   */
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /**
   * Pinned in place in the editor (issue #191): selects and edits normally, but
   * never moves, and yields the click to anything unlocked under the pointer.
   * See {@link Wall.locked} for why it stays selectable.
   */
  locked?: boolean;
}

/**
 * Whether a device inside `area` should have its entity picker scoped to the
 * linked HA area's entities: only once an HA area is actually linked, and
 * only while {@link Area.filterEntities} hasn't been turned off (defaults on).
 */
export function areaFiltersEntities(
  area: Pick<Area, "haArea" | "filterEntities"> | undefined
): boolean {
  return !!area?.haArea && (area.filterEntities ?? true);
}

/**
 * Sun elevation (degrees) the dimming ramp spans (issue #113). Civil twilight
 * is -6°, so this covers roughly the hour around sunrise/sunset when the light
 * outside actually changes — below it is night, above it is day.
 */
export const SUN_ELEVATION_NIGHT = -6;
export const SUN_ELEVATION_DAY = 6;
/** Plan brightness at night / in daylight when `sunDimming` is on. */
export const DEFAULT_SUN_MIN = 0.45;
export const DEFAULT_SUN_MAX = 1;

/**
 * How a device answers a press (issue #134):
 *
 * - `scale` — dips to {@link PRESS_SCALE} and springs back, the feedback HA's
 *   own Tile card and every touch OS uses.
 * - `ripple` — an ink circle spreads from the point you touched.
 * - `flash` — a halo of the skin's accent, with no movement at all.
 * - `none` — the pre-#134 behaviour, nothing.
 */
export type PressEffect = "scale" | "ripple" | "flash" | "none";

/** On by default: the issue asked for feedback, so "no feedback" is the opt-out. */
export const DEFAULT_PRESS_EFFECT: PressEffect = "scale";

/**
 * How a device whose entity has dropped out is drawn (issue #162):
 *
 * - `dim` — the badge, its icon and its label all fade back.
 * - `strike` — the same fade, with a diagonal mark through the badge, for a
 *   plan that has to say it from across the room.
 * - `none` — the pre-#162 behaviour: an offline device looks like any other.
 */
export type OfflineStyle = "dim" | "strike" | "none";

/**
 * Dimmed by default, and this one *is* a change on upgrade — deliberately.
 *
 * Until now an unavailable device was drawn exactly like a device that is
 * simply off: a dead bulb and a bulb someone switched off were the same
 * picture. That is not a neutral default, it is a wrong answer, and the plan
 * was giving it confidently. `none` keeps it for anyone who wants it.
 */
export const DEFAULT_OFFLINE_STYLE: OfflineStyle = "dim";

/**
 * How far a pressed device shrinks. Deep enough to read at a 34px badge,
 * shallow enough not to look like the icon is falling over.
 */
export const PRESS_SCALE = 0.92;

/**
 * Press feedback timing. The release is deliberately far slower than the
 * press: a tap can be over in 30ms, and with a symmetric transition it would
 * finish before a screen ever painted it. Dipping instantly and easing back
 * out makes even the quickest tap visible.
 */
export const PRESS_IN_MS = 80;
export const PRESS_OUT_MS = 260;

export const DEFAULT_AREA_OPACITY = 0.25;

/**
 * How far tapping a room may zoom when it is left to fit the card by itself
 * (issue #158). A cap rather than a target: most rooms bind on the canvas long
 * before this, and the ones that do not are small enough that filling the card
 * with them reads as a mistake.
 */
export const MAX_AREA_ZOOM_FIT = 4;
/**
 * The ceiling on a per-room {@link Area.zoom} (issue #222). Higher than the
 * fit cap on purpose — asking for a closer look at one room is a choice, while
 * the fit is a guess — but still bounded, because the plan is drawn once at
 * canvas resolution and past this it is just a bigger blur.
 */
export const MAX_AREA_ZOOM = 10;

/**
 * How much bigger (or smaller) the overlay is drawn while the plan is zoomed
 * in to a room (issue #222). Default 1: badges, labels, text and trackers hold
 * the size they have at full plan, which is what zooming has always done —
 * the overlay is counter-scaled against the zoom so it never balloons.
 *
 * The reason to change it is that "the same size" is not always the useful
 * answer. Zoomed into one room the badges have room to breathe and a wall
 * tablet at arm's length wants them bigger; a dense room read up close wants
 * them out of the way. This scales the whole overlay rather than the icons
 * alone, so a badge and the label under it stay one object.
 */
export const DEFAULT_ZOOMED_OVERLAY_SCALE = 1;
/** Area name label size, matching the hard-coded value it replaces. */
export const DEFAULT_AREA_LABEL_SIZE = 14;
export const DEFAULT_AREA_BORDER_WIDTH = 3;

/** Radius of a light's cast pool, in canvas units (issue #6). */
export const DEFAULT_GLOW_RADIUS = 140;
/**
 * Shortest run that draws as a strip (issue #298). Anything shorter is a point
 * in all but name, and a zero-length run has no direction to light across.
 */
export const MIN_STRIP_LENGTH = 4;
/** Narrowest cone a spot casts (issue #388), in degrees. */
export const MIN_SPOT_WIDTH = 10;
/** What turning a light into a strip starts it at, in canvas units. */
export const DEFAULT_STRIP_LENGTH = 160;
/**
 * Warm white, for a light that cannot report a color of its own — as the skin's
 * token (issue #122) so Tron's pools read cyan rather than tungsten, with the
 * original hex as the fallback so an unskinned plan is unchanged.
 */
export const DEFAULT_GLOW_COLOR = "var(--fp-skin-glow, #ffd9a0)";
/**
 * Opacity band a light's `brightness` maps into at the center of its pool.
 *
 * Not 0–1: a lamp dimmed to 10% would be invisible, and "I can't see it" reads
 * worse than "it's dim". The ceiling keeps a bright lamp from burying the
 * furniture and icons it sits on top of.
 */
export const GLOW_MIN_OPACITY = 0.18;
export const GLOW_MAX_OPACITY = 0.6;

/**
 * Smallest share of its configured `glowRadius` a lamp's pool shrinks to as it
 * dims (issue #123). Dimming a lamp draws the light *in* as well as thinning
 * it, which is what dimming looks like in a room.
 *
 * Floored for the same reason {@link GLOW_MIN_OPACITY} is: a lamp at 5% would
 * otherwise collapse to a dot under its own icon and read as switched off.
 * `glowRadius` stays the full-brightness size, so a lamp at 100% — and any
 * bulb that reports no brightness at all — is unaffected.
 */
export const GLOW_MIN_RADIUS = 0.5;

/**
 * How far a light's `brightness` may darken its **badge** colour (issue #106,
 * @ombre33): a lamp at full brightness badges its true `rgb_color`, one dimmed
 * to nothing badges this fraction of it.
 *
 * A floor, not zero, for the same reason {@link GLOW_MIN_OPACITY} is: a badge
 * that fades to black is a badge you can no longer identify, and a barely-lit
 * lamp should still read as *that* lamp.
 */
export const BADGE_MIN_LIGHTNESS = 0.45;

/**
 * How much of a light pool passes **through** furniture (issue #106,
 * @MrMcFlyy) — see {@link renderGlowMask}, which paints this as the mask's
 * grey level.
 *
 * A dial, not a switch, and both ends have been reported as bugs. At 1 a warm
 * pool floods every sofa in the room and furniture reads as highlighted, which
 * is #108. At 0 furniture is a hole in the light — darker than the floor
 * around it, so a lit table looks shadowed, which is what reopened this. In
 * between, light lands on furniture while its own gray still reads as gray.
 */
export const FURNITURE_GLOW_TRANSMISSION = 0.5;

export const DEFAULT_TRACKER_DOT_SIZE = 14;

export const DEFAULT_ITEM_SIZE = 34;
/**
 * Smallest area that answers a press, in screen pixels — for a device whose
 * only visual is a presence ripple and so has no badge to aim at.
 *
 * Screen pixels on purpose, and never scaled by `overlayScale`: this is a
 * measure of fingers, not of the drawing. A plan shrunk into a narrow card
 * would otherwise shrink its touch targets with it.
 */
export const MIN_TOUCH_TARGET = 34;
/**
 * The round action icon on a piece of furniture (issues #323, #362): its
 * diameter and its glyph. Overlay measures like a device badge's `size` —
 * screen pixels under `overlayScale: fixed`, canvas units under `plan` — so
 * on a plan that shrinks its badges with the card these shrink with them.
 * Same diameter as a default badge, which is a finger at `fixed`.
 */
export const FURNITURE_ICON_SIZE = DEFAULT_ITEM_SIZE;
export const FURNITURE_ICON_GLYPH = 20;
export const DEFAULT_TEXT_SIZE = 16;
export const DEFAULT_RIPPLE_SIZE = 80;
export const DEFAULT_RIPPLE_DIRECTION = 0;
export const DEFAULT_RIPPLE_WIDTH = 360;

/** Neutral gray, so furniture reads differently from the walls. Skinnable (#122). */
export const FURNITURE_COLOR = "var(--fp-skin-furniture, #9e9e9e)";

/**
 * Default width/height per furniture type now lives with the symbol itself, in
 * its `furniture/*.json` file — see `symbolSize` in `symbols.ts`. Kept out of
 * here so a contributed symbol carries its own default rather than needing an
 * entry in a table only the maintainer can edit.
 */

/**
 * A single floor/level. Each floor owns its own set of elements. The canvas
 * size, grid and background are shared across floors (config-level).
 */
/**
 * One rendered light picture over a floor image (see {@link Floor.lightLayers}).
 *
 * The picture holds only light — black where this light does not reach — and
 * is **added** to what is below it (`mix-blend-mode: plus-lighter`), so any
 * number of lights stack the way real light does.
 *
 * - With `entity`: shown while the entity is on, at its brightness, tinted to
 *   its colour (a light's `rgb_color`; plain white for a switch or a light
 *   that reports none). Render the light white and let the card colour it.
 * - With `sun` as a bearing (0 = north, 90 = east): one of several pictures of
 *   the sun from different directions. The card blends the two nearest the
 *   real sun's bearing and fades them with its height and the clouds, the way
 *   the plan's own sunlight does.
 * - With `sun: "sky"`: diffuse daylight through the windows; follows the
 *   sun's height only.
 */
export interface FloorLightLayer {
  /** URL of the light picture, same size and framing as the floor image. */
  image: string;
  /** Entity whose state, brightness and colour drive this layer. */
  entity?: string;
  /**
   * Show the layer while `entity` is in this state (or any of a list)
   * instead of `on`, at its intensity — e.g. moonlight with
   * `entity: sun.sun, state: below_horizon`.
   */
  state?: string | string[];
  /**
   * With a numeric `entity` (e.g. a room's lux sensor): no light at or below
   * `range[0]`, full at `range[1]`, linear between — for lamps that are not
   * smart themselves but whose light a sensor sees.
   */
  range?: [number, number];
  /**
   * Sun direction this picture was rendered for, `"sky"` for daylight, or
   * `"moon"` for moonlight: scaled by the moon's real height, phase, the dark
   * and the clouds, from the instance's location (as `moonlight` does).
   */
  sun?: number | "sky" | "moon";
  /**
   * Strength multiplier, default 1. Above 1 brightens a faint render. A layer
   * with neither `entity` nor `sun` is always on at this strength (a faint
   * fill for a windowless room).
   */
  intensity?: number;
  /** Colour the light from the entity (`rgb_color`). Default true. */
  tint?: boolean;
  /**
   * Let the light pulse gently (a TV changing scenes, a fire): the layer's
   * opacity wanders between about 65 % and 100 % of its strength. Off with
   * reduced motion.
   */
  flicker?: boolean;
}

/**
 * A picture of something that comes and goes over a rendered floor image
 * (see {@link Floor.overlays}): a car on the driveway, a door drawn open.
 *
 * `image` is a cut-out (PNG with transparency) taken from the same render as
 * the floor image, so it lands exactly where the object stands. It shows
 * while `entity` is in `state` (default `on`; a list means any of them) and
 * always when no entity is given. Its own `lightLayers` (renders of the same
 * lights with the object in place) light it, clipped to the cut-out, so the
 * object is lit by the sun and lamps the way the scene around it is.
 */
export interface FloorOverlay {
  /** Cut-out picture (with alpha), same size and framing as the floor image. */
  image: string;
  /** Entity that shows or hides the overlay. */
  entity?: string;
  /** State(s) in which it shows. Default `on`. */
  state?: string | string[];
  /** The light that falls on the object, as for the floor. */
  lightLayers?: FloorLightLayer[];
}

/**
 * A media player's picture shown on a TV in the plan (see {@link Floor.screens}).
 * `corners` are the screen's top-left, top-right and bottom-left corners on the
 * canvas; the picture is stretched onto that parallelogram.
 */
export interface FloorScreen {
  /** Entity whose `entity_picture` is shown (e.g. an Android TV media player with screen capture). */
  entity: string;
  corners: { tl: { x: number; y: number }; tr: { x: number; y: number }; bl: { x: number; y: number } };
  /** States in which it shows. Default: any state but off, standby, unavailable or unknown. */
  states?: string[];
  /** 0–1, default 1. */
  opacity?: number;
  /** Draw a capture that is entirely black (blocked by the app) too. Default false. */
  showBlank?: boolean;
}

export interface Floor {
  id: string;
  name: string;
  /** Whether this floor represents an outdoor courtyard area. */
  isOutdoor?: boolean;
  /**
   * Draw this floor as a **vertical section** (issue #414) — a cut through the
   * building with the sky at the top of the canvas and the ground at the
   * bottom, every storey stacked on the one below — looking toward this
   * compass bearing (0 = north, 90 = east). Absent, the floor is an ordinary
   * plan.
   *
   * Only the sunlight reads it: on a section the sun's height sets the angle
   * the light comes in at, and its bearing which side it comes from, so a
   * window lets in a steep beam at noon and a level one in the evening. On a
   * plan the same light is aimed by the bearing alone.
   */
  sectionFacing?: number;
  /**
   * TVs that show a media player's picture (a screen capture, album art).
   * See {@link FloorScreen} and docs/configuration.md.
   */
  screens?: FloorScreen[];
  /**
   * Explicit level number for 3D stacking (0 for ground floor, 1 for 1st floor, -1 for basement).
   * When omitted, defaults to Home Assistant's floor level or its relative order in the floor list.
   */
  level?: number;
  /**
   * Optional link to a Home Assistant floor (its registry `floor_id`).
   * Selecting one in the editor names this floor after it; the id is kept so
   * future features (e.g. area filtering, per-floor entity defaults) can use
   * the association. Purely additive — nothing renders differently today.
   */
  haFloor?: string;
  /**
   * Short label for the card's floor-switcher button (issue #67), e.g. "GF" —
   * the full `name` stays as the tooltip. Falls back to `name`.
   */
  short?: string;
  /**
   * Accent color for this floor's switcher button while active (issue #67).
   * Passes through the style-injection allowlist (#64). Falls back to the
   * theme primary color.
   */
  color?: string;
  /**
   * Optional background image URL (e.g. `/local/floorplan.png` or an external
   * URL) drawn behind the elements — handy for tracing over a real floor plan.
   */
  image?: string;
  /**
   * How the background image maps onto the virtual canvas (issue #86).
   *
   * The canvas width/height are config-level but `image` is per-floor, so a
   * multi-floor plan whose scans differ in resolution cannot pick one canvas
   * ratio that suits them all — at least one floor gets squashed. This is
   * per-floor precisely so each scan can choose for itself.
   *
   * - **`stretch`** (default) — fill the canvas, distorting if the ratios
   *   disagree. Kept as the default because existing plans were traced over a
   *   stretched image; changing it under them would shift every wall.
   * - **`contain`** — scale to fit, preserving the image's own aspect ratio.
   *   Letterboxes: the canvas may show through on two sides.
   * - **`cover`** — fill the canvas preserving aspect ratio, cropping the
   *   overflow.
   */
  imageFit?: "stretch" | "contain" | "cover";
  /** Background image opacity, 0–1. Default 1. */
  imageOpacity?: number;
  /**
   * The background image to show instead while Home Assistant is in dark mode
   * (issue #366) — a plan someone has inverted or recoloured themselves. Takes
   * precedence over {@link imageInvertDark}.
   */
  imageDark?: string;
  /**
   * Invert the background image while Home Assistant is in dark mode (issue
   * #366), so a black-on-white scan becomes white-on-black. Hues are turned
   * back round, so coloured marks keep roughly their colour.
   */
  imageInvertDark?: boolean;
  /**
   * Rendered light over the floor image: extra pictures, each holding only the
   * light of one lamp or of the sun from one direction, added on top of
   * `image` while that light is on. Made for photo-like plans rendered from a
   * 3D model (one render pass per light): the light already knows the walls,
   * so it falls through doorways and windows and stops where a wall stands.
   * See {@link FloorLightLayer} and docs/lighting.md.
   */
  lightLayers?: FloorLightLayer[];
  /**
   * Pictures of things that come and go (a car, an open door), drawn over
   * the light layers while their entity is in the given state.
   * See {@link FloorOverlay} and docs/lighting.md.
   */
  overlays?: FloorOverlay[];
  walls: Wall[];
  openings: Opening[];
  items: FloorItem[];
  texts: FloorText[];
  furniture: Furniture[];
  trackers: Tracker[];
  areas: Area[];
  roofs?: Roof[];
  /** Summary metrics configuration for this floor (issue #234). */
  summary?: FloorSummaryConfig;
  /** Info / telemetry callout panels on this floor. */
  panels?: FloorInfoPanel[];
}

/**
 * Metric row inside an info panel.
 */
export interface FloorInfoPanelMetric {
  entity: string;
  label?: string;
  attribute?: string;
  icon?: string;
  unit?: string;
  /** Whether to render the icon for this metric (default: true) */
  showIcon?: boolean;
}

/**
 * Callout Info-Panel / HUD card placed on the floor.
 */
export interface FloorInfoPanel {
  id: string;
  x: number;
  y: number;
  /** Target link type: unanchored floor card, specific area, furniture piece, roof, or free coordinate */
  targetType?: "floor" | "area" | "furniture" | "roof" | "fixed";
  /** ID of the linked Area, Furniture, or Roof item */
  targetId?: string;
  /** Anchor point coordinate on the plan (defaults to area/furniture center) */
  anchor?: { x: number; y: number };
  /** Panel display title (defaults to area/furniture/floor name) */
  title?: string;
  /** Whether to render the title header row (default: true) */
  showTitle?: boolean;
  /** Whether to render metric icons across the panel (default: true) */
  showIcons?: boolean;
  /** Whether to render metric labels / friendly names (default: true) */
  showLabels?: boolean;
  /** Theme accent color (e.g. "#00e5ff", "#ff9100", or CSS variable) */
  color?: string;
  /** Visual style: "card" (HA theme card, default), "minimal" (dark translucent), "pill" (single row), or "hud" (chamfered sci-fi) */
  style?: "card" | "minimal" | "pill" | "hud";
  /** Show connecting leader line from anchor to panel (default: true) */
  showLeaderLine?: boolean;
  /** Whether the panel renders in 2D top-down view (default: true) */
  showIn2D?: boolean;
  /** Whether the panel renders in 3D perspective / stacked view (default: true) */
  showIn3D?: boolean;
  /**
   * Only show when the room this panel belongs to is zoomed into (issue #222).
   * Keeps the full-plan view uncluttered while giving rich telemetry on room focus.
   */
  showOnlyWhenZoomed?: boolean;
  /** Telemetry metrics / entity rows to display */
  metrics?: FloorInfoPanelMetric[];
}

/** Return the callout panels defined on a floor. */
export function floorPanels(f: Floor | undefined): FloorInfoPanel[] {
  if (!f) return [];
  return f.panels ?? [];
}

/** Card-level floor summary configuration (issue #234). */
export interface FloorSummaryCardConfig {
  /** Master toggle to show summaries (default: false). */
  enabled?: boolean;
  /** Metrics to display in the floor buttons (default: all five). */
  metrics?: Array<"temperature" | "humidity" | "presence" | "lights" | "windows">;
  /** Number of decimal places for temperature (default: 1). */
  decimals?: number;
}

/** Per-floor summary configuration (issue #234). */
export interface FloorSummaryConfig {
  /** Enable/disable summary for this specific floor (inherits card default if unset). */
  enabled?: boolean;
  /** Explicit entity override for temperature (bypasses auto-calculation). */
  temperatureEntity?: string;
  /** Explicit entity override for humidity (bypasses auto-calculation). */
  humidityEntity?: string;
  /** Explicit entity override for presence/occupancy. */
  presenceEntity?: string;
  /**
   * Entity IDs on this floor to exclude from auto-aggregation
   * (e.g. garage temperature, outdoor patio sensor).
   */
  excludeEntities?: string[];
  /** Optional custom badge/subtitle string template (e.g. "21.5° | Eco"). */
  customText?: string;
}

/** Default floor summary decimal precision */
export const DEFAULT_FLOOR_SUMMARY_DECIMALS = 1;

/** Default metrics displayed in floor switcher summary */
export const DEFAULT_FLOOR_SUMMARY_METRICS: Array<"temperature" | "humidity" | "presence" | "lights" | "windows"> = [
  "temperature",
  "humidity",
  "presence",
  "lights",
  "windows",
];

/** Sizing mode for the HTML overlay layer. See {@link FloorplanCardConfig.overlayScale}. */
export type OverlayScale = "fixed" | "plan";

export interface HistoryReplayConfig {
  enabled?: boolean;
  lookbackSeconds?: number;
  defaultSpeed?: number;
  /**
   * Log replay lifecycle to the browser console. Off by default: these fire on
   * every seek, so scrubbing the playhead would otherwise bury anything else
   * in the console. Failures are reported through `console.warn`/`error`
   * regardless — this flag only gates the running commentary.
   */
  debug?: boolean;
  /**
   * How finely a numeric sensor's drift is kept, as the number of levels its
   * observed range is divided into. A busy plan can produce thousands of
   * points a sensor never meaningfully moved through, and every one becomes a
   * marker on the timeline; thinning them cuts the time to draw a freshly
   * loaded window without changing the shape of the curve.
   *
   * Discrete states — lights, doors, covers — are never thinned, whatever this
   * is set to: each one is a distinct thing that happened. Unset keeps
   * everything.
   */
  numericSteps?: number;
}

/**
 * One named colour in a plan's palette (issue #265).
 *
 * The `name` is both the label in the dropdown and the identity of the colour:
 * the custom property every reference points at is derived from it. So the
 * editor rewrites the references rather than leaving them behind — a rename
 * moves them to the new name, and a delete freezes them at the colour the name
 * was holding.
 *
 * That rewriting is not politeness. A reference to a property nothing declares
 * is not a colour to fall back from: the declaration is dropped, the element
 * inherits, and an SVG `fill` inherits **black**. A dangling reference would
 * repaint half a plan.
 */
export interface PaletteColor {
  /** Shown in the dropdown, e.g. `Warm white`. */
  name: string;
  /** Any colour the card accepts — hex, a CSS name, `rgb()`, even a theme `var()`. */
  color: string;
}

export interface FloorplanCardConfig extends LovelaceCardConfig {
  type: string;
  title?: string;
  /** Virtual canvas size; the SVG viewBox uses these. Drawing is resolution-independent. */
  width: number;
  height: number;
  /** Visible editor grid spacing in virtual units (purely a visual guide). */
  grid?: number;
  /**
   * Placement snap step in virtual (canvas) units. Tri-state:
   * - **unset** — placement/drag/nudge snap to the visible `grid` (the default).
   * - **`0`** — free placement (no snapping anywhere).
   * - **`> 0`** — snap to this custom step (absolute units).
   *
   * The editor presents a custom step as a percentage of the grid (e.g. `50` %
   * of a `20` grid is stored here as `10`), but the stored value is always
   * absolute. Resolve with {@link resolveSnap}.
   */
  snap?: number;
  /**
   * Rotate the *displayed* card in 90° steps (issue #33), e.g. to show a
   * landscape plan on a portrait wall tablet. Coordinates stay unrotated —
   * the editor always shows the plan as drawn. Values other than
   * 0/90/180/270 are normalized (see normalizePlanRotation).
   */
  rotation?: number;
  /**
   * Rotation to use while the screen is **portrait**, overriding
   * {@link rotation} (issue #237). Unset — the default — means `rotation`
   * applies whichever way the screen is; a key written with no value at all
   * (`rotationPortrait:`) is unset too, not 0°.
   *
   * The case it exists for: a plan of a rectangular flat wants the long side
   * across the screen, and which side that is changes with the device. The
   * reporter was rotating 270° for their phone and then living with the
   * result on a desktop and a tablet, because one number cannot be right for
   * both. This is the second number.
   *
   * Read from the **screen's** orientation, not the card's own box (see
   * {@link resolvePlanRotation}), which is what "my vertical devices" means
   * and what keeps a narrow card in a sidebar from rotating on a landscape
   * desktop. Editing is unaffected either way: the editor always shows the
   * plan as drawn.
   */
  rotationPortrait?: number;
  /**
   * Rotation to use while the screen is **landscape**, overriding
   * {@link rotation} (issue #237). Unset means `rotation` applies. The
   * mirror of {@link rotationPortrait}; set either, or both.
   */
  rotationLandscape?: number;
  /**
   * How the plan is drawn (issue #261). `plan` — the default — is the flat
   * drawing. `iso` shows the same plan as an isometric elevation: the floor
   * turns by one transform and the walls stand up on it as extruded boxes,
   * cut at their doors and lowered to a sill at their windows, with the
   * furniture as blocks under the plan's own glyphs. Display only, exactly
   * like {@link rotation}: coordinates stay plan coordinates and the editor
   * always shows the plan as drawn. Anything else is read as `plan`.
   */
  projection?: "plan" | "iso";
  /** Display mode. Takes precedence over the prototype `projection` key. */
  view?: "2d" | "3d";
  /** Default live drawing style. Line art keeps devices and opening states interactive. */
  appearance?: "normal" | "line-art";
  /** Offer view, appearance, rotation and reset controls below the live plan. */
  showViewControls?: boolean;
  /** Show a button to download static line art of the active floor as SVG. */
  showExport?: boolean;
  /** Opacity of standing walls, 0..1. Default 1; ignored in 2D. */
  wallOpacity?: number;
  /**
   * How tall the walls stand under `projection: iso`, in canvas units.
   * Default `DEFAULT_WALL_HEIGHT` (projection.ts), clamped to
   * `0..MAX_WALL_HEIGHT`. A real wall is taller than a room is wide and
   * would hide the room, so this is a maquette's cut-down wall, not a
   * survey. Ignored on the flat plan.
   */
  wallHeight?: number;
  /** Opt in to detailed models in the isometric view. */
  furniture3d?: boolean;
  /** Use a furniture section plane independent of wall height. */
  furnitureSeparateSection?: boolean;
  /** Furniture section height in canvas units; defaults to 180 when enabled. */
  furnitureSectionHeight?: number;
  /**
   * Built-in skin id (issue #122), e.g. `odnetnin`, `pastel`, `tron`. Restyles
   * the whole plan at once — paper, walls, badges, accents — by supplying the
   * fallbacks every element already reads.
   *
   * Unset (or an id we don't ship) means the default look, which follows the
   * Home Assistant theme exactly as it always has. A skin only ever supplies
   * fallbacks, so any colour set on an element itself still wins. See
   * `src/skins.ts`.
   */
  skin?: string;
  /**
   * Named colours for this plan (issue #265), offered in a dropdown beside
   * every colour field: *"I want all my temperature sensors to use the same
   * conditional colours but I hate copying colour hex codes across so many
   * entities."*
   *
   * A field references an entry by storing `var(--fp-color-<name>)` — the name
   * lowercased with anything but letters and digits turned into `-`. That is a
   * plain CSS custom property, declared on the card from this list, so a
   * hand-written config can use the feature without the editor and recolouring
   * an entry moves every element that names it. See `src/palette.ts`.
   */
  palette?: PaletteColor[];
  /**
   * `auto` gives every room without a `color` of its own a soft tint from a
   * small built-in palette, picked so rooms that share a wall never share a
   * tint and the same room keeps its tint from load to load. Off when unset,
   * which renders every uncoloured room in the accent as it always has. Never
   * touches a room's own colour or its live `stateColor`/`activeColor`. See
   * `src/room-tints.ts`.
   */
  roomTints?: "auto" | "off";
  /**
   * How the HTML overlay (badges, labels, room names, text) is sized.
   *
   * - **`plan`** — canvas units, so the overlay scales with the drawing
   *   exactly as the SVG does. What {@link newPlanConfig} creates a card with.
   * - **`fixed`** — screen pixels, whatever size the card renders at. What an
   *   **absent** key means, and so what every plan drawn before this option
   *   existed keeps rendering as.
   *
   * The split is deliberate and is the whole shape of issue #192. `plan` is
   * the better way to lay a plan out: `fixed` agrees with the drawing only
   * while the card renders at roughly its canvas size, which is not something
   * a plan gets to decide, since the dashboard hands it whatever width it has.
   * Below that the two layers come apart — a plan drawn 980 wide and rendered
   * 510 wide draws every wall at half size while a 14px room name stays 14px,
   * so labels collide with the badges and each other and a carefully spaced
   * cluster of badges overlaps (issue #179).
   *
   * None of which makes it safe to *infer*. 1.5.0 made `plan` the answer for a
   * missing key and resized the overlay of every plan in the field, badges
   * landing at a third of their size on a card narrower than its canvas — and
   * nobody could have opted out, because the editor omitted `fixed` as the
   * default of the day, so a plan that had chosen pixels stored exactly what a
   * plan that had never been asked stored. A new default belongs in new
   * configs: see {@link newPlanConfig} and {@link normalizeOverlayScale}.
   *
   * `fixed` is also a real choice on its own merits, for a card rendered much
   * larger than its canvas or a wall tablet that wants a px floor under its
   * text. See the README's "Where it helps, and where it costs".
   */
  overlayScale?: OverlayScale;
  /**
   * Move the zoom from room to room (issue #261). `true` puts previous/next
   * controls on the card and makes the arrow keys walk the rooms — which is
   * the only way in without a pointer, since a room that merely zooms is not
   * a tab stop. An object adds a dwell and an explicit tour:
   *
   * ```yaml
   * roomFocus:
   *   controls: true    # the arrows; on unless turned off
   *   interval: 10      # seconds per room, omitted for manual only
   *   rooms: [kitchen]  # visiting order, defaulting to the floor's own
   * ```
   *
   * Cycling never moves the view while someone is using the card: any tap or
   * key press starts the dwell again. See {@link normalizeRoomFocus}.
   */
  roomFocus?: boolean | { controls?: boolean; interval?: number; rooms?: string[] };
  /**
   * Free zoom and pan (issue #446). `true` adds "+"/"−" buttons that step the
   * zoom about the centre of the view and hold it there, lets the plan be
   * dragged around while zoomed (mouse or one finger), and makes Ctrl+wheel
   * zoom about the cursor. Composes with zoom-to-room: the buttons step from a
   * room's framing, and a zoomed room can be dragged. Off by default, so an
   * existing card neither grows buttons nor starts claiming touch gestures.
   */
  zoomControls?: boolean;
  /**
   * Under `overlayScale: plan`, size the overlay as though the displayed plan
   * were at least this wide (px). All overlay measures stop shrinking together.
   * Unset or zero keeps normal scaling; ignored in fixed-pixel mode.
   * Below this width labels can overlap as the drawing continues shrinking.
   */
  overlayMinWidth?: number;
  /**
   * Overlay size while zoomed in to a room, as a multiple of its size at full
   * plan (issue #222). Default {@link DEFAULT_ZOOMED_OVERLAY_SCALE} — no
   * change, which is what zooming has always done. Applies to everything in
   * the HTML overlay (device badges and their labels, room names, free text,
   * trackers) so a badge and its label scale as one thing, and only while a
   * room is actually zoomed: at full plan it does nothing at all.
   */
  zoomedOverlayScale?: number | "auto";
  /** Canvas background color (CSS / hex). Falls back to the skin's paper, then the card background. */
  background?: string;
  /**
   * Draw the card's own chrome *inside* the plan instead of above it (issue
   * #152), for a dashboard where the top of the card is mostly empty:
   *
   * - the **title** becomes a small chip in the plan's top-left corner rather
   *   than an `ha-card` header. That header is a fixed ~76px whatever it says
   *   — 48px of line-height plus its padding — and none of it can be reached
   *   from outside `ha-card`'s shadow root, so the only way to stop spending
   *   it is not to use it;
   * - the **floor buttons** lay out as a row rather than a column, so they
   *   share that one strip with the title instead of running down the side.
   *
   * Off by default: the title then sits over the drawing, which is the right
   * trade only when there is room for it — and it is the author who knows.
   */
  compactHeader?: boolean;
  /**
   * Hatch the plan's dead spaces (issue #88): every region the walls close off
   * completely that no door or window opens onto — the void behind a boxed-in
   * stairwell, a service shaft, the pocket left between two rooms.
   *
   * There is nothing to place and nothing stored: the regions are derived from
   * the walls and openings on every render (see `src/dead-space.ts`), so
   * cutting a doorway into a shaft stops it being dead the moment the door is
   * placed, and moving a wall moves the hatching with it.
   *
   * Off by default, and not because the detection is in doubt. A plan that
   * marks its doorways as plain gaps in the wall rather than with door symbols
   * is a perfectly ordinary plan, and it is *also*, read literally, a house
   * with no way in — turning this on by default would hatch such a plan end to
   * end on upgrade. Whether the walls tell the whole story is the author's call
   * to make, so it is theirs to switch on.
   */
  showDeadSpaces?: boolean;
  /**
   * Follow the real sun (issue #113): dim the plan through dusk and brighten
   * it through dawn, tracking the **Home Assistant instance's** own sunrise
   * and sunset rather than the viewer's browser.
   *
   * Driven by `sun.sun`'s `elevation` attribute, which Home Assistant already
   * computes continuously from the instance's latitude, longitude and clock.
   * That is the whole reason not to read timestamps and interpolate: elevation
   * is the smooth signal, it comes from the server, and a phone in another
   * timezone showing the same dashboard sees the same picture.
   */
  sunDimming?: boolean;
  /**
   * Plan brightness once the sun is fully down, 0-1. Default
   * {@link DEFAULT_SUN_MIN}. Not 0: a plan you cannot read at night is worse
   * than one that is merely dim.
   */
  sunBrightnessMin?: number;
  /** Plan brightness in full daylight, 0-1. Default {@link DEFAULT_SUN_MAX}. */
  sunBrightnessMax?: number;
  /**
   * Paint soft diffuse daylight from the visible sky through exterior openings.
   * This is deliberately independent of direct {@link sunlight}: a north-facing
   * window can brighten its room even when no direct sun ray reaches that wall.
   *
   * Closed wall outlines identify exterior sources; solid walls clip the wash
   * after blur. Named Areas do not block it. Plans without a closed wall outline
   * fall back to Area adjacency and clipping.
   * Off by default for backward compatibility.
   */
  ambientDaylight?: boolean;
  /**
   * Let the sun in (issue: sunlight through openings). Light arrives from
   * {@link sunBearing}, enters through every window and every open door, and
   * is stopped by the walls — so the rooms it never reaches are drawn a shade
   * darker, and the patches it lands on are tinted warm.
   *
   * Needs {@link north} to mean anything about the actual house.
   */
  sunlight?: boolean;
  /**
   * Where north is on this plan, in degrees clockwise from the top of the
   * canvas. Default 0 (north is up).
   *
   * What makes a sun angle a statement about the *house*: without it, "the sun
   * is in the south-east" would only mean "toward the bottom-left of the
   * drawing", and the same house traced at a different angle would be lit from
   * the wrong side.
   */
  north?: number;
  /**
   * The sun's compass bearing for the shadows (0 = north, 90 = east). Absent,
   * the plan follows `sun.sun`'s live azimuth, so the shadows swing through
   * the day; set it to pin the light where you want it.
   */
  sunBearing?: number;
  /**
   * Colour of the light the openings let in. Defaults to the same warm white
   * a lamp with no colour of its own casts (issue #6). Passes through the
   * style-injection allowlist (#64), like every other colour here.
   */
  sunlightColor?: string;
  /**
   * Darken everywhere the light does not reach (default true). Off leaves the
   * plan as bright as it was and draws the patches alone — the shade is the
   * half that changes how the *whole* plan reads, so it is the half worth
   * being able to decline.
   */
  sunShade?: boolean;
  /**
   * Colour of the shade everywhere the light does not reach. Black by
   * default, so it darkens what is under it rather than tinting it — a blue
   * here reads as cold north light, a warm grey as dusk.
   */
  sunShadeColor?: string;
  /**
   * How far sunlight carries from an opening, as a fraction of the plan's
   * shorter side. Default {@link SUN_REACH} (0.34).
   *
   * The light fades out over this distance rather than stopping at it, and
   * while the plan follows the real sun it is shortened as the sun climbs —
   * a midday sun lays a short patch, an evening one rakes across the room
   * (issue #185). Raise it for a plan whose rooms read as too dark, lower it
   * for one where the patches still reach further than they should.
   *
   * Coerced and clamped to 0.02-1.5 before it reaches the drawing — see
   * {@link sunReachFraction}. It is hand-editable YAML, and an unreadable one
   * put NaN straight into a coordinate.
   */
  sunReach?: number;
  /**
   * How far a **skylight's** patch of light slides from the skylight itself,
   * as a fraction of the reach a wall opening gets. Default
   * {@link SKYLIGHT_DROP} (0.55).
   *
   * The one number a roof window needs that a wall one does not. Light coming
   * through a wall starts at the wall, so where it lands is where it enters;
   * light coming through a ceiling has a storey to fall through first, so it
   * lands a pace or two *downwind* of the hole it came through — and how far
   * is exactly how high the ceiling is over how steep the sun is.
   *
   * Stated against the reach rather than in plan units so that both halves of
   * that come for free. The reach is already a fraction of the plan (so this
   * is too, and a plan drawn at any scale behaves the same), and it already
   * carries `1/tan(elevation)` (see {@link sunReachScale}) — which is the very
   * same factor the drop needs, because a patch of sun is as deep as the
   * opening is tall over the tangent of the sun's angle either way round. So a
   * midday sun drops the patch almost straight down, an evening one throws it
   * across the room, and nothing here has to know the sun's height to do it.
   *
   * Raise it for a plan whose skylights read as too directly overhead; lower
   * it for one whose patches wander further from the roof lights than the
   * rooms are deep. Per-skylight, {@link Opening.ceilingHeight} multiplies it.
   *
   * Coerced and clamped before it reaches a coordinate — see
   * {@link skylightDropFraction} — for the same reason `sunReach` is.
   */
  skylightDrop?: number;
  /**
   * Where to read the sky's cloud cover (issue #201): a `weather` entity,
   * whose `cloud_coverage` attribute is used, or any entity whose state is a
   * percentage. Met.no — the weather integration a new Home Assistant sets
   * up for you — reports it.
   *
   * Clouds take the sun's patches down to {@link CLOUD_DIRECT_MIN} of
   * themselves at full cover and leave the shade where it was, and take the
   * diffuse {@link ambientDaylight} only to {@link CLOUD_DIFFUSE_MIN}: an
   * overcast sky hides the sun but is itself about as bright as a clear one.
   * Unset or unreadable, nothing is dimmed.
   *
   * Read only while something reads the real sky — a pinned
   * {@link sunBearing} states a picture, so it ignores the weather just as it
   * ignores the sun's height.
   */
  cloudCoverEntity?: string;
  /**
   * Let the moon in too, once the sun is down (issue #201). A cool light
   * through the same openings by the same rules as {@link sunlight}, from
   * wherever the moon actually is, and as bright as it is full: a thin
   * crescent lets in a trace, a new moon nothing.
   *
   * An add-on to sunlight that follows the real sun. It needs `sunlight` on
   * and no {@link sunBearing}: a pinned sun never sets, so there is no night
   * for the moon to light. Home Assistant has no entity for the moon's
   * position, so it is worked out from the instance's latitude and longitude
   * — see `moon.ts`.
   */
  moonlight?: boolean;
  /**
   * What a device does when you press it (issue #134). Tapping used to change
   * nothing on screen until the entity itself came back — which on a cover or
   * a slow bulb is long enough to wonder whether the tap registered at all.
   *
   * Plan-wide rather than per-device: it is a property of how the dashboard
   * feels, not of any one lamp, and a plan where half the devices answer
   * differently would read as broken. Default {@link DEFAULT_PRESS_EFFECT}.
   *
   * Applies only to devices that actually *do* something — see
   * {@link itemIsInteractive}. Feedback promising an action that never comes is
   * worse than none.
   */
  pressEffect?: PressEffect;
  /**
   * How a device whose entity is **offline** is drawn (issue #162) —
   * `unavailable`, `unknown`, or an entity id that is not in Home Assistant at
   * all (renamed, or the integration is down).
   *
   * Plan-wide, for the same reason `pressEffect` is: it is a drawing
   * convention, and a plan where half the dead devices announced themselves
   * would read as broken rather than as configured. Default
   * {@link DEFAULT_OFFLINE_STYLE}.
   */
  offlineStyle?: OfflineStyle;
  /**
   * Multi-floor data. When present and non-empty this is the source of truth.
   * When absent, the legacy flat arrays below describe a single implicit floor
   * (kept for backward compatibility with hand-written configs).
   */
  floors?: Floor[];
  /** Id of the floor shown first. Falls back to the first floor. */
  defaultFloor?: string;
  /**
   * Appearance, layout (#353), and position of the floor switcher (#281).
   * Both coordinates are optional; a position needs both, in canvas units —
   * the point the block of buttons is centred on.
   *
   * If unset, it stays pinned to the plan's top-right corner, which is where it
   * has always been and is right until the plan has something there: *"they often
   * end up right in the middle of the floor plan on smaller screens."* The
   * corner is a guess about the drawing, and only the author knows which corner
   * of their plan is empty.
   *
   * Canvas units rather than screen pixels or a percentage of the card, because
   * the switcher lives inside the plan box and this is a statement about the
   * *drawing*: put it in the hall, not 12px from an edge whose position depends
   * on the phone. It follows `rotation` the way every other anchor does, so a
   * rotated card keeps it in the same corner of the house.
   *
   * Off-canvas coordinates are honoured rather than clamped — a plan whose
   * walls stop short of the canvas has legitimate empty margin to park it in.
   */
  floorSwitcher?: {
    x?: number;
    y?: number;
    /** Classic small labels (default), or larger Home Assistant themed buttons. */
    style?: "default" | "buttons";
    /** Auto follows compactHeader: horizontal when compact, otherwise vertical. */
    layout?: "auto" | "horizontal" | "vertical";
  };
  /** Optional history replay controls and playback defaults. */
  historyReplay?: HistoryReplayConfig;
  walls?: Wall[];
  openings?: Opening[];
  items?: FloorItem[];
  texts?: FloorText[];
  furniture?: Furniture[];
  trackers?: Tracker[];
  areas?: Area[];
  roofs?: Roof[];
  /** Floor summary configuration (issue #234). */
  floorSummary?: FloorSummaryCardConfig;
  /** Info / telemetry callout panels. */
  panels?: FloorInfoPanel[];
  /**
   * Symbols this plan defines for itself (issue #90), keyed by id and merged
   * over the shipped `furniture/` library — so you can draw a piece nobody has
   * contributed yet, use it today, and PR it later if it turns out to be
   * generally useful.
   *
   * Deliberately typed loose: the values are untrusted geometry that
   * `normalizeSymbol` validates on the way in, and a symbol that fails
   * validation costs you that one glyph rather than the card. There is no
   * markup here to sanitise — see `symbols.ts`.
   */
  symbols?: Record<string, unknown>;
}

export const DEFAULT_WIDTH = 1000;
export const DEFAULT_HEIGHT = 600;
export const DEFAULT_GRID = 20;
/**
 * Default for the **Custom** snap mode, as a percentage of the grid — i.e. half
 * a grid cell. The editor expresses custom snap relative to the grid; the stored
 * `snap` value remains an absolute step in canvas units.
 */
export const DEFAULT_CUSTOM_PERCENT = 50;

/**
 * Resolve a `snap` config value into the effective step that placement / drag
 * / nudge / wall drawing should use, given the visible `grid`.
 *
 * - `null` / `undefined` → follow the visible grid (most intuitive default).
 * - `0` → free placement (no snapping).
 * - any other number → that exact step (absolute, in canvas units).
 */
export function resolveSnap(snap: number | null | undefined, grid: number): number {
  return snap == null ? grid : snap;
}

/**
 * Express a custom (absolute) snap step as a percentage of the grid, for the
 * editor UI. `50` means "half a grid cell". Rounded to a whole percent.
 */
export function snapToGridPercent(snap: number, grid: number): number {
  if (grid <= 0) return 100;
  return Math.round((snap / grid) * 100);
}

/**
 * Convert a percentage-of-grid back into an absolute snap step (canvas units),
 * clamped to a sensible minimum so the step is never zero/negative.
 */
export function gridPercentToSnap(percent: number, grid: number): number {
  return Math.max(1, Math.round((grid * percent) / 100));
}

/** A Home Assistant floor-registry entry (the subset this card uses). */
export interface HaFloorInfo {
  floor_id: string;
  name: string;
  /** Vertical ordering in HA (ground = 0, upstairs = 1, basement = -1, …). */
  level?: number | null;
}

/**
 * List the Home Assistant floors from a `hass` object, sorted by level then
 * name. Older HA versions (before the floor registry was exposed on `hass`)
 * and the dev harness simply yield `[]`, so callers can hide the control when
 * there is nothing to link to. Typed loosely because `custom-card-helpers`'
 * HomeAssistant type predates `hass.floors`.
 */
export function haFloorsOf(hass: unknown): HaFloorInfo[] {
  const floors = (hass as { floors?: Record<string, HaFloorInfo> } | null | undefined)?.floors;
  if (!floors || typeof floors !== "object") return [];
  return Object.values(floors)
    .filter((f): f is HaFloorInfo => !!f && typeof f.floor_id === "string" && typeof f.name === "string")
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name));
}

/** A Home Assistant area-registry entry (the subset this card uses). */
export interface HaAreaInfo {
  area_id: string;
  name: string;
  floor_id?: string | null;
}

/**
 * List the Home Assistant areas from a `hass` object, sorted by name. Mirrors
 * {@link haFloorsOf} exactly: `custom-card-helpers`' HomeAssistant type predates
 * `hass.areas` too, and older HA / the dev harness simply yield `[]`.
 */
export function haAreasOf(hass: unknown): HaAreaInfo[] {
  const areas = (hass as { areas?: Record<string, HaAreaInfo> } | null | undefined)?.areas;
  if (!areas || typeof areas !== "object") return [];
  return Object.values(areas)
    .filter((a): a is HaAreaInfo => !!a && typeof a.area_id === "string" && typeof a.name === "string")
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Resolve a typed room name to a Home Assistant area, so the Area panel can
 * offer one combined name-with-autocomplete field instead of a separate name
 * box and HA-area dropdown: whatever the user types is the display name, and
 * if it happens to name a real HA area we link to it too.
 *
 * Matching is exact first, then case-insensitive, then case-insensitive with
 * surrounding whitespace collapsed — so "living  room" still finds "Living
 * Room" — and returns `undefined` for free-text names that match nothing.
 *
 * NOTE: Home Assistant allows two areas to share a name (e.g. a "Bathroom" on
 * each floor). Names therefore can't disambiguate them, and the first match in
 * `haAreasOf` order (sorted by name, so effectively arbitrary between equals)
 * wins. That ambiguity is inherent to naming an area by name; picking the
 * other one means renaming it in HA.
 */
/**
 * Resolve the HA-area link for an Area form patch that may carry a new `name`.
 * The name field doubles as the link, so committing a name also decides
 * `haArea`: a name matching an HA area links it (adopting that area's exact
 * spelling), anything else clears the link and stands as a plain label.
 * Patches that don't touch `name` pass through untouched.
 */
export function areaNamePatch(
  patch: Record<string, unknown>,
  areas: readonly HaAreaInfo[]
): Record<string, unknown> {
  if (!("name" in patch)) return patch;
  const typed = (patch.name ?? "").toString().trim();
  const ha = matchHaAreaByName(areas, typed);
  return { ...patch, name: ha ? ha.name : typed || undefined, haArea: ha?.area_id };
}

export function matchHaAreaByName(
  areas: readonly HaAreaInfo[],
  name: string | undefined
): HaAreaInfo | undefined {
  const raw = (name ?? "").trim();
  if (!raw) return undefined;
  const exact = areas.find((a) => a.name === raw);
  if (exact) return exact;
  const lower = raw.toLowerCase();
  const ci = areas.find((a) => a.name.toLowerCase() === lower);
  if (ci) return ci;
  const loose = lower.replace(/\s+/g, " ");
  return areas.find((a) => a.name.trim().toLowerCase().replace(/\s+/g, " ") === loose);
}

/**
 * The shape of `hass.entities`/`hass.devices` this card needs to resolve an
 * entity's effective Home Assistant area — the entity registry's own
 * `area_id` override, else its device's `area_id`. Neither is declared by
 * `custom-card-helpers`, so callers take `hass: unknown` like {@link haFloorsOf}.
 */
interface HaRegistryHass {
  entities?: Record<string, { device_id?: string | null; area_id?: string | null } | undefined>;
  devices?: Record<string, { area_id?: string | null } | undefined>;
}

/**
 * The effective Home Assistant area for an entity: its own registry override
 * when set, else the area of the device it belongs to. `undefined` when
 * neither resolves (no registry entry, or unassigned to any area).
 */
export function entityHaAreaId(hass: unknown, entityId: string): string | undefined {
  const h = hass as HaRegistryHass | null | undefined;
  const ent = h?.entities?.[entityId];
  if (!ent) return undefined;
  if (ent.area_id) return ent.area_id;
  const dev = ent.device_id ? h?.devices?.[ent.device_id] : undefined;
  return dev?.area_id ?? undefined;
}

/** Every entity id (out of the entity registry) whose effective HA area is `areaId`. */
export function entityIdsInHaArea(hass: unknown, areaId: string): string[] {
  const h = hass as HaRegistryHass | null | undefined;
  const entities = h?.entities;
  if (!entities || typeof entities !== "object") return [];
  return Object.keys(entities).filter((id) => entityHaAreaId(hass, id) === areaId);
}

export function emptyConfig(type: string): FloorplanCardConfig {
  return {
    type,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    grid: DEFAULT_GRID,
    walls: [],
    openings: [],
    items: [],
    texts: [],
    furniture: [],
    trackers: [],
    areas: [],
  };
}

/**
 * What a **newly created** card starts as — the config HA's card picker gets
 * back from `getStubConfig`.
 *
 * Deliberately not the same thing as {@link emptyConfig}, which backfills
 * missing keys on *any* config the editor is handed, existing plans included.
 * Anything stated here is stated about new plans only; putting it in
 * `emptyConfig` would apply it to every plan ever drawn, the moment its author
 * next opened the editor.
 *
 * That distinction is the whole point of this function. `overlayScale: plan`
 * is the better way to lay a plan out (issue #179) and so it is what a new
 * plan is made with — but it is written into the config rather than inferred
 * from a missing key, because inference reaches backwards: 1.5.0 changed what
 * an absent `overlayScale` meant and resized the overlay of every plan in the
 * field (issue #192). A new default belongs in new configs.
 */
export function newPlanConfig(): Partial<FloorplanCardConfig> {
  return { overlayScale: "plan", showViewControls: true };
}

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Structural equality for JSON-shaped config data. A missing key and an
 * `undefined` value compare equal, because a YAML round-trip through HA's
 * dialog drops undefined-valued keys.
 */
export function configsEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => configsEqual(v, b[i]));
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) {
    if (!configsEqual(ra[k], rb[k])) return false;
  }
  return true;
}

/** A fresh, empty floor (optionally seeded with walls). */
export function makeFloor(name: string, walls: Wall[] = []): Floor {
  return {
    id: uid("floor"),
    name,
    walls,
    openings: [],
    items: [],
    texts: [],
    furniture: [],
    trackers: [],
    areas: [],
    roofs: [],
    panels: [],
  };
}

/**
 * Backfill any missing element arrays on a floor. Hand-written YAML configs
 * (and configs saved by older card versions, from before an element type
 * existed) routinely omit arrays like `texts` or `trackers`; the render paths
 * map over them directly, so a missing array would crash the card/editor.
 */
function normalizeFloor(f: Floor): Floor {
  return {
    ...f,
    walls: f.walls ?? [],
    openings: f.openings ?? [],
    items: f.items ?? [],
    texts: f.texts ?? [],
    furniture: f.furniture ?? [],
    trackers: f.trackers ?? [],
    areas: f.areas ?? [],
    roofs: f.roofs ?? [],
    panels: f.panels ?? [],
  };
}

/**
 * Extract all roofs for a floor.
 */
export function getFloorRoofs(f: Floor): Roof[] {
  return f.roofs ?? [];
}

/**
 * Determine the vertical storey level (Z index) for a floor.
 * Prioritizes an explicit `level` on the floor, falls back to Home Assistant registry level,
 * and finally defaults to 0-based index among indoor floors.
 */
export function resolveFloorLevel(f: Floor, allFloors: readonly Floor[], hass?: unknown): number {
  if (typeof f.level === "number" && !isNaN(f.level)) {
    return f.level;
  }
  if (f.haFloor !== undefined && f.haFloor !== "") {
    const haFloors = haFloorsOf(hass);
    const haMatch = haFloors.find((h) => h.floor_id === f.haFloor);
    if (haMatch?.level != null) {
      return haMatch.level;
    }
  }
  const indoorFloors = allFloors.filter((fl) => !fl.isOutdoor);
  const idx = indoorFloors.findIndex((fl) => fl.id === f.id);
  if (idx !== -1) return idx;
  return 0;
}

/**
 * Repair missing / duplicated floor ids (issue #66). Hand-reordering floors
 * in YAML is done by cut-and-paste, which routinely drops an `id:` line or
 * pastes the same block twice. A missing id makes every by-id lookup miss
 * (floor switching dead); a duplicated one is worse — the editor patches
 * *every* floor sharing the id, so edits silently land on the wrong floor.
 * Backfill deterministically from the position so the repair is stable
 * across renders and persists on the next editor commit.
 */
function ensureFloorIds(floors: Floor[]): Floor[] {
  const seen = new Set<string>();
  return floors.map((f, i) => {
    let id = f.id || `floor_${i + 1}`;
    while (seen.has(id)) id = `${id}_${i + 1}`;
    seen.add(id);
    return id === f.id ? f : { ...f, id };
  });
}

/**
 * Reorder a floor one step up/down the list (issue #66), or null when the
 * move is a no-op (unknown id, or already at that end).
 */
export function moveFloor(
  floors: readonly Floor[],
  id: string,
  delta: -1 | 1
): Floor[] | null {
  const idx = floors.findIndex((f) => f.id === id);
  const to = idx + delta;
  if (idx < 0 || to < 0 || to >= floors.length) return null;
  const next = [...floors];
  const [f] = next.splice(idx, 1);
  next.splice(to, 0, f!);
  return next;
}

/**
 * Normalize a config into a list of floors. If `floors` is present and
 * non-empty each floor is returned with any missing element arrays
 * backfilled and ids repaired ({@link ensureFloorIds}); otherwise the legacy
 * flat arrays are wrapped into a single floor so old single-floor configs
 * keep rendering unchanged.
 */
export function getFloors(c: FloorplanCardConfig): Floor[] {
  if (c.floors && c.floors.length) return ensureFloorIds(c.floors.map(normalizeFloor));
  return [
    {
      id: "floor_main",
      name: "Floor 1",
      walls: c.walls ?? [],
      openings: c.openings ?? [],
      items: c.items ?? [],
      texts: c.texts ?? [],
      furniture: c.furniture ?? [],
      trackers: c.trackers ?? [],
      areas: c.areas ?? [],
      roofs: c.roofs ?? [],
      panels: c.panels ?? [],
    },
  ];
}

/**
 * A sensor-outage state (`unavailable` or `unknown`): we have no reliable
 * reading, so callers must fail **closed** and, crucially, never let `invert`
 * flip an outage into "open" (matches {@link trackerPresenceDetected}).
 */
export function isSensorOutage(state: unknown): boolean {
  return state === "unavailable" || state === "unknown";
}

/**
 * Resolve a tracker presence gate into a tri-state:
 * - `null` — no presence gate configured for this sensor (caller treats as
 *   "not gated", i.e. always allow the marker).
 * - `true` — entity reports detected (`on`, `open`, `home`, `detected`).
 * - `false` — entity reports clear, or is `unavailable` / `unknown` (fail
 *   closed: hide the marker rather than show a stale position).
 *
 * `invert: true` flips detected ↔ clear for sensors wired with reversed
 * semantics. Unavailable / unknown is **never** inverted — those always
 * mean "we don't know", which always gates the marker off.
 */
export function trackerPresenceDetected(
  states: Record<string, { state: string } | undefined> | undefined,
  presence: TrackerPresence | null | undefined,
): boolean | null {
  if (!presence) return null;
  const raw = states?.[presence.entity]?.state;
  if (raw == null || isSensorOutage(raw)) return false;
  // Common "detected" states across binary_sensor device classes
  // (occupancy/motion/presence/etc.) plus input_boolean's plain on.
  const detected =
    raw === "on" || raw === "open" || raw === "home" || raw === "detected";
  return presence.invert ? !detected : detected;
}

/**
 * Resolve a sensor reading into a 0..1 fraction along its axis, applying
 * `min`/`max` mapping, clamping, and `invert`. Returns `null` when the
 * sensor is missing, the reading isn't a finite number, or the span is
 * zero (mis-configured) — callers fall back to neutral / unknown states.
 */
export function trackerAxisFraction(
  sensor: TrackerSensor | undefined,
  reading: number | null | undefined,
): number | null {
  if (!sensor) return null;
  if (reading == null || !Number.isFinite(reading)) return null;
  const span = sensor.max - sensor.min;
  if (span === 0) return null;
  const f = (reading - sensor.min) / span;
  const clamped = Math.max(0, Math.min(1, f));
  return sensor.invert ? 1 - clamped : clamped;
}
