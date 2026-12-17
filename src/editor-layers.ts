
import type { EditorLayerVisibilitySetting } from "./types";

/** Remove default layer settings across floors without changing the input. */
export function cleanupLayerConfigurations<T extends Record<string, Record<string, object>>>(
  layers: T | undefined,
): T | undefined {
  if (!layers || typeof layers !== "object") return layers;
  const cleanedLayers: Record<string, Record<string, unknown>> = {};
  for (const [floorId, floorLayers] of Object.entries(layers)) {
    if (!floorLayers || typeof floorLayers !== "object" || Array.isArray(floorLayers)) {
      cleanedLayers[floorId] = floorLayers as Record<string, unknown>;
      continue;
    }

    const remaining: Record<string, unknown> = {};
    for (const [layerId, setting] of Object.entries(floorLayers)) {
      if (!setting || typeof setting !== "object" || Array.isArray(setting)) {
        remaining[layerId] = setting;
        continue;
      }

      const cleanedSetting = { ...(setting as Record<string, unknown>) };
      if (cleanedSetting.visible === true) delete cleanedSetting.visible;
      if (cleanedSetting.locked === false) delete cleanedSetting.locked;
      if (Object.keys(cleanedSetting).length) remaining[layerId] = cleanedSetting;
    }
    if (Object.keys(remaining).length) cleanedLayers[floorId] = remaining;
  }

  if (Object.keys(layers).length > 0
    && Object.keys(cleanedLayers).length === Object.keys(layers).length
    && Object.keys(cleanedLayers).every((floorId) => {
      const originalFloor = layers[floorId];
      const cleanedFloor = cleanedLayers[floorId];
      return originalFloor && cleanedFloor
        && Object.keys(cleanedFloor).length === Object.keys(originalFloor).length
        && Object.keys(cleanedFloor).every((layerId) => {
          const original = originalFloor[layerId];
          const cleaned = cleanedFloor[layerId];
          if (!original || !cleaned) return false;
          const originalSettings = original as Record<string, unknown>;
          const cleanedSettings = cleaned as Record<string, unknown>;
          return Object.keys(cleanedSettings).length === Object.keys(originalSettings).length
            && Object.keys(cleanedSettings).every((key) => cleanedSettings[key] === originalSettings[key]);
        });
    })) return layers;
  return Object.keys(cleanedLayers).length ? cleanedLayers as T : undefined;
}

/** Apply one layer operation only to existing layers, then discard defaults. */
export function updateLayerConfigurations<T extends Record<string, Record<string, object>>>(
  layers: T,
  floorId: string,
  requestedLayerIds: readonly string[],
  existingLayerIds: readonly string[],
  property: "visible" | "locked",
  value: boolean,
): T | undefined {
  const existing = new Set(existingLayerIds);
  const layerIds = [...new Set(requestedLayerIds)].filter((id) => existing.has(id));
  if (!layerIds.length) return cleanupLayerConfigurations(layers);

  const next = {
    ...layers,
    [floorId]: { ...(layers[floorId] ?? {}) },
  } as T;
  for (const layerId of layerIds) {
    const floorLayers = next[floorId] as Record<string, object>;
    const current = floorLayers[layerId] as Record<string, unknown> | undefined;
    floorLayers[layerId] = { ...current, [property]: value };
  }
  return cleanupLayerConfigurations(next);
}

export const EDITOR_LAYER_GROUPS = ["structure", "devices", "objects", "annotations"] as const;
export type EditorLayerGroup = typeof EDITOR_LAYER_GROUPS[number];
export const DEFAULT_LAYER_VISIBILITY: Readonly<Record<EditorLayerGroup, Required<Pick<EditorLayerVisibilitySetting, "opacity" | "exclude">>>> = {
  structure: { opacity: 0.2, exclude: false },
  devices: { opacity: 0.2, exclude: false },
  objects: { opacity: 0.2, exclude: false },
  annotations: { opacity: 0.2, exclude: false },
};

/** Fill defaults for the current global display settings. */
export function normalizeLayerVisibility(
  visibility: Record<string, EditorLayerVisibilitySetting> | undefined,
): Record<string, Required<Pick<EditorLayerVisibilitySetting, "opacity" | "exclude">>> {
  const result = {} as Record<string, Required<Pick<EditorLayerVisibilitySetting, "opacity" | "exclude">>>;
  for (const group of EDITOR_LAYER_GROUPS) {
    const current = visibility?.[group];
    result[group] = {
      opacity: current?.opacity ?? DEFAULT_LAYER_VISIBILITY[group].opacity,
      exclude: current?.exclude ?? DEFAULT_LAYER_VISIBILITY[group].exclude,
    };
  }
  for (const [group, current] of Object.entries(visibility ?? {})) {
    if (!(EDITOR_LAYER_GROUPS as readonly string[]).includes(group)) result[group] = { opacity: current.opacity ?? 0.2, exclude: current.exclude ?? false };
  }
  return result;
}

/** A single source of truth for rendering and interaction policy. */
export function resolveLayerVisibility(
  setting: EditorLayerVisibilitySetting | undefined,
  groupVisible = true,
  layerVisible = true,
): { exclude: boolean; opacity: number; rendered: boolean; interactive: boolean; visible: boolean; configuredOpacity: number } {
  const configuredOpacity = Math.max(0, Math.min(1, Number.isFinite(setting?.opacity) ? setting!.opacity! : 0.2));
  const exclude = setting?.exclude === true;
  const visible = groupVisible && layerVisible;
  // Exclusion is the hide mechanism only. A shown group is always rendered;
  // when exclusion is disabled, hidden geometry remains as an opacity ghost.
  const rendered = visible || !exclude;
  // Keep the stored zero intact but leave a minimal SVG contribution while
  // hidden, because wall and opening geometry also feeds rendering effects.
  const effectiveOpacity = visible ? 1 : configuredOpacity === 0 ? 0.01 : configuredOpacity;
  return { exclude, opacity: rendered ? effectiveOpacity : 0, configuredOpacity, rendered, interactive: rendered && visible, visible };
}

export function layerGroupForId(layerId: string): EditorLayerGroup {
  if (layerId.startsWith("device:")) return "devices";
  if (["walls", "openings", "roofs", "areas"].includes(layerId)) return "structure";
  if (["furniture", "trackers"].includes(layerId)) return "objects";
  return "annotations";
}