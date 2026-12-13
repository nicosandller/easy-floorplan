/**
 * Rendered light layers over a floor image (Floor.lightLayers).
 *
 * A plan rendered from a 3D model can carry its light as separate pictures:
 * one per lamp, a few for the sun from different directions, one for the
 * diffuse sky. Each holds only light (black elsewhere) and is added on top of
 * the floor image, so the card composes the room's light live — a lamp at 40 %
 * shows at 40 %, a colour bulb tints its own pool, and the sun swings from the
 * morning picture to the afternoon one — while the shadows, doorways and walls
 * stay exactly as the renderer traced them. Nothing here does geometry; that
 * is the point: the light was already solved offline.
 *
 * Pure functions only, so the node suite covers them; the card draws the
 * result (floorplan-card.ts, right after the floor image).
 */
import type { Floor, FloorLightLayer, FloorOverlay, FloorplanCardConfig, RenderHass } from "./types";
import { cloudCover, liveSunAttribute, MOON_STRENGTH, moonlightOf, sunBearingOf, sunlightStrengthOf, sunThroughCloud } from "./render";

/** What the card paints for one layer: the picture and its RGB gain. */
export interface LightLayerPaint {
  href: string;
  /** Per-channel gain, 0 upward (above 1 brightens). All 0 is never returned. */
  gain: [number, number, number];
}

/** Below this a layer is not drawn at all (saves a composite per frame). */
const MIN_GAIN = 0.004;

/** Smallest angle between two compass bearings, 0..180. */
export function bearingGap(a: number, b: number): number {
  const d = (((a - b) % 360) + 540) % 360 - 180;
  return Math.abs(d);
}

/**
 * How much each sun picture contributes for the sun at `bearing`.
 *
 * The two pictures either side of the real bearing share the weight linearly,
 * so the light slides from one to the next through the day instead of
 * jumping. Past the last picture (the night side of the circle, or a plan
 * with a single sun picture) the nearest one takes all of it: the sun's
 * height fades it out there anyway. Returned in the order given.
 */
export function sunLayerWeights(bearings: readonly number[], bearing: number): number[] {
  const n = bearings.length;
  if (n === 0) return [];
  if (n === 1) return [1];
  const order = bearings.map((b, i) => ({ b: ((b % 360) + 360) % 360, i })).sort((p, q) => p.b - q.b);
  const sb = ((bearing % 360) + 360) % 360;
  const w = new Array<number>(n).fill(0);
  // The largest gap between neighbours is the side no picture covers; the
  // sun there belongs wholly to the nearer edge.
  let gapAfter = n - 1;
  let gapSize = -1;
  for (let k = 0; k < n; k++) {
    const a = order[k].b;
    const b = order[(k + 1) % n].b;
    const size = (((b - a) % 360) + 360) % 360 || 360;
    if (size > gapSize) { gapSize = size; gapAfter = k; }
  }
  for (let k = 0; k < n; k++) {
    if (k === gapAfter) continue;
    const a = order[k].b;
    const b = order[(k + 1) % n].b;
    const span = (((b - a) % 360) + 360) % 360;
    const off = (((sb - a) % 360) + 360) % 360;
    if (off <= span) {
      const t = span === 0 ? 0 : off / span;
      w[order[k].i] = 1 - t;
      w[order[(k + 1) % n].i] = t;
      return w;
    }
  }
  const lo = order[(gapAfter + 1) % n];
  const hi = order[gapAfter];
  w[(bearingGap(sb, lo.b) <= bearingGap(sb, hi.b) ? lo : hi).i] = 1;
  return w;
}

function intensityOf(layer: FloorLightLayer): number {
  const k = Number(layer.intensity);
  return Number.isFinite(k) && k > 0 ? k : 1;
}

/** An entity layer's gain: off draws nothing; on scales by brightness and colour. */
export function entityLayerGain(
  layer: FloorLightLayer,
  hass: Pick<RenderHass, "states"> | undefined,
): [number, number, number] | undefined {
  if (!layer.entity) return undefined;
  const st = hass?.states[layer.entity];
  if (!st) return undefined;
  if (Array.isArray(layer.range) && layer.range.length === 2) {
    // A number drives it (a lux sensor in a room whose lamps are not smart):
    // nothing at or below range[0], full at range[1], linear between.
    const [lo, hi] = layer.range.map(Number);
    const v = Number(st.state);
    if (!Number.isFinite(v) || !Number.isFinite(lo) || !Number.isFinite(hi) || hi === lo) return undefined;
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    if (!(t > 0)) return undefined;
    const k = t * intensityOf(layer);
    return [k, k, k];
  }
  if (layer.state !== undefined) {
    // A state other than on (moonlight while sun.sun is below_horizon, a
    // garland while a season helper reads "christmas"): a plain switch at the
    // layer's intensity, no brightness or colour.
    const want = Array.isArray(layer.state) ? layer.state : [layer.state];
    if (!want.map((w) => String(w)).includes(st.state)) return undefined;
    const k = intensityOf(layer);
    return [k, k, k];
  }
  if (st.state !== "on") return undefined;
  const a = (st.attributes ?? {}) as { brightness?: unknown; rgb_color?: unknown };
  const bri = liveSunAttribute(a.brightness);
  const level = bri === undefined ? 1 : Math.max(0, Math.min(255, bri)) / 255;
  let rgb: [number, number, number] = [1, 1, 1];
  if (layer.tint !== false && Array.isArray(a.rgb_color) && a.rgb_color.length === 3) {
    const c = a.rgb_color.map((v) => Number(v));
    if (c.every((v) => Number.isFinite(v))) {
      // Normalised to the brightest channel: the colour says which hue, the
      // brightness attribute says how much — HA reports a dimmed red bulb as
      // rgb (255, 0, 0) plus a low brightness, not as a dark red.
      const m = Math.max(...c, 1);
      rgb = [c[0] / m, c[1] / m, c[2] / m];
    }
  }
  const k = level * intensityOf(layer);
  return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
}

