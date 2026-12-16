import type { FloorplanCardConfig as Drawing } from "./types";
type FloorplanCardConfig = Drawing & { areaOffset?: { device?: number; furniture?: number } };
import { furnitureFootprint } from "./room-overlap";

import { getFloors } from "./types";

/** Keep all editor layers in the same room-local coordinate system. */
export function translate<T>(element: T, dx: number, dy: number): T {
  const out = { ...element } as Record<string, unknown>;
  for (const key of ["x", "x1", "x2"]) if (typeof out[key] === "number") out[key] = out[key] + dx;
  for (const key of ["y", "y1", "y2"]) if (typeof out[key] === "number") out[key] = out[key] + dy;
  if (Array.isArray(out.points)) out.points = out.points.map(p => translate(p, dx, dy));
  return out as T;
}

/** Rebase the filtered room before projection, so the frame fits this room, not the house. */
export function roomCanvasBounds(config: FloorplanCardConfig, areaId?: string, size?: Partial<Pick<FloorplanCardConfig, "width" | "height">>) {
  if (!areaId) return undefined;
  const floors = getFloors(config);
  const area = floors.flatMap(f => f.areas).find(a => a.id === areaId);
  if (!area?.points.length) return undefined;
  const points = [...area.points, ...floors.flatMap(f => [...f.items, ...f.furniture.flatMap(furnitureFootprint)])];
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  // Tolerance is also reserved around the room, even when no object occupies it.
  const padding = Math.max(0, ...[config.areaOffset?.device, config.areaOffset?.furniture]
    .map(v => typeof v === "number" && Number.isFinite(v) ? v : 0));
  const x = Math.min(...xs, ...area.points.map(p => p.x - padding));
  const y = Math.min(...ys, ...area.points.map(p => p.y - padding));
  const naturalWidth = Math.max(1, Math.max(...xs, ...area.points.map(p => p.x + padding)) - x);
  const naturalHeight = Math.max(1, Math.max(...ys, ...area.points.map(p => p.y + padding)) - y);
  const dimension = (v: unknown, fallback: number) => typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
  const width = dimension(size?.width, naturalWidth), height = dimension(size?.height, naturalHeight);
  return { x: x - (width - naturalWidth) / 2, y: y - (height - naturalHeight) / 2, width, height };
}
export function roomCanvas(config: FloorplanCardConfig, areaId?: string, size?: Partial<Pick<FloorplanCardConfig, "width" | "height">>): FloorplanCardConfig {
  const bounds = roomCanvasBounds(config, areaId, size);
  if (!bounds) return config;
  const { x, y, width, height } = bounds;
  const floors = getFloors(config);
  return { ...config, width, height,
    floors: floors.map(f => {
      const out = { ...f };
      for (const key of ["walls", "openings", "items", "furniture", "texts", "trackers", "areas", "roofs", "panels"] as const) {
        (out as unknown as Record<string, unknown>)[key] = (f[key] ?? []).map(e => translate(e, -x, -y));
      }
      return out;
    }),
  };
}
