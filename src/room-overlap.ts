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
