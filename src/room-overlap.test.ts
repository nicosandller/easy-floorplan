import { expect, it } from "vitest";
import { furnitureFootprint, nearRoom, overlapsRoom } from "./room-overlap";
const room = [{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
it("includes partial and rotated furniture overlaps, not a nearby disjoint footprint", () => {
 const footprint = (x:number, angle=0) => furnitureFootprint({x,y:50,w:40,h:20,angle});
 expect(overlapsRoom(footprint(115),room)).toBe(true);
 expect(overlapsRoom(footprint(120,45),room)).toBe(true);
 expect(overlapsRoom(footprint(125),room)).toBe(false);
 expect(overlapsRoom(footprint(125),room,5)).toBe(true);
 expect(overlapsRoom(footprint(125),room,4)).toBe(false);
});
it("includes crossing edges and a footprint containing the whole room", () => {
 expect(overlapsRoom(furnitureFootprint({x:50,y:50,w:200,h:10,angle:0}),room)).toBe(true);
 expect(overlapsRoom(furnitureFootprint({x:50,y:50,w:200,h:200,angle:0}),room)).toBe(true);
});
it("respects concave gaps and Euclidean corner distances", () => {
 const l=[{x:0,y:0},{x:100,y:0},{x:100,y:20},{x:20,y:20},{x:20,y:100},{x:0,y:100}];
 expect(overlapsRoom(furnitureFootprint({x:60,y:60,w:20,h:20,angle:0}),l)).toBe(false);
 expect(nearRoom({x:103,y:104},room,5)).toBe(true);
 expect(nearRoom({x:103,y:104},room,4)).toBe(false);
});

it("distinguishes touching a shared wall from crossing it", () => {
  const cabinet = (x: number) => furnitureFootprint({ x, y: 50, w: 60, h: 48, angle: 270 });
  expect(overlapsRoom(cabinet(124), room)).toBe(false);
  expect(overlapsRoom(cabinet(124), room, 1)).toBe(true);
  expect(overlapsRoom(cabinet(123.9), room)).toBe(true);
  expect(overlapsRoom(cabinet(76), room)).toBe(true);
});

it("excludes corner-only contact unless a positive tolerance is set", () => {
  const corner = furnitureFootprint({ x: 110, y: 110, w: 20, h: 20 });
  expect(overlapsRoom(corner, room)).toBe(false);
  expect(overlapsRoom(corner, room, 1)).toBe(true);
});
