import { afterEach, expect, it } from "vitest";
import "./floorplan-card";
import "./editor";
import type { FloorplanCard } from "./floorplan-card";
import type { FloorplanCardEditor } from "./editor";
import type { FloorplanCardConfig, Wall } from "./types";
import { finish, sideLabel } from "./wall-finish";

const wall: Wall = { id: "w", x1: 50, y1: 100, x2: 450, y2: 100,
  leftColor: "#f6f2e9", rightColor: "#ab5944", rightTexture: "brick" };
function config(w: Wall, view: "2d" | "3d"): FloorplanCardConfig {
  return { type: "custom:easy-floorplan-card", width: 500, height: 300, wallHeight: 140, view,
    floors: [{ id: "a", name: "A", walls: [w], items: [], areas: [], furniture: [], texts: [], trackers: [],
      openings: [{ id: "o", type: "window", x: 250, y: 100, length: 80, angle: 0 }] }] };
}
async function mount(c: FloorplanCardConfig) {
  const card = document.createElement("easy-floorplan-card") as FloorplanCard;
  card.setConfig(c);
  card.hass = { states: {}, entities: {} } as FloorplanCard["hass"];
  document.body.append(card);
  await card.updateComplete;
  return card.shadowRoot!;
}
afterEach(() => { document.body.innerHTML = ""; });

it("shows both finishes on a masked 2D wall", async () => {
  const root = await mount(config(wall, "2d"));
  const stops = root.querySelectorAll("linearGradient[id*='finish'] stop");
  expect([...stops].map(s => s.getAttribute("stop-color"))).toEqual(["#f6f2e9", "#ab5944"]);
  expect(root.querySelector(".fp-wall")?.getAttribute("mask")).toContain("url(");
});

it.each(["brick", "tile", "wood", "concrete"] as const)("shares one %s pattern across a window", async texture => {
  const root = await mount(config({ ...wall, rightTexture: texture }, "3d"));
  const patterns = root.querySelectorAll("pattern[id*='finish']");
  expect(patterns).toHaveLength(1);
  const painted = root.querySelectorAll(".fp-iso-face[style*='url']");
  expect(painted.length).toBeGreaterThan(2);
  expect(root.querySelector(".fp-iso-sill .fp-iso-face[style*='url']")).toBeTruthy();
  expect(root.querySelector(".fp-iso-top[style*='url']")).toBeNull();
});

it("shows the other side when the direction reverses", async () => {
  const root = await mount(config({ ...wall, x1: 450, x2: 50 }, "3d"));
  expect(root.querySelector(".fp-iso-wall .fp-iso-face[style*='#f6f2e9']")).toBeTruthy();
  expect(root.querySelector("pattern[id*='finish']")).toBeNull();
});

it("ignores invalid paint and respects line art", async () => {
  expect(finish({ ...wall, leftColor: "url(https://example.com)" }, "left")).toBeUndefined();
  expect(sideLabel(wall, "left")).toBe("Left · top");
  const root = await mount({ ...config(wall, "3d"), appearance: "line-art" });
  expect(root.querySelector("pattern[id*='finish']")).toBeNull();
});

it("edits one side without overwriting the opposite finish", async () => {
  const ed = document.createElement("easy-floorplan-card-editor") as FloorplanCardEditor;
  ed.hass = { states: {}, entities: {} } as FloorplanCardEditor["hass"];
  ed.setConfig(config(wall, "2d"));
  document.body.append(ed);
  await ed.updateComplete;
  (ed as unknown as { _selection: unknown[] })._selection = [{ kind: "wall", id: "w" }];
  await ed.updateComplete;
  const select = ed.shadowRoot!.querySelector<HTMLSelectElement>("#leftTexture")!;
  let saved: FloorplanCardConfig | undefined;
  ed.addEventListener("config-changed", e => { saved = (e as CustomEvent).detail.config; });
  select.value = "wood";
  select.dispatchEvent(new Event("change"));
  await ed.updateComplete;
  expect(saved?.floors?.[0].walls[0]).toMatchObject({ ...wall, leftTexture: "wood" });
});
