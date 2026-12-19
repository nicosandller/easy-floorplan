import type { AreaFloorplanCardConfig, FloorplanSource } from "./area-types";
import { sourcePlanArea } from "./area-types";
import { areaTolerance, nearRoom, overlapsRoom, furnitureFootprint } from "./room-overlap";
import { pointInPolygon } from "./render";
import type { AreaPoint, Wall } from "./types";
import type { FloorplanCardConfig, HomeAssistant } from "./types";
import { getFloors } from "./types";

export interface SourceView { path?: string; title?: string; cards?: unknown[]; sections?: { cards?: unknown[] }[] }
export interface SourceDashboard { views?: SourceView[] }

export function findSourceCard(dashboard: SourceDashboard, source: FloorplanSource): FloorplanCardConfig {
  const view = dashboard.views?.find((v, i) => (v.path || String(i)) === source.view);
  if (!view) throw new Error(`Source view not found: ${source.view}`);
  const found = sourceCards(view);
  if (source.card_index == null && found.length > 1) throw new Error("Source view has several floorplan cards; set source.card_index (starting at 0)");
  const index = source.card_index ?? 0;
  if (!Number.isInteger(index) || index < 0 || !found[index]) throw new Error("Source floorplan card not found");
  return found[index];
}

export function sourceCards(view: SourceView): FloorplanCardConfig[] {
  const found: FloorplanCardConfig[] = [];
  const walk = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    const c = value as Record<string, unknown>;
    if (c.type === "custom:easy-floorplan-card") found.push(c as unknown as FloorplanCardConfig);
    if (Array.isArray(c.cards)) c.cards.forEach(walk);
    if (c.card) walk(c.card);
  };
  view.cards?.forEach(walk);
  view.sections?.forEach((s) => s.cards?.forEach(walk));
  return found;
}

const EPS = 1e-7;
/** Include points on a room boundary (windows and wall-mounted devices). */
export function inRoom(p: AreaPoint, polygon: AreaPoint[]): boolean {
  return pointInPolygon(polygon, p.x, p.y) || polygon.some((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const cross = (p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x);
    return Math.abs(cross) < EPS && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS
      && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
  });
}

/** Split at every boundary crossing, retaining inside intervals even for concave rooms. */
export function clipRoomWall(w: Wall, polygon: AreaPoint[]): Wall[] {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  const cuts = [0, 1];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const ex = b.x - a.x, ey = b.y - a.y, det = dx * ey - dy * ex;
    if (Math.abs(det) < EPS) {
      if (Math.abs((a.x - w.x1) * dy - (a.y - w.y1) * dx) < EPS) {
        for (const p of [a, b]) {
          const t = Math.abs(dx) > Math.abs(dy) ? (p.x - w.x1) / dx : (p.y - w.y1) / dy;
          if (t > 0 && t < 1) cuts.push(t);
        }
      }
      continue;
    }
    const ax = a.x - w.x1, ay = a.y - w.y1;
    const t = (ax * ey - ay * ex) / det, u = (ax * dy - ay * dx) / det;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
  }
  cuts.sort((a, b) => a - b);
  const out: Wall[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i], mid = (a + b) / 2;
    if (b - a < EPS || !inRoom({ x: w.x1 + dx * mid, y: w.y1 + dy * mid }, polygon)) continue;
    out.push({ ...w, id: `${w.id}:room:${i}`, x1: w.x1 + dx * a, y1: w.y1 + dy * a, x2: w.x1 + dx * b, y2: w.y1 + dy * b });
  }
  return out;
}

/** Only local device items may extend the source drawing. */
const drawingKeys = ["walls", "openings", "furniture", "texts", "trackers", "areas", "roofs", "panels", "symbols"] as const;

export function composeFloorplanSource(base: FloorplanCardConfig, local: AreaFloorplanCardConfig): FloorplanCardConfig {
  for (const key of drawingKeys) {
    if (local[key] !== undefined) throw new Error(`Local ${key} are not supported; edit the source floorplan instead`);
  }
  const allFloors = getFloors(base);
  let floors = allFloors.filter(f => !local.source.floor_id || f.id === local.source.floor_id);
  if (!floors.length) throw new Error(`Source floor not found: ${local.source.floor_id}`);
  const roomId = sourcePlanArea(local.source);
  if (roomId) {
    floors = floors.filter(f => f.areas.some(a => a.id === roomId));
    if (floors.length !== 1) throw new Error("Source room must match exactly one floor; check plan_area and floor_id");
  }
  if (local.items?.length && floors.length !== 1) throw new Error("Use floors[].items for local devices in a multi-floor source");
  for (const floor of local.floors ?? []) {
    // Saved devices on temporarily missing floors stay in YAML and are not rendered.
    if (Object.keys(floor).some(k => k !== "id" && k !== "items")) throw new Error("Local floors may only contain id and items");
  }
  if (new Set(local.floors?.map(f => f.id)).size !== (local.floors?.length ?? 0)) throw new Error("Duplicate local floor id");
  const { source: _source, type: _type, items: _items, floors: _floors, ...settings } = local;
  return structuredClone({ ...base, ...settings, type: "custom:easy-floorplan-card", items: [],
    floors: floors.map(f => {
      const items = [...f.items, ...(local.floors?.find(l => l.id === f.id)?.items ?? []), ...(floors.length === 1 ? local.items ?? [] : [])];
      if (new Set(items.map(i => i.id)).size !== items.length) throw new Error(`Duplicate item id on source floor ${f.id}`);
      if (!roomId) return { ...f, items };
      const area = f.areas.find(a => a.id === roomId)!;
      if (area.points.length < 3) throw new Error("Source room needs a polygon with at least three points");
      const inside = (p: AreaPoint) => inRoom(p, area.points);
      return { ...f, isOutdoor: false, image: undefined, imageDark: undefined,
        lightLayers: undefined, overlays: undefined,
        walls: f.walls.flatMap(w => clipRoomWall(w, area.points)),
        openings: f.openings.filter(inside),
        items: items.filter(p => nearRoom(p, area.points, areaTolerance(local.areaOffset?.device))),
        furniture: f.furniture.filter(p => overlapsRoom(furnitureFootprint(p), area.points, areaTolerance(local.areaOffset?.furniture))),
        texts: f.texts.filter(inside), trackers: f.trackers.filter(t => inside({x:t.x+t.w/2,y:t.y+t.h/2})),
        areas: [area], roofs: [], panels: f.panels?.filter(inside), summary: {enabled:false},
      };
    }),
  });
}

export async function loadFloorplanSource(hass: HomeAssistant, local: AreaFloorplanCardConfig): Promise<FloorplanCardConfig> {
  const source = local.source;
  if (!source || typeof source.view !== "string" || !source.view.trim()) throw new Error("source.view must name a dashboard view path");
  for (const key of Object.keys(source)) {
    if (!["dashboard", "view", "card_index", "floor_id", "plan_area", "area_id"].includes(key)) throw new Error(`source.${key} is not supported`);
  }
  if (source.dashboard !== undefined && typeof source.dashboard !== "string") throw new Error("source.dashboard must be a dashboard URL path");
  const dashboard = await hass.callWS<SourceDashboard>({ type: "lovelace/config", url_path: source.dashboard || null });
  const base = findSourceCard(dashboard, source);
  if (base.source) throw new Error("Choose an original Easy Floorplan card, not another source reference");
  return composeFloorplanSource(base, local);
}
