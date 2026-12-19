import type { AreaPoint, Furniture } from "./types";
import { pointInPolygon } from "./render";
export const areaTolerance = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
function distance(p: AreaPoint, a: AreaPoint, b: AreaPoint): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
export function nearRoom(p: AreaPoint, room: AreaPoint[], tolerance = 0): boolean {
  return pointInPolygon(room, p.x, p.y) || room.some((a, i) => distance(p, a, room[(i + 1) % room.length]) <= tolerance + 1e-7);
}
export function furnitureFootprint(f: Pick<Furniture, "x" | "y" | "w" | "h" | "angle">): AreaPoint[] {
  const angle = (f.angle || 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  return [[-f.w / 2, -f.h / 2], [f.w / 2, -f.h / 2], [f.w / 2, f.h / 2], [-f.w / 2, f.h / 2]]
    .map(([x, y]) => ({ x: f.x + x * c - y * s, y: f.y + x * s + y * c }));
}
export function overlapsRoom(shape: AreaPoint[], room: AreaPoint[], tolerance = 0): boolean {
  // Test just inside the rectangular footprint at zero tolerance. A flush
  // edge belongs to the furnishing's own room, even after a 90° rotation.
  // Leave the actual drawing and positive distance tolerances untouched.
  if (tolerance === 0 && shape.length === 4) {
    const inset = (a: AreaPoint, b: AreaPoint) => {
      const dx = b.x - a.x, dy = b.y - a.y;
      const scale = Math.min(0.25, 1e-6 / (Math.hypot(dx, dy) || 1));
      return { x: dx * scale, y: dy * scale };
    };
    shape = shape.map((p, i) => {
      const u = inset(p, shape[(i + 1) % 4]), v = inset(p, shape[(i + 3) % 4]);
      return { x: p.x + u.x + v.x, y: p.y + u.y + v.y };
    });
  }
  if (shape.some(p => nearRoom(p, room, tolerance)) || room.some(p => nearRoom(p, shape, tolerance))) return true;
  // Edge crossings matter even if neither polygon has a vertex inside the other.
  const cross = (a: AreaPoint, b: AreaPoint, p: AreaPoint) => (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
  return shape.some((a, i) => {
    const b = shape[(i+1)%shape.length];
    return room.some((c, j) => {
      const d = room[(j+1)%room.length];
      return cross(a,b,c)*cross(a,b,d) < 0 && cross(c,d,a)*cross(c,d,b) < 0;
    });
  });
}
