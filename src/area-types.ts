import type { FloorplanCardConfig } from "./types";

export interface FloorplanSource {
  /** Dashboard URL path; omit for the default dashboard. */
  dashboard?: string;
  /** View path, or numeric index for a view without a path. */
  view: string;
  /** Zero-based index among original floorplan cards in the view. */
  card_index?: number;
  /** Optional source floor; omit to share all floors. */
  floor_id?: string;
}

export interface AreaFloorplanCardConfig extends Partial<FloorplanCardConfig> {
  type: string;
  source: FloorplanSource;
}