/** The layers to paint for this floor right now, bottom to top as configured. */
export function lightLayerPaints(
  floor: Pick<Floor, "lightLayers">,
  cfg: Pick<FloorplanCardConfig, "sunBearing" | "cloudCoverEntity" | "north">,
  hass: Pick<RenderHass, "states"> | undefined,
  /** For `sun: "moon"`: the moment drawn (ms, replay-aware) and the instance's location. */
  sky?: { time?: number; location?: { latitude?: unknown; longitude?: unknown } },
): LightLayerPaint[] {
  const layers = (floor.lightLayers ?? []).filter((l) => l && typeof l.image === "string" && l.image);
  if (!layers.length) return [];
  const sun = hass?.states["sun.sun"]?.attributes as { azimuth?: unknown; elevation?: unknown } | undefined;
  const strength = sunlightStrengthOf(cfg, sun?.elevation);
  const direct = sunThroughCloud(cfg, cloudCover(cfg.cloudCoverEntity, hass));
  const sunIdx = layers.map((l, i) => (typeof l.sun === "number" && Number.isFinite(l.sun) ? i : -1)).filter((i) => i >= 0);
  const weights = sunLayerWeights(sunIdx.map((i) => layers[i].sun as number), sunBearingOf(cfg, sun?.azimuth));
  const sunWeight = new Map(sunIdx.map((i, k) => [i, weights[k]]));
  // The moon's share (0..1): above the horizon, how full, how dark, how
  // clear — the card's own moonlight maths (render.ts), without its strength
  // cap, since the picture already holds a full moon's light.
  let moonShare: number | undefined;
  const moonShareOf = (): number => {
    if (moonShare === undefined) {
      const m = moonlightOf({ north: cfg.north }, sky?.time ?? Date.now(), sky?.location, sun?.elevation,
        cloudCover(cfg.cloudCoverEntity, hass));
      moonShare = m ? m.strength / MOON_STRENGTH : 0;
    }
    return moonShare;
  };
  const out: LightLayerPaint[] = [];
  layers.forEach((l, i) => {
    let gain: [number, number, number] | undefined;
    if (l.entity) gain = entityLayerGain(l, hass);
    else if (l.sun === "moon") {
      const k = moonShareOf() * intensityOf(l);
      gain = [k, k, k];
    } else if (l.sun === "sky") {
      const k = strength * intensityOf(l);
      gain = [k, k, k];
    } else if (sunWeight.has(i)) {
      const k = strength * direct * (sunWeight.get(i) ?? 0) * intensityOf(l);
      gain = [k, k, k];
    } else if (l.sun === undefined) {
      // Neither lamp nor sun: always on at its intensity — a faint fill so a
      // windowless room is never pure black.
      const k = intensityOf(l);
      gain = [k, k, k];
    }
    if (gain && Math.max(...gain) >= MIN_GAIN) out.push({ href: l.image, gain });
  });
  return out;
}

/** Whether an overlay shows right now: its entity is in one of its states (default `on`); no entity = always. */
export function overlayShown(o: FloorOverlay, hass: Pick<RenderHass, "states"> | undefined): boolean {
  if (!o || typeof o.image !== "string" || !o.image) return false;
  if (!o.entity) return true;
  const st = hass?.states[o.entity]?.state;
  if (st === undefined) return false;
  const want = o.state === undefined ? ["on"] : Array.isArray(o.state) ? o.state : [o.state];
  return want.map((w) => String(w)).includes(st);
}

/** What the card draws for one overlay: the cut-out, whether it shows now, and the light on it. */
export interface OverlayPaint {
  href: string;
  /** Its entity is in the state: drawn at full opacity. Hidden ones stay in the page at 0, so they can fade. */
  shown: boolean;
  paints: LightLayerPaint[];
}

/** Every overlay of this floor, bottom to top as configured, with whether it shows right now. */
export function overlayPaints(
  floor: Pick<Floor, "overlays">,
  cfg: Pick<FloorplanCardConfig, "sunBearing" | "cloudCoverEntity" | "north">,
  hass: Pick<RenderHass, "states"> | undefined,
  sky?: { time?: number; location?: { latitude?: unknown; longitude?: unknown } },
): OverlayPaint[] {
  const out: OverlayPaint[] = [];
  for (const o of floor.overlays ?? []) {
    if (!o || typeof o.image !== "string" || !o.image) continue;
    out.push({ href: o.image, shown: overlayShown(o, hass), paints: lightLayerPaints({ lightLayers: o.lightLayers }, cfg, hass, sky) });
  }
  return out;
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

/** SVG colour matrix multiplying each channel by its gain. */
export function gainMatrix(g: readonly [number, number, number]): string {
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  return `${f(g[0])} 0 0 0 0  0 ${f(g[1])} 0 0 0  0 0 ${f(g[2])} 0 0  0 0 0 1 0`;
}
