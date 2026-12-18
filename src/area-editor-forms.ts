import type { AreaFloorplanCardConfig as FloorplanCardConfig } from "./area-types";
import { getFloors } from "./types";
import type { FloorplanCardConfig as Drawing } from "./types";
import type { FormSpec } from "./editor-forms";

export interface SourceChoices {
  cards: { value: string; label: string }[];
  dashboards: { value: string; label: string }[];
  views: { value: string; label: string }[];
}

/** Project source controls live beside the normal canvas and view controls. */
export function projectSourceForm(c: FloorplanCardConfig, catalog?: Drawing, required = false, choices?: SourceChoices): FormSpec {
  const source = c.source;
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
        { name: "sourceFloor", label: "Source floor", selector: choice(keepCurrent(catalog ? getFloors(catalog).map(f => ({value:f.id,label:f.name || f.id})) : [], source.floor_id), "All floors") },
      ] : []),
    ],
    data: { useSource: !!source, sourceDashboard: source?.dashboard ?? "", sourceView: source?.view ?? "",
      sourceCard: source?.card_index == null ? "" : String(source.card_index), sourceFloor: source?.floor_id ?? "" },
    toPatch: (data) => ({ source: data.useSource ? {
      view: data.sourceDashboard === (source?.dashboard ?? "") ? String(data.sourceView ?? "") : "",
      ...(data.sourceDashboard ? { dashboard: String(data.sourceDashboard) } : {}),
      ...(data.sourceDashboard === (source?.dashboard ?? "") && data.sourceView === (source?.view ?? "") && data.sourceCard != null && data.sourceCard !== "" ? { card_index: Number(data.sourceCard) } : {}),
      ...(data.sourceDashboard === (source?.dashboard ?? "") && data.sourceView === source?.view && String(data.sourceCard ?? "") === String(source?.card_index ?? "") && data.sourceFloor ? {floor_id:String(data.sourceFloor)} : {}),
    } : undefined }),
  };
}

