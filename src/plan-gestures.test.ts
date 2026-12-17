import { describe, expect, it } from "vitest";
import {
  gestureSample,
  GESTURE_TAIL_MS,
  gestureAnchor,
  ORBIT_DEGREES_PER_WIDTH,
  orbitAngle,
  pairSample,
  pinchAnchor,
  pinchFromPoints,
  pinchScaled,
  PointerPair,
  sameView,
  wheelSample,
} from "./plan-gestures";
import { MAX_PLAN_ZOOM, ZOOM_STEP } from "./plan-zoom";
import { IDENTITY_ZOOM, type AreaZoomTransform } from "./render";

/** The plan point (percent of the plan) shown at fraction f of the box. */
const under = (t: number, scale: number, f: number) => (f * 100 - t) / scale;
const box = { left: 0, top: 0, width: 400, height: 300 };

/** Both fingers 100px apart across the centre of the box. */
const fingers = () => ({ a: { x: 150, y: 150 }, b: { x: 250, y: 150 } });

/** A view already zoomed to 2x about the centre, the only place a pan can go. */
const ZOOMED_2X: AreaZoomTransform = { scale: 2, txPercent: -50, tyPercent: -50 };

describe("pairSample", () => {
  it("reports the distance and the midpoint", () => {
    const s = pairSample({ x: 100, y: 100 }, { x: 200, y: 200 });
    expect(s.distance).toBeCloseTo(Math.hypot(100, 100));
    expect(s.x).toBe(150);
    expect(s.y).toBe(150);
  });

  it("never reports a zero distance, so the factor stays finite", () => {
    expect(pairSample({ x: 10, y: 10 }, { x: 10, y: 10 }).distance).toBe(1);
  });
});

describe("the gesture tail", () => {
  it("is longer than a wheel event can trail", () => {
    expect(GESTURE_TAIL_MS).toBeGreaterThanOrEqual(150);
  });
});

describe("pinchScaled", () => {
  /** A pinch started at 100px spread, centred on the box's middle. */
  const { a, b } = fingers();
  const anchor = pinchAnchor(IDENTITY_ZOOM, pairSample(a, b), box.width, box.height);

  it("doubles the spread and doubles the zoom, about the same point", () => {
    const v = pinchScaled(anchor, 2, anchor.x, anchor.y);
    expect(v.scale).toBe(2);
    // The centre of the box stays the centre of the box.
    expect(under(v.txPercent, v.scale, 0.5)).toBeCloseTo(50);
    expect(under(v.tyPercent, v.scale, 0.5)).toBeCloseTo(50);
  });

  it("zooms and moves at once, keeping the point between the fingers under them", () => {
    // The invariant, not the arithmetic: whatever the fingers do, the plan
    // point that was between them is between them now. That is the whole
    // promise of a pinch, and it is what a wrong focal point breaks.
    const v = pinchScaled(anchor, 1.5, anchor.x + 20, anchor.y - 15);
    expect(v.scale).toBe(1.5);
    expect(under(v.txPercent, v.scale, (anchor.x + 20) / box.width)).toBeCloseTo(50);
    expect(under(v.tyPercent, v.scale, (anchor.y - 15) / box.height)).toBeCloseTo(50);
  });

  it("holds the point between the fingers still when they only spread", () => {
    // Start off-centre, so a wrong focal point would show.
    const off = pinchAnchor(IDENTITY_ZOOM, { distance: 100, x: 100, y: 60 }, box.width, box.height);
    const v = pinchScaled(off, 2, 100, 60);
    expect(under(v.txPercent, v.scale, 100 / box.width)).toBeCloseTo(under(0, 1, 100 / box.width));
    expect(under(v.tyPercent, v.scale, 60 / box.height)).toBeCloseTo(under(0, 1, 60 / box.height));
  });

  it("stops at the ceiling, whatever the fingers do", () => {
    let v: AreaZoomTransform = IDENTITY_ZOOM;
    let at = anchor;
    for (let i = 0; i < 10; i++) {
      v = pinchScaled(at, 2, at.x, at.y);
      at = pinchAnchor(v, { distance: 1, x: at.x, y: at.y }, box.width, box.height);
    }
    expect(v.scale).toBe(MAX_PLAN_ZOOM);
  });

  it("keeps a broken factor as a plain move rather than a jump", () => {
    const at = pinchAnchor(ZOOMED_2X, pairSample(a, b), box.width, box.height);
    const v = pinchScaled(at, NaN, at.x + 40, at.y);
    expect(v.scale).toBe(2);
    // 40px of a 400px box, from a view already dragged to -50%.
    expect(v.txPercent).toBeCloseTo(-40);
  });

  it("cannot move a 1x view: the whole plan already fills the frame", () => {
    // The clamp is `clampView`'s, so the picture's edge never comes inside the
    // frame. At 1x that leaves no room at all, which is the point.
    const v = pinchScaled(anchor, 1, anchor.x + 40, anchor.y + 20);
    expect(v).toEqual(IDENTITY_ZOOM);
  });
});

