import { describe, expect, it, vi } from "vitest";
import { findSourceCard, loadFloorplanSource, composeFloorplanSource } from "./floorplan-source";
import type { FloorplanCardConfig, HomeAssistant } from "./types";
import type { AreaFloorplanCardConfig } from "./area-types";
const base: FloorplanCardConfig = {type:'custom:easy-floorplan-card',width:1000,height:600,view:'2d',showViewControls:true,
 floors:[{id:'ground',name:'Ground',walls:[],items:[]},{id:'up',name:'Upstairs',walls:[],items:[]}] as unknown as FloorplanCardConfig['floors']};
const local: AreaFloorplanCardConfig = {type:'custom:easy-floorplan-area-card',source:{dashboard:'home',view:'house'},view:'3d',showViewControls:false};
describe('shared whole floorplans', () => {
 it('finds original cards in stacks, conditional cards and sections', () => {
  const dashboard={views:[{path:'house',sections:[{cards:[{type:'vertical-stack',cards:[{type:'conditional',card:base}]}]}]}]};
  expect(findSourceCard(dashboard,local.source)).toBe(base);
  expect(findSourceCard({views:[{cards:[base]}]},{view:'0'})).toBe(base);
  expect(findSourceCard({views:[{path:'',cards:[base]}]},{view:'0'})).toBe(base);
 });
 it('requires an index for ambiguous views and rejects invalid choices', () => {
  const d={views:[{path:'house',cards:[base,base]}]};
  expect(()=>findSourceCard(d,local.source)).toThrow('several');
  expect(()=>findSourceCard(d,{...local.source,card_index:null} as any)).toThrow('several');
  expect(findSourceCard(d,{...local.source,card_index:1})).toBe(base);
  for(const card_index of [-1,0.5,2]) expect(()=>findSourceCard(d,{...local.source,card_index})).toThrow('not found');
  expect(()=>findSourceCard(d,{view:'missing'})).toThrow('view not found');
  expect(()=>findSourceCard({views:[{path:'house',cards:[local]}]},local.source)).toThrow('not found');
 });
 it('inherits all floors and overrides false values without mutating either input', () => {
  const result=composeFloorplanSource(base,local);
  expect(result).toMatchObject({type:base.type,width:1000,height:600,view:'3d',showViewControls:false});
  expect(result.floors?.map(f => f.id)).toEqual(["ground", "up"]);
  expect(result.source).toBeUndefined();
  result.floors![0].name='Changed';
  expect(base.floors![0].name).toBe('Ground');
  expect(local.source.view).toBe('house');
 });
 it('rejects local geometry instead of silently replacing the shared drawing', () => {
  expect(()=>composeFloorplanSource(base,{...local,walls:[]})).toThrow('Local walls');
 });
 it('reads the selected dashboard and supports the default dashboard', async () => {
  const callWS=vi.fn().mockResolvedValue({views:[{path:'house',cards:[base]}]});
  const hass={callWS} as unknown as HomeAssistant;
  expect(await loadFloorplanSource(hass,local)).toMatchObject({view:'3d'});
  expect(callWS).toHaveBeenLastCalledWith({type:'lovelace/config',url_path:'home'});
  await loadFloorplanSource(hass,{...local,source:{view:'house'}});
  expect(callWS).toHaveBeenLastCalledWith({type:'lovelace/config',url_path:null});
 });
 it('reports unsupported source keys and source read errors', async () => {
  const callWS=vi.fn().mockRejectedValue(new Error('Not authorized'));
  const hass={callWS} as unknown as HomeAssistant;
  await expect(loadFloorplanSource(hass,{...local,source:{...local.source,unsupported_key:'room'} as any})).rejects.toThrow('not supported');
  expect(callWS).not.toHaveBeenCalled();
  await expect(loadFloorplanSource(hass,local)).rejects.toThrow('Not authorized');
 });
});
