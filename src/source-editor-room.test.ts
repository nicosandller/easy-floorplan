import type { AreaFloorplanCardConfig } from "./area-types";
type FloorplanCardConfig = import("./types").FloorplanCardConfig & AreaFloorplanCardConfig;
import { describe, it, expect } from "vitest";
import { bindLocalItemsToFloor, sourceEditorSave, sourceEditorView, sourceEditorInsertion } from "./source-editor";
import { projectSourceForm } from "./area-editor-forms";

const base = { type: "custom:easy-floorplan-card", width: 500, height: 500, view: "3d",
  items: [{ id: "shared", entity: "light.shared", kind: "light", x: 50, y: 50 }],
  areas: [{ id: "room", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] }],
} as FloorplanCardConfig;
const raw = { type: "custom:easy-floorplan-card", source: { view: "hus", area_id: "room" },
 items: [{ id: "local", kind: "sensor", entity: "sensor.local", x: 40, y: 40 },
 { id: "hidden", kind: "sensor", entity: "sensor.hidden", x: 400, y: 400 }] } as FloorplanCardConfig;

describe("shared drawing in the normal editor", () => {
  it("roundtrips local data and preserves inherited settings as inherited", () => {
    const view = sourceEditorView(base, raw);
    expect(view.floors![0].items[0].locked).toBe(true);
    expect(view.floors![0].items[1].locked).not.toBe(true);
    const saved = sourceEditorSave(raw, base, view, view);
    expect(saved.items).toEqual(expect.arrayContaining(raw.items!));
    expect(saved.items).toHaveLength(2);
    expect(saved.width).toBeUndefined();
    expect(saved.view).toBeUndefined();
    expect(saved.floors).toBeUndefined();
  });
  it("saves added/moved/deleted local devices without source geometry or offscreen data loss", () => {
    const view = sourceEditorView(base, raw), edited = structuredClone(view);
    edited.floors![0].items = [{ id: "new", entity: "light.new", kind: "light", x: 10, y: 20 }];
    edited.floors![0].areas = [];
    edited.view = "2d";
    const saved = sourceEditorSave(raw, base, view, edited);
    expect(saved.items?.map((i) => i.id)).toEqual(["hidden", "new"]);
    expect(saved.view).toBe("2d");
    const restored = sourceEditorView(base, saved);
    expect(restored.floors![0].areas).toHaveLength(1);
    expect(restored.floors![0].items.map((i) => i.id)).toEqual(["shared", "new"]);
  });
  it("builds optional project source parameters and can turn the source off", () => {
    const form = projectSourceForm(raw);
    expect(form.toPatch({ ...form.data, sourceDashboard: "home", sourceCard: 1, sourceFloor: "floor_main" })).toEqual({
      source: { dashboard: "home", view: "" },
    });
    expect(form.toPatch({ ...form.data, useSource: false })).toEqual({ source: undefined });
    expect(projectSourceForm(base).fields.map((f) => f.name)).toEqual(["useSource"]);
  });
});

it("frames an offset room and saves local positions in source coordinates", () => {
  const shifted = structuredClone(base);
  shifted.areas![0].points.forEach(p => { p.x += 800; p.y += 600; });
  shifted.items = [];
  const local = { type: base.type, source: raw.source, items: [] } as unknown as FloorplanCardConfig;
  const view = sourceEditorView(shifted, local);
  expect([view.width, view.height]).toEqual([100, 100]);
  expect(view.floors![0].areas[0].points[0]).toEqual({ x: 0, y: 0 });
  const edited = structuredClone(view);
  edited.floors![0].items.push({ id: "new", kind: "light", entity: "light.new", ...sourceEditorInsertion(view) });
  const saved = sourceEditorSave(local, shifted, view, edited);
  expect(saved.items![0]).toMatchObject({ x: 850, y: 650 });
  expect(sourceEditorView(shifted, saved).floors![0].items[0]).toMatchObject({ x: 50, y: 50 });
  expect(shifted.areas![0].points[0]).toEqual({ x: 800, y: 600 });
});
it("inserts inside a concave room even when the canvas centre is outside", () => {
  const config = structuredClone(base);
  config.source = raw.source;
  config.width = config.height = 100;
  config.areas![0].points = [{x:0,y:0},{x:100,y:0},{x:100,y:20},{x:20,y:20},{x:20,y:100},{x:0,y:100}];
  const point = sourceEditorInsertion(config);
  expect(point.x <= 20 || point.y <= 20).toBe(true);
});

it("offers named floors and rooms from the source catalog", () => {
  const form = projectSourceForm(raw, base);
  const room = form.fields.find(f => f.name === "sourceArea")!;
  expect(room.selector).toMatchObject({ select: { options: [{ value: "", label: "All rooms" }, { value: "room", label: "room" }] } });
});

