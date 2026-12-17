import { LitElement, html, css, svg, nothing, type TemplateResult, type PropertyValues } from "lit";
import { customElement, property, state, query } from "lit/decorators.js";
import { PROJECT_PAGES, SELECTION_PAGES, type InspectorPage } from "./editor-navigation";
import { editorWorkspaceStyles } from "./editor-workspace-styles";
import { repeat } from "lit/directives/repeat.js";
import { keyed } from "lit/directives/keyed.js";
import { validateYCoordinates } from "./config-coordinates";
import { floorSwitcherClasses, floorSwitcherStyles } from "./floor-switcher";
import { floorSummaryShown } from "./floor-summary";
import type {
  HomeAssistant,
  FloorplanCardConfig,
  Floor,
  Wall,
  Opening,
  OpeningType,
  FloorItem,
  FloorText,
  Furniture,
  ItemKind,
  ItemReading,
  Tracker,
  TrackerSensor,
  Area,
  AreaPoint,
  HaAreaInfo,
  RectAreaSide,
  StateColorRule,
  OverlayScale,
  PaletteColor,
  Roof,
  FloorInfoPanel,
  FloorInfoPanelMetric,
  VisibilityCondition,
  EditorLayerSetting,
} from "./types";
import { isFurnitureVisible, isItemVisible } from "./furniture-visibility";
import { 
    updateLayerConfigurations,
    normalizeLayerVisibility,
    resolveLayerVisibility,
    layerGroupForId,
    type EditorLayerGroup,
} from "./editor-layers";

const EMPTY_VISIBILITY: VisibilityCondition[] = [];

import {
  resolvePanelAnchor,
  computeLeaderLinePath,
} from "./floor-panels";
import {
  normalizeSymbol,
  symbolCatalog,
  symbolMatches,
  symbolSize,
  type SymbolCatalog,
  type SymbolDef,
} from "./symbols";
import {
  DEFAULT_CUSTOM_PERCENT,
  DEFAULT_GRID,
  DEFAULT_ITEM_SIZE,
  MIN_TOUCH_TARGET,
  DEFAULT_TEXT_SIZE,
  DEFAULT_WIDTH,
  DEFAULT_HEIGHT,
  DEFAULT_RIPPLE_SIZE,
  DEFAULT_RIPPLE_DIRECTION,
  DEFAULT_RIPPLE_WIDTH,
  DEFAULT_TRACKER_DOT_SIZE,
  configsEqual,
  emptyConfig,
  getFloors,
  floorPanels,
  gridPercentToSnap,
  makeFloor,
  haFloorsOf,
  haAreasOf,
  areaNamePatch,
  entityIdsInHaArea,
  areaFiltersEntities,
  moveFloor,
  resolveSnap,
  snapToGridPercent,
  trackerPresenceDetected,
  uid,
  DEFAULT_GLOW_RADIUS,
  MIN_STRIP_LENGTH,
  RECT_AREA_SIDES,
} from "./types";
import {
  WALL_THICKNESS,
  renderOpening,
  renderWallMask,
  imageFitRatio,
  floorImage,
  hassDarkMode,
  editorGlowPaint,
  renderGlow,
  renderStripLine,
  stripFromEnds,
  stripOutline,
  stripRun,
  spotCone,
  conePoints,
  resolveOpeningAmount,
  openingIsActive,
  openingIsPassage,
  openingIsSkylight,
  openingHitSize,
  skylightWidth,
  wallsLightPassesThrough,
  wallsThatBlock,
  isRailing,
  glowClearSpan,
  openingHasTwoLeaves,
  secondLeafOf,
  renderGlowMask,
  floorSwitcherAnchor,
  openingDefaultOpen,
  openingMotion,
  shutterStyleOf,
  shutterAmount,
  shutterActive,
  shutterMarkIcon,
  shutterMarkPoint,
  shutterMarkNormal,
  openingMarkIcon,
  openingMarkPoint,
  openingMarkNormal,
  hasOpeningMark,
  SHUTTER_MARK_PIXEL_OFFSET,
  SHUTTER_MARK_SIZE,
  SHUTTER_MARK_ICON_SIZE,
  hasShutterMark,
  openingDeviceClassPatch,
  renderRipple,
  renderFurniture,
  shownPieces,
  renderTracker,
  renderArea,
  renderAreaBorder,
  renderDeadSpace,
  renderDeadSpaceHatch,
  trackerSensorReading,
  kindFromEntity,
  resolveItemIcon,
  resolveStateColor,
  entityIsActive,
  lightBadgePaint,
  itemIsOffline,
  itemRawValue,
  isRippleEntity,
  badgeContentOf,
  badgePictureOf,
  badgeFillFraction,
  renderBadgeFill,
  editorItemLabel,
  badgeValue,
  badgeReading,
  badgeValueSize,
  itemHiddenWhenInactive,
  resolveIconAnimation,
  itemIconSize,
  itemLabelSize,
  textLabel,
  labelPositionOf,
  itemLabelColor,
  itemReadings,
  itemHasLabel,
  snapToWall,
  collectWatchedEntities,
  hassRenderInputsChanged,
  entityNameText,
  wallStrokeStyle,
  dividerStrokeStyle,
  normalizeOverlayScale,
  normalizeOverlayMinWidth,
  overlayLength,
  wallThickness,
  polygonCentroid,
  pointInPolygon,
} from "./render";
import { autoLabelKey, measureLabelScene, rectToBox, type LabelSide } from "./label-placement";
import { deadSpacesCached } from "./dead-space";
import { applyWallFix, wallFindingsCached, type WallFinding } from "./wall-check";
import { cssColor, cssColorOr, cssNumber, contrastText } from "./css-safe";
import {
  skinStyle,
  skinTokens,
  MAX_SKIN_WALL_WIDTH,
  SKIN_ACCENT,
  SKIN_PAPER,
  SKIN_TEXT,
  SKIN_WALL,
} from "./skins";
import { roomTintPaints, roomTintScheme, roomTintsOf, type RoomTintPaint } from "./room-tints";
import {
  paletteStyle,
  paletteKey,
  paletteEntries,
  paletteRef,
  paletteRefSlug,
  paletteSlug,
  resolvePaletteColor,
  rewritePaletteRefs,
  MAX_PALETTE,
} from "./palette";
import {
  ENDPOINT_SNAP,
  applyDelta,
  areaContainingPoint,
  attachedCorners,
  stripSideOnWall,
  elementsAtPoint,
  cyclePick,
  findElement,
  isLocked,
  movableSelection,
  elementsInRect,
  layoutPointsInPolygon,
  nearestAreaSnapPoint,
  nearestCorner,
  rectAreaSideWallSegments,
  rectAreaSideBoundarySegments,
  rectAreaClamp,
  rectAreaEdgeResize,
  rectAreaHasMinimumSize,
  rectilinearAreaVertexResize,
  isValidRectilinearAreaResize,
  rectAreaVertexResize,
  RECT_AREA_EPSILON,
  rectAreaWallId,
  rectAreaSharedSides,
  rectAreaSideWalls,
  isRectArea,
  isRectilinearArea,
  snapWallEnd,
  type AttachedCorner,
  type OrigPos,
  type Rect,
  type Sel,
  type SelKind,
  rectAreaPoints,
} from "./editor-geometry";
import {
  coupledEdgeResize,
  coupleRectAreaSharedEdges,
} from "./area-push-tools";
import { FrameCoalescer, rafScheduler } from "./frame-coalescer";
import { applyCardConfig, isNewCard, APPLY_NEW_CARD } from "./editor-save";
import type { AreaEntityScope } from "./editor-forms";
import {
  mergeRectAreaSide,
  rectAreaEdgeCursor,
  rectAreaEdgeFraction,
  rectAreaEdgeModifierClass,
  rectAreaEdgeSide,
  splitRectAreaSide,
  toggleRectAreaSide,
} from "./area-tools";
import {
  applyAreaWallSegmentDrag,
  removeAreaWallSegment,
} from "./area-wall-segment-tools";
import { createDebugLogger } from "./debug";
import {
  furnitureChoices,
  furnitureLabel,
  areaForm,
  roofForm,
  areaNameForm,
  diffFormValue,
  floorImageForm,
  furnitureForm,
  isLiveField,
  formSlice,
  actionFieldNames,
  actionYamlPatch,
  itemEntityForm,
  itemIdentityForm,
  itemShowStateForm,
  itemLabelForm,
  itemBadgeForm,
  itemEffectsForm,
  itemBehaviourForm,
  itemHasRipple,
  normalizeFormPatch,
  openingForm,
  projectForm,
  projectDeadSpaceForm,
  projectDisplayForm,
  projectPressForm,
  projectReplayForm,
  projectSkinForm,
  projectRoomTintsForm,
  projectSunForm,
  projectReliefForm,
  textForm,
  trackerForm,
  wallForm,
  itemGroup7aForm,
  type FormField,
  type FormSpec,
} from "./editor-forms";

import {
  TRACE_DEFAULT_OPACITY,
  calibrateTrace,
  fitTrace,
  isPdf,
  loadTraceFile,
  renderPdfPage,
  resizeTraceWidth,
  traceSize,
  traceTransform,
  type Point as TracePoint,
  type TraceTemplate,
} from "./editor-trace";

/**
 * Where the thickness new walls are drawn at is remembered, per browser. It is
 * how you like to draw, not part of any one plan, so it stays out of the
 * config — and survives closing the editor, which is when it used to reset.
 */
const WALL_THICKNESS_KEY = "easy-floorplan:wall-thickness";

function readWallThickness(): number | undefined {
  try {
    const v = Number(localStorage.getItem(WALL_THICKNESS_KEY));
    return v >= 2 && v <= MAX_SKIN_WALL_WIDTH ? v : undefined;
  } catch {
    return undefined;
  }
}

function writeWallThickness(v: number | undefined): void {
  try {
    if (v === undefined) localStorage.removeItem(WALL_THICKNESS_KEY);
    else localStorage.setItem(WALL_THICKNESS_KEY, String(v));
  } catch {
    /* storage blocked (private window, previews) — the session still keeps it */
  }
}

/** How strongly a reference floor shows under the one being drawn. */
const REF_FLOOR_OPACITY = 0.3;

const formLabel = (s: FormField): string => s.label;
const formHelper = (s: FormField): string | undefined => s.helper;

type Tool = "select" | "wall" | "door" | "passage" | "window" | "skylight" | "tracker" | "area" | "roof";
type OverlaySel = { kind: "item" | "text" | "panel"; id: string };

/** Toolbar metadata per tool: mdi icon + label (icons make the modes scannable). */
const TOOL_META: Record<Tool, { icon: string; label: string }> = {
  select: { icon: "mdi:cursor-default", label: "Select" },
  wall: { icon: "mdi:wall", label: "Wall" },
  door: { icon: "mdi:door", label: "Door" },
  // Two jambs and the span between them — which is all a passage is, and the
  // one number it is placed by (issue #309).
  passage: { icon: "mdi:arrow-expand-horizontal", label: "Passage" },
  window: { icon: "mdi:window-closed-variant", label: "Window" },
  // Skylight uses home-roof to distinguish from standard windows.
  skylight: { icon: "mdi:home-roof", label: "Skylight" },
  tracker: { icon: "mdi:crosshairs-gps", label: "Tracker" },
  area: { icon: "mdi:vector-polygon", label: "Room" },
  roof: { icon: "mdi:home-outline", label: "Roof" },
};

const TOOLS: readonly Tool[] = [
  "select",
  "wall",
  "door",
  "passage",
  "window",
  "skylight",
  "tracker",
  "area",
  "roof",
];

/**
 * Where the editor draws the switcher handle before it has been placed.
 *
 * An unplaced switcher sits 8px from the plan's top-right — a screen
 * measurement, which the editor cannot turn into canvas units without knowing
 * the rendered size. This is the same corner said in canvas units instead:
 * close enough to reach for, and the moment it is dragged the stored position
 * is exact. It is only ever a starting grip, never written to the config.
 */
const switcherHandleHome = (w: number, h: number) => ({ x: w * 0.93, y: h * 0.08 });

/**
 * How far the pointer must travel, in canvas units, before a press counts as a
 * drag rather than a click — the jitter a real click or tap produces.
 *
 * Shared by `_applyDrag` and the floor-switcher handle so the two cannot drift:
 * they were the same number written twice, with one of them comparing `<` and
 * the other `<=`, so a move of exactly 4 units was a click for an element and a
 * drag for the switcher.
 */
const DRAG_SLOP = 4;
/** Degrees within which a spot being aimed settles on the nearest 45° (issue #388). */
const SPOT_AIM_SNAP = 4;
/** How far inside the plan's edge a spot's aiming handle stays. */
const SPOT_AIM_INSET = 12;
const AREA_DRAG_HOLD_MS = 200;

/** Icon shown in the Element header per selected element kind. */
const SEL_KIND_ICON: Record<SelKind, string> = {
  wall: "mdi:wall",
  opening: "mdi:door",
  item: "mdi:lightbulb-outline",
  text: "mdi:format-text",
  furniture: "mdi:sofa-outline",
  tracker: "mdi:crosshairs-gps",
  area: "mdi:floor-plan",
  roof: "mdi:home-outline",
  panel: "mdi:card-text-outline",
};

interface Drag {
  /** The element under the pointer (drives snapping); the whole selection moves with it. */
  primary: Sel;
  /** Pointer position (unsnapped, virtual coords) when the drag started. */
  start: { x: number; y: number };
  /** Original positions of every selected element, keyed `${kind}:${id}`. */
  orig: Map<string, OrigPos>;
  /** Set when dragging a single wall endpoint handle. */
  endpoint?: 1 | 2;
  /** Set when dragging a single Area vertex handle (index into its `points`). */
  areaVertex?: number;
  /** Set when dragging a single Area edge handle (index into its edges). */
  areaEdge?: number;
  /** Modifier-drag editing for a rectangular side-wall segment. */
  sideWallSegment?: {
    areaId: string;
    side: RectAreaSide;
    segmentIndex: number;
    mode: "segment" | "start" | "end";
    start: number;
    end: number;
    lastPointer: { x: number; y: number };
    state: "wall" | "divider";
  };
  /** Set when dragging one end of an LED strip device (issue #298). */
  stripEnd?: 1 | 2;
  /** Set when dragging a spot's aiming handle (issue #388). */
  spotAim?: boolean;
  /**
   * Whether this strip drag may choose the lit side — only while the device
   * has none of its own, so a side someone picked is never overridden.
   */
  stripAutoSide?: boolean;
  /**
   * Endpoints of *other* walls that coincide with the dragged wall's
   * corner(s) and stretch along with it (issue #30). Hold Alt to detach and
   * move just the grabbed wall.
   */
  attached?: AttachedCorner[];
  /** Set once the drag actually moved something (history snapshots lazily). */
  moved?: boolean;
  /** The exact history entry this drag pushed, so cancel can remove it by identity. */
  snapshot?: FloorplanCardConfig;
  /** The redo stack as it stood before the drag's history push cleared it. */
  priorFuture?: FloorplanCardConfig[];
  /**
   * The undo stack as it stood before that same push. Restored wholesale on
   * cancel, because the push is `slice(-HISTORY_MAX)`: on a full stack it
   * evicts the oldest entry as well as adding a new one, and dropping the new
   * one by identity leaves the evicted one gone for good.
   */
  priorHistory?: FloorplanCardConfig[];
  /**
   * Set if anything emitted while this drag was live. A drag normally emits
   * nothing until it is released, which is what lets cancel restore the
   * pre-drag config locally; if something did emit, the host has moved on and
   * has to be told to go back.
   */
  emitted?: boolean;
}

/**
 * One drag move, already resolved to canvas coordinates.
 *
 * Resolved where the event arrives rather than where it is applied: a pointer
 * event carries screen coordinates, and turning those into canvas coordinates
 * needs the SVG's CTM, which is live — scrolling the canvas (a plain wheel
 * does exactly that) or zooming changes it. Transforming a frame later would
 * read the *new* CTM against the *old* pointer position and place the element
 * off by the scroll delta.
 */
interface DragMove {
  x: number;
  y: number;
  altKey: boolean;
}

type Marquee = Rect;

/** Elements copied to the in-memory clipboard (not part of the config). */
interface Clipboard {
  walls: Wall[];
  openings: Opening[];
  items: FloorItem[];
  texts: FloorText[];
  furniture: Furniture[];
  trackers: Tracker[];
  areas: Area[];
  roofs?: Roof[];
  panels?: FloorInfoPanel[];
}

/** Snap distance (virtual units) for openings onto walls. */
const WALL_SNAP = 35;
/**
 * How far the pointer may move between clicks and still count as "the same
 * spot" for click-cycling (issue #52), in **screen pixels**.
 *
 * This used to be measured in canvas units, which made the tolerance depend
 * on zoom: on a plan shown at a quarter scale, one canvas unit is a quarter
 * of a pixel, so a couple of pixels of ordinary hand tremor blew past it and
 * silently restarted the cycle — the last candidate in the stack (an Area)
 * was then unreachable in practice (issue #95). Screen space is where the
 * hand actually moves, so the tolerance belongs there.
 */
const PICK_EPS_PX = 8;
const HISTORY_MAX = 60;
/** How long Apply stays on "Saved" before returning to its idle label. */
const APPLY_SAVED_MS = 2000;
/** Angle (degrees) within which a drawn wall is snapped flat to horizontal/vertical. */
const WALL_AXIS_SNAP_DEG = 10;

/**
 * True when the event's composed path sits in a form field / picker — keys
 * typed there belong to the field, not the canvas. ha-form covers all its
 * inner controls — ha-select dropdowns have no native input in the event
 * path, so arrows/Escape/Delete would otherwise reach the canvas.
 */
function isTypingPath(path: EventTarget[]): boolean {
  return path.some((el) => {
    const node = el as HTMLElement;
    const tag = node.tagName?.toLowerCase();
    return (
      tag === "input" ||
      tag === "textarea" ||
      tag === "select" ||
      tag === "ha-form" ||
      tag === "ha-entity-picker" ||
      tag === "ha-icon-picker" ||
      node.isContentEditable === true
    );
  });
}

let editorDebugSeq = 0;
/** Sample every Nth call for the noisy, per-frame area-edge drag labels. */
const EDITOR_DEBUG_SAMPLE_EVERY = 8;
const editorDebug = createDebugLogger("editor", {
  enabled: false,
  maxChars: 1600,
  repeatSummaryEvery: 20,
  labelAllow: [
    "_applyDrag:area-edge-before",
    "_applyDrag:area-edge-after",
    "_applyDrag:area-edge-reject",
    "_toggleRectAreaSide:",
    "_clickRectAreaSide:input",
    "polygon-state:transition",
    "sideWallInfoFor:miss",
  ],
  omitKeys: ["prev", "next", "moving", "coupledAreas", "sideWallLookup", "area", "updated"],
  arrayLengthKeys: ["points"],
  shouldLog: (label) => {
    if (label === "_applyDrag:area-edge-reject" || label === "polygon-state:transition") return true;
    if (label === "_applyDrag:area-edge-before" || label === "_applyDrag:area-edge-after") {
      editorDebugSeq += 1;
      return editorDebugSeq % EDITOR_DEBUG_SAMPLE_EVERY === 0;
    }
    return true;
  },
});

@customElement("easy-floorplan-card-editor")
export class FloorplanCardEditor extends LitElement {
  private static _nextWallMaskId = 0;
  /** Unique mask id so multiple editor instances don't collide. */
  private readonly _wallMaskId = `fp-edit-wall-mask-${FloorplanCardEditor._nextWallMaskId++}`;

  @property({ attribute: false }) public hass?: HomeAssistant;
  /** Entity ids this plan displays; used to skip irrelevant hass updates. */
  private _watchedEntities: Set<string> = new Set();
  @state() private _config!: FloorplanCardConfig;
  @state() private _tool: Tool = "select";
  @state() private _selection: Sel[] = [];
  @state() private _activeFloorId!: string;
  @state() private _draft: { x1: number; y1: number; x2: number; y2: number } | null = null;
  /** While dragging the Tracker tool, the rectangle being drawn (top-left corner + opposite corner). */
  @state() private _draftTracker: { x0: number; y0: number; x1: number; y1: number } | null = null;
  /**
   * While the Area tool is active, the polygon being built up click by click.
   * Closed by clicking back on `points[0]` once at least 3 points are placed.
   */
  @state() private _draftArea: { points: AreaPoint[] } | null = null;
  /** Live cursor position while continuing a polygon draft. */
  @state() private _areaHover: AreaPoint | null = null;
  /** Anchor point for the current Area-tool gesture. */
  @state() private _areaDragStart: { x: number; y: number } | null = null;
  private _areaDragCurrent: AreaPoint | null = null;
  private _areaDragTimer: ReturnType<typeof setTimeout> | null = null;
  /** True once the Area gesture has been held after movement for 200 ms. */
  @state() private _areaDragMoved = false;
  /** When true, walls are drawn freely (no horizontal/vertical or corner gravity). */
  @state() private _freeWalls = false;
  /** Default length applied to a freshly placed door/window. User-editable from the context bar. */
  @state() private _defaultOpeningLength = 60;
  /**
   * Thickness the next wall is drawn at; `undefined` is the default
   * WALL_THICKNESS. Follows the last thickness you set — here in the Wall
   * tool's bar, or on a wall you edited — so a plan drawn at 6 stays at 6.
   */
  @state() private _defaultWallThickness: number | undefined = readWallThickness();
  /**
   * The same, for skylights, and separately — a roof light is not the size of
   * a door. Two numbers because it has two sides, and both are set before
   * placing for the same reason the opening length is: a rectangle you have to
   * place and then resize twice is a rectangle you place in the wrong spot.
   *
   * The default is roughly a velux in a plan drawn at the usual scale, in the
   * portrait proportions {@link SKYLIGHT_WIDTH_RATIO} describes.
   */
  @state() private _defaultSkylightLength = 70;
  @state() private _defaultSkylightWidth = 44;
  @state() private _marquee: Marquee | null = null;
  @state() private _history: FloorplanCardConfig[] = [];
  @state() private _future: FloorplanCardConfig[] = [];
  @state() private _zoom = 1;
  /** Area-edge modifier feedback for Ctrl/Cmd or Shift actions while hovered. */
  @state() private _areaEdgeModifier: "join" | "split" | null = null;
  /** Persistent generated wall segment selected from the room edge. */
  private _selectedWallSegment: { areaId: string; side: RectAreaSide; edgeIndex: number; segmentIndex: number } | null = null;
  /** Floor gear popover (rename / delete floor) visibility. */
  @state() private _floorMenuOpen = false;
  /** "+ Add" popover (device / text / furniture glyphs) visibility. */
  @state() private _addMenuOpen = false;
  /**
   * Search query for the furniture picker (issue #90). Lives beside
   * `_addMenuOpen` and is cleared wherever that is, so reopening the popover
   * always shows the whole library rather than the last thing you looked for.
   */
  @state() private _addQuery = "";
  /** Paste-a-symbol box in the Project panel, and its last validation error. */
  @state() private _symbolDraft = "";
  @state() private _symbolError = "";
  @state() private _paletteError = "";
  /** The switcher's own drag (issue #281); see `_renderSwitcherHandle`. */
  @state() private _switcherDrag?: {
    pointerId: number;
    /** The handle that took capture — the listeners' `currentTarget` is the root. */
    handle: Element;
    moved: boolean;
    /** Where the pointer went down, so a click can be told from a drag. */
    at: { x: number; y: number };
    /** The config before the drag, so a cancel can put it back locally. */
    before: FloorplanCardConfig;
    /** The redo stack the first-movement history push cleared. */
    priorFuture: FloorplanCardConfig[];
    /**
     * The whole undo stack as it stood before the first-movement push, so a
     * cancel can restore it wholesale. Dropping the pushed entry by identity
     * is not enough: that push is `slice(-HISTORY_MAX)`, so on a full stack it
     * also evicts the oldest entry, which no amount of filtering brings back.
     */
    priorHistory?: FloorplanCardConfig[];
  };
  /** Inspector destination: selection by default, or project-wide settings. */
  @state() private _projectOpen = false;
  @state() private _layersOpen = false;
  @state() private _layersPage: "layers" | "options" = "layers";
  /** Layers are editor-session view state, keyed by floor and derived category. */
  @state() private _layerSettings: Record<string, Record<string, EditorLayerSetting>> = {};
  @state() private _layerGroupsOpen: Record<string, boolean> = {};
  private _layerItemKinds?: { floor: Floor; byId: Map<string, ItemKind> };
  @state() private _selectionPage = "properties";
  @state() private _projectPage = "plan";
  /**
   * Behavior's actions as YAML rather than dropdowns (issue #314). One switch
   * for every element, as HA's own is per editor: whoever needs YAML for one
   * badge's tap usually needs it for the next.
   */
  @state() private _actionYaml = false;
  /** Why the last code edit was not applied; cleared by the next good one. */
  @state() private _actionYamlError = "";
  /**
   * `ha-yaml-editor` reads its value once, so the editor is re-keyed when the
   * actions change from outside it (another element, undo) — but not when the
   * change is its own echo, which would throw the cursor away mid-word.
   */
  private _actionYamlSeen = { key: "", json: "", gen: 0 };
  /**
   * Active conditions reference passed to `<ha-card-conditions-editor>`.
   * HA's `<ha-card-conditions-editor>` re-initializes its child condition editors
   * and collapses open `<ha-expansion-panel>` sections whenever its `.conditions`
   * property is assigned a new array reference. We cache the exact array instance
   * emitted by `value-changed` so that after `_updateFurniture` -> `config-changed` ->
   * `setConfig` (which structuredClones), Lit's property dirty-check detects
   * `oldVal === newVal` and avoids re-assigning `.conditions`.
   */
  private _activeConditionsRef?: { id: string; conditions: VisibilityCondition[] };
  @state() private _mobileInspector = false;
  @state() private _previewCollapsed = false;
  @state() private _keyboardOpen = false;
  /**
   * Expanded (fullscreen) editing. HA renders the card config editor in a
   * narrow dialog (~480–560px), which is cramped for a visual canvas editor.
   * When true the `.editor` root is promoted to the top layer so the canvas
   * gets real room and the element/project sections dock beside it.
   */
  @state() private _fullscreen = false;
  /**
   * Apply (issue #198): "saving" while the dashboard write is in flight,
   * "saved" for a moment after, so the click has a visible answer — the card
   * that changed is on another tab, or behind the fullscreen workspace.
   */
  @state() private _applyState: "idle" | "saving" | "saved" = "idle";
  /** Why the last Apply didn't go through, shown beside the button. */
  @state() private _applyError = "";
  private _applyResetTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * The card hasn't been saved yet (issue #429): Apply can only fail then, so
   * it is disabled with the reason as its tooltip. Read from the dialog when
   * the editor connects and on each config it is handed.
   */
  @state() private _cardIsNew = false;
  /**
   * The opening tool whose last click found no wall in reach (issue #428), so
   * the context bar can say so. Cleared by the next placement or tool change.
   */
  @state() private _openingMiss: OpeningType | null = null;

  @query(".editor") private _editorEl?: HTMLElement;
  @query("svg") private _svg?: SVGSVGElement;
  @query(".canvas-wrap") private _canvasWrap?: HTMLElement;
  private _canvasResize?: ResizeObserver;
  /** Measures the stage for `overlayScale: plan`; see `_observeStage`. */
  private _stageResize?: ResizeObserver;
  private _observedStage?: Element;
  @state() private _fitToViewport = true;
  /** Last observed/editor-driven pan; viewport changes can clamp it without user input. */
  private _canvasScroll?: { left: number; top: number; width: number; height: number };
  private _numberDraft?: { form: HTMLElement; name: string; value: unknown };

  private _drag: Drag | null = null;
  /**
   * Drag moves are applied once per animation frame. A pointer reports faster
   * than the browser renders, and applying every raw move only queues work the
   * frame cannot finish, so the element falls further behind the longer the
   * drag lasts.
   */
  private _dragMoves = new FrameCoalescer<DragMove>(rafScheduler, (move) => {
    if (this._drag) this._applyDrag(move);
  });
  /**
   * The switcher drag's moves, coalesced to one a frame (issue #281).
   *
   * Same reason as `_dragMoves` above: a pointer reports faster than the
   * browser paints, and `_config` is reactive — applying every raw move
   * re-renders the whole editor per event and leaves the handle further behind
   * the cursor the longer the drag runs.
   */
  private _switcherMoves = new FrameCoalescer<{ x: number; y: number }>(rafScheduler, (at) => {
    if (!this._switcherDrag) return;
    // Only the anchor moves. Unlike every other drag this one cannot change
    // which entities the card watches — `floorSwitcher` binds
    // nothing — so there is no `collectWatchedEntities` here: rescanning the
    // whole config per frame to arrive at the same set is work for nothing.
    this._config = {
      ...this._config,
      floorSwitcher: { ...this._config.floorSwitcher, x: at.x, y: at.y },
    };
  });
  /** A drag changed the config and the host has not been told yet. */
  private _dragDirty = false;
  /**
   * Where the last plain selection click landed, for click-cycling through
   * overlapping elements (issue #52). Cleared whenever the pointer lands
   * somewhere else, so cycling only happens on repeat clicks in one spot.
   */
  private _pickAnchor: { clientX: number; clientY: number } | null = null;
  /**
   * Hide the canvas name labels while editing (issue #52). Editor view state
   * only — never written to the config, so it can't change what the live card
   * shows. A dense plan is much easier to aim at without them.
   */
  @state() private _hideLabels = false;
  /**
   * Which plan-check finding the notice under the canvas is showing (issue
   * #403). Editor view state only, clamped to however many there are now.
   */
  @state() private _wallCheckIndex = 0;
  /**
   * Trace templates, by floor id — a PDF or image of an existing plan under
   * the canvas to draw over. Editor view state only, like `_hideLabels`:
   * never written to the config, so the card never sees it and it is gone
   * once the editor closes.
   */
  @state() private _traces: ReadonlyMap<string, TraceTemplate> = new Map();
  /** A canvas gesture that belongs to the template rather than the plan. */
  @state() private _traceMode: "move" | "calibrate" | null = null;
  /** Calibration so far: the points picked, and the length typed for them. */
  @state() private _traceCalib: { a?: TracePoint; b?: TracePoint; distance: number } = {
    // A door: the editor's default opening, so the likeliest thing to click.
    distance: 60,
  };
  /**
   * Reference floor per floor id: another floor's walls shown faintly under
   * this one (and snapped to), so an upper storey can be traced over the one
   * below. Editor view state, never saved — like the trace template.
   */
  @state() private _refFloors: ReadonlyMap<string, { floorId: string; opacity: number }> =
    new Map();
  private _traceLoads = new Map<string, symbol>();
  @state() private _traceBusy = false;
  @state() private _traceError = "";
  /** Move mode's drag: where it started and where the template was then. */
  private _traceDrag: { pointerId: number; start: TracePoint; x0: number; y0: number } | null =
    null;
  /**
   * `labelPosition: auto` on the canvas: the side each auto label was given
   * here. The editor runs the card's own chooser over its own canvas
   * (label-placement.ts) rather than asking the card, so it is an
   * approximation of the card's choice, not a copy of it: the canvas draws no
   * room names, it is never rotated or projected, label-only devices keep a
   * ghost badge, and a device with no card label is measured by its dim
   * stand-in. On a plain 2D plan it lands on the same side.
   */
  private _autoSides = new Map<string, LabelSide>();
  /** Badge pictures that failed to load, by URL — the card's rule (issue #420). */
  private _failedPictures = new Set<string>();
  private _autoLabelSig: string[] = [];
  private _autoLayoutKey?: string;
  private _autoLayoutConfig?: unknown;
  private _autoLayoutSerial = 0;
  /** Live touch points on the canvas wrap, for pinch-zoom (issue #38). */
  private _pinchPts = new Map<number, { x: number; y: number }>();
  /** Pinch baseline: finger distance, zoom, and centroid (content coords) at pinch start. */
  private _pinch: { d0: number; z0: number; cx: number; cy: number } | null = null;
  /** Pointer driving the current gesture; others are ignored while it's active. */
  private _gesturePointer: number | null = null;
  /** True when the active marquee should add to (rather than replace) the selection. */
  private _marqueeAdd = false;
  private _clipboard: Clipboard | null = null;
  private _onKeyDown = (ev: KeyboardEvent) => this._handleKeyDown(ev);
  private _onKeyUp = (ev: KeyboardEvent) => {
    this._areaEdgeModifier = ev.shiftKey ? "join" : ev.ctrlKey || ev.metaKey ? "split" : null;
  };
  private _onHostKeyDown = (ev: KeyboardEvent) => {
    // Bubble-phase backstop for Escape typed in a form field while fullscreen.
    // The capture listener above lets those through so an open picker/select
    // overlay can close itself and absorb the key; one that bubbles this far
    // was declined by every overlay, and the host sits below HA's dialog in
    // the bubble path — contain it here or the dialog closes underneath the
    // top-layer workspace (and a dirty config pops an invisible confirm
    // behind it). Park focus on the canvas (not a bare blur, which would
    // strand focus on `body`) so the next Escape runs the normal cascade.
    if (ev.key !== "Escape" || !this._fullscreen) return;
    if (!isTypingPath(ev.composedPath())) return;
    ev.preventDefault();
    ev.stopPropagation();
    this._canvasWrap?.focus({ preventScroll: true });
  };
  private _onFocusIn = (ev: FocusEvent) => {
    // While the fullscreen popover is up, anything that pulls focus outside the
    // editor (Tab past the last control, a dialog opening above) lands on UI
    // hidden behind the top layer. Collapse instead of leaving the user blind.
    if (this._fullscreen && !ev.composedPath().includes(this)) this._fullscreen = false;
    this._syncVisualViewport();
  };

  /** Keep the expanded editor above a phone keyboard, including HA's shadow inputs. */
  private _syncVisualViewport = (): void => {
    const viewport = window.visualViewport;
    // Page zoom must retain its normal panning behavior.
    const height = viewport?.scale === 1 ? viewport.height : window.innerHeight;
    const top = viewport?.scale === 1 ? viewport.offsetTop : 0;
    this.style.setProperty("--editor-viewport-height", `${height}px`);
    this.style.setProperty("--editor-viewport-top", `${top}px`);
    let active = this.shadowRoot?.activeElement ?? null;
    const path: EventTarget[] = [];
    while (active) {
      path.push(active);
      active = active.shadowRoot?.activeElement ?? null;
    }
    this._keyboardOpen = window.innerHeight - height > 120 && isTypingPath(path);
  };

  public connectedCallback(): void {
    super.connectedCallback();
    this._cardIsNew = isNewCard(this);
    if (this._canvasWrap) this._canvasResize?.observe(this._canvasWrap);
    // Capture phase so HA's dialog can't swallow the arrow keys before we see them.
    window.addEventListener("keydown", this._onKeyDown, true);
    window.addEventListener("keyup", this._onKeyUp, true);
    // Bubble phase on the host: fires only after the editor's own form
    // overlays had their chance to absorb the key (see _onHostKeyDown).
    this.addEventListener("keydown", this._onHostKeyDown);
    window.addEventListener("focusin", this._onFocusIn);
    window.visualViewport?.addEventListener("resize", this._syncVisualViewport);
    window.visualViewport?.addEventListener("scroll", this._syncVisualViewport);
    window.addEventListener("resize", this._syncVisualViewport);
    this._syncVisualViewport();
    // The floor-switcher drag owns its pointer here rather than on the handle
    // (issue #281). Capture is best-effort — `_capturePointer` swallows the
    // failure — and without it every event lands on whatever the cursor is
    // over: the SVG, an item badge, a text label, each with handlers of its
    // own that know nothing about this drag and clear `_gesturePointer` on
    // release, stranding the handle. Patching the targets one at a time
    // misses the next one. The shadow root is an ancestor of all of them, and
    // in the capture phase it sees each event before any target does, so the
    // drag is finished the same way whichever element the pointer is over.
    const root = this.renderRoot as EventTarget;
    root.addEventListener("pointermove", this._onSwitcherMove as EventListener, true);
    root.addEventListener("pointerup", this._onSwitcherUp as EventListener, true);
    root.addEventListener("pointercancel", this._onSwitcherCancel as EventListener, true);
  }

  public disconnectedCallback(): void {
    this._numberDraft = undefined;
    this._activeConditionsRef = undefined;
    this._canvasResize?.disconnect();
    this._stageResize?.disconnect();
    this._observedStage = undefined;
    window.removeEventListener("keydown", this._onKeyDown, true);
    window.removeEventListener("keyup", this._onKeyUp, true);
    this.removeEventListener("keydown", this._onHostKeyDown);
    window.removeEventListener("focusin", this._onFocusIn);
    window.visualViewport?.removeEventListener("resize", this._syncVisualViewport);
    window.visualViewport?.removeEventListener("scroll", this._syncVisualViewport);
    window.removeEventListener("resize", this._syncVisualViewport);
    const root = this.renderRoot as EventTarget;
    root.removeEventListener("pointermove", this._onSwitcherMove as EventListener, true);
    root.removeEventListener("pointerup", this._onSwitcherUp as EventListener, true);
    root.removeEventListener("pointercancel", this._onSwitcherCancel as EventListener, true);
    if (this._applyResetTimer !== null) clearTimeout(this._applyResetTimer);
    // The area-drag timer is outside the main drag loop and can outlive the
    // element if the editor is torn down mid-hold. Clear it here so a
    // detached editor cannot keep mutating stale draft state after reconnect.
    this._clearAreaDragTimer();
    this._areaDragStart = null;
    this._areaDragCurrent = null;
    this._areaDragMoved = false;
    // HA's dialog reparents the editor, so this can land mid-drag. Removal
    // takes the pointer capture with it, so the gesture is over either way:
    // hand the host what the drag accumulated (_config is otherwise its only
    // copy of the edit, and a save sees only what config-changed delivered),
    // then end the gesture. Dropping the queued move rather than settling it
    // commits the position the canvas last actually drew — settling would be
    // safe too, now that a queued move carries no DOM dependency, but it would
    // commit a position that was never rendered. Clearing _gesturePointer is
    // not optional: it gates every new gesture, and the pointer it belongs to
    // can no longer report.
    this._dragMoves.cancel();
    this._flushDrag();
    this._drag = null;
    this._traceDrag = null;
    // Same reasoning for the switcher (issue #281): removal takes the capture
    // with it, so the gesture is over either way. `_config` is the host's only
    // copy of where it was dropped, so hand that over rather than rolling back
    // — a reparent mid-drag should not silently undo the move.
    // Settled, not dropped — the opposite of the element drag above, for a
    // reason specific to this one. `moved` is set the instant the pointer
    // passes the slop, before any frame has run, so a drag torn down between
    // those two moments would otherwise emit the *pre-drag* config as if it
    // were the result: a config-changed that says nothing changed. The queued
    // value is a plain point with no DOM dependency, so settling it is safe
    // and means `moved` always corresponds to a real position.
    this._switcherMoves.settle();
    if (this._switcherDrag?.moved) this._emit(this._config);
    this._switcherDrag = undefined;
    this._gesturePointer = null;
    this._resetPinch();
    super.disconnectedCallback();
  }

  public setConfig(config: FloorplanCardConfig): void {
    validateYCoordinates(config);
    if (this.isConnected) this._cardIsNew = isNewCard(this);
    const base = { ...emptyConfig(config.type || "custom:easy-floorplan-card"), ...config };
    // Normalize to the floors model (migrating legacy single-floor configs) and
    // clear the legacy flat arrays so `floors` is the single source of truth.
    const floors = getFloors(base).map((f) => structuredClone(f));
    const editorSettings = {
      ...base.editor,
      layers_options: {
        ...base.editor?.layers_options,
        visibility: normalizeLayerVisibility(base.editor?.layers_options?.visibility),
      },
    };
    this._config = {
      ...base,
      editor: editorSettings,
      floors,
      walls: [],
      openings: [],
      items: [],
      texts: [],
      furniture: [],
      trackers: [],
    };
    this._layerSettings = Object.fromEntries(
      Object.entries(this._config.editor?.layers ?? {}).map(([floorId, layers]) => [floorId, { ...layers }])
    );
    this._logPolygonStateIfChanged("setConfig", this._config);
    if (!this._activeFloorId || !floors.some((f) => f.id === this._activeFloorId)) {
      this._activeFloorId =
        base.defaultFloor && floors.some((f) => f.id === base.defaultFloor)
          ? base.defaultFloor
          : floors[0].id;
    }
    const activeFloor = floors.find((f) => f.id === this._activeFloorId) ?? floors[0];
    this._selection = this._selection.filter((sel) => findElement(activeFloor, sel) && this._layerSelectable(sel, activeFloor));
    // A setConfig that isn't the echo of our own emission is an external change
    // (YAML-tab edit, a different card loaded into the dialog): stale undo/redo
    // snapshots would silently revert it, so drop them.
    //
    // The identity check is the fast path and not the guarantee: HA hands our
    // own object straight back, but anything patching the editor between the
    // two can replace it with a copy. card-mod deep-clones every config on its
    // way in, so with it installed this comparison is always the deep one --
    // which is why `_lastEmitted` has to be a snapshot nobody else holds.
    if (this._lastEmitted && config !== this._lastEmitted && !configsEqual(config, this._lastEmitted)) {
      this._history = [];
      this._future = [];
      this._liveEditKey = null;
      this._activeConditionsRef = undefined;
    }
    this._watchedEntities = collectWatchedEntities(this._config);
  }

  /**
   * HA replaces `hass` on every state change in the instance; the editor's
   * render is expensive (full SVG + panels). Skip ticks that can't change
   * anything we draw. Entity pickers keep the `hass` they last rendered with —
   * acceptable, the registry data they browse changes rarely.
   */
  protected shouldUpdate(changed: PropertyValues): boolean {
    if (!(changed.size === 1 && changed.has("hass"))) return true;
    const prev = changed.get("hass") as HomeAssistant | undefined;
    if (!prev || !this.hass) return true;
    // The HA-floor link select reads the floor registry.
    const floorsOf = (h: HomeAssistant) => (h as { floors?: unknown }).floors;
    if (floorsOf(prev) !== floorsOf(this.hass)) return true;
    // The canvas image follows light/dark mode (issue #366).
    if (hassDarkMode(prev) !== hassDarkMode(this.hass)) return true;
    return hassRenderInputsChanged(prev, this.hass, this._watchedEntities);
  }

  // ---- active floor access -----------------------------------------------

  /**
   * Place the canvas's `labelPosition: auto` labels, as the card does (see its
   * `_syncAutoLabels`): only when the config, floor, zoom or a label's length
   * changed, reads first and one more render if a side moved.
   */
  private _syncAutoLabels(): void {
    if (this._hideLabels || !this._autoLabelSig.length || !this._config) return;
    if (this._config !== this._autoLayoutConfig) {
      this._autoLayoutConfig = this._config;
      this._autoLayoutSerial++;
    }
    const key = `${this._autoLayoutSerial}|${this._activeFloorId}|${this._zoom}|${this._autoLabelSig.join(",")}`;
    if (key === this._autoLayoutKey) return;
    const stage = this.renderRoot.querySelector<HTMLElement>(".stage");
    const overlay = stage?.querySelector<HTMLElement>(":scope > .items");
    if (!stage || !overlay) return;
    const r = overlay.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    this._autoLayoutKey = key;
    const c = this._config;
    const floor = this._floor();
    const sx = r.width / cssNumber(c.width, DEFAULT_WIDTH);
    const sy = r.height / cssNumber(c.height, DEFAULT_HEIGHT);
    const generated = floor.areas.flatMap((a) => rectAreaSideWalls(a.id, a.points, a.sideWalls ?? {}));
    const walls = [...floor.walls, ...generated].map((w) => ({
      x1: r.left + w.x1 * sx,
      y1: r.top + w.y1 * sy,
      x2: r.left + w.x2 * sx,
      y2: r.top + w.y2 * sy,
      half: (wallThickness(w.thickness) * sx) / 2,
    }));
    const sides = measureLabelScene({
      items: [...overlay.querySelectorAll<HTMLElement>(":scope > .edit-item")],
      autoKey: (el) => el.dataset.labelAuto,
      solid: (el) => el.querySelector(":scope > .badge, :scope > .stack .badge"),
      label: (el) => el.querySelector<HTMLElement>(":scope > .ilabel"),
      current: this._autoSides,
      marks: [...overlay.querySelectorAll(":scope > .shutter-mark")],
      names: [...overlay.querySelectorAll(":scope > .edit-text")],
      openings: [...stage.querySelectorAll("svg .fp-opening:not(.fp-opening-skylight)")],
      walls,
      bounds: rectToBox(stage.getBoundingClientRect()),
      scalePlan: stage.classList.contains("scale-plan"),
    });
    // Forget the sides of labels no longer on the canvas.
    for (const k of [...this._autoSides.keys()]) if (!sides.has(k)) this._autoSides.delete(k);
    let changed = false;
    for (const [k, side] of sides) {
      if (this._autoSides.get(k) !== side) {
        this._autoSides.set(k, side);
        changed = true;
      }
    }
    if (changed) this.requestUpdate();
  }

  private _floor(): Floor {
    const floors = this._config.floors ?? [];
    return floors.find((f) => f.id === this._activeFloorId) ?? floors[0];
  }

  // ### Editor Layers Panel Backend (#475) {
  /** Cursor override class for locked canvas elements, including SVG hit groups. */
  private _lockedCursorClass(kind: Sel["kind"], id: string, locked?: boolean): string {
    const layer = this._layerId(kind, id);
    // Hidden layers remain rendered at ghost opacity, so their geometry can
    // still sit under the pointer. Give them the same non-move cursor as a
    // layer lock; pointer selection and drag handlers also reject them via
    // _layerSelectable.
    if (!this._layerVisible(kind, id) || this._layerLocked(layer)) return "layer-locked-cursor";
    return locked ? "item-locked-cursor" : "";
  }
  private _layerId(kind: Sel["kind"], id?: string, floor = this._floor()): string {
    if (kind === "item" && id) {
      if (this._layerItemKinds?.floor !== floor) this._layerItemKinds = { floor, byId: new Map(floor.items.map((item) => [item.id, item.kind])) };
      return `device:${this._layerItemKinds.byId.get(id) ?? "generic"}`;
    }
    return ({ wall: "walls", opening: "openings", furniture: "furniture", area: "areas", text: "labels", tracker: "trackers", roof: "roofs", panel: "panels" } as Record<string, string>)[kind] ?? kind;
  }

  private _layerSetting(layer: string, floorId = this._floor().id): { visible: boolean; locked: boolean } {
    const value = this._layerSettings[floorId]?.[layer];
    return { visible: value?.visible !== false, locked: value?.locked === true };
  }

  private _layerPolicy(layer: string, floorId = this._floor().id) {
    const setting = this._layerSetting(layer, floorId);
    const group = layerGroupForId(layer);
    const configured = this._config.editor?.layers_options?.visibility?.[group];
    const groupSetting = this._layerSetting(group, floorId);
    return resolveLayerVisibility(configured, groupSetting.visible, setting.visible);
  }
  private _layerLocked(layer: string, floorId = this._floor().id): boolean {
    return this._layerSetting(layer, floorId).locked || this._layerSetting(layerGroupForId(layer), floorId).locked;
  }
  private _layerVisible(kind: Sel["kind"], id?: string): boolean {
    return this._layerPolicy(this._layerId(kind, id)).interactive;
  }
  private _layerRendered(kind: Sel["kind"], id?: string): boolean {
    return this._layerPolicy(this._layerId(kind, id)).rendered;
  }
  private _layerOpacity(kind: Sel["kind"], id?: string): number {
    return this._layerPolicy(this._layerId(kind, id)).opacity;
  }
  private _layerOpacityAttribute(kind: Sel["kind"], id?: string) {
    const opacity = this._layerOpacity(kind, id);
    return opacity === 1 ? nothing : opacity;
  }
  private _layerOpacityStyle(kind: Sel["kind"], id?: string): string {
    const opacity = this._layerOpacity(kind, id);
    return opacity === 1 ? "" : `opacity:${opacity};`;
  }
  private _layerSelectable(sel: Sel, floor = this._floor()): boolean {
    const layer = this._layerId(sel.kind, sel.id, floor);
    return this._layerPolicy(layer, floor.id).interactive && !this._layerLocked(layer, floor.id);
  }

  private _layerGroups(): { id: string; title: string; layers: { id: string; title: string; count: number }[] }[] {
    const f = this._floor();
    const groups = [
      { id: "structure", title: "Structure", layers: [
        { id: "walls", title: "Walls", count: f.walls.length + this._roomWallSegments(f).length },
        { id: "openings", title: "Openings", count: f.openings.length },
        { id: "roofs", title: "Roofs", count: (f.roofs ?? []).length },
        { id: "areas", title: "Areas", count: (f.areas ?? []).length },
      ] },
      { id: "devices", title: "Devices", layers: [...new Set(f.items.map((x) => x.kind))].sort().map((kind) => ({ id: `device:${kind}`, title: kind.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()), count: f.items.filter((x) => x.kind === kind).length })) },
      { id: "objects", title: "Objects", layers: [
        { id: "furniture", title: "Furniture", count: f.furniture.length },
        { id: "trackers", title: "Trackers", count: (f.trackers ?? []).length },
      ] },
      { id: "annotations", title: "Annotations", layers: [
        { id: "labels", title: "Labels / Text", count: f.texts.length },
        { id: "panels", title: "Info panels", count: floorPanels(f).length },
      ] },
    ];
    return groups.map((g) => ({ ...g, layers: g.layers.filter((l) => l.count > 0) })).filter((g) => g.layers.length > 0);
  }

  private _setLayerState(
    layerIds: string[],
    propertyName: "visible" | "locked",
    value: boolean,
    groupId?: EditorLayerGroup,
  ): void {
    const floorId = this._floor().id;
    const groups = this._layerGroups();
    const existingLayerIds = [...groups.map((group) => group.id), ...groups.flatMap((group) => group.layers.map((layer) => layer.id))];
    const cleanedLayers = updateLayerConfigurations(
      this._layerSettings, floorId, layerIds, existingLayerIds, propertyName, value,
    );
    this._layerSettings = cleanedLayers ?? {};
    // Parent controls keep their own per-floor state. Their effective state is
    // applied to children at render/selection time without changing children.
    if ((propertyName === "visible" && !value) || (propertyName === "locked" && value))
      this._selection = this._selection.filter((sel) => {
        const layer = this._layerId(sel.kind, sel.id);
        return !layerIds.includes(layer) && !(groupId && layerGroupForId(layer) === groupId);
      });
    // Layers updates are saved to the configuration but excluded from undo history.
    const editor = { ...this._config.editor };
    if (this._config.editor?.layers_options) editor.layers_options = this._config.editor.layers_options;
    if (cleanedLayers) editor.layers = cleanedLayers;
    else delete editor.layers;
    this._commit({ ...this._config, editor }, false);
  }

  private _renderLayersPanel(): TemplateResult {
    const groups = this._layerGroups();
    const settings = normalizeLayerVisibility(this._config.editor?.layers_options?.visibility);
    const pages = ["layers", "options"] as const;
    const activePage = this._layersPage;
    const stopLayerTabKey = (event: KeyboardEvent) => {
      // Keep keys on the child tablist out of editor shortcuts. Native button
      // Enter/Space activation remains intact; arrows/Home/End are handled here.
      event.stopPropagation();
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const active = pages.indexOf(this._layersPage);
      const next = event.key === "Home" ? 0 : event.key === "End" ? pages.length - 1
        : (active + (event.key === "ArrowRight" ? 1 : pages.length - 1)) % pages.length;
      this._layersPage = pages[next];
      void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLButtonElement>(`#layers-page-${pages[next]}`)?.focus());
    };
    const updateVisibility = (group: string, patch: { opacity?: number; exclude?: boolean }) => {
      const current = normalizeLayerVisibility(this._config.editor?.layers_options?.visibility);
      const editor = {
        ...this._config.editor,
        layers_options: {
          ...this._config.editor?.layers_options,
          visibility: {
            ...current,
            [group]: { ...current[group], ...patch },
          },
        },
      };
      this._commit({ ...this._config, editor }, false);
    };
    const toggleButton = (title: string, icon: string, active: boolean, mixed: boolean, action: () => void, iconOpacity = 1) => html`<button class="layer-control" title=${title} aria-label=${title} aria-pressed=${mixed ? "mixed" : String(active)} @click=${action}><ha-icon icon=${icon} style=${`opacity: ${iconOpacity}`}></ha-icon></button>`;
    return html`<section class="layers-panel" aria-label="Layers">
      <div class="layers-child-tabs" role="tablist" aria-label="Layers panel" @keydown=${stopLayerTabKey} @click=${(event: Event) => event.stopPropagation()}>
        ${pages.map((page) => html`<button id=${`layers-page-${page}`} role="tab" aria-selected=${activePage === page}
          aria-controls=${`layers-page-panel-${page}`} tabindex=${activePage === page ? 0 : -1}
          @click=${() => this._layersPage = page}>${page === "layers" ? "Layers" : "Options"}</button>`)}
      </div>
      <div id="layers-page-panel-layers" role="tabpanel" aria-labelledby="layers-page-layers" ?hidden=${activePage !== "layers"}>
      <h3>Layers & Groups</h3>
      ${groups.length ? html`<p class="layer-groups-help">Control layer and group visibility and lock. Group settings override child layers.</p>` : nothing}
      ${groups.map((group) => {
        const groupState = this._layerSetting(group.id);
        const visible = groupState.visible;
        const locked = groupState.locked;
        const excluded = this._config.editor?.layers_options?.visibility?.[group.id]?.exclude === true;
        const expanded = this._layerGroupsOpen[group.id] !== false;
        return html`<div class="layer-group">
        <div class="layer-group-heading">
            <button class="layer-group-name" aria-expanded=${expanded} @click=${() => this._layerGroupsOpen = { ...this._layerGroupsOpen, [group.id]: !expanded }}>
            <ha-icon icon=${expanded ? "mdi:chevron-down" : "mdi:chevron-right"}></ha-icon>${group.title}
            </button>
            ${toggleButton(
            `Show/hide all ${group.title}`,
            visible ? excluded ? "mdi:eye-plus" : "mdi:eye" : excluded ? "mdi:eye-remove-outline" : "mdi:eye-off-outline",
            visible, false,
            () => this._setLayerState([group.id], "visible", !visible, group.id as EditorLayerGroup)
            )}
            ${toggleButton(
            `Lock/unlock all ${group.title}`,
            locked ? "mdi:lock" : "mdi:lock-open-variant-outline",
            locked, false,
            () => this._setLayerState([group.id], "locked", !locked, group.id as EditorLayerGroup)
            )}
        </div>
        ${expanded ? group.layers.map((layer) => {
            const state = this._layerSetting(layer.id);
            return html`<div class="layer-row">
            <span class="layer-name">${layer.title}<small>${layer.count}</small></span>
            ${toggleButton(
                `${state.visible ? "Hide" : "Show"} ${layer.title}`,
                state.visible ? excluded ? "mdi:eye-plus" : "mdi:eye" : excluded ? "mdi:eye-remove-outline" : "mdi:eye-off-outline",
                state.visible, false,
                () => this._setLayerState([layer.id], "visible", !state.visible),
                visible ? 1 : 0.5
            )}
            ${toggleButton(
                `${state.locked ? "Unlock" : "Lock"} ${layer.title} selection`,
                state.locked ? "mdi:lock" : "mdi:lock-open-variant-outline",
                state.locked, false,
                () => this._setLayerState([layer.id], "locked", !state.locked),
                locked ? 0.5 : 1
            )}
            </div>`;
        }) : nothing}
        </div>`;
      })}
      ${groups.length ? html`<div class="layer-legend">
        <div class="layer-legend-item">
          <ha-icon icon="mdi:eye-off-outline"></ha-icon>
          <span>Layer is hidden.</span>
        </div>
        <div class="layer-legend-item">
          <ha-icon icon="mdi:eye-remove-outline"></ha-icon>
          <span>Layer is excluded from the floor plan.</span>
        </div>
        <div class="layer-legend-item">
          <ha-icon icon="mdi:lock"></ha-icon>
          <span>Element selection is locked.</span>
        </div>
      </div>` : nothing}
      ${groups.length ? nothing : html`<section class="edit-area">
          <div class="inspector-empty">
            <ha-icon icon="mdi:layers-plus"></ha-icon>
            <strong>No elements on this floor</strong>
            <p>Add a wall, room or object to edit layer options.</p>
          </div>
        </section>
      `}
      </div>
      <div id="layers-page-panel-options" role="tabpanel" aria-labelledby="layers-page-options" ?hidden=${activePage !== "options"}>
        <h3>Layer Visibility Options</h3>
        <p class="layer-options-help">Opacity controls visual transparency. At 0%, a layer remains part of the scene and can still affect other elements (e.g., cast light). Exclude removes it floorplan and prevents its effects when hidden.</p>
        <div class="layer-options-list">
          ${([ ["structure", "Structure"], ["devices", "Devices"], ["objects", "Objects"], ["annotations", "Annotations"] ] as const).map(([id, title]) => {
            const setting = settings[id];
            const opacity = Math.round(setting.opacity * 100);
            return html`<section class="layer-option" aria-label=${title}>
              <div class="layer-option-heading"><label for=${`layer-opacity-${id}`}>${title}</label></div>
              <div class="layer-opacity-row">
                <ha-slider
                id=${`layer-opacity-${id}`}
                min="0"
                max="100"
                step="1"
                .value=${opacity}
                aria-label=${`${title} opacity`}
                title="Visual transparency while the category is hidden"
                @change=${(event: Event) => updateVisibility(id, {
                    opacity: Number((event.target as HTMLInputElement).value) / 100
                })}
                ></ha-slider>
                <span class="layer-opacity-value">${Math.round(opacity)}%</span>
              </div>
              <div class="layer-exclude-row"><span title="Opacity 0% remains in the scene. Exclude removes hidden content from rendering and scene effects.">Exclude from floorplan when hidden</span>
              <ha-switch
                .checked=${setting.exclude}
                aria-label=${`Exclude ${title} from rendering when hidden`}
                title="Exclude hidden content from rendering and scene effects"
                @change=${(ev: Event) => updateVisibility(id, {
                    exclude: (ev.target as HTMLInputElement).checked
                })}
              ></ha-switch>
              </div>
            </section>`;
          })}
        </div>
        <p class="layer-options-help">Layer visibility and lock settings apply only in Editor Mode and do not affect the published floor plan.</p>
      </div>
    </section>`;
  }
  // ### } < Editor Layers Panel Backend (#475)

  /**
   * The shipped symbol library with this config's own `symbols:` merged over
   * it (issue #90). Memoized on the config's identity inside `symbolCatalog`,
   * so calling it per cell in the picker costs one lookup.
   */
  private _symbols(): SymbolCatalog {
    return symbolCatalog(this._config.symbols);
  }

  /** Discrete change to the active floor's elements (snapshots for undo). */
  private _commitFloor(partial: Partial<Floor>): void {
    this._commit({ ...this._config, floors: this._patchFloors(partial) });
  }

  /** Live change to the active floor's elements (no history snapshot — for dragging). */
  private _emitFloor(partial: Partial<Floor>): void {
    const config = { ...this._config, floors: this._patchFloors(partial) };
    // A drag owns the config until pointerup. Emitting per move asks HA to
    // re-render whatever card is being edited — for a stack, every child of it
    // — and to echo the config back through setConfig, which stalls the gesture
    // far longer than a frame. The canvas still follows the pointer: _config is
    // @state, so assigning it repaints the editor without involving the host.
    if (this._drag) {
      this._logPolygonStateIfChanged("_emitFloor:drag", config);
      this._config = config;
      this._watchedEntities = collectWatchedEntities(config);
      this._dragDirty = true;
      return;
    }
    this._emit(config);
  }

  /** Hand the host what a drag accumulated — once, on release. */
  private _flushDrag(): void {
    if (!this._dragDirty) return;
    this._dragDirty = false;
    this._emit(this._config);
  }

  private _patchFloors(partial: Partial<Floor>): Floor[] {
    const floors = this._config.floors ?? [];
    // Patch the floor actually being shown. Fall back to the first floor when
    // `_activeFloorId` is stale (matching `_floor()`), so edits are never
    // silently dropped onto a non-existent floor id.
    const active = floors.find((f) => f.id === this._activeFloorId) ?? floors[0];
    return floors.map((f) => (active && f.id === active.id ? { ...f, ...partial } : f));
  }

  protected firstUpdated(): void {
    void this._ensureHaComponents();
    if (this._canvasWrap && typeof ResizeObserver !== "undefined") {
      this._canvasResize = new ResizeObserver(() => {
        // The phone inspector is a close-up of the object being edited.
        // Preserve its drawing scale and pan to it; fitting the whole floor
        // into this shallow preview makes the edited object a tiny thumbnail.
        const side = this.renderRoot.querySelector<HTMLElement>(".side");
        const selectionPreview = this._mobileInspector && !this._projectOpen && !this._layersOpen && this._primary()
          && side && this._canvasWrap && side.getBoundingClientRect().top >= this._canvasWrap.getBoundingClientRect().bottom;
        if (this._fitToViewport && this._gesturePointer === null && !selectionPreview) this._fitView();
        // The canvas changed size: auto labels measure again.
        this._autoLayoutKey = undefined;
        void this.updateComplete.then(() => this._syncAutoLabels());
        void this.updateComplete.then(() => this._keepSelectionInPreview());
      });
      this._canvasResize.observe(this._canvasWrap);
    }
    // Upgrade the plain-input fallbacks in place whenever a component gets
    // defined later (by us or by another editor the user opened).
    for (const tag of [
      "ha-form",
      "ha-selector",
      "ha-card-conditions-editor",
      "ha-entity-picker",
      "ha-entity-attribute-picker",
      "ha-icon-picker",
      "ha-combo-box",
    ]) {
      if (!customElements.get(tag)) {
        void customElements.whenDefined(tag).then(() => this.requestUpdate());
      }
    }
    // Pinch-zoom (issue #38): capture phase, because element handlers on the
    // canvas (item badges, endpoint handles) stopPropagation and would hide a
    // finger that lands on them from the pinch tracker.
    const wrap = this._canvasWrap;
    if (wrap) {
      wrap.addEventListener("pointerdown", this._onWrapPointerDown, { capture: true });
      wrap.addEventListener("pointermove", this._onWrapPointerMove, { capture: true });
      wrap.addEventListener("pointerup", this._onWrapPointerEnd, { capture: true });
      wrap.addEventListener("pointercancel", this._onWrapPointerEnd, { capture: true });
      // Safari routes trackpad/touch pinch through proprietary gesture events
      // and zooms the whole page (the entire visual editor) unless they're
      // canceled — touch-action does not cover this path.
      for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
        wrap.addEventListener(type, this._preventGesture);
      }
    }
  }

  /**
   * Defensive pinch-state reset (review feedback on #57). The listeners
   * themselves stay attached on purpose: they live on an element inside our
   * own shadow root (no leak — they die with the instance), and HA's dialog
   * reparents the editor, which fires disconnected/connected without a second
   * firstUpdated — removing them here would permanently kill pinch after a
   * reparent. Clearing the *points* is what matters: a pointerup lost to the
   * reparent would leave a stale entry behind, and the next single tap would
   * read as a phantom second finger.
   */
  private _resetPinch(): void {
    this._pinchPts.clear();
    this._pinch = null;
  }

  private _preventGesture = (e: Event): void => e.preventDefault();

  // ---- pinch-zoom on the canvas (issue #38) -------------------------------

  private _onWrapPointerDown = (ev: PointerEvent): void => {
    if (ev.pointerType !== "touch") return;
    this._pinchPts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this._pinchPts.size !== 2) return;
    // A second finger turns the gesture into a pinch: abort any draw/drag so
    // the canvas doesn't draw a wall while the user is only trying to zoom.
    this._cancelGesture();
    const wrap = this._canvasWrap;
    const rect = wrap?.getBoundingClientRect();
    const [a, b] = [...this._pinchPts.values()];
    this._pinch = {
      d0: Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1),
      z0: this._zoom,
      cx: (a.x + b.x) / 2 - (rect?.left ?? 0) + (wrap?.scrollLeft ?? 0),
      cy: (a.y + b.y) / 2 - (rect?.top ?? 0) + (wrap?.scrollTop ?? 0),
    };
    ev.stopPropagation();
  };

  private _onWrapPointerMove = (ev: PointerEvent): void => {
    if (!this._pinch || !this._pinchPts.has(ev.pointerId)) return;
    this._pinchPts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this._pinchPts.size < 2) return;
    ev.preventDefault();
    ev.stopPropagation();
    const [a, b] = [...this._pinchPts.values()];
    const pinch = this._pinch;
    this._setZoom(pinch.z0 * (Math.hypot(b.x - a.x, b.y - a.y) / pinch.d0));
    // Keep the content point under the fingers stationary: the stage scales
    // with _zoom on the next render, so re-derive the scroll offset after it.
    void this.updateComplete.then(() => {
      const wrap = this._canvasWrap;
      if (!wrap || this._pinch !== pinch) return;
      const rect = wrap.getBoundingClientRect();
      const scale = this._zoom / pinch.z0;
      wrap.scrollLeft = pinch.cx * scale - ((a.x + b.x) / 2 - rect.left);
      wrap.scrollTop = pinch.cy * scale - ((a.y + b.y) / 2 - rect.top);
    });
  };

  private _onWrapPointerEnd = (ev: PointerEvent): void => {
    if (ev.pointerType !== "touch") return;
    this._pinchPts.delete(ev.pointerId);
    if (this._pinchPts.size < 2) this._pinch = null;
  };

  protected willUpdate(changed: PropertyValues): void {
    if (changed.has("_tool") && this._openingMiss !== this._tool) this._openingMiss = null;
    const previousConfig = changed.get("_config") as FloorplanCardConfig | undefined;
    if (previousConfig && this._fitToViewport &&
        (previousConfig.width !== this._config.width || previousConfig.height !== this._config.height)) {
      // The wrap is independent of the plan dimensions. Measure it now so
      // the new dimensions and fitted scale reach the canvas in one render.
      this._fitView();
    }
    // A fresh canvas selection should immediately show what can be edited.
    if (changed.has("_selection")) {
      const previous = (changed.get("_selection") as Sel[] | undefined) ?? [];
      const identity = (selection: Sel[]) => selection.map((s) => `${s.kind}:${s.id}`).join(",");
      if (identity(previous) !== identity(this._selection)) {
        this._numberDraft = undefined;
        this._selectionPage = "properties";
        if (this._selection.length) {
            this._projectOpen = false;
            this._layersOpen = false;
        }
        else if (previous.length && !this._projectOpen && !this._layersOpen) this._mobileInspector = false;
      }
    }
  }

  /**
   * Promote the expanded editor into the top layer. `position: fixed` alone is
   * not enough: HA's edit dialog puts a `transform` on its surface to offset
   * the safe areas, and any transform makes that surface the containing block
   * for fixed descendants — so a "full-viewport" overlay would fill the narrow
   * dialog instead. A popover escapes it. Collapsing drops the attribute, which
   * hides the popover on its own. Browsers without the API keep the fixed
   * fallback, which is already correct on the mobile dialog (transform: none).
   */
  /**
   * `overlayScale: plan` needs the stage's width on screen. The card reads it
   * with a container query; the editor measures it instead and hands it to the
   * overlay as `--fp-sw`. A container here went blank in the expanded editor
   * (issue #401): with the editor in the top layer, a document rule such as
   * `[role=dialog] div[style*="height:"] > div` (LanguageTool and Kaspersky
   * inject rules like it) left everything inside the container without layout
   * boxes. Moving the container only moved the blank.
   */
  private _observeStage(): void {
    const stage = this.renderRoot.querySelector(".stage");
    if (stage === this._observedStage || typeof ResizeObserver === "undefined") return;
    const setWidth = (el: Element, width: number) =>
      el.querySelector<HTMLElement>(":scope > .items")?.style.setProperty("--fp-sw", `${width}px`);
    this._stageResize ??= new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      setWidth(entry.target, entry.contentRect.width);
    });
    if (this._observedStage) this._stageResize.unobserve(this._observedStage);
    this._observedStage = stage ?? undefined;
    if (!stage) return;
    // The observer reports after this render's layout; measure once now so the
    // first frame already has the unit rather than the 1px fallback.
    setWidth(stage, stage.getBoundingClientRect().width);
    this._stageResize.observe(stage);
  }

  protected updated(): void {
    this._syncAutoLabels();
    this._observeStage();
    // Re-asserted on every render while fullscreen (not just the transition):
    // idempotent via :popover-open, and it self-heals if the browser
    // force-hid the popover, e.g. across a disconnect/reconnect.
    if (!this._fullscreen) return;
    const el = this._editorEl;
    if (!el?.isConnected || typeof el.showPopover !== "function") return;
    if (!el.matches(":popover-open")) {
      try {
        el.showPopover();
      } catch {
        // Top layer unavailable — the fixed-position styles still apply.
      }
    }
  }

  /**
   * `ha-form` and the pickers are only defined once HA loads an editor that
   * imports them. The button-card editor statically imports ha-form (and the
   * ui_action selector chain); the entities editor defines ha-entity-picker
   * for the custom tracker rows. Every selector rendered by ha-form
   * lazy-loads its own picker after that.
   */
  private async _ensureHaComponents(): Promise<void> {
    if (customElements.get("ha-form") && customElements.get("ha-entity-picker") && customElements.get("ha-selector")) return;
    const helpers = await (window as unknown as { loadCardHelpers?: () => Promise<any> })
      .loadCardHelpers?.();
    if (!helpers) return;
    for (const config of [{ type: "button" }, { type: "entities", entities: [] }]) {
      try {
        const card = await helpers.createCardElement(config);
        await card?.constructor?.getConfigElement?.();
      } catch {
        // Fall back to plain inputs; the whenDefined hooks upgrade late arrivals.
      }
    }
    this.requestUpdate();
  }


  private get grid(): number {
    return this._config.grid ?? DEFAULT_GRID;
  }

  /**
   * Resolved placement snap step. `snap` is tri-state in the config: unset
   * means "follow the grid" (the default behaviour), `0` is free placement,
   * any other number is a custom step. See {@link resolveSnap}.
   */
  private get _resolvedSnap(): number {
    return resolveSnap(this._config.snap, this.grid);
  }

  /** Which radio option the panel's "Snap to" control shows as active. */
  private get _snapMode(): "grid" | "off" | "custom" {
    const s = this._config.snap;
    if (s == null) return "grid";
    if (s === 0) return "off";
    return "custom";
  }

  private _setSnapMode(mode: "grid" | "off" | "custom"): void {
    if (mode === "grid") {
      this._patchConfig({ snap: undefined });
    } else if (mode === "off") {
      this._patchConfig({ snap: 0 });
    } else {
      // Keep an existing custom value; otherwise seed with the default percent
      // of the current grid (stored as an absolute step).
      const cur = this._config.snap;
      this._patchConfig({
        snap: cur && cur > 0 ? cur : gridPercentToSnap(DEFAULT_CUSTOM_PERCENT, this.grid),
      });
    }
  }

  /** Grid update plus a custom-snap rescale so its percentage of the grid is preserved. */
  private _gridPatch(newGrid: number): Partial<FloorplanCardConfig> {
    const patch: Partial<FloorplanCardConfig> = { grid: newGrid };
    if (this._snapMode === "custom") {
      const pct = snapToGridPercent(this._config.snap as number, this.grid);
      patch.snap = gridPercentToSnap(pct, newGrid);
    }
    return patch;
  }

  private _snap(v: number): number {
    const s = this._resolvedSnap;
    return s > 0 ? Math.round(v / s) * s : v;
  }

  private _toVirtual(ev: PointerEvent, snap = true): { x: number; y: number } {
    const svgEl = this._svg!;
    const ctm = svgEl.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse());
    return snap ? { x: this._snap(pt.x), y: this._snap(pt.y) } : { x: pt.x, y: pt.y };
  }

  /**
   * The reference floor's walls, while one is shown under this floor — ids
   * prefixed so they can never collide with this floor's own (a floor added
   * by copying keeps its walls' ids).
   */
  private _refWalls(): Wall[] {
    const ref = this._refFloor();
    return ref ? ref.walls.map((w) => ({ ...w, id: `ref:${w.id}` })) : [];
  }

  /**
   * Walls a new point may snap to: this floor's, plus the reference floor's
   * while it is shown — tracing the floor below onto this one means landing
   * exactly on its corners, not a few units off them.
   */
  private _snapWalls(): Wall[] {
    const own = this._floor().walls;
    const ref = this._refWalls();
    return ref.length ? [...own, ...ref] : own;
  }

  /** Remember the thickness new walls are drawn at (clamped like the wall form). */
  private _setDefaultWallThickness(v: number): void {
    if (!Number.isFinite(v)) return;
    const t = Math.min(MAX_SKIN_WALL_WIDTH, Math.max(2, Math.round(v)));
    this._defaultWallThickness = t === WALL_THICKNESS ? undefined : t;
    writeWallThickness(this._defaultWallThickness);
  }

  /** Nearest existing wall endpoint within ENDPOINT_SNAP, or null. */
  private _nearestCorner(rawX: number, rawY: number): { x: number; y: number } | null {
    return nearestCorner(this._snapWalls(), rawX, rawY, ENDPOINT_SNAP);
  }

  /** Snap a raw point to a nearby existing wall endpoint, else to the snap step. */
  private _snapWallPoint(rawX: number, rawY: number): { x: number; y: number } {
    return this._nearestCorner(rawX, rawY) ?? { x: this._snap(rawX), y: this._snap(rawY) };
  }

  /**
   * Snap a raw point for Area drawing/editing: nearby wall corner or another
   * Area's vertex wins (so adjacent rooms can share an exact boundary point),
   * else the grid/snap step. `exclude` drops one vertex from the candidate
   * set — the one currently being dragged, so it can't snap to itself.
   */
  private _snapAreaPoint(
    rawX: number,
    rawY: number,
    exclude?: { areaId: string; vertexIndex: number }
  ): AreaPoint {
    return (
      nearestAreaSnapPoint(
        { walls: this._snapWalls(), areas: this._floor().areas },
        rawX,
        rawY,
        ENDPOINT_SNAP,
        exclude
      ) ?? {
        x: this._snap(rawX),
        y: this._snap(rawY),
      }
    );
  }

  /**
   * Like {@link _snapWallPoint}, but ignores endpoints in `moving` (keys
   * `${wallId}:${end}`) — the corner cluster being dragged must not attract
   * itself.
   */
  private _snapWallPointExcluding(
    rawX: number,
    rawY: number,
    moving: ReadonlySet<string>
  ): { x: number; y: number } {
    let best: { x: number; y: number } | null = null;
    let bestDist = ENDPOINT_SNAP;
    for (const w of this._snapWalls()) {
      for (const end of [1, 2] as const) {
        if (moving.has(`${w.id}:${end}`)) continue;
        const x = end === 1 ? w.x1 : w.x2;
        const y = end === 1 ? w.y1 : w.y2;
        const d = Math.hypot(rawX - x, rawY - y);
        if (d < bestDist) {
          bestDist = d;
          best = { x, y };
        }
      }
    }
    return best ?? { x: this._snap(rawX), y: this._snap(rawY) };
  }

  /** See {@link snapWallEnd}: corners win, then axis gravity, then the snap step. */
  private _snapWallEnd(
    x1: number,
    y1: number,
    rawX: number,
    rawY: number
  ): { x: number; y: number } {
    return snapWallEnd(
      this._snapWalls(),
      x1,
      y1,
      rawX,
      rawY,
      (v) => this._snap(v),
      this._freeWalls,
      WALL_AXIS_SNAP_DEG,
      ENDPOINT_SNAP
    );
  }

  // ---- config mutation + history ----------------------------------------

  /** The config most recently dispatched, to recognize HA's setConfig echo. */
  private _lastEmitted?: FloorplanCardConfig;
  private _lastPolygonStateSignature?: string;
  private _lastPolygonStateSnapshot?: unknown;

  private _polygonStateSnapshot(config: FloorplanCardConfig): unknown {
    return {
      floors: (config.floors ?? []).map((floor) => ({
        id: floor.id,
        areas: (floor.areas ?? []).map((area) => ({
          id: area.id,
          points: area.points,
          sideWalls: area.sideWalls,
          locked: area.locked,
        })),
      })),
    };
  }

  private _logPolygonStateIfChanged(reason: string, config: FloorplanCardConfig): void {
    const nextSnapshot = this._polygonStateSnapshot(config);
    const signature = JSON.stringify(nextSnapshot);
    if (signature === this._lastPolygonStateSignature) return;
    editorDebug("polygon-state:transition", {
      reason,
      previous: this._lastPolygonStateSnapshot,
      next: nextSnapshot,
    });
    this._lastPolygonStateSignature = signature;
    this._lastPolygonStateSnapshot = nextSnapshot;
  }

  private _emit(config: FloorplanCardConfig): void {
    if (this._drag) this._drag.emitted = true;
    this._logPolygonStateIfChanged("_emit", config);
    this._config = config;
    // Recompute here, not just in setConfig: real HA deep-equal-skips the
    // setConfig echo of our own emission, so entities bound during the
    // session would otherwise never enter the watched set.
    this._watchedEntities = collectWatchedEntities(config);
    // Emit without the legacy flat arrays: `floors` is the source of truth,
    // and empty stubs would otherwise be persisted into the user's YAML.
    const out = { ...config };
    for (const key of ["walls", "openings", "items", "texts", "furniture", "trackers", "areas"] as const) {
      if (!out[key]?.length) delete out[key];
    }
    // A snapshot, not the object being handed out. `out` travels on the event
    // and whoever catches it may write to it before HA hands it back: card-mod
    // patches the editor's config-changed handler and puts the user's
    // `card_mod` block *back onto this very object* on its way past. Keeping a
    // reference here meant comparing the next setConfig against a config we
    // never emitted -- it had grown a key -- so the echo never matched, every
    // edit looked like an external YAML change, and the undo stack was cleared
    // on every keystroke (issue #257).
    this._lastEmitted = structuredClone(out);
    this.dispatchEvent(
      new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true })
    );
  }

  /** Key of the in-progress live-edit burst (one history snapshot per burst). */
  private _liveEditKey: string | null = null;

  private _pushHistory(burstKey: string | null = null): void {
    this._history = [...this._history, structuredClone(this._config)].slice(-HISTORY_MAX);
    this._future = [];
    this._liveEditKey = burstKey;
  }

  /** Discrete change: snapshot for undo, then emit. */
  /* History saving is optional because not every configuration update should be undoable.
     By default, commits are recorded in history, but internal or programmatic updates,
     such as minor settings changes, can skip history when appropriate. */
     private _commit(config: FloorplanCardConfig, saveHistory = true ): void {
    if (saveHistory) this._pushHistory();
    this._emit(config);
  }

  private _undo(): void {
    this._liveEditKey = null;
    if (!this._history.length) return;
    this._future = [structuredClone(this._config), ...this._future];
    const prev = this._history[this._history.length - 1];
    this._history = this._history.slice(0, -1);
    this._restoreHistory(prev);
  }

  private _redo(): void {
    this._liveEditKey = null;
    if (!this._future.length) return;
    this._history = [...this._history, structuredClone(this._config)];
    const next = this._future[0];
    this._future = this._future.slice(1);
    this._restoreHistory(next);
  }

  /** Keep property edits in context, but never retain an object removed by undo. */
  private _restoreHistory(config: FloorplanCardConfig): void {
    this._activeConditionsRef = undefined;
    this._layerSettings = Object.fromEntries(
      Object.entries(config.editor?.layers ?? {}).map(([floorId, layers]) => [floorId, { ...layers }])
    );
    const floor = config.floors?.find((f) => f.id === this._activeFloorId);
    this._selection = floor ? this._selection.filter((s) => findElement(floor, s) && this._layerSelectable(s, floor)) : [];
    this._emit(config);
  }

  // ---- selection ----------------------------------------------------------

  /** The element whose properties show in the panel (the most recent selection). */
  private _primary(): Sel | null {
    return this._selection[this._selection.length - 1] ?? null;
  }

  private _clearSelectedWallSegment(): void {
    this._selectedWallSegment = null;
  }

  private _selectOne(sel: Sel): void {
    if (!this._layerSelectable(sel)) return;
    if (this._selection.length !== 1 || this._selection[0].kind !== sel.kind || this._selection[0].id !== sel.id) {
      this._activeConditionsRef = undefined;
    }
    this._selection = [sel];
    this._clearSelectedWallSegment();
    // Selection changes end any live-edit burst: re-selecting the same
    // element later must start a new undo step, not extend the old one.
    this._liveEditKey = null;
  }

  private _toggleSel(sel: Sel): void {
    if (!this._isSel(sel.kind, sel.id) && !this._layerSelectable(sel)) return;
    this._activeConditionsRef = undefined;
    this._selection = this._isSel(sel.kind, sel.id)
      ? this._selection.filter((s) => !(s.kind === sel.kind && s.id === sel.id))
      : [...this._selection, sel];
    this._clearSelectedWallSegment();
    this._liveEditKey = null;
  }

  private _clearSel(): void {
    this._activeConditionsRef = undefined;
    this._selection = [];
    this._clearSelectedWallSegment();
    this._liveEditKey = null;
  }

  /** Pointer-driven selection: modifier toggles; plain click selects unless already in the set. */
  private _selectForPointer(ev: PointerEvent, sel: Sel): void {
    if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
      this._toggleSel(sel);
      return;
    }
    if (!this._isSel(sel.kind, sel.id)) this._selectOne(sel);
  }

  private _idsOfKind(kind: SelKind): Set<string> {
    return new Set(this._selection.filter((s) => s.kind === kind).map((s) => s.id));
  }

  private _mergeSel(a: Sel[], b: Sel[]): Sel[] {
    const out = [...a];
    for (const s of b) if (!out.some((x) => x.kind === s.kind && x.id === s.id)) out.push(s);
    return out;
  }

  // ---- keyboard nudging ---------------------------------------------------

  private _handleKeyDown(ev: KeyboardEvent): void {
    this._areaEdgeModifier = ev.shiftKey ? "join" : ev.ctrlKey || ev.metaKey ? "split" : null;
    // The listener is on `window` (capture phase) so HA's dialog can't swallow
    // arrow keys before we see them — the canvas itself isn't focusable. But
    // that also means a hidden/background editor instance would otherwise react,
    // so ignore the event unless this editor is actually visible.
    const checkVisibility = (this as { checkVisibility?: () => boolean }).checkVisibility;
    if (checkVisibility && !checkVisibility.call(this)) return;
    const path = ev.composedPath();
    // Only react while the user is actually working in the editor — the event
    // must originate inside it (the canvas is focusable, so canvas work counts).
    // A window-level listener sees every key on the page; without this, keys
    // leak in from HA UI stacked above (more-info dialog, quick-bar). The
    // deliberate cost: shortcuts are dead until the first click inside the
    // editor after the dialog opens.
    if (!path.includes(this)) {
      // While fullscreen the workspace owns the screen: an Escape that fires
      // from `body` (focus dropped after a blur or a dead-space click) must
      // collapse it rather than reach — and close — HA's dialog hidden
      // underneath. A dialog stacked above us is unaffected: it takes focus,
      // and the focusin guard has already collapsed fullscreen by then.
      if (this._fullscreen && ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        this._fullscreen = false;
      }
      return;
    }
    // Don't hijack keys while typing in a field / picker. Escape is not
    // swallowed here even in fullscreen: HA's pickers hold focus while their
    // dropdown is open and close it on their own Escape (absorbing the
    // event), so a capture-phase swallow starves them and leaves an orphaned
    // dropdown that focus can't escape. Escapes no overlay absorbs are
    // contained by the bubble-phase host listener (_onHostKeyDown) before
    // they can reach — and close — HA's dialog.
    if (isTypingPath(path)) return;
    // Arrow/Home/End belong to the inspector tabs, not canvas nudging.
    if (path.some((el) => el instanceof Element && el.getAttribute("role") === "tab") &&
        ["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;

    const mod = ev.ctrlKey || ev.metaKey;
    const key = ev.key.toLowerCase();
    // While a gesture is live, any keyboard mutation (paste, delete, nudge,
    // undo…) would interleave with the drag's emits and history snapshot —
    // ignore them all; Escape below still cancels the gesture itself.
    const gestureActive = !!(
      this._drag ||
      this._draft ||
      this._draftTracker ||
      this._draftArea ||
      this._marquee ||
      // The switcher's drag is a gesture like any other (issue #281): an undo
      // or a nudge landing mid-drag would interleave with its history snapshot
      // and its eventual emit.
      this._switcherDrag
    );
    // Backspace pops the last placed vertex instead of deleting a selected
    // element while an Area draft is in progress (checked ahead of the
    // gestureActive bail so it isn't swallowed by that guard).
    if (ev.key === "Backspace" && this._draftArea?.points.length) {
      ev.preventDefault();
      const pts = this._draftArea.points.slice(0, -1);
      this._draftArea = pts.length ? { points: pts } : null;
      return;
    }
    if (gestureActive && ev.key !== "Escape" && !(mod && key === "c")) return;
    if (mod && key === "c") {
      if (this._selection.length) {
        ev.preventDefault();
        this._copy();
      }
      return;
    }
    if (mod && key === "v") {
      if (this._clipboard) {
        ev.preventDefault();
        this._paste();
      }
      return;
    }
    if (mod && key === "d") {
      if (this._selection.length) {
        ev.preventDefault();
        this._duplicate();
      }
      return;
    }
    // Undo / redo — the toolbar buttons exist, but the keyboard is what
    // everyone reaches for first. Ctrl/Cmd+Z, Shift for redo, plus Ctrl+Y.
    if (mod && key === "z") {
      ev.preventDefault();
      if (ev.shiftKey) this._redo();
      else this._undo();
      return;
    }
    if (mod && key === "y") {
      ev.preventDefault();
      this._redo();
      return;
    }
    if (ev.key === "Escape") {
      // Close an open popover first, then cancel an in-progress draft /
      // marquee, then clear the selection. Only swallow the key when it
      // actually did something, so HA's dialog still closes on Escape when
      // there's nothing to cancel.
      if (this._floorMenuOpen || this._addMenuOpen) {
        ev.preventDefault();
        ev.stopPropagation();
        this._floorMenuOpen = false;
        this._addMenuOpen = false;
        this._addQuery = "";
        return;
      }
      if (this._traceMode) {
        ev.preventDefault();
        ev.stopPropagation();
        this._endTraceMode();
        return;
      }
      if (
        this._draft ||
        this._draftTracker ||
        this._draftArea ||
        this._marquee ||
        this._drag ||
        this._switcherDrag
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        this._cancelGesture();
      } else if (this._selection.length) {
        ev.preventDefault();
        ev.stopPropagation();
        this._clearSel();
      } else if (this._fullscreen) {
        // Nothing left to cancel — collapse the full-screen workspace before
        // letting a further Escape reach (and close) HA's edit dialog.
        ev.preventDefault();
        ev.stopPropagation();
        this._fullscreen = false;
      }
      return;
    }
    const hasSelectionTarget = this._selection.length > 0 || !!this._selectedWallSegment;
    if ((ev.key === "Delete" || ev.key === "Backspace") && hasSelectionTarget) {
      ev.preventDefault();
      this._deleteSelected();
      return;
    }

    if (!this._selection.length) return;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const d = deltas[ev.key];
    if (!d) return;
    ev.preventDefault();
    // Default nudge is fine (snap step, or 1 unit when free); Shift jumps a grid cell.
    // Default nudge follows the resolved snap (= the grid when unset, or the
    // explicit custom step). Shift always jumps a full grid cell.
    const step = ev.shiftKey ? this.grid : this._resolvedSnap || 1;
    this._nudge(d[0] * step, d[1] * step);
  }

  private _nudge(dx: number, dy: number): void {
    if (!this._selection.length) return;
    const f = this._floor();
    // Every selected element is pinned, so there is nothing to move. Return
    // before committing: `_commitFloor` pushes a history entry unconditionally
    // and `.map()` below hands it freshly allocated arrays, so an arrow key on
    // a locked selection would otherwise spend an undo step on nothing — and
    // wipe the redo stack while doing it (issue #191).
    if (!movableSelection(f, this._selection).length) return;
    // Pinned elements sit out the nudge as they sit out a drag (issue #191).
    // Filtered per kind rather than from the selection, because _idsOfKind
    // also feeds copy and delete, which a lock deliberately does not block.
    const movable = (kind: SelKind) => {
      const ids = this._idsOfKind(kind);
      for (const id of ids) if (isLocked(f, { kind, id })) ids.delete(id);
      return ids;
    };
    const wIds = movable("wall");
    const oIds = movable("opening");
    const iIds = movable("item");
    const tIds = movable("text");
    const fIds = movable("furniture");
    const trIds = movable("tracker");
    const aIds = movable("area");
    const rIds = movable("roof");
    this._commitFloor({
      walls: f.walls.map((w) =>
        wIds.has(w.id) ? { ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy } : w
      ),
      openings: f.openings.map((o) => (oIds.has(o.id) ? { ...o, x: o.x + dx, y: o.y + dy } : o)),
      items: f.items.map((it) => (iIds.has(it.id) ? { ...it, x: it.x + dx, y: it.y + dy } : it)),
      texts: f.texts.map((t) => (tIds.has(t.id) ? { ...t, x: t.x + dx, y: t.y + dy } : t)),
      furniture: f.furniture.map((fu) =>
        fIds.has(fu.id) ? { ...fu, x: fu.x + dx, y: fu.y + dy } : fu
      ),
      trackers: (f.trackers ?? []).map((tr) =>
        trIds.has(tr.id) ? { ...tr, x: tr.x + dx, y: tr.y + dy } : tr
      ),
      areas: (f.areas ?? []).map((a) =>
        aIds.has(a.id) ? { ...a, points: a.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) } : a
      ),
      roofs: (f.roofs ?? []).map((r) =>
        rIds.has(r.id) ? { ...r, points: r.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) } : r
      ),
    });
  }

  // ---- canvas (SVG) pointer handling: drawing walls/openings -------------

  /**
   * Best-effort pointer capture. `setPointerCapture` throws NotFoundError when
   * the pointer id isn't active (synthetic events, or HA's dialog re-targeting
   * the pointer), which would abort the rest of the calling handler — we hit
   * exactly that with the tracker tool's drag-to-draw. Capture is an
   * enhancement (smooth dragging past the canvas edge), never a requirement,
   * so failures are safe to swallow.
   */
  private _capturePointer(ev: PointerEvent, target: Element | null = ev.target as Element): void {
    try {
      target?.setPointerCapture?.(ev.pointerId);
    } catch {
      /* pointer not active — drag still works, just without capture */
    }
  }

  /** Best-effort release; pointerup releases capture implicitly anyway. */
  private _releasePointer(ev: PointerEvent, target: Element | null = ev.target as Element): void {
    try {
      target?.releasePointerCapture?.(ev.pointerId);
    } catch {
      /* no active capture — already released by the implicit pointerup release */
    }
  }

  private _onCanvasDown(ev: PointerEvent): void {
    if (ev.button !== 0) return;
    // One gesture at a time: a second touch must not hijack the state machine.
    if (this._gesturePointer !== null) return;
    this._canvasWrap?.focus({ preventScroll: true });
    const raw = this._toVirtual(ev, false);

    if (this._tool === "wall") {
      const s = this._freeWalls
        ? { x: this._snap(raw.x), y: this._snap(raw.y) }
        : this._snapWallPoint(raw.x, raw.y);
      this._draft = { x1: s.x, y1: s.y, x2: s.x, y2: s.y };
      this._gesturePointer = ev.pointerId;
      this._capturePointer(ev);
      return;
    }
    if (
      this._tool === "door" ||
      this._tool === "passage" ||
      this._tool === "window" ||
      this._tool === "skylight"
    ) {
      this._addOpening(this._tool, this._snap(raw.x), this._snap(raw.y));
      return;
    }
    if (this._tool === "tracker") {
      const x = this._snap(raw.x);
      const y = this._snap(raw.y);
      this._draftTracker = { x0: x, y0: y, x1: x, y1: y };
      this._gesturePointer = ev.pointerId;
      this._capturePointer(ev);
      return;
    }
    if (this._tool === "area" || this._tool === "roof") {
      const pt = this._snapAreaPoint(raw.x, raw.y);
      if (this._draftArea) {
        this._addAreaPoint(pt);
        this._areaHover = null;
        return;
      }
      this._areaDragStart = { x: pt.x, y: pt.y };
      this._areaDragCurrent = null;
      this._areaDragMoved = false;
      this._gesturePointer = ev.pointerId;
      this._capturePointer(ev);
      return;
    }
    // Select tool, empty canvas: start a marquee (rubber-band) selection.
    // Clicking empty space also ends any cycling run (issue #52).
    this._pickAnchor = null;
    this._marqueeAdd = ev.shiftKey || ev.ctrlKey || ev.metaKey;
    this._marquee = { x0: raw.x, y0: raw.y, x1: raw.x, y1: raw.y };
    this._gesturePointer = ev.pointerId;
    this._capturePointer(ev);
  }

  /**
   * Abort any in-progress gesture. A moved drag is rolled back to the exact
   * pre-drag config (restoring wall-snap angle changes too) and its own
   * history snapshot — matched by identity, in case something else pushed in
   * between — is dropped, so a canceled drag leaves no trace in undo.
   */
  private _cancelGesture(): void {
    // The switcher's drag (issue #281) rolls back through here like every
    // other gesture, which is what puts it on the Escape cascade and the
    // no-buttons path without either of them naming it.
    this._rollBackSwitcherDrag();
    // Whatever the drag accumulated is about to be replaced by its snapshot.
    this._dragMoves.cancel();
    this._dragDirty = false;
    this._gesturePointer = null;
    this._draft = null;
    this._draftTracker = null;
    this._draftArea = null;
    this._areaDragStart = null;
    this._areaDragCurrent = null;
    this._clearAreaDragTimer();
    this._areaDragMoved = false;
    this._marquee = null;
    const drag = this._drag;
    this._drag = null;
    if (drag?.moved && drag.snapshot) {
      this._history = drag.priorHistory ?? this._history.filter((c) => c !== drag.snapshot);
      if (drag.emitted) {
        this._emit(drag.snapshot);
      } else {
        // Nothing emitted while the drag was live, so the host still holds
        // exactly this config: restore locally and spare it a full re-render.
        // _lastEmitted stays as it is — it still describes the last thing
        // actually emitted.
        this._config = drag.snapshot;
        this._watchedEntities = collectWatchedEntities(drag.snapshot);
      }
      // The push at first movement cleared the redo stack; a canceled drag
      // must be a complete no-op, so put it back.
      this._future = drag.priorFuture ?? [];
    }
  }

  private _onPointerCancel(ev: PointerEvent): void {
    if (this._gesturePointer !== null && ev.pointerId !== this._gesturePointer) return;
    this._cancelGesture();
  }

  /** True when this event belongs to a pointer other than the gesture's. */
  private _foreignPointer(ev: PointerEvent): boolean {
    return this._gesturePointer !== null && ev.pointerId !== this._gesturePointer;
  }

  private _onCanvasMove(ev: PointerEvent): void {
    if (this._foreignPointer(ev)) return;
    const target = ev.target as Element | null;
    if (this._areaEdgeModifier === "join") {
      const edge = target?.closest(".area-edge-hit, .area-edge-handle");
      void edge;
    }
    // A gesture with no buttons held means pointerup never reached us
    // (alt-tab, dialog retarget) — treat it as canceled instead of letting
    // the element chase the hovering mouse.
    if (
      ev.buttons === 0 &&
      (this._drag || this._draft || this._draftTracker || this._marquee || this._areaDragStart)
    ) {
      this._cancelGesture();
      return;
    }
    if (this._tool === "wall" && this._draft) {
      const raw = this._toVirtual(ev, false);
      const s = this._snapWallEnd(this._draft.x1, this._draft.y1, raw.x, raw.y);
      this._draft = { ...this._draft, x2: s.x, y2: s.y };
      return;
    }
    if (this._tool === "tracker" && this._draftTracker) {
      const raw = this._toVirtual(ev, false);
      this._draftTracker = {
        ...this._draftTracker,
        x1: this._snap(raw.x),
        y1: this._snap(raw.y),
      };
      return;
    }
    if ((this._tool === "area" || this._tool === "roof") && this._areaDragStart) {
      const raw = this._toVirtual(ev, false);
      const start = this._areaDragStart;
      const current = { x: raw.x, y: raw.y };
      this._areaDragCurrent = current;
      if (this._areaDragMoved) {
        this._updateAreaRectangleDraft(current);
        return;
      }
      // Below the slop this is a click, not a rectangle drag — the same rule
      // `_applyDrag` and the marquee use, so a press that jitters a few
      // virtual units and then holds can't turn into an (empty) draft.
      if (
        !this._areaDragMoved &&
        this._areaDragTimer === null &&
        Math.hypot(current.x - start.x, current.y - start.y) > DRAG_SLOP
      ) {
        this._areaDragTimer = setTimeout(() => {
          this._areaDragTimer = null;
          const target = this._areaDragCurrent;
          if (!this._areaDragStart || !target) return;
          // The draft only becomes one once the snapped corner actually
          // leaves the start cell — a pointer that wandered and came back is
          // still a click (see `_updateAreaRectangleDraft`).
          const snapped = { x: this._snap(target.x), y: this._snap(target.y) };
          if (snapped.x === start.x && snapped.y === start.y) return;
          this._areaDragMoved = true;
          this._updateAreaRectangleDraft(target);
        }, AREA_DRAG_HOLD_MS);
      }
      return;
    }
    if ((this._tool === "area" || this._tool === "roof") && this._draftArea) {
      const raw = this._toVirtual(ev, false);
      this._areaHover = this._snapAreaPoint(raw.x, raw.y);
      return;
    }
    if (this._marquee) {
      const raw = this._toVirtual(ev, false);
      this._marquee = { ...this._marquee, x1: raw.x, y1: raw.y };
      return;
    }
    if (this._drag) {
      const point = this._toVirtual(ev, false);
      this._dragMoves.push({ ...point, altKey: ev.altKey });
    }
  }

  private _onCanvasUp(ev: PointerEvent): void {
    if (this._foreignPointer(ev)) return;
    // Land on the last position the pointer reported, not on whatever the
    // previous frame caught — settle while _drag is still set.
    this._dragMoves.settle();
    this._gesturePointer = null;
    if (this._tool === "wall" && this._draft) {
      const d = this._draft;
      this._draft = null;
      if (d.x1 !== d.x2 || d.y1 !== d.y2) {
        const t = this._defaultWallThickness;
        const wall: Wall = {
          id: uid("wall"),
          ...d,
          // The default stays out of the YAML, like every other default.
          ...(t !== undefined && t !== WALL_THICKNESS ? { thickness: t } : {}),
        };
        this._commitFloor({ walls: [...this._floor().walls, wall] });
        this._selection = [{ kind: "wall", id: wall.id }];
      }
      return;
    }
    if (this._tool === "tracker" && this._draftTracker) {
      const d = this._draftTracker;
      this._draftTracker = null;
      this._releasePointer(ev);
      const x = Math.min(d.x0, d.x1);
      const y = Math.min(d.y0, d.y1);
      const w = Math.abs(d.x1 - d.x0);
      const h = Math.abs(d.y1 - d.y0);
      // Reject zero-size drags (a stray click) so the tool doesn't litter the
      // canvas with invisible trackers.
      if (w >= this.grid / 2 && h >= this.grid / 2) {
        this._addTracker(x, y, w, h);
      }
      return;
    }
    if ((this._tool === "area" || this._tool === "roof") && this._areaDragStart) {
      const start = this._areaDragStart;
      const wasDrag = this._areaDragMoved;
      const draft = this._draftArea;
      this._clearAreaDragTimer();
      this._areaDragStart = null;
      this._areaDragCurrent = null;
      this._areaDragMoved = false;
      this._releasePointer(ev);

      if (wasDrag && draft) {
        const width = Math.abs(draft.points[1]!.x - draft.points[0]!.x);
        const height = Math.abs(draft.points[3]!.y - draft.points[0]!.y);
        if (width > 0 && height > 0) {
          if (this._tool === "roof") {
            const defaultWallHeight = this._config?.wallHeight ?? 60;
            const roof: Roof = {
              id: uid("roof"),
              type: "gable",
              points: draft.points,
              height: Math.round(defaultWallHeight * 0.6),
            };
            this._commitFloor({ roofs: [...(this._floor().roofs ?? []), roof] });
            this._selection = [{ kind: "roof", id: roof.id }];
            this._tool = "select";
          } else {
            const points = rectAreaClamp(draft.points, this._floor().areas ?? [], { dx: 0, dy: 0 });
            if (!rectAreaHasMinimumSize(points) || (this._floor().areas ?? []).some((other) => this._rectAreasOverlap({ id: "draft-area", points, showName: true }, other))) {
              this._draftArea = null;
              return;
            }
            const rect: Area = { id: uid("area"), points, showName: true };
            this._commitFloor({ areas: [...(this._floor().areas ?? []), rect] });
            this._selection = [{ kind: "area", id: rect.id }];
            this._tool = "select";
          }
        }
        this._draftArea = null;
        return;
      }

      this._addAreaPoint(start);
      return;
    }
    if (this._marquee) {
      const m = this._marquee;
      this._marquee = null;
      this._releasePointer(ev);
      const moved = Math.hypot(m.x1 - m.x0, m.y1 - m.y0) > 4;
      if (!moved) {
        // A plain click on empty canvas clears the selection.
        if (!this._marqueeAdd) this._clearSel();
        return;
      }
      const hits = this._elementsInRect(m);
      this._selection = this._marqueeAdd ? this._mergeSel(this._selection, hits) : hits;
      this._liveEditKey = null;
      return;
    }
    if (this._drag) {
      this._drag = null;
      this._releasePointer(ev);
      this._flushDrag();
    }
  }

  /** All active-floor elements whose center lies inside the marquee rect. */
  private _elementsInRect(m: Marquee): Sel[] {
    return elementsInRect(this._floor(), m, (sel) => this._layerSelectable(sel));
  }

  // ---- dragging existing elements ----------------------------------------

  /**
   * Which element a plain click should actually select (issue #52). The
   * element whose hit area received the event is only a starting point: a big
   * tracker zone or an Area polygon can sit over a device, so we hit-test the
   * point geometrically and take the most *specific* candidate. Clicking again
   * without moving steps to the next candidate underneath and wraps, which is
   * what makes buried elements reachable at all.
   *
   * Modifier-clicks (multi-select) and explicit handles keep their old
   * behavior — they address one element on purpose.
   */
  private _resolvePick(ev: PointerEvent, sel: Sel): Sel {
    if (ev.shiftKey || ev.ctrlKey || ev.metaKey) return sel;
    const p = this._toVirtual(ev, false);
    const candidates = elementsAtPoint(this._floor(), p.x, p.y, {
      itemSize: DEFAULT_ITEM_SIZE,
      textSize: DEFAULT_TEXT_SIZE,
      wallThickness: WALL_THICKNESS,
      hass: this.hass,
      selectable: (candidate) => this._layerSelectable(candidate),
    });
    const sameSpot =
      !!this._pickAnchor &&
      Math.hypot(ev.clientX - this._pickAnchor.clientX, ev.clientY - this._pickAnchor.clientY) <=
        PICK_EPS_PX;
    this._pickAnchor = { clientX: ev.clientX, clientY: ev.clientY };
    return cyclePick(candidates, this._selection, sameSpot) ?? sel;
  }

  private _startDrag(
    ev: PointerEvent,
    sel: Sel,
    endpoint?: 1 | 2,
    areaVertex?: number,
    areaEdge?: number,
    stripEnd?: 1 | 2,
    spotAim?: boolean
  ): void {
    if (this._tool !== "select") return;
    ev.stopPropagation();
    if (this._gesturePointer !== null) return;
    this._canvasWrap?.focus({ preventScroll: true });
    // Endpoint/vertex/edge handles always operate on that single element; every
    // other click goes through the overlap-aware picker (issue #52).
    const explicitHandle =
      endpoint != null || areaVertex != null || areaEdge != null || stripEnd != null || !!spotAim;
    const pick = explicitHandle ? sel : this._resolvePick(ev, sel);
    if (!this._layerSelectable(pick)) return;
    if (explicitHandle) this._selectOne(pick);
    else this._selectForPointer(ev, pick);
    // A locked element selects but never drags (issue #191). Refused here
    // rather than inside _applyDrag so it covers the handle branches too —
    // a wall endpoint and an area vertex are written straight to the floor
    // and never consult the drag snapshot that pins everything else.
    // The selection above stands; nothing else happens. No `_drag`, no
    // captured pointer and no `_gesturePointer`, so pointermove has nothing
    // to apply — and `ev.stopPropagation()` at the top already kept the
    // canvas marquee out of it.
    if (isLocked(this._floor(), pick)) return;
    this._drag = {
      primary: pick,
      start: this._toVirtual(ev, false),
      orig: this._snapshotSelection(),
      endpoint,
      areaVertex,
      areaEdge,
      stripEnd,
      spotAim,
    };
    if (pick.kind === "wall") this._drag.attached = this._attachedCorners(pick.id, endpoint);
    if (stripEnd && pick.kind === "item")
      this._drag.stripAutoSide =
        this._floor().items.find((i) => i.id === pick.id)?.stripSide === undefined;
    this._gesturePointer = ev.pointerId;
    this._capturePointer(ev);
  }

  private _sideWallSegmentInfo(
    area: Area,
    side: RectAreaSide,
    segmentIndex: number
  ): { start: number; end: number; state: "wall" | "divider" } | undefined {
    const raw = area.sideWalls?.[side];
    const segments = rectAreaSideWallSegments(raw);
    const seg = segments[segmentIndex];
    if (!seg || seg.state === "none") return undefined;
    return { start: seg.start, end: seg.end, state: seg.state };
  }

  private _startSideWallSegmentDrag(
    ev: PointerEvent,
    info: { area: Area; side: RectAreaSide; edgeIndex: number; segmentIndex: number },
    mode: "segment" | "start" | "end"
  ): void {
    if (this._tool !== "select" || info.area.locked) return;
    ev.stopPropagation();
    ev.preventDefault();
    if (this._gesturePointer !== null) return;
    const seg = this._sideWallSegmentInfo(info.area, info.side, info.segmentIndex);
    if (!seg) return;
    const pointer = this._toVirtual(ev, false);
    const selectedWallSegment = this._selectedWallSegment;
    const nextSelectedWallSegment = {
      areaId: info.area.id,
      side: info.side,
      edgeIndex: info.edgeIndex,
      segmentIndex: info.segmentIndex,
    };
    this._selection = [];
    if (selectedWallSegment &&
        selectedWallSegment.areaId === info.area.id &&
        selectedWallSegment.side === info.side &&
        selectedWallSegment.edgeIndex === info.edgeIndex &&
        selectedWallSegment.segmentIndex === info.segmentIndex) {
      this._selectedWallSegment = selectedWallSegment;
    } else {
      this._selectedWallSegment = nextSelectedWallSegment;
    }
    this._canvasWrap?.focus({ preventScroll: true });
    this._drag = {
      primary: { kind: "area", id: info.area.id },
      start: pointer,
      orig: this._snapshotSelection(),
      sideWallSegment: {
        areaId: info.area.id,
        side: info.side,
        segmentIndex: info.segmentIndex,
        mode,
        start: seg.start,
        end: seg.end,
        lastPointer: pointer,
        state: seg.state,
      },
    };
    this._gesturePointer = ev.pointerId;
    this._capturePointer(ev);
  }

  /** See {@link attachedCorners}: shared room corners that stretch with this wall. */
  private _attachedCorners(wallId: string, endpoint?: 1 | 2): Drag["attached"] {
    return attachedCorners(this._floor().walls, wallId, endpoint);
  }

  /** Capture the start positions of every selected element on the active floor. */
  private _snapshotSelection(): Map<string, OrigPos> {
    const f = this._floor();
    const m = new Map<string, OrigPos>();
    for (const s of this._selection) {
      if (!this._layerSelectable(s)) continue;
      // What is not snapshotted does not move. That is the whole mechanism
      // for a pinned member of a group drag (issue #191): the delta is still
      // taken from the primary, and _applyDelta only writes the elements this
      // map names — so dragging a group by an unlocked handle leaves the
      // locked ones exactly where they were.
      if (isLocked(f, s)) continue;
      if (s.kind === "wall") {
        const w = f.walls.find((x) => x.id === s.id);
        if (w) m.set(`wall:${w.id}`, { kind: "wall", x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
      } else if (s.kind === "opening") {
        const o = f.openings.find((x) => x.id === s.id);
        if (o) m.set(`opening:${o.id}`, { kind: "pt", x: o.x, y: o.y });
      } else if (s.kind === "item") {
        const it = f.items.find((x) => x.id === s.id);
        if (it) m.set(`item:${it.id}`, { kind: "pt", x: it.x, y: it.y });
      } else if (s.kind === "text") {
        const t = f.texts.find((x) => x.id === s.id);
        if (t) m.set(`text:${t.id}`, { kind: "pt", x: t.x, y: t.y });
      } else if (s.kind === "furniture") {
        const fu = f.furniture.find((x) => x.id === s.id);
        if (fu) m.set(`furniture:${fu.id}`, { kind: "pt", x: fu.x, y: fu.y });
      } else if (s.kind === "area") {
        const a = (f.areas ?? []).find((x) => x.id === s.id);
        if (a) m.set(`area:${a.id}`, { kind: "polygon", points: a.points.map((p) => ({ ...p })) });
      } else if (s.kind === "roof") {
        const r = (f.roofs ?? []).find((x) => x.id === s.id);
        if (r) m.set(`roof:${r.id}`, { kind: "polygon", points: r.points.map((p) => ({ ...p })) });
      } else if (s.kind === "panel") {
        const p = floorPanels(f).find((x) => x.id === s.id);
        if (p) m.set(`panel:${p.id}`, { kind: "pt", x: p.x, y: p.y });
      } else {
        // tracker — stored by top-left corner.
        const tr = (f.trackers ?? []).find((x) => x.id === s.id);
        if (tr) m.set(`tracker:${tr.id}`, { kind: "pt", x: tr.x, y: tr.y });
      }
    }
    return m;
  }

  /**
   * Keep full-side-adjacent rectangle rooms synchronized while one side moves.
   *
   * Returns the updated `areas` array plus the ids of rooms that actually
   * coupled to the primary room during this move.
   */
  private _coupleRectAreaSharedEdges(
    primaryId: string,
    points: AreaPoint[],
    delta: { dx: number; dy: number },
    areas: readonly Area[],
    movingSide?: RectAreaSide,
    movingBoundary?: number
  ): { areas: Area[]; coupledIds: Set<string> } {
    return coupleRectAreaSharedEdges(primaryId, points, delta, areas, movingSide, movingBoundary);
  }

  private _rectAreasOverlap(a: Area, b: Area): boolean {
    const aXs = a.points.map((p) => p.x);
    const aYs = a.points.map((p) => p.y);
    const bXs = b.points.map((p) => p.x);
    const bYs = b.points.map((p) => p.y);
    return (
      Math.max(...aXs) > Math.min(...bXs) &&
      Math.min(...aXs) < Math.max(...bXs) &&
      Math.max(...aYs) > Math.min(...bYs) &&
      Math.min(...aYs) < Math.max(...bYs)
    );
  }

  /**
   * Limit a shared-edge resize against rooms that are not part of the current
   * shared component. A coupled neighbor can encounter a new room after the
   * drag starts, so clamping only the primary room is insufficient.
   */
  private _coupledEdgeResize(
    primaryId: string,
    moving: Area,
    delta: { dx: number; dy: number },
    areas: readonly Area[],
    movingSide: RectAreaSide,
    movingBoundary?: number
  ): { areas: Area[]; coupledIds: Set<string>; delta: { dx: number; dy: number } } {
    return coupledEdgeResize(primaryId, moving, delta, areas, movingSide, movingBoundary);
  }

  private _applyDrag(p: DragMove): void {
    const drag = this._drag!;
    // First *effective* movement: snapshot for undo now, not at pointerdown,
    // so a plain selection click — including the ~1px jitter real clicks and
    // taps produce — doesn't spam history or wipe the redo stack. Threshold
    // matches the marquee's click-vs-drag test.
    if (!drag.moved) {
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) <= DRAG_SLOP) return;
      drag.moved = true;
      drag.priorFuture = this._future;
      drag.priorHistory = this._history;
      this._pushHistory();
      drag.snapshot = this._history[this._history.length - 1];
    }
    const f = this._floor();

    if (drag.sideWallSegment) {
      const segDrag = drag.sideWallSegment;
      const area = (f.areas ?? []).find((x) => x.id === segDrag.areaId);
      if (!area) return;

      const moveX = p.x - segDrag.lastPointer.x;
      const moveY = p.y - segDrag.lastPointer.y;

      const nextArea = applyAreaWallSegmentDrag(area, {
        areaId: segDrag.areaId,
        side: segDrag.side,
        segmentIndex: segDrag.segmentIndex,
        mode: segDrag.mode,
        start: segDrag.start,
        end: segDrag.end,
        state: segDrag.state,
      }, moveX, moveY);
      if (!nextArea) return;
      const nextSegments = rectAreaSideWallSegments(nextArea.sideWalls?.[segDrag.side]);
      const nextSegment = nextSegments[segDrag.segmentIndex];
      if (!nextSegment || nextSegment.state !== segDrag.state) return;
      segDrag.start = nextSegment.start;
      segDrag.end = nextSegment.end;
      segDrag.lastPointer = p;
      this._updateArea(area.id, { sideWalls: nextArea.sideWalls });
      return;
    }

    // One end of an LED strip (issue #298): the other end stays put, and the
    // dragged one snaps exactly as a wall being drawn does — corners first,
    // then straight runs, then the grid — so a strip lays along its wall.
    if (drag.primary.kind === "item" && drag.stripEnd) {
      const it = f.items.find((i) => i.id === drag.primary.id);
      const run = it ? stripRun(it) : undefined;
      if (!it || !run) return;
      const fixed = drag.stripEnd === 1 ? { x: run.x2, y: run.y2 } : { x: run.x1, y: run.y1 };
      const target = this._snapWallEnd(fixed.x, fixed.y, p.x, p.y);
      // Dragged onto the other end, the run has no direction left: keep the
      // last one rather than flipping it to 0°.
      if (Math.hypot(target.x - fixed.x, target.y - fixed.y) < MIN_STRIP_LENGTH) return;
      // Written end-first, so the strip's first end stays its first and a
      // one-sided strip keeps lighting the same room.
      const ends =
        drag.stripEnd === 1
          ? ([target.x, target.y, fixed.x, fixed.y] as const)
          : ([fixed.x, fixed.y, target.x, target.y] as const);
      const next: Partial<FloorItem> = stripFromEnds(...ends);
      // Laid onto a wall, a strip lit on both sides would light the room
      // behind it too: light the side the device was on before the drag.
      // Re-decided every frame, so dragging it off the wall again undoes it.
      if (drag.stripAutoSide) {
        const before = drag.orig.get(`item:${it.id}`);
        next.stripSide =
          before?.kind === "pt"
            ? stripSideOnWall(f.walls, ...ends, before, (x, y) => !!areaContainingPoint(f, x, y))
            : undefined;
      }
      this._emitFloor({ items: f.items.map((i) => (i.id === it.id ? { ...i, ...next } : i)) });
      return;
    }

    // A spot's aiming handle (issue #388): the cone turns to point at the
    // pointer, in whole degrees, and settles on the nearest 45° when close to
    // it so a beam aims squarely along or across a room.
    if (drag.primary.kind === "item" && drag.spotAim) {
      const it = f.items.find((i) => i.id === drag.primary.id);
      if (!it || Math.hypot(p.x - it.x, p.y - it.y) < 1) return;
      const deg = (Math.atan2(p.x - it.x, -(p.y - it.y)) * 180) / Math.PI;
      let bearing = Math.round(((deg % 360) + 360) % 360);
      const square = Math.round(bearing / 45) * 45;
      if (!p.altKey && Math.abs(bearing - square) <= SPOT_AIM_SNAP) bearing = square % 360;
      this._emitFloor({ items: f.items.map((i) => (i.id === it.id ? { ...i, glowDirection: bearing } : i)) });
      return;
    }

    // Single wall endpoint handle: snaps to nearby wall corners. Coincident
    // corners of other walls travel along (Alt detaches), so dragging a room
    // corner stretches the room (issue #30).
    if (drag.endpoint) {
      const attach = p.altKey ? [] : (drag.attached ?? []);
      // The moving cluster must not be a snap candidate for itself — the
      // dragged corner would stick to its own last emitted position.
      const moving = new Set<string>([
        `${drag.primary.id}:${drag.endpoint}`,
        ...attach.map((a) => `${a.id}:${a.end}`),
      ]);
      const target = this._snapWallPointExcluding(p.x, p.y, moving);
      const walls = f.walls.map((w) => {
        let out = w;
        if (w.id === drag.primary.id)
          out = drag.endpoint === 1
            ? { ...out, x1: target.x, y1: target.y }
            : { ...out, x2: target.x, y2: target.y };
        for (const a of attach) {
          if (a.id !== w.id) continue;
          out = a.end === 1
            ? { ...out, x1: target.x, y1: target.y }
            : { ...out, x2: target.x, y2: target.y };
        }
        return out;
      });
      this._emitFloor({ walls });
      return;
    }

    // Single Area vertex handle: reshape just that point, snapping to nearby
    // wall corners / other areas' vertices (decision #1/#4 in areas.md). Like
    // the wall-endpoint branch above, this positions absolutely against the
    // live floor data rather than a delta off the pre-drag snapshot, and has
    // no "stretch neighboring corners" step — a vertex only ever moves alone.
    if (drag.primary.kind === "area" && drag.areaVertex != null) {
      const idx = drag.areaVertex;
      const target = this._snapAreaPoint(p.x, p.y, { areaId: drag.primary.id, vertexIndex: idx });
      const moving = (f.areas ?? []).find((a) => a.id === drag.primary.id)!;
      let points = isRectArea(moving.points)
        ? rectAreaVertexResize(moving.points, idx, target)
        : isRectilinearArea(moving.points)
          ? rectilinearAreaVertexResize(moving.points, idx, target)
        : moving.points.map((pt, i) => (i === idx ? target : pt));
      const delta = { dx: target.x - moving.points[idx]!.x, dy: target.y - moving.points[idx]!.y };
      const vertexSides: RectAreaSide[] = isRectArea(moving.points)
        ? [RECT_AREA_SIDES[(idx + 3) % 4], RECT_AREA_SIDES[idx]]
        : [];
      let coupled = { areas: f.areas ?? [], coupledIds: new Set<string>() };
      for (const side of vertexSides) {
        const next = this._coupleRectAreaSharedEdges(drag.primary.id, moving.points, delta, coupled.areas, side);
        coupled = {
          areas: next.areas,
          coupledIds: new Set([...coupled.coupledIds, ...next.coupledIds]),
        };
      }
      // Below minimum size the resize is rejected: emit the floor as it was
      // before this frame, so the neighbours the coupling loop moved are not
      // left displaced against a primary that snapped back — shared edges stay
      // coincident on the frame that refuses the move.
      if (isRectArea(moving.points) && !rectAreaHasMinimumSize(points)) {
        this._emitFloor({ areas: f.areas ?? [] });
        return;
      }
      this._emitFloor({
        areas: coupled.areas.map((a) => (a.id === drag.primary.id ? { ...a, points } : a)),
      });
      return;
    }

    if (drag.primary.kind === "roof" && drag.areaVertex != null) {
      const idx = drag.areaVertex;
      const target = { x: this._snap(p.x), y: this._snap(p.y) };
      const moving = (f.roofs ?? []).find((r) => r.id === drag.primary.id);
      if (moving) {
        const points = isRectArea(moving.points)
          ? rectAreaVertexResize(moving.points, idx, target)
          : moving.points.map((pt, i) => (i === idx ? target : pt));
        this._emitFloor({
          roofs: (f.roofs ?? []).map((r) => (r.id === drag.primary.id ? { ...r, points } : r)),
        });
      }
      return;
    }

    // Single Area edge handle: move one wall of a rectangle while the opposite
    // wall stays fixed, so the room can be pushed or pulled without moving the
    // whole shape.
    if (drag.primary.kind === "area" && drag.areaEdge != null) {
      if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) <= RECT_AREA_EPSILON) return;
      const idx = drag.areaEdge;
      const target = { x: this._snap(p.x), y: this._snap(p.y) };
      const moving = (f.areas ?? []).find((a) => a.id === drag.primary.id)!;
      const edgeStart = moving.points[idx % moving.points.length]!;
      const edgeEnd = moving.points[(idx + 1) % moving.points.length]!;
      const horizontal = Math.abs(edgeStart.y - edgeEnd.y) < RECT_AREA_EPSILON;
      editorDebug("_applyDrag:area-edge-before", {
        areaId: moving.id,
        edgeIndex: idx,
        dragStart: drag.start,
        pointer: p,
        target,
        moving,
        edgeStart,
        edgeEnd,
        horizontal,
      });

      let points: AreaPoint[];
      if (isRectArea(moving.points)) {
        points = rectAreaEdgeResize(moving.points, idx, target);
      } else {
        const delta = horizontal ? target.y - edgeStart.y : target.x - edgeStart.x;
        const moveIndices = new Set([idx, (idx + 1) % moving.points.length]);
        points = moving.points.map((pt, i) =>
          moveIndices.has(i)
            ? {
                ...pt,
                ...(horizontal ? { y: pt.y + delta } : { x: pt.x + delta }),
              }
            : { ...pt }
        );
      }

      if (!isRectArea(moving.points) && !isValidRectilinearAreaResize(moving.points, points)) {
        this._emitFloor({ areas: f.areas ?? [] });
        return;
      }

      const movedEdgeStart = points[idx % points.length]!;
      const delta = horizontal
        ? { dx: 0, dy: movedEdgeStart.y - edgeStart.y }
        : { dx: movedEdgeStart.x - edgeStart.x, dy: 0 };
      const movingSide = this._rectAreaEdgeSide(moving, idx);
      const coupled = this._coupledEdgeResize(
        drag.primary.id,
        moving,
        delta,
        f.areas ?? [],
        movingSide,
        horizontal ? edgeStart.y : edgeStart.x
      );
      const uncoupled = (coupled.areas ?? []).filter(
        (a) => a.id !== drag.primary.id && !coupled.coupledIds.has(a.id)
      );
      const sharedPoints = coupled.coupledIds.size
        ? coupled.areas.find((a) => a.id === drag.primary.id)?.points ?? points
        : points;
      if (isRectArea(sharedPoints)) {
        points = rectAreaClamp(sharedPoints, uncoupled, coupled.delta);
      }
      editorDebug("_applyDrag:area-edge-after", {
        areaId: moving.id,
        edgeIndex: idx,
        movingSide,
        delta,
        coupledIds: Array.from(coupled.coupledIds),
        primaryPoints: points,
        coupledAreas: coupled.areas,
      });
      if (isRectArea(points) && !rectAreaHasMinimumSize(points)) {
        editorDebug("_applyDrag:area-edge-reject", {
          areaId: moving.id,
          points,
          message: "minimum size violation, floor unchanged",
        });
        this._emitFloor({ areas: f.areas ?? [] });
        return;
      }
      this._emitFloor({
        areas: coupled.areas.map((a) => (a.id === drag.primary.id ? { ...a, points } : a)),
      });
      return;
    }

    // Single opening: keep the wall-snapping (and angle alignment) behavior.
    // Skylights are exempt — they belong to the ceiling, so there is no wall
    // for one to snap to, and snapping one anyway was actively hostile: drag a
    // roof light past a partition and it jumped onto it and span to its angle,
    // which is not a thing a hole in a ceiling does.
    if (
      this._selection.length === 1 &&
      drag.primary.kind === "opening" &&
      !openingIsSkylight(
        f.openings.find((o) => o.id === drag.primary.id) ?? { type: "door" as const }
      )
    ) {
      const orig = drag.orig.get(`opening:${drag.primary.id}`);
      if (orig && orig.kind === "pt") {
        const rawX = orig.x + (p.x - drag.start.x);
        const rawY = orig.y + (p.y - drag.start.y);
        const snap = snapToWall(rawX, rawY, f.walls, WALL_SNAP);
        const openings = f.openings.map((o) =>
          o.id === drag.primary.id
            ? snap
              ? { ...o, x: snap.x, y: snap.y, angle: snap.angle }
              : { ...o, x: this._snap(rawX), y: this._snap(rawY) }
            : o
        );
        this._emitFloor({ openings });
        return;
      }
    }

    // Everything else (single or group): translate all selected by a grid-snapped delta
    // derived from the primary element's reference point.
    const ref = drag.orig.get(`${drag.primary.kind}:${drag.primary.id}`);
    if (!ref) return;
    // Any fixed vertex works as the delta-tracking reference for a whole-
    // polygon (Area) drag — every point moves by the same delta regardless.
    const refX = ref.kind === "wall" ? ref.x1 : ref.kind === "polygon" ? ref.points[0]!.x : ref.x;
    const refY = ref.kind === "wall" ? ref.y1 : ref.kind === "polygon" ? ref.points[0]!.y : ref.y;
    const dx = this._snap(refX + (p.x - drag.start.x)) - refX;
    const dy = this._snap(refY + (p.y - drag.start.y)) - refY;
    let patch = this._applyDelta(dx, dy, drag.orig);
    // Whole-wall drag: shared corners of neighboring walls follow (issue #30),
    // unless Alt detaches or the neighbor is itself part of the selection
    // (then it already translated with the group).
    if (drag.attached?.length && !p.altKey) {
      const walls = (patch.walls ?? f.walls).map((w) => {
        let out = w;
        for (const a of drag.attached!) {
          if (a.id !== w.id || drag.orig.has(`wall:${a.id}`)) continue;
          out = a.end === 1
            ? { ...out, x1: a.x0 + dx, y1: a.y0 + dy }
            : { ...out, x2: a.x0 + dx, y2: a.y0 + dy };
        }
        return out;
      });
      patch = { ...patch, walls };
    }
    this._emitFloor(patch);
  }

  /** Translate every snapshotted element by (dx, dy). */
  private _applyDelta(dx: number, dy: number, orig: Map<string, OrigPos>): Partial<Floor> {
    return applyDelta(this._floor(), dx, dy, orig);
  }

  // ---- overlay drag for items & texts (HTML, not SVG) --------------------

  private _onOverlayDown(ev: PointerEvent, sel: OverlaySel): void {
    if (this._tool !== "select") return;
    ev.stopPropagation();
    // preventDefault suppresses native mousedown focusing, so focus explicitly.
    ev.preventDefault();
    if (this._gesturePointer !== null) return;
    this._canvasWrap?.focus({ preventScroll: true });
    const pick = this._resolvePick(ev, sel);
    if (!this._layerSelectable(pick)) return;
    this._selectForPointer(ev, pick);
    this._drag = {
      primary: pick,
      start: this._toVirtual(ev, false),
      orig: this._snapshotSelection(),
    };
    this._gesturePointer = ev.pointerId;
    this._capturePointer(ev, ev.currentTarget as Element);
  }

  private _onOverlayMove(ev: PointerEvent): void {
    if (this._foreignPointer(ev)) return;
    if (ev.buttons === 0 && this._drag) {
      // Missed pointerup (see _onCanvasMove) — cancel rather than chase.
      this._cancelGesture();
      return;
    }
    if (this._drag) this._dragMoves.push({ ...this._toVirtual(ev, false), altKey: ev.altKey });
  }

  private _onOverlayUp(ev: PointerEvent): void {
    if (this._foreignPointer(ev)) return;
    this._dragMoves.settle();
    this._gesturePointer = null;
    if (this._drag) {
      this._drag = null;
      this._releasePointer(ev, ev.currentTarget as Element);
      this._flushDrag();
    }
  }

  // ---- element creation / mutation ---------------------------------------

  private _addOpening(type: OpeningType, x: number, y: number): void {
    const f = this._floor();
    // A skylight is a hole in the ceiling, so there is no wall to drop it onto
    // and none to take an angle from: it lands where you clicked, square to
    // the plan, and stays there. Every other opening still snaps.
    const skylight = type === "skylight";
    const snap = skylight ? undefined : snapToWall(x, y, f.walls, WALL_SNAP);
    // A door, window or passage belongs in a wall (issue #428). A click out of
    // reach of every wall used to leave one floating at angle 0, drawn in 3D
    // as a free-standing leaf; now it places nothing, keeps the tool, and says
    // why in the context bar. Openings already floating in a saved plan, or
    // dragged off a wall, are untouched — this is only the click that creates.
    if (!skylight && !snap) {
      this._openingMiss = type;
      return;
    }
    this._openingMiss = null;
    const o: Opening = {
      id: uid(type),
      type,
      x: snap?.x ?? x,
      y: snap?.y ?? y,
      // User-editable from the door/window context bar so opening size can be
      // set BEFORE placing (the previous hardcoded 60 forced place-then-resize).
      length: skylight ? this._defaultSkylightLength : this._defaultOpeningLength,
      angle: snap?.angle ?? 0,
      // Its second side, which only a skylight has. Written out rather than
      // left to the default so the very first drag of the Width field has
      // something to move, and so the plan says what it drew.
      ...(skylight ? { width: this._defaultSkylightWidth } : {}),
    };
    this._commitFloor({ openings: [...f.openings, o] });
    this._selection = [{ kind: "opening", id: o.id }];
    this._tool = "select";
  }

  private _addItem(kind: ItemKind): void {
    const it: FloorItem = {
      id: uid("item"),
      entity: "",
      x: this._snap(this._config.width / 2),
      y: this._snap(this._config.height / 2),
      kind,
      showState: kind === "sensor",
      showIcon: true,
      size: DEFAULT_ITEM_SIZE,
    };
    this._commitFloor({ items: [...this._floor().items, it] });
    this._selection = [{ kind: "item", id: it.id }];
    this._tool = "select";
  }

  private _addFurniture(type: string): void {
    const size = symbolSize(type, this._symbols());
    const f: Furniture = {
      id: uid("furn"),
      type,
      x: this._snap(this._config.width / 2),
      y: this._snap(this._config.height / 2),
      w: size.w,
      h: size.h,
      angle: 0,
    };
    this._commitFloor({ furniture: [...this._floor().furniture, f] });
    this._selection = [{ kind: "furniture", id: f.id }];
    this._tool = "select";
  }

  /**
   * Drop a new Tracker on the active floor sized to the user's drag and
   * select it so the per-element editor (entity pickers + sensor ranges) is
   * immediately reachable. Tool switches back to Select so the user can
   * configure / move the new tracker without re-dragging.
   */
  private _addTracker(x: number, y: number, w: number, h: number): void {
    const tr: Tracker = {
      id: uid("tracker"),
      x,
      y,
      w,
      h,
      angle: 0,
      dotSize: DEFAULT_TRACKER_DOT_SIZE,
    };
    this._commitFloor({ trackers: [...(this._floor().trackers ?? []), tr] });
    this._selection = [{ kind: "tracker", id: tr.id }];
    this._tool = "select";
  }

  /** Close the in-progress Area or Roof draft into a committed polygon and select it. */
  private _finishArea(): void {
    if (!this._draftArea || this._draftArea.points.length < 3) return;
    if (this._tool === "roof") {
      const defaultWallHeight = this._config?.wallHeight ?? 60;
      const roof: Roof = {
        id: uid("roof"),
        type: "gable",
        points: this._draftArea.points,
        height: Math.round(defaultWallHeight * 0.6),
      };
      this._commitFloor({ roofs: [...(this._floor().roofs ?? []), roof] });
      this._selection = [{ kind: "roof", id: roof.id }];
    } else {
      const area: Area = { id: uid("area"), points: this._draftArea.points, showName: true };
      this._commitFloor({ areas: [...(this._floor().areas ?? []), area] });
      this._selection = [{ kind: "area", id: area.id }];
    }
    this._draftArea = null;
    this._areaHover = null;
    this._tool = "select";
  }

  private _clearAreaDragTimer(): void {
    if (this._areaDragTimer === null) return;
    clearTimeout(this._areaDragTimer);
    this._areaDragTimer = null;
  }

  private _roomWallSegments(floor: Floor): Wall[] {
    return (floor.areas ?? []).flatMap((area) =>
      rectAreaSideWalls(area.id, area.points, area.sideWalls ?? {}).filter((wall) => !wall.divider)
    );
  }

  private _updateAreaRectangleDraft(target: AreaPoint): void {
    const start = this._areaDragStart;
    if (!start) return;
    const snapped = { x: this._snap(target.x), y: this._snap(target.y) };
    const rawPoints = rectAreaPoints({ x0: start.x, y0: start.y, x1: snapped.x, y1: snapped.y });
    if (this._tool === "roof") {
      this._draftArea = { points: rawPoints };
    } else {
      this._draftArea = {
        points: rectAreaClamp(
          rawPoints,
          this._floor().areas ?? [],
          { dx: snapped.x - start.x, dy: snapped.y - start.y }
        ),
      };
    }
  }

  /** Add one polygon vertex, or close the draft when clicking its start. */
  private _addAreaPoint(pt: AreaPoint): void {
    if (!this._draftArea) {
      this._draftArea = { points: [pt] };
      return;
    }
    const pts = this._draftArea.points;
    const first = pts[0]!;
    if (pts.length >= 3 && Math.hypot(pt.x - first.x, pt.y - first.y) <= ENDPOINT_SNAP) {
      this._finishArea();
      return;
    }
    const last = pts[pts.length - 1]!;
    if (pt.x !== last.x || pt.y !== last.y) {
      this._draftArea = { points: [...pts, pt] };
    }
  }

  private _addText(): void {
    const t: FloorText = {
      id: uid("text"),
      x: this._snap(this._config.width / 2),
      y: this._snap(this._config.height / 2),
      text: "Label",
      size: DEFAULT_TEXT_SIZE,
    };
    this._commitFloor({ texts: [...this._floor().texts, t] });
    this._selection = [{ kind: "text", id: t.id }];
    this._tool = "select";
  }

  private _addPanel(): void {
    const f = this._floor();
    const p: FloorInfoPanel = {
      id: uid("panel"),
      x: this._snap(this._config.width / 2),
      y: this._snap(this._config.height / 2),
      title: "Panel",
      style: "card",
      // Linked to the room it sits in (or the nearest one), so a new panel
      // gets a leader line straight away.
      targetType: "area",
      showLeaderLine: true,
      showIn2D: true,
      showIn3D: true,
      metrics: [],
    };
    this._commitFloor({ panels: [...floorPanels(f), p] });
    this._selection = [{ kind: "panel", id: p.id }];
    this._tool = "select";
  }

  private _deleteSelected(): void {
    const selectedWallSegment = this._selectedWallSegment;
    if (selectedWallSegment) {
      const f = this._floor();
      const area = (f.areas ?? []).find((candidate) => candidate.id === selectedWallSegment.areaId);
      if (!area) {
        this._clearSelectedWallSegment();
        return;
      }
      const nextArea = removeAreaWallSegment(area, selectedWallSegment.side, selectedWallSegment.segmentIndex);
      if (!nextArea) {
        this._clearSelectedWallSegment();
        return;
      }
      this._updateArea(area.id, { sideWalls: nextArea.sideWalls });
      this._clearSelectedWallSegment();
      return;
    }
    if (!this._selection.length) return;
    const f = this._floor();
    const wIds = this._idsOfKind("wall");
    const oIds = this._idsOfKind("opening");
    const iIds = this._idsOfKind("item");
    const tIds = this._idsOfKind("text");
    const fIds = this._idsOfKind("furniture");
    const trIds = this._idsOfKind("tracker");
    const aIds = this._idsOfKind("area");
    const rIds = this._idsOfKind("roof");
    const pIds = this._idsOfKind("panel");
    this._commitFloor({
      walls: f.walls.filter((w) => !wIds.has(w.id)),
      openings: f.openings.filter((o) => !oIds.has(o.id)),
      items: f.items.filter((i) => !iIds.has(i.id)),
      texts: f.texts.filter((t) => !tIds.has(t.id)),
      furniture: f.furniture.filter((fu) => !fIds.has(fu.id)),
      trackers: (f.trackers ?? []).filter((tr) => !trIds.has(tr.id)),
      areas: (f.areas ?? []).filter((a) => !aIds.has(a.id)),
      roofs: (f.roofs ?? []).filter((r) => !rIds.has(r.id)),
      panels: floorPanels(f).filter((p) => !pIds.has(p.id)),
    });
    this._clearSel();
  }

  // ---- clipboard (copy / paste / duplicate) ------------------------------

  private _copy(): void {
    if (!this._selection.length) return;
    const f = this._floor();
    const wIds = this._idsOfKind("wall");
    const oIds = this._idsOfKind("opening");
    const iIds = this._idsOfKind("item");
    const tIds = this._idsOfKind("text");
    const fIds = this._idsOfKind("furniture");
    const trIds = this._idsOfKind("tracker");
    const aIds = this._idsOfKind("area");
    const rIds = this._idsOfKind("roof");
    const pIds = this._idsOfKind("panel");
    this._clipboard = structuredClone({
      walls: f.walls.filter((w) => wIds.has(w.id)),
      openings: f.openings.filter((o) => oIds.has(o.id)),
      items: f.items.filter((it) => iIds.has(it.id)),
      texts: f.texts.filter((t) => tIds.has(t.id)),
      furniture: f.furniture.filter((fu) => fIds.has(fu.id)),
      trackers: (f.trackers ?? []).filter((tr) => trIds.has(tr.id)),
      areas: (f.areas ?? []).filter((a) => aIds.has(a.id)),
      roofs: (f.roofs ?? []).filter((r) => rIds.has(r.id)),
      panels: floorPanels(f).filter((p) => pIds.has(p.id)),
    });
  }

  /** Paste the clipboard onto the active floor, offset by one snap step, with fresh ids. */
  private _paste(): void {
    if (!this._clipboard) return;
    const cb = structuredClone(this._clipboard);
    // Offset by the resolved snap so paste lands on the same step as drag.
    // Fall back to the grid when snap is explicitly off (`0`) to avoid overlap.
    const off = this._resolvedSnap || this.grid;
    const f = this._floor();
    // A pasted copy is never pinned (issue #191). It lands offset from the
    // original and the first thing anyone does with it is put it somewhere —
    // inheriting the lock would hand back a copy that cannot be moved into
    // place, which reads as the paste being broken rather than as a lock.
    const loose = { locked: undefined };
    const newWalls: Wall[] = cb.walls.map((w) => ({
      ...w,
      ...loose,
      id: uid("wall"),
      x1: w.x1 + off,
      y1: w.y1 + off,
      x2: w.x2 + off,
      y2: w.y2 + off,
    }));
    const newOpenings: Opening[] = cb.openings.map((o) => ({
      ...o,
      ...loose,
      id: uid(o.type),
      x: o.x + off,
      y: o.y + off,
    }));
    const newItems: FloorItem[] = cb.items.map((it) => ({
      ...it,
      ...loose,
      id: uid("item"),
      x: it.x + off,
      y: it.y + off,
    }));
    const newTexts: FloorText[] = cb.texts.map((t) => ({
      ...t,
      ...loose,
      id: uid("text"),
      x: t.x + off,
      y: t.y + off,
    }));
    const newFurn: Furniture[] = cb.furniture.map((fu) => ({
      ...fu,
      ...loose,
      id: uid("furn"),
      x: fu.x + off,
      y: fu.y + off,
    }));
    const newTrackers: Tracker[] = (cb.trackers ?? []).map((tr) => ({
      ...tr,
      ...loose,
      id: uid("tracker"),
      x: tr.x + off,
      y: tr.y + off,
    }));
    const newAreas: Area[] = (cb.areas ?? []).map((a) => ({
      ...a,
      ...loose,
      id: uid("area"),
      points: a.points.map((p) => ({ x: p.x + off, y: p.y + off })),
    }));
    const newRoofs: Roof[] = (cb.roofs ?? []).map((r) => ({
      ...r,
      ...loose,
      id: uid("roof"),
      points: r.points.map((p) => ({ x: p.x + off, y: p.y + off })),
    }));
    const newPanels: FloorInfoPanel[] = (cb.panels ?? []).map((p: FloorInfoPanel) => ({
      ...p,
      ...loose,
      id: uid("panel"),
      x: p.x + off,
      y: p.y + off,
    }));
    this._commitFloor({
      walls: [...f.walls, ...newWalls],
      openings: [...f.openings, ...newOpenings],
      items: [...f.items, ...newItems],
      texts: [...f.texts, ...newTexts],
      furniture: [...f.furniture, ...newFurn],
      trackers: [...(f.trackers ?? []), ...newTrackers],
      areas: [...(f.areas ?? []), ...newAreas],
      roofs: [...(f.roofs ?? []), ...newRoofs],
      panels: [...floorPanels(f), ...newPanels],
    });
    this._selection = [
      ...newWalls.map((w) => ({ kind: "wall" as const, id: w.id })),
      ...newOpenings.map((o) => ({ kind: "opening" as const, id: o.id })),
      ...newItems.map((it) => ({ kind: "item" as const, id: it.id })),
      ...newTexts.map((t) => ({ kind: "text" as const, id: t.id })),
      ...newFurn.map((fu) => ({ kind: "furniture" as const, id: fu.id })),
      ...newTrackers.map((tr) => ({ kind: "tracker" as const, id: tr.id })),
      ...newAreas.map((a) => ({ kind: "area" as const, id: a.id })),
      ...newRoofs.map((r) => ({ kind: "roof" as const, id: r.id })),
      ...newPanels.map((p) => ({ kind: "panel" as const, id: p.id })),
    ];
    this._tool = "select";
  }

  private _duplicate(): void {
    this._copy();
    this._paste();
  }

  /**
   * Pin (or release) every selected element (issue #191). One history entry
   * for the whole selection, since it is one press.
   *
   * `undefined` rather than `false` when releasing: unlocked is the default,
   * so a released element goes back to saying nothing about it rather than
   * leaving `locked: false` behind in the YAML.
   */
  private _setLocked(locked: boolean): void {
    if (!this._selection.length) return;
    const f = this._floor();
    // `undefined` rather than `false` when releasing: unlocked is the default,
    // so a released element goes back to saying nothing about it rather than
    // leaving `locked: false` behind in the YAML.
    const flag = locked || undefined;
    const set = <T extends { id: string; locked?: boolean }>(xs: readonly T[], kind: SelKind) => {
      const ids = this._idsOfKind(kind);
      return xs.map((x) => (ids.has(x.id) ? { ...x, locked: flag } : x));
    };
    // One _commitFloor for the whole selection — one press, one undo step.
    this._commitFloor({
      walls: set(f.walls, "wall"),
      openings: set(f.openings, "opening"),
      items: set(f.items, "item"),
      texts: set(f.texts, "text"),
      furniture: set(f.furniture, "furniture"),
      trackers: set(f.trackers ?? [], "tracker"),
      areas: set(f.areas ?? [], "area"),
      roofs: set(f.roofs ?? [], "roof"),
    });
  }

  // ---- floors -------------------------------------------------------------

  /** Add a floor that reuses the current floor's walls (fresh ids) and nothing else. */
  private _addFloor(): void {
    const walls = this._floor().walls.map((w) => ({ ...w, id: uid("wall") }));
    const n = (this._config.floors?.length ?? 1) + 1;
    const floor = makeFloor(`Floor ${n}`, walls);
    const floors = [...(this._config.floors ?? []), floor];
    // Make the new floor active *before* committing so that a synchronous
    // config-changed -> setConfig round-trip keeps the new floor selected.
    this._activeFloorId = floor.id;
    this._clearSel();
    this._commit({ ...this._config, floors });
  }

  private _switchFloor(id: string): void {
    if (id === this._activeFloorId) return;
    this._activeFloorId = id;
    this._clearSel();
    this._endTraceMode();
  }

  /**
   * Move the active floor one step up/down the list (issue #66) — the safe
   * alternative to reordering floor blocks by hand in YAML. Commits through
   * history, so a mis-move is one Ctrl+Z away.
   */
  private _moveFloor(delta: -1 | 1): void {
    const next = moveFloor(this._config.floors ?? [], this._activeFloorId, delta);
    if (next) this._commit({ ...this._config, floors: next });
  }

  private _renameFloor(id: string, name: string): void {
    this._commit({
      ...this._config,
      floors: (this._config.floors ?? []).map((f) => (f.id === id ? { ...f, name } : f)),
    });
  }

  /**
   * Link the active floor to a Home Assistant floor (issue #24). Linking also
   * names the floor after the HA floor — the point of the association — while
   * a later manual rename sticks (we never re-sync silently). Unlinking keeps
   * the current name.
   */
  private _linkHaFloor(haFloorId: string): void {
    const ha = haFloorsOf(this.hass).find((f) => f.floor_id === haFloorId);
    this._commit({
      ...this._config,
      floors: (this._config.floors ?? []).map((f) =>
        f.id === this._activeFloorId
          ? { ...f, haFloor: ha?.floor_id, ...(ha ? { name: ha.name } : {}) }
          : f
      ),
    });
  }

  /** HA-floor link row for the floor gear popover; hidden when HA exposes no floors. */
  private _renderHaFloorRow(floor: Floor): TemplateResult {
    const haFloors = haFloorsOf(this.hass);
    if (!haFloors.length) return html`${nothing}`;
    return html`
      <div class="pop-row">
        <label>HA floor</label>
        <select
          .value=${floor?.haFloor ?? ""}
          @change=${(e: Event) => this._linkHaFloor((e.target as HTMLSelectElement).value)}
        >
          <option value="" ?selected=${!floor?.haFloor}>(not linked)</option>
          ${haFloors.map(
            (f) =>
              html`<option value=${f.floor_id} ?selected=${floor?.haFloor === f.floor_id}>
                ${f.name}
              </option>`
          )}
        </select>
      </div>
    `;
  }

  private _deleteFloor(): void {
    const floors = this._config.floors ?? [];
    if (floors.length <= 1) return;
    const idx = floors.findIndex((f) => f.id === this._activeFloorId);
    const deleted = this._activeFloorId;
    this._setTrace(undefined, deleted);
    this._endTraceMode();
    this._refFloors = new Map([...this._refFloors].filter(([id, ref]) => id !== deleted && ref.floorId !== deleted));
    this._traceBusy = this._traceLoads.size > 0;
    const remaining = floors.filter((f) => f.id !== deleted);
    this._commit({ ...this._config, floors: remaining });
    this._activeFloorId = remaining[Math.max(0, idx - 1)].id;
    this._clearSel();
  }

  private _updateWall(id: string, partial: Partial<Wall>): void {
    this._commitFloor({
      walls: this._floor().walls.map((w) => (w.id === id ? { ...w, ...partial } : w)),
    });
  }

  private _updateOpening(id: string, partial: Partial<Opening>): void {
    this._commitFloor({
      openings: this._floor().openings.map((o) => (o.id === id ? { ...o, ...partial } : o)),
    });
  }

  private _updateItem(id: string, partial: Partial<FloorItem>): void {
    this._commitFloor({
      items: this._floor().items.map((it) => (it.id === id ? { ...it, ...partial } : it)),
    });
  }

  private _updateText(id: string, partial: Partial<FloorText>): void {
    this._commitFloor({
      texts: this._floor().texts.map((t) => (t.id === id ? { ...t, ...partial } : t)),
    });
  }

  private _updateFurniture(id: string, partial: Partial<Furniture>): void {
    this._commitFloor({
      furniture: this._floor().furniture.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...partial };
        if (partial.visibility === undefined && "visibility" in partial) {
          delete next.visibility;
        }
        return next;
      }),
    });
  }

  private _updateTracker(id: string, partial: Partial<Tracker>): void {
    this._commitFloor({
      trackers: (this._floor().trackers ?? []).map((t) =>
        t.id === id ? { ...t, ...partial } : t
      ),
    });
  }

  private _updateArea(id: string, partial: Partial<Area>): void {
    this._commitFloor({
      areas: (this._floor().areas ?? []).map((a) => (a.id === id ? { ...a, ...partial } : a)),
    });
  }

  private _updateRoof(id: string, partial: Partial<Roof>): void {
    this._commitFloor({
      roofs: (this._floor().roofs ?? []).map((r) => (r.id === id ? { ...r, ...partial } : r)),
    });
  }

  private _updatePanel(id: string, partial: Partial<FloorInfoPanel>): void {
    this._commitFloor({
      panels: floorPanels(this._floor()).map((p) => (p.id === id ? { ...p, ...partial } : p)),
    });
  }

  private _createRoofFromArea(a: Area): void {
    const defaultWallHeight = this._config?.wallHeight ?? 60;
    const roof: Roof = {
      id: uid("roof"),
      type: "gable",
      points: a.points.map((p) => ({ ...p })),
      height: Math.round(defaultWallHeight * 0.6),
    };
    this._commitFloor({
      roofs: [...(this._floor().roofs ?? []), roof],
    });
    this._selection = [{ kind: "roof", id: roof.id }];
  }

  private _elementsUnderRoof(r: Roof): {
    areas: Area[];
    items: FloorItem[];
    furniture: Furniture[];
    trackers: Tracker[];
  } {
    const floor = this._floor();
    const rc = polygonCentroid(r.points);
    const areas = (floor.areas ?? []).filter((a) => {
      const ac = polygonCentroid(a.points);
      return (
        pointInPolygon(r.points, ac.x, ac.y) ||
        a.points.some((p) => pointInPolygon(r.points, p.x, p.y)) ||
        pointInPolygon(a.points, rc.x, rc.y) ||
        r.points.some((p) => pointInPolygon(a.points, p.x, p.y))
      );
    });
    const items = (floor.items ?? []).filter((it) => pointInPolygon(r.points, it.x, it.y));
    const furniture = (floor.furniture ?? []).filter((fu) => pointInPolygon(r.points, fu.x, fu.y));
    const trackers = (floor.trackers ?? []).filter((tr) =>
      pointInPolygon(r.points, tr.x + tr.w / 2, tr.y + tr.h / 2)
    );
    return { areas, items, furniture, trackers };
  }

  private _roofsOverArea(a: Area): Roof[] {
    const ac = polygonCentroid(a.points);
    return (this._floor().roofs ?? []).filter((r) => {
      const rc = polygonCentroid(r.points);
      return (
        pointInPolygon(r.points, ac.x, ac.y) ||
        a.points.some((p) => pointInPolygon(r.points, p.x, p.y)) ||
        pointInPolygon(a.points, rc.x, rc.y) ||
        r.points.some((p) => pointInPolygon(a.points, p.x, p.y))
      );
    });
  }

  private _roofsOverPoint(x: number, y: number): Roof[] {
    return (this._floor().roofs ?? []).filter((r) => pointInPolygon(r.points, x, y));
  }

  private _renderRoofChips(roofs: readonly Roof[], label = "Roof above:"): TemplateResult | typeof nothing {
    if (!roofs.length) return nothing;
    return html`
      <div class="related-elements">
        <div class="related-label">${label}</div>
        <div class="related-chips">
          ${roofs.map(
            (r) => html`
              <button
                class="chip-btn"
                title="Select this roof"
                @click=${() => {
                  this._selection = [{ kind: "roof", id: r.id }];
                  this._liveEditKey = null;
                }}
              >
                <ha-icon icon="mdi:home-outline"></ha-icon>
                ${`Roof · ${r.type ? r.type.charAt(0).toUpperCase() + r.type.slice(1) : "Roof"}`}
              </button>
            `
          )}
        </div>
      </div>
    `;
  }

  /** Drop the HA-area link but keep the name the user sees on the plan. */
  private _unlinkHaArea(id: string): void {
    this._updateArea(id, { haArea: undefined });
  }

  /**
   * Status line under the Area's name field. The name doubles as the HA-area
   * link (see {@link areaNamePatch}), so the resulting association would
   * otherwise be invisible: this shows a "Linked" chip whenever `haArea` is
   * set, with an unlink button for the one intent the merged field can't
   * express — keeping the name while dropping the link.
   */
  private _renderAreaLinkRow(a: Area, haAreas: HaAreaInfo[]): TemplateResult {
    const linked = a.haArea ? haAreas.find((ha) => ha.area_id === a.haArea) : undefined;
    return html`
      <div class="row wide area-name-status">
        <label></label>
        ${a.haArea
          ? html`<span
              class="ha-link-chip"
              title=${`Linked to the Home Assistant area "${linked?.name ?? a.haArea}"`}
            >
              <ha-icon icon="mdi:link-variant"></ha-icon>Linked
              <button
                class="unlink"
                title="Keep this name but unlink the Home Assistant area"
                @click=${() => this._unlinkHaArea(a.id)}
              >
                <ha-icon icon="mdi:close"></ha-icon>
              </button>
            </span>`
          : html`<span class="hint"
              >${haAreas.length
                ? "Name this room after a Home Assistant area to link it."
                : "No Home Assistant areas available."}</span
            >`}
      </div>
    `;
  }

  /**
   * The editor's colour control: a swatch that edits live as you drag, plus a
   * text box for theme variables and named colours, committed on change.
   * Emptying the text box clears the override.
   *
   * Every colour in this editor is one of these. It lived as eight copies of
   * the same markup before the colour rules below needed a ninth.
   */
  /**
   * The plan's named colours (issue #265), usable and deduped.
   */
  private _palette(): PaletteColor[] {
    return paletteEntries(this._config?.palette);
  }

  /**
   * The dropdown that puts a named colour into a colour field, or `nothing`
   * when the plan has no palette.
   *
   * Rendering nothing is the point of the empty case: a plan that never names a
   * colour should see the editor it saw before this feature existed, not a
   * dropdown with one greyed-out entry in it. The control appears the moment
   * the first name is added under Project and disappears with the last.
   *
   * Choosing a name stores a `var()` reference rather than the colour itself,
   * which is what makes the link live — see `src/palette.ts`. Choosing "Custom"
   * writes back the colour the name currently resolves to, so leaving the
   * palette breaks the link without changing what is on screen.
   */
  private _renderPalettePicker(
    value: string | undefined,
    onCommit: (color: string | undefined) => void
  ): TemplateResult | typeof nothing {
    const palette = this._palette();
    if (!palette.length) return nothing;
    // Only a slug the palette actually has counts as "on a name". A reference
    // to a name that is gone matches no <option>, so the browser falls back to
    // showing "Custom…" while this thought otherwise — and picking "Custom…"
    // would then commit the dangling value back unchanged, spending an undo
    // step on nothing. Reading it as custom is also what the plan shows, since
    // a dangling reference is not a colour.
    const slug = paletteRefSlug(value);
    const current = slug && palette.some((p) => paletteSlug(p.name) === slug) ? slug : undefined;
    // `.value` as well as `?selected`: the attribute only sets what the option
    // defaults to, and once the user has picked from this dropdown the option is
    // dirty and stops following it. Selecting another element, or undoing, would
    // otherwise leave the control showing a name the field is not on — and
    // picking "Custom…" from that stale state does nothing, because the field
    // was never on a name to leave.
    return html`
      <select
        class="palette-pick"
        title="Use one of the plan's named colours"
        .value=${current ?? ""}
        @change=${(e: Event) => {
          const slug = (e.target as HTMLSelectElement).value;
          if (!slug) {
            // Back to a literal: keep what is drawn, drop the link. Nothing to
            // do if the field was never on a name — committing the value it
            // already has would spend an undo step on no change.
            if (current) onCommit(resolvePaletteColor(value, palette) as string);
            return;
          }
          const hit = palette.find((p) => paletteSlug(p.name) === slug);
          if (hit) onCommit(paletteRef(hit.name));
        }}
      >
        <option value="" ?selected=${!current}>Custom…</option>
        ${palette.map(
          (p) => html`<option
            value=${paletteSlug(p.name)}
            ?selected=${paletteSlug(p.name) === current}
          >
            ${p.name}
          </option>`
        )}
      </select>
    `;
  }

  /**
   * What an `<input type="color">` should show for a stored value: the literal
   * colour a palette reference names, since the swatch cannot resolve a var()
   * and would sit on black instead.
   */
  private _swatchValue(value: string | undefined, fallback: string): string {
    const resolved = resolvePaletteColor(value, this._config?.palette);
    return typeof resolved === "string" && resolved ? resolved : fallback;
  }

  private _renderColorRow(opts: {
    label: string;
    value: string | undefined;
    /** Swatch colour shown when nothing is set — the effective default. */
    swatch: string;
    /** Text-box placeholder naming that default, e.g. "(primary)". */
    placeholder: string;
    onLive: (color: string) => void;
    onCommit: (color: string | undefined) => void;
    title?: string;
  }): TemplateResult {
    return html`
      <div class="row">
        <label title=${opts.title ?? nothing}>${opts.label}</label>
        <input
          type="color"
          title=${opts.title ?? nothing}
          .value=${this._swatchValue(opts.value, opts.swatch)}
          @input=${(e: Event) => opts.onLive((e.target as HTMLInputElement).value)}
        />
        <input
          type="text"
          placeholder=${opts.placeholder}
          .value=${opts.value ?? ""}
          @change=${(e: Event) => opts.onCommit((e.target as HTMLInputElement).value || undefined)}
        />
        ${this._renderPalettePicker(opts.value, opts.onCommit)}
      </div>
    `;
  }

  /**
   * An entity's `supported_features` bitmask, or 0 when it isn't in `hass`.
   * Handed to {@link openingForm} so its Tap field can name the default the
   * live card would take — which for a `cover` depends on whether it can
   * actually open and close.
   */
  private _supportedFeatures(id: string): number {
    return (this.hass?.states[id]?.attributes?.supported_features as number) ?? 0;
  }

  /**
   * The glyph a device shows when no state rule names one — what a rule's
   * empty icon box falls back to. Resolved exactly as the card resolves it,
   * with the rules removed so a currently-matching rule cannot report itself
   * as the default.
   */
  private _itemDefaultIcon(it: FloorItem): string {
    const st = it.entity ? this.hass?.states[it.entity] : undefined;
    return resolveItemIcon(
      { ...it, stateColor: undefined },
      st,
      it.entity ? this.hass?.entities?.[it.entity]?.icon : undefined
    );
  }

  /**
   * The device's default icon. State rules under Style can override it.
   *
   * Unlike the colour it stays on screen once rules exist, because rules do
   * *not* replace it: a rule with no icon of its own falls through to this
   * one, which is what lets someone colour by state without naming the same
   * glyph in every row. Hiding it would strand a setting that is still
   * drawing.
   */
  private _renderItemIconRow(it: FloorItem): TemplateResult {
    const title = "Icon for this device; state rules under Style can override it";
    return html`
      <div class="row wide">
        <label title=${title}>Icon</label>
        ${this._renderIconPicker(it.icon ?? "", (icon) => this._updateItem(it.id, { icon: icon || undefined }), {
          // The entity's own glyph, so leaving the box empty is visibly a
          // choice rather than a blank.
          placeholder: this._itemDefaultIcon(it),
          title,
        })}
      </div>
      ${it.stateColor?.length
        ? html`<p class="hint rule-note">Shown when no state rule specifies an icon.</p>`
        : nothing}
    `;
  }

  /**
   * Which fields each element panel's groups hold, in order.
   *
   * Declared as data rather than inline at the render site so the whole shape
   * of a panel can be read (and tested) in one place — every field a form
   * produces has to appear in exactly one group, or it silently stops being
   * editable.
   *
   * The criteria are the device panel's, applied to what each element actually
   * has: what it *is* first, then what it *reads*, then how it *looks*, then
   * what it *does*. Elements with only a couple of controls — a wall, a text —
   * are left ungrouped: a heading over a single field is chrome, not structure.
   */
  private static readonly OPENING_GROUPS = [
    // What it is, and how it is drawn.
    // `width` and `ceilingHeight` are the skylight's two; `openingForm` only
    // offers them for one, so they cost every other opening nothing but a
    // name in this list. `sill` is the same for a window.
    ["Shape", [
      "type",
      "motion",
      "length",
      "width",
      "ceilingHeight",
      "sill",
      "openingHeight", "paneCount", "doorPanelCount",
      ...Array.from({ length: 8 }, (_, i) => ["Height", "Material"].map(k => `doorPanel${i}${k}`)).flat(),
      ...Array.from({ length: 8 }, (_, i) => ["Height", "Motion", "Entity", "Invert"].map((key) => `pane${i}${key}`)).flat(),
      "sash",
      "sashSpan",
      "hinge",
      "opens",
      "slide",
      "style",
      "angle",
    ]],
    // Which contacts drive it — the opening's own, before the shutter's.
    ["What it reads", ["entity", "secondaryEntity", "tiltEntity", "tiltThreshold", "tiltFull", "invert"]],
    // How it behaves toward the sun (issue #177), which is neither shape nor
    // state but gets asked about as its own thing.
    ["Sunlight", ["glazed", "sunlight"]],
    // The shutter is a layer over the opening with its own entity, style,
    // side, second contact, badge and colour — so it gets its own group
    // rather than being scattered through the others.
    ["Shutter", [
      "shutterEntity",
      "shutterStyle",
      "shutterSide",
      "shutterSecondaryEntity",
      "shutterInvert",
      "showShutterIcon",
      "shutterIcon",
    ]],
    ["Badge", ["showIcon", "icon"]],
    // No fields of its own — the opening's accent is a colour row, not an
    // ha-form field. It is listed here so it lands in the same place in the
    // order as every other panel's Color group, rather than after Behavior.
    ["Color", []],
    ["Behavior", ["tapTarget", "tap_action", "hold_action", "double_tap_action"]],
  ] as const;

  private static readonly FURNITURE_GROUPS = [
    ["Shape", ["type", "hand", "w", "h", "height3d", "elevationFrom", "angle"]],
    ["What it reads", ["entity", "invert"]],
    // What clicking it does — a staircase that changes floor (issue #121).
    ["Behavior", ["goToFloor", "tap_action", "hold_action", "double_tap_action", "showIcon"]],
  ] as const;

  /** Project → View: one `projectDisplayForm`, in the order the fields render. */
  private static readonly DISPLAY_GROUPS = [
    [
      "View",
      [
        "view",
        "appearance",
        "showViewControls",
        "showExport",
        "furniture3d",
        "furnitureSeparateSection",
        "furnitureSectionHeight",
        "wallHeight",
        "wallOpacity",
      ],
    ],
    ["Rotation", ["rotation", "rotationPortrait", "rotationLandscape"]],
    ["Size", ["overlayScale", "overlayMinWidth", "compactHeader"]],
    ["Rooms", ["zoomedOverlayAuto", "zoomedOverlayScale", "roomFocusControls", "roomFocusInterval", "zoomControls"]],
  ] as const;

  private static readonly TRACKER_GROUPS = [
    ["Zone", ["w", "h", "x", "y", "angle"]],
    ["Marker", ["dotSize"]],
  ] as const;

  /** Flat headings within the selected category; no nested disclosure state. */
  private _renderGroup(title: string, ...content: unknown[]): TemplateResult {
    const pages = this._projectOpen ? PROJECT_PAGES : SELECTION_PAGES[this._primary()?.kind ?? "wall"];
    const active = this._projectOpen ? this._projectPage : this._selectionPage;
    if (!pages.find((page) => page.id === active)?.groups.includes(title)) return html`${nothing}`;
    const label = ({
      "What it reads": "Sensor readings", Behavior: "Tap, hold & double-tap",
      Look: "Plan style", Project: "Canvas", Color: "State colors",
      Floor: `Storey · ${this._floor().name}`,
      "Floor image": `Background · ${this._floor().name}`,
    } as Record<string, string>)[title] ?? title;
    const codeSwitch = title === "Behavior" && customElements.get("ha-yaml-editor")
      ? html`<button type="button" class="cfg-group-mode" aria-pressed=${this._actionYaml}
          @click=${() => { this._actionYaml = !this._actionYaml; this._actionYamlError = ""; }}
        >${this._actionYaml ? "Show visual editor" : "Show code editor"}</button>`
      : nothing;
    return html`<section class="cfg-group" data-group=${title}>
      <div class="cfg-group-head"><h3 class="cfg-group-title">${label}</h3>${codeSwitch}</div>${content}
    </section>`;
  }

  /** Tabs and in-panel shortcuts share draft, scroll and keyboard-focus handling. */
  private async _choosePage(id: string, project = false): Promise<void> {
    this._numberDraft = undefined;
    this._activeConditionsRef = undefined;
    if (project) this._projectPage = id;
    else this._selectionPage = id;
    this.renderRoot.querySelector<HTMLElement>(".side")?.scrollTo({ top: 0 });
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(`#${project ? "project" : "object"}-category-${id}`)?.focus({ preventScroll: true });
  }

  private _renderPagePicker(pages: readonly InspectorPage[], project: boolean): TemplateResult | typeof nothing {
    if (pages.length < 2) return nothing;
    const active = project ? this._projectPage : this._selectionPage;
    const prefix = project ? "project" : "object";
    return html`<div class="settings-category ${pages.length === 4 ? "two-columns" : ""}"
      role="tablist" aria-label=${project ? "Project settings" : "Object settings"}
      @keydown=${(event: KeyboardEvent) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const index = pages.findIndex((page) => page.id === active);
        const next = event.key === "Home" ? 0 : event.key === "End" ? pages.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + pages.length) % pages.length;
        void this._choosePage(pages[next].id, project);
      }}>
      ${pages.map((page) => html`<button role="tab" id=${`${prefix}-category-${page.id}`}
        data-page=${page.id} aria-selected=${active === page.id} tabindex=${active === page.id ? 0 : -1}
        aria-controls=${`${prefix}-settings-page`} title=${page.hint ?? page.label}
        @click=${() => this._choosePage(page.id, project)}>${page.label}</button>`)}
    </div>`;
  }

  /**
   * A device's other entities (issue #180): every reading beyond its own
   * state, added one at a time with "+ Add entity" rather than by putting four
   * entity dropdowns on every device that will never use them.
   *
   * Plain rows rather than `ha-form` fields for the same reason the state
   * rules are: the list is repeatable and `ha-form` has no selector for that.
   *
   * The attribute box is offered on every row, not only once an entity is
   * picked, because a row with an attribute and *no* entity is a real and
   * useful configuration — it reads that attribute off the device's own
   * entity, which is how one climate shows four of its own numbers. It is HA's
   * own attribute picker, so it lists what that entity actually has.
   */
  private _renderItemReadings(it: FloorItem): TemplateResult {
    // The pool as the card sees it, legacy pair included — so a device
    // configured before #180 shows its second entity here as the first row
    // rather than as an invisible extra the editor cannot reach.
    const list = itemReadings(it);
    // Writing the list writes the *whole* pool into `readings` and clears the
    // legacy keys, which is the migration: touch a device once and its config
    // stops using the old spelling. Done here rather than as a config-wide
    // upgrade so nothing rewrites a plan the user has not edited.
    const commit = (next: ItemReading[]): void =>
      this._updateItem(it.id, {
        readings: next.length ? next : undefined,
        secondaryEntity: undefined,
        secondaryAttribute: undefined,
        // `badgeEntity: "secondary"` meant index 0, which is where the legacy
        // pair still is — restate it as the index so the old spelling does not
        // outlive the keys it referred to.
        ...(it.badgeEntity === "secondary" ? { badgeEntity: 0 } : {}),
      });
    const patch = (i: number, part: Partial<ItemReading>): void =>
      commit(list.map((r, j) => (j === i ? { ...r, ...part } : r)));
    return html`
      <div class="row wide">
        <label title="Further entities and attributes whose readings join this device's label line"
          >Other entities</label
        >
      </div>
      ${list.map(
        (reading, i) => html`
          <div class="row wide item-reading">
            ${this._renderEntityPicker(
              reading.entity ?? "",
              (entity) => patch(i, { entity: entity || undefined }),
              undefined,
              // Scoped to the room the device sits in, exactly as its own
              // entity picker is — an extra reading is as likely to come from
              // the same room as the first one.
              this._areaEntitiesAt(it.x, it.y)?.entities
            )}
            ${this._renderAttributePicker(
              reading.entity || it.entity,
              reading.attribute ?? "",
              (attribute) => patch(i, { attribute: attribute || undefined }),
              "Read this attribute instead of the state — with no entity beside it, from this device's own entity"
            )}
            <button
              class="rule-remove"
              aria-label="Remove entity"
              title="Remove this entity"
              @click=${() => commit(list.filter((_, j) => j !== i))}
            >
              <ha-icon icon="mdi:close"></ha-icon>
            </button>
          </div>
          <!-- Under its own entity, because it is about that entity and not
               about the device: an entity can be bound for the badge to read
               and kept out of the label text. -->
          <div class="row wide reading-show">
            <!-- The input is *inside* its label rather than paired to it by
                 id: the only id available here is the element's own, which
                 comes from config and can be anything, so a generated "for"
                 would be invalid or duplicated exactly when someone
                 hand-writes their YAML. Wrapping needs no id, and clicking
                 the words toggles the box either way. -->
            <label>
              <input
                type="checkbox"
                title="Off keeps this entity bound — the badge can still read it — without printing it in the label"
                .checked=${reading.showState !== false}
                @change=${(e: Event) =>
                  patch(i, {
                    // `true` is the default, so it stays out of the YAML.
                    showState: (e.target as HTMLInputElement).checked ? undefined : false,
                  })}
              />
              Show on label
            </label>
            <span class="hint"
              >${reading.showState === false
                ? "Bound but not printed — the badge can still read it."
                : "Its value joins the label line."}</span
            >
          </div>
        `
      )}
      <div class="row wide state-color-add">
        <button @click=${() => commit([...list, {}])}>
          <ha-icon icon="mdi:plus"></ha-icon>Add entity
        </button>
      </div>
      ${list.length
        ? html`<p class="hint rule-note">
            These show whether or not the device's own "Show state" above is on
            — that toggle is about the device's entity, not about these. Use
            each row's own "Show on label" to keep one bound without printing it.
          </p>`
        : nothing}
    `;
  }

  /**
   * The "Color by state" block (issues #68, #79, #82): a list of rules, each
   * one a condition and a colour, plus an "Add rule" button.
   *
   * A rule's condition is either a numeric threshold or an exact state, chosen
   * per row — the two ways an entity's value comes back. A rule with neither is
   * the fallback, and reads as "otherwise" in the UI.
   *
   * These are plain rows rather than `ha-form` fields: the list is repeatable
   * and ha-form has no selector for that (its `object` selector is a raw YAML
   * box). Colours are the one part of this editor that was always hand-rolled,
   * so the block still matches its neighbours.
   */
  private _renderStateColorRules(
    rules: StateColorRule[] | undefined,
    onChange: (next: StateColorRule[] | undefined) => void,
    opts?: { icons?: boolean; iconPlaceholder?: string }
  ): TemplateResult {
    const list = rules ?? [];
    const patch = (i: number, part: Partial<StateColorRule>): void => {
      const next = list.map((r, j) => (j === i ? { ...r, ...part } : r));
      onChange(next);
    };
    return html`
      <div class="row wide state-colors">
        <label
          title=${opts?.icons
            ? "Color the badge — and optionally swap its icon — by what the entity reads"
            : "Color the element by what its entity reads"}
          >${opts?.icons ? "Color & icon by state" : "Color by state"}</label
        >
      </div>
      ${list.map((rule, i) => {
        const mode = typeof rule.state === "string" ? "state" : typeof rule.above === "number" ? "above" : "else";
        return html`
          <div class="row wide state-color-rule">
            <select
              .value=${mode}
              title="When this rule applies"
              @change=${(e: Event) => {
                const m = (e.target as HTMLSelectElement).value;
                // Switching condition drops the other kind, so a rule can
                // never carry both an `above` and a `state`.
                patch(i, {
                  above: m === "above" ? (rule.above ?? 0) : undefined,
                  state: m === "state" ? (rule.state ?? "") : undefined,
                });
              }}
            >
              <option value="above">above</option>
              <option value="state">state is</option>
              <option value="else">otherwise</option>
            </select>
            ${mode === "above"
              ? html`<input
                  type="number"
                  class="cond"
                  .value=${String(rule.above ?? 0)}
                  @change=${(e: Event) =>
                    patch(i, { above: Number((e.target as HTMLInputElement).value) || 0 })}
                />`
              : mode === "state"
                ? html`<input
                    type="text"
                    class="cond"
                    placeholder="on"
                    .value=${rule.state ?? ""}
                    @change=${(e: Event) => patch(i, { state: (e.target as HTMLInputElement).value })}
                  />`
                : html`<span class="cond hint">any other value</span>`}
            <input
              type="color"
              .value=${this._swatchValue(rule.color, "#ff0000")}
              @input=${(e: Event) => patch(i, { color: (e.target as HTMLInputElement).value })}
            />
            <input
              type="text"
              class="rule-color-text"
              placeholder="red"
              .value=${rule.color ?? ""}
              @change=${(e: Event) => patch(i, { color: (e.target as HTMLInputElement).value })}
            />
            ${this._renderPalettePicker(rule.color, (color) => patch(i, { color: color ?? "" }))}
            ${opts?.icons
              ? // Empty means "keep the device's icon", so the device's icon is
                // the placeholder — the rule shows what leaving it blank gives
                // you, and colour-only rules need no icon at all (issue #127).
                this._renderIconPicker(rule.icon ?? "", (icon) => patch(i, { icon: icon || undefined }), {
                  placeholder: opts.iconPlaceholder,
                  title: "Icon while this rule matches — empty keeps the device's own",
                })
              : nothing}
            <button
              class="rule-remove"
              aria-label="Remove rule"
              title="Remove this rule"
              @click=${() => {
                const next = list.filter((_, j) => j !== i);
                onChange(next.length ? next : undefined);
              }}
            >
              <ha-icon icon="mdi:close"></ha-icon>
            </button>
          </div>
        `;
      })}
      <div class="row wide state-color-add">
        <button
          @click=${() =>
            onChange([
              ...list,
              // A fresh rule defaults to a threshold: the numeric case is what
              // both #68 and #82 ask for, and it's the one that needs no typing.
              { above: 0, color: "#ff0000" },
            ])}
        >
          <ha-icon icon="mdi:plus"></ha-icon>Add rule
        </button>
      </div>
    `;
  }

  /**
   * Dedicated visibility inspector group using Home Assistant's native card conditions editor
   * (<ha-card-conditions-editor>) and real-time status indication (Issue #310).
   */
  private _renderFurnitureVisibility(f: Furniture): TemplateResult {
    return this._renderVisibilityConditions(
      f.id,
      f.visibility,
      isFurnitureVisible(f, this.hass),
      "Control when this piece appears on the floorplan. In the editor, hidden furniture is dimmed so it can still be moved or edited.",
      (visibility) => this._updateFurniture(f.id, { visibility })
    );
  }

  /**
   * The same conditions editor for a device (issue #407). It sits under the
   * older hide options; a device shows only when both allow it.
   */
  private _renderItemVisibility(it: FloorItem): TemplateResult {
    // Set apart from the hide toggles above, or the status pill reads as theirs.
    return html`
      <div class="item-visibility-conditions">
        <div class="visibility-subtitle">Card conditions</div>
        ${this._renderVisibilityConditions(
          it.id,
          it.visibility,
          isItemVisible(it, this.hass),
          "Show or hide this device using Home Assistant's card conditions (state, screen size, user, time, location). In the editor, hidden devices are dimmed so they can still be moved or edited.",
          (visibility) => this._updateItem(it.id, { visibility })
        )}
      </div>
    `;
  }
  private _renderVisibilityConditions(
    id: string,
    visibility: VisibilityCondition[] | undefined,
    isVisible: boolean,
    hint: string,
    commit: (visibility: VisibilityCondition[] | undefined) => void
  ): TemplateResult {
    const hasConditions = Array.isArray(visibility) && visibility.length > 0;

    let statusText: string;
    let statusClass: string;
    let statusIcon: string;

    if (!hasConditions) {
      statusText = "Always visible";
      statusClass = "status-neutral";
      statusIcon = "mdi:eye-outline";
    } else if (isVisible) {
      statusText = "Visible on floorplan (Conditions met)";
      statusClass = "status-met";
      statusIcon = "mdi:check-circle-outline";
    } else {
      statusText = "Hidden on floorplan (Condition not met)";
      statusClass = "status-unmet";
      statusIcon = "mdi:eye-off-outline-outline";
    }

    const effectiveVisibility = visibility ?? EMPTY_VISIBILITY;
    const conditions =
      this._activeConditionsRef?.id === id &&
      configsEqual(this._activeConditionsRef.conditions, effectiveVisibility)
        ? this._activeConditionsRef.conditions
        : effectiveVisibility;

    return html`
      <div class="visibility-group">
        <div class="visibility-status-row">
          <span class="visibility-status-badge ${statusClass}">
            <ha-icon .icon=${statusIcon}></ha-icon>
            <span>${statusText}</span>
          </span>
        </div>
        <p class="hint">${hint}</p>
        <ha-card-conditions-editor
          .hass=${this.hass}
          .conditions=${conditions}
          @value-changed=${(e: CustomEvent<{ value: VisibilityCondition[] }>) => {
            e.stopPropagation();
            const val = e.detail?.value;
            const next = Array.isArray(val) && val.length > 0 ? val : undefined;
            this._activeConditionsRef = { id, conditions: val ?? EMPTY_VISIBILITY };
            if (configsEqual(next, visibility)) return;
            commit(next);
          }}
        ></ha-card-conditions-editor>
      </div>
    `;
  }

  /**
   * Entity ids to scope a picker to for something sitting at (x, y), or
   * undefined for "offer everything".
   *
   * An element inside an Area linked to a Home Assistant area gets its pickers
   * scoped to that area, unless the area's own "Filter entities" toggle turns
   * that off. Recomputed on every render from the live coordinates, so it
   * tracks the element as it's dragged in/out of the polygon, even before the
   * form reopens.
   */
  /**
   * The Area actively scoping the selected element's entity picker, if any —
   * i.e. the element is a device/furniture, it sits inside an Area, and that
   * Area is linked to an HA area with filtering on. The canvas animates this
   * one so it is obvious *which room you are working in* and why the picker
   * is short; nothing else in the editor communicated that.
   */
  private _scopingAreaId(): string | undefined {
    if (this._selection.length !== 1) return undefined;
    const sel = this._selection[0]!;
    const f = this._floor();
    const el =
      sel.kind === "item"
        ? f.items.find((x) => x.id === sel.id)
        : sel.kind === "furniture"
          ? f.furniture.find((x) => x.id === sel.id)
          : undefined;
    if (!el) return undefined;
    const area = areaContainingPoint(f, el.x, el.y);
    // Only when it actually narrows the picker: an unlinked area, or one with
    // nothing assigned in HA, filters nothing and must not claim otherwise.
    if (!areaFiltersEntities(area)) return undefined;
    return entityIdsInHaArea(this.hass, area!.haArea!).length ? area!.id : undefined;
  }

  private _areaEntitiesAt(x: number, y: number): AreaEntityScope | undefined {
    const area = areaContainingPoint(this._floor(), x, y);
    if (!areaFiltersEntities(area)) return undefined;
    const entities = entityIdsInHaArea(this.hass, area!.haArea!);
    // An area with nothing assigned to it in HA must not produce an empty
    // picker — the form treats an empty list as "no scoping" (see
    // areaScopedEntity), and the name lets it say so when it does scope.
    return { entities, name: area!.name };
  }

  /** Every entity in `area`'s linked HA area not already placed as an item on this floor. */
  private _pendingAreaEntities(area: Area): string[] {
    if (!area.haArea) return [];
    const existing = new Set(this._floor().items.map((it) => it.entity));
    return entityIdsInHaArea(this.hass, area.haArea).filter((id) => !existing.has(id));
  }

  /**
   * Add a device for every entity registered to `area`'s linked HA area that
   * isn't already placed as an item on this floor, laid out across the
   * polygon's interior (`layoutPointsInPolygon`) so the new icons spread out
   * instead of stacking on top of each other.
   */
  private _addAreaEntities(area: Area): void {
    const toAdd = this._pendingAreaEntities(area);
    if (!toAdd.length) return;
    const positions = layoutPointsInPolygon(area.points, toAdd.length);
    const newItems: FloorItem[] = toAdd.map((entity, i) => {
      const kind = kindFromEntity(entity);
      return {
        id: uid("item"),
        entity,
        x: Math.round(positions[i]!.x),
        y: Math.round(positions[i]!.y),
        kind,
        showState: kind === "sensor",
        showIcon: true,
        size: DEFAULT_ITEM_SIZE,
      };
    });
    this._commitFloor({ items: [...this._floor().items, ...newItems] });
    this._selection = newItems.map((it) => ({ kind: "item" as const, id: it.id }));
  }

  /** Patch a single field on one of a tracker's sensor sub-objects (X / Y axis). */
  private _updateTrackerSensor(
    id: string,
    axis: "xSensor" | "ySensor",
    partial: Partial<TrackerSensor> | null,
  ): void {
    const tr = (this._floor().trackers ?? []).find((t) => t.id === id);
    if (!tr) return;
    if (partial === null) {
      this._updateTracker(id, { [axis]: undefined });
      return;
    }
    const cur = tr[axis] ?? { entity: "", min: 0, max: 5 };
    this._updateTracker(id, { [axis]: { ...cur, ...partial } });
  }

  private _patchConfig(partial: Partial<FloorplanCardConfig>): void {
    this._commit({ ...this._config, ...partial });
  }

  /**
   * Every new pointer interaction ends the current live-edit burst, so two
   * separate drags of the same slider (or two picker sessions on the same
   * color field) become two undo steps instead of silently merging into one.
   * Canvas gestures stop propagation before reaching this, but they snapshot
   * history themselves. `_liveEditKey` is non-reactive — no render triggered.
   */
  private _onEditorPointerDown = (): void => {
    this._liveEditKey = null;
  };

  /**
   * Live variants for continuous controls (sliders, color pickers, typing):
   * one undo snapshot per edit burst — keyed by element and fields — then
   * plain emits, instead of a full-config clone per input event.
   */
  private _beginLive(kind: string, id: string, partial: object): void {
    const key = `${kind}:${id}:${Object.keys(partial).sort().join(",")}`;
    if (this._liveEditKey !== key) this._pushHistory(key);
  }

  private _updateOpeningLive(id: string, partial: Partial<Opening>): void {
    this._beginLive("opening", id, partial);
    this._emitFloor({
      openings: this._floor().openings.map((o) => (o.id === id ? { ...o, ...partial } : o)),
    });
  }

  private _updateItemLive(id: string, partial: Partial<FloorItem>): void {
    this._beginLive("item", id, partial);
    this._emitFloor({
      items: this._floor().items.map((it) => (it.id === id ? { ...it, ...partial } : it)),
    });
  }

  private _updateTextLive(id: string, partial: Partial<FloorText>): void {
    this._beginLive("text", id, partial);
    this._emitFloor({
      texts: this._floor().texts.map((t) => (t.id === id ? { ...t, ...partial } : t)),
    });
  }

  private _updateFurnitureLive(id: string, partial: Partial<Furniture>): void {
    this._beginLive("furniture", id, partial);
    this._emitFloor({
      furniture: this._floor().furniture.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...partial };
        if (partial.visibility === undefined && "visibility" in partial) {
          delete next.visibility;
        }
        return next;
      }),
    });
  }

  private _updateTrackerLive(id: string, partial: Partial<Tracker>): void {
    this._beginLive("tracker", id, partial);
    this._emitFloor({
      trackers: (this._floor().trackers ?? []).map((t) => (t.id === id ? { ...t, ...partial } : t)),
    });
  }

  private _updateAreaLive(id: string, partial: Partial<Area>): void {
    this._beginLive("area", id, partial);
    this._emitFloor({
      areas: (this._floor().areas ?? []).map((a) => (a.id === id ? { ...a, ...partial } : a)),
    });
  }

  private _updateRoofLive(id: string, partial: Partial<Roof>): void {
    this._beginLive("roof", id, partial);
    this._emitFloor({
      roofs: (this._floor().roofs ?? []).map((r) => (r.id === id ? { ...r, ...partial } : r)),
    });
  }

  private _updatePanelLive(id: string, partial: Partial<FloorInfoPanel>): void {
    this._beginLive("panel", id, partial);
    this._emitFloor({
      panels: floorPanels(this._floor()).map((p) => (p.id === id ? { ...p, ...partial } : p)),
    });
  }

  private _patchConfigLive(partial: Partial<FloorplanCardConfig>): void {
    this._beginLive("config", "", partial);
    this._emit({ ...this._config, ...partial });
  }

  private _updateWallLive(id: string, partial: Partial<Wall>): void {
    this._beginLive("wall", id, partial);
    this._emitFloor({
      walls: this._floor().walls.map((w) => (w.id === id ? { ...w, ...partial } : w)),
    });
  }

  private _patchFloorLive(partial: Partial<Floor>): void {
    this._beginLive("floor", this._activeFloorId, partial);
    this._emitFloor(partial);
  }

  /** Route a form patch to the right per-kind update helper (commit or burst). */
  private _applyElementPatch(
    kind: "opening" | "item" | "text" | "furniture" | "tracker" | "wall" | "area" | "roof" | "panel",
    id: string,
    patch: Record<string, unknown>,
    live: boolean
  ): void {
    switch (kind) {
      case "opening":
        if (live) this._updateOpeningLive(id, patch);
        else this._updateOpening(id, patch);
        break;
      case "item":
        if (live) this._updateItemLive(id, patch);
        else this._updateItem(id, patch);
        break;
      case "text":
        if (live) this._updateTextLive(id, patch);
        else this._updateText(id, patch);
        break;
      case "furniture":
        if (live) this._updateFurnitureLive(id, patch);
        else this._updateFurniture(id, patch);
        break;
      case "tracker":
        if (live) this._updateTrackerLive(id, patch);
        else this._updateTracker(id, patch);
        break;
      case "wall":
        if (live) this._updateWallLive(id, patch);
        else this._updateWall(id, patch);
        break;
      case "area":
        if (live) this._updateAreaLive(id, patch);
        else this._updateArea(id, patch);
        break;
      case "roof":
        if (live) this._updateRoofLive(id, patch);
        else this._updateRoof(id, patch);
        break;
      case "panel":
        if (live) this._updatePanelLive(id, patch);
        else this._updatePanel(id, patch);
        break;
    }
  }

  // ---- rendering ----------------------------------------------------------

  // ---- zoom ----------------------------------------------------------------

  private _setZoom(z: number): void {
    this._fitToViewport = false;
    this._zoom = Math.min(3, Math.max(0.01, Math.round(z * 100) / 100));
  }

  /** Ctrl/Cmd + wheel zooms the canvas (also catches trackpad pinch); plain wheel scrolls. */
  private _onCanvasWheel(ev: WheelEvent): void {
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    this._setZoom(this._zoom - Math.sign(ev.deltaY) * 0.1);
  }

  private _onCanvasScroll(): void {
    const wrap = this._canvasWrap;
    if (!wrap) return;
    const previous = this._canvasScroll;
    this._recordCanvasScroll(wrap);
    if (!previous || (previous.left === wrap.scrollLeft && previous.top === wrap.scrollTop)) return;
    // Hiding/enlarging the preview can clamp the offset. A pan within an
    // unchanged viewport is manual, including scrolling back to the origin.
    if (previous.width === wrap.clientWidth && previous.height === wrap.clientHeight) {
      this._fitToViewport = false;
    }
  }

  private _recordCanvasScroll(wrap: HTMLElement): void {
    this._canvasScroll = { left: wrap.scrollLeft, top: wrap.scrollTop,
      width: wrap.clientWidth, height: wrap.clientHeight };
  }

  private _scrollCanvas(left: number, top: number): void {
    const wrap = this._canvasWrap;
    if (!wrap) return;
    wrap.scrollTo({ left, top, behavior: "instant" });
    // Read back the clamped position; scroll events are delivered later.
    this._recordCanvasScroll(wrap);
  }

  /** Fit both dimensions, including tall plans in a docked or fullscreen canvas. */
  private _fitView(): void {
    this._fitToViewport = true;
    const wrap = this._canvasWrap;
    if (!wrap?.clientWidth || !wrap.clientHeight) return;
    // Use the full viewport width even while a vertical scrollbar is present:
    // fitting removes it. Rounding down avoids reintroducing one at the edge.
    const width = wrap.getBoundingClientRect().width - 2;
    const fit = (wrap.clientHeight * this._config.width) / (width * this._config.height);
    this._zoom = Math.max(0.01, Math.min(1, Math.floor(fit * 100) / 100));
    this._scrollCanvas(0, 0);
  }

  /** One-line description of the selected element for the Element header. */
  private _selectionSummary(sel: Sel): string {
    const f = this._floor();
    switch (sel.kind) {
      case "wall": {
        const w = f.walls.find((x) => x.id === sel.id);
        return w ? `Wall · ${Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1))} units` : "Wall";
      }
      case "opening": {
        const o = f.openings.find((x) => x.id === sel.id);
        if (!o) return "Opening";
        // A skylight reports both its sides, because it has both and because
        // that is the pair you are adjusting — one number for a rectangle
        // reads as half an answer.
        if (openingIsSkylight(o))
          return `Skylight · ${Math.round(o.length)}×${Math.round(skylightWidth(o))}`;
        const name = o.type === "door" ? "Door" : openingIsPassage(o) ? "Passage" : "Window";
        return `${name} · ${Math.round(o.length)} units`;
      }
      case "item": {
        const it = f.items.find((x) => x.id === sel.id);
        return it?.entity ? String(it.name || entityNameText(this.hass, it.entity) || it.entity) : "Device";
      }
      case "text": {
        const t = f.texts.find((x) => x.id === sel.id);
        const txt = t?.text ?? "";
        if (!txt) return "Text";
        return `Text · “${txt.length > 24 ? `${txt.slice(0, 24)}…` : txt}”`;
      }
      case "furniture": {
        const fu = f.furniture.find((x) => x.id === sel.id);
        if (!fu) return "Furniture";
        const label = furnitureLabel(fu.type, this._symbols());
        return `${label.charAt(0).toUpperCase()}${label.slice(1)} · ${Math.round(fu.w)}×${Math.round(fu.h)}`;
      }
      case "area": {
        const a = (f.areas ?? []).find((x) => x.id === sel.id);
        if (!a) return "Room";
        return `Room · ${a.name || `${a.points.length}-point`}`;
      }
      case "roof": {
        const r = (f.roofs ?? []).find((x) => x.id === sel.id);
        if (!r) return "Roof";
        const style = r.type ? r.type.charAt(0).toUpperCase() + r.type.slice(1) : "Roof";
        return `Roof · ${style} (${r.points.length}-pt)`;
      }
      case "panel": {
        const p = floorPanels(f).find((x) => x.id === sel.id);
        if (!p) return "Panel";
        return `Panel · ${p.title || "Telemetry"}`;
      }
      default: {
        const tr = (f.trackers ?? []).find((x) => x.id === sel.id);
        return tr ? `Tracker · ${Math.round(tr.w)}×${Math.round(tr.h)}` : "Tracker";
      }
    }
  }

  /** Cached grid templates; rebuilding hundreds of lines on every render is wasteful. */
  private _gridCache: { key: string; lines: TemplateResult[] } | null = null;

  private _renderGrid(): TemplateResult[] {
    const { width, height } = this._config;
    const g = this.grid;
    // This runs on every render — including every pointermove while drawing
    // or dragging. The grid only depends on canvas size + spacing, so return
    // the same template array until one of those changes; Lit then sees
    // identical items and skips diffing the (potentially hundreds of) lines.
    const key = `${width}x${height}x${g}`;
    if (this._gridCache?.key === key) return this._gridCache.lines;
    const lines: TemplateResult[] = [];
    for (let x = 0; x <= width; x += g)
      lines.push(svg`<line x1=${x} y1="0" x2=${x} y2=${height} class="grid" />`);
    for (let y = 0; y <= height; y += g)
      lines.push(svg`<line x1="0" y1=${y} x2=${width} y2=${y} class="grid" />`);
    this._gridCache = { key, lines };
    return lines;
  }

  // -------------------------------------------------------------------------
  // Trace template — editor-only tracing paper (see editor-trace.ts)
  // -------------------------------------------------------------------------

  /** The active floor's template, if one is loaded. */
  private _trace(): TraceTemplate | undefined {
    return this._traces.get(this._activeFloorId);
  }

  /** Replace (or with `undefined`, drop) a floor's template — the active one by default. */
  private _setTrace(next: TraceTemplate | undefined, floorId = this._activeFloorId): void {
    if (!next) this._traceLoads.delete(floorId);
    const prev = this._traces.get(floorId);
    // A rendered PDF page is a few MB of PNG; free it as soon as nothing shows it.
    if (prev && prev.src !== next?.src) URL.revokeObjectURL(prev.src);
    const map = new Map(this._traces);
    if (next) map.set(floorId, next);
    else map.delete(floorId);
    this._traces = map;
  }

  private _patchTrace(patch: Partial<TraceTemplate>): void {
    const t = this._trace();
    if (t) this._setTrace({ ...t, ...patch });
  }

  private _endTraceMode(): void {
    this._traceMode = null;
    this._traceDrag = null;
    this._traceCalib = { distance: this._traceCalib.distance };
  }

  private _startTraceMode(mode: "move" | "calibrate"): void {
    if (this._traceMode === mode) {
      this._endTraceMode();
      return;
    }
    this._endTraceMode();
    // Tracing is only useful with the template showing.
    this._patchTrace({ visible: true });
    this._traceMode = mode;
    this._canvasWrap?.focus({ preventScroll: true });
  }

  private async _loadTrace(file: File): Promise<void> {
    this._traceBusy = true;
    this._traceError = "";
    // The floor it was loaded for, even if you switch floors while a PDF renders.
    const floorId = this._activeFloorId;
    const token = Symbol();
    this._traceLoads.set(floorId, token);
    try {
      const r = await loadTraceFile(file);
      if (this._traceLoads.get(floorId) !== token) {
        URL.revokeObjectURL(r.src);
        return;
      }
      const prev = this._traces.get(floorId);
      // Replacing a plan keeps the placement you already calibrated when the
      // new raster is the same shape — a revised print of the same drawing.
      const keep = prev && prev.pw === r.pw && prev.ph === r.ph;
      this._setTrace(
        {
          src: r.src,
          name: file.name,
          pw: r.pw,
          ph: r.ph,
          ...(keep
            ? { x: prev.x, y: prev.y, scale: prev.scale, rotation: prev.rotation }
            : { ...fitTrace(r.pw, r.ph, this._config.width, this._config.height), rotation: 0 }),
          opacity: prev?.opacity ?? TRACE_DEFAULT_OPACITY,
          visible: true,
          page: r.page,
          pages: r.pages,
          file: isPdf(file) ? file : undefined,
        },
        floorId
      );
    } catch (err) {
      if (this._traceLoads.get(floorId) === token) this._traceError = err instanceof Error ? err.message : String(err);
    } finally {
      if (this._traceLoads.get(floorId) === token) this._traceLoads.delete(floorId);
      this._traceBusy = this._traceLoads.size > 0;
    }
  }

  /** Show another page of the loaded PDF, keeping the placement. */
  private async _setTracePage(page: number): Promise<void> {
    const t = this._trace();
    if (!t?.file || page === t.page) return;
    const floorId = this._activeFloorId;
    const token = Symbol();
    this._traceLoads.set(floorId, token);
    this._traceBusy = true;
    this._traceError = "";
    try {
      const r = await renderPdfPage(t.file, page);
      // Removed or replaced while this page rendered: drop the render.
      if (this._traceLoads.get(floorId) !== token || this._traces.get(floorId)?.src !== t.src) {
        URL.revokeObjectURL(r.src);
        return;
      }
      // Pages of one set are usually the same sheet size; if this one isn't,
      // keep its width on the canvas rather than its pixel scale.
      const scale = r.pw === t.pw ? t.scale : (t.pw * t.scale) / r.pw;
      this._setTrace(
        { ...this._traces.get(floorId)!, src: r.src, pw: r.pw, ph: r.ph, page: r.page, scale },
        floorId
      );
    } catch (err) {
      if (this._traceLoads.get(floorId) === token) this._traceError = err instanceof Error ? err.message : String(err);
    } finally {
      if (this._traceLoads.get(floorId) === token) this._traceLoads.delete(floorId);
      this._traceBusy = this._traceLoads.size > 0;
    }
  }

  /** The floor shown under the active one, if it still exists and isn't itself. */
  private _refFloor(): Floor | undefined {
    const ref = this._refFloors.get(this._activeFloorId);
    if (!ref || ref.floorId === this._activeFloorId) return undefined;
    return (this._config.floors ?? []).find((f) => f.id === ref.floorId);
  }

  private _setRefFloor(next: { floorId: string; opacity: number } | undefined): void {
    const map = new Map(this._refFloors);
    if (next) map.set(this._activeFloorId, next);
    else map.delete(this._activeFloorId);
    this._refFloors = map;
  }

  /** The reference floor's walls: faint, dashed where they are dividers, never hit. */
  private _renderRefFloor(): TemplateResult | typeof nothing {
    const ref = this._refFloor();
    if (!ref?.walls.length) return nothing;
    const opacity = this._refFloors.get(this._activeFloorId)?.opacity ?? REF_FLOOR_OPACITY;
    return svg`<g class="ref-floor" opacity=${opacity} pointer-events="none">
      ${ref.walls.map(
        (w) => svg`<line x1=${w.x1} y1=${w.y1} x2=${w.x2} y2=${w.y2}
                         class=${w.divider ? "divider" : ""}
                         stroke-width=${w.kind === "railing"
                           ? WALL_THICKNESS / 3
                           : (w.thickness ?? WALL_THICKNESS)} />`
      )}
    </g>`;
  }

  /** The reference-floor controls, inside the Trace template group. */
  private _renderRefFloorControls(): TemplateResult {
    const others = (this._config.floors ?? []).filter((f) => f.id !== this._activeFloorId);
    const ref = this._refFloors.get(this._activeFloorId);
    const shown = this._refFloor();
    if (!others.length) {
      return html`<p class="hint">
        Add a second floor to show one under the other as a tracing reference.
      </p>`;
    }
    return html`
      <div class="row">
        <label title="Another floor's walls, shown faintly under this one to trace over">
          Floor under
        </label>
        <select
          @change=${(e: Event) => {
            const floorId = (e.target as HTMLSelectElement).value;
            this._setRefFloor(
              floorId ? { floorId, opacity: ref?.opacity ?? REF_FLOOR_OPACITY } : undefined
            );
          }}
        >
          <option value="" .selected=${!shown}>None</option>
          ${others.map(
            (f) => html`<option value=${f.id} .selected=${shown?.id === f.id}>${f.name}</option>`
          )}
        </select>
      </div>
      ${shown
        ? html`<div class="row">
            <label>Opacity</label>
            <input
              class="trace-range"
              type="range"
              min="0.05"
              max="1"
              step="0.05"
              .value=${String(ref?.opacity ?? REF_FLOOR_OPACITY)}
              @input=${(e: Event) =>
                this._setRefFloor({
                  floorId: shown.id,
                  opacity: Number((e.target as HTMLInputElement).value),
                })}
            />
          </div>`
        : nothing}
    `;
  }

  /** The template itself, drawn under the grid and everything on the plan. */
  private _renderTraceLayer(): TemplateResult | typeof nothing {
    const t = this._trace();
    if (!t?.visible) return nothing;
    return svg`<g class="trace" transform=${traceTransform(t)} opacity=${t.opacity}
                  pointer-events="none">
      <image href=${t.src} x="0" y="0" width=${t.pw} height=${t.ph}
             preserveAspectRatio="none" />
    </g>`;
  }

  /**
   * While moving or calibrating the template: a sheet over the whole canvas
   * that takes the pointer, so a click meant for the template can't select
   * the wall drawn on top of it — plus the calibration points picked so far.
   */
  private _renderTraceOverlay(): TemplateResult | typeof nothing {
    if (!this._traceMode || !this._trace()) return nothing;
    const { width, height } = this._config;
    const r = Math.max(width, height) / 160;
    const { a, b } = this._traceCalib;
    const mark = (p: TracePoint, label: string) => svg`
      <g class="trace-mark">
        <circle cx=${p.x} cy=${p.y} r=${r} />
        <line x1=${p.x - r * 2} y1=${p.y} x2=${p.x + r * 2} y2=${p.y} />
        <line x1=${p.x} y1=${p.y - r * 2} x2=${p.x} y2=${p.y + r * 2} />
        <text x=${p.x + r * 1.6} y=${p.y - r * 1.6} font-size=${r * 3}>${label}</text>
      </g>`;
    return svg`
      ${a && b
        ? svg`<line class="trace-measure" x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y} />`
        : nothing}
      ${a ? mark(a, "A") : nothing}
      ${b ? mark(b, "B") : nothing}
      <rect class="trace-sheet ${this._traceMode}" x="0" y="0" width=${width} height=${height}
            @pointerdown=${this._onTraceDown}
            @pointermove=${this._onTraceMove}
            @pointerup=${this._onTraceUp}
            @pointercancel=${this._onTraceUp} />`;
  }

  private _onTraceDown(ev: PointerEvent): void {
    // The svg's own handler would start a marquee or a wall under the sheet.
    ev.stopPropagation();
    if (ev.button !== 0) return;
    // One gesture at a time, as on the canvas: keep the original pointer.
    if (this._traceDrag) return;
    const t = this._trace();
    if (!t) return;
    const p = this._toVirtual(ev, false);
    if (this._traceMode === "move") {
      this._traceDrag = { pointerId: ev.pointerId, start: p, x0: t.x, y0: t.y };
      this._capturePointer(ev);
      return;
    }
    // Calibrate: A, then B, then a third click starts over from a new A.
    const { a, b, distance } = this._traceCalib;
    this._traceCalib = a && !b ? { a, b: p, distance } : { a: p, distance };
  }

  private _onTraceMove(ev: PointerEvent): void {
    ev.stopPropagation();
    const d = this._traceDrag;
    if (!d || ev.pointerId !== d.pointerId) return;
    if (ev.buttons === 0) {
      this._traceDrag = null;
      return;
    }
    const p = this._toVirtual(ev, false);
    this._patchTrace({ x: d.x0 + p.x - d.start.x, y: d.y0 + p.y - d.start.y });
  }

  private _onTraceUp(ev: PointerEvent): void {
    ev.stopPropagation();
    if (this._traceDrag?.pointerId !== ev.pointerId) return;
    this._traceDrag = null;
    this._releasePointer(ev);
  }

  /**
   * What "units" are, said in the parts the editor draws — the scale a plan is
   * calibrated to is the same one every door, window and wall is measured in,
   * so a door clicked on the plan and typed as 60 fits the editor's own door.
   */
  private _unitsHint(): string {
    const opening = this._defaultOpeningLength;
    const wall = this._defaultWallThickness ?? WALL_THICKNESS;
    return (
      `Units are the editor's own measure, the same for every part: a door or window is ` +
      `${opening}, a wall ${wall} thick, one grid square ${this.grid}. Scale the plan so ` +
      `its doors measure ${opening} and new doors, windows and walls fit it.`
    );
  }

  private _applyTraceCalibration(): void {
    const t = this._trace();
    const { a, b, distance } = this._traceCalib;
    if (!t || !a || !b || !(distance > 0)) return;
    this._setTrace(calibrateTrace(t, a, b, distance));
    this._endTraceMode();
  }

  /** The context bar while the template owns the canvas. */
  private _renderTraceContext(): TemplateResult {
    if (this._traceMode === "move") {
      return html`
        <span class="ctx-hint">Drag to move the template under the plan.</span>
        <button class="active" @click=${() => this._endTraceMode()}>Done</button>
      `;
    }
    const { a, b, distance } = this._traceCalib;
    if (!a || !b) {
      return html`
        <span class="ctx-hint">
          ${a
            ? "Now click the other end (B)."
            : `Click one end (A) of a door on the plan — or anything else whose size in units you know. ${this._unitsHint()}`}
        </span>
        <button @click=${() => this._endTraceMode()}>Cancel</button>
      `;
    }
    const measured = Math.hypot(b.x - a.x, b.y - a.y);
    return html`
      <span class="ctx-hint">A–B measures ${Math.round(measured)} units now. It should be</span>
      <label class="ctx-field">
        <input
          class="num"
          type="number"
          min="1"
          step="1"
          .value=${String(distance)}
          title=${this._unitsHint()}
          @input=${(e: Event) => {
            this._traceCalib = {
              ...this._traceCalib,
              distance: Number((e.target as HTMLInputElement).value) || 0,
            };
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === "Enter") this._applyTraceCalibration();
          }}
        />
        units
      </label>
      <button class="active" ?disabled=${!(distance > 0)} @click=${this._applyTraceCalibration}>
        Apply scale
      </button>
      <button @click=${() => this._endTraceMode()}>Cancel</button>
    `;
  }

  /** The side-panel group: load, place, scale and drop the template. */
  private _renderTracePanel(): TemplateResult {
    const t = this._trace();
    const picker = html`<input
      class="trace-file"
      type="file"
      accept="application/pdf,.pdf,image/*"
      hidden
      @change=${(e: Event) => {
        const input = e.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = "";
        if (file) void this._loadTrace(file);
      }}
    />`;
    const pick = (e: Event) =>
      (
        (e.currentTarget as HTMLElement).parentElement?.querySelector(
          "input.trace-file"
        ) as HTMLInputElement | null
      )?.click();
    const status = html`${this._traceBusy ? html`<p class="hint">Loading…</p>` : nothing}${this
      ._traceError
      ? html`<p class="hint trace-error">${this._traceError}</p>`
      : nothing}`;
    if (!t) {
      return html`
        <p class="hint">
          Lay a PDF or image of an existing plan under the canvas and draw your walls over
          it. Editor only — it is never saved and the card never shows it.
        </p>
        <div class="row">
          ${picker}
          <button ?disabled=${this._traceBusy} @click=${pick}>
            <ha-icon icon="mdi:file-upload-outline"></ha-icon> Load PDF or image…
          </button>
        </div>
        ${status} ${this._renderRefFloorControls()}
      `;
    }
    const num = (
      label: string,
      value: number,
      set: (v: number) => void,
      opts: { title?: string; step?: string; min?: string } = {}
    ) => html`
      <div class="row">
        <label title=${opts.title ?? nothing}>${label}</label>
        <input
          type="number"
          step=${opts.step ?? "any"}
          min=${opts.min ?? nothing}
          title=${opts.title ?? nothing}
          .value=${String(Math.round(value * 100) / 100)}
          @change=${(e: Event) => {
            const v = Number((e.target as HTMLInputElement).value);
            if (Number.isFinite(v)) set(v);
          }}
        />
      </div>
    `;
    return html`
      <div class="row">
        <label>File</label>
        <span class="trace-name" title=${t.name}>${t.name}</span>
      </div>
      ${t.pages && t.pages > 1
        ? html`<div class="row">
            <label>Page</label>
            <select
              ?disabled=${this._traceBusy}
              @change=${(e: Event) =>
                void this._setTracePage(Number((e.target as HTMLSelectElement).value))}
            >
              ${Array.from(
                { length: t.pages },
                (_, i) =>
                  html`<option value=${i + 1} .selected=${i + 1 === t.page}>
                    ${i + 1} of ${t.pages}
                  </option>`
              )}
            </select>
          </div>`
        : nothing}
      <div class="row">
        <label>Show</label>
        <input
          type="checkbox"
          .checked=${t.visible}
          @change=${(e: Event) =>
            this._patchTrace({ visible: (e.target as HTMLInputElement).checked })}
        />
      </div>
      <div class="row">
        <label>Opacity</label>
        <input
          class="trace-range"
          type="range"
          min="0.05"
          max="1"
          step="0.05"
          .value=${String(t.opacity)}
          @input=${(e: Event) =>
            this._patchTrace({ opacity: Number((e.target as HTMLInputElement).value) })}
        />
      </div>
      <div class="row trace-actions">
        <label>Scale</label>
        <button
          class=${this._traceMode === "calibrate" ? "active" : ""}
          aria-pressed=${this._traceMode === "calibrate"}
          title="Click both ends of something on the plan, then type how many units it should be"
          @click=${() => this._startTraceMode("calibrate")}
        >
          <ha-icon icon="mdi:ruler"></ha-icon> Set by 2 points
        </button>
      </div>
      <p class="hint">${this._unitsHint()}</p>
      ${num(
        "Width",
        traceSize(t).w,
        (v) => {
          if (v > 0) this._setTrace(resizeTraceWidth(t, v));
        },
        {
          title: "The template's width on the canvas, in units (keeps its proportions)",
          min: "1",
        }
      )}
      <div class="row trace-actions">
        <label>Position</label>
        <button
          class=${this._traceMode === "move" ? "active" : ""}
          aria-pressed=${this._traceMode === "move"}
          title="Drag the template on the canvas"
          @click=${() => this._startTraceMode("move")}
        >
          <ha-icon icon="mdi:cursor-move"></ha-icon> Move
        </button>
        <button
          title="Fit the whole template inside the canvas again"
          @click=${() =>
            this._patchTrace({
              ...fitTrace(t.pw, t.ph, this._config.width, this._config.height),
              rotation: 0,
            })}
        >
          Fit
        </button>
      </div>
      ${num("X", t.x, (x) => this._patchTrace({ x }))}
      ${num("Y", t.y, (y) => this._patchTrace({ y }))}
      ${num("Rotation", t.rotation, (rotation) => this._patchTrace({ rotation }), {
        title: "Degrees clockwise, about the template's centre",
        step: "0.5",
      })}
      <div class="row">
        ${picker}
        <button ?disabled=${this._traceBusy} @click=${pick}>Replace…</button>
        <button
          title="Remove the template — it is not part of the plan, so nothing else changes"
          @click=${() => {
            this._endTraceMode();
            this._setTrace(undefined);
          }}
        >
          <ha-icon icon="mdi:delete-outline"></ha-icon> Remove
        </button>
      </div>
      ${status} ${this._renderRefFloorControls()}
      <p class="hint">Editor only — never saved, never shown on the card.</p>
    `;
  }

  private _isSel(kind: string, id: string): boolean {
    return this._selection.some((s) => s.kind === kind && s.id === id);
  }

  /**
   * The second toolbar row: shows controls and hints for whatever you're
   * currently doing — options for the active drawing tool, or actions for the
   * current selection. This keeps contextual controls (which come and go) out
   * of the always-present top row.
   */
  /**
   * The plan check's markers (issue #403): one ring per finding, the one the
   * notice is showing drawn stronger, with a dashed line to where its fix
   * moves the wall end. Inert, so drawing and picking work through them.
   */
  private _renderWallCheckMarks(findings: readonly WallFinding[], current: number): TemplateResult {
    return svg`<g class="wall-check" aria-hidden="true">
      ${findings.map((f, i) => svg`<g class="wall-check-mark ${i === current ? "current" : ""}">
        ${f.kind === "duplicate" ? nothing
          : svg`<line class="wall-check-fix" x1=${f.point.x} y1=${f.point.y} x2=${f.to.x} y2=${f.to.y} />`}
        <circle cx=${f.point.x} cy=${f.point.y} r="11" />
      </g>`)}
    </g>`;
  }

  /**
   * The plan check's notice (issue #403), between the canvas and the context
   * bar. Rendered only when the active floor has something to flag, so a plan
   * without findings looks exactly as it did before the check existed.
   */
  private _renderWallCheck(findings: readonly WallFinding[], current: number): TemplateResult | typeof nothing {
    const f = findings[current];
    if (!f) return nothing;
    const n = findings.length;
    const units = (v: number) => {
      const r = Math.round(v * 10) / 10;
      return `${r} unit${r === 1 ? "" : "s"}`;
    };
    const message = f.kind === "near-miss"
      ? `A wall end stops ${units(f.gap)} short of the next wall.`
      : f.kind === "duplicate"
        ? "A wall is drawn on top of another wall."
        : `Two walls overlap by ${units(f.length)}.`;
    const action = f.kind === "near-miss" ? "Join" : f.kind === "duplicate" ? "Remove duplicate" : "Trim overlap";
    const detail = f.kind === "near-miss"
      ? "Moves the end onto the other wall."
      : f.kind === "duplicate" ? "Deletes the copy and keeps the other wall." : "Shortens one wall so the two just meet.";
    const wall = this._floor().walls[f.wallIndex];
    const locked = !!wall?.locked;
    const step = (by: number) => () => { this._wallCheckIndex = (current + by + n) % n; };
    return html`<div class="wall-check-bar" role="status">
      <ha-icon icon="mdi:wall" aria-hidden="true"></ha-icon>
      <span class="wall-check-text">${message}</span>
      ${n > 1
        ? html`<span class="wall-check-nav">
            <button class="wall-check-step" aria-label="Previous plan check" title="Previous" @click=${step(-1)}>
              <ha-icon icon="mdi:chevron-left"></ha-icon></button>
            <span class="wall-check-count">${current + 1} of ${n}</span>
            <button class="wall-check-step" aria-label="Next plan check" title="Next" @click=${step(1)}>
              <ha-icon icon="mdi:chevron-right"></ha-icon></button>
          </span>`
        : nothing}
      <button class="wall-check-apply" ?disabled=${locked}
        title=${locked ? "The wall is locked. Unlock it to fix this." : detail}
        @click=${() => this._applyWallFinding(f)}>${action}</button>
    </div>`;
  }

  /** One plan-check fix, as one undoable edit. */
  private _applyWallFinding(finding: WallFinding): void {
    const walls = applyWallFix(this._floor().walls, finding);
    this._commitFloor({ walls });
    if (finding.kind === "duplicate" && !walls.some((w) => w.id === finding.wallId)) {
      this._selection = this._selection.filter((s) => !(s.kind === "wall" && s.id === finding.wallId));
    }
  }

  private _renderContextBar(): TemplateResult {
    const t = this._tool;
    let label: string;
    let body: TemplateResult;

    if (this._traceMode) {
      label = "Trace";
      body = this._renderTraceContext();
    } else if (t === "wall") {
      label = "Wall";
      body = html`
        <button
          class=${this._freeWalls ? "" : "active"}
          aria-pressed=${!this._freeWalls}
          title="Snap walls to horizontal/vertical and existing corners (off = draw freely)"
          @click=${() => {
            this._freeWalls = !this._freeWalls;
          }}
        >
          straighten
        </button>
        <label class="ctx-field">
          Thickness
          <input
            class="num"
            type="number"
            min="2"
            max=${MAX_SKIN_WALL_WIDTH}
            step="1"
            .value=${String(this._defaultWallThickness ?? WALL_THICKNESS)}
            title="Thickness of the next walls you draw; kept until you change it"
            @change=${(e: Event) => {
              const input = e.target as HTMLInputElement;
              // Empty/invalid input is NaN, so it keeps the last thickness.
              this._setDefaultWallThickness(input.valueAsNumber);
              input.value = String(this._defaultWallThickness ?? WALL_THICKNESS);
            }}
          />
        </label>
        <span class="ctx-hint">Thickness stays active until you change it, including changes made on a selected wall. Remembered in this browser across plans.</span>
      `;
    } else if (t === "tracker") {
      label = "Tracker";
      body = html`
        <span class="ctx-hint"
          >Drag on the canvas to draw the tracked area; bind one or two
          distance sensors in its properties.</span
        >
      `;
    } else if (t === "area") {
      label = "Room";
      const n = this._draftArea?.points.length ?? 0;
      body = html`
        <span class="ctx-hint">
          ${n === 0
            ? "Click to start a room outline; points snap to nearby corners."
            : n < 3
              ? `${n} point${n === 1 ? "" : "s"} placed — click to add more (3+ to close).`
              : `${n} points placed — click the first point to close the room, or keep adding.`}
        </span>
      `;
    } else if (t === "roof") {
      label = "Roof";
      const n = this._draftArea?.points.length ?? 0;
      body = html`
        <span class="ctx-hint">
          ${n === 0
            ? "Drag a rectangle or click corners to draw a roof footprint."
            : n < 3
              ? `${n} point${n === 1 ? "" : "s"} placed — click to add more (3+ to close).`
              : `${n} points placed — click the first point to close the roof, or keep adding.`}
        </span>
      `;
    } else if (t === "skylight") {
      label = "Skylight";
      // Two sizes, for the one opening that has two. Same reasoning as the
      // single Length below — a roof light you have to place and then resize
      // twice is one you place in the wrong spot — and the hint is different
      // because the gesture is: there is no wall to aim at.
      const size = (
        name: string,
        value: number,
        title: string,
        set: (v: number) => void
      ) => html`
        <label class="ctx-field">
          ${name}
          <input
            class="num"
            type="number"
            min="1"
            .value=${String(value)}
            title=${title}
            @change=${(e: Event) => {
              set(Math.max(1, Number((e.target as HTMLInputElement).value) || value));
            }}
          />
        </label>
      `;
      body = html`
        ${size(
          "Length",
          this._defaultSkylightLength,
          "Default long side applied to the next skylight you place",
          (v) => {
            this._defaultSkylightLength = v;
          }
        )}
        ${size(
          "Width",
          this._defaultSkylightWidth,
          "Default short side applied to the next skylight you place",
          (v) => {
            this._defaultSkylightWidth = v;
          }
        )}
        <span class="ctx-hint"
          >Click anywhere inside a room to drop a roof window — it sits in the
          ceiling, so it snaps to no wall.</span
        >
      `;
    } else if (t === "door" || t === "passage" || t === "window") {
      label = TOOL_META[t].label;
      // Length input here so the user can size openings BEFORE placing them
      // (every new opening defaults to this; previously it was hardcoded).
      body = html`
        <label class="ctx-field">
          Length
          <input
            class="num"
            type="number"
            min="1"
            .value=${String(this._defaultOpeningLength)}
            title="Default length applied to the next ${t} you place"
            @change=${(e: Event) => {
              this._defaultOpeningLength = Math.max(
                1,
                Number((e.target as HTMLInputElement).value) || this._defaultOpeningLength
              );
            }}
          />
        </label>
        <span class="ctx-hint ${this._openingMiss === t ? "miss" : ""}" role="status"
          >${this._openingMiss === t
            ? `No wall within reach there — click on a wall to drop a ${t}.`
            : `Click on a wall to drop a ${t}; it snaps onto the wall.`}</span
        >
      `;
    } else {
      // Tool hints only — the per-element editor AND its actions (duplicate /
      // delete) live in the Element section below the canvas, so the bar's
      // height stays stable and the selection has a single home.
      label = "Select";
      const n = this._selection.length;
      body =
        n === 0
          ? html`<span class="ctx-hint"
              >Click an element to select it, or drag a box to select several.</span
            >`
          : html`
              <span class="ctx-count">${n === 1 ? this._selectionSummary(this._selection[0]) : `${n} selected`}</span>
              <button class="inspector-jump" @click=${() => this._jumpToInspector()}>Edit properties <span aria-hidden="true">→</span></button>
            `;
    }

    return html`
      <div class="context-bar">
        <span class="ctx-label">${label}</span>
        ${body}
        <span class="ctx-divider"></span>
        ${this._renderSnapControl()}
      </div>
    `;
  }

  /**
   * Snap control rendered at the end of the context bar for every tool. The
   * setting governs placement / drag / wall drawing across all tools, so the
   * control needs to be reachable regardless of which tool is active.
   */
  private _renderSnapControl(): TemplateResult {
    const mode = this._snapMode;
    const customPercent = snapToGridPercent(this._config.snap as number, this.grid);
    return html`
      <label class="snap-control">Snap
        <select aria-label="Snapping" aria-describedby="snap-hint" .value=${mode}
          @change=${(event: Event) => this._setSnapMode((event.target as HTMLSelectElement).value as "grid" | "off" | "custom")}>
          <option value="grid">Grid</option>
          <option value="off">Off</option>
          <option value="custom">Custom</option>
        </select>
      </label>
      ${mode === "custom"
        ? html`<input
              class="num"
              type="number"
              min="1"
              step="5"
              .value=${String(customPercent)}
              title="Custom snap step, as a percentage of the grid"
              aria-label="Custom snap percentage"
              aria-describedby="snap-hint"
              @change=${(e: Event) => {
                const pct = Math.max(
                  1,
                  Number((e.target as HTMLInputElement).value) || DEFAULT_CUSTOM_PERCENT
                );
                this._patchConfig({ snap: gridPercentToSnap(pct, this.grid) });
              }}
            /><span class="ctx-field-label">%</span>`
        : nothing}
      <span class="ctx-hint snap-hint" id="snap-hint">${mode === "grid"
        ? `Snapping to the ${this.grid}-unit grid.`
        : mode === "off" ? "Snapping is off."
        : `Snap = ${customPercent}% of grid (${this._resolvedSnap} units).`}</span>
    `;
  }

  protected render(): TemplateResult {
    if (!this._config) return html`${nothing}`;
    const c = this._config;
    const floor = this._floor();
    // The canvas follows HA's light/dark mode too, so what you trace over is
    // what the card will show (issue #366).
    const bgImage = floorImage(floor, hassDarkMode(this.hass));
    // Refilled by _renderItemOverlay: what the auto labels on show say.
    this._autoLabelSig = [];
    const floors = c.floors ?? [];
    // Code Refactor for Layers Panel (#475)
    const visibleWalls = [...floor.walls, ...this._roomWallSegments(floor)].filter((w) => this._layerRendered("wall", w.id));
    const visibleOpenings = floor.openings.filter((x) => this._layerRendered("opening", x.id));
    const visibleItems = floor.items.filter((x) => this._layerRendered("item", x.id));
    const visibleTexts = floor.texts.filter((x) => this._layerRendered("text", x.id));
    const visibleFurniture = floor.furniture.filter((x) => this._layerRendered("furniture", x.id));
    const visibleTrackers = (floor.trackers ?? []).filter((x) => this._layerRendered("tracker", x.id));
    const visibleAreas = (floor.areas ?? []).filter((x) => this._layerRendered("area", x.id));
    const visibleRoofs = (floor.roofs ?? []).filter((x) => this._layerRendered("roof", x.id));
    const visiblePanels = floorPanels(floor).filter((x) => this._layerRendered("panel", x.id));
    // Hidden zero-opacity geometry resolves to 0.01, so it remains available
    // to light casting and wall-mask calculations while staying imperceptible.
    const blockingWallSegments = wallsThatBlock(visibleWalls.filter((wall) => this._layerOpacity("wall", wall.id) > 0));
    const maskOpenings = visibleOpenings.filter((opening) => this._layerOpacity("opening", opening.id) > 0);
    const sideWallLookup = new Map<string, { area: Area; side: RectAreaSide; segmentIndex: number }>();
    for (const area of floor.areas ?? []) {
      for (const side of RECT_AREA_SIDES) {
        const raw = area.sideWalls?.[side];
        const segments = rectAreaSideWallSegments(raw);
        if (!segments.length) continue;
        const baseId = rectAreaWallId(area.id, side);
        const generated = rectAreaSideWalls(area.id, area.points, { [side]: raw });
        for (const wall of generated) {
          // `rectAreaSideWalls` keeps the bare id only for a single full-edge
          // piece; a full wall on a side spanning several edges (an L-shape's)
          // comes out as `-0-0`, `-0-1`, so accept every form it can emit.
          const segmentIndex = segments.findIndex((_, index) => {
            if (index === 0 && wall.id === baseId) return true;
            const segmentId = `${baseId}-${index}`;
            return wall.id === segmentId || wall.id.startsWith(`${segmentId}-`);
          });
          if (segmentIndex >= 0) sideWallLookup.set(wall.id, { area, side, segmentIndex });
        }
      }
    }
    const sideWallEdgeIndexFor = (area: Area, side: RectAreaSide, wall: Wall): number => {
      const points = area.points;
      const matches = (edgeIndex: number): boolean => {
        const a = points[edgeIndex];
        const b = points[(edgeIndex + 1) % points.length];
        if (!a || !b) return false;
        if (side === "top" || side === "bottom") {
          if (Math.abs(a.y - b.y) > RECT_AREA_EPSILON) return false;
          if (Math.abs(a.y - wall.y1) > RECT_AREA_EPSILON || Math.abs(a.y - wall.y2) > RECT_AREA_EPSILON) return false;
          const edgeStart = Math.min(a.x, b.x);
          const edgeEnd = Math.max(a.x, b.x);
          const wallStart = Math.min(wall.x1, wall.x2);
          const wallEnd = Math.max(wall.x1, wall.x2);
          return wallStart >= edgeStart - RECT_AREA_EPSILON && wallEnd <= edgeEnd + RECT_AREA_EPSILON;
        }
        if (Math.abs(a.x - b.x) > RECT_AREA_EPSILON) return false;
        if (Math.abs(a.x - wall.x1) > RECT_AREA_EPSILON || Math.abs(a.x - wall.x2) > RECT_AREA_EPSILON) return false;
        const edgeStart = Math.min(a.y, b.y);
        const edgeEnd = Math.max(a.y, b.y);
        const wallStart = Math.min(wall.y1, wall.y2);
        const wallEnd = Math.max(wall.y1, wall.y2);
        return wallStart >= edgeStart - RECT_AREA_EPSILON && wallEnd <= edgeEnd + RECT_AREA_EPSILON;
      };

      const direct = points.findIndex((_, i) => matches(i));
      if (direct >= 0) return direct;

      const bySide = points.findIndex((_, i) => this._rectAreaEdgeSide(area, i) === side);
      if (bySide >= 0) return bySide;

      return RECT_AREA_SIDES.indexOf(side);
    };
    const sideWallInfoFor = (wall: Wall) => {
      const exact = sideWallLookup.get(wall.id);
      if (exact) {
        const resolved = { ...exact, edgeIndex: sideWallEdgeIndexFor(exact.area, exact.side, wall) };
        editorDebug("sideWallInfoFor:exact", { wallId: wall.id, info: resolved });
        return resolved;
      }
      editorDebug("sideWallInfoFor:miss", { wallId: wall.id, sideWallLookup: Array.from(sideWallLookup.entries()) });
      return undefined;
    };
    // How the card will size this plan's badges and labels. The canvas honours
    // it so the editor previews the drawing rather than a version of it with
    // fixed-size furniture on top (issue #192): set a badge to 34 on a plan
    // 1200 wide and the number you see here is the one the card renders.
    const overlay = normalizeOverlayScale(c.overlayScale);
    // And the width it stops shrinking below, which the card applies to the
    // same unit — so a narrow editor canvas previews what a narrow card draws.
    const overlayMinW = overlay === "plan" ? normalizeOverlayMinWidth(c.overlayMinWidth) : undefined;
    // Which room, if any, is currently narrowing the selected element's
    // entity picker — animated on the canvas so the scoping is never a
    // mystery (see _scopingAreaId).
    const scopingAreaId = this._scopingAreaId();
    // Dead spaces (issue #88) — derived from the walls and openings, so they
    // follow every edit without anything being stored.
    const deadSpaceRings = c.showDeadSpaces
    ? deadSpacesCached(blockingWallSegments, visibleOpenings)
      : [];
    // Automatic room tints, as the card draws them — the editor previews the
    // resting look, so a room picks up its tint the moment it is drawn.
    const roomTints = roomTintPaints(
      visibleAreas,
      roomTintsOf(c),
      roomTintScheme(this.hass, c.skin)
    );
    // Walls as light meets them (issue #143), same as the card — so dropping a
    // door into a wall spills the pool through it while you are still drawing.
    // Skipped entirely on a floor with no cast light, which is most of them:
    // this sits on the path of every keystroke and drag in the editor.
    const lightWalls = floor.items.some((it) => it.glow)
      ? wallsLightPassesThrough(blockingWallSegments, visibleOpenings, (o) => {
          const amt = (id?: string) =>
            resolveOpeningAmount(o, id ? this.hass?.states[id] : undefined);
          // Same reading as the card, second leaf included (issue #145),
          // glass admitted whole regardless of sash, and a shutter overriding
          // that — all same as the card.
          return glowClearSpan(
            o,
            amt(o.entity),
            o.secondaryEntity && openingHasTwoLeaves(o)
              ? resolveOpeningAmount(
                  secondLeafOf(o),
                  this.hass?.states[o.secondaryEntity]
                )
              : undefined,
            o.shutterEntity ? shutterAmount(this.hass?.states[o.shutterEntity], o.shutterInvert) : undefined
          );
        })
      : blockingWallSegments;
    // The plan check (issue #403). Held back while a wall is being drawn or
    // dragged: an end passing close to another wall on its way is no finding.
    const wallFindings = this._drag || this._draft ? [] : wallFindingsCached(floor.walls).filter((finding) => {
      const wall = floor.walls[finding.wallIndex];
      return wall && this._layerVisible("wall", wall.id);
    });
    const wallCheckCurrent = Math.min(this._wallCheckIndex, Math.max(0, wallFindings.length - 1));
    const floorEmpty =
      !floor.walls.length &&
      !floor.openings.length &&
      !floor.items.length &&
      !floor.texts.length &&
      !floor.furniture.length &&
      !(floor.trackers ?? []).length &&
      !(floor.areas ?? []).length;
    return html`
      <div
        class="editor ${this._fullscreen ? "fullscreen" : ""} ${this._mobileInspector ? "show-inspector" : ""} ${this._previewCollapsed ? "preview-collapsed" : ""} ${this._keyboardOpen ? "keyboard-open" : ""}"
        popover=${this._fullscreen ? "manual" : nothing}
        @pointerdown=${this._onEditorPointerDown}
      >
        ${this._floorMenuOpen || this._addMenuOpen
          ? html`<div
              class="pop-backdrop"
              @click=${() => {
                this._floorMenuOpen = false;
                this._addMenuOpen = false;
                this._addQuery = "";
              }}
            ></div>`
          : nothing}
        <div class="toolbar">
          <div class="editor-brand">
            <ha-icon icon="mdi:floor-plan"></ha-icon>
            <strong>${c.title || "Untitled plan"}</strong>
            <button class="project-settings" aria-label="Project settings" title="Project settings"
              @click=${() => this._jumpToInspector(true)}><ha-icon icon="mdi:cog-outline"></ha-icon></button>
          </div>
          <!-- History -->
          <div class="group history">
            <button aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" ?disabled=${!this._history.length} @click=${this._undo}>
              <ha-icon icon="mdi:undo"></ha-icon>
            </button>
            <button aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" ?disabled=${!this._future.length} @click=${this._redo}>
              <ha-icon icon="mdi:redo"></ha-icon>
            </button>
          </div>

          <label class="tool-compact">
            <ha-icon icon=${TOOL_META[this._tool].icon}></ha-icon>
            <select aria-label="Drawing tool" .value=${this._tool}
              @change=${(event: Event) => this._chooseTool((event.target as HTMLSelectElement).value as Tool)}>
              ${TOOLS.map((tool) =>
                html`<option value=${tool}>${TOOL_META[tool].label}</option>`)}
            </select>
          </label>

          <!-- Insert — one popover for everything droppable on the floor -->
          <span class="pop-wrap insert-menu">
            <button
              aria-haspopup="true"
              aria-expanded=${this._addMenuOpen}
              @click=${() => {
                this._addMenuOpen = !this._addMenuOpen;
                this._floorMenuOpen = false;
              }}
            >
              + Add
            </button>
            ${this._addMenuOpen ? this._renderAddMenu() : nothing}
          </span>


          <!-- Expand: break out of HA's narrow config dialog into a full-screen
               workspace. Kept next to the tools so it's reachable even when the
               toolbar wraps at dialog width. -->
          <button
            class=${this._fullscreen ? "active expand-toggle" : "expand-toggle"}
            aria-pressed=${this._fullscreen}
            aria-label=${this._fullscreen ? "Exit full screen" : "Expand"}
            title=${this._fullscreen ? "Exit full screen (Esc)" : "Edit full screen — more room for the canvas"}
            @click=${() => this._toggleFullscreen()}
          >
            <ha-icon icon=${this._fullscreen ? "mdi:fullscreen-exit" : "mdi:fullscreen"}></ha-icon>
            <span class="expand-label">${this._fullscreen ? "Exit" : "Expand"}</span>
          </button>

          <!-- Apply: save the plan to the dashboard and keep editing (issue
               #198). HA's own Save closes the dialog, and the preview beside
               the editor is too small to judge where an icon really lands, so
               checking one nudge cost a save, a close, a look, then reopening
               and re-expanding the editor. Next to Expand because that is
               where the need bites hardest: the fullscreen workspace covers
               HA's footer, Save included. -->
          <button
            class="apply-btn"
            ?disabled=${this._applyState === "saving" || this._cardIsNew}
            title=${this._cardIsNew
              ? APPLY_NEW_CARD
              : "Save to the dashboard without closing the editor — the card behind updates"}
            @click=${this._apply}
          >
            <ha-icon
              icon=${this._applyState === "saved" ? "mdi:check" : "mdi:content-save-outline"}
            ></ha-icon>
            ${this._applyState === "saved"
              ? "Saved"
              : this._applyState === "saving"
                ? "Saving…"
                : "Apply"}
          </button>
          ${this._applyError ? html`<span class="apply-error">${this._applyError}</span>` : nothing}

        </div>

        <div class="workspace">
          <!-- Tools — modes; exactly one is active at a time -->
          <nav class="tool-rail" aria-label="Drawing tools">
            ${TOOLS.map(
              (t) => html`
                <button
                  class=${this._tool === t ? "active" : ""}
                  aria-pressed=${this._tool === t}
                  title=${TOOL_META[t].label}
                  @click=${() => this._chooseTool(t)}
                >
                  <ha-icon icon=${TOOL_META[t].icon}></ha-icon><span>${TOOL_META[t].label}</span>
                </button>`
            )}
          </nav>
        <div class="canvas-column">
          <div class="canvas-heading">
          <!-- Floor — switch + add inline; rename/delete behind the gear -->
          <span class="floors pop-wrap">
            <ha-icon icon="mdi:layers-outline"></ha-icon><label for="editing-floor">Floor</label>
            <select id="editing-floor" aria-label="Editing floor"
              @change=${(e: Event) => {
                this._switchFloor((e.target as HTMLSelectElement).value);
                // Hand focus back to the canvas: while the <select> keeps it,
                // isTypingPath swallows every shortcut — most visibly Ctrl+V
                // after a cross-floor copy (issue #37).
                this._canvasWrap?.focus({ preventScroll: true });
              }}
            >
              ${floors.map(
                (f) =>
                  html`<option value=${f.id} .selected=${f.id === this._activeFloorId}>${f.name}</option>`
              )}
            </select>
            <button
              aria-label="Add floor"
              title="Add a floor (copies the current walls)"
              @click=${this._addFloor}
            >
              +
            </button>
            <button
              aria-label="Floor settings"
              title="Rename or delete this floor"
              aria-haspopup="true"
              aria-expanded=${this._floorMenuOpen}
              @click=${() => {
                this._floorMenuOpen = !this._floorMenuOpen;
                this._addMenuOpen = false;
                this._addQuery = "";
              }}
            >
              <ha-icon icon="mdi:cog-outline"></ha-icon>
            </button>
            ${this._floorMenuOpen
              ? html`<div class="pop">
                  ${this._renderHaFloorRow(floor)}
                  <!-- Reorder (issue #66): the safe alternative to cut-and-
                       pasting floor blocks in YAML, which drops/duplicates
                       ids. Position in this list is the switcher order. -->
                  <div class="pop-row">
                    <label>Order</label>
                    <button
                      aria-label="Move floor up"
                      title="Move this floor up the list"
                      ?disabled=${floors.length < 2 || floors[0]?.id === this._activeFloorId}
                      @click=${() => this._moveFloor(-1)}
                    >
                      <ha-icon icon="mdi:arrow-up"></ha-icon>
                    </button>
                    <button
                      aria-label="Move floor down"
                      title="Move this floor down the list"
                      ?disabled=${floors.length < 2 ||
                      floors[floors.length - 1]?.id === this._activeFloorId}
                      @click=${() => this._moveFloor(1)}
                    >
                      <ha-icon icon="mdi:arrow-down"></ha-icon>
                    </button>
                  </div>
                  <div class="pop-row">
                    <label>Rename</label>
                    <input
                      class="floor-name"
                      type="text"
                      .value=${floor?.name ?? ""}
                      @change=${(e: Event) =>
                        this._renameFloor(this._activeFloorId, (e.target as HTMLInputElement).value)}
                    />
                  </div>
                  <!-- Issue #67: switcher-button label, per-floor accent, and
                       which floor the live card opens on. -->
                  <div class="pop-row">
                    <label>Short</label>
                    <input
                      type="text"
                      maxlength="8"
                      placeholder="e.g. GF"
                      title="Short label for the card's floor-switcher button"
                      .value=${floor?.short ?? ""}
                      @change=${(e: Event) =>
                        this._commitFloor({
                          short: (e.target as HTMLInputElement).value.trim() || undefined,
                        })}
                    />
                  </div>
                  <div class="pop-row">
                    <label>Color</label>
                    <input
                      type="color"
                      title="Accent for this floor's switcher button while active"
                      .value=${floor?.color ?? "#03a9f4"}
                      @input=${(e: Event) =>
                        this._commitFloor({ color: (e.target as HTMLInputElement).value })}
                    />
                    <button
                      aria-label="Clear floor color"
                      title="Back to the theme color"
                      ?disabled=${!floor?.color}
                      @click=${() => this._commitFloor({ color: undefined })}
                    >
                      <ha-icon icon="mdi:water-off-outline"></ha-icon>
                    </button>
                  </div>
                  <div class="pop-row">
                    <label>Default</label>
                    <input
                      type="checkbox"
                      title="Open the live card on this floor"
                      .checked=${this._config.defaultFloor === this._activeFloorId}
                      @change=${(e: Event) =>
                        this._commit({
                          ...this._config,
                          defaultFloor: (e.target as HTMLInputElement).checked
                            ? this._activeFloorId
                            : undefined,
                        })}
                    />
                  </div>
                  <!-- Floor Summary Settings (issue #234) -->
                  ${(() => {
                    const summaryEnabled = floor
                      ? floorSummaryShown(floor, this._config.floorSummary)
                      : false;
                    return html`
                      <div class="pop-row" style="margin-top: 6px;">
                        <label>Summary enabled</label>
                        <input
                          type="checkbox"
                          title="Show aggregate summary on switcher button"
                          .checked=${summaryEnabled}
                          @change=${(e: Event) =>
                            this._commitFloor({
                              summary: {
                                ...floor?.summary,
                                enabled: (e.target as HTMLInputElement).checked,
                              },
                            })}
                        />
                      </div>
                      ${summaryEnabled
                        ? html`
                            <div class="pop-row">
                              <label>Temp helper</label>
                              ${this._renderEntityPicker(
                                floor?.summary?.temperatureEntity ?? "",
                                (entity) =>
                                  this._commitFloor({
                                    summary: {
                                      ...floor?.summary,
                                      temperatureEntity: entity || undefined,
                                    },
                                  }),
                                ["sensor", "climate"]
                              )}
                            </div>
                            <div class="pop-row">
                              <label>Humidity helper</label>
                              ${this._renderEntityPicker(
                                floor?.summary?.humidityEntity ?? "",
                                (entity) =>
                                  this._commitFloor({
                                    summary: {
                                      ...floor?.summary,
                                      humidityEntity: entity || undefined,
                                    },
                                  }),
                                ["sensor", "climate"]
                              )}
                            </div>
                            <div class="pop-row">
                              <label>Presence helper</label>
                              ${this._renderEntityPicker(
                                floor?.summary?.presenceEntity ?? "",
                                (entity) =>
                                  this._commitFloor({
                                    summary: {
                                      ...floor?.summary,
                                      presenceEntity: entity || undefined,
                                    },
                                  }),
                                ["binary_sensor", "input_boolean", "person", "device_tracker"]
                              )}
                            </div>
                          `
                        : nothing}
                    `;
                  })()}

                  <button
                    class="danger pop-action"
                    ?disabled=${floors.length <= 1}
                    @click=${() => {
                      this._deleteFloor();
                      this._floorMenuOpen = false;
                    }}
                  >
                    <ha-icon icon="mdi:delete-outline"></ha-icon> Delete this floor
                  </button>
                </div>`
              : nothing}
          </span>
            <span class="spacer"></span>
          <!-- Labels: declutter a dense plan while editing (issue #52). -->
          <button
            class="icon-btn"
            aria-pressed=${this._hideLabels}
            title=${this._hideLabels
              ? "Show element labels on the canvas"
              : "Hide element labels — easier to aim on a dense plan"}
            @click=${() => {
              this._hideLabels = !this._hideLabels;
            }}
          >
            <ha-icon
              icon=${this._hideLabels ? "mdi:label-off-outline" : "mdi:label-outline"}
            ></ha-icon>
            Labels
          </button>

          <!-- Trace template: show / hide the floor's tracing paper without
               opening its panel. Only there when this floor has one. -->
          ${this._trace()
            ? html`<button
                class="icon-btn"
                aria-pressed=${!this._trace()!.visible}
                title=${this._trace()!.visible
                  ? "Hide the trace template — see the plan on its own"
                  : "Show the trace template under the plan"}
                @click=${() => {
                  const visible = !this._trace()!.visible;
                  if (!visible) this._endTraceMode();
                  this._patchTrace({ visible });
                }}
              >
                <ha-icon
                  icon=${this._trace()!.visible ? "mdi:layers-outline" : "mdi:layers-off-outline"}
                ></ha-icon>
                Trace
              </button>`
            : nothing}


          </div>
        <div class="canvas-outer">
        <!-- The viewport keeps the canvas's aspect ratio so its height does not
             grow with the zoom level. Otherwise zooming in made this box taller,
             which pushed the zoom buttons (anchored to its bottom-right) down the
             page — you had to chase the + button between clicks. Fullscreen sizes
             the viewport from the available space instead, which is why it never
             had the problem. -->
        <div
          class="canvas-wrap"
          tabindex="0"
          style=${this._fullscreen
            ? nothing
            : `aspect-ratio:${cssNumber(c.width, DEFAULT_WIDTH)} / ${cssNumber(c.height, DEFAULT_HEIGHT)};--plan-ratio:${cssNumber(c.width, DEFAULT_WIDTH)} / ${cssNumber(c.height, DEFAULT_HEIGHT)};`}
          @wheel=${this._onCanvasWheel}
          @scroll=${this._onCanvasScroll}
        >
          <!-- The stage doubles as the card's .plan box for overlay sizing: same
               --fp-u, so a badge measured in canvas units previews here at the
               size a card of this width would draw it (issue #192). The editor
               never rotates the plan, so the stage's measured width is the
               plan's. -->
          <div class="stage ${overlay === "plan" ? "scale-plan" : ""}"
               style="aspect-ratio: ${cssNumber(c.width, DEFAULT_WIDTH)} / ${cssNumber(
            c.height, DEFAULT_HEIGHT)}; width:${this._zoom * 100}%;
                   --fp-plan-w: ${cssNumber(c.width, DEFAULT_WIDTH)};${overlayMinW === undefined
            ? ""
            : `--fp-min-w: ${overlayMinW}px;`}${skinStyle(
            c.skin
          )}${paletteStyle(c.palette)}">
            <!-- Keyed on the skin and the palette, for the repaint reason
                 documented on the card's SVG (issue #122): a var() inside a
                 presentation attribute does not repaint when the custom
                 property changes, so without this the canvas kept the previous
                 skin's doors and room fills — and, since issue #265, would show
                 a palette colour's old value while you were editing it. -->
            ${keyed(
              `${c.skin ?? ""}|${paletteKey(c.palette)}`,
              svg`<svg
              viewBox="0 0 ${c.width} ${c.height}"
              preserveAspectRatio="none"
              class=${this._tool}
              @pointerdown=${this._onCanvasDown}
              @pointermove=${this._onCanvasMove}
              @pointerup=${this._onCanvasUp}
              @pointercancel=${this._onPointerCancel}
            >
              <rect
                x="0"
                y="0"
                width=${c.width}
                height=${c.height}
                fill=${c.background ?? SKIN_PAPER}
              />
              ${bgImage
                ? svg`<image href=${bgImage.href} x="0" y="0" width=${c.width} height=${c.height}
                            preserveAspectRatio=${imageFitRatio(floor.imageFit)}
                            opacity=${floor.imageOpacity ?? 1}
                            style=${bgImage.filter ? `filter: ${bgImage.filter}` : nothing} />`
                : nothing}
              ${this._renderTraceLayer()}
              ${this._renderGrid()}
              ${this._renderRefFloor()}
              ${repeat(
                visibleAreas,
                (a, i) => a.id || i,
                (a, i) => svg`<g opacity=${this._layerOpacityAttribute("area", a.id)} pointer-events=${this._layerVisible("area", a.id) ? "auto" : "none"}>${this._renderAreaSel(a, scopingAreaId, roomTints[i])}</g>`
              )}
              ${repeat(
                visibleRoofs,
                (r, i) => r.id || i,
                (r) => svg`<g opacity=${this._layerOpacityAttribute("roof", r.id)} pointer-events=${this._layerVisible("roof", r.id) ? "auto" : "none"}>${this._renderRoofSel(r)}</g>`
              )}
              <!-- Dead spaces (issue #88), same layer position as the card so
                   what you draw is what you get. Live while you draw: closing
                   the last wall of a shaft hatches it, and dropping a door into
                   it clears the hatching again — which is the fastest way to
                   see that the card agrees with you about what is sealed. -->
              ${deadSpaceRings.length
                ? svg`<g opacity=${this._layerOpacityAttribute("wall")} pointer-events="none">
                      ${renderDeadSpaceHatch(`${this._wallMaskId}-dead`)}
                      ${deadSpaceRings.map((ring) => renderDeadSpace(ring, `${this._wallMaskId}-dead`))}
                    </g>`
                : nothing}
              <!-- Light pools (issue #6), same layer position as the card so
                   what you place is what you get. Previewed at full strength
                   with no hass in the editor, so the radius is adjustable
                   without having to turn the real light on. -->
              ${renderGlowMask(
                visibleFurniture, c.width, c.height,
                `${this._wallMaskId}-glowmask`, this._symbols()
              )}
              <g class="fp-glows"
                 mask=${visibleFurniture.length ? `url(#${this._wallMaskId}-glowmask)` : nothing}>
              ${visibleItems.map((it, i) => {
                  if (!it.glow) return nothing;
                  // An off light draws nothing, as on the card; only a glow
                  // with no readable state previews lit (issue #108).
                  const paint = editorGlowPaint(it, this.hass?.states[it.entity]);
                  return paint
                    ? svg`<g opacity=${this._layerOpacityAttribute("item", it.id)} pointer-events=${this._layerVisible("item", it.id) ? "auto" : "none"}>${renderGlow(it, paint, `${this._wallMaskId}-glow-${i}`, lightWalls)}</g>`
                    : nothing;
                })}
              </g>
              ${
                // Radius guide for the selected glow (issue #108). Sizing an
                // unlit light would otherwise be blind, now that an off light
                // correctly draws nothing. Editor-only chrome, like the
                // tracker zone outline.
                //
                // Deliberately the *configured* radius, not the brightness-
                // scaled one (issue #123): this is the handle for the value you
                // are setting, which is the pool's size at full brightness. A
                // guide that shrank as the bulb dimmed would move while you
                // dragged it, and would never show the size you actually typed.
                visibleItems.map((it) => {
                  if (!it.glow || !this._isSel("item", it.id)) return nothing;
                  const r = cssNumber(it.glowRadius, DEFAULT_GLOW_RADIUS);
                  // A strip's guide is its pool's own outline (issue #298).
                  const run = stripRun(it);
                  if (run) return svg`<g opacity=${this._layerOpacityAttribute("item", it.id)} pointer-events="none"><path class="glow-guide" d=${stripOutline(run, r)} /></g>`;
                  // A spot's guide is its cone (issue #388).
                  const cone = spotCone(it);
                  return cone
                    ? svg`<g opacity=${this._layerOpacityAttribute("item", it.id)} pointer-events="none"><polygon class="glow-guide"
                                   points=${conePoints(it.x, it.y, r, cone.bearing, cone.width / 2)
                                     .map((p) => `${p.x},${p.y}`).join(" ")} /></g>`
                    : svg`<g opacity=${this._layerOpacityAttribute("item", it.id)} pointer-events="none"><circle class="glow-guide" cx=${it.x} cy=${it.y} r=${r} /></g>`;
                })
              }
              ${visibleFurniture.map((f) => svg`<g opacity=${this._layerOpacityAttribute("furniture", f.id)} pointer-events=${this._layerVisible("furniture", f.id) ? "auto" : "none"}>${this._renderFurnitureSel(f)}</g>`)}
              ${renderWallMask(maskOpenings, c.width, c.height, this._wallMaskId)}
              ${(() => {
                const renderWall = (
                  w: Wall,
                  sideWallInfo?: { area: Area; side: RectAreaSide; edgeIndex: number; segmentIndex: number }
                ) => this._renderWall(w, sideWallInfo);
                return visibleWalls.map((w) => svg`<g opacity=${this._layerOpacityAttribute("wall", w.id)} pointer-events=${this._layerVisible("wall", w.id) ? "auto" : "none"}>${renderWall(w, sideWallInfoFor(w))}</g>`);
              })()}
              <!-- Room outlines, same layer position as the card so what you
                   place is what you get. Only a static borderColor draws here,
                   there being no hass to resolve a live color from — but the
                   clip ids are passed anyway, so wiring a live preview in later
                   cannot silently land on the unclipped path. -->
              <g mask=${`url(#${this._wallMaskId})`}>
              ${visibleAreas.map((a, i) =>
                svg`<g opacity=${this._layerOpacityAttribute("area", a.id)} pointer-events=${this._layerVisible("area", a.id) ? "auto" : "none"}>${renderAreaBorder(a, undefined, `${this._wallMaskId}-area-${i}`)}</g>`
                )}
              </g>
              ${visibleItems.map((it) => svg`<g opacity=${this._layerOpacityAttribute("item", it.id)} pointer-events=${this._layerVisible("item", it.id) ? "auto" : "none"}>${this._renderStripSel(it)}</g>`)}
              ${visibleItems.map((it) => svg`<g opacity=${this._layerOpacityAttribute("item", it.id)} pointer-events=${this._layerVisible("item", it.id) ? "auto" : "none"}>${this._renderSpotAim(it)}</g>`)}
              ${repeat(
                // Keyed by id: switching floors must create fresh DOM. Reused
                // nodes would CSS-transition from the previous floor's opening
                // state — a window briefly plays a door swing (issue #50).
                visibleOpenings,
                (o, i) => o.id || i,
                (o) => svg`<g opacity=${this._layerOpacityAttribute("opening", o.id)} pointer-events=${this._layerVisible("opening", o.id) ? "auto" : "none"}>${this._renderOpeningSel(o)}</g>`
              )}
              ${repeat(
                visibleTrackers,
                (tr, i) => tr.id || i,
                (tr) => svg`<g opacity=${this._layerOpacityAttribute("tracker", tr.id)} pointer-events=${this._layerVisible("tracker", tr.id) ? "auto" : "none"}>${this._renderTrackerSel(tr)}</g>`
              )}
              ${visiblePanels.map((p) => svg`<g opacity=${this._layerOpacityAttribute("panel", p.id)} pointer-events=${this._layerVisible("panel", p.id) ? "auto" : "none"}>${this._renderPanelLeaderSel(p, floor)}</g>`)}
              ${
                this._draftTracker
                  ? svg`<rect class="tracker-draft"
                              x=${Math.min(this._draftTracker.x0, this._draftTracker.x1)}
                              y=${Math.min(this._draftTracker.y0, this._draftTracker.y1)}
                              width=${Math.abs(this._draftTracker.x1 - this._draftTracker.x0)}
                              height=${Math.abs(this._draftTracker.y1 - this._draftTracker.y0)}
                              rx="4" />`
                  : nothing
              }
              ${
                this._draft
                  ? svg`<g class="fp-wall-neon"><line x1=${this._draft.x1} y1=${this._draft.y1}
                              x2=${this._draft.x2} y2=${this._draft.y2}
                              class="wall draft" mask=${`url(#${this._wallMaskId})`}
                              stroke-width=${WALL_THICKNESS} /></g>`
                  : nothing
              }
              ${this._renderAreaDraft()}
              ${wallFindings.length ? this._renderWallCheckMarks(wallFindings, wallCheckCurrent) : nothing}
              ${
                this._marquee
                  ? svg`<rect x=${Math.min(this._marquee.x0, this._marquee.x1)}
                              y=${Math.min(this._marquee.y0, this._marquee.y1)}
                              width=${Math.abs(this._marquee.x1 - this._marquee.x0)}
                              height=${Math.abs(this._marquee.y1 - this._marquee.y0)}
                              class="marquee" />`
                  : nothing
              }
              ${this._renderTraceOverlay()}
            </svg>`
            )}
            <div class="items">
              ${(c.floors ?? []).length > 1 || (c.floors ?? []).some((f) => floorSummaryShown(f, c.floorSummary))
                ? this._renderSwitcherHandle(c)
                : nothing}
              ${visibleTexts.map((t) => this._renderTextOverlay(t, c, overlay))}
              ${visibleOpenings
                .filter((o) => hasShutterMark(o))
                .map((o) => this._renderShutterMarkOverlay(o, c, overlay))}
              ${visibleOpenings
                .filter((o) => hasOpeningMark(o))
                .map((o) => this._renderOpeningMarkOverlay(o, c, overlay))}
              ${visibleItems.map((it) => this._renderItemOverlay(it, c, overlay))}
              ${visiblePanels.map((p) => this._renderPanelOverlay(p, c))}
            </div>
          </div>
        </div>
        ${floorEmpty && !this._draft && !this._draftTracker && !this._draftArea
          ? html`<div class="empty-hint">
              <div>
                <b>Draw your first room:</b> pick the <b>Wall</b> tool and drag on the canvas.<br />
                Then drop doors, windows and devices onto it.
              </div>
            </div>`
          : nothing}
        <div class="zoom-overlay">
          <button aria-label="Zoom out" title="Zoom out" @click=${() => this._setZoom(this._zoom - 0.25)}>
            <ha-icon icon="mdi:minus"></ha-icon>
          </button>
          <button class="zoom-val-btn" title="Use full canvas width (100%)" @click=${() => this._setZoom(1)}>
            ${Math.round(this._zoom * 100)}% width
          </button>
          <button aria-label="Zoom in" title="Zoom in" @click=${() => this._setZoom(this._zoom + 0.25)}>
            <ha-icon icon="mdi:plus"></ha-icon>
          </button>
          <button aria-label="Fit to view" title="Fit the whole plan; refit automatically on resize"
            aria-pressed=${this._fitToViewport} class=${this._fitToViewport ? "active" : ""} @click=${this._fitView}>
            <ha-icon icon="mdi:fit-to-screen-outline"></ha-icon> Fit
          </button>
        </div>
        </div>

          ${this._renderWallCheck(wallFindings, wallCheckCurrent)}
          ${this._renderContextBar()}
        </div>
        <aside class="side" aria-label="Inspector">
          <div class="inspector-heading">
            <div class="inspector-tabs" role="tablist" aria-label="Inspector" @keydown=${this._onInspectorTabKeyDown}>
              <button id="selection-tab" role="tab" aria-selected=${!this._projectOpen && !this._layersOpen}
                aria-controls="selection-panel" tabindex=${!this._projectOpen && !this._layersOpen ? 0 : -1}
                @click=${() => this._setInspector("selection")}>Selection</button>
              <button id="layers-tab" role="tab" aria-selected=${this._layersOpen}
                aria-controls="layers-panel" tabindex=${this._layersOpen ? 0 : -1}
                @click=${() => this._setInspector("layers")}>Layers</button>
              <button id="project-tab" role="tab" aria-selected=${this._projectOpen}
                aria-controls="project-panel" tabindex=${this._projectOpen ? 0 : -1}
                @click=${() => this._setInspector("project")}>Project</button>
            </div>
            <button class="preview-toggle" aria-expanded=${!this._previewCollapsed}
              @click=${() => { this._previewCollapsed = !this._previewCollapsed; }}>
              ${this._previewCollapsed ? "Show plan" : "Hide plan"}</button>
            <button class="canvas-jump" @click=${() => this._jumpToCanvas()}>Done</button>
          </div>
          <div id="selection-panel" role="tabpanel" aria-labelledby="selection-tab" ?hidden=${this._projectOpen || this._layersOpen}>
            ${this._projectOpen || this._layersOpen ? nothing : this._renderElementEdit()}
          </div>
          <div id="layers-panel" role="tabpanel" aria-labelledby="layers-tab" ?hidden=${!this._layersOpen}>
            ${this._layersOpen ? this._renderLayersPanel() : nothing}
          </div>
          <div id="project-panel" role="tabpanel" aria-labelledby="project-tab" ?hidden=${!this._projectOpen}>
            ${this._projectOpen ? this._renderPanel() : nothing}
          </div>
        </aside>
        </div>
      </div>
    `;
  }

  /**
   * `ha-entity-picker` when defined, else a plain entity-id input — mirrors
   * the icon-picker fallback so entity binding never silently dead-ends when
   * the helper load fails or the editor runs outside HA.
   */
  /**
   * Render a FormSpec: real `<ha-form>` (native HA selectors) when the
   * element is defined, otherwise the same schema through plain inputs.
   * Patches route through `apply(patch, live)` — `live` marks continuous
   * fields (typing, sliders) for the burst-history path.
   */
  private _renderForm(
    spec: FormSpec,
    apply: (patch: Record<string, unknown>, live: boolean) => void
  ): TemplateResult {
    const actionNames = this._actionYaml && customElements.get("ha-yaml-editor") ? actionFieldNames(spec) : [];
    if (actionNames.length) {
      // `moreInfoEntity` is the dropdown's stand-in for `tap_action.entity`,
      // which the YAML holds itself; showing both would let them disagree.
      const rest = spec.fields.filter((f) => !actionNames.includes(f.name) && f.name !== "moreInfoEntity");
      return html`${rest.length ? this._renderForm({ ...spec, fields: rest }, apply) : nothing}
        ${this._renderActionYaml(spec, actionNames, apply)}`;
    }
    if (customElements.get("ha-form")) {
      const draft = this._numberDraft;
      const data = draft?.form.isConnected && spec.fields.some((field) => field.name === draft.name)
        ? { ...spec.data, [draft.name]: draft.value } : spec.data;
      return html`<ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${spec.fields}
        .computeLabel=${formLabel}
        .computeHelper=${formHelper}
        @focusout=${(ev: FocusEvent) => {
          if (this._numberDraft?.form === ev.currentTarget) {
            this._numberDraft = undefined;
            this.requestUpdate();
          }
        }}
        @value-changed=${(ev: CustomEvent) => {
          // ha-form re-fires a consolidated event (detail.value = full data
          // object); keep it from bubbling out into HA's dialog.
          ev.stopPropagation();
          const raw = diffFormValue(data, ev.detail.value as Record<string, unknown>, spec.fields);
          const changed = Object.keys(raw);
          const field = changed.length === 1 ? spec.fields.find((f) => f.name === changed[0]) : undefined;
          const form = ev.currentTarget as HTMLElement;
          // HA emits on every keystroke. Keep an in-progress number in its
          // input while the config uses the normalized value: otherwise the
          // first "9" in "96" clamps to 10 and the next digit produces 106.
          // Blur restores the normalized value, including empty required fields.
          if (field && "number" in field.selector && form.matches(":focus-within")) {
            this._numberDraft = { form, name: field.name, value: raw[field.name] };
            this.requestUpdate();
          }
          const patch = normalizeFormPatch(raw, spec.fields);
          const names = Object.keys(patch);
          if (!names.length) return;
          const live =
            names.length === 1 && isLiveField(spec.fields.find((f) => f.name === names[0])!);
          apply(spec.toPatch(patch), live);
        }}
      ></ha-form>`;
    }
    return html`${spec.fields.map((f) => this._renderFallbackField(spec, f, apply))}
      ${spec.fields.some((field) => "ui_action" in field.selector)
        ? html`<p class="hint action-editor-note">Edit tap, hold and double-tap actions in the Home Assistant editor.</p>`
        : nothing}`;
  }

  /** The Behavior group's actions in HA's own YAML editor (issue #314). */
  private _renderActionYaml(
    spec: FormSpec,
    names: string[],
    apply: (patch: Record<string, unknown>, live: boolean) => void
  ): TemplateResult {
    const value: Record<string, unknown> = {};
    for (const name of names) if (spec.data[name] != null) value[name] = spec.data[name];
    const primary = this._primary();
    const key = primary ? `${primary.kind}:${primary.id}` : "";
    const json = JSON.stringify(value);
    const seen = this._actionYamlSeen;
    if (seen.key !== key || seen.json !== json) {
      this._actionYamlSeen = { key, json, gen: seen.gen + 1 };
      // A refused edit's message belongs to the YAML it was about; a new
      // element (or an undo) brings fresh YAML, so drop it.
      if (this._actionYamlError) this._actionYamlError = "";
    }
    return html`<div class="action-yaml">
      ${keyed(this._actionYamlSeen.gen, html`<ha-yaml-editor
        .hass=${this.hass}
        .defaultValue=${value}
        @value-changed=${(ev: CustomEvent<{ value: unknown; isValid?: boolean }>) => {
          ev.stopPropagation();
          if (ev.detail.isValid === false) return;
          const result = actionYamlPatch(ev.detail.value, names);
          if ("error" in result) {
            this._actionYamlError = result.error;
            return;
          }
          this._actionYamlError = "";
          const next: Record<string, unknown> = {};
          for (const name of names) if (result.patch[name] !== undefined) next[name] = result.patch[name];
          const nextJson = JSON.stringify(next);
          if (nextJson === this._actionYamlSeen.json) return;
          this._actionYamlSeen = { ...this._actionYamlSeen, json: nextJson };
          // Live, like typing in a field: one undo step per burst of edits.
          apply(spec.toPatch(result.patch), true);
        }}
      ></ha-yaml-editor>`)}
      ${this._actionYamlError
        ? html`<p class="hint action-yaml-error" role="alert">${this._actionYamlError}</p>`
        : nothing}
    </div>`;
  }

  private _renderEssentialForm(
    spec: FormSpec,
    names: readonly string[],
    apply: (patch: Record<string, unknown>, live: boolean) => void
  ): TemplateResult {
    return html`<div class="essential-fields">
      ${formSlice(spec, names).fields.map((field) => {
        const number = field.selector.number as Record<string, unknown> | undefined;
        const compact = number ? { ...field, selector: { number: { ...number, mode: "box" } } }
          : field.name === "goToFloor" ? { ...field, helper: "Tap this object to change floors." } : field;
        const compactColumn = number || field.name === "hand";
        return html`<div class=${compactColumn ? "essential-field" : "essential-field full"}>
          ${this._renderForm({ ...spec, fields: [compact] }, apply)}
        </div>`;
      })}
    </div>`;
  }

  private _applyFallback(
    spec: FormSpec,
    field: FormField,
    value: unknown,
    live: boolean,
    apply: (patch: Record<string, unknown>, live: boolean) => void
  ): void {
    const patch = normalizeFormPatch({ [field.name]: value }, spec.fields);
    if (field.name in patch) apply(spec.toPatch(patch), live && isLiveField(field));
  }

  /** One plain-input row per schema field — the outside-HA / load-failure path. */
  private _renderFallbackField(
    spec: FormSpec,
    f: FormField,
    apply: (patch: Record<string, unknown>, live: boolean) => void
  ): TemplateResult {
    const value = spec.data[f.name];
    const sel = f.selector;
    if ("select" in sel) {
      const select = sel.select as {
        options: { value: string; label: string }[];
        custom_value?: boolean;
      };
      const options = select.options;
      // `custom_value` means "pick one of these, or type your own" — a <select>
      // can't express that, so mirror HA's combo box with a datalist-backed
      // input (the Area name field, which doubles as its HA-area link).
      if (select.custom_value) {
        const listId = `sel-${f.name}-${options.length}`;
        return html`<div class="row wide">
          <label for=${`field-${f.name}`}>${f.label}</label>
          <input id=${`field-${f.name}`}
            type="text"
            list=${listId}
            .value=${String(value ?? "")}
            @change=${(e: Event) =>
              this._applyFallback(spec, f, (e.target as HTMLInputElement).value, false, apply)}
          />
          <datalist id=${listId}>
            ${options.map((o) => html`<option value=${o.value}></option>`)}
          </datalist>
        </div>`;
      }
      return html`<div class="row">
        <label for=${`field-${f.name}`}>${f.label}</label>
        <select id=${`field-${f.name}`}
          .value=${String(value ?? "")}
          @change=${(e: Event) =>
            this._applyFallback(spec, f, (e.target as HTMLSelectElement).value, false, apply)}
        >
          ${options.map(
            (o) => html`<option value=${o.value} ?selected=${o.value === value}>${o.label}</option>`
          )}
        </select>
      </div>`;
    }
    if ("boolean" in sel) {
      return html`<div class="row">
        <label for=${`field-${f.name}`}>${f.label}</label>
        <input id=${`field-${f.name}`}
          type="checkbox"
          .checked=${!!value}
          @change=${(e: Event) =>
            this._applyFallback(spec, f, (e.target as HTMLInputElement).checked, false, apply)}
        />
      </div>`;
    }
    if ("number" in sel) {
      const n = sel.number as { min?: number; max?: number; step?: number; mode?: string };
      const slider = n.mode === "slider";
      return html`<div class="row">
        <label for=${`field-${f.name}`}>${f.label}</label>
        ${slider
          ? html`<input aria-label=${f.label}
              type="range"
              min=${n.min ?? 0}
              max=${n.max ?? 100}
              step=${n.step ?? 1}
              .value=${String(value ?? n.min ?? 0)}
              @input=${(e: Event) =>
                this._applyFallback(spec, f, Number((e.target as HTMLInputElement).value), true, apply)}
            />`
          : nothing}
        <input id=${`field-${f.name}`}
          class="num"
          type="number"
          min=${n.min ?? nothing}
          max=${n.max ?? nothing}
          step=${n.step ?? nothing}
          .value=${String(value ?? "")}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            this._applyFallback(
              spec,
              f,
              input.value === "" ? undefined : Number(input.value),
              false,
              apply
            );
            // An invalid required value is dropped by normalizeFormPatch —
            // re-sync the box so it never shows a value that wasn't stored.
            input.value = String(spec.data[f.name] ?? "");
          }}
        />
      </div>`;
    }
    if ("entity" in sel) {
      const entitySel = sel.entity as {
        filter?: { domain?: string[] }[];
        include_entities?: string[];
      };
      return html`<div class="row wide">
        <label for=${`field-${f.name}`}>${f.label}</label>
        ${this._renderEntityPicker(
          String(value ?? ""),
          (v) => this._applyFallback(spec, f, v, false, apply),
          entitySel.filter?.[0]?.domain,
          entitySel.include_entities,
          `field-${f.name}`
        )}
      </div>`;
    }
    if ("icon" in sel) {
      return html`<div class="row wide">
        <label for=${`field-${f.name}`}>${f.label}</label>
        <input id=${`field-${f.name}`}
          type="text"
          placeholder=${(sel.icon as { placeholder?: string }).placeholder ?? "mdi:…"}
          .value=${String(value ?? "")}
          @change=${(e: Event) =>
            this._applyFallback(spec, f, (e.target as HTMLInputElement).value, false, apply)}
        />
      </div>`;
    }
    // Actions need HA's action editor — configurable via YAML outside HA.
    if ("ui_action" in sel) return html`${nothing}`;
    return html`<div class="row">
      <label for=${`field-${f.name}`}>${f.label}</label>
      <input id=${`field-${f.name}`}
        type="text"
        .value=${String(value ?? "")}
        @input=${(e: Event) =>
          this._applyFallback(spec, f, (e.target as HTMLInputElement).value, true, apply)}
      />
    </div>`;
  }

  private _renderEntityPicker(
    value: string,
    onChange: (entity: string) => void,
    includeDomains?: string[],
    includeEntities?: string[],
    inputId?: string
  ): TemplateResult {
    if (customElements.get("ha-entity-picker")) {
      return html`<ha-entity-picker
        id=${inputId ?? nothing}
        .hass=${this.hass}
        .value=${value}
        .includeDomains=${includeDomains}
        .includeEntities=${includeEntities}
        allow-custom-entity
        @value-changed=${(e: CustomEvent) => onChange((e.detail.value as string) ?? "")}
      ></ha-entity-picker>`;
    }
    return html`<input
      id=${inputId ?? nothing}
      type="text"
      placeholder="sensor.example"
      .value=${value}
      @change=${(e: Event) => onChange((e.target as HTMLInputElement).value)}
    />`;
  }

  /**
   * Attribute field for the hand-rolled rows, mirroring
   * {@link _renderEntityPicker}: HA's own attribute dropdown when the frontend
   * has registered it, a plain text input otherwise.
   *
   * The dropdown is the whole point — it lists the attributes the entity
   * *actually has*, which is what `ha-form`'s `attribute` selector gives the
   * device's own Attribute field. A repeatable row cannot go through `ha-form`,
   * but that is no reason for it to be a worse control: typing `curent_temp`
   * into a free-text box fails silently at render time, which is exactly the
   * bug a picker cannot have.
   *
   * `entityId` is what the attributes are listed from — the row's own entity
   * when it names one, else the device's, which is the same fallback the
   * reading itself resolves through.
   */
  private _renderAttributePicker(
    entityId: string | undefined,
    value: string,
    onChange: (attribute: string) => void,
    title?: string
  ): TemplateResult {
    if (customElements.get("ha-entity-attribute-picker") && entityId) {
      return html`<ha-entity-attribute-picker
        class="reading-attr"
        .hass=${this.hass}
        .entityId=${entityId}
        .value=${value}
        allow-custom-value
        title=${title ?? nothing}
        @value-changed=${(e: CustomEvent) => onChange((e.detail.value as string) ?? "")}
      ></ha-entity-attribute-picker>`;
    }
    return html`<input
      type="text"
      class="reading-attr"
      placeholder="attribute"
      title=${title ?? nothing}
      .value=${value}
      @change=${(e: Event) => onChange((e.target as HTMLInputElement).value)}
    />`;
  }

  /**
   * Icon field for the hand-rolled rows (issue #106), mirroring
   * {@link _renderEntityPicker}: HA's searchable picker when the frontend has
   * registered it, a plain text input otherwise. Used by the state-rule list,
   * which cannot go through `ha-form` because it is repeatable, and by the
   * device's own icon row that sits beside it (issue #127).
   */
  private _renderIconPicker(
    value: string,
    onChange: (icon: string) => void,
    opts?: { placeholder?: string; title?: string }
  ): TemplateResult {
    if (customElements.get("ha-icon-picker")) {
      return html`<ha-icon-picker
        class="rule-icon"
        .hass=${this.hass}
        .value=${value}
        placeholder=${opts?.placeholder ?? "Icon"}
        title=${opts?.title ?? nothing}
        @value-changed=${(e: CustomEvent) => onChange((e.detail.value as string) ?? "")}
      ></ha-icon-picker>`;
    }
    return html`<input
      type="text"
      class="rule-icon"
      placeholder=${opts?.placeholder ?? "mdi:blinds"}
      title=${opts?.title ?? nothing}
      .value=${value}
      @change=${(e: Event) => onChange((e.target as HTMLInputElement).value)}
    />`;
  }

  /** Toggle the full-screen workspace. */
  private _toggleFullscreen(): void {
    this._fullscreen = !this._fullscreen;
    if (this._fullscreen && this._canvasWrap) {
      // A drag-resized canvas carries inline width/height that would defeat
      // the fullscreen flex fill.
      this._canvasWrap.style.width = "";
      this._canvasWrap.style.height = "";
    }
    // Any open toolbar popover would be orphaned by the layout change.
    this._floorMenuOpen = false;
    this._addMenuOpen = false;
    this._addQuery = "";
  }

  private _chooseTool(tool: Tool): void {
    this._endTraceMode();
    this._tool = tool;
    this._mobileInspector = false;
    this._draft = null;
    this._draftTracker = null;
    this._draftArea = null;
    this._areaHover = null;
    this._areaDragStart = null;
    this._areaDragCurrent = null;
    this._clearAreaDragTimer();
    this._areaDragMoved = false;
  }

  private _setInspector(tab: boolean | "selection" | "layers" | "project"): void {
    const activeTab = typeof tab === "boolean" ? (tab ? "project" : "selection") : tab;
    this._numberDraft = undefined;
    this._projectOpen = activeTab === "project";
    this._layersOpen = activeTab === "layers";
    this.renderRoot.querySelector<HTMLElement>(".side")?.scrollTo({ top: 0 });
  }

  private _onInspectorTabKeyDown = async (event: KeyboardEvent): Promise<void> => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = ["selection", "layers", "project"] as const;
    const active = this._layersOpen ? 1 : this._projectOpen ? 2 : 0;
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (active + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
    this._setInspector(tabs[next]);
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLButtonElement>(["#selection-tab", "#layers-tab", "#project-tab"][next])?.focus();
  };
  private async _jumpToInspector(tab: boolean | "selection" | "layers" | "project" = false): Promise<void> {
    const activeTab = typeof tab === "boolean" ? (tab ? "project" : "selection") : tab;
    this._setInspector(activeTab);
    this._mobileInspector = true;
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(`#${activeTab}-tab`)?.focus({ preventScroll: true });
  }

  private async _jumpToCanvas(): Promise<void> {
    this._mobileInspector = false;
    await this.updateComplete;
    this._canvasWrap?.focus({ preventScroll: true });
  }

  /** A smaller preview should pan to the edited object without replacing manual zoom. */
  private _keepSelectionInPreview(): void {
    if (!this._mobileInspector || this._projectOpen || this._layersOpen || this._gesturePointer !== null) return;
    const done = this.renderRoot.querySelector<HTMLElement>(".canvas-jump");
    const selected = this.renderRoot.querySelector<Element>(".stage .selected");
    const wrap = this._canvasWrap;
    if (!done?.getClientRects().length || !wrap?.clientHeight || !selected) return;
    const view = wrap.getBoundingClientRect();
    const target = selected.getBoundingClientRect();
    const right = view.left + wrap.clientWidth;
    const bottom = view.top + wrap.clientHeight;
    if (target.left < view.left || target.right > right || target.top < view.top || target.bottom > bottom) {
      this._scrollCanvas(wrap.scrollLeft + (target.left + target.right - view.left - right) / 2,
        wrap.scrollTop + (target.top + target.bottom - view.top - bottom) / 2);
    }
  }


  /**
   * Save the card to the dashboard and stay in the editor (issue #198).
   *
   * The heavy lifting is in `editor-save.ts`; what belongs here is the wait
   * before it. Our edits reach HA through `config-changed`, which the element
   * editor between us and the dialog re-fires only after its own render — and
   * a field committed by the blur *this very click* caused is still in flight
   * at this point. Letting the microtasks drain first is the difference
   * between applying the plan and applying it one edit ago.
   */
  private _apply = async (): Promise<void> => {
    if (this._applyState === "saving") return;
    if (this._applyResetTimer !== null) clearTimeout(this._applyResetTimer);
    this._applyState = "saving";
    this._applyError = "";
    await this.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const result = await applyCardConfig(this);
    if (!result.ok) {
      this._applyState = "idle";
      this._applyError = result.error;
      return;
    }
    this._applyState = "saved";
    this._applyResetTimer = setTimeout(() => {
      this._applyResetTimer = null;
      this._applyState = "idle";
    }, APPLY_SAVED_MS);
  };

  /**
   * The "+ Add" popover: device, text, then every symbol as its real glyph.
   *
   * The grid is searchable and grouped (issue #90). It was 26 fixed cells over
   * six rows, which was already the tallest thing in the editor; with a
   * community library behind it the list only grows, so the query filters on id,
   * name, category and the symbol's own keywords — "couch" finds the sofa.
   */
  private _renderAddMenu(): TemplateResult {
    const close = () => {
      this._addMenuOpen = false;
      this._addQuery = "";
    };
    const catalog = this._symbols();
    const matches = furnitureChoices(catalog).filter((s) => symbolMatches(s, this._addQuery));
    const grouped = !this._addQuery.trim();
    let lastCategory = "";

    return html`
      <div class="pop left add-pop">
        <div class="add-shortcuts">
        <button
          class="add-entry"
          @click=${() => {
            this._addItem("generic");
            close();
          }}
        >
          <ha-icon icon="mdi:lightbulb-outline"></ha-icon> Device
        </button>
        <button
          class="add-entry"
          @click=${() => {
            this._addText();
            close();
          }}
        >
          <ha-icon icon="mdi:format-text"></ha-icon> Text
        </button>
        <button
          class="add-entry"
          @click=${() => {
            this._addPanel();
            close();
          }}
        >
          <ha-icon icon="mdi:card-text-outline"></ha-icon> Panel
        </button>
        </div>
        <div class="furn-search">
          <ha-icon icon="mdi:magnify"></ha-icon>
          <input
            type="search"
            placeholder="Search furniture"
            .value=${this._addQuery}
            @input=${(e: Event) => {
              this._addQuery = (e.target as HTMLInputElement).value;
            }}
            @keydown=${(e: KeyboardEvent) => {
              // Escape clears the query first; the popover's own Escape
              // handler closes it, so without this one key would do both.
              if (e.key === "Escape" && this._addQuery) {
                e.stopPropagation();
                this._addQuery = "";
              }
            }}
          />
        </div>
        <div class="add-furn-scroll">
          ${matches.length
            ? matches.map((s) => {
                const header = grouped && s.category !== lastCategory ? s.category : "";
                lastCategory = s.category;
                return html`${header ? html`<div class="furn-group">${header}</div>` : nothing}
                  ${this._renderFurnCell(s, close)}`;
              })
            : html`<div class="furn-empty">No symbol matches “${this._addQuery}”</div>`}
        </div>
      </div>
    `;
  }

  /** One picker cell: the symbol drawn at its own default size, plus its name. */
  private _renderFurnCell(s: SymbolDef, close: () => void): TemplateResult {
    // Glyphs are drawn centered at the origin; pad the viewBox a bit
    // (tv draws its stand below the box, plants overflow slightly).
    const { w, h } = s.size;
    const pad = Math.max(w, h) * 0.25 + 6;
    const vb = `${-w / 2 - pad} ${-h / 2 - pad} ${w + pad * 2} ${h + pad * 2}`;
    return html`
      <button
        class="furn-cell"
        title=${s.name}
        @click=${() => {
          this._addFurniture(s.id);
          close();
        }}
      >
        <svg viewBox=${vb}>
          ${renderFurniture(
            { id: "preview", type: s.id, x: 0, y: 0, w, h },
            undefined,
            this._symbols()
          )}
        </svg>
        <span>${s.name}</span>
      </button>
    `;
  }

  /**
   * Per-element properties in the inspector beside the canvas (below on mobile).
   * Kept separate from the project panel so users can tell the two apart, and
   * separate from the context bar so the bar's height stays stable across
   * selection changes (the canvas no longer jumps when you click around).
   */
  private _renderElementEdit(): TemplateResult {
    const n = this._selection.length;
    const sel = this._primary();
    if (n === 0 || !sel) {
      return html`
        <section class="edit-area">
          <div class="inspector-empty">
            <ha-icon icon="mdi:cursor-default-outline"></ha-icon>
            <strong>Select an object</strong>
            <p>Select a wall, room or object to edit its properties.</p>
            <span>Drag a box to select several.</span>
          </div>
        </section>
      `;
    }
    // Header names the selection and carries its actions, so everything about
    // the selected element lives in one place (the context bar stays tool-only).
    const summary = n > 1 ? `${n} elements selected` : this._selectionSummary(sel);
    const furniture = n === 1 && sel.kind === "furniture" ? this._floor().furniture.find((f) => f.id === sel.id) : undefined;
    const item = n === 1 && sel.kind === "item" ? this._floor().items.find((it) => it.id === sel.id) : undefined;
    const opening = n === 1 && sel.kind === "opening" ? this._floor().openings.find((o) => o.id === sel.id) : undefined;
    const icon = n > 1 ? "mdi:select-group" : item
      ? resolveItemIcon(item, this.hass?.states[item.entity], this.hass?.entities?.[item.entity]?.icon)
      : opening ? TOOL_META[opening.type].icon : SEL_KIND_ICON[sel.kind];
    return html`
      <section class="edit-area">
        <div class="edit-head">
          ${furniture ? (() => {
            const { w, h } = symbolSize(furniture.type, this._symbols());
            const pad = Math.max(w, h) * .2 + 6;
            return html`<svg class="selection-symbol" aria-hidden="true" viewBox=${`${-w / 2 - pad} ${-h / 2 - pad} ${w + 2 * pad} ${h + 2 * pad}`}>
              ${renderFurniture({ ...furniture, x: 0, y: 0, angle: 0, w, h }, "currentColor", this._symbols())}
            </svg>`;
          })() : html`<ha-icon icon=${icon} aria-hidden="true"></ha-icon>`}
          <span class="edit-title" title=${summary}>${summary}</span>
          <span class="head-spacer"></span>
          ${(() => {
            // Lock in place (issue #191). Beside duplicate and delete because
            // it is the same kind of thing — an action on the selection, not a
            // property of it — and because this header is the one place that
            // says what a selected element can have done to it.
            //
            // With several selected the button reports the whole group: it
            // reads "locked" only when every one of them is, so the first
            // press pins whatever is still loose rather than unpinning the
            // ones already done.
            const f = this._floor();
            const all = this._selection.every((x) => isLocked(f, x));
            return html`<button
              class=${all ? "on" : ""}
              aria-label=${all ? "Unlock" : "Lock in place"}
              aria-pressed=${all ? "true" : "false"}
              title=${all
                ? "Unlock — let it be dragged again"
                : "Lock in place — it can still be selected and edited, just not moved"}
              @click=${() => this._setLocked(!all)}
            >
              <ha-icon icon=${all ? "mdi:lock" : "mdi:lock-open-variant-outline"}></ha-icon>
            </button>`;
          })()}
          <button aria-label="Duplicate" title="Duplicate (Ctrl/Cmd+D)" @click=${this._duplicate}>
            <ha-icon icon="mdi:content-duplicate"></ha-icon>
          </button>
          <button class="danger" aria-label="Delete" title="Delete (Del)" @click=${this._deleteSelected}>
            <ha-icon icon="mdi:delete-outline"></ha-icon>
          </button>
        </div>
        ${n > 1
          ? html`<p class="hint">
              Edit elements one at a time. Drag any selected element to move the whole group.
            </p>`
          : html`
              ${this._renderPagePicker(SELECTION_PAGES[sel.kind], false)}
              ${this._renderAreaScopeHint()}
              <div id="object-settings-page" role=${SELECTION_PAGES[sel.kind].length > 1 ? "tabpanel" : nothing}
                aria-labelledby=${SELECTION_PAGES[sel.kind].length > 1 ? `object-category-${this._selectionPage}` : nothing}
                class="rows ${this._selectionPage === "properties" ? "essential-properties" : "category-properties"}">${this._renderSelectionEditor()}</div>`}
      </section>
    `;
  }

  /**
   * The aiming handle of a selected spot (issue #388): a handle at the tip of
   * its cone, on the guide, that turns the cone to follow the pointer.
   */
  private _renderSpotAim(it: FloorItem): TemplateResult | typeof nothing {
    if (!it.glow || !this._isSel("item", it.id) || it.locked) return nothing;
    const cone = spotCone(it);
    if (!cone) return nothing;
    const a = (cone.bearing * Math.PI) / 180;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    // At the tip of the guide, unless that is off the plan — a long throw from
    // near a wall — when it is pulled in along the beam to stay in reach.
    const c = this._config;
    const toEdge = (p: number, d: number, max: number) =>
      d > 1e-9 ? (max - SPOT_AIM_INSET - p) / d : d < -1e-9 ? (SPOT_AIM_INSET - p) / d : Infinity;
    const t = Math.max(
      SPOT_AIM_INSET,
      Math.min(cssNumber(it.glowRadius, DEFAULT_GLOW_RADIUS), toEdge(it.x, dx, c.width), toEdge(it.y, dy, c.height)),
    );
    return svg`<circle class="handle spot-aim" r="7"
                       cx=${it.x + dx * t} cy=${it.y + dy * t}
                       @pointerdown=${(e: PointerEvent) =>
                         this._startDrag(e, { kind: "item", id: it.id }, undefined, undefined, undefined, undefined, true)} />`;
  }

  /**
   * An LED strip's run (issue #298), and — while its device is selected — a
   * handle on each end, dragged like a wall's. The device's own icon still
   * selects and moves it; the run follows because it is centred on the icon.
   */
  private _renderStripSel(it: FloorItem): TemplateResult | typeof nothing {
    const run = it.glow ? stripRun(it) : undefined;
    if (!run) return nothing;
    const lit = editorGlowPaint(it, it.entity ? this.hass?.states[it.entity] : undefined);
    // Pinned devices show no handles, as pinned walls do (issue #191).
    const handles = this._isSel("item", it.id) && !it.locked;
    return svg`
      ${renderStripLine(run, lit?.color)}
      ${
        handles
          ? svg`
              <circle cx=${run.x1} cy=${run.y1} r="7" class="handle"
                      @pointerdown=${(e: PointerEvent) =>
                        this._startDrag(e, { kind: "item", id: it.id }, undefined, undefined, undefined, 1)} />
              <circle cx=${run.x2} cy=${run.y2} r="7" class="handle"
                      @pointerdown=${(e: PointerEvent) =>
                        this._startDrag(e, { kind: "item", id: it.id }, undefined, undefined, undefined, 2)} />`
          : nothing
      }`;
  }

  private _renderWall(
    w: Wall,
    sideWallInfo?: { area: Area; side: RectAreaSide; edgeIndex: number; segmentIndex: number }
  ): TemplateResult {
    const selected = this._isSel("wall", w.id);
    const cursorClass = this._lockedCursorClass("wall", w.id, w.locked);
    const selectedSideWall = !!sideWallInfo && !!this._selectedWallSegment &&
      this._selectedWallSegment.areaId === sideWallInfo.area.id &&
      this._selectedWallSegment.side === sideWallInfo.side &&
      this._selectedWallSegment.edgeIndex === sideWallInfo.edgeIndex &&
      this._selectedWallSegment.segmentIndex === sideWallInfo.segmentIndex;
    const segmentHandlesVisible = selected || selectedSideWall;
    // A pinned wall still *looks* selected — it is — but shows no endpoint
    // handles (issue #191): they would be drawn as grab targets that refuse
    // to grab, and their absence is the clearest signal on the canvas that
    // the wall is pinned.
    const handles = segmentHandlesVisible && !w.locked;
    const sideWallSide = sideWallInfo?.side;
    const sideWallIndex = sideWallInfo?.edgeIndex ?? -1;
    const sideWallToggle = !!sideWallInfo && !sideWallInfo.area.locked;
    const sideState = sideWallInfo
      ? rectAreaSideWallSegments(sideWallInfo.area.sideWalls?.[sideWallInfo.side])[sideWallInfo.segmentIndex]?.state
      : undefined;
    const segmentModifierActive = !!sideWallInfo && (this._areaEdgeModifier !== null || selectedSideWall);
    const sideIsHorizontal = Math.abs(w.y1 - w.y2) < RECT_AREA_EPSILON;
    const edgeCursorClass = sideIsHorizontal ? "ns" : "ew";
    const style = w.divider ? dividerStrokeStyle() : wallStrokeStyle(w.thickness, w.kind);
    return svg`
      <g>
        <line x1=${w.x1} y1=${w.y1} x2=${w.x2} y2=${w.y2}
              class=${["wall-hit", cursorClass, sideWallInfo ? "side-wall-edge" : "", selectedSideWall ? "selected" : "", edgeCursorClass].filter(Boolean).join(" ")}
              @pointerdown=${(e: PointerEvent) => {
                if (sideWallInfo) {
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    this._selectedWallSegment = {
                      areaId: sideWallInfo.area.id,
                      side: sideWallInfo.side,
                      edgeIndex: sideWallInfo.edgeIndex,
                      segmentIndex: sideWallInfo.segmentIndex,
                    };
                    this._selection = [];
                    this._startSideWallSegmentDrag(e, sideWallInfo, "segment");
                    return;
                  }
                  if (selectedSideWall || e.shiftKey || this._areaEdgeModifier !== null) {
                    this._startSideWallSegmentDrag(e, sideWallInfo, "segment");
                    return;
                  }
                  this._clearSelectedWallSegment();
                  this._startDrag(e, { kind: "area", id: sideWallInfo.area.id }, undefined, undefined, sideWallIndex);
                  return;
                }
                this._clearSelectedWallSegment();
                this._startDrag(e, { kind: "wall", id: w.id });
              }}
              @click=${(e: PointerEvent) => {
                if (sideWallInfo && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  e.stopPropagation();
                  this._selectedWallSegment = {
                    areaId: sideWallInfo.area.id,
                    side: sideWallInfo.side,
                    edgeIndex: sideWallInfo.edgeIndex,
                    segmentIndex: sideWallInfo.segmentIndex,
                  };
                  this._selection = [];
                }
              }}
              @dblclick=${(e: PointerEvent) => {
                if (!sideWallInfo) return;
                e.preventDefault();
                e.stopPropagation();
                this._toggleRectAreaSide(sideWallInfo.area, sideWallIndex, e);
              }} />
        <g class="fp-wall-neon"><line x1=${w.x1} y1=${w.y1} x2=${w.x2} y2=${w.y2}
            class="wall ${selected ? "selected" : ""} ${isRailing(w) ? "railing" : ""} ${sideWallInfo ? "side-wall-edge" : ""} ${edgeCursorClass}"
              mask=${`url(#${this._wallMaskId})`}
              style=${style} stroke-linecap="round" /></g>
        ${
          handles
            ? svg`
                <circle cx=${w.x1} cy=${w.y1} r="9" class="handle"
                        @pointerdown=${(e: PointerEvent) =>
                          this._startDrag(e, { kind: "wall", id: w.id }, 1)} />
                <circle cx=${w.x2} cy=${w.y2} r="9" class="handle"
                        @pointerdown=${(e: PointerEvent) =>
                          this._startDrag(e, { kind: "wall", id: w.id }, 2)} />`
            : nothing
        }
              ${
                segmentModifierActive
                  ? svg`
                <circle cx=${w.x1} cy=${w.y1} r="6" class="handle side-wall-segment-handle ${edgeCursorClass}"
                  @pointerdown=${(e: PointerEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this._startSideWallSegmentDrag(e, sideWallInfo!, "start");
                  }} />
                <circle cx=${w.x2} cy=${w.y2} r="6" class="handle side-wall-segment-handle ${edgeCursorClass}"
                  @pointerdown=${(e: PointerEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this._startSideWallSegmentDrag(e, sideWallInfo!, "end");
                  }} />`
                  : nothing
              }
        ${
          sideWallToggle
            ? svg`
                <path
                  d=${(() => {
                    const cx = (w.x1 + w.x2) / 2;
                    const cy = (w.y1 + w.y2) / 2;
                    const s = 7;
                    return `M ${cx} ${cy - s} L ${cx + s} ${cy} L ${cx} ${cy + s} L ${cx - s} ${cy} Z`;
                  })()}
                  class=${["area-wall-toggle", sideState ?? "none"].join(" ")}
                  title=${sideState ? `Double-click to cycle this ${sideWallSide} wall: ${sideState}` : `Double-click to add a wall on the ${sideWallSide} side`}
                  @pointerdown=${(e: PointerEvent) => {
                    if (this._tool !== "select") return;
                    e.preventDefault();
                    e.stopPropagation();
                    this._startSideWallSegmentDrag(e, sideWallInfo!, "segment");
                  }}
                  @dblclick=${(e: PointerEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this._toggleRectAreaSide(sideWallInfo!.area, sideWallIndex, e);
                  }} />`
            : nothing
        }
      </g>`;
  }

  private _renderOpeningSel(o: Opening): TemplateResult {
    const selected = this._isSel("opening", o.id);
    const cursorClass = this._lockedCursorClass("opening", o.id, o.locked);
    const color = selected ? "var(--primary-color, #03a9f4)" : SKIN_WALL;
    return svg`
      <g class="opening-hit ${cursorClass}"
         @pointerdown=${(e: PointerEvent) => this._startDrag(e, { kind: "opening", id: o.id })}>
        ${renderOpening(o, {
          color,
          // The closed colour previews here too (issue #228) — unless this is
          // the selected opening, whose whole symbol goes blue to show that.
          inactive: selected ? undefined : o.inactiveColor,
          open: openingDefaultOpen(o),
          // Draw sliding / rolling openings partly open in the editor so the
          // motion is visible — closed, both look like a plain band, which
          // would make the Motion / Slide / Style controls appear inert.
          amount: openingMotion(o) !== "swing" ? 0.55 : undefined,
          // Shutter previewed half-rolled so the layer is visible while
          // configuring, whatever the live state.
          shutter: o.shutterEntity
            ? { amount: 0.55, style: shutterStyleOf(o), flip: o.shutterFlipV }
            : undefined,
        })}
        ${
          // A skylight is an outline around empty floor, and the strokes are
          // all there is to grab: without this you can only pick it up by its
          // frame or by a dashed diagonal, which on a large roof light means
          // most of the shape you are looking at does not answer the pointer.
          // The card gives every pressable opening the same target for the
          // same reason (openingHitSize); the wall openings do not need one
          // here because a door's own symbol is barely wider than the target
          // would be.
          openingIsSkylight(o)
            ? (() => {
                const hit = openingHitSize(o);
                return svg`<rect class="skylight-hit"
                    x=${o.x - hit.width / 2} y=${o.y - hit.height / 2}
                    width=${hit.width} height=${hit.height}
                    transform="rotate(${o.angle} ${o.x} ${o.y})" />`;
              })()
            : nothing
        }
        ${
          // A passage draws nothing on the card — the gap in the wall is the
          // whole symbol (issue #309) — which here would leave nothing to see
          // and nothing to grab. So the editor alone marks it: the gap itself
          // as the target, and a dashed line across it that turns blue with
          // the selection the way a door's own symbol does.
          openingIsPassage(o)
            ? (() => {
                const hit = openingHitSize(o);
                const half = o.length / 2;
                return svg`<g transform="translate(${o.x} ${o.y}) rotate(${o.angle})">
                    <rect class="passage-hit"
                        x=${-hit.width / 2} y=${-hit.height / 2}
                        width=${hit.width} height=${hit.height} />
                    <line class="passage-mark" x1=${-half} y1="0" x2=${half} y2="0"
                        stroke=${color} stroke-width="1.5" stroke-dasharray="4 3" />
                  </g>`;
              })()
            : nothing
        }
      </g>`;
  }

  private _renderPanelLeaderSel(p: FloorInfoPanel, floor: Floor): TemplateResult | typeof nothing {
    if (p.showLeaderLine === false) return nothing;
    const anchor = resolvePanelAnchor(p, floor);
    if (!anchor) return nothing;
    const path = computeLeaderLinePath(anchor, p);
    const selected = this._isSel("panel", p.id);
    const color = cssColorOr(p.color, "#00e5ff");
    return svg`
      <g class="panel-leader-sel ${selected ? "selected" : ""}">
        <circle cx=${anchor.x} cy=${anchor.y} r="3" fill=${color} opacity="0.8" />
        <path d=${path} fill="none" stroke=${color} stroke-width="1.2" stroke-dasharray="3,3" opacity="0.6" />
        <circle cx=${p.x} cy=${p.y} r="2.5" fill=${color} opacity="0.8" />
      </g>
    `;
  }

  /**
   * Render a Tracker in the editor SVG with its zone outline visible (so the
   * user can grab/resize it) plus a hit overlay for drag-to-move and a dashed
   * selection rectangle when active.
   */
  private _renderTrackerSel(tr: Tracker): TemplateResult {
    const selected = this._isSel("tracker", tr.id);
    const cursorClass = this._lockedCursorClass("tracker", tr.id, tr.locked);
    const xRead = trackerSensorReading(this.hass?.states, tr.xSensor?.entity);
    const yRead = trackerSensorReading(this.hass?.states, tr.ySensor?.entity);
    const xPres = trackerPresenceDetected(this.hass?.states, tr.xSensor?.presence);
    const yPres = trackerPresenceDetected(this.hass?.states, tr.ySensor?.presence);
    return svg`
      <g class="tracker-hit ${selected ? "selected" : ""} ${cursorClass}"
         @pointerdown=${(e: PointerEvent) => this._startDrag(e, { kind: "tracker", id: tr.id })}>
        ${renderTracker(tr, {
          editing: true,
          xReading: xRead,
          yReading: yRead,
          xPresent: xPres,
          yPresent: yPres,
        })}
        <rect x=${tr.x} y=${tr.y} width=${tr.w} height=${tr.h}
              transform="rotate(${tr.angle ?? 0} ${tr.x + tr.w / 2} ${tr.y + tr.h / 2})"
              class="tracker-hit-rect" />
        ${
          selected
            ? svg`<rect x=${tr.x - 4} y=${tr.y - 4}
                        width=${tr.w + 8} height=${tr.h + 8}
                        transform="rotate(${tr.angle ?? 0} ${tr.x + tr.w / 2} ${tr.y + tr.h / 2})"
                        class="tracker-outline" />`
            : nothing
        }
      </g>`;
  }

  private _renderFurnitureSel(f: Furniture): TemplateResult {
    const selected = this._isSel("furniture", f.id);
    const cursorClass = this._lockedCursorClass("furniture", f.id, f.locked);
    const hidden = !isFurnitureVisible(f, this.hass);
    return svg`
      <g class="furn-hit ${selected ? "selected" : ""} ${hidden ? "card-hidden" : ""} ${cursorClass}"
         @pointerdown=${(e: PointerEvent) => this._startDrag(e, { kind: "furniture", id: f.id })}>
        ${
          // A center curtain previews as its pair, at full size: no cover
          // state in the editor, so each half is drawn fully across (#196).
          shownPieces({ ...f, entity: undefined }, undefined, this._symbols())
            .map((p) => renderFurniture({ ...p, entity: f.entity }, undefined, this._symbols()))
        }
        ${
          selected
            ? svg`<rect x=${f.x - f.w / 2 - 4} y=${f.y - f.h / 2 - 4}
                        width=${f.w + 8} height=${f.h + 8}
                        transform="rotate(${f.angle ?? 0} ${f.x} ${f.y})"
                        class="furn-outline" />`
            : nothing
        }
      </g>`;
  }

  /**
   * A committed Area: the translucent fill (shared with the live card),
   * a transparent hit-polygon for click-to-select and whole-shape drag, and
   * — while selected — a heavier outline plus one draggable handle per
   * vertex (decision #1 in areas.md: vertices reshape independently, with
   * no cross-element corner-stretch).
   */
  /**
   * States in words what the canvas animation shows: this element sits in a
   * linked room, so its entity picker only lists that room's entities. Colour
   * alone can't carry that, and the off-switch lives on the Area element.
   */
  private _renderAreaScopeHint(): TemplateResult | typeof nothing {
    const id = this._scopingAreaId();
    if (!id) return nothing;
    const area = (this._floor().areas ?? []).find((a) => a.id === id);
    const name = area?.name ? area.name : "this room";
    // The switch lives on the Area element, which is a deselect-navigate-
    // reselect round trip from here — issue #94 was exactly someone reading
    // the old wording and finding no such control. Offer it inline instead.
    return html`<p class="hint area-scope-hint">
      <ha-icon icon="mdi:vector-polygon"></ha-icon>
      <span>Only entities in <strong>${name}</strong> are listed.</span>
      <button
        class="link-btn"
        title="Turn off Filter entities for this room — every entity becomes selectable"
        @click=${() => this._updateArea(id, { filterEntities: false })}
      >
        Show all
      </button>
    </p>`;
  }

  private _toggleRectAreaSide(a: Area, edgeIndex: number, ev?: PointerEvent): void {
    const side = this._rectAreaEdgeSide(a, edgeIndex);
    const interval = this._edgeIntervalOnSideBoundary(a, side, edgeIndex);
    if (!interval) {
      editorDebug("_toggleRectAreaSide:skip-non-boundary-edge", {
        areaId: a.id,
        edgeIndex,
        side,
        points: a.points,
      });
      return;
    }
    const localClickT = this._rectAreaEdgeFraction(a, edgeIndex, ev);
    const clickT = interval.start + (interval.end - interval.start) * this._edgeAscendingFraction(a, edgeIndex, side, localClickT);
    editorDebug("_toggleRectAreaSide:before", {
      areaId: a.id,
      edgeIndex,
      localClickT,
      clickT,
      interval,
      side,
      area: a,
    });
    const updated = toggleRectAreaSide(a, edgeIndex, clickT, interval);
    if (updated) {
      editorDebug("_toggleRectAreaSide:after", {
        areaId: a.id,
        edgeIndex,
        before: a.sideWalls,
        after: updated.sideWalls,
        updated,
      });
      this._updateArea(a.id, { sideWalls: updated.sideWalls });
    }
  }

  private _rectAreaEdgeFraction(a: Area, edgeIndex: number, ev?: PointerEvent): number {
    if (!ev) return rectAreaEdgeFraction(a, edgeIndex);
    if (ev.clientX === 0 && ev.clientY === 0) return rectAreaEdgeFraction(a, edgeIndex, { x: 0, y: 0 });
    return rectAreaEdgeFraction(a, edgeIndex, this._toVirtual(ev, false));
  }

  /**
   * `localClickT` (from {@link _rectAreaEdgeFraction}) runs from this edge's
   * own start vertex to its end vertex; `_edgeIntervalOnSideBoundary`'s
   * interval always runs in ascending x (top/bottom) or ascending y
   * (left/right), regardless of winding. The two agree only when the edge
   * happens to run the same way — on a clockwise rectangle that's true for
   * top/right but false for bottom/left, so combining them unflipped placed
   * a click's result mirrored across the edge's midpoint on those sides.
   */
  private _edgeAscendingFraction(a: Area, edgeIndex: number, side: RectAreaSide, localClickT: number): number {
    const p = a.points[edgeIndex];
    const next = a.points[(edgeIndex + 1) % a.points.length];
    if (!p || !next) return localClickT;
    const ascending = side === "top" || side === "bottom" ? next.x >= p.x : next.y >= p.y;
    return ascending ? localClickT : 1 - localClickT;
  }

  private _splitRectAreaSide(a: Area, edgeIndex: number, ev: PointerEvent): void {
    const side = this._rectAreaEdgeSide(a, edgeIndex);
    const interval = this._edgeIntervalOnSideBoundary(a, side, edgeIndex);
    const localClickT = this._rectAreaEdgeFraction(a, edgeIndex, ev);
    const clickT = interval
      ? interval.start + (interval.end - interval.start) * this._edgeAscendingFraction(a, edgeIndex, side, localClickT)
      : localClickT;
    const updated = splitRectAreaSide(a, edgeIndex, clickT, !(ev.clientX === 0 && ev.clientY === 0));
    if (updated) this._updateArea(a.id, { sideWalls: updated.sideWalls });
  }

  private _mergeRectAreaSide(a: Area, edgeIndex: number): void {
    if (a.locked) return;
    const nextAreas = mergeRectAreaSide(a, edgeIndex, this._floor().areas ?? []);
    if (nextAreas) this._commitFloor({ areas: nextAreas });
  }

  private _rectAreaEdgeSide(a: Area, edgeIndex: number): RectAreaSide {
    return rectAreaEdgeSide(a, edgeIndex);
  }

  private _clickRectAreaSide(ev: PointerEvent, a: Area, edgeIndex: number): void {
    if (this._tool !== "select") return;
    ev.preventDefault();
    ev.stopPropagation();
    const side = this._rectAreaEdgeSide(a, edgeIndex);
    const current = a.sideWalls?.[side];
    const interval = this._edgeIntervalOnSideBoundary(a, side, edgeIndex);
    const localClickT = this._rectAreaEdgeFraction(a, edgeIndex, ev);
    const clickT = interval
      ? interval.start + (interval.end - interval.start) * this._edgeAscendingFraction(a, edgeIndex, side, localClickT)
      : localClickT;
    const edgeSideState = this._rectAreaEdgeSideState(a, edgeIndex);
    editorDebug("_clickRectAreaSide:input", {
      areaId: a.id,
      edgeIndex,
      side,
      interval,
      localClickT,
      clickT,
      current,
      edgeSideState,
      sideWalls: a.sideWalls,
      ctrl: ev.ctrlKey,
      meta: ev.metaKey,
      shift: ev.shiftKey,
    });
    const hasWallOrDivider = edgeSideState === "wall" || edgeSideState === "divider";
    if (ev.ctrlKey || ev.metaKey) {
      this._splitRectAreaSide(a, edgeIndex, ev);
      const updated = (this._floor().areas ?? []).find((candidate) => candidate.id === a.id);
      const segments = rectAreaSideWallSegments(updated?.sideWalls?.[side]);
      const selectedIndex = segments.findIndex(
        (segment) => clickT >= segment.start - RECT_AREA_EPSILON && clickT <= segment.end + RECT_AREA_EPSILON
      );
      this._selection = [];
      if (selectedIndex >= 0) {
        this._selectedWallSegment = {
          areaId: a.id,
          side,
          edgeIndex,
          segmentIndex: selectedIndex,
        };
      }
      return;
    }
    if (ev.shiftKey && hasWallOrDivider) {
      this._splitRectAreaSide(a, edgeIndex, ev);
      return;
    }
    if (ev.shiftKey) {
      this._mergeRectAreaSide(a, edgeIndex);
    }
  }

  private _edgeIntervalOnSideBoundary(
    area: Area,
    side: RectAreaSide,
    edgeIndex: number
  ): { start: number; end: number } | undefined {
    const points = area.points;
    const p = points[edgeIndex];
    const next = points[(edgeIndex + 1) % points.length];
    if (!p || !next) return undefined;

    const sideBounds = rectAreaSideBoundarySegments(side, points);
    if (!sideBounds.length) return undefined;

    // top/bottom bounds run along x; left/right run along y — picking the
    // axis up front lets the rest of this method read the same either way.
    const horizontal = side === "top" || side === "bottom";
    const boundLength = (bound: { x1: number; y1: number; x2: number; y2: number }): number =>
      horizontal ? Math.abs(bound.x2 - bound.x1) : Math.abs(bound.y2 - bound.y1);

    const totalLength = sideBounds.reduce((sum, bound) => sum + boundLength(bound), 0);
    if (totalLength <= RECT_AREA_EPSILON) return undefined;

    // This edge doesn't even run along `side`'s axis, so it can't be on any
    // of its boundary segments.
    const edgeAlongAxis = horizontal
      ? Math.abs(p.y - next.y) <= RECT_AREA_EPSILON
      : Math.abs(p.x - next.x) <= RECT_AREA_EPSILON;
    if (!edgeAlongAxis) return undefined;

    let cursor = 0;
    for (const bound of sideBounds) {
      const length = boundLength(bound);
      if (length <= RECT_AREA_EPSILON) continue;

      const onThisBound = horizontal
        ? Math.abs(p.y - bound.y1) <= RECT_AREA_EPSILON && Math.abs(next.y - bound.y2) <= RECT_AREA_EPSILON
        : Math.abs(p.x - bound.x1) <= RECT_AREA_EPSILON && Math.abs(next.x - bound.x2) <= RECT_AREA_EPSILON;
      if (!onThisBound) {
        cursor += length;
        continue;
      }

      const edgeStart = horizontal ? Math.min(p.x, next.x) : Math.min(p.y, next.y);
      const edgeEnd = horizontal ? Math.max(p.x, next.x) : Math.max(p.y, next.y);
      const boundStart = horizontal ? Math.min(bound.x1, bound.x2) : Math.min(bound.y1, bound.y2);
      const boundEnd = horizontal ? Math.max(bound.x1, bound.x2) : Math.max(bound.y1, bound.y2);
      const overlapStart = Math.max(edgeStart, boundStart);
      const overlapEnd = Math.min(edgeEnd, boundEnd);
      if (overlapEnd - overlapStart > RECT_AREA_EPSILON) {
        return {
          start: (cursor + (overlapStart - boundStart)) / totalLength,
          end: (cursor + (overlapEnd - boundStart)) / totalLength,
        };
      }

      cursor += length;
    }

    return undefined;
  }

  private _rectAreaEdgeSideState(a: Area, edgeIndex: number): "wall" | "divider" | undefined {
    const side = this._rectAreaEdgeSide(a, edgeIndex);
    const interval = this._edgeIntervalOnSideBoundary(a, side, edgeIndex);
    if (!interval) return undefined;

    const segments = rectAreaSideWallSegments(a.sideWalls?.[side]);
    const seg = segments.find((segment) => {
      const start = Math.max(segment.start, interval.start);
      const end = Math.min(segment.end, interval.end);
      return end - start > RECT_AREA_EPSILON;
    });
    if (!seg || seg.state === "none") return undefined;
    return seg.state;
  }

  private _rectAreaEdgeModifierClass(a: Area, edgeIndex: number): string {
    return rectAreaEdgeModifierClass(a, edgeIndex, this._floor().areas ?? [], this._areaEdgeModifier ?? "");
  }

  private _rectAreaEdgeCursor(a: Area, edgeIndex: number, modifierClass: string): string {
    return rectAreaEdgeCursor(a, edgeIndex, modifierClass);
  }

  private _renderAreaSel(a: Area, scopingId?: string, tint?: RoomTintPaint): TemplateResult {
    const selected = this._isSel("area", a.id);
    const scoping = a.id === scopingId;
    const cursorClass = this._lockedCursorClass("area", a.id, a.locked);
    const pts = a.points.map((p) => `${p.x},${p.y}`).join(" ");
    const sharedSides = (this._floor().areas ?? [])
      .filter((other) => other.id !== a.id)
      .flatMap((other) => rectAreaSharedSides(a.points, other.points).map((side) => ({ side, otherId: other.id })))
      .filter(({ otherId }) => a.id.localeCompare(otherId) < 0);
    return svg`
      <g class="area-hit ${selected ? "selected" : ""} ${scoping ? "scoping" : ""} ${cursorClass}">
        ${scoping ? svg`<polygon points=${pts} class="area-scoping" />` : nothing}
        ${renderArea(a, undefined, tint)}
        <polygon points=${pts} class="area-hit-shape"
                 @pointerdown=${(e: PointerEvent) => this._startDrag(e, { kind: "area", id: a.id })} />
        ${selected ? svg`<polygon points=${pts} class="area-outline" />` : nothing}
        ${sharedSides.map(({ side }) => {
          const index = RECT_AREA_SIDES.indexOf(side);
          const start = a.points[index]!;
          const end = a.points[(index + 1) % a.points.length]!;
          const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
          const s = 8;
          const d =
            side === "top" || side === "bottom"
              ? `M ${mid.x - s} ${mid.y - s} L ${mid.x + s} ${mid.y + s} M ${mid.x - s} ${mid.y + s} L ${mid.x + s} ${mid.y - s}`
              : `M ${mid.x - s} ${mid.y + s} L ${mid.x + s} ${mid.y - s} M ${mid.x - s} ${mid.y - s} L ${mid.x + s} ${mid.y + s}`;
          return svg`<path d=${d} class="area-shared-wall" />`;
        })}
        ${
          // Outline yes, vertex and edge handles no, for a pinned room — same
          // reasoning as the wall's endpoints (issue #191): still visibly
          // selected, with nothing on it that pretends to be draggable.
          selected && !a.locked
            ? [
                ...a.points.map(
                  (p, i) => svg`
                    <circle cx=${p.x} cy=${p.y} r="7" class="handle"
                            @pointerdown=${(e: PointerEvent) =>
                              this._startDrag(e, { kind: "area", id: a.id }, undefined, i)} />`
                ),
                ...(isRectilinearArea(a.points)
                  ? [
                      ...a.points.map((p, i) => {
                        const next = a.points[(i + 1) % a.points.length];
                        if (Math.hypot(next.x - p.x, next.y - p.y) <= RECT_AREA_EPSILON) return nothing;
                        const isHorizontal = Math.abs(p.y - next.y) < RECT_AREA_EPSILON;
                        const cursorClass = isHorizontal ? "ns" : "ew";
                        const modifierClass = this._rectAreaEdgeModifierClass(a, i);
                        const cursor = this._rectAreaEdgeCursor(a, i, modifierClass);
                        return svg`
                          <line
                            x1=${p.x} y1=${p.y} x2=${next.x} y2=${next.y}
                            class=${["area-edge-hit", cursorClass, modifierClass].filter(Boolean).join(" ")}
                            style=${`cursor: ${cursor};`}
                            data-area-id=${a.id}
                            data-edge-index=${i}
                            data-edge-side=${this._rectAreaEdgeSide(a, i)}
                            @pointerdown=${(e: PointerEvent) => {
                              if (e.ctrlKey || e.metaKey || e.shiftKey) {
                                this._clickRectAreaSide(e, a, i);
                                return;
                              }
                              this._startDrag(e, { kind: "area", id: a.id }, undefined, undefined, i);
                            }}
                            @click=${(e: PointerEvent) => {
                              this._clickRectAreaSide(e, a, i);
                            }}
                            @dblclick=${(e: PointerEvent) => {
                              e.preventDefault();
                              e.stopPropagation();
                              this._toggleRectAreaSide(a, i, e);
                            }} />`;
                      }),
                      ...a.points.map((p, i) => {
                        const next = a.points[(i + 1) % a.points.length];
                        if (Math.hypot(next.x - p.x, next.y - p.y) <= RECT_AREA_EPSILON) return nothing;
                        const mid = { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 };
                        const isHorizontal = Math.abs(p.y - next.y) < RECT_AREA_EPSILON;
                        const side = this._rectAreaEdgeSide(a, i);
                        const sideState = this._rectAreaEdgeSideState(a, i);
                        const modifierClass = this._rectAreaEdgeModifierClass(a, i);
                        const cursor = this._rectAreaEdgeCursor(a, i, modifierClass);
                        return svg`
                          <circle
                            cx=${mid.x}
                            cy=${mid.y}
                            r="5"
                            class=${[
                              "handle",
                              "area-edge-handle",
                              isHorizontal ? "ns" : "ew",
                              modifierClass,
                              sideState ? "side-wall-toggle" : "",
                              sideState ?? "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            style=${`cursor: ${cursor};`}
                            data-area-id=${a.id}
                            data-edge-index=${i}
                            data-edge-side=${this._rectAreaEdgeSide(a, i)}
                            title=${sideState ? `Double-click to cycle this ${side} wall: ${sideState}` : `Double-click to add a wall on the ${side} side`}
                            @pointerdown=${(e: PointerEvent) => {
                              if (e.ctrlKey || e.metaKey || e.shiftKey) {
                                this._clickRectAreaSide(e, a, i);
                                return;
                              }
                              this._startDrag(e, { kind: "area", id: a.id }, undefined, undefined, i);
                            }}
                            @dblclick=${(e: PointerEvent) => {
                              e.preventDefault();
                              e.stopPropagation();
                              this._toggleRectAreaSide(a, i, e);
                            }} />`;
                      }),
                    ]
                  : []),
              ]
            : nothing
        }
      </g>`;
  }

  private _renderRoofSel(r: Roof): TemplateResult {
    const selected = this._isSel("roof", r.id);
    const cursorClass = this._lockedCursorClass("roof", r.id, r.locked);
    const activeTool = this._tool === "roof";
    const pts = r.points.map((p) => `${p.x},${p.y}`).join(" ");
    const color = cssColorOr(r.color, "#8d6e63");
    const fill = selected || activeTool ? color : "none";
    const fillOpacity = selected || activeTool ? "0.35" : "0";
    return svg`
      <g class="roof-hit ${selected ? "selected" : ""} ${cursorClass}">
        <polygon points=${pts} class="roof-shape" fill=${fill} fill-opacity=${fillOpacity} stroke=${color} stroke-width="1.5" stroke-dasharray="5,3" />
        <polygon points=${pts} class="area-hit-shape"
                 @pointerdown=${(e: PointerEvent) => this._startDrag(e, { kind: "roof", id: r.id })} />
        ${selected ? svg`<polygon points=${pts} class="area-outline" />` : nothing}
        ${
          selected && !r.locked
            ? r.points.map(
                (p, i) => svg`
                  <circle cx=${p.x} cy=${p.y} r="7" class="handle"
                          @pointerdown=${(e: PointerEvent) =>
                            this._startDrag(e, { kind: "roof", id: r.id }, undefined, i)} />`
              )
            : nothing
        }
      </g>`;
  }

  /**
  * The in-progress Area draft: committed vertices as dots and straight
  * segments between them. Once 3+ points are down the starting vertex is
  * drawn larger/hollow so it's visually obvious that clicking it closes the
  * polygon (see `_onCanvasDown`).
   */
  private _renderAreaDraft(): TemplateResult | typeof nothing {
    const draft = this._draftArea;
    if (!draft) return nothing;
    const pts = draft.points;
    const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const last = pts[pts.length - 1]!;
    const canClose = pts.length >= 3;
    const hover = this._areaHover;
    return svg`
      <g class="area-draft">
        ${pts.length > 1 ? svg`<polyline points=${line} class="area-draft-line" />` : nothing}
        ${
          hover
            ? svg`<line x1=${last.x} y1=${last.y} x2=${hover.x} y2=${hover.y}
                        class="area-draft-hover" />`
            : nothing
        }
        ${pts.map((p, i) =>
          i === 0 && canClose
            ? svg`<circle cx=${p.x} cy=${p.y} r="9" class="area-draft-start" />`
            : svg`<circle cx=${p.x} cy=${p.y} r="5" class="area-draft-point" />`
        )}
      </g>`;
  }

  /**
   * The card's shutter badge, previewed (issue #74 follow-up) — an opening
   * with both entities bound shows the shutter's own icon beside it, and the
   * editor is where you find out whether it lands somewhere sensible.
   *
   * Inert here: the canvas selects and drags openings by clicking them, and a
   * badge that swallowed those clicks would make the opening under it awkward
   * to grab. On the card it is a control; here it is a picture of one.
   */
  private _renderShutterMarkOverlay(
    o: Opening,
    c: FloorplanCardConfig,
    scale: OverlayScale
  ): TemplateResult {
    const id = o.shutterEntity!;
    const st = this.hass?.states[id];
    const open = shutterAmount(st, o.shutterInvert) > 0;
    const icon = shutterMarkIcon(o, st, open, this.hass?.entities?.[id]?.icon);
    const accent = cssColor(o.shutterActiveColor ?? o.activeColor) ?? SKIN_ACCENT;
    const at = shutterMarkPoint(o);
    // Same two-part offset as the card (canvas units + screen pixels), so the
    // preview shows where the badge will actually sit. The editor never
    // rotates the plan, hence no rotation argument.
    // In the plan's own units when that is how the card measures them, so the
    // badge previews at the size it will actually be drawn (issue #192).
    const n = shutterMarkNormal(o);
    const box = overlayLength(SHUTTER_MARK_SIZE, scale);
    const step = overlayLength(SHUTTER_MARK_PIXEL_OFFSET, scale);
    return html`<div
      class="shutter-mark ${shutterActive(st, o.shutterInvert) ? "on" : "off"}"
      style="left:${(at.x / c.width) * 100}%; top:${(at.y / c.height) * 100}%;
             width:${box};height:${box};
             ${this._layerOpacityStyle("opening", o.id)} pointer-events:${this._layerVisible("opening", o.id) ? "auto" : "none"};
             transform:translate(-50%,-50%)
                       translate(calc(${n.x} * ${step}), calc(${n.y} * ${step}));
             --fp-active:${accent};"
      title=${`${entityNameText(this.hass, id) ?? id} — shown on the card, tap it there to open the shutter`}
    >
      <ha-icon icon=${icon} style="--mdc-icon-size:${overlayLength(
        SHUTTER_MARK_ICON_SIZE,
        scale
      )};"></ha-icon>
    </div>`;
  }

  /**
   * The card's opening badge, previewed (issue #154 follow-up). Same reason as
   * the shutter's preview above: turning **Show icon** on and finding out where
   * the badge lands is the whole point of having a canvas. Inert here too.
   */
  private _renderOpeningMarkOverlay(
    o: Opening,
    c: FloorplanCardConfig,
    scale: OverlayScale
  ): TemplateResult {
    const id = o.entity!;
    const st = this.hass?.states[id];
    const open = resolveOpeningAmount(o, st) > 0;
    const icon = openingMarkIcon(o, st, open, this.hass?.entities?.[id]?.icon);
    const accent = cssColor(o.activeColor) ?? SKIN_ACCENT;
    const at = openingMarkPoint(o);
    const n = openingMarkNormal(o);
    const box = overlayLength(SHUTTER_MARK_SIZE, scale);
    const step = overlayLength(SHUTTER_MARK_PIXEL_OFFSET, scale);
    return html`<div
      class="shutter-mark ${openingIsActive(o, st) ? "on" : "off"}"
      style="left:${(at.x / c.width) * 100}%; top:${(at.y / c.height) * 100}%;
             width:${box};height:${box};
             ${this._layerOpacityStyle("opening", o.id)} pointer-events:${this._layerVisible("opening", o.id) ? "auto" : "none"};
             transform:translate(-50%,-50%)
                       translate(calc(${n.x} * ${step}), calc(${n.y} * ${step}));
             --fp-active:${accent};"
      title=${`${entityNameText(this.hass, id) ?? id} — shown on the card, tap it there to open its dialog`}
    >
      <ha-icon icon=${icon} style="--mdc-icon-size:${overlayLength(
        SHUTTER_MARK_ICON_SIZE,
        scale
      )};"></ha-icon>
    </div>`;
  }

  private _renderItemOverlay(
    it: FloorItem,
    c: FloorplanCardConfig,
    scale: OverlayScale
  ): TemplateResult {
    const selected = this._isSel("item", it.id);
    const cursorClass = this._lockedCursorClass("item", it.id, it.locked);
    const st = it.entity ? this.hass?.states[it.entity] : undefined;
    // Pass the registry icon here too, so the editor preview matches the card.
    const icon = resolveItemIcon(it, st, it.entity ? this.hass?.entities?.[it.entity]?.icon : undefined);
    // The card's own label line when it has one, else a dim editor-only
    // stand-in so devices stay tellable apart (issue #135). The rule lives in
    // render.ts, where it can be unit-tested.
    const { text: label, live: cardLabel } = editorItemLabel(this.hass, it);
    const size = cssNumber(it.size, DEFAULT_ITEM_SIZE);
    const showIcon = badgeContentOf(it) !== "none";
    const display = it.display ?? "badge";
    // Same resolution as the card, so the canvas shows the colour the plan
    // will actually render (state rules first, then the active colour).
    const rawValue = itemRawValue(it, st);
    const stateColor = cssColor(resolveStateColor(it.stateColor, rawValue));
    const labelColor = itemLabelColor(it, stateColor);
    const value = badgeContentOf(it) === "value" ? badgeValue(this.hass, it) : undefined;
    // The picture the card would draw (issue #420), by the same rule, and the
    // same icon fallback when it fails to load: a preview that disagrees with
    // the card is worse than none.
    const hass = this.hass;
    const picture = badgePictureOf(it, st, hass?.hassUrl ? (p) => hass.hassUrl!(p) : undefined);
    // The icon fill (issue #421), from the same reading as the card.
    const fill = badgeFillFraction(it, rawValue);
    // The active colour — the one the user set, else the bulb's own colour
    // (issue #106). The canvas never previewed either, so setting "Active
    // color" changed nothing here and a coloured lamp would have looked plain;
    // both are the same one line, so both land together.
    const active = entityIsActive(it.entity, st?.state);
    const activeColor = active ? (cssColor(it.activeColor) ?? lightBadgePaint(st)) : undefined;
    // Its counterpart (issue #228), previewed for the same reason: a field
    // that changes nothing on the canvas reads as a field that does nothing.
    //
    // Offline stands down here exactly as it does on the card, and the reason
    // is the same one: an entity that has dropped out is not active either, so
    // without this a dead sensor previews in the loudest colour on the plan as
    // though it were genuinely shut (issue #162). It also has to be the same
    // *because* it is a preview — one that disagrees with the card is worse
    // than none, since the plan gets tuned against a picture the dashboard
    // will not draw. `hass` is guarded for the card's reason too: before the
    // first states arrive every device reads as offline.
    const offline = !!this.hass && itemIsOffline(it, st?.state);
    const inactiveColor = active || offline ? undefined : cssColor(it.inactiveColor);
    // Ink that reads on whatever the badge ends up painted, same rule as the card.
    // Palette references resolved first, for the reason the card documents.
    const badgeInk = contrastText(
      resolvePaletteColor(stateColor ?? activeColor ?? inactiveColor, this._config?.palette)
    );
    const rippleColor =
      it.rippleColor ?? stateColor ?? activeColor ?? SKIN_ACCENT;
    const rippleSize = it.rippleSize ?? DEFAULT_RIPPLE_SIZE;
    const rippleDirection = it.rippleDirection ?? DEFAULT_RIPPLE_DIRECTION;
    const rippleWidth = it.rippleWidth ?? DEFAULT_RIPPLE_WIDTH;

    // Live preview: the icon animates exactly when the card would animate it
    // (entity currently active), so the "Badge shows" dropdown shows its
    // effect without leaving the editor.
    const anim = resolveIconAnimation(it, st?.state, st?.attributes);
    // Every measure the card expresses in canvas units, expressed the same way
    // here (issue #192) — the badge box, the value inside it, the glyph, the
    // ripple and the label below.
    const box = overlayLength(size, scale);
    const badge = html`<div
      class="badge ${showIcon ? "" : "ghost"} ${stateColor
        ? "state-colored"
        : active
          ? "active-colored"
          : inactiveColor
            ? "inactive-colored"
            : ""}"
      style="width:${box};height:${box};transform:rotate(${cssNumber(it.angle, 0)}deg);${
        stateColor ? `--fp-state:${stateColor};` : ""
      }${activeColor ? `--fp-active:${activeColor};` : ""}${
        inactiveColor ? `--fp-inactive:${inactiveColor};` : ""
      }${badgeInk ? `--fp-ink:${badgeInk};` : ""}"
    >
      ${picture && !this._failedPictures.has(picture)
        ? html`<img
            class="badge-picture"
            src=${picture}
            alt=""
            loading="lazy"
            draggable="false"
            @error=${() => {
              if (this._failedPictures.has(picture)) return;
              this._failedPictures.add(picture);
              this.requestUpdate();
            }}
          />`
        : value
        ? html`<span
            class="badge-value"
            style="font-size:${overlayLength(badgeValueSize(size, value), scale)};"
            >${value}</span
          >`
        : fill !== undefined
          ? renderBadgeFill(icon, fill, overlayLength(itemIconSize(size), scale), anim)
          : html`<ha-icon
            class=${anim ? `anim-${anim}` : ""}
            icon=${icon}
            style="--mdc-icon-size:${overlayLength(itemIconSize(size), scale)};"
          ></ha-icon>`}
    </div>`;

    // Editor always previews the ripple animated so its effect is visible.
    let visual: TemplateResult;
    if (display === "ripple") {
      visual = renderRipple(true, rippleColor, rippleSize, rippleDirection, rippleWidth, 3, scale);
    } else if (display === "iconRipple") {
      visual = html`<div class="stack">
        ${renderRipple(true, rippleColor, rippleSize, rippleDirection, rippleWidth, 3, scale)}
        <div class="stack-icon">${badge}</div>
      </div>`;
    } else {
      visual = badge;
    }

    // "Only when active" devices are invisible on the card while idle (issue
    // #55). The editor must still show them — dimmed — or they could never be
    // found and edited again.
        const hiddenOnCard =
          itemHiddenWhenInactive(it, st?.state, this.hass) || !isItemVisible(it, this.hass);
    // An auto label shows the side this canvas measured for it (see
    // _syncAutoLabels), `below` until it has been measured.
    const position = labelPositionOf(it);
    const autoKey = position === "auto" ? autoLabelKey(it) : undefined;
    const labelSide: LabelSide =
      autoKey === undefined ? (position as LabelSide) : this._autoSides.get(autoKey) ?? "below";
    if (autoKey !== undefined && !this._hideLabels) this._autoLabelSig.push(`${autoKey}:${label.length}`);
    return html`
      <div
        class="edit-item ${selected ? "selected" : ""} ${hiddenOnCard ? "card-hidden" : ""} ${cursorClass}"
        data-label-auto=${autoKey ?? nothing}
        style="left:${(it.x / c.width) * 100}%; top:${(it.y / c.height) * 100}%; ${this._layerOpacityStyle("item", it.id)} pointer-events:${this._layerVisible("item", it.id) ? "auto" : "none"};"
        @pointerdown=${(e: PointerEvent) => this._onOverlayDown(e, { kind: "item", id: it.id })}
        @pointermove=${this._onOverlayMove}
        @pointerup=${this._onOverlayUp}
        @pointercancel=${this._onPointerCancel}
      >
        ${visual}
        <!-- The card's own label line when there is one (issue #135), so
             turning Show state on is visible here rather than only after
             leaving the editor; otherwise the dim identification fallback.
             The Labels toolbar toggle hides either on dense plans (issue
             #52), and the size previews the card's labelSize (issue #59). -->
        ${this._hideLabels
        ? nothing
        : html`<span
            class="ilabel ${cardLabel ? "live" : ""} ilabel-${labelSide}"
            style="font-size:${overlayLength(
              cardLabel || it.labelSize != null ? itemLabelSize(it.labelSize) : 11,
              scale
            )};${cardLabel && labelColor ? `color:${labelColor};` : ""}"
            >${label}</span
          >`}
      </div>
    `;
  }

  /**
   * The floor switcher, draggable on the canvas (issue #281) — "the most
   * flexible solution would be to make this part freely movable, like a piece
   * of furniture", and the maintainer's "lets start with full freedom".
   *
   * Deliberately **not** a {@link SelKind}. Every kind in that union names a
   * per-floor array of things with ids, and the editor's machinery reads it
   * that way throughout: snapshots, group drags, locking, duplicate, delete,
   * the selection summary and its icon. The switcher is one card-level thing
   * with no id, and none of those operations mean anything for it — adding a
   * kind would have put a special case in each of them, which is a lot of
   * places to be wrong in.
   *
   * So it carries its own small drag instead: three handlers and one field,
   * touching nothing the selection model owns.
   */
  private _renderSwitcherHandle(c: FloorplanCardConfig): TemplateResult {
    // (see switcherHandleHome for where an unplaced handle sits)
    const w = cssNumber(c.width, DEFAULT_WIDTH);
    const h = cssNumber(c.height, DEFAULT_HEIGHT);
    const at = floorSwitcherAnchor(c) ?? switcherHandleHome(w, h);
    const placed = !!floorSwitcherAnchor(c);
    const floors = c.floors ?? [];
    return html`
      <div
        class="switcher-handle floor-switcher ${floorSwitcherClasses(c)} ${this
          ._switcherDrag
          ? "dragging"
          : ""} ${placed ? "" : "default"} ${this._tool === "select" ? "" : "passive"}"
        style="left:${(at.x / w) * 100}%; top:${(at.y / h) * 100}%;"
        title=${placed
          ? "Drag to move the floor switcher"
          : "Drag to move the floor switcher off the corner"}
        @pointerdown=${this._onSwitcherDown}
        @lostpointercapture=${this._onSwitcherCancel}
      >
        ${floors.map(
          (f: Floor) => html`<span class="sh-btn floor-button ${f.id === this._activeFloorId ? "active" : ""}"
            style=${cssColor(f.color) ? `--fp-floor-accent:${cssColor(f.color)};` : nothing}
            >${f.short || f.name}</span
          >`
        )}
      </div>
    `;
  }

  private _onSwitcherDown = (ev: PointerEvent): void => {
    if (this._tool !== "select") return;
    // Primary button only, as `_onCanvasDown` requires. A right-button press
    // reports `buttons === 2`, which the no-buttons guard below does not catch
    // — so without this a right-drag repositioned the switcher instead of
    // opening the context menu.
    if (ev.button !== 0) return;
    // One gesture at a time, the same gate every other pointer path honours.
    // Without it a second touch could start this drag on top of a live element
    // drag or marquee, and two touches on the handle could overwrite each
    // other's rollback state.
    if (this._gesturePointer !== null) return;
    // Kept off the canvas: without this the pointerdown reaches the stage and
    // starts a marquee behind the thing being dragged.
    ev.stopPropagation();
    // preventDefault suppresses native focusing, so move focus explicitly, the
    // way `_onOverlayDown` does. It is not cosmetic here: the handle is not
    // focusable, so focus would otherwise stay in whatever was focused before —
    // and starting the drag from the X/Y fields left it in a text input, where
    // `isTypingPath` rejects Escape and the drag could not be canceled at all.
    ev.preventDefault();
    this._canvasWrap?.focus({ preventScroll: true });
    const handle = ev.currentTarget as Element;
    // The editor's guarded helper, not the DOM method: setPointerCapture
    // throws for a pointer that is not active, which a synthetic or
    // re-targeted event can easily be.
    this._switcherDrag = {
      pointerId: ev.pointerId,
      handle,
      moved: false,
      at: this._toVirtual(ev, false),
      before: this._config,
      priorFuture: this._future,
    };
    this._gesturePointer = ev.pointerId;
    this._capturePointer(ev, handle);
  };

  private _onSwitcherMove = (ev: PointerEvent): void => {
    const d = this._switcherDrag;
    if (!d || d.pointerId !== ev.pointerId) return;
    ev.stopPropagation();
    // A move with nothing held means the release never reached us (alt-tab, a
    // dialog taking the pointer). The other drags treat that as a cancel
    // rather than letting the element chase the hovering cursor.
    if (ev.buttons === 0) {
      this._forgetSwitcherTouch(ev);
      this._cancelGesture();
      return;
    }
    const raw = this._toVirtual(ev, false);
    // Below the slop a press is a click, not a drag. Without this the browser
    // delivering a zero- or one-pixel move on an ordinary click would push
    // history and write a position — which is exactly what the "a click does
    // not place it" rule promises it will not do.
    // `<=`, matching `_applyDrag` exactly: at precisely the slop this is a
    // click everywhere else in the editor, and one control disagreeing about
    // where a click stops being a click is the kind of difference nobody finds
    // on purpose.
    if (!d.moved && Math.hypot(raw.x - d.at.x, raw.y - d.at.y) <= DRAG_SLOP) return;
    // History once per drag, not once per frame, so undo steps back over the
    // whole move. The snapshot it pushes is the config as it stood before —
    // which is what a rollback puts back, and removes from the stack.
    if (!d.moved) {
      d.priorHistory = this._history;
      this._pushHistory();
      d.moved = true;
    }
    // Local, not emitted. Every other drag in this editor writes to `_config`
    // while it is live and emits once on release, and both halves matter: the
    // host is spared a `config-changed` (and the card-stack re-render behind
    // it) per frame, and — because nothing has been emitted — a rollback can
    // put the old config back locally instead of emitting its way out.
    this._switcherMoves.push(this._toVirtual(ev));
  };

  private _onSwitcherUp = (ev: PointerEvent): void => {
    const d = this._switcherDrag;
    if (!d || d.pointerId !== ev.pointerId) return;
    // Stopped here, in the capture phase, so no target underneath — the canvas,
    // a badge — also treats this release as the end of a gesture of its own.
    ev.stopPropagation();
    this._forgetSwitcherTouch(ev);
    this._releasePointer(ev, d.handle);
    // Land where the pointer was actually released. The last `pointermove` is
    // not a safe stand-in: moves are coalesced, and a release can report a
    // point no move ever did, so settling the queue alone would drop the
    // switcher short of where it was let go. Only once the drag has moved —
    // a press that never passed the slop is a click, and still places nothing.
    // Settled while `_switcherDrag` is set, since the coalescer checks it.
    if (d.moved) this._switcherMoves.push(this._toVirtual(ev));
    this._switcherMoves.settle();
    this._switcherDrag = undefined;
    this._gesturePointer = null;
    // `_emit`, not `_commit`: the history entry was pushed at first movement,
    // and committing would push the finished position as a second one — so the
    // first undo would restore the config you are already looking at.
    //
    // A press that never passed the slop emits nothing: it would otherwise pin
    // the switcher to wherever the corner happened to be, turning a stray tap
    // into an edit.
    if (d.moved) this._emit(this._config);
  };

  /**
   * A drag taken away rather than finished — a touch interrupted, a dialog
   * stealing the pointer, capture lost, Escape.
   *
   * The work is in `_rollBackSwitcherDrag` so that `_cancelGesture` can call it
   * too: routing every abort through the editor's one cancel path is what puts
   * this gesture on the Escape cascade and the no-buttons guard without either
   * of them having to know it exists.
   */
  private _onSwitcherCancel = (ev: PointerEvent): void => {
    const d = this._switcherDrag;
    if (!d || d.pointerId !== ev.pointerId) return;
    ev.stopPropagation();
    this._forgetSwitcherTouch(ev);
    this._releasePointer(ev, d.handle);
    this._rollBackSwitcherDrag();
  };

  /**
   * Take the drag's finger out of the pinch bookkeeping.
   *
   * `_onWrapPointerDown` counts every touch that lands on the canvas, the
   * switcher's included, and only `_onWrapPointerEnd` takes it out again. The
   * drag's own listeners run first — on the shadow root, above `.canvas-wrap`
   * — and stop the event, so that end handler never hears this finger lift.
   * Left counted, the next single touch reads as a second finger and starts a
   * pinch nobody is making. Called on every path that ends the drag's pointer,
   * before the event is stopped from reaching the wrap.
   */
  private _forgetSwitcherTouch(ev: PointerEvent): void {
    this._onWrapPointerEnd(ev);
  }

  /**
   * Put the config back as it was before the switcher drag started.
   *
   * Nothing was emitted while it was live, so the host still holds the pre-drag
   * config and restoring it locally spares a round trip. The undo stack and the
   * redo stack are both put back as they stood before the first-movement push,
   * so a canceled drag is a complete no-op — the same contract `_cancelGesture`
   * keeps for an element drag.
   */
  private _rollBackSwitcherDrag(): void {
    const d = this._switcherDrag;
    if (!d) return;
    // Whatever is queued is about to be replaced by the pre-drag config.
    this._switcherMoves.cancel();
    this._switcherDrag = undefined;
    this._gesturePointer = null;
    if (!d.moved) return;
    if (d.priorHistory) this._history = d.priorHistory;
    this._config = d.before;
    this._watchedEntities = collectWatchedEntities(d.before);
    this._future = d.priorFuture;
  }

  private _renderTextOverlay(
    t: FloorText,
    c: FloorplanCardConfig,
    scale: OverlayScale
  ): TemplateResult {
    const selected = this._isSel("text", t.id);
    const cursorClass = this._lockedCursorClass("text", t.id, t.locked);
    return html`
      <div
        class="edit-text ${selected ? "selected" : ""} ${cursorClass}"
        style="left:${(t.x / c.width) * 100}%; top:${(t.y / c.height) * 100}%; ${this._layerOpacityStyle("text", t.id)} pointer-events:${this._layerVisible("text", t.id) ? "auto" : "none"};
               font-size:${overlayLength(cssNumber(t.size, DEFAULT_TEXT_SIZE), scale)};
               color:${cssColorOr(t.color, SKIN_TEXT)};
               transform:translate(-50%,-50%) rotate(${cssNumber(t.angle, 0)}deg);"
        @pointerdown=${(e: PointerEvent) => this._onOverlayDown(e, { kind: "text", id: t.id })}
        @pointermove=${this._onOverlayMove}
        @pointerup=${this._onOverlayUp}
        @pointercancel=${this._onPointerCancel}
      >
        ${textLabel(this.hass, t) || "…"}
      </div>
    `;
  }

  private _renderPanelOverlay(
    p: FloorInfoPanel,
    c: FloorplanCardConfig
  ): TemplateResult {
    const selected = this._isSel("panel", p.id);
    const cursorClass = this._lockedCursorClass("panel", p.id);
    const metricCount = p.metrics?.length ?? 0;
    const accent = cssColorOr(p.color, "#00e5ff");
    return html`
      <div
        class="edit-panel ${selected ? "selected" : ""} ${cursorClass}"
        style="left:${(p.x / c.width) * 100}%; top:${(p.y / c.height) * 100}%; ${this._layerOpacityStyle("panel", p.id)} pointer-events:${this._layerVisible("panel", p.id) ? "auto" : "none"}; --fp-panel-accent:${accent};"
        @pointerdown=${(e: PointerEvent) => this._onOverlayDown(e, { kind: "panel", id: p.id })}
        @pointermove=${this._onOverlayMove}
        @pointerup=${this._onOverlayUp}
        @pointercancel=${this._onPointerCancel}
      >
        <div class="edit-panel-header">
          <ha-icon icon="mdi:card-text-outline" class="edit-panel-icon"></ha-icon>
          <span>${p.title || "Telemetry"}</span>
        </div>
        <div class="edit-panel-preview">
          ${metricCount} ${metricCount === 1 ? "metric" : "metrics"} · ${p.style ?? "card"}
        </div>
      </div>
    `;
  }

  private _renderPanel(): TemplateResult {
    return html`
      <section class="panel">
        ${this._renderPagePicker(PROJECT_PAGES, true)}
        <div id="project-settings-page" role="tabpanel" aria-labelledby=${`project-category-${this._projectPage}`}>
          ${this._renderPanelBody()}
        </div>
      </section>
    `;
  }

  /**
   * The Project panel, grouped on the same criteria as the element panels:
   * what the plan *is*, then how it *looks*, then what it *does*.
   *
   * It had the same problem the device panel had — nineteen controls in one
   * run, with the sun's five aiming fields separated from the two brightness
   * sliders by a press-effect dropdown, and "Offline devices" filed under
   * display next to the card's rotation.
   *
   * `offlineStyle` moves out of the display slice and joins the press effect:
   * both are statements about how *devices* look and answer, not about how the
   * card is framed. It stays in `projectDisplayForm` as a field — one form, one
   * `toPatch` — and is sliced into the group it belongs to (see `formSlice`).
   */
  private _renderPanelBody(): TemplateResult {
    const c = this._config;
    const patch = (p: Record<string, unknown>) =>
      this._patchConfig(p as Partial<FloorplanCardConfig>);
    const display = projectDisplayForm(c);
    const floorPatch = (p: Record<string, unknown>, live: boolean) => {
      if (live) this._patchFloorLive(p as Partial<Floor>);
      else this._commitFloor(p as Partial<Floor>);
    };
    return html`
      <div class="rows panel-body">
        ${this._renderGroup(
          "Project",
          this._renderForm(projectForm(c), (p, live) => {
            if ("grid" in p && typeof p.grid === "number") {
              // The grid change rescales a custom snap step. ha-form's number
              // box fires per keystroke — respect the burst path so typing
              // "24" isn't two history commits (grid=2, then grid=24).
              p = { ...p, ...this._gridPatch(p.grid) };
            }
            if (live) this._patchConfigLive(p as Partial<FloorplanCardConfig>);
            else this._patchConfig(p as Partial<FloorplanCardConfig>);
          })
        )}
        ${this._renderGroup(
          // The plan's own look: its palette, its paper, and the one drawing
          // convention that is a plan-wide choice rather than an element's.
          "Look",
          this._renderForm(projectSkinForm(c), patch),
          this._renderColorRow({
            label: "Background",
            value: c.background,
            swatch: "#ffffff",
            placeholder: "#ffffff or empty",
            onLive: (background) => this._patchConfigLive({ background }),
            onCommit: (background) => this._patchConfig({ background }),
          }),
          this._renderForm(projectRoomTintsForm(c), patch),
          this._renderForm(projectDeadSpaceForm(c), patch)
        )}
        ${this._renderGroup(
          // Named colours (issue #265). Its own group rather than a row inside
          // Look: it is a list that grows, and it is the one thing here that
          // other panels reach back into.
          "Named colors",
          this._renderPalettePanel()
        )}
        ${this._renderGroup(
          // Where the floor switcher sits (issue #281). Under Project because
          // it is one control for the whole card, not a property of a floor —
          // and next to the plan's own look, which is what it sits on.
          "Floor switcher",
          this._renderSwitcherPlacement()
        )}
        ${this._renderGroup(
          // What the floor is, rather than what is drawn under it (issue
          // #433). Same form as the floor image, sliced in two.
          "Floor",
          this._renderForm(
            formSlice(floorImageForm(this._floor()), ["isOutdoor", "isSection", "sectionFacing", "level"]),
            floorPatch
          )
        )}
        ${this._renderGroup(
          // Per floor, not per project — but it is the floor's paper, so it
          // belongs beside the plan's own.
          "Floor image",
          this._renderForm(
            formSlice(floorImageForm(this._floor()), [
              "image",
              "imageFit",
              "imageOpacity",
              "imageDark",
              "imageInvertDark",
            ]),
            floorPatch
          )
        )}
        ${this._renderGroup(
          // Beside the floor image because it looks like one, but it is the
          // opposite: tracing paper for the editor, never saved.
          "Trace template",
          this._renderTracePanel()
        )}
        ${
          // How the card is framed on the dashboard, as opposed to what is
          // drawn inside it. Set once for a surface and rarely touched again.
          // One form, sliced into four headings (issue #433): fourteen fields
          // in one run hid that the two "…on a screen" rotations qualify the
          // one above them.
          FloorplanCardEditor.DISPLAY_GROUPS.map(([title, names]) =>
            this._renderGroup(title, this._renderForm(formSlice(display, names), patch)))
        }
        ${this._renderGroup(
          // Light through the openings (issue #177) — where it comes from and
          // what it looks like where it lands.
          "Sunlight",
          this._renderForm(projectReliefForm(c), patch),
          c.sunlight
            ? html`${this._renderColorRow({
                label: "Sun color",
                title: "Color of the light the openings let in",
                value: c.sunlightColor,
                swatch: "#ffd9a0",
                placeholder: "(warm white)",
                onLive: (sunlightColor) => this._patchConfigLive({ sunlightColor }),
                onCommit: (sunlightColor) => this._patchConfig({ sunlightColor }),
              })}
              ${c.sunShade === false
                ? nothing
                : this._renderColorRow({
                    label: "Shade color",
                    title: "Color of everywhere the light does not reach",
                    value: c.sunShadeColor,
                    swatch: "#000000",
                    placeholder: "(black)",
                    onLive: (sunShadeColor) => this._patchConfigLive({ sunShadeColor }),
                    onCommit: (sunShadeColor) => this._patchConfig({ sunShadeColor }),
                  })}`
            : nothing
        )}
        ${this._renderGroup(
          // The other half of following the sun, and a separate switch: this
          // one dims the whole plan after dark rather than casting anything.
          "Night dimming",
          this._renderForm(projectSunForm(c), patch)
        )}
        ${this._renderGroup(
          // How devices look and answer, plan-wide. "Offline devices" lived
          // under display, beside the card's rotation, which is not what it is
          // about.
          "Devices",
          this._renderForm(projectReplayForm(c), patch),
          this._renderForm(formSlice(display, ["offlineStyle"]), patch),
          this._renderForm(projectPressForm(c), patch)
        )}
        ${this._renderGroup("Symbols", this._renderSymbolsPanel())}
      </div>
    `;
  }

  /**
   * Paste a furniture symbol into this plan (issue #90).
   *
   * The point is that you don't need a pull request to draw something the
   * library hasn't got: paste the geometry here, it lands in the config's
   * `symbols:` block, and it appears in the picker beside the built-ins. If it
   * turns out to be generally useful, the same JSON is what you contribute to
   * `furniture/`.
   *
   * It is validated through `normalizeSymbol` — the same function the shipped
   * library goes through — so a malformed paste is reported here rather than
   * becoming a broken glyph on the plan. Nothing pasted is ever parsed as
   * markup; see `symbols.ts`.
   */
  /**
   * The plan's named colours (issue #265): *"I hate copying color hex codes
   * across so many entities."*
   *
   * Names are stored, but what elements store is a `var()` built from the name
   * (see `src/palette.ts`), so the two edits that could strand a reference are
   * the ones this panel has to be careful about — and both are handled by
   * rewriting the plan rather than by warning about it:
   *
   * - **Rename** rewrites every reference to the new name, so the link
   *   survives. Blocked when the new name would collide with another entry,
   *   since two entries sharing a slug means one of them silently stops
   *   resolving.
   * - **Delete** rewrites every reference to the literal colour the entry held.
   *   A dangling `var()` is not a colour at all, so the alternative is elements
   *   turning black the moment a name is removed. This way the plan looks
   *   exactly the same afterwards and has simply lost the link.
   */
  private _renderPalettePanel(): TemplateResult {
    const list = this._config.palette ?? [];
    const commit = (next: PaletteColor[]) =>
      this._patchConfig({ palette: next.length ? next : undefined });
    const at = (i: number, part: Partial<PaletteColor>, live = false) => {
      const next = list.map((p, j) => (j === i ? { ...p, ...part } : p));
      if (live) this._patchConfigLive({ palette: next });
      else this._patchConfig({ palette: next });
    };

    return html`
      <div class="row col palette-panel">
        ${list.length
          ? nothing
          : html`<span class="hint"
              >Name a color here and every color field on the plan can point at it.</span
            >`}
        ${list.map(
          (p, i) => html`
            <div class="row wide palette-row">
              <input
                type="text"
                class="palette-name"
                placeholder="Warm"
                .value=${p.name ?? ""}
                @change=${(e: Event) =>
                  this._renamePaletteColor(i, e.target as HTMLInputElement)}
              />
              <input
                type="color"
                .value=${this._swatchValue(p.color, "#ff8800")}
                @input=${(e: Event) => at(i, { color: (e.target as HTMLInputElement).value }, true)}
              />
              <input
                type="text"
                class="palette-color"
                placeholder="#ff8800"
                .value=${p.color ?? ""}
                @change=${(e: Event) =>
                  this._recolorPaletteColor(i, e.target as HTMLInputElement)}
              />
              <button
                class="rule-remove"
                aria-label="Remove color"
                title="Remove this color; anything using it keeps the color it has now"
                @click=${() => this._removePaletteColor(i)}
              >
                <ha-icon icon="mdi:close"></ha-icon>
              </button>
            </div>
          `
        )}
        ${this._paletteError ? html`<div class="symbol-error">${this._paletteError}</div>` : nothing}
        ${list.length >= MAX_PALETTE
          ? nothing
          : html`<div class="row wide state-color-add">
              <button
                @click=${() => {
                  this._paletteError = "";
                  commit([...list, { name: this._nextPaletteName(list), color: "#ff8800" }]);
                }}
              >
                <ha-icon icon="mdi:plus"></ha-icon>Add color
              </button>
            </div>`}
      </div>
    `;
  }

  /** "Color 1", "Color 2", … — the first number no entry is already using. */
  private _nextPaletteName(list: readonly PaletteColor[]): string {
    const taken = new Set(list.map((p) => paletteSlug(p.name)));
    for (let n = 1; ; n++) {
      const name = `Color ${n}`;
      if (!taken.has(paletteSlug(name))) return name;
    }
  }

  /**
   * Takes the input rather than its value so a refused rename can put the old
   * name back. Lit will not do it: the config is unchanged, so the binding sees
   * the same value it last wrote and skips the DOM, leaving the box showing a
   * name the plan does not have.
   */
  private _renamePaletteColor(i: number, input: HTMLInputElement): void {
    const list = this._config.palette ?? [];
    const entry = list[i];
    if (!entry) return;
    // Trimmed before anything else reads it. `paletteSlug` trims, so " Warm "
    // and "Warm" are the same colour and nothing would be rewritten — but the
    // untrimmed spelling would still be stored, and `paletteEntries` trims for
    // display, so the palette panel would show a label none of the dropdowns do.
    const name = input.value.trim();
    const from = paletteSlug(entry.name);
    const to = paletteSlug(name);
    if (from === to) {
      // Same colour, different spelling ("Warm" → "warm"). Nothing to rewrite.
      this._paletteError = "";
      if (name === (entry.name ?? "")) {
        // Only surrounding whitespace changed, so the config will not, and Lit
        // has no reason to re-render the field just typed into. Put it back, the
        // same way a refused rename does.
        input.value = name;
        return;
      }
      this._patchConfig({ palette: list.map((p, j) => (j === i ? { ...p, name } : p)) });
      return;
    }
    if (to && list.some((p, j) => j !== i && paletteSlug(p.name) === to)) {
      // Two entries with one slug means one of them stops resolving, and which
      // one is an accident of ordering. Refuse rather than silently pick.
      this._paletteError = `Another color is already called “${name}”.`;
      input.value = entry.name ?? "";
      return;
    }
    this._paletteError = "";
    const renamed = list.map((p, j) => (j === i ? { ...p, name } : p));
    const config = { ...this._config, palette: renamed };
    this._patchConfig(
      // Same shadowing caveat as delete: if another entry still declares the old
      // slug, its references are none of this rename's business.
      this._slugStillResolves(from, config)
        ? config
        : // An empty new name leaves the entry unusable, so its references have
          // nothing to point at — freeze them at the colour, as a delete does.
          rewritePaletteRefs(config, from, to ? paletteRef(name) : entry.color)
    );
  }

  /**
   * The colour half of a palette row.
   *
   * Guarded like the name half, and for the same reason. An empty or invalid
   * colour drops the entry from `paletteEntries`, so `paletteStyle` stops
   * declaring its property and every reference to it dangles — which is not a
   * fallback, it is black. That is the same damage deleting the entry does, but
   * reached without a rewrite, without an error, and with the row still sitting
   * there looking live. Refuse it and put the field back instead; the way out
   * is the remove button, which freezes the references properly.
   */
  private _recolorPaletteColor(i: number, input: HTMLInputElement): void {
    const list = this._config.palette ?? [];
    const entry = list[i];
    if (!entry) return;
    const color = input.value.trim();
    if (!cssColor(color)) {
      this._paletteError = color
        ? `“${color}” is not a color the card can use.`
        : "A named color needs a color. Use the remove button to take the name away.";
      input.value = entry.color ?? "";
      return;
    }
    this._paletteError = "";
    this._patchConfig({ palette: list.map((p, j) => (j === i ? { ...p, color } : p)) });
  }

  private _removePaletteColor(i: number): void {
    const list = this._config.palette ?? [];
    const entry = list[i];
    if (!entry) return;
    this._paletteError = "";
    const next = list.filter((_, j) => j !== i);
    const config = { ...this._config, palette: next.length ? next : undefined };
    // Only freeze the references if the name they point at is actually gone.
    // Two entries may share a slug — `paletteEntries` keeps the first and
    // shadows the rest — so deleting the shadowed one leaves the property still
    // declared by its twin. Rewriting then, references that belong to the
    // survivor would be frozen at the *deleted* entry's colour: the plan
    // repaints wrong and a live link is cut, with nothing said about it.
    this._patchConfig(
      this._slugStillResolves(paletteSlug(entry.name), config)
        ? config
        : rewritePaletteRefs(config, paletteSlug(entry.name), entry.color)
    );
  }

  /** Whether a slug is still declared by the palette in `config`. */
  private _slugStillResolves(slug: string, config: FloorplanCardConfig): boolean {
    if (!slug) return false;
    return paletteEntries(config.palette).some((p) => paletteSlug(p.name) === slug);
  }

  /**
   * Says where the switcher is and offers the way back (issue #281).
   *
   * Placing is a drag on the canvas, so this is not a second way to set the
   * position — it is the half a drag cannot express: returning to the corner.
   * Without it, dropping the switcher once would be irreversible except by
   * hand-editing YAML.
   */
  private _renderSwitcherPlacement(): TemplateResult {
    const at = floorSwitcherAnchor(this._config);
    const floors = this._config.floors ?? [];
    const w = cssNumber(this._config.width, DEFAULT_WIDTH);
    const h = cssNumber(this._config.height, DEFAULT_HEIGHT);
    return html`
      <!-- Appearance only matters once there is a switcher to see; a
           one-floor plan would store a choice with no visible result. -->
      ${floors.length > 1 || floors.some((f) => floorSummaryShown(f, this._config.floorSummary))
        ? html`
          <div class="row">
            <label for="floor-switcher-style">Style</label>
            <select id="floor-switcher-style" .value=${this._config.floorSwitcher?.style ?? "default"}
              @change=${(e: Event) => this._patchSwitcher({
                style: (e.target as HTMLSelectElement).value as "default" | "buttons",
              })}>
              <option value="default">Classic</option>
              <option value="buttons">Dashboard buttons</option>
            </select>
          </div>
          <div class="row">
            <label for="floor-switcher-layout">Layout</label>
            <select id="floor-switcher-layout" .value=${this._config.floorSwitcher?.layout ?? "auto"}
              @change=${(e: Event) => this._patchSwitcher({
                layout: (e.target as HTMLSelectElement).value as "auto" | "horizontal" | "vertical",
              })}>
              <option value="auto">Automatic</option>
              <option value="horizontal">Horizontal</option>
              <option value="vertical">Vertical</option>
            </select>
          </div>`
        : nothing}
      <div class="row col">
        <label>Position</label>
        ${floors.length > 1 || floors.some((f) => floorSummaryShown(f, this._config.floorSummary))
          ? html`<span class="hint"
                >${at
                  ? "Drag it on the canvas, or type the point here."
                  : "In the plan's top-right corner. Drag it on the canvas, or type a point here."}</span
              >
              <!-- Coordinates as well as the drag, because the drag is the only
                   way to place it and a pointer is not the only way people
                   work: the handle takes no keyboard, so without these there
                   would be no keyboard path to the feature at all. They are
                   also the precise option, for a plan being nudged a few units
                   rather than aimed by eye. -->
              <div class="row wide">
                <!-- The visible <label>s are siblings rather than wrappers, so
                     they name nothing as far as assistive tech is concerned:
                     a screen reader would announce two unlabelled spinbuttons
                     and leave you to guess which is which. The aria-label is
                     what carries the name, and says the unit as well, since
                     "X" alone does not tell you these are canvas units. -->
                <label aria-hidden="true">X</label>
                <!-- The exact stored number, not a rounded one. With Snap off
                     (or a hand-written config) an anchor is legitimately
                     fractional, and a field that showed 12 for a stored 12.4
                     would be lying about where the switcher is — then rewrite
                     it to 13 the moment anyone touched the spinner. These are
                     meant to be the precise way to place it. Hence step="any"
                     as well: a number input defaults to whole steps, which
                     marks a stored 60.4 invalid and lets the spinner snap it. -->
                <input
                  type="number"
                  step="any"
                  aria-label="Floor switcher X, in canvas units"
                  .value=${at ? String(at.x) : ""}
                  placeholder=${Math.round(switcherHandleHome(w, h).x)}
                  @change=${(e: Event) => this._setSwitcherCoord("x", (e.target as HTMLInputElement).value)}
                />
                <label aria-hidden="true">Y</label>
                <input
                  type="number"
                  step="any"
                  aria-label="Floor switcher Y, in canvas units"
                  .value=${at ? String(at.y) : ""}
                  placeholder=${Math.round(switcherHandleHome(w, h).y)}
                  @change=${(e: Event) => this._setSwitcherCoord("y", (e.target as HTMLInputElement).value)}
                />
              </div>
              ${at
                ? html`<div class="row wide">
                    <button @click=${() => this._patchSwitcher({ x: undefined, y: undefined })}>
                      Back to the corner
                    </button>
                  </div>`
                : nothing}`
          : html`<span class="hint"
              >A plan with one floor draws no switcher unless floor summary is enabled. Add a second floor or enable floor summary and it appears
              here.</span
            >`}
      </div>
    `;
  }

  /** Update appearance or placement without dropping the other settings. */
  private _patchSwitcher(patch: NonNullable<FloorplanCardConfig["floorSwitcher"]>): void {
    // A hand-written non-object (`floorSwitcher: "top-right"`) is invalid, and
    // spreading a string would save it back as character-indexed keys.
    const current = this._config.floorSwitcher;
    const base = current && typeof current === "object" && !Array.isArray(current) ? current : {};
    const next = { ...base, ...patch };
    if (next.style === "default") delete next.style;
    if (next.layout === "auto") delete next.layout;
    const entries = Object.entries(next).filter(([, value]) => value !== undefined);
    this._patchConfig({ floorSwitcher: entries.length ? Object.fromEntries(entries) : undefined });
  }

  /**
   * Set one coordinate from the panel's number fields.
   *
   * Typing into one of them while the switcher is still in its default corner
   * has to place it, which means inventing the other half — and the only
   * honest answer is where the handle is actually drawn, since that is what
   * the field's placeholder has been showing.
   *
   * An emptied field clears both coordinates while preserving appearance.
   * `floorSwitcherAnchor` requires a complete position at the other end.
   */
  private _setSwitcherCoord(axis: "x" | "y", raw: string): void {
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) {
      this._patchSwitcher({ x: undefined, y: undefined });
      return;
    }
    const w = cssNumber(this._config.width, DEFAULT_WIDTH);
    const h = cssNumber(this._config.height, DEFAULT_HEIGHT);
    const base = floorSwitcherAnchor(this._config) ?? switcherHandleHome(w, h);
    this._patchSwitcher({ ...base, [axis]: n });
  }

  private _renderSymbolsPanel(): TemplateResult {
    const own = Object.keys(this._config.symbols ?? {});
    return html`
      <div class="row col symbols-panel">
        ${own.length
          ? html`<div class="symbol-list">
              ${own.map(
                (id) => html`
                  <span class="symbol-chip">
                    ${id}
                    <button
                      class="chip-x"
                      title=${`Remove ${id}`}
                      @click=${() => this._removeSymbol(id)}
                    >
                      ✕
                    </button>
                  </span>
                `
              )}
            </div>`
          : nothing}
        <textarea
          class="symbol-input"
          rows="4"
          spellcheck="false"
          placeholder=${'{ "id": "my-desk", "size": { "w": 120, "h": 60 }, "parts": [ … ] }'}
          .value=${this._symbolDraft}
          @input=${(e: Event) => {
            this._symbolDraft = (e.target as HTMLTextAreaElement).value;
            this._symbolError = "";
          }}
        ></textarea>
        ${this._symbolError ? html`<div class="symbol-error">${this._symbolError}</div>` : nothing}
        <div class="symbol-actions">
          <button ?disabled=${!this._symbolDraft.trim()} @click=${this._addSymbol}>
            Add symbol
          </button>
          <a
            href="https://github.com/nicosandller/easy-floorplan/blob/main/furniture/README.md"
            target="_blank"
            rel="noreferrer"
            >How to draw one</a
          >
        </div>
      </div>
    `;
  }

  private _addSymbol = (): void => {
    let raw: unknown;
    try {
      raw = JSON.parse(this._symbolDraft);
    } catch (err) {
      this._symbolError = `Not valid JSON — ${(err as Error).message}`;
      return;
    }
    const problems: string[] = [];
    const def = normalizeSymbol(raw, undefined, problems);
    if (!def) {
      this._symbolError = problems[0] ?? "Not a usable symbol.";
      return;
    }
    this._patchConfig({ symbols: { ...(this._config.symbols ?? {}), [def.id]: raw } });
    this._symbolDraft = "";
    this._symbolError = "";
  };

  private _removeSymbol(id: string): void {
    const rest = { ...(this._config.symbols ?? {}) };
    delete rest[id];
    // Drop the key entirely when the last one goes, so removing every symbol
    // leaves the config as it was rather than carrying an empty block forever.
    this._patchConfig({ symbols: Object.keys(rest).length ? rest : undefined });
  }

  /**
   * Fields for the selected object and settings category. Returns nothing
   * when the selection isn't exactly one element — multi-select and
   * empty-select states are handled by the Element header itself.
   */
  private _renderSelectionEditor(): TemplateResult {
    const sel = this._primary();
    if (!sel || this._selection.length !== 1) return html`${nothing}`;

    if (sel.kind === "opening") {
      const o = this._floor().openings.find((x) => x.id === sel.id);
      if (!o) return html`${nothing}`;
      const spec = openingForm(o, (id) => this._supportedFeatures(id));
      const apply = (patch: Record<string, unknown>, live: boolean): void => {
        if ("entity" in patch) {
          // Infer type/motion from the entity's HA device_class (e.g. a
          // `cover` with device_class `window` → a window; a `garage`
          // roller → a sliding door). Only when the class is known, so we
          // never clobber a hand-set type with a guess.
          const entity = patch.entity as string | undefined;
          const dc = entity
            ? (this.hass?.states[entity]?.attributes?.device_class as string | undefined)
            : undefined;
          // …but never over a skylight, which is why this goes through
          // `openingDeviceClassPatch` rather than asking the device class
          // directly: that function owns the exception, and owning it
          // somewhere reachable is what makes it testable.
          patch = { ...patch, ...openingDeviceClassPatch(o, dc) };
        }
        this._applyElementPatch("opening", o.id, patch, live);
      };
      const roofsOver = this._roofsOverPoint(o.x, o.y);
      if (this._selectionPage === "properties") return html`
        ${this._renderEssentialForm(spec, ["length", "width", "angle", "ceilingHeight"], apply)}
        ${this._renderEssentialForm(spec, FloorplanCardEditor.OPENING_GROUPS[0][1].filter((name) =>
          !["length", "width", "angle", "ceilingHeight"].includes(name)), apply)}
        ${this._renderRoofChips(roofsOver)}
      `;
      /** A group, skipped when this opening has none of its fields. */
      const group = (title: string, names: readonly string[], ...extra: unknown[]) => {
        const slice = formSlice(spec, names);
        if (!slice.fields.length && !extra.some((x) => x && x !== nothing)) return nothing;
        return this._renderGroup(title, this._renderForm(slice, apply), ...extra);
      };
      return html`
        ${this._selectionPage === "actions" && !spec.fields.some((field) => "ui_action" in field.selector)
          ? html`<div class="unbound-actions">
              <p class="hint">Connect a sensor or cover to give this opening tap, hold and double-tap actions.</p>
              <button @click=${() => this._choosePage("sensors")}>Choose a sensor</button>
            </div>`
          : nothing}
        ${FloorplanCardEditor.OPENING_GROUPS.filter(([title]) => title !== "Shape").map(([title, names]) =>
          title === "Color"
            ? group(
                title,
                names,
                (o.type === "window" || o.type === "door") ? this._renderColorRow({
                  label: "Frame and glazing bars",
                  title: "Frame and glazing-bar color in 3D",
                  value: o.frameColor,
                  swatch: "#e2e8ed",
                  placeholder: "(light frame)",
                  onLive: (frameColor) => this._updateOpeningLive(o.id, { frameColor }),
                  onCommit: (frameColor) => this._updateOpening(o.id, { frameColor }),
                }) : nothing,
                // Both colours paint the leaf, and a passage has none.
                o.entity && !openingIsPassage(o)
                  ? html`${this._renderColorRow({
                      label: "Open color",
                      title: "Leaf, sash and swing arc while this opening is open",
                      value: o.activeColor,
                      swatch: "#03a9f4",
                      placeholder: "(primary)",
                      onLive: (activeColor) => this._updateOpeningLive(o.id, { activeColor }),
                      onCommit: (activeColor) => this._updateOpening(o.id, { activeColor }),
                    })}
                    ${this._renderColorRow({
                      label: "Closed color",
                      title: "Leaf, sash and swing arc while it is closed — the jambs stay the wall's color",
                      value: o.inactiveColor,
                      swatch: "#c62828",
                      placeholder: "(wall)",
                      onLive: (inactiveColor) => this._updateOpeningLive(o.id, { inactiveColor }),
                      onCommit: (inactiveColor) => this._updateOpening(o.id, { inactiveColor }),
                    })}`
                  : nothing
              )
            : title === "Shutter"
            ? group(
                title,
                names,
                // The shutter's own accent, so an open shutter over a shut
                // window can read as a separate thing from the sash it
                // covers. Falls back to the opening's, hence the placeholder.
                o.shutterEntity
                  ? this._renderColorRow({
                      label: "Shutter color",
                      title: "Shutter color while it is open",
                      value: o.shutterActiveColor,
                      swatch: o.activeColor ?? "#03a9f4",
                      placeholder: o.activeColor ? "(active color)" : "(primary)",
                      onLive: (shutterActiveColor) =>
                        this._updateOpeningLive(o.id, { shutterActiveColor }),
                      onCommit: (shutterActiveColor) =>
                        this._updateOpening(o.id, { shutterActiveColor }),
                    })
                  : nothing
              )
            : group(title, names)
        )}
      `;
    }

    if (sel.kind === "item") {
      const it = this._floor().items.find((x) => x.id === sel.id);
      if (!it) return html`${nothing}`;
      const areaEntities = this._areaEntitiesAt(it.x, it.y);
      // The entity's device class decides whether this device detects
      // anything, and so whether the ripple is on offer at all (issues #127,
      // #202).
      const deviceClass = it.entity
        ? (this.hass?.states[it.entity]?.attributes?.device_class as string | undefined)
        : undefined;
      // What the badge is reading right now, so the "Badge reads" row can open
      // on it rather than on a guess (issue #136). Same "resolve off hass at
      // the call site" arrangement as deviceClass above.
      const friendly = (id?: string) => entityNameText(this.hass, id) ?? id;
      const badgeSource = {
        source: badgeReading(this.hass, it)?.source ?? "primary",
        primaryLabel: friendly(it.entity),
        // One label per reading, positionally — the dropdown names each rather
        // than numbering them, and a reading with no entity of its own is read
        // off this device, so that is the name to show for it (issue #180).
        readingLabels: itemReadings(it).map((r) => friendly(r.entity || it.entity)),
      } as const;
      // One handler for every group: they all patch the same item, and only
      // the entity field needs anything extra.
      const apply = (patch: Record<string, unknown>, live: boolean): void => {
        if ("entity" in patch && typeof patch.entity === "string") {
          // Any entity change re-derives the item kind (icon defaults etc.) —
          // including clearing it, which resets kind to "generic".
          patch = { ...patch, kind: kindFromEntity(patch.entity) };
        }
        this._applyElementPatch("item", it.id, patch, live);
      };
      const roofsOver = this._roofsOverPoint(it.x, it.y);
      if (this._selectionPage === "properties") return html`
        ${this._renderEssentialForm(itemEntityForm(it, areaEntities), ["entity"], apply)}
        ${this._renderEssentialForm(itemIdentityForm(it), ["name", "showName"], apply)}
        ${this._renderEssentialForm(itemShowStateForm(it), ["showState"], apply)}
        ${this._renderEssentialForm(itemBadgeForm(it, undefined, this._config.overlayScale), ["size", "angle", "elevationFrom"], apply)}
        ${this._renderItemIconRow(it)}
        ${this._renderRoofChips(roofsOver)}
      `;
      const entityState = it.entity ? this.hass?.states[it.entity] : undefined;
      const effects = itemEffectsForm(it, deviceClass, entityState, this._config.overlayScale);
      return html`
        ${this._renderGroup(
          "What it reads",
          // Entity, its attribute, whether its own state shows, then every
          // other entity — the order the label prints them in (issue #180).
          this._renderForm(formSlice(itemEntityForm(it, areaEntities), ["attribute"]), apply),
          this._renderItemReadings(it)
        )}
        ${itemHasLabel(it)
          ? this._renderGroup(
              "Label",
              this._renderForm(itemLabelForm(it, this._config.overlayScale), apply),
              it.disableLabelColor && it.useCustomLabelColor
                ? this._renderColorRow({
                    label: "Custom color",
                    value: it.labelCustomColor,
                    swatch: "#ffffff",
                    placeholder: "e.g. #ff0000 or red",
                    onLive: (labelCustomColor) => this._updateItemLive(it.id, { labelCustomColor }),
                    onCommit: (labelCustomColor) => this._updateItem(it.id, { labelCustomColor }),
                  })
                : nothing
            )
          : nothing}
        ${this._renderGroup(
          "Badge",
          this._renderForm(
            formSlice(
              // Fill is offered only on a numeric reading (issue #421).
              itemBadgeForm(
                it,
                badgeSource,
                this._config.overlayScale,
                badgeFillFraction({ fill: true }, itemRawValue(it, it.entity ? this.hass?.states[it.entity] : undefined)) !== undefined
              ),
              ["badgeMode", "picture", "badgeEntity", "badgeDecimals", "fill", "fillMin", "fillMax"]
            ),
            apply
          )
        )}
        ${this._renderGroup(
          "Color",
          it.stateColor?.length
            ? // Colour by state supersedes the fixed active colour, so showing
              // both invites setting one and seeing the other. Say which one is
              // in charge instead of leaving a dead control on screen.
              html`<p class="hint rule-note">
                Colored by the state rules below — they replace the active and inactive colors.
              </p>`
            : html`${this._renderColorRow({
                label: "Active color",
                title: "Badge color while this device is on",
                value: it.activeColor,
                swatch: "#fdd835",
                placeholder: "(theme)",
                onLive: (activeColor) => this._updateItemLive(it.id, { activeColor }),
                onCommit: (activeColor) => this._updateItem(it.id, { activeColor }),
              })}
              ${this._renderColorRow({
                label: "Inactive color",
                title:
                  "Badge color while this device is off — closed, locked or docked, whichever this entity says",
                value: it.inactiveColor,
                swatch: "#c62828",
                placeholder: "(theme)",
                onLive: (inactiveColor) => this._updateItemLive(it.id, { inactiveColor }),
                onCommit: (inactiveColor) => this._updateItem(it.id, { inactiveColor }),
              })}`,
          this._renderStateColorRules(
            it.stateColor,
            (stateColor) => this._updateItem(it.id, { stateColor }),
            // Only a device draws a glyph, so only a device's rules offer an
            // icon — furniture and areas share this rule shape but paint
            // polygons (issue #106).
            { icons: true, iconPlaceholder: this._itemDefaultIcon(it) }
          )
        )}
        ${effects
          ? this._renderGroup(
              "Effects",
              this._renderForm(effects, apply),
              // The ring's colour belongs with the ring, not with the badge's.
              isRippleEntity(it.entity, deviceClass) && itemHasRipple(it)
                ? this._renderColorRow({
                    label: "Ripple color",
                    value: it.rippleColor,
                    swatch: it.activeColor ?? "#03a9f4",
                    placeholder: it.activeColor ? "(active color)" : "(primary)",
                    onLive: (rippleColor) => this._updateItemLive(it.id, { rippleColor }),
                    onCommit: (rippleColor) => this._updateItem(it.id, { rippleColor }),
                  })
                : nothing
            )
          : nothing}
        ${this._renderGroup("Behavior", this._renderForm(itemBehaviourForm(it), apply))}
        ${this._renderGroup("Visibility", html`${this._renderForm(itemGroup7aForm(it), apply)}${this._renderItemVisibility(it)}`)}
      `;
    }

    if (sel.kind === "text") {
      const t = this._floor().texts.find((x) => x.id === sel.id);
      if (!t) return html`${nothing}`;
      return html`
        ${this._renderEssentialForm(textForm(t, this._areaEntitiesAt(t.x, t.y), this._config.overlayScale), ["text", "entity", "attribute", "size", "angle"], (patch, live) =>
          this._applyElementPatch("text", t.id, patch, live)
        )}
        ${this._renderColorRow({
          label: "Color",
          value: t.color,
          swatch: "#000000",
          placeholder: "(theme default)",
          onLive: (color) => this._updateTextLive(t.id, { color }),
          onCommit: (color) => this._updateText(t.id, { color }),
        })}
      `;
    }

    if (sel.kind === "panel") {
      const p = floorPanels(this._floor()).find((x) => x.id === sel.id);
      if (!p) return html`${nothing}`;
      return this._renderPanelInspector(p);
    }

    if (sel.kind === "furniture") {
      const f = this._floor().furniture.find((x) => x.id === sel.id);
      if (!f) return html`${nothing}`;
      const fSpec = furnitureForm(f, this._areaEntitiesAt(f.x, f.y), this._symbols(), getFloors(this._config),
        this._config.furniture3d === true);
      const fApply = (patch: Record<string, unknown>, live: boolean) =>
        this._applyElementPatch("furniture", f.id, patch, live);
      const roofsOver = this._roofsOverPoint(f.x, f.y);
      if (this._selectionPage === "properties") return html`
        ${this._renderEssentialForm(fSpec, ["w", "h", "height3d", "elevationFrom", "angle", ...(f.type === "stairs" ? ["goToFloor"] : []), "hand"], fApply)}
        ${this._renderColorRow({
          label: "Color", value: f.color, swatch: "#9e9e9e", placeholder: "Default",
          onLive: (color) => this._updateFurnitureLive(f.id, { color }),
          onCommit: (color) => this._updateFurniture(f.id, { color }),
        })}
        <div class="secondary-property">${this._renderEssentialForm(fSpec, ["type"], fApply)}</div>
        ${this._renderRoofChips(roofsOver)}
      `;
      return html`
        ${FloorplanCardEditor.FURNITURE_GROUPS.filter(([title]) => title !== "Shape").map(([title, names]) =>
          this._renderGroup(title, this._renderForm(formSlice(fSpec, names.filter((name) => name !== "goToFloor" || f.type !== "stairs")), fApply))
        )}
        ${f.entity ? this._renderGroup(
          "Color",
          html`
            ${this._renderColorRow({
              label: "Active color",
              title: "Color while the entity is on",
              value: f.activeColor,
              swatch: "#03a9f4",
              placeholder: "(no change)",
              onLive: (activeColor) => this._updateFurnitureLive(f.id, { activeColor }),
              onCommit: (activeColor) => this._updateFurniture(f.id, { activeColor }),
            })}
            ${this._renderStateColorRules(f.stateColor, (stateColor) =>
              this._updateFurniture(f.id, { stateColor })
            )}
          `
        ) : nothing}
        ${this._renderGroup("Visibility", this._renderFurnitureVisibility(f))}
      `;
    }

    if (sel.kind === "area") {
      const a = (this._floor().areas ?? []).find((x) => x.id === sel.id);
      if (!a) return html`${nothing}`;
      const haAreas = haAreasOf(this.hass);
      const pendingEntities = a.haArea ? this._pendingAreaEntities(a) : [];
      const aSpec = areaForm(a, this._config.overlayScale);
      const aApply = (patch: Record<string, unknown>, live: boolean) =>
        this._applyElementPatch("area", a.id, patch, live);
      const roofsOver = this._roofsOverArea(a);
      if (this._selectionPage === "properties") return html`
        ${this._renderEssentialForm(areaNameForm(a, haAreas.map((ha) => ha.name)), ["name"], (patch, live) =>
          this._applyElementPatch("area", a.id, areaNamePatch(patch, haAreas), live))}
        ${this._renderAreaLinkRow(a, haAreas)}
        ${this._renderEssentialForm(aSpec, ["zoneKind", "showName", "labelSize", "opacity"], aApply)}
        ${this._renderColorRow({
          label: "Fill color", value: a.color, swatch: "#03a9f4", placeholder: "Default",
          onLive: (color) => this._updateAreaLive(a.id, { color }),
          onCommit: (color) => this._updateArea(a.id, { color }),
        })}
        ${this._renderRoofChips(roofsOver, "Roofs above this room:")}
        <div class="row wide">
          <button class="secondary" @click=${() => this._createRoofFromArea(a)}>
            <ha-icon icon="mdi:home-outline"></ha-icon> Create roof from room
          </button>
        </div>
      `;
      return html`
        ${this._renderGroup(
          "What it reads",
          this._renderForm(formSlice(aSpec, ["entity"]), aApply)
        )}
        ${a.entity ? this._renderGroup(
          "Color",
          this._renderForm(formSlice(aSpec, ["highlight", "activeOpacity"]), aApply),
          // The colours the bound entity drives. Same shape furniture and
          // devices already use, and gated the same way — without an entity
          // there is nothing to condition on. Until this existed the Entity
          // picker above was inert on its own: areaColor() resolves nothing
          // without an activeColor or a matching rule, so binding an entity
          // in the editor changed nothing and the feature looked unbuilt.
          html`
            ${this._renderColorRow({
              label: "Active color",
              title: "Color while the entity is on",
              value: a.activeColor,
              swatch: "#03a9f4",
              placeholder: "(no change)",
              onLive: (activeColor) => this._updateAreaLive(a.id, { activeColor }),
              onCommit: (activeColor) => this._updateArea(a.id, { activeColor }),
            })}
            ${this._renderStateColorRules(a.stateColor, (stateColor) =>
              this._updateArea(a.id, { stateColor })
            )}
          `
        ) : nothing}
        ${this._renderGroup(
          // What tapping the room does (issue #181). Last, as it is on every
          // other element: the thing it *does*, after everything it *is*.
          "Behavior",
          this._renderForm(
            formSlice(aSpec, [
              "fitZoom",
              "zoom",
              "tap_action",
              "hold_action",
              "double_tap_action",
            ]),
            aApply
          )
        )}
        ${a.haArea
          ? this._renderGroup(
              // Everything that only exists because this room is linked to a
              // Home Assistant area.
              "Home Assistant area",
              html`<div class="row wide">
                <label>Filter entities</label>
                <input
                  type="checkbox"
                  .checked=${a.filterEntities ?? true}
                  @change=${(e: Event) =>
                    this._updateArea(a.id, {
                      filterEntities: (e.target as HTMLInputElement).checked,
                    })}
                />
                <span class="hint"
                  >Scope the entity picker, for devices placed inside this room, to this HA
                  area's entities.</span
                >
              </div>`,
              html`<div class="row wide">
                <button
                  ?disabled=${!pendingEntities.length}
                  title=${pendingEntities.length
                    ? `Add ${pendingEntities.length} device${pendingEntities.length === 1 ? "" : "s"} from this HA area, spread out across the room`
                    : "Every entity in this HA area is already placed on this floor"}
                  @click=${() => this._addAreaEntities(a)}
                >
                  <ha-icon icon="mdi:shape-square-plus"></ha-icon>
                  Add all devices in this HA area${pendingEntities.length
                    ? ` (${pendingEntities.length})`
                    : ""}
                </button>
              </div>`
            )
          : nothing}
        <p class="hint">
          Drag inside the fill to move the whole room; drag a vertex handle to reshape it.
        </p>
      `;
    }

    if (sel.kind === "roof") {
      const r = (this._floor().roofs ?? []).find((x) => x.id === sel.id);
      if (!r) return html`${nothing}`;
      const defaultWallHeight = this._config?.wallHeight ?? 60;
      const rSpec = roofForm(r, defaultWallHeight);
      const rApply = (patch: Record<string, unknown>, live: boolean) =>
        this._applyElementPatch("roof", r.id, patch, live);
      const { areas, items, furniture, trackers } = this._elementsUnderRoof(r);
      const hasUnder = areas.length > 0 || items.length > 0 || furniture.length > 0 || trackers.length > 0;
      return html`
        <p class="hint" style="margin-top: 0;">
          Roofs are configured in the editor; 3D geometry is not shown on the card yet.
        </p>
        ${this._renderForm(rSpec, rApply)}
        ${this._renderColorRow({
          label: "Roof color",
          value: r.color,
          swatch: "#8d6e63",
          placeholder: "Default (#8d6e63)",
          onLive: (color) => this._updateRoofLive(r.id, { color }),
          onCommit: (color) => this._updateRoof(r.id, { color }),
        })}
        ${hasUnder
          ? html`
              <div class="related-elements">
                <div class="related-label">Elements under roof:</div>
                ${areas.length
                  ? html`
                      <div class="related-chips">
                        ${areas.map(
                          (a) => html`
                            <button
                              class="chip-btn"
                              title="Select this room"
                              @click=${() => {
                                this._selection = [{ kind: "area", id: a.id }];
                                this._liveEditKey = null;
                              }}
                            >
                              <ha-icon icon="mdi:floor-plan"></ha-icon>
                              ${a.name || "Room"}
                            </button>
                          `
                        )}
                      </div>
                    `
                  : nothing}
                ${items.length
                  ? html`
                      <div class="related-chips">
                        ${items.map(
                          (it) => html`
                            <button
                              class="chip-btn"
                              title="Select this device"
                              @click=${() => {
                                this._selection = [{ kind: "item", id: it.id }];
                                this._liveEditKey = null;
                              }}
                            >
                              <ha-icon icon="mdi:lightbulb-outline"></ha-icon>
                              ${it.name || it.entity || "Item"}
                            </button>
                          `
                        )}
                      </div>
                    `
                  : nothing}
                ${furniture.length
                  ? html`
                      <div class="related-chips">
                        ${furniture.map(
                          (fu) => html`
                            <button
                              class="chip-btn"
                              title="Select this furniture"
                              @click=${() => {
                                this._selection = [{ kind: "furniture", id: fu.id }];
                                this._liveEditKey = null;
                              }}
                            >
                              <ha-icon icon="mdi:sofa-outline"></ha-icon>
                              ${fu.type || "Furniture"}
                            </button>
                          `
                        )}
                      </div>
                    `
                  : nothing}
                ${trackers.length
                  ? html`
                      <div class="related-chips">
                        ${trackers.map(
                          (tr) => html`
                            <button
                              class="chip-btn"
                              title="Select this tracker"
                              @click=${() => {
                                this._selection = [{ kind: "tracker", id: tr.id }];
                                this._liveEditKey = null;
                              }}
                            >
                              <ha-icon icon="mdi:crosshairs-gps"></ha-icon>
                              ${`Tracker (${Math.round(tr.w)}×${Math.round(tr.h)})`}
                            </button>
                          `
                        )}
                      </div>
                    `
                  : nothing}
              </div>
            `
          : nothing}
        <p class="hint">
          Drag inside the roof footprint to move it; drag a vertex handle to reshape it.
        </p>
      `;
    }

    if (sel.kind === "tracker") {
      const tr = (this._floor().trackers ?? []).find((x) => x.id === sel.id);
      if (!tr) return html`${nothing}`;
      const trSpec = trackerForm(tr);
      const trApply = (patch: Record<string, unknown>, live: boolean) =>
        this._applyElementPatch("tracker", tr.id, patch, live);
      if (this._selectionPage === "properties") return html`
        ${this._renderEssentialForm(trSpec, FloorplanCardEditor.TRACKER_GROUPS[0][1], trApply)}
      `;
      return html`
        ${this._renderGroup(
          // The two distance sensors that place the marker inside the zone —
          // the thing a tracker actually is, so it gets its own group rather
          // than two unlabelled blocks above the box.
          "Sensors",
          this._renderTrackerSensorRows(tr, "xSensor", "X sensor"),
          this._renderTrackerSensorRows(tr, "ySensor", "Y sensor")
        )}
        ${this._renderGroup(
          "Marker",
          this._renderForm(formSlice(trSpec, FloorplanCardEditor.TRACKER_GROUPS[1][1]), trApply),
          this._renderColorRow({
            label: "Color",
            value: tr.color,
            swatch: "#03a9f4",
            placeholder: "(primary)",
            onLive: (color) => this._updateTrackerLive(tr.id, { color }),
            onCommit: (color) => this._updateTracker(tr.id, { color }),
          })
        )}
      `;
    }

    if (sel.kind === "wall") {
      const w = this._floor().walls.find((x) => x.id === sel.id);
      if (!w) return html`${nothing}`;
      const length = Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1));
      return html`
        ${this._renderEssentialForm(wallForm(w), ["x1", "y1", "x2", "y2", "thickness", "height", "kind"], (patch, live) => {
          this._applyElementPatch("wall", w.id, patch, live);
          // A thickness you set on a wall is the one you are drawing at.
          const t = (patch as Partial<Wall>).thickness;
          if (!live && typeof t === "number") this._setDefaultWallThickness(t);
        })}
        <div class="row">
          <label>Length</label>
          <input
            class="num"
            type="number"
            min="1"
            .value=${String(length)}
            @change=${(e: Event) => {
              const input = e.target as HTMLInputElement;
              const n = Number(input.value);
              if (input.value === "" || !(n >= 1)) {
                input.value = String(length);
                return;
              }
              // Resize from the start point along the wall's current
              // direction (a zero-length wall extends horizontally).
              const dx = w.x2 - w.x1;
              const dy = w.y2 - w.y1;
              const cur = Math.hypot(dx, dy);
              const ux = cur > 0 ? dx / cur : 1;
              const uy = cur > 0 ? dy / cur : 0;
              this._updateWall(w.id, {
                x2: Math.round(w.x1 + ux * n),
                y2: Math.round(w.y1 + uy * n),
              });
            }}
          />
          <span class="hint">Resizes from the start point, keeping the direction.</span>
        </div>
        <p class="hint">
          Or drag the line on the canvas to move it, and the round handles to move an endpoint.
        </p>
      `;
    }

    return html`${nothing}`;
  }

  private _renderPanelInspector(p: FloorInfoPanel): TemplateResult {
    const f = this._floor();
    const metrics = p.metrics ?? [];
    const commitMetrics = (next: FloorInfoPanelMetric[]) =>
      this._updatePanel(p.id, { metrics: next.length ? next : undefined });
    const patchMetric = (i: number, part: Partial<FloorInfoPanelMetric>) =>
      commitMetrics(metrics.map((m, j) => (j === i ? { ...m, ...part } : m)));

    return html`
      <div class="row">
        <label>Title</label>
        <input
          type="text"
          placeholder="e.g. Living Room, Climate"
          .value=${p.title ?? ""}
          @change=${(e: Event) =>
            this._updatePanel(p.id, { title: (e.target as HTMLInputElement).value || undefined })}
        />
      </div>

      <div class="row">
        <label>Style</label>
        <select
          .value=${p.style ?? "card"}
          @change=${(e: Event) =>
            this._updatePanel(p.id, {
              style: ((e.target as HTMLSelectElement).value || "card") as FloorInfoPanel["style"],
            })}
        >
          <option value="card">Card (Home Assistant theme)</option>
          <option value="minimal">Minimal (Dark translucent)</option>
          <option value="pill">Pill (Single row)</option>
          <option value="hud">HUD (Sci-Fi chamfered)</option>
        </select>
      </div>

      <div class="row wide">
        <label>
          <input
            type="checkbox"
            .checked=${p.showTitle !== false}
            @change=${(e: Event) =>
              this._updatePanel(p.id, {
                showTitle: (e.target as HTMLInputElement).checked ? undefined : false,
              })}
          />
          Show title header
        </label>
      </div>

      <div class="row wide">
        <label>
          <input
            type="checkbox"
            .checked=${p.showIcons !== false}
            @change=${(e: Event) =>
              this._updatePanel(p.id, {
                showIcons: (e.target as HTMLInputElement).checked ? undefined : false,
              })}
          />
          Show metric icons
        </label>
      </div>

      <div class="row wide">
        <label>
          <input
            type="checkbox"
            .checked=${p.showLabels !== false}
            @change=${(e: Event) =>
              this._updatePanel(p.id, {
                showLabels: (e.target as HTMLInputElement).checked ? undefined : false,
              })}
          />
          Show metric labels
        </label>
      </div>

      ${this._renderColorRow({
        label: "Accent",
        value: p.color,
        swatch: "#00e5ff",
        placeholder: "#00e5ff",
        onLive: (color) => this._updatePanelLive(p.id, { color }),
        onCommit: (color) => this._updatePanel(p.id, { color }),
      })}

      <div class="row">
        <label>Target</label>
        <select
          .value=${p.targetType ?? "floor"}
          @change=${(e: Event) => {
            const tt = (e.target as HTMLSelectElement).value as FloorInfoPanel["targetType"];
            const updates: Partial<FloorInfoPanel> = { targetType: tt, targetId: undefined };
            if (tt === "roof") {
              updates.showIn2D = false;
              updates.showIn3D = true;
            }
            if (tt === "fixed" && !p.anchor) {
              updates.anchor = { x: Math.round(p.x), y: Math.round(p.y) };
            }
            this._updatePanel(p.id, updates);
          }}
        >
          <option value="floor">Floor (Unanchored)</option>
          <option value="area">Area / Room</option>
          <option value="furniture">Furniture</option>
          <option value="roof">Roof</option>
          <option value="fixed">Fixed coordinate</option>
        </select>
      </div>

      ${p.targetType === "fixed"
        ? html`
            <div class="row">
              <label>Anchor X, Y</label>
              <input
                class="num"
                type="number"
                title="Anchor X coordinate"
                .value=${String(p.anchor?.x ?? Math.round(p.x))}
                @change=${(e: Event) => {
                  const input = e.target as HTMLInputElement;
                  const n = Number(input.value);
                  if (input.value !== "" && Number.isFinite(n)) {
                    this._updatePanel(p.id, {
                      anchor: { x: Math.round(n), y: p.anchor?.y ?? Math.round(p.y) },
                    });
                  }
                }}
              />
              <input
                class="num"
                type="number"
                title="Anchor Y coordinate"
                .value=${String(p.anchor?.y ?? Math.round(p.y))}
                @change=${(e: Event) => {
                  const input = e.target as HTMLInputElement;
                  const n = Number(input.value);
                  if (input.value !== "" && Number.isFinite(n)) {
                    this._updatePanel(p.id, {
                      anchor: { x: p.anchor?.x ?? Math.round(p.x), y: Math.round(n) },
                    });
                  }
                }}
              />
            </div>
          `
        : nothing}

      ${p.targetType === "roof"
        ? html`
            <div class="row">
              <label>Roof</label>
              <select
                .value=${p.targetId ?? ""}
                @change=${(e: Event) =>
                  this._updatePanel(p.id, {
                    targetId: (e.target as HTMLSelectElement).value || undefined,
                  })}
              >
                <option value="" ?selected=${!p.targetId}>(None / first roof)</option>
                ${(f.roofs ?? []).map(
                  (r, idx) =>
                    html`<option value=${r.id} ?selected=${p.targetId === r.id}>
                      ${r.id || `Roof ${idx + 1}`} (${r.type})
                    </option>`
                )}
              </select>
            </div>
          `
        : nothing}

      ${p.targetType === "area"
        ? html`
            <div class="row">
              <label>Room</label>
              <select
                .value=${p.targetId ?? ""}
                @change=${(e: Event) =>
                  this._updatePanel(p.id, {
                    targetId: (e.target as HTMLSelectElement).value || undefined,
                  })}
              >
                <option value="" ?selected=${!p.targetId}>(None / nearest)</option>
                ${(f.areas ?? []).map(
                  (a) => html`<option value=${a.id} ?selected=${p.targetId === a.id}>${a.name || a.id}</option>`
                )}
              </select>
            </div>
          `
        : nothing}

      ${p.targetType === "furniture"
        ? html`
            <div class="row">
              <label>Item</label>
              <select
                .value=${p.targetId ?? ""}
                @change=${(e: Event) =>
                  this._updatePanel(p.id, {
                    targetId: (e.target as HTMLSelectElement).value || undefined,
                  })}
              >
                <option value="" ?selected=${!p.targetId}>(None)</option>
                ${f.furniture.map(
                  (fu) =>
                    html`<option value=${fu.id} ?selected=${p.targetId === fu.id}>
                      ${furnitureLabel(fu.type, this._symbols())} (${Math.round(fu.x)}, ${Math.round(fu.y)})
                    </option>`
                )}
              </select>
            </div>
          `
        : nothing}

      <div class="row wide">
        <label>
          <input
            type="checkbox"
            .checked=${p.showLeaderLine !== false}
            @change=${(e: Event) =>
              this._updatePanel(p.id, {
                showLeaderLine: (e.target as HTMLInputElement).checked ? undefined : false,
              })}
          />
          Show connecting leader line to anchor
        </label>
      </div>

      ${p.targetType === "roof"
        ? html`
            <div class="row wide hint">
              Roof panels appear exclusively in the outside 3D house view when the roof is visible.
            </div>
          `
        : html`
            <div class="row wide">
              <label>
                <input
                  type="checkbox"
                  .checked=${p.showIn2D !== false}
                  @change=${(e: Event) =>
                    this._updatePanel(p.id, {
                      showIn2D: (e.target as HTMLInputElement).checked ? undefined : false,
                    })}
                />
                Visible in 2D top-down view
              </label>
            </div>

            <div class="row wide">
              <label>
                <input
                  type="checkbox"
                  .checked=${p.showIn3D !== false}
                  @change=${(e: Event) =>
                    this._updatePanel(p.id, {
                      showIn3D: (e.target as HTMLInputElement).checked ? undefined : false,
                    })}
                />
                Visible in 3D perspective / stacked view
              </label>
            </div>
          `}

      <div class="row wide">
        <label>
          <input
            type="checkbox"
            .checked=${p.showOnlyWhenZoomed === true}
            @change=${(e: Event) =>
              this._updatePanel(p.id, {
                showOnlyWhenZoomed: (e.target as HTMLInputElement).checked ? true : undefined,
              })}
          />
          Only show when room is zoomed into (uncluttered view)
        </label>
      </div>

      <div class="row wide panel-metric-head">
        <label>Metrics</label>
        <button
          @click=${() =>
            commitMetrics([
              ...metrics,
              { entity: "" },
            ])}
        >
          <ha-icon icon="mdi:plus"></ha-icon> Add metric
        </button>
      </div>

      ${metrics.map(
        (m, i) => html`
          <div class="row wide item-reading">
            ${this._renderEntityPicker(
              m.entity ?? "",
              (entity) => patchMetric(i, { entity: entity || undefined })
            )}
            ${this._renderAttributePicker(
              m.entity,
              m.attribute ?? "",
              (attribute) => patchMetric(i, { attribute: attribute || undefined }),
              "Attribute to display"
            )}
            <button
              class="rule-remove"
              aria-label="Remove metric"
              title="Remove metric"
              @click=${() => commitMetrics(metrics.filter((_, j) => j !== i))}
            >
              <ha-icon icon="mdi:close"></ha-icon>
            </button>
          </div>
          <div class="row wide panel-metric-fields">
            <input
              class="panel-metric-field"
              type="text"
              placeholder="Label"
              title="Metric label"
              .value=${m.label ?? ""}
              @change=${(e: Event) =>
                patchMetric(i, { label: (e.target as HTMLInputElement).value || undefined })}
            />
            <input
              class="panel-metric-unit"
              type="text"
              placeholder="Unit"
              title="Unit (e.g. °C, %, W)"
              .value=${m.unit ?? ""}
              @change=${(e: Event) =>
                patchMetric(i, { unit: (e.target as HTMLInputElement).value || undefined })}
            />
            <input
              class="panel-metric-field"
              type="text"
              placeholder="mdi:icon"
              title="Icon override (e.g. mdi:thermometer)"
              .value=${m.icon ?? ""}
              @change=${(e: Event) =>
                patchMetric(i, { icon: (e.target as HTMLInputElement).value || undefined })}
            />
          </div>
        `
      )}
    `;
  }

  /**
   * Editor rows for one of a tracker's two sensor mappings (X or Y). Entity
   * picker is always shown; min / max / invert appear once a sensor entity is
   * set so the panel stays compact while empty.
   */
  private _renderTrackerSensorRows(
    tr: Tracker,
    axis: "xSensor" | "ySensor",
    label: string,
  ): TemplateResult {
    const s = tr[axis];
    return html`
      <div class="row wide">
        <label>${label}</label>
        ${this._renderEntityPicker(
          s?.entity ?? "",
          (v) => {
            if (!v) this._updateTrackerSensor(tr.id, axis, null);
            else this._updateTrackerSensor(tr.id, axis, { entity: v });
          },
          ["sensor", "input_number", "number"]
        )}
      </div>
      ${s
        ? html`<div class="row">
            <label>${label} range</label>
            <input
              class="num"
              type="number"
              step="0.01"
              title="Reading at the near edge"
              .value=${String(s.min)}
              @change=${(e: Event) => {
                const input = e.target as HTMLInputElement;
                const n = Number(input.value);
                // A cleared field must not silently collapse the range to 0.
                if (input.value !== "" && Number.isFinite(n))
                  this._updateTrackerSensor(tr.id, axis, { min: n });
                else input.value = String(s.min);
              }}
            />
            <input
              class="num"
              type="number"
              step="0.01"
              title="Reading at the far edge"
              .value=${String(s.max)}
              @change=${(e: Event) => {
                const input = e.target as HTMLInputElement;
                const n = Number(input.value);
                if (input.value !== "" && Number.isFinite(n))
                  this._updateTrackerSensor(tr.id, axis, { max: n });
                else input.value = String(s.max);
              }}
            />
            <label class="inline-check">
              <input
                type="checkbox"
                .checked=${s.invert ?? false}
                @change=${(e: Event) =>
                  this._updateTrackerSensor(tr.id, axis, {
                    invert: (e.target as HTMLInputElement).checked || undefined,
                  })}
              />
              invert
            </label>
          </div>
          <div class="row wide">
            <label>${label} presence</label>
            ${this._renderEntityPicker(
              s.presence?.entity ?? "",
              (v) =>
                this._updateTrackerSensor(tr.id, axis, {
                  presence: v ? { entity: v, invert: s.presence?.invert } : undefined,
                }),
              ["binary_sensor", "input_boolean", "device_tracker"]
            )}
            ${s.presence
              ? html`<label class="inline-check" title="Treat 'off' as detected">
                  <input
                    type="checkbox"
                    .checked=${s.presence.invert ?? false}
                    @change=${(e: Event) =>
                      this._updateTrackerSensor(tr.id, axis, {
                        presence: {
                          entity: s.presence!.entity,
                          invert: (e.target as HTMLInputElement).checked || undefined,
                        },
                      })}
                  />
                  invert
                </label>`
              : nothing}
          </div>`
        : nothing}
    `;
  }

  // The canvas mirrors the card, so it takes the same --fp-skin-* defaults
  // (issue #122). A skin overrides them on .stage only — the toolbar, panels
  // and forms stay in the Home Assistant theme, which is what makes the canvas
  // read as the plan rather than as more editor chrome.
  static styles = [
    skinTokens,
    css`
    /* generic inline cluster of related controls */
    .group {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    /* vertical rule between toolbar groups */
    .divider {
      align-self: stretch;
      width: 1px;
      min-height: 26px;
      margin: 0 4px;
      background: var(--divider-color, #e0e0e0);
    }
    /* tools rendered as a connected segmented control (one active) */
    .seg {
      display: inline-flex;
    }
    .seg button {
      border-radius: 0;
      border-left-width: 0;
    }
    .seg button:first-child {
      border-left-width: 1px;
      border-top-left-radius: 6px;
      border-bottom-left-radius: 6px;
    }
    .seg button:last-child {
      border-top-right-radius: 6px;
      border-bottom-right-radius: 6px;
    }
    /* contextual second row: options/actions for the current tool or selection */
    .context-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 6px;
      padding: 5px 10px;
      min-height: 36px;
      box-sizing: border-box;
      border: 1px solid var(--divider-color, #e0e0e0);
      border-radius: 6px;
      background: var(--secondary-background-color, #f5f5f5);
    }
    .context-bar .ctx-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--primary-color, #03a9f4);
      padding-right: 8px;
      margin-right: 2px;
      border-right: 1px solid var(--divider-color, #e0e0e0);
    }
    .context-bar .ctx-hint {
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    /* Trace template (editor only). The sheet takes the pointer while the
       template is being moved or calibrated; the marks keep a screen-pixel
       stroke so they stay aimable at any zoom. */
    .ref-floor line {
      stroke: var(--primary-color, #03a9f4);
      stroke-linecap: round;
    }
    .ref-floor line.divider {
      stroke-dasharray: 8 6;
    }
    .trace-sheet {
      fill: transparent;
      pointer-events: all;
    }
    .trace-sheet.move {
      cursor: move;
    }
    .trace-sheet.calibrate {
      cursor: crosshair;
    }
    .trace-mark,
    .trace-measure {
      pointer-events: none;
    }
    .trace-mark circle,
    .trace-mark line,
    .trace-measure {
      fill: none;
      stroke: #e91e63;
      stroke-width: 2px;
      vector-effect: non-scaling-stroke;
    }
    .trace-measure {
      stroke-dasharray: 6 4;
    }
    .trace-mark text {
      fill: #e91e63;
      font-weight: 600;
    }
    .trace-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13px;
    }
    .trace-range {
      flex: 1;
      min-width: 0;
    }
    .trace-actions {
      flex-wrap: wrap;
    }
    .trace-error {
      color: var(--error-color, #db4437);
    }
    .context-bar .ctx-count {
      font-size: 12px;
      color: var(--primary-text-color);
    }
    .context-bar button {
      padding: 4px 10px;
      font-size: 13px;
    }
    /* A label + input pair inline in the context bar (e.g. default Length for
       the Door/Window tools). The <label> wraps both so clicking the text
       focuses the input. */
    .context-bar .ctx-field {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .context-bar .ctx-field input.num {
      width: 60px;
    }
    /* Inline label for a control rendered loose in the context bar (e.g. the
       "Snap" word next to the segmented control). */
    .context-bar .ctx-field-label {
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .context-bar input.num {
      width: 60px;
    }
    /* Thin vertical rule separating the tool-specific contents from the
       always-on Snap control on the right side of the context bar. */
    .ctx-divider {
      flex: 0 0 1px;
      align-self: stretch;
      min-height: 22px;
      margin: 0 4px;
      background: var(--divider-color, #e0e0e0);
    }
    button {
      cursor: pointer;
      border: 1px solid var(--divider-color, #ccc);
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
      border-radius: 6px;
      padding: 6px 10px;
      text-transform: capitalize;
    }
    button.active {
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
      border-color: var(--primary-color, #03a9f4);
    }
    button.danger {
      color: var(--error-color, #db4437);
    }
    button[disabled] {
      opacity: 0.4;
      cursor: not-allowed;
    }
    /* The canvas is focusable so keyboard shortcuts only fire while working in
       the editor; only show the ring for keyboard focus, not pointer clicks. */
    .canvas-wrap:focus {
      outline: none;
    }
    .canvas-wrap:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: -2px;
    }
    .canvas-wrap {
      border: 1px solid var(--divider-color, #ccc);
      border-radius: 8px;
      overflow: auto;
      resize: both;
      /* Size to the canvas's own aspect ratio rather than forcing a fixed
         viewport-relative height. This avoids the empty band above and below
         the grid that used to appear with the default 1000×600 canvas, and
         leaves room for the Element / Project sections below. The user can
         still drag-resize via the corner handle (resize: both). */
      min-height: 200px;
      background: var(--secondary-background-color, #f5f5f5);
      display: flex;
      align-items: flex-start;
      justify-content: flex-start;
    }
    .stage {
      position: relative;
      width: 100%;
      flex: 0 0 auto;
      margin: auto;
      touch-action: none;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    svg.wall,
    svg.door,
    svg.window,
    svg.tracker,
    svg.area,
    svg.roof {
      cursor: crosshair;
    }
    .grid {
      /* Theme text colour at low opacity so the grid stays visible over a
         background image (and on both light and dark themes); non-scaling-stroke
         keeps the lines a crisp ~1px at any canvas size / zoom. Editor-only —
         the live card never draws a grid. */
      stroke: var(--fp-skin-text, var(--primary-text-color, #212121));
      stroke-opacity: 0.25;
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
      /* Purely decorative — must never intercept pointers, or a press that lands
         on a grid line would capture the pointer there and break wall drawing. */
      pointer-events: none;
    }
    /* Scoped to <line> so the rule doesn't accidentally match the <svg>,
       which carries the active-tool class (e.g. "wall") on the canvas. A
       bare ".wall" selector matched the SVG too, and because pointer-events
       is inherited in SVG, setting it to none disabled the entire canvas
       — so no pointerdown reached the wall-draw handler. */
    line.wall {
      stroke: var(--fp-skin-wall, var(--primary-text-color));
      /* Same skin hooks as the card's .wall, so the canvas draws the weight
         and glow the plan will actually have. The glow itself is on
         .fp-wall-neon, outside the doorway mask — see the note there. */
      stroke-width: var(--fp-skin-wall-width, 8);
      /* The wide transparent .wall-hit line beneath handles selection/drag.
         Without this, the visible line (painted on top) swallows clicks on the
         wall body, so you could only grab it just *outside* the body. */
      pointer-events: none;
    }
    /* Neon, matching the card. Must stay on a group *outside* the doorway
       mask: CSS applies filter before mask, so a filter on the wall itself is
       computed from the uncut wall and its halo then survives the cut,
       leaving a fringe that runs through every opening (#203). */
    .fp-wall-neon {
      filter: var(--fp-skin-wall-filter, none);
    }
    /* Thin, as the card draws a railing (issue #182) — see the card's rule. */
    line.wall.railing {
      stroke-width: calc(var(--fp-skin-wall-width, 8) * 0.4);
    }
    line.wall.selected {
      stroke: var(--primary-color, #03a9f4);
    }
    line.wall.draft {
      opacity: 0.5;
      pointer-events: none;
    }
    .fp-door-leaf,
    .fp-leaf-r {
      transform-box: fill-box;
      transition: transform 0.5s ease;
    }
    .fp-door-leaf {
      transform-origin: left center;
    }
    .fp-leaf-r {
      transform-origin: right center;
    }
    .fp-door-leaf rect,
    .fp-leaf-r rect {
      transition: fill 0.5s ease;
    }
    .fp-door-arc {
      transition: stroke-dashoffset 0.5s ease, stroke 0.5s ease;
    }
    /* Roll-up curtain: scaleY must shrink onto the band's own centerline
       (the track), not the SVG origin. */
    .fp-roll-curtain {
      transform-box: fill-box;
      transform-origin: center;
    }
    .wall-hit {
      stroke: transparent;
      stroke-width: 22;
      cursor: move;
    }
    .wall-hit.side-wall-edge.ns,
    .wall.side-wall-edge.ns {
      cursor: ns-resize;
    }
    .wall-hit.side-wall-edge.ew,
    .wall.side-wall-edge.ew {
      cursor: ew-resize;
    }
    .opening-hit {
      cursor: move;
    }
    /* The skylight's grab area — invisible, but painted, which is what makes
       it hit-testable at all: a fill of none would leave the rectangle as empty
       as the floor under it. */
    .skylight-hit,
    .passage-hit {
      fill: transparent;
    }
    .furn-hit {
      cursor: move;
    }
    .furn-hit.card-hidden {
      opacity: 0.35;
    }
    .furn-hit.card-hidden.selected {
      opacity: 0.65;
    }
    .furn-outline {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
      pointer-events: none;
    }
    /* Toolbar icons sit inline with their labels; smaller than content icons. */
    .toolbar ha-icon {
      --mdc-icon-size: 16px;
    }
    .seg button {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    /* === Popovers (floor gear, + Add). The backdrop is a fixed transparent
       layer below the popover that closes it on any outside click. === */
    .pop-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .pop {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      /* Above the inspector's sticky tabs (z-index 50 in
         editor-workspace-styles.ts): in the expanded editor the Add menu
         drops over the docked inspector, and the tabs painted through it. */
      z-index: 60;
      min-width: 220px;
      padding: 8px;
      background: var(--card-background-color, #fff);
      border: 1px solid var(--divider-color, #ccc);
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
    }
    .pop.left {
      left: 0;
      right: auto;
    }
    .pop-backdrop {
      position: fixed;
      inset: 0;
      z-index: 59;
    }
    .pop-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 8px;
    }
    .pop-row label {
      flex: 0 0 60px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .pop-row input,
    .pop-row select {
      flex: 1;
      min-width: 0;
      padding: 4px 6px;
      border-radius: 4px;
      border: 1px solid var(--divider-color, #ccc);
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
    }
    .pop-action {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      justify-content: center;
      font-size: 13px;
    }
    .add-pop {
      min-width: 300px;
    }
    .add-entry {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      border: none;
      background: none;
      padding: 6px 8px;
      border-radius: 6px;
      text-align: left;
      font-size: 13px;
    }
    .add-entry:hover {
      background: var(--secondary-background-color, #f5f5f5);
    }
    /* Search row above the grid (issue #90): the library grows with every
       contributed symbol, so the list has to be findable, not just scrollable. */
    .furn-search {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      padding: 4px 6px;
      border: 1px solid var(--divider-color, #e0e0e0);
      border-radius: 6px;
    }
    .furn-search ha-icon {
      --mdc-icon-size: 16px;
      color: var(--secondary-text-color);
      flex: none;
    }
    .furn-search input {
      flex: 1;
      min-width: 0;
      border: none;
      outline: none;
      background: none;
      font: inherit;
      font-size: 12px;
      color: var(--primary-text-color);
    }
    .add-furn-scroll {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--divider-color, #eee);
      /* 26 built-ins already filled six rows; a community library is unbounded. */
      max-height: 46vh;
      overflow-y: auto;
    }
    .furn-group {
      grid-column: 1 / -1;
      font-size: 10px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--secondary-text-color);
      opacity: 0.8;
      padding: 4px 2px 0;
    }
    .furn-empty {
      grid-column: 1 / -1;
      padding: 10px 2px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .furn-cell {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      border: none;
      background: none;
      padding: 6px 2px;
      border-radius: 6px;
      font-size: 11px;
      color: var(--secondary-text-color);
      text-transform: none;
    }
    .furn-cell:hover {
      background: var(--secondary-background-color, #f5f5f5);
    }
    .furn-cell svg {
      position: static;
      width: 38px;
      height: 30px;
      display: block;
    }
    /* === Canvas chrome: the zoom overlay and first-run hint live on a
       relative wrapper OUTSIDE the scroll container so they don't scroll
       away with the stage. === */
    .canvas-outer {
      position: relative;
    }
    .zoom-overlay {
      position: absolute;
      right: 26px;
      bottom: 12px;
      z-index: 2;
      display: flex;
      gap: 4px;
    }
    .zoom-overlay button {
      display: inline-flex;
      align-items: center;
      padding: 3px 7px;
      font-size: 12px;
      background: var(--card-background-color, #fff);
    }
    .zoom-overlay ha-icon {
      --mdc-icon-size: 15px;
    }
    .zoom-val-btn {
      min-width: 46px;
      justify-content: center;
    }
    .empty-hint {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 16px;
      font-size: 14px;
      line-height: 1.6;
      color: var(--secondary-text-color);
      /* Never block the first wall being drawn straight through the hint. */
      pointer-events: none;
    }
    .floors {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .floors label {
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .floors select,
    .floors .floor-name {
      border: 1px solid var(--divider-color, #ccc);
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
      border-radius: 6px;
      padding: 6px 8px;
    }
    .floors .floor-name {
      width: 90px;
    }
    .marquee {
      fill: var(--primary-color, #03a9f4);
      fill-opacity: 0.1;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 1;
      stroke-dasharray: 4 3;
      pointer-events: none;
    }
    .handle {
      fill: var(--primary-color, #03a9f4);
      stroke: var(--card-background-color, #fff);
      stroke-width: 1.5;
      cursor: grab;
    }
    .area-shared-wall {
      fill: none;
      stroke: var(--secondary-text-color, #666);
      stroke-width: 1;
      stroke-linecap: round;
      stroke-dasharray: 3 4;
      opacity: 0.22;
      pointer-events: none;
      vector-effect: non-scaling-stroke;
    }
    .area-edge-hit {
      stroke: transparent;
      stroke-width: 18;
      cursor: pointer;
      pointer-events: stroke;
    }
    .area-edge-hit.ew,
    .area-edge-handle.ew,
    .area-wall-toggle.ew {
      cursor: ew-resize;
    }
    .area-edge-hit.ns,
    .area-edge-handle.ns,
    .area-wall-toggle.ns {
      cursor: ns-resize;
    }
    .area-edge-hit.modifier-ready.ew,
    .area-edge-hit.modifier-ready.ns,
    .area-edge-handle.modifier-ready.ew,
    .area-edge-handle.modifier-ready.ns,
    .area-edge-hit.modifier-ready,
    .area-edge-handle.modifier-ready {
      cursor: copy;
    }
    .area-edge-handle.side-wall-toggle.ew,
    .area-edge-handle.side-wall-toggle.ns,
    .area-wall-toggle {
      cursor: pointer;
      fill: var(--card-background-color, #fff);
      stroke: var(--fp-skin-wall, var(--primary-text-color));
      stroke-width: 2;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }
    .area-edge-handle.wall,
    .area-wall-toggle.wall {
      fill: var(--fp-skin-wall, var(--primary-text-color));
      stroke: var(--fp-skin-wall, var(--primary-text-color));
    }
    .area-edge-handle.divider,
    .area-wall-toggle.divider {
      fill: var(--card-background-color, #fff);
      stroke-dasharray: 2 2;
    }
    .items {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    /*
     * overlayScale: plan, previewed (issue #192). The same unit the card uses,
     * on the box that plays the same part: the stage carries the canvas ratio,
     * so its width is the plan's own width on screen and --fp-u is one canvas
     * unit. The card reads that width with a container query; the editor
     * measures it (--fp-sw, set by _observeStage) because a container inside
     * the expanded editor can lose its layout (issue #401).
     *
     * Zoom falls out of it rather than needing a term of its own: the stage's
     * width is a percentage of the zoom, so zooming in widens the stage and
     * every canvas-unit measure grows with the drawing — which is the mode.
     *
     * Until the first measurement, --fp-sw falls back to the plan's own width
     * in pixels, so a unit is 1px: exactly what overlayScale fixed draws.
     * overlayMinWidth clamps the unit exactly as the card does.
     */
    .stage.scale-plan .items {
      --fp-u: calc(
        max(var(--fp-sw, calc(var(--fp-plan-w) * 1px)), var(--fp-min-w, 0px)) / var(--fp-plan-w)
      );
    }
    /* Label padding and offsets go to em so they track the text with the plan,
       exactly as the card's own scale-plan rules do. Hairlines stay px on
       purpose there and here: below a pixel they disappear on the small cards
       this mode is for. */
    .stage.scale-plan .ilabel {
      padding: 0.08em 0.33em;
      border-radius: 0.33em;
      top: calc(100% + 0.17em);
      max-width: none;
    }
    .stage.scale-plan .ilabel-left,
    .stage.scale-plan .ilabel-right {
      top: 50%;
    }
    .stage.scale-plan .ilabel-left {
      right: calc(100% + 0.33em);
    }
    .stage.scale-plan .ilabel-right {
      left: calc(100% + 0.33em);
    }
    .stage.scale-plan .ilabel-above {
      top: auto;
      bottom: calc(100% + 0.17em);
    }
    /* Preview of the card's shutter badge. Inherits .items' pointer-events:
       none — the opening underneath stays clickable for selection and drag. */
    .shutter-mark {
      position: absolute;
      /* transform and size are set inline, matching the card. */
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: var(--fp-skin-paper, var(--card-background-color, #fff));
      border: 1px solid var(--fp-skin-wall, var(--primary-text-color, #212121));
      color: var(--fp-skin-wall, var(--primary-text-color, #212121));
      opacity: 0.75;
    }
    .shutter-mark.on {
      color: var(--fp-active, var(--fp-skin-accent, var(--primary-color, #03a9f4)));
      border-color: var(--fp-active, var(--fp-skin-accent, var(--primary-color, #03a9f4)));
      opacity: 1;
    }
    .shutter-mark ha-icon {
      --mdc-icon-size: 15px;
      display: flex;
    }
    /* Grab area = the visible device, matching the card's hit area. A presence
       ripple is mostly empty air, and while the anchor took pointer events for
       all of it, a 110px square sat over the plan: the wall or door underneath
       could not be clicked at all, and neither could a device standing inside
       the ring. The badge and label answer instead — enough to grab and drag,
       and it puts back what was buried. */
    .edit-item {
      position: absolute;
      transform: translate(-50%, -50%);
      pointer-events: none;
      cursor: move;
      display: flex;
      flex-direction: column;
      align-items: center;
      touch-action: none;
    }
    .edit-item .badge,
    .edit-item .ilabel {
      pointer-events: auto;
    }
    .stack-icon,
    .ripple {
      pointer-events: none;
    }
    /* A ripple-only device has no badge to grab, so its centre answers. */
    .edit-item .ripple .dot {
      pointer-events: auto;
      position: relative;
    }
    .edit-item .ripple .dot::after {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      width: ${MIN_TOUCH_TARGET}px;
      height: ${MIN_TOUCH_TARGET}px;
      transform: translate(-50%, -50%);
      border-radius: 50%;
    }
    .badge {
      width: 34px;
      height: 34px;
      border-radius: var(--fp-skin-badge-radius, 50%);
      background: var(--fp-skin-badge-bg, var(--card-background-color, #fff));
      border: var(--fp-skin-badge-border-width, 1.5px) solid
        var(--fp-skin-badge-border, var(--divider-color, #ccc));
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--fp-skin-text, var(--primary-text-color));
      box-shadow: var(--fp-skin-badge-shadow, 0 1px 3px rgba(0, 0, 0, 0.25));
    }
    /* A layer lock must beat category cursors on the SVG hit target and all
       nested hit shapes (for example wall resize edges). Individual locks
       remain selectable so their lock control can still be reached. */
    .layer-locked-cursor,
    .layer-locked-cursor *,
    .layer-locked-cursor *::before,
    .layer-locked-cursor *::after {
      cursor: default !important;
    }
    .item-locked-cursor,
    .item-locked-cursor *,
    .item-locked-cursor *::before,
    .item-locked-cursor *::after {
      cursor: pointer !important;
    }
    /* Mirrors the card's .badge-picture (issue #420). Inert to the pointer so
       dragging the device never starts a native image drag. */
    .badge-picture {
      display: block;
      flex: none;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      object-fit: cover;
      pointer-events: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    /* Mirrors the card's .badge-value (issue #106) — the canvas must show the
       reading exactly as the plan will draw it. */
    .badge-value {
      font-weight: 600;
      line-height: 1;
      letter-spacing: -0.02em;
      white-space: nowrap;
    }
    /* Hidden on the live card right now (issue #55): faded and dashed here so
       it reads as deliberately absent from the card, while staying selectable. */
    .edit-item.card-hidden {
      opacity: 0.4;
    }
    .edit-item.card-hidden .badge {
      border-style: dashed;
    }
    .edit-item.selected .badge {
      border-color: var(--primary-color, #03a9f4);
      border-width: 2.5px;
    }
    .badge.ghost {
      opacity: 0.35;
      border-style: dashed;
    }
    .stack {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .stack-icon {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .ripple {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .ripple .ring {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      border: 2px solid var(--fp-ripple-color);
      opacity: 0;

      /* Keep only the angular slice the ring should travel along */
      -webkit-mask: conic-gradient(
        from calc(var(--fp-ripple-direction) * 1deg - var(--fp-ripple-width) * 1deg / 2),
        #000 0deg,
        #000 calc(var(--fp-ripple-width) * 1deg),
        transparent calc(var(--fp-ripple-width) * 1deg)
      );
      mask: conic-gradient(
        from calc(var(--fp-ripple-direction) * 1deg - var(--fp-ripple-width) * 1deg / 2),
        #000 0deg,
        #000 calc(var(--fp-ripple-width) * 1deg),
        transparent calc(var(--fp-ripple-width) * 1deg)
      );
    }
    .ripple.active .ring {
      animation: fp-ripple 1.8s ease-out infinite;
    }
    .ripple .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--fp-ripple-color);
      opacity: 0.4;
    }
    .ripple.active .dot {
      opacity: 0.9;
    }
    @keyframes fp-ripple {
      0% {
        transform: scale(0.15);
        opacity: 0.7;
      }
      100% {
        transform: scale(1);
        opacity: 0;
      }
    }
    /* === Tracker (editor + card share the same animation classes). The zone
       outline is editor-only and added by renderTracker when editing:true; in
       the live card only the marker / line shows. Movement transitions are
       applied to the marker group's transform so the dot/triangle glides
       between sensor updates rather than jumping. === */
    /* Scoped to <g> so the rule doesn't also match the <svg>, which carries
       the active-tool class (e.g. "tracker") for cursor styling. A bare
       ".tracker" matched the SVG too, and pointer-events is inherited in
       SVG — so toggling the tracker tool silently killed every pointerdown
       on the canvas, breaking drag-to-draw. Same trap as line.wall above. */
    g.tracker {
      pointer-events: none;
    }
    .tracker-zone {
      transition: opacity 0.2s ease;
    }
    /* Dim the zone when a configured presence sensor reports "clear" so the
       editor visibly confirms the marker is being gated off — without this,
       a user toggling the mock presence sensor would just see the triangle
       vanish with no other feedback. */
    .tracker-zone.presence-gated {
      opacity: 0.35;
    }
    .tracker-hit {
      cursor: move;
    }
    .tracker-hit-rect {
      /* Transparent fill turns the entire zone into a pointer target for drag,
         without obscuring the dashed outline drawn by the renderer. */
      fill: transparent;
      pointer-events: all;
    }
    .tracker-outline {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
      pointer-events: none;
    }
    .area-hit,
    .roof-hit {
      cursor: move;
    }
    .roof-shape {
      pointer-events: none;
    }
    /* Dead-space hatching (issue #88): a whole region of the canvas, so it must
       never take a pointer event — it sits over the very walls and doors you
       would click next, and over empty floor you need to be able to drag on. */
    .fp-dead-space {
      pointer-events: none;
    }
    .area-hit-shape {
      /* Transparent fill turns the whole polygon into a pointer target for
         the whole-shape drag, without covering the translucent room fill
         drawn underneath by renderArea. */
      fill: transparent;
      stroke: none;
      pointer-events: all;
    }
    .area-scope-hint {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 6px;
      color: var(--primary-color, #03a9f4);
    }
    .area-scope-hint .link-btn {
      border: none;
      background: none;
      padding: 0 2px;
      font: inherit;
      color: var(--primary-color, #03a9f4);
      text-decoration: underline;
      cursor: pointer;
      flex: 0 0 auto;
    }
    .area-scope-hint ha-icon {
      --mdc-icon-size: 16px;
      flex: 0 0 auto;
    }
    .area-outline {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 2;
      pointer-events: none;
    }
    /* The room currently scoping the selected element's entity picker: a
       breathing tint plus marching-ants border, so "you are working inside
       the Kitchen — that's why the picker is short" reads at a glance. */
    .area-scoping {
      fill: var(--primary-color, #03a9f4);
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 2.5;
      stroke-dasharray: 10 6;
      pointer-events: none;
      animation: fp-area-breathe 2.2s ease-in-out infinite,
        fp-area-ants 1.4s linear infinite;
    }
    @keyframes fp-area-breathe {
      0%,
      100% {
        fill-opacity: 0.1;
      }
      50% {
        fill-opacity: 0.28;
      }
    }
    @keyframes fp-area-ants {
      to {
        stroke-dashoffset: -16;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .area-scoping {
        animation: none;
        fill-opacity: 0.2;
      }
    }
    .area-draft-line {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 2;
      stroke-dasharray: 6 4;
      pointer-events: none;
    }
    .area-draft-hover {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 1.5;
      stroke-dasharray: 3 4;
      opacity: 0.7;
      pointer-events: none;
    }
    .area-draft-point {
      fill: var(--primary-color, #03a9f4);
      stroke: var(--card-background-color, #fff);
      stroke-width: 1.5;
      pointer-events: none;
    }
    .area-draft-start {
      fill: var(--card-background-color, #fff);
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 2;
      pointer-events: none;
    }
    /* Light pools are decoration: they must never intercept a pointer. These
       are filled circles drawn above the areas, so without this they swallow
       pointerdown and areas under a lit lamp cannot be selected (issue #108).
       The blend rules mirror the card's, so the editor previews the same
       picture it will render — overlapping lamps add rather than stack. */
    .fp-glows {
      isolation: isolate;
      pointer-events: none;
    }
    .fp-glow {
      mix-blend-mode: screen;
    }
    /* An LED strip's run (issue #298), drawn as the card draws it. */
    .fp-strip {
      stroke: var(--secondary-text-color, #888);
      stroke-width: 3;
      stroke-linecap: round;
      stroke-dasharray: 2 5;
      opacity: 0.7;
      pointer-events: none;
    }
    .fp-strip.on {
      stroke-dasharray: none;
      opacity: 1;
    }
    /* Radius guide for the selected cast-light device (issue #108). Outline
       only — it shows how far the light reaches without pretending it is on. */
    .glow-guide {
      fill: none;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 1.5;
      stroke-dasharray: 6 5;
      opacity: 0.7;
      pointer-events: none;
    }
    .tracker-draft {
      fill: var(--primary-color, #03a9f4);
      fill-opacity: 0.08;
      stroke: var(--primary-color, #03a9f4);
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
      pointer-events: none;
    }
    .tracker-marker {
      transition: transform 0.4s ease-out;
      transform-box: fill-box;
    }
    .tracker-dot {
      animation: fp-tracker-pulse 1.4s ease-in-out infinite;
      transform-box: fill-box;
      transform-origin: center;
    }
    .tracker-ring {
      animation: fp-tracker-ring 2.2s ease-out infinite;
      opacity: 0;
    }
    .tracker-line {
      transition: transform 0.4s ease-out;
    }
    .tracker-line-stroke {
      opacity: 0.45;
      animation: fp-tracker-pulse 1.6s ease-in-out infinite;
    }
    .tracker-band {
      opacity: 0;
      animation: fp-tracker-band 2.2s ease-out infinite;
    }
    .tracker-placeholder {
      opacity: 0.6;
    }
    @keyframes fp-tracker-pulse {
      0%,
      100% {
        transform: scale(0.9);
        opacity: 0.7;
      }
      50% {
        transform: scale(1.1);
        opacity: 1;
      }
    }
    @keyframes fp-tracker-ring {
      0% {
        r: 0;
        opacity: 0.7;
      }
      100% {
        r: var(--fp-tracker-ring-max, 60px);
        opacity: 0;
      }
    }
    @keyframes fp-tracker-band {
      0% {
        opacity: 0.5;
        stroke-width: 1.5;
      }
      100% {
        opacity: 0;
        stroke-width: 14;
      }
    }
    .edit-text {
      position: absolute;
      pointer-events: auto;
      cursor: move;
      white-space: nowrap;
      font-weight: 500;
      line-height: 1;
      padding: 2px;
      touch-action: none;
    }
    .edit-text.selected {
      outline: 1.5px dashed var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    ha-icon {
      --mdc-icon-size: 22px;
    }
    /* Icon motion while the entity is active (issue #48) — matches the card. */
    ha-icon.anim-spin {
      animation: fp-icon-spin 2s linear infinite;
    }
    ha-icon.anim-pulse,
    .badge-fill.anim-pulse {
      animation: fp-icon-pulse 1.6s ease-in-out infinite;
    }
    @keyframes fp-icon-spin {
      from {
        transform: rotate(0deg);
      }
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes fp-icon-pulse {
      0%,
      100% {
        opacity: 1;
      }
      50% {
        opacity: 0.4;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      ha-icon.anim-spin,
      ha-icon.anim-pulse,
      .badge-fill.anim-pulse {
        animation: none;
      }
    }
    .ilabel {
      /* Out of flow, hanging below the badge: the label must not change the
         element's box, so badges anchor on (x, y) whether or not a label
         renders — icons stay aligned (issue #34) and match the card. */
      position: absolute;
      top: calc(100% + 2px);
      left: 50%;
      transform: translateX(-50%);
      font-size: 11px;
      line-height: 1;
      padding: 1px 4px;
      border-radius: 4px;
      background: var(--fp-skin-badge-bg, var(--card-background-color, #fff));
      color: var(--secondary-text-color);
      white-space: nowrap;
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    /* Label beside the badge (issue #180), mirroring the card's own rule so
       moving it here shows what the card will do rather than only what the
       config now says. */
    .ilabel-left,
    .ilabel-right {
      top: 50%;
      transform: translateY(-50%);
    }
    .ilabel-left {
      left: auto;
      right: calc(100% + 4px);
    }
    .ilabel-right {
      left: calc(100% + 4px);
    }
    .ilabel-above {
      top: auto;
      bottom: calc(100% + 2px);
    }
    /* The card's own label line, drawn as the card draws it (issue #135):
       full-strength ink, and no width clamp — the card has none, and clipping
       is exactly what would make a long label look right here and wrong live.
       The unclamped variant is the one you are checking; the dim fallback
       above stays clamped, being editor chrome rather than a preview. */
    .ilabel.live {
      color: var(--fp-skin-text, var(--primary-text-color));
      max-width: none;
      overflow: visible;
    }
    /* An extra-reading row (issue #180): the entity picker takes the space and
       the attribute box stays narrow beside it, the same proportions the
       state-rule rows use for their condition and colour. */
    .item-reading ha-entity-picker,
    .item-reading input[type="text"]:not(.reading-attr) {
      flex: 1 1 auto;
      min-width: 0;
    }
    .item-reading .reading-attr {
      flex: 0 0 130px;
      min-width: 0;
    }
    /* The visibility toggle belongs to the entity row above it, so it sits
       tight under it and the gap goes after the pair instead. */
    .reading-show {
      margin-top: -4px;
      margin-bottom: 12px;
      padding-left: 4px;
    }
    .reading-show label {
      flex: 0 0 auto;
      font-size: 12px;
      /* Holds the checkbox it wraps, so the pair reads as one control and the
         whole thing is a click target. */
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
    }
    .panel-metric-head {
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .panel-metric-head label {
      font-weight: 600;
    }
    .panel-metric-fields {
      display: flex;
      gap: 4px;
      margin-bottom: 6px;
    }
    .panel-metric-field {
      flex: 1 1 0;
      min-width: 0;
    }
    .panel-metric-unit {
      flex: 0 0 54px;
      min-width: 0;
    }
    /* The panel ("Project" config) and the new element-edit area share the
       same boxed look so the two sections below the canvas read as siblings. */
    .panel,
    .edit-area {
      border: 1px solid var(--divider-color, #ccc);
      border-radius: 8px;
      padding: 10px;
    }
    /* Element header: kind icon + summary + the selection's actions.
       The actions are the fixed part and the summary is the elastic one: a
       device named after a long entity id used to push Duplicate and Delete
       off the panel entirely (issue #163), which is unreachable rather than
       merely ugly. So everything but the title refuses to shrink, and the
       title truncates instead — its full text stays available on hover. */
    .edit-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 10px;
    }
    .edit-head ha-icon {
      --mdc-icon-size: 18px;
      color: var(--secondary-text-color);
      flex: none;
    }
    .edit-head .edit-title {
      font-size: 13px;
      font-weight: 600;
      /* min-width:0 is what lets a flex item shrink below its content. */
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .edit-head .head-spacer {
      /* Grows to push the actions right, but never shrinks the title away
         while there is still slack of its own to give back. */
      flex: 1 1 0;
      min-width: 0;
    }
    .edit-head button {
      display: inline-flex;
      align-items: center;
      padding: 4px 8px;
      flex: none;
    }
    .edit-head button ha-icon {
      --mdc-icon-size: 16px;
      color: inherit;
    }
    /* Lock in place (issue #191). The pressed state has to read at a glance:
       it is the only one of these buttons that describes a state rather than
       performing an action, and "why won't this drag" is the question it
       exists to answer. */
    .edit-head button.on {
      color: var(--primary-color);
    }
    /* Field rows flow into responsive columns so the below-canvas sections
       stay short at HA-dialog width (~700px fits two columns). Rows that
       need the full width (entity pickers, long hints) opt out via .wide. */
    .rows {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      column-gap: 16px;
      align-items: start;
    }
    .rows .row.wide,
    .rows > .hint,
    .rows > p {
      grid-column: 1 / -1;
    }
    /* ha-form packs its own fields tightly; the last one in a group should not
       sit flush against the next group's rule. */
    .cfg-group > *:last-child {
      margin-bottom: 0;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 8px;
    }
    .row label {
      flex: 0 0 90px;
      font-size: 13px;
      color: var(--secondary-text-color);
    }
    .row input[type="text"],
    .row input[type="number"],
    .row select {
      flex: 1;
      min-width: 0;
      padding: 4px 6px;
      border-radius: 4px;
      border: 1px solid var(--divider-color, #ccc);
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
    }
    ha-entity-picker,
    ha-icon-picker,
    ha-combo-box {
      flex: 1;
      min-width: 0;
    }
    .row input.num {
      flex: 0 0 64px;
    }
    /* Paste-a-symbol block (issue #90): a stacked row, since a JSON blob does
       not fit the label-then-control shape the rest of the panel uses. */
    .row.col {
      flex-direction: column;
      align-items: stretch;
    }
    .row.col > label {
      flex: none;
      margin-bottom: 2px;
    }
    .symbol-input {
      width: 100%;
      box-sizing: border-box;
      padding: 6px;
      border-radius: 4px;
      border: 1px solid var(--divider-color, #ccc);
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
      font-family: var(--code-font-family, ui-monospace, monospace);
      font-size: 11px;
      resize: vertical;
    }
    .symbol-list {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 6px;
    }
    .symbol-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border-radius: 10px;
      font-size: 11px;
      background: var(--secondary-background-color, #f2f2f2);
      color: var(--primary-text-color);
    }
    .symbol-chip button.chip-x {
      border: none;
      background: none;
      padding: 0;
      font-size: 11px;
      line-height: 1;
      color: var(--secondary-text-color);
    }
    .symbol-actions button[disabled] {
      opacity: 0.5;
      cursor: default;
    }
    .symbol-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 6px;
      font-size: 12px;
    }
    .symbol-actions a {
      color: var(--secondary-text-color);
    }
    .symbol-error {
      margin-top: 4px;
      font-size: 11px;
      color: var(--error-color, #c62828);
    }
    /* Compact inline checkbox+label used inside a .row that already has its
       primary <label> on the left (e.g. the Tracker sensor "invert" toggle). */
    .row .inline-check {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
    .hint {
      font-size: 13px;
      color: var(--secondary-text-color);
      line-height: 1.5;
    }
    /* The Area name's status line (Linked chip / hint). It sits on its own row
       under the field rather than beside it: the docked inspector is only
       340px wide in full screen, and a chip + hint sharing that row squeezed
       the name box down to a sliver. The empty label keeps it aligned with the
       field above, and -4px claws back the row's own bottom margin so the pair
       still reads as one control. */
    .area-name-status {
      margin-top: -4px;
    }
    /* "Color by state" rules (issues #68, #79, #82). The rules are a list, so
       they read as one group indented under the heading row rather than as
       more loose fields; the rail is what says "these belong together" in a
       340px panel where indentation alone is too expensive. */
    .state-colors {
      margin-bottom: 4px;
    }
    .state-colors label {
      flex: 1 1 auto;
      font-weight: 500;
    }
    .state-color-rule,
    .state-color-add {
      padding-left: 8px;
      border-left: 2px solid var(--divider-color, #ccc);
      margin-bottom: 6px;
    }
    /* The docked inspector is only 340px wide, so a rule's condition and its
       colour cannot share a line without crushing both. Wrap onto two lines
       instead of squeezing — the fullscreen visibility complaint. */
    .row.state-color-rule {
      flex-wrap: wrap;
      row-gap: 4px;
    }
    .rule-note {
      margin: 0 0 6px;
      font-style: italic;
    }
    /* The canvas preview mirrors the card: a resolved state colour paints the
       badge whether or not the entity reads "on". */
    .edit-item .badge.state-colored {
      background: var(--fp-state);
      border-color: var(--fp-state);
      color: var(--fp-ink, var(--text-primary-color, #212121));
    }
    /* An active device, painted exactly as the card paints it (issue #106):
       the device's active colour, else a colour-capable bulb's own, else the
       theme's active yellow — the same fallback chain as .item.on .badge.
       The canvas previewed none of this before, so setting "Active color"
       changed nothing here and a coloured lamp looked plain. Below
       .state-colored, which is the more specific statement. */
    .edit-item .badge.active-colored {
      background: var(--fp-active, var(--fp-skin-active, var(--state-light-active-color, var(--state-active-color, #fdd835))));
      border-color: var(--fp-active, var(--fp-skin-active, var(--state-light-active-color, var(--state-active-color, #fdd835))));
      color: var(--fp-ink, var(--fp-skin-active-ink, var(--text-primary-color, #212121)));
    }
    /* The off colour, previewed as the card paints it (issue #228). Below
       .active-colored and .state-colored in the same order the card uses. */
    .edit-item .badge.inactive-colored {
      background: var(--fp-inactive);
      border-color: var(--fp-inactive);
      color: var(--fp-ink, var(--text-primary-color, #212121));
    }
    /* The floor switcher's drag handle (issue #281). Drawn as the switcher it
       stands for rather than as a generic grip, so what you drag looks like
       what you are placing — and centred on its anchor, which is what makes
       the drop land where the pointer is. */
    .switcher-handle {
      position: absolute;
      /* The overlay it sits in is pointer-events:none so clicks reach the
         canvas underneath; anything in there that is meant to be grabbed has
         to turn them back on for itself. Without this the handle drew
         perfectly and could not be picked up at all. */
      pointer-events: auto;
      transform: translate(-50%, -50%);
      width: max-content;
      cursor: grab;
      touch-action: none;
      z-index: 4;
    }
    /* Only the Select tool moves the switcher, so under a drawing tool the
       handle is just in the way: it sits above the canvas and would swallow a
       wall, door or area gesture started beneath it, since its own pointerdown
       handler ignores every tool but Select. It stays visible, as the footprint
       the card's buttons will cover, and lets the pointer through. */
    .switcher-handle.passive {
      pointer-events: none;
      cursor: default;
    }
    .switcher-handle.dragging {
      cursor: grabbing;
    }
    /* Compact chrome lays the card's buttons across a row rather than down a
       column (issue #152), and the handle has to agree: its whole job is to
       show the footprint the block will have, and a column standing in for a
       row can sit happily in a gap the real thing overflows. Wrapped and
       centred for the same reason the card's is wrapped — eight floors is
       exactly the case a row is worst at. */
    .switcher-handle.floor-switcher.row {
      justify-content: center;
    }
    /* Dimmed until it has been placed, so the canvas does not claim a position
       is stored when none is. Its tooltip says the same thing in words. */
    .switcher-handle.default {
      opacity: 0.55;
    }
    .switcher-handle .sh-btn {
      pointer-events: none;
    }
    .state-color-rule select {
      flex: 0 0 96px;
    }
    /* Higher specificity than the generic .row input rule above, which would
       otherwise stretch a two-digit threshold across half the panel. */
    .row.state-color-rule input.cond {
      flex: 0 0 90px;
    }
    .row.state-color-rule span.cond {
      flex: 0 0 auto;
      font-size: 12px;
      white-space: nowrap;
    }
    /* The color text box gives up width first — the condition and the swatch
       are what you read, and the swatch already shows the colour. */
    .row.state-color-rule input.rule-color-text {
      flex: 1 1 60px;
      min-width: 60px;
    }
    /* The optional icon (issue #106) takes the rule's second line rather than
       competing for the first: the condition and the colour are what you scan,
       and an icon picker needs room for its name to be readable. */
    .row.state-color-rule .rule-icon {
      flex: 1 1 100%;
      min-width: 0;
    }
    /* Named colours (issue #265). The dropdown is the narrowest control in
       the row and never grows: it holds short names, and the swatch beside it
       is what you actually read the colour off. It is absent entirely on a
       plan with no palette, so these rules cost an unpalettised editor
       nothing. */
    .row select.palette-pick {
      flex: 0 1 96px;
      min-width: 0;
    }
    .palette-panel {
      gap: 6px;
    }
    /* The name leads — it is what the dropdowns elsewhere will show — and the
       colour text box gives up width first, exactly as a state rule's does. */
    .row.palette-row input.palette-name {
      flex: 1 1 90px;
      min-width: 60px;
    }
    .row.palette-row input.palette-color {
      flex: 1 1 60px;
      min-width: 60px;
    }
    .palette-row .rule-remove,
    .state-color-rule .rule-remove,
    .state-color-add button {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 1px solid var(--divider-color, #ccc);
      border-radius: 4px;
      background: var(--card-background-color, #fff);
      color: var(--secondary-text-color);
      cursor: pointer;
      padding: 3px 6px;
    }
    .state-color-rule .rule-remove {
      flex: 0 0 auto;
    }
    .state-color-rule .rule-remove ha-icon,
    .state-color-add button ha-icon {
      --mdc-icon-size: 16px;
    }
    .area-name-status label {
      /* Alignment spacer only — nothing to announce. */
      flex: 0 0 90px;
    }
    /* "Linked" badge on the Area name row: the HA-area association is implied
       by the name matching, so it needs to be visible somewhere. */
    .ha-link-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 4px 2px 8px;
      border-radius: 999px;
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;
    }
    .ha-link-chip ha-icon {
      --mdc-icon-size: 14px;
    }
    .ha-link-chip .unlink {
      display: inline-flex;
      align-items: center;
      padding: 0;
      border: none;
      background: none;
      color: inherit;
      cursor: pointer;
      opacity: 0.85;
    }
    .ha-link-chip .unlink:hover {
      opacity: 1;
    }
    .related-elements {
      margin-top: 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .related-label {
      font-size: 12px;
      font-weight: 500;
      color: var(--secondary-text-color);
    }
    .related-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 14px;
      font-size: 12px;
      background: var(--secondary-background-color, #eceff1);
      color: var(--primary-text-color);
      border: 1px solid var(--divider-color, #e0e0e0);
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s;
    }
    .chip-btn:hover {
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
      border-color: var(--primary-color, #03a9f4);
    }
    .chip-btn ha-icon {
      --mdc-icon-size: 16px;
    }
    .visibility-group {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .item-visibility-conditions {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
    }
    .visibility-subtitle {
      font-weight: 500;
      margin-bottom: 8px;
    }
    .visibility-status-row {
      display: flex;
      align-items: center;
    }
    .visibility-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 500;
      line-height: 1;
    }
    .visibility-status-badge ha-icon {
      --mdc-icon-size: 16px;
    }
    .visibility-status-badge.status-neutral {
      background: var(--secondary-background-color, #eceff1);
      color: var(--secondary-text-color, #757575);
      border: 1px solid var(--divider-color, #e0e0e0);
    }
    .visibility-status-badge.status-met {
      background: rgba(76, 175, 80, 0.15);
      color: var(--success-color, #4caf50);
      border: 1px solid rgba(76, 175, 80, 0.3);
    }
    .visibility-status-badge.status-unmet {
      background: rgba(255, 152, 0, 0.15);
      color: var(--warning-color, #ff9800);
      border: 1px solid rgba(255, 152, 0, 0.3);
    }
  `,
    floorSwitcherStyles,
    editorWorkspaceStyles,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "easy-floorplan-card-editor": FloorplanCardEditor;
  }
}
