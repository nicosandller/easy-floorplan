/**
 * 3D navigation (`navigation3d`): one gesture, three dialects.
 *
 * The same physical pinch arrives differently on each engine (see
 * `pintch/platforms.md`):
 *
 * | Source | What the page receives |
 * | --- | --- |
 * | Chromium, Firefox, Safari 15+ | `wheel` with `ctrlKey: true` |
 * | WebKit (Safari, macOS and iOS) | `gesturestart` / `gesturechange` / `gestureend`, with an **absolute** `scale` |
 * | Any touch screen | pointer events, once the element lets the browser keep one-finger scrolling (`touch-action: pan-y`) |
 *
 * This module holds the arithmetic that turns each of those into the single
 * thing the card needs — a factor, a centre in px inside the plan box, and
 * whether the fingers also travelled. It is deliberately free of DOM calls and
 * of card state: `src/plan-gestures.test.ts` runs it in Node, and the card keeps
 * the listeners, the pointer capture and the frame coalescing.
 *
 * Everything here is measured against the plan box and comes out as the
 * `translate(%) scale()` pair `plan-zoom.ts` already speaks. That is what lets
 * the next 3D renderer — a `<canvas>` inside `.plan-zoom` — inherit the zoom,
 * the pan and the rotation with no code of its own: the transform moves the box,
 * not the drawing, so it does not care whether the drawing is SVG.
 *
 * There is no margin and no extra allowance: the clamp is `clampView`'s, so the
 * picture's own edge never comes inside the frame and no band of empty card is
 * ever left behind. The price is that at 1× the range is exactly zero — the
 * whole plan already fills the frame, so there is nothing to drag it into
 * without uncovering it.
 */
import { MAX_PLAN_ZOOM, panBy, wheelZoomFactor, zoomAt } from "./plan-zoom";
import type { AreaZoomTransform } from "./render";

/**
 * How long after a WebKit gesture the wheel is ignored, in ms. macOS Safari 15+
 * can report one trackpad pinch as **both** a `gesturechange` and a ctrl+wheel;
 * whichever arrives second must not apply a second time. A tail rather than a
 * flag because the wheel copy can arrive after `gestureend`.
 */
export const GESTURE_TAIL_MS = 400;

/** A point in screen space, or in the box's own space once the rect is subtracted. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** Distance and midpoint of two points — what a two-finger gesture reports. */
export interface PairSample {
  distance: number;
  x: number;
  y: number;
}

/** Distance and midpoint of two fingers. Mirrors `Math.hypot` on the axis with no rounding. */
export function pairSample(a: ScreenPoint, b: ScreenPoint): PairSample {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    // A zero distance would divide by zero in `pinchFromPoints`; one pixel is
    // below anything a screen can resolve, and keeps the factor finite.
    distance: Math.max(1, Math.hypot(dx, dy)),
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
}

/**
 * A pinch, frozen at the moment it started: the view to apply factors to, where
 * the fingers were, and the box the percentages are measured against.
 *
 * Keeping the *start* and re-deriving every frame is what makes a pinch feel
 * exact: the factor is always relative to one fixed view, so a slow pinch and a
 * fast one end in the same place, and a dropped frame cannot drift.
 */
export interface PinchAnchor {
  view: AreaZoomTransform;
  /** Midpoint of the fingers, px from the box's top-left. */
  x: number;
  y: number;
  /** Finger distance at the start, px. 1 when the source has no distance (WebKit gestures). */
  distance: number;
  boxW: number;
  boxH: number;
}

/** Freeze a touch pinch at its start. */
export function pinchAnchor(
  view: AreaZoomTransform,
  sample: PairSample,
  boxW: number,
  boxH: number
): PinchAnchor {
  return { view, x: sample.x, y: sample.y, distance: Math.max(1, sample.distance), boxW, boxH };
}

/** Freeze a WebKit gesture at its start: it reports a centre and a scale, never a distance. */
export function gestureAnchor(
  view: AreaZoomTransform,
  centre: ScreenPoint,
  boxW: number,
  boxH: number
): PinchAnchor {
  return { view, x: centre.x, y: centre.y, distance: 1, boxW, boxH };
}

/**
 * Clamp a coordinate to a fraction of the box. A pinch that starts on the very
 * edge would otherwise divide a screen point by the box and ask for a fraction
 * outside 0..1, which `zoomAt` accepts but which puts the focal point off the
 * card and makes the zoom look like a jump.
 */
function fraction(v: number, size: number): number {
  if (!(size > 0) || !Number.isFinite(v)) return 0.5;
  return Math.min(1, Math.max(0, v / size));
}

/**
 * The view a pinch asks for: zoom by `factor` about where the fingers started,
 * then move so the plan point under that start point is now under the fingers'
 * current point. Two existing operations, in that order — the zoom is about the
 * start (not the current) point so that the content follows the fingers instead
 * of sliding under them.
 *
 * Both are clamped by `clampView`, so the move stops at the frame's edge like a
 * drag does, and a pinch that only travels at 1× changes nothing.
 */
export function pinchScaled(
  anchor: PinchAnchor,
  factor: number,
  x: number,
  y: number,
  max = MAX_PLAN_ZOOM
): AreaZoomTransform {
  // A pinch whose scale is broken still follows the fingers: losing the zoom is
  // better than freezing the picture under them.
  if (!Number.isFinite(factor) || factor <= 0)
    return panBy(anchor.view, x - anchor.x, y - anchor.y, anchor.boxW, anchor.boxH, max);
  const zoomed = zoomAt(
    anchor.view,
    factor,
    fraction(anchor.x, anchor.boxW),
    fraction(anchor.y, anchor.boxH),
    max
  );
  return panBy(zoomed, x - anchor.x, y - anchor.y, anchor.boxW, anchor.boxH, max);
}

