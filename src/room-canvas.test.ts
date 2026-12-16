import type { FloorplanCardConfig } from "./types";
import { expect, it } from "vitest";
import { roomCanvas } from "./room-canvas";

it("fits a far-away room without changing source data or relative positions", () => {
 const source = { type: "custom:easy-floorplan-card", width: 2200, height: 1300,
 areas: [{ id: "room", points: [{x:800,y:600},{x:1100,y:600},{x:1100,y:1000},{x:800,y:1000}] }],
 items: [{id:"badge", x:900,y:700}], walls: [{id:"wall",x1:800,y1:600,x2:1100,y2:600}],
 } as FloorplanCardConfig;
 const view = roomCanvas(source, "room");
 expect([view.width,view.height]).toEqual([300,400]);
 expect(view.floors![0].items[0]).toMatchObject({x:100,y:100});
 expect(view.floors![0].walls[0]).toMatchObject({x1:0,y1:0,x2:300,y2:0});
 expect(source.items![0].x).toBe(900);
 expect(roomCanvas(source)).toBe(source);
});

it("reserves tolerance even without objects and honours only explicit local dimensions", () => {
 const config = { type: "custom:easy-floorplan-area-card", width: 2200, height: 1300,
 areaOffset: { device: 10, furniture: 20 },
 areas: [{id:"room", points:[{x:800,y:600},{x:900,y:600},{x:900,y:700},{x:800,y:700}]}]
 } as FloorplanCardConfig;
 const automatic = roomCanvas(config, "room");
 expect([automatic.width, automatic.height]).toEqual([140,140]);
 expect(automatic.floors![0].areas[0].points[0]).toEqual({x:20,y:20});
 const explicit = roomCanvas(config, "room", {width:300});
 expect([explicit.width, explicit.height]).toEqual([300,140]);
 expect(explicit.floors![0].areas[0].points[0]).toEqual({x:100,y:20});
 expect(roomCanvas(config,"room", {width:NaN,height:-1})).toEqual(automatic);
});
