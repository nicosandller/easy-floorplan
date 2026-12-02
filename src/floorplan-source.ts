import type { AreaFloorplanCardConfig, FloorplanSource } from "./area-types";
import type { FloorplanCardConfig, HomeAssistant } from "./types";

interface View { path?: string; cards?: unknown[]; sections?: { cards?: unknown[] }[] }
interface Dashboard { views?: View[] }

export function findSourceCard(dashboard: Dashboard, source: FloorplanSource): FloorplanCardConfig {
  const view = dashboard.views?.find((v, i) => (v.path ?? String(i)) === source.view);
  if (!view) throw new Error(`Source view not found: ${source.view}`);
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
  if (source.card_index === undefined && found.length > 1) throw new Error("Source view has several floorplan cards; set source.card_index (starting at 0)");
  const index = source.card_index ?? 0;
  if (!Number.isInteger(index) || index < 0 || !found[index]) throw new Error("Source floorplan card not found");
  return found[index];
}

/** The first stage shares complete drawings; geometry remains owned by the source. */
const drawingKeys = ["floors", "walls", "openings", "items", "furniture", "texts", "trackers", "areas", "roofs", "panels", "symbols"] as const;

export function composeFloorplanSource(base: FloorplanCardConfig, local: AreaFloorplanCardConfig): FloorplanCardConfig {
  for (const key of drawingKeys) {
    if (local[key] !== undefined) throw new Error(`Local ${key} are not supported yet; edit the source floorplan instead`);
  }
  const { source: _source, type: _type, ...settings } = local;
  return structuredClone({ ...base, ...settings, type: "custom:easy-floorplan-card" });
}

export async function loadFloorplanSource(hass: HomeAssistant, local: AreaFloorplanCardConfig): Promise<FloorplanCardConfig> {
  const source = local.source;
  if (!source || typeof source.view !== "string" || !source.view.trim()) throw new Error("source.view must name a dashboard view path");
  for (const key of Object.keys(source)) {
    if (!["dashboard", "view", "card_index"].includes(key)) throw new Error(`source.${key} is not supported yet; this card shares the whole plan`);
  }
  if (source.dashboard !== undefined && typeof source.dashboard !== "string") throw new Error("source.dashboard must be a dashboard URL path");
  const dashboard = await hass.callWS<Dashboard>({ type: "lovelace/config", url_path: source.dashboard || null });
  const base = findSourceCard(dashboard, source);
  if (base.source) throw new Error("Choose an original Easy Floorplan card, not another source reference");
  return composeFloorplanSource(base, local);
}