/** The view a two-finger pinch asks for, from the fingers' current positions. */
export function pinchFromPoints(
  anchor: PinchAnchor,
  a: ScreenPoint,
  b: ScreenPoint,
  max = MAX_PLAN_ZOOM
): AreaZoomTransform {
  const now = pairSample(a, b);
  return pinchScaled(anchor, now.distance / anchor.distance, now.x, now.y, max);
}

/** Whether two views are the same, to decide whether an event was consumed. */
export function sameView(a: AreaZoomTransform, b: AreaZoomTransform): boolean {
  return a.scale === b.scale && a.txPercent === b.txPercent && a.tyPercent === b.tyPercent;
}

/**
 * Degrees of turn for a drag as long as the plan box is wide: one horizontal
 * drag across the card turns the house once, which is the scale every 3D
 * viewer uses (the view follows the hand, and a full circle is one card).
 */
export const ORBIT_DEGREES_PER_WIDTH = 360;

/**
 * The turn a horizontal drag asks for, in degrees from `fromDeg`.
 *
 * Dragging right increases the angle, and a positive angle turns the plan
 * clockwise on screen ({@link rotatePlanPoint} maps the top edge to the right
 * at 90°), so the house follows the hand. The result is wrapped into 0..360.
 * A broken box width leaves the angle where it was rather than dividing by
 * zero.
 */
export function orbitAngle(fromDeg: number, dxPx: number, boxW: number): number {
  if (!(boxW > 0) || !Number.isFinite(dxPx) || !Number.isFinite(fromDeg)) return fromDeg;
  const next = fromDeg + (dxPx / boxW) * ORBIT_DEGREES_PER_WIDTH;
  return ((next % 360) + 360) % 360;
}

/** One wheel event, normalised. `x`/`y` are px from the box's top-left. */
export interface WheelSample {
  factor: number;
  x: number;
  y: number;
}

/** The part of a `WheelEvent` this module reads. Narrowed so a test can pass a plain object. */
export interface WheelLike {
  deltaY: number;
  deltaMode?: number;
  ctrlKey?: boolean;
  clientX: number;
  clientY: number;
}

/** The part of a `Rect` this module reads. */
export interface BoxLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A wheel event as a zoom, or `null` when it is not one.
 *
 * `plain` says whether an unmodified wheel may zoom: true only in the 3D view
 * with `navigation3d`. A plain wheel outside that is the dashboard's scroll and
 * must stay untouched, which is the whole reason this test is explicit rather
 * than "any wheel is a zoom".
 */
export function wheelSample(ev: WheelLike, box: BoxLike, plain: boolean): WheelSample | null {
  if (ev.ctrlKey !== true && !plain) return null;
  if (!(box.width > 0 && box.height > 0)) return null;
  const factor = wheelZoomFactor(ev.deltaY, ev.deltaMode ?? 0);
  // A factor of exactly 1 changes nothing; reporting it as a zoom would let the
  // card swallow a scroll it cannot act on.
  if (!Number.isFinite(factor) || factor === 1) return null;
  return { factor, x: ev.clientX - box.left, y: ev.clientY - box.top };
}

/** The part of WebKit's `GestureEvent` this module reads. Not in older `lib.dom` typings. */
export interface GestureLike {
  scale: number;
  clientX: number;
  clientY: number;
}

/**
 * A WebKit `gesturechange` as a zoom factor plus a centre. `scale` is absolute
 * from the start of the gesture (1 at the start), which is why it is the factor
 * itself and not a delta — feeding it to `pinchScaled` is correct by
 * construction, while treating it as a delta is the classic double-zoom bug.
 */
export function gestureSample(ev: GestureLike, box: BoxLike): WheelSample | null {
  if (!Number.isFinite(ev.scale) || ev.scale <= 0) return null;
  if (!(box.width > 0 && box.height > 0)) return null;
  return { factor: ev.scale, x: ev.clientX - box.left, y: ev.clientY - box.top };
}

/**
 * The live touch points of a pinch.
 *
 * A plain map with the one question this feature asks: "have we just become a
 * pair?" Everything else — capture, the frame write, committing on release —
 * stays in the card, because it touches card state. Kept here so the ordering
 * rules (second finger starts, a third finger does not restart, one finger left
 * can carry on) are testable without a DOM.
 */
export class PointerPair {
  private readonly points = new Map<number, ScreenPoint>();

  public get size(): number {
    return this.points.size;
  }

  /** Ids in insertion order: the first two are the pair, the rest are ignored. */
  public get ids(): number[] {
    return [...this.points.keys()];
  }

  public has(id: number): boolean {
    return this.points.has(id);
  }

  public point(id: number): ScreenPoint | undefined {
    return this.points.get(id);
  }

  /** Track a finger. Returns true when this was the second one, which starts a pinch. */
  public add(id: number, p: ScreenPoint): boolean {
    this.points.set(id, p);
    return this.points.size === 2;
  }

  public move(id: number, p: ScreenPoint): boolean {
    if (!this.points.has(id)) return false;
    this.points.set(id, p);
    return true;
  }

  public remove(id: number): void {
    this.points.delete(id);
  }

  public clear(): void {
    this.points.clear();
  }

  /** The first two fingers, or nothing while there are fewer than two. */
  public get pair(): [ScreenPoint, ScreenPoint] | undefined {
    const all = [...this.points.values()];
    return all.length >= 2 ? [all[0], all[1]] : undefined;
  }
}
