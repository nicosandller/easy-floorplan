import type { AreaFloorplanCardConfig } from "./area-types";
import type { FloorplanCardConfig } from "./types";
import { afterEach, describe, expect, it, vi } from "vitest";
import "./floorplan-card";
import "./editor";
import "./area-card";
import "./area-editor";
import type { AreaFloorplanCard } from "./area-card";
import type { HomeAssistant } from "./types";

const source = (): FloorplanCardConfig => ({ type: "custom:easy-floorplan-card", width: 400, height: 200,
  areas: [{ id: "room", points: [{ x: 0, y: 0 }, { x: 180, y: 0 }, { x: 180, y: 180 }, { x: 0, y: 180 }] }],
  walls: [{ id: "wall", x1: 0, y1: 0, x2: 400, y2: 0 }],
  items: [{ id: "inside", kind: "light", entity: "light.inside", x: 50, y: 50 },
    { id: "outside", kind: "light", entity: "light.outside", x: 300, y: 50 }],
});
const local = (view: "2d" | "3d" = "2d"): AreaFloorplanCardConfig => ({ type: "custom:easy-floorplan-area-card", view,
  source: { dashboard: "lovelace-home", view: "house", plan_area: "room" },
  items: [{ id: "extra", kind: "sensor", entity: "sensor.extra", x: 80, y: 80 }],
} as AreaFloorplanCardConfig);
const configOf = (card: AreaFloorplanCard) => (card as unknown as { _config?: FloorplanCardConfig })._config;
function host(callWS = vi.fn().mockResolvedValue({ views: [{ path: "house", cards: [source()] }] })) {
  const card = document.createElement("easy-floorplan-area-card") as AreaFloorplanCard;
  const hass = { callWS: (message: {type: string}) => message.type === "lovelace/dashboards/list" ? Promise.resolve([]) : callWS(message), states: {}, entities: {}, formatEntityState: (s: { state: string }) => s.state } as unknown as HomeAssistant;
  card.hass = hass;
  return { card, hass, callWS };
}
afterEach(() => { document.body.innerHTML = ""; });

describe("source card", () => {
  it.each(["2d", "3d"] as const)("renders only the selected room and local items in %s", async (view) => {
    const { card, callWS } = host();
    card.setConfig(local(view)); document.body.append(card);
    await vi.waitFor(() => expect(configOf(card)?.floors).toHaveLength(1));
    await card.updateComplete;
    await (card as any)._card.updateComplete;
    expect(configOf(card)!.floors![0].items.map((i) => i.id)).toEqual(["inside", "extra"]);
    expect((card as any)._card.shadowRoot!.querySelectorAll(".fp-item")).toHaveLength(2);
    expect(!!(card as any)._card.shadowRoot!.querySelector(".fp-iso")).toBe(view === "3d");
    card.hass = { ...card.hass!, states: {} };
    await card.updateComplete;
    await (card as any)._card.updateComplete;
    expect(callWS).toHaveBeenCalledTimes(1);
  });
  it("uses the normal canvas and item editor without copying inherited data", async () => {
    const { hass } = host();
    const editor = document.createElement("easy-floorplan-area-card-editor") as any;
    editor.hass = hass;
    editor.setConfig(local()); document.body.append(editor);
    await vi.waitFor(() => expect(editor._base).toBeDefined());
    await editor.updateComplete;
    await editor._editor?.updateComplete;
    expect(editor._editor.shadowRoot.querySelector(".stage")).not.toBeNull();
    expect(editor.shadowRoot.textContent).toContain("Source dashboard");
    const items = editor._editor._config.floors[0].items;
    expect(items.find((i: any) => i.id === "inside").locked).toBe(true);
    expect(items.find((i: any) => i.id === "extra").locked).not.toBe(true);
    let saved: FloorplanCardConfig | undefined;
    editor.addEventListener("config-changed", (e: CustomEvent) => { saved = e.detail.config; });
    editor._editor._updateItem("extra", { x: 90, name: "Local sensor" });
    expect(saved?.source).toEqual(local().source);
    expect(saved?.items?.[0]).toMatchObject({ id: "extra", x: 90, name: "Local sensor" });
    expect(saved?.floors).toBeUndefined();
    expect(saved?.width).toBeUndefined();
    editor.setConfig(saved);
    editor._editor._patchConfig({ view: "3d" });
    expect(saved?.view).toBe("3d");
    editor._editor._updateItem("inside", { x: 999 });
    expect(editor._editor._config.floors[0].items.find((i: any) => i.id === "inside").x).toBe(50);
    expect(saved?.items?.map((i) => i.id)).toEqual(["extra"]);
  });
  it("keeps newly added room devices visible and movable in source coordinates", async () => {
    const shifted = source();
    shifted.areas![0].points.forEach(p => { p.x += 800; p.y += 600; });
    shifted.items = [];
    const { hass } = host(vi.fn().mockResolvedValue({ views: [{ path: "house", cards: [shifted] }] }));
    const editor = document.createElement("easy-floorplan-area-card-editor") as any;
    editor.hass = hass;
    editor.setConfig({ ...local(), items: [] }); document.body.append(editor);
    await vi.waitFor(() => expect(editor._base).toBeDefined());
    let saved: any;
    editor.addEventListener("config-changed", (e: CustomEvent) => { saved = e.detail.config; });
    editor._editor._addItem("light");
    const item = editor._editor._config.floors[0].items[0];
    expect(item).toMatchObject({ x: 100, y: 100 });
    expect(saved.items[0]).toMatchObject({ x: 900, y: 700 });
    editor._editor._updateItem(item.id, { x: 60, y: 70 });
    expect(saved.items[0]).toMatchObject({ x: 860, y: 670 });
    expect(editor._editor._config.floors[0].items[0]).toMatchObject({ x: 60, y: 70 });
    editor.remove();
  });

  it("frames only the selected room in 3D rather than the full source canvas", async () => {
    const shifted = source();
    shifted.width = 2200; shifted.height = 1300;
    shifted.areas![0].points.forEach(p => { p.x += 800; p.y += 600; });
    shifted.items = []; shifted.walls = [];
    const { card } = host(vi.fn().mockResolvedValue({ views: [{ path: "house", cards: [shifted] }] }));
    card.setConfig({ ...local("3d"), items: [] }); document.body.append(card);
    await vi.waitFor(() => expect(configOf(card)?.floors).toHaveLength(1));
    await card.updateComplete;
    await (card as any)._card.updateComplete;
    expect(configOf(card)).toMatchObject({ width: 180, height: 180 });
    expect(configOf(card)!.floors![0].areas[0].points[0]).toEqual({ x: 0, y: 0 });
    expect((card as any)._card._shownZoom).toMatchObject({ scale: 1, txPercent: 0, tyPercent: 0 });
  });

});

