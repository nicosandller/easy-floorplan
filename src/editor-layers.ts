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
