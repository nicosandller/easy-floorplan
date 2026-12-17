import { describe, expect, it } from "vitest";
import { bindLocalItemsToFloor, sourceEditorView, sourceEditorSave } from "./source-editor";
import { projectSourceForm } from "./area-editor-forms";
import { composeFloorplanSource } from "./floorplan-source";
import { emptyConfig, getFloors } from "./types";
import type { AreaFloorplanCardConfig } from "./area-types";

const base = () => ({ ...emptyConfig("custom:easy-floorplan-card"), items: [{id:"shared",entity:"light.shared",kind:"light" as const,x:10,y:20}] });
const local = (): AreaFloorplanCardConfig => ({type:"custom:easy-floorplan-area-card",source:{view:"house"},items:[{id:"local",entity:"sensor.local",kind:"sensor",x:40,y:50}]});

describe("area editor ownership", () => {
  it("locks inherited items and persists only local edits and explicit display changes", () => {
    const b=base(), raw=local(), before=sourceEditorView(b,raw), edited=structuredClone(before);
    expect(before.floors![0].items[0].locked).toBe(true);
    expect(before.floors![0].items[1].locked).not.toBe(true);
    edited.floors![0].items[0].x=999;
    edited.floors![0].items[1].x=75;
    edited.view="3d";
    const saved=sourceEditorSave(raw,b,before,edited);
    expect(saved.items).toHaveLength(1);
    expect(saved.items![0].x).toBe(75);
    expect(saved.view).toBe("3d");
    expect(saved.width).toBeUndefined();
    expect(saved.walls).toBeUndefined();
    expect(b.items[0].x).toBe(10);
    edited.floors![0].items=[];
    expect(sourceEditorSave(raw,b,before,edited).items).toBeUndefined();
  });
  it("selects a floor, adds local items, and rejects duplicate IDs and unknown floors", () => {
    const b=base(); b.floors=[...getFloors(b),{...getFloors(b)[0],id:"up",name:"Upstairs",items:[]}];
    const c={...local(),source:{view:"house",floor_id:"up"}};
    expect(composeFloorplanSource(b,c).floors?.map(f=>f.id)).toEqual(["up"]);
    expect(composeFloorplanSource(b,c).floors![0].items[0].id).toBe("local");
    expect(()=>composeFloorplanSource(b,local())).toThrow("multi-floor");
    expect(()=>composeFloorplanSource(b,{...c,source:{view:"house",floor_id:"missing"}})).toThrow("not found");
    expect(()=>composeFloorplanSource(base(),{...local(),items:base().items})).toThrow("Duplicate");
  });
  it("clears dependent choices and preserves unavailable current selections", () => {
    const c={...local(),source:{dashboard:"home",view:"house",card_index:1,floor_id:"up"}};
    const form=projectSourceForm(c,undefined,true,{dashboards:[],views:[],cards:[]});
    expect(form.fields).toHaveLength(7);
    expect(form.toPatch({...form.data,sourceDashboard:"other"}).source).toEqual({dashboard:"other",view:""});
    expect(form.toPatch({...form.data,sourceCard:"0"}).source).toEqual({dashboard:"home",view:"house",card_index:0});
    expect(form.toPatch(form.data).source).toEqual(c.source);
    expect(JSON.stringify(form.fields)).toContain("up (current)");
  });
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

 it("omits empty local lists while retaining devices on hidden floors", () => {
   const b = base();
   b.floors = [{...getFloors(b)[0], id:"ground"}, {...getFloors(b)[0], id:"upper"}];
   const raw = {...local(), items:undefined, source:{view:"house",floor_id:"ground"},
     floors:[{id:"ground",items:[]},{id:"upper",items:local().items!}]} as AreaFloorplanCardConfig;
   const view=sourceEditorView(b,raw);
   const saved=sourceEditorSave(raw,b,view,view);
   expect(saved.items).toBeUndefined();
   expect(saved.floors).toEqual([raw.floors![1]]);
   const empty={...raw,floors:[{id:"ground",items:[]},{id:"upper",items:[]}]} as unknown as AreaFloorplanCardConfig;
   const emptyView=sourceEditorView(b,empty);
   expect(sourceEditorSave(empty,b,emptyView,emptyView).floors).toBeUndefined();
 });

it("keeps local devices on their floors when a source shrinks and expands again", () => {
  const b = base();
  const ground = {...getFloors(b)[0], id:"ground"};
  const upper = {...ground, id:"upper", items:[]};
  const single = {...b, floors:[ground]};
  const raw = {...local(), items:undefined, floors:[
    {id:"ground",items:local().items!},
    {id:"upper",items:[{...local().items![0],id:"upstairs"}]},
  ]} as AreaFloorplanCardConfig;
  const before = sourceEditorView(single,raw);
  expect(before.floors![0].items.map(i=>i.id)).toEqual(["shared","local"]);
  const edited = structuredClone(before);
  edited.floors![0].items[1].x = 99;
  const saved = sourceEditorSave(raw,single,before,edited);
  expect(saved.items).toBeUndefined();
  expect(saved.floors![1]).toEqual(raw.floors![1]);
  const restored = sourceEditorView({...b,floors:[ground,upper]},saved);
  expect(restored.floors![0].items[1].x).toBe(99);
  expect(restored.floors![1].items.map(i=>i.id)).toEqual(["upstairs"]);
});
