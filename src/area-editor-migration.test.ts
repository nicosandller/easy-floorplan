// @vitest-environment jsdom
import { expect, it } from "vitest";
import { AreaFloorplanCardEditor } from "./area-editor";
import type { AreaFloorplanCardConfig } from "./area-types";
it("emits migrated YAML on opening the visual editor", async () => {
 const editor = new AreaFloorplanCardEditor();
 const input = {type:"custom:easy-floorplan-area-card",source:{view:"house",area_id:"room"}} as AreaFloorplanCardConfig;
 let saved: AreaFloorplanCardConfig | undefined;
 editor.addEventListener("config-changed", e => {saved=(e as CustomEvent).detail.config;});
 editor.setConfig(input);
 await Promise.resolve();
 expect(saved?.source).toEqual({view:"house",plan_area:"room"});
 expect(input.source?.area_id).toBe("room");
});
