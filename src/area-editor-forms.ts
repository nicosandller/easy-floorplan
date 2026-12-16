import { sourcePlanArea } from "./area-types";
import type { AreaFloorplanCardConfig as FloorplanCardConfig } from "./area-types";
import { getFloors } from "./types";
import type { FormSpec } from "./editor-forms";

export interface SourceChoices {
  cards?: { value: string; label: string }[];
  dashboards: { value: string; label: string }[];
  views: { value: string; label: string }[];
}

/** Project source controls live beside the normal canvas and view controls. */
export function projectSourceForm(c: FloorplanCardConfig, catalog?: import("./types").FloorplanCardConfig, required = false, choices?: SourceChoices): FormSpec {
  const source = c.source;
  const floors = catalog ? getFloors(catalog) : [];
  const rooms = floors.filter(f => !source?.floor_id || f.id === source.floor_id)
    .flatMap(f => f.areas.map(a => ({ value: a.id, label: a.name || a.id })));
  const choice = (options: { value: string; label: string }[], all: string) => ({ select: {
    options: [{ value: "", label: all }, ...options], mode: "dropdown", custom_value: false,
  } });
  const keepCurrent = (options: { value: string; label: string }[], value?: string) =>
    value && !options.some(o => o.value === value) ? [...options, { value, label: `${value} (current)` }] : options;
  return {
    fields: [
      ...(!required ? [{ name: "useSource", label: "Use another floorplan card", selector: { boolean: {} } }] : []),
      ...(source ? [
        { name: "sourceDashboard", label: "Source dashboard", helper: "Choose the dashboard containing the source floorplan.", selector: choice(keepCurrent(choices?.dashboards ?? [], source.dashboard), "Default dashboard") },
        { name: "sourceView", label: "Source view", required: true, selector: choice(keepCurrent(choices?.views ?? [], source.view), "Choose a view") },
        { name: "sourceCard", label: "Source card", selector: choice(keepCurrent(choices?.cards ?? [], source.card_index == null ? undefined : String(source.card_index)), "Automatic (single floorplan)") },
        { name: "sourceFloor", label: "Source floor", helper: "Choose a floor from the source plan.", selector: choice(keepCurrent(floors.map(f => ({ value: f.id, label: f.name || f.id })), source.floor_id), "All floors") },
        { name: "deviceOffset", label: "Device distance tolerance", helper: "Extra distance outside the room, in plan units (normally cm).", selector: { number: { min: 0, mode: "box" as const } } },
        { name: "furnitureOffset", label: "Furniture distance tolerance", helper: "Measured from the furniture footprint to the room.", selector: { number: { min: 0, mode: "box" as const } } },
        { name: "sourceArea", label: "Source room", helper: "Choose a room from the source plan.", selector: choice(keepCurrent(rooms, sourcePlanArea(source)), "All rooms") },
      ] : []),
    ],
    data: { deviceOffset: c.areaOffset?.device ?? 0, furnitureOffset: c.areaOffset?.furniture ?? 0, useSource: !!source, sourceDashboard: source?.dashboard ?? "", sourceView: source?.view ?? "",
      sourceCard: source?.card_index == null ? "" : String(source.card_index), sourceFloor: source?.floor_id ?? "", sourceArea: sourcePlanArea(source) ?? "" },
    toPatch: (data) => ({ ...((data.deviceOffset !== (c.areaOffset?.device ?? 0) || data.furnitureOffset !== (c.areaOffset?.furniture ?? 0)) ? { areaOffset: { device: Number(data.deviceOffset) || 0, furniture: Number(data.furnitureOffset) || 0 } } : {}), source: data.useSource ? {
      view: data.sourceDashboard === (source?.dashboard ?? "") ? String(data.sourceView ?? "") : "",
      ...(data.sourceDashboard ? { dashboard: String(data.sourceDashboard) } : {}),
      ...(data.sourceDashboard === (source?.dashboard ?? "") && data.sourceView === (source?.view ?? "") && data.sourceCard != null && data.sourceCard !== "" ? { card_index: Number(data.sourceCard) } : {}),
      ...(data.sourceDashboard === (source?.dashboard ?? "") && data.sourceView === (source?.view ?? "") && String(data.sourceCard ?? "") === String(source?.card_index ?? "") && data.sourceFloor ? { floor_id: String(data.sourceFloor) } : {}),
      ...(data.sourceDashboard === (source?.dashboard ?? "") && data.sourceView === (source?.view ?? "") && String(data.sourceCard ?? "") === String(source?.card_index ?? "") && data.sourceArea && data.sourceFloor === (source?.floor_id ?? "") ? { plan_area: String(data.sourceArea) } : {}),
    } : undefined }),
  };
}