it.each(['2d', '3d'] as const)('respects local canvas dimensions in %s', async view => {
 const {card} = host();
 card.setConfig({...local(view), width:500, height:350}); document.body.append(card);
 await vi.waitFor(() => expect(configOf(card)).toMatchObject({width:500,height:350}));
 expect(configOf(card)!.floors![0].areas[0].points[0]).toEqual({x:160,y:85});
});

it.each([{view:'2d',overlayScale:'fixed'},{view:'2d',overlayScale:'plan'},{view:'3d',overlayScale:'fixed'},{view:'3d',overlayScale:'plan'}] as const)('reserves visible label ink and gap in $view with $overlayScale overlays', async ({view,overlayScale}) => {
 const drawing = source(); drawing.items = [{id:'edge',entity:'light.edge',kind:'light',x:180,y:90,name:'A long label outside the room',showName:true,labelPosition:'right'}];
 const {card} = host(vi.fn().mockResolvedValue({views:[{path:'house',cards:[drawing]}]}));
 card.style.cssText = 'display:block;width:600px;height:400px';
 card.setConfig({...local(view), items:[], overlayScale}); document.body.append(card);
 await vi.waitFor(() => {
   const child = (card as any)._card as HTMLElement;
   expect(child.style.getPropertyValue('--area-overlay-padding')).not.toBe('');
   const shell = child.shadowRoot!.querySelector('ha-card')!.getBoundingClientRect();
   const elements = child.shadowRoot!.querySelectorAll('.fp-item, .fp-item *');
   for (const element of elements) {
     const r = element.getBoundingClientRect();
     if (r.width && r.height) expect(r.right).toBeLessThanOrEqual(shell.right + 1);
   }
 });
});


it("opens preview room YAML, retains its dropdown selection and emits the canonical key", async () => {
 const {hass} = host();
 const editor = document.createElement("easy-floorplan-area-card-editor") as any;
 editor.hass = hass;
 let saved: AreaFloorplanCardConfig | undefined;
 editor.addEventListener("config-changed", (event: CustomEvent) => { saved = event.detail.config; });
 editor.setConfig({...local(), source:{dashboard:"lovelace-home", view:"house", area_id:"room"}});
 document.body.append(editor);
 await vi.waitFor(() => expect(saved?.source).toEqual({dashboard:"lovelace-home",view:"house",plan_area:"room"}));
 await vi.waitFor(() => expect(editor._view?.floors[0].areas).toHaveLength(1));
 await editor.updateComplete;
 const roomSelect = Array.from(editor.shadowRoot.querySelectorAll("label")).find((label:any) => label.textContent.includes("Source room")) as HTMLLabelElement;
 const select = roomSelect.querySelector("select")!;
 expect(select.value).toBe("room");
 select.value=""; select.dispatchEvent(new Event("change",{bubbles:true}));
 expect(saved?.source).not.toHaveProperty("area_id");
 expect(saved?.source).not.toHaveProperty("plan_area");
});

it("warns about absent floors while keeping the remaining drawing editable", async () => {
  const {hass} = host();
  const editor = document.createElement("easy-floorplan-area-card-editor") as any;
  editor.hass = hass;
  editor.setConfig({...local(), floors:[{id:"upper",items:[{...local().items![0],id:"missing"}]}]});
  document.body.append(editor);
  await vi.waitFor(() => expect(editor.shadowRoot.textContent).toContain("missing source floors (upper)"));
  expect(editor._view.floors[0].items.map((i: {id:string}) => i.id)).toEqual(["inside","extra"]);
});