describe("pinchFromPoints", () => {
  const anchor = pinchAnchor(IDENTITY_ZOOM, { distance: 100, x: 200, y: 150 }, box.width, box.height);

  it("takes the factor from the spread and the centre from the midpoint", () => {
    // Spread 100px → 160px (factor 1.6); midpoint still the box's centre.
    const v = pinchFromPoints(anchor, { x: 120, y: 150 }, { x: 280, y: 150 });
    expect(v.scale).toBeCloseTo(1.6);
    expect(under(v.txPercent, v.scale, 0.5)).toBeCloseTo(50);
  });

  it("is a move, not a zoom, when the fingers keep their distance", () => {
    const at = pinchAnchor(ZOOMED_2X, { distance: 100, x: 200, y: 150 }, box.width, box.height);
    const v = pinchFromPoints(at, { x: 150, y: 170 }, { x: 250, y: 170 });
    expect(v.scale).toBe(2);
    // 20px down on a 300px box is 6.67% of the plan, from -50%.
    expect(v.tyPercent).toBeCloseTo(-50 + (20 / 300) * 100);
  });

  it("does not move a 1x view, whatever the fingers do", () => {
    const v = pinchFromPoints(anchor, { x: 150, y: 90 }, { x: 250, y: 90 });
    expect(v).toEqual(IDENTITY_ZOOM);
  });
});

describe("gestureAnchor / gestureSample", () => {
  const anchor = gestureAnchor(IDENTITY_ZOOM, { x: 200, y: 150 }, box.width, box.height);

  it("reads WebKit's absolute scale as the factor itself", () => {
    const s = gestureSample({ scale: 1.8, clientX: 200, clientY: 150 }, box);
    expect(s?.factor).toBe(1.8);
    expect(s?.x).toBe(200);
    expect(pinchScaled(anchor, s!.factor, s!.x, s!.y).scale).toBeCloseTo(1.8);
  });

  it("rejects a scale that is not a scale", () => {
    expect(gestureSample({ scale: 0, clientX: 0, clientY: 0 }, box)).toBeNull();
    expect(gestureSample({ scale: NaN, clientX: 0, clientY: 0 }, box)).toBeNull();
  });

  it("measures the centre from the box, not the viewport", () => {
    const moved = { left: 120, top: 40, width: 400, height: 300 };
    const s = gestureSample({ scale: 1.2, clientX: 320, clientY: 190 }, moved);
    expect(s).toEqual({ factor: 1.2, x: 200, y: 150 });
  });
});

describe("wheelSample", () => {
  const at = { deltaY: -100, clientX: 100, clientY: 50 };

  it("ignores a plain wheel unless the caller allows one", () => {
    expect(wheelSample(at, box, false)).toBeNull();
    expect(wheelSample({ ...at, ctrlKey: true }, box, false)?.factor).toBeGreaterThan(1);
  });

  it("allows a plain wheel in the 3D view", () => {
    const s = wheelSample(at, box, true);
    expect(s?.factor).toBeGreaterThan(1);
    expect(s).toEqual({ factor: s!.factor, x: 100, y: 50 });
  });

  it("caps one event at one button step", () => {
    expect(wheelSample({ ...at, deltaY: -10_000 }, box, true)?.factor).toBe(ZOOM_STEP);
  });

  it("says nothing when the wheel changes nothing", () => {
    expect(wheelSample({ ...at, deltaY: 0 }, box, true)).toBeNull();
    expect(wheelSample(at, { ...box, width: 0 }, true)).toBeNull();
  });
});

