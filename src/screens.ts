/**
 * Screens (Floor.screens): a media player's picture (a Fire TV / Android TV
 * screen capture, album art, a camera snapshot) drawn onto a TV in the plan,
 * mapped onto the screen's parallelogram. On a plan rendered with an
 * orthographic camera every flat rectangle in the scene is a parallelogram on
 * the canvas, so three corners fix the mapping exactly.
 *
 * Pure functions only; the card draws the result.
 */
import type { Floor, FloorScreen, RenderHass } from "./types";

/** States in which a screen shows nothing (the TV is off or unknown). */
const DARK = new Set(["off", "standby", "unavailable", "unknown", ""]);

export interface ScreenPaint {
  href: string;
  /** Draw it even if the picture is entirely black. */
  showBlank: boolean;
  /** SVG matrix(a b c d e f) mapping the unit square onto the screen. */
  matrix: string;
  opacity: number;
}

/** Whether a screen shows right now: its entity is in one of `states`, or by default not off/standby/unavailable. */
export function screenShown(s: FloorScreen, state: string | undefined): boolean {
  if (state === undefined) return false;
  if (Array.isArray(s.states) && s.states.length) return s.states.map(String).includes(state);
  return !DARK.has(state);
}

/** The unit square onto the parallelogram top-left / top-right / bottom-left. */
export function screenMatrix(c: FloorScreen["corners"]): string | undefined {
  const pts = [c?.tl, c?.tr, c?.bl];
  if (!pts.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return undefined;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  const [tl, tr, bl] = pts as { x: number; y: number }[];
  return `matrix(${r(tr.x - tl.x)} ${r(tr.y - tl.y)} ${r(bl.x - tl.x)} ${r(bl.y - tl.y)} ${r(tl.x)} ${r(tl.y)})`;
}

/** How the card resolves a screen: where the URL helper comes from, and whether History Replay is on. */
export interface ScreenContext {
  /** Makes a relative `entity_picture` absolute (the live `hass.hassUrl`). */
  hassUrl?: (path: string) => string;
  /**
   * History Replay is on. A player's picture is not part of its history (the
   * `entity_picture` URL always serves the current frame), so during replay
   * no picture is drawn rather than live content passing as the past.
   */
  replay?: boolean;
}

/** The screens to draw on this floor right now. `hass` is the replay-aware render state. */
export function screenPaints(
  floor: Pick<Floor, "screens">,
  hass: Pick<RenderHass, "states"> | undefined,
  ctx: ScreenContext = {},
): ScreenPaint[] {
  const out: ScreenPaint[] = [];
  if (ctx.replay) return out;
  for (const s of floor.screens ?? []) {
    if (!s?.entity) continue;
    const st = hass?.states[s.entity];
    if (!screenShown(s, st?.state)) continue;
    const pic = (st?.attributes as { entity_picture?: unknown } | undefined)?.entity_picture;
    if (typeof pic !== "string" || !pic) continue;
    const matrix = screenMatrix(s.corners);
    if (!matrix) continue;
    // entity_picture is a path on the Home Assistant server (with its own
    // access token); hassUrl makes it absolute where the frontend is elsewhere.
    const href = pic.startsWith("/") && ctx.hassUrl ? ctx.hassUrl(pic) : pic;
    const o = Number(s.opacity);
    out.push({ href, showBlank: s.showBlank === true, matrix, opacity: Number.isFinite(o) && o >= 0 && o <= 1 ? o : 1 });
  }
  return out;
}
