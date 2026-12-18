/**
 * Devices that follow a room (FloorItem.follow): a person's photo floating in
 * the room a presence sensor puts them in, a vacuum's badge in the room it is
 * cleaning. The sensor's state names the room; the device is drawn at that
 * room's label point (or an explicit `at` position) and glides there.
 *
 * Pure functions only, for the node suite; the card applies the result.
 */
import type { Area, FloorItem, RenderHass } from "./types";
import { areaLabelPoint } from "./render";

export const DEFAULT_FOLLOW_SPACING = 44;

const norm = (s: string) => s.trim().toLowerCase();

/** Where a following device's room is, or null when its state names none. */
export function followTarget(
  item: Pick<FloorItem, "follow">,
  areas: readonly Area[] | undefined,
  hass: Pick<RenderHass, "states"> | undefined,
): { key: string; x: number; y: number } | null {
  const f = item.follow;
  if (!f?.entity) return null;
  const state = hass?.states[f.entity]?.state;
  if (state === undefined || state === "") return null;
  const at = f.at ?? {};
  const exact = at[state] ?? Object.entries(at).find(([k]) => norm(k) === norm(state))?.[1];
  if (exact && Number.isFinite(exact.x) && Number.isFinite(exact.y)) return { key: `at:${norm(state)}`, x: exact.x, y: exact.y };
  const area = (areas ?? []).find(
    (a) => a.points?.length >= 3 && ((a.name && norm(a.name) === norm(state)) || norm(a.id) === norm(state)),
  );
  if (!area) return null;
  const p = areaLabelPoint(area.points);
  return { key: `area:${area.id}`, x: p.x, y: p.y };
}

/**
 * Position of every following device on a floor, keyed by the item. Devices
 * that land in the same room line up side by side around its point, in the
 * order the floor lists them; a device whose room is unknown maps to null.
 */
export function followPositions(
  items: readonly FloorItem[],
  areas: readonly Area[] | undefined,
  hass: Pick<RenderHass, "states"> | undefined,
): Map<FloorItem, { x: number; y: number } | null> {
  const out = new Map<FloorItem, { x: number; y: number } | null>();
  const groups = new Map<string, { item: FloorItem; x: number; y: number }[]>();
  for (const it of items) {
    if (!it.follow) continue;
    const t = followTarget(it, areas, hass);
    if (!t) {
      out.set(it, null);
      continue;
    }
    const g = groups.get(t.key) ?? [];
    g.push({ item: it, x: t.x, y: t.y });
    groups.set(t.key, g);
  }
  for (const g of groups.values()) {
    // One gap per room: the first device's spacing, so mixed spacings still
    // line up evenly.
    const first = g[0].item.follow?.spacing;
    const gap = Number.isFinite(first) ? Number(first) : DEFAULT_FOLLOW_SPACING;
    g.forEach((m, i) => {
      out.set(m.item, { x: m.x + (i - (g.length - 1) / 2) * gap, y: m.y });
    });
  }
  return out;
}