describe("PointerPair", () => {
  it("starts a pinch exactly when the second finger arrives", () => {
    const p = new PointerPair();
    expect(p.add(1, { x: 0, y: 0 })).toBe(false);
    expect(p.add(2, { x: 10, y: 0 })).toBe(true);
    expect(p.size).toBe(2);
    expect(p.pair).toBeDefined();
  });

  it("does not restart when a third finger lands", () => {
    const p = new PointerPair();
    p.add(1, { x: 0, y: 0 });
    p.add(2, { x: 10, y: 0 });
    expect(p.add(3, { x: 20, y: 0 })).toBe(false);
    expect(p.pair).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
  });

  it("keeps the fingers in the order they landed, so the pair does not swap mid-gesture", () => {
    const p = new PointerPair();
    p.add(7, { x: 0, y: 0 });
    p.add(9, { x: 10, y: 0 });
    p.move(9, { x: 30, y: 0 });
    expect(p.pair?.[0]).toEqual({ x: 0, y: 0 });
    expect(p.pair?.[1]).toEqual({ x: 30, y: 0 });
    expect(p.ids).toEqual([7, 9]);
  });

  it("reports the finger still down when one lifts, so the drag can carry on", () => {
    const p = new PointerPair();
    p.add(1, { x: 0, y: 0 });
    p.add(2, { x: 10, y: 0 });
    p.remove(2);
    expect(p.size).toBe(1);
    expect(p.ids).toEqual([1]);
    expect(p.point(1)).toEqual({ x: 0, y: 0 });
    expect(p.add(3, { x: 20, y: 0 })).toBe(true);
    p.clear();
    expect(p.pair).toBeUndefined();
  });

  it("ignores a move from a finger it does not track", () => {
    const p = new PointerPair();
    p.add(1, { x: 0, y: 0 });
    expect(p.move(2, { x: 5, y: 5 })).toBe(false);
  });
});

describe("sameView", () => {
  it("is exact, because it decides whether an event was consumed", () => {
    expect(sameView(IDENTITY_ZOOM, { scale: 1, txPercent: 0, tyPercent: 0 })).toBe(true);
    expect(sameView(IDENTITY_ZOOM, { scale: 1, txPercent: 0.0001, tyPercent: 0 })).toBe(false);
  });
});

describe("orbitAngle", () => {
  it("is zero without movement, a quarter turn for a quarter of the box, and a full turn across it", () => {
    expect(orbitAngle(0, 0, 400)).toBe(0);
    expect(orbitAngle(0, 100, 400)).toBe(90);
    expect(orbitAngle(0, 200, 400)).toBe(180);
    expect(orbitAngle(0, 400, 400)).toBe(0);
    expect(ORBIT_DEGREES_PER_WIDTH).toBe(360);
  });

  it("turns clockwise when dragged right, and the other way when dragged left", () => {
    expect(orbitAngle(0, 50, 400)).toBe(45);
    expect(orbitAngle(0, -50, 400)).toBe(315);
    // Positive angle = clockwise on screen (see rotatePlanPoint at 90°).
    expect(orbitAngle(90, 50, 400)).toBe(135);
  });

  it("wraps into 0..360 from any starting angle", () => {
    expect(orbitAngle(350, 50, 400)).toBe(35);
    expect(orbitAngle(-10, 0, 400)).toBe(350);
    expect(orbitAngle(720 + 10, -50, 400)).toBe(325);
  });

  it("keeps the angle where it was when the box or the drag is unusable", () => {
    expect(orbitAngle(37, 50, 0)).toBe(37);
    expect(orbitAngle(37, Number.NaN, 400)).toBe(37);
    expect(orbitAngle(Number.NaN, 50, 400)).toBeNaN();
  });
});