it("keeps a tolerated device editable across room-canvas rebasing", () => {
 const local=structuredClone(raw); local.areaOffset={device:20};
 local.items=[{id:"edge",kind:"light",entity:"light.edge",x:-10,y:50}];
 const view=sourceEditorView(base,local);
 expect(view.width).toBe(140);
 expect(view.floors![0].items.find(i=>i.id==="edge")).toMatchObject({x:10,y:70});
 const edited=structuredClone(view);
 edited.floors![0].items.find(i=>i.id==="edge")!.x=15;
 const saved=sourceEditorSave(local,base,view,edited);
 expect(saved.items![0]).toMatchObject({x:-5,y:50});
 expect(sourceEditorView(base,saved).floors![0].items.find(i=>i.id==="edge")).toBeDefined();
});

it("preserves explicit dimensions and saves edited dimensions without copying source geometry", () => {
 const local = {...raw, width:300, height:240};
 const view = sourceEditorView(base,local);
 expect([view.width,view.height]).toEqual([300,240]);
 const edited = structuredClone(view); edited.width = 400;
 const saved = sourceEditorSave(local,base,view,edited);
 expect([saved.width,saved.height]).toEqual([400,240]);
 expect(saved.areas).toBeUndefined();
 expect(saved.items).toHaveLength(local.items!.length);
 expect(saved.items).toEqual(expect.arrayContaining(local.items!));
 expect(sourceEditorView(base,saved).width).toBe(400);
});

it("preserves room and tolerances until a parent source selection changes", () => {
 const config = {...raw, source:{...raw.source!, card_index:0, floor_id:"ground", area_id:"room"}, areaOffset:{device:20,furniture:10}};
 const form=projectSourceForm(config,base,true,{dashboards:[],views:[],cards:[{value:"0",label:"House"},{value:"1",label:"Other"}]});
 for (const name of ["sourceDashboard","sourceView","sourceCard","sourceFloor","sourceArea"]) expect(form.fields.find(f=>f.name===name)!.selector).toHaveProperty("select");
 expect(form.toPatch(form.data).source).toEqual({view:"hus",card_index:0,floor_id:"ground",plan_area:"room"});
 expect(form.toPatch({...form.data,sourceCard:"1"}).source).toEqual({dashboard:raw.source!.dashboard,view:raw.source!.view,card_index:1});
 expect(form.toPatch({...form.data,sourceFloor:"other"}).source).toEqual({view:"hus",card_index:0,floor_id:"other"});
 expect(form.toPatch(form.data)).not.toHaveProperty("areaOffset");
});

it("keeps multi-floor local devices on their original floor when selection changes", () => {
 const b = {type:"custom:easy-floorplan-card",width:500,height:300,floors:[
 {id:"ground",name:"Ground",walls:[],openings:[],items:[],furniture:[],texts:[],trackers:[],areas:[]},
 {id:"upper",name:"Upper",walls:[],openings:[],items:[],furniture:[],texts:[],trackers:[],areas:[]}]} as any;
 const raw = {type:"custom:easy-floorplan-area-card",source:{view:"house",floor_id:"upper"},items:[{id:"local-upper",kind:"sensor",entity:"sensor.test",x:40,y:50}]} as any;
 const normalized=bindLocalItemsToFloor(raw,b);
 const view=sourceEditorView(b,normalized);
 const saved=sourceEditorSave(normalized,b,view,view);
 expect(saved.items).toBeUndefined();
 expect(saved.floors!.find(f=>f.id==="upper")!.items[0].id).toBe("local-upper");
 for (const floor_id of [undefined,"ground","upper"]) {
  const changed={...saved,source:{...saved.source!,floor_id}};
  const shown=sourceEditorView(b,changed);
  expect(shown.floors!.find(f=>f.id==="ground")?.items ?? []).toEqual([]);
  if(floor_id!=="ground") expect(shown.floors!.find(f=>f.id==="upper")!.items[0].id).toBe("local-upper");
 }
 expect(raw.items).toHaveLength(1);
});

it("omits empty local device lists without dropping hidden devices", () => {
 const empty={...raw,items:[],floors:undefined};
 const view=sourceEditorView(base,empty);
 const saved=sourceEditorSave(empty,base,view,view);
 expect(saved.items).toBeUndefined();
 expect(saved.floors).toBeUndefined();
 const onlyHidden={...raw,items:[raw.items![1]]};
 const hiddenView=sourceEditorView(base,onlyHidden);
 expect(sourceEditorSave(onlyHidden,base,hiddenView,hiddenView).items).toEqual(onlyHidden.items);
});
