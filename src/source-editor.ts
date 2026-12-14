import type { AreaFloorplanCardConfig } from "./area-types";
import type { Floor, FloorplanCardConfig } from "./types";
import { getFloors } from "./types";
import { composeFloorplanSource } from "./floorplan-source";

const drawingKeys = ["walls", "openings", "items", "texts", "furniture", "trackers", "areas", "roofs", "panels"] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Locks inherited elements without copying the drawing into the saved config. */
export function sourceEditorView(base: FloorplanCardConfig, local: AreaFloorplanCardConfig): FloorplanCardConfig & AreaFloorplanCardConfig {
  const view = composeFloorplanSource(base, local);
  return { ...view, source: local.source, floors: getFloors(view).map(floor => {
    const inherited = getFloors(base).find(f => f.id === floor.id);
    const ids = new Set(inherited?.items.map(i => i.id));
    const result = { ...floor };
    for (const key of drawingKeys) {
      (result as unknown as Record<string, unknown>)[key] = (floor[key] ?? []).map(element =>
        key !== "items" || ids.has(element.id) ? { ...element, locked: true } : element);
    }
    return result;
  }) };
}

export function sourceEditorSave(raw: AreaFloorplanCardConfig, base: FloorplanCardConfig,
  previous: AreaFloorplanCardConfig, edited: AreaFloorplanCardConfig): AreaFloorplanCardConfig {
  const out = structuredClone(raw);
  const excluded = new Set<string>([...drawingKeys, "floors", "source", "symbols", "type"]);
  for (const key of new Set([...Object.keys(previous), ...Object.keys(edited)])) {
    if (!excluded.has(key) && !same(previous[key], edited[key])) {
      if (edited[key] === undefined) delete out[key];
      else out[key] = structuredClone(edited[key]);
    }
  }
  const sourceFloors = getFloors(base).filter(f => !raw.source.floor_id || f.id === raw.source.floor_id);
  const hiddenFloors = (raw.floors ?? []).filter(f => !sourceFloors.some(s => s.id === f.id));
  const editedFloors = getFloors(edited as FloorplanCardConfig);
  const floors = sourceFloors.map(f => {
    const inherited = new Set(f.items.map(i => i.id));
    return { id: f.id, items: (editedFloors.find(e => e.id === f.id)?.items ?? []).filter(i => !inherited.has(i.id)) };
  });
  delete out.items;
  delete out.floors;
  if (getFloors(base).length === 1) {
    if (floors[0]?.items.length) out.items = floors[0].items;
  } else {
    const localFloors = [...hiddenFloors, ...floors].filter(f => f.items?.length);
    if (localFloors.length) out.floors = localFloors as Floor[];
  }
  return out;
}

/** Bind legacy top-level items before a source-floor selection changes. */
export function bindLocalItemsToFloor<T extends AreaFloorplanCardConfig>(raw: T, base: import("./types").FloorplanCardConfig): T {
  if (!raw.items?.length || getFloors(base).length <= 1 || !raw.source?.floor_id) return raw;
  const out = structuredClone(raw);
  const floors = out.floors ?? [];
  const floor = floors.find(f => f.id === raw.source!.floor_id);
  if (floor) floor.items = [...(floor.items ?? []), ...out.items!];
  else floors.push({id:raw.source.floor_id, items:out.items!} as Floor);
  out.floors = floors;
  delete out.items;
  return out;
}
