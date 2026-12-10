import type { AreaFloorplanCardConfig, FloorplanSource } from "./area-types";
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

/** Only local device items may extend the source drawing. */
const drawingKeys = ["walls", "openings", "furniture", "texts", "trackers", "areas", "roofs", "panels", "symbols"] as const;

export function composeFloorplanSource(base: FloorplanCardConfig, local: AreaFloorplanCardConfig): FloorplanCardConfig {
  for (const key of drawingKeys) {
    if (local[key] !== undefined) throw new Error(`Local ${key} are not supported; edit the source floorplan instead`);
  }
  const allFloors = getFloors(base);
  const floors = allFloors.filter(f => !local.source.floor_id || f.id === local.source.floor_id);
  if (!floors.length) throw new Error(`Source floor not found: ${local.source.floor_id}`);
  if (local.items?.length && floors.length !== 1) throw new Error("Use floors[].items for local devices in a multi-floor source");
  for (const floor of local.floors ?? []) {
    if (!allFloors.some(f => f.id === floor.id)) throw new Error(`Source floor not found: ${floor.id}`);
    if (Object.keys(floor).some(k => k !== "id" && k !== "items")) throw new Error("Local floors may only contain id and items");
  }
  if (new Set(local.floors?.map(f => f.id)).size !== (local.floors?.length ?? 0)) throw new Error("Duplicate local floor id");
  const { source: _source, type: _type, items: _items, floors: _floors, ...settings } = local;
  return structuredClone({ ...base, ...settings, type: "custom:easy-floorplan-card", items: [],
    floors: floors.map(f => {
      const items = [...f.items, ...(local.floors?.find(l => l.id === f.id)?.items ?? []), ...(floors.length === 1 ? local.items ?? [] : [])];
      if (new Set(items.map(i => i.id)).size !== items.length) throw new Error(`Duplicate item id on source floor ${f.id}`);
      return { ...f, items };
    }),
  });
}

export async function loadFloorplanSource(hass: HomeAssistant, local: AreaFloorplanCardConfig): Promise<FloorplanCardConfig> {
  const source = local.source;
  if (!source || typeof source.view !== "string" || !source.view.trim()) throw new Error("source.view must name a dashboard view path");
  for (const key of Object.keys(source)) {
    if (!["dashboard", "view", "card_index", "floor_id"].includes(key)) throw new Error(`source.${key} is not supported yet; this card shares the whole plan`);
  }
  if (source.dashboard !== undefined && typeof source.dashboard !== "string") throw new Error("source.dashboard must be a dashboard URL path");
  const dashboard = await hass.callWS<SourceDashboard>({ type: "lovelace/config", url_path: source.dashboard || null });
  const base = findSourceCard(dashboard, source);
  if (base.source) throw new Error("Choose an original Easy Floorplan card, not another source reference");
  return composeFloorplanSource(base, local);
}
