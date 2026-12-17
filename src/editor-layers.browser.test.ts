/**
 * Layer behavior through the real editor canvas in Chromium. The pointer
 * gestures land on rendered overlays and pass through the editor's geometric
 * hit-testing path; state is checked after serializing and reloading the
 * config the editor emitted.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { dump, load, YAML11_SCHEMA } from "js-yaml";
import "./editor";
import type { FloorplanCardEditor } from "./editor";
import type { FloorplanCardConfig } from "./types";

function config(): FloorplanCardConfig {
  return {
    type: "custom:easy-floorplan-card",
    width: 800,
    height: 500,
    snap: 0,
    floors: [{
      id: "ground",
      name: "Ground",
      walls: [{ id: "wall-1", x1: 40, y1: 80, x2: 700, y2: 80 }],
      openings: [],
      items: [
        { id: "lamp", entity: "light.lamp", kind: "light", x: 300, y: 250 },
        { id: "switch", entity: "switch.fan", kind: "switch", x: 520, y: 250 },
      ],
      texts: [],
      furniture: [{ id: "table", type: "table", x: 300, y: 250, w: 100, h: 80 }],
      trackers: [],
      areas: [],
    }],
  };
}

async function settle(editor: FloorplanCardEditor): Promise<void> {
  await editor.updateComplete;
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  await editor.updateComplete;
}

async function mount(value: FloorplanCardConfig) {
  const editor = document.createElement("easy-floorplan-card-editor") as FloorplanCardEditor;
  editor.style.width = "1200px";
  editor.hass = { states: {}, entities: {} } as unknown as FloorplanCardEditor["hass"];
  editor.setConfig(value);
  document.body.append(editor);
  await settle(editor);
  const emitted: FloorplanCardConfig[] = [];
  editor.addEventListener("config-changed", (event) => {
    emitted.push((event as CustomEvent<{ config: FloorplanCardConfig }>).detail.config);
  });
  const root = editor.shadowRoot!;
  return { editor, root, emitted };
}

function pointerClick(target: Element, pointerId = 51): void {
  const rect = target.getBoundingClientRect();
  const options = {
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2,
    pointerId,
    pointerType: "mouse",
    isPrimary: true,
    button: 0,
    bubbles: true,
    composed: true,
    cancelable: true,
  } as const;
  target.dispatchEvent(new PointerEvent("pointerdown", { ...options, buttons: 1 }));
  target.dispatchEvent(new PointerEvent("pointerup", { ...options, buttons: 0 }));
}

function yamlRoundTrip(value: FloorplanCardConfig): FloorplanCardConfig {
  return load(dump(value, { schema: YAML11_SCHEMA, noRefs: true }), { schema: YAML11_SCHEMA }) as FloorplanCardConfig;
}

function latest<T>(values: readonly T[]): T | undefined {
  return values[values.length - 1];
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("Layers panel canvas behavior and project persistence", () => {
  it("creates default layers_options when they are omitted", async () => {
    const t = await mount(config());
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>("#layers-page-options")!.click();
    await settle(t.editor);
    for (const group of ["structure", "devices", "objects", "annotations"] as const) {
      expect(t.root.querySelector<HTMLElement & { value: number }>(`#layer-opacity-${group}`)?.value).toBe(20);
      const title = group[0]!.toUpperCase() + group.slice(1);
      expect(t.root.querySelector<HTMLElement & { checked: boolean }>(
        `ha-switch[aria-label="Exclude ${title} from rendering when hidden"]`,
      )?.checked).toBe(false);
    }
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
  });

  it("edits persisted visibility options in nested tabs without disrupting inspector navigation", async () => {
    const value = config();
    value.editor = { layers_options: { visibility: { objects: { opacity: 0.47, exclude: true } } } };
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);

    const optionsTab = t.root.querySelector<HTMLButtonElement>("#layers-page-options")!;
    t.root.querySelector<HTMLButtonElement>("#layers-page-layers")!.focus();
    t.root.querySelector<HTMLButtonElement>("#layers-page-layers")!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }),
    );
    await settle(t.editor);
    expect(t.root.querySelector<HTMLButtonElement>("#layers-page-options")?.getAttribute("aria-selected")).toBe("true");
    expect(t.root.querySelector<HTMLButtonElement>("#layers-tab")?.getAttribute("aria-selected")).toBe("true");
    expect(t.root.activeElement).toBe(optionsTab);

    const opacity = t.root.querySelector<HTMLElement & { value: number }>("#layer-opacity-objects")!;
    expect(opacity.value).toBe(47);
    opacity.value = 73;
    opacity.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers_options?.visibility?.objects).toEqual({ opacity: 0.73, exclude: true });

    const exclude = t.root.querySelector<HTMLElement & { checked: boolean }>(
      'ha-switch[aria-label="Exclude Objects from rendering when hidden"]',
    )!;
    expect(exclude.checked).toBe(true);
    exclude.checked = false;
    exclude.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers_options?.visibility?.objects).toEqual({ opacity: 0.73, exclude: false });
    expect(t.root.querySelector<HTMLElement>(".layer-options-help")?.textContent).toContain("At 0%, a layer remains part of the scene");

    t.root.querySelector<HTMLButtonElement>("#project-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLButtonElement>("#layers-page-options")?.getAttribute("aria-selected")).toBe("true");
    t.root.querySelector<HTMLButtonElement>("#selection-tab")!.click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLButtonElement>("#selection-tab")?.getAttribute("aria-selected")).toBe("true");
  });

  it("toggles group visibility without changing its configured opacity", async () => {
    const value = config();
    value.floors![0].trackers = [{ id: "zone", x: 120, y: 120, w: 100, h: 60 }];
    value.editor = { layers_options: { visibility: { objects: { opacity: 0.47, exclude: false } } } };
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);

    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground?.objects?.visible).toBe(false);
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture).toBeUndefined();
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"] ha-icon')?.getAttribute("icon")).toBe("mdi:eye-off-outline");
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.47");
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("pointer-events")).toBe("none");
    expect(t.root.querySelector<SVGElement>(".tracker-hit")?.parentElement?.getAttribute("opacity")).toBe("0.47");
    expect(t.root.querySelector<SVGElement>(".tracker-hit")?.parentElement?.getAttribute("pointer-events")).toBe("none");

    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground).toBeUndefined();
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("pointer-events")).toBe("auto");
    expect(t.root.querySelector<SVGElement>(".tracker-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
    expect(t.root.querySelector<SVGElement>(".tracker-hit")?.parentElement?.getAttribute("pointer-events")).toBe("auto");

    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers_options?.visibility?.objects?.opacity).toBe(0.47);
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.47");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers_options?.visibility?.objects?.opacity).toBe(0.47);
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
  });

  it("keeps parent and child visibility independent on every floor", async () => {
    const value = config();
    const upper = structuredClone(value.floors![0]);
    upper.id = "upper";
    upper.name = "Upper";
    value.floors!.push(upper);
    value.editor = { layers: {
      ground: { objects: { visible: false, locked: true }, furniture: { visible: false, locked: true } },
      upper: { objects: { visible: true }, furniture: { visible: true } },
    } };
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);

    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground?.objects).toEqual({ locked: true });
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture).toEqual({ visible: false, locked: true });
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.2");

    const floorPicker = t.root.querySelector<HTMLSelectElement>("#editing-floor")!;
    floorPicker.value = "upper";
    floorPicker.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
    const upperGroupLock = t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Objects"]')!;
    expect(upperGroupLock.getAttribute("aria-pressed")).toBe("false");
    upperGroupLock.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Objects"]')!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.upper?.objects?.visible).toBe(false);
    expect(latest(t.emitted)?.editor?.layers?.upper?.furniture?.visible).toBeUndefined();

    floorPicker.value = "ground";
    floorPicker.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.2");
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Objects"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("dims only the child icon controlled by each category state", async () => {
    const value = config();
    value.editor = { layers: { ground: {
      objects: { visible: false, locked: false },
      furniture: { visible: false, locked: true },
    } } };
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);

    const iconOpacity = (label: string) => t.root.querySelector<HTMLElement>(`[aria-label="${label}"] ha-icon`)!.style.opacity;
    expect(iconOpacity("Show Furniture")).toBe("0.5");
    expect(iconOpacity("Unlock Furniture selection")).toBe("1");

    t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Objects"]')!.click();
    await settle(t.editor);
    expect(iconOpacity("Show Furniture")).toBe("0.5");
    expect(iconOpacity("Unlock Furniture selection")).toBe("0.5");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Objects"]')!.click();
    await settle(t.editor);
    expect(iconOpacity("Show Furniture")).toBe("0.5");
    expect(iconOpacity("Unlock Furniture selection")).toBe("1");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(iconOpacity("Show Furniture")).toBe("1");
    expect(iconOpacity("Unlock Furniture selection")).toBe("1");

    // Category changes preserve explicit child settings; child controls still
    // update their own values normally once the parent is restored.
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture).toEqual({ visible: false, locked: true });
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture?.visible).toBeUndefined();
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture).toEqual({ locked: true });
    t.root.querySelector<HTMLButtonElement>('[aria-label="Unlock Furniture selection"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture).toBeUndefined();
  });

  it("uses exclude only when hidden and still renders shown excluded groups", async () => {
    const value = config();
    value.editor = { layers_options: { visibility: { objects: { opacity: 0.8, exclude: true } } } };
    const t = await mount(value);
    expect(t.root.querySelector(".furn-hit")).not.toBeNull();
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"] ha-icon')?.getAttribute("icon")).toBe("mdi:eye-plus");
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"] ha-icon')?.getAttribute("icon")).toBe("mdi:eye-plus");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground?.objects?.visible).toBe(false);
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture?.visible).toBeUndefined();
    expect(t.root.querySelector(".furn-hit")).toBeNull();
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"] ha-icon')?.getAttribute("icon")).toBe("mdi:eye-remove-outline");
    // Hiding the parent does not change the child state: the child remains
    // shown (eye-plus icon) until its own visibility control is toggled.
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"] ha-icon')?.getAttribute("icon")).toBe("mdi:eye-plus");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"]')!.click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"] ha-icon')?.getAttribute("icon")).toBe("mdi:eye-remove-outline");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"]')!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    expect(t.root.querySelector(".furn-hit")).not.toBeNull();
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
  });

  it("shows a locked cursor and lock indicator for locked panels and blocks dragging", async () => {
    const value = config();
    value.floors![0].panels = [{ id: "info", x: 120, y: 120, metrics: [] }];
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Annotations"]')!.click();
    await settle(t.editor);

    const panel = t.root.querySelector<HTMLElement>(".edit-panel")!;
    expect(getComputedStyle(panel).cursor).toBe("default");
    expect(t.root.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Annotations"]')?.getAttribute("aria-pressed")).toBe("true");
    pointerClick(panel);
    await settle(t.editor);
    expect(panel.classList.contains("selected")).toBe(false);
  });

  it("gives hidden area, roof, device, and tracker geometry a non-move cursor and rejects it", async () => {
    const value = config();
    value.floors![0].areas = [{ id: "room", points: [{ x: 50, y: 150 }, { x: 150, y: 150 }, { x: 150, y: 250 }, { x: 50, y: 250 }] }];
    value.floors![0].roofs = [{
      id: "roof", type: "flat", height: 60,
      points: [{ x: 400, y: 150 }, { x: 500, y: 150 }, { x: 500, y: 250 }, { x: 400, y: 250 }],
    }];
    value.floors![0].trackers = [{ id: "zone", x: 600, y: 150, w: 80, h: 60 }];
    value.editor = { layers: { ground: {
      areas: { visible: false }, roofs: { visible: false }, "device:light": { visible: false }, trackers: { visible: false },
    } } };
    const t = await mount(value);
    const cases = [
      ["area", "room", ".area-hit"], ["roof", "roof", ".roof-hit"],
      ["item", "lamp", ".edit-item"], ["tracker", "zone", ".tracker-hit"],
    ] as const;
    for (const [kind, , selector] of cases) {
      const element = t.root.querySelector<HTMLElement>(selector)!;
      expect(getComputedStyle(element).cursor).toBe("default");
      pointerClick(element);
      await settle(t.editor);
      // The hidden lamp overlaps the unlocked table, so pointer picking should
      // fall through to the table instead of selecting the hidden device.
      if (kind === "item") expect(t.root.querySelector(".furn-hit.selected")).not.toBeNull();
      else expect(t.root.querySelector(`${selector}.selected`)).toBeNull();
    }
  });

  it("repeatedly toggles an individual layer without changing parent visibility or opacity", async () => {
    const value = config();
    value.editor = { layers_options: { visibility: { objects: { opacity: 0.4, exclude: false } } } };
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);

    t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers?.ground?.furniture?.visible).toBe(false);
    expect(latest(t.emitted)?.editor?.layers?.ground?.objects).toBeUndefined();
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.4");
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("pointer-events")).toBe("none");

    t.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers).toBeUndefined();
    expect(latest(t.emitted)?.editor?.layers_options?.visibility?.objects).toEqual({ opacity: 0.4, exclude: false });
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("pointer-events")).toBe("auto");

    t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"]')!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"]')!.click();
    await settle(t.editor);
    expect(latest(t.emitted)?.editor?.layers_options?.visibility?.objects?.opacity).toBe(0.4);
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
  });

  it("keeps configured zero in YAML and renders hidden geometry at effective opacity 0.01", async () => {
    const value = config();
    value.editor = {
      layers: { ground: { objects: { visible: false } } },
      layers_options: { visibility: { objects: { opacity: 0, exclude: false } } },
    };
    const t = await mount(value);
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>("#layers-page-options")!.click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLElement & { value: number }>("#layer-opacity-objects")?.value).toBe(0);
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.01");
    t.root.querySelector<HTMLButtonElement>("#layers-page-layers")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Show/hide all Objects"]')!.click();
    await settle(t.editor);
    const saved = latest(t.emitted)!;
    expect(yamlRoundTrip(saved).editor?.layers_options?.visibility?.objects?.opacity).toBe(0);
  });
  it("applies all lock cursors independently to DOM items and SVG hit targets", async () => {
    for (const state of [
      { itemLocked: false, layerLocked: false, cursor: "move" },
      { itemLocked: true, layerLocked: false, cursor: "pointer" },
      { itemLocked: true, layerLocked: true, cursor: "default" },
    ]) {
      const value = config();
      value.floors![0].items[0].locked = state.itemLocked;
      value.floors![0].walls[0].locked = state.itemLocked;
      const t = await mount(value);
      if (state.layerLocked) {
        t.root.querySelector<HTMLButtonElement>('#layers-tab')!.click();
        await settle(t.editor);
        t.root.querySelector<HTMLButtonElement>('[aria-label="Lock Light selection"]')!.click();
        await settle(t.editor);
        t.root.querySelector<HTMLButtonElement>('[aria-label="Lock Walls selection"]')!.click();
        await settle(t.editor);
      }
      const item = t.root.querySelector<HTMLElement>('.edit-item[style*="37.5%"]')!;
      const svgHit = t.root.querySelector<SVGElement>(".wall-hit")!;
      expect(getComputedStyle(item).cursor).toBe(state.cursor);
      // Force the category-specific resize class used by side-wall edges to
      // prove the lock override beats a more specific SVG cursor declaration.
      svgHit.classList.add("side-wall-edge", "ns");
      expect(getComputedStyle(svgHit).cursor).toBe(
        state.layerLocked ? "default" : state.itemLocked ? "pointer" : "ns-resize",
      );
      svgHit.classList.remove("side-wall-edge", "ns");
      expect(getComputedStyle(svgHit).cursor).toBe(state.cursor);
      if (state.layerLocked) {
        expect(svgHit.classList.contains("layer-locked-cursor")).toBe(true);
      } else if (state.itemLocked) {
        expect(svgHit.classList.contains("item-locked-cursor")).toBe(true);
      } else {
        expect(svgHit.classList.contains("layer-locked-cursor")).toBe(false);
        expect(svgHit.classList.contains("item-locked-cursor")).toBe(false);
      }
    }
  });

  it("applies lock-aware cursors to text overlays", async () => {
    for (const state of [
      { itemLocked: false, layerLocked: false, cursor: "move" },
      { itemLocked: true, layerLocked: false, cursor: "pointer" },
      { itemLocked: true, layerLocked: true, cursor: "default" },
    ]) {
      const value = config();
      value.floors![0].texts = [{ id: "label", x: 100, y: 100, text: "Label", locked: state.itemLocked }];
      const t = await mount(value);
      if (state.layerLocked) {
        t.root.querySelector<HTMLButtonElement>('#layers-tab')!.click();
        await settle(t.editor);
        t.root.querySelector<HTMLButtonElement>('[aria-label="Lock Labels / Text selection"]')!.click();
        await settle(t.editor);
      }
      const text = t.root.querySelector<HTMLElement>('.edit-text[style*="12.5%"]')!;
      expect(getComputedStyle(text).cursor).toBe(state.cursor);
    }
  });
  
  it("hides rendered elements and restores the setting after a YAML round-trip", async () => {
    const t = await mount(config());
    expect(t.root.querySelector(".furn-hit")).not.toBeNull();
    expect(t.root.querySelector(".edit-item")).not.toBeNull();

    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"]')!.click();
    await settle(t.editor);

    // Hidden elements remain in the DOM at configured ghost opacity, and the
    // emitted project still contains their original data.
    expect(t.root.querySelector<SVGElement>(".furn-hit")).not.toBeNull();
    expect(t.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.2");
    expect(t.root.querySelectorAll(".edit-item")).toHaveLength(2);
    const saved = t.emitted[t.emitted.length - 1]!;
    expect(saved.editor?.layers?.ground?.furniture?.visible).toBe(false);
    expect(saved.editor?.layers_options?.visibility?.objects).toEqual({ opacity: 0.2, exclude: false });
    expect(saved.floors?.[0]?.furniture).toHaveLength(1);

    const restored = await mount(yamlRoundTrip(saved));
    expect(restored.root.querySelector(".furn-hit")).not.toBeNull();
    expect(restored.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBe("0.2");
    restored.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(restored.editor);
    restored.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"]')!.click();
    await settle(restored.editor);
    expect(restored.root.querySelector(".furn-hit")).not.toBeNull();
    expect(restored.root.querySelector<SVGElement>(".furn-hit")?.parentElement?.getAttribute("opacity")).toBeNull();
  });

  it("clears a locked selection, filters real canvas hit-testing, and persists individual and group locks", async () => {
    const t = await mount(config());
    const lamp = t.root.querySelector<HTMLElement>('.edit-item[style*="37.5%"] .badge')!;
    pointerClick(lamp);
    await settle(t.editor);
    expect(t.root.querySelector('.edit-item[style*="37.5%"]')?.classList.contains("selected")).toBe(true);

    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Lock Light selection"]')!.click();
    await settle(t.editor);
    expect(t.root.querySelector(".edit-item.selected")).toBeNull();
    expect(t.emitted[t.emitted.length - 1]?.editor?.layers?.ground?.["device:light"]?.locked).toBe(true);

    // The device and table overlap. The real overlay handler asks the real
    // editor geometry picker for candidates; the locked badge is filtered,
    // while the unlocked table under it still becomes selected.
    pointerClick(t.root.querySelector<HTMLElement>('.edit-item[style*="37.5%"] .badge')!, 52);
    await settle(t.editor);
    expect(t.root.querySelector(".edit-item.selected")).toBeNull();
    expect(t.root.querySelector(".furn-hit.selected")).not.toBeNull();

    // Locking one device kind leaves the other kind interactive.
    pointerClick(t.root.querySelector<HTMLElement>('.edit-item[style*="65%"] .badge')!, 53);
    await settle(t.editor);
    expect(t.root.querySelector('.edit-item[style*="65%"].selected')).not.toBeNull();
    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    const devices = [...t.root.querySelectorAll<HTMLElement>(".layer-group")].find((el) => el.textContent?.includes("Devices"))!;
    const groupLock = devices.querySelector<HTMLButtonElement>('[aria-label="Lock/unlock all Devices"]')!;
    expect(groupLock.getAttribute("aria-pressed")).toBe("false");
    groupLock.click();
    await settle(t.editor);

    const saved = t.emitted[t.emitted.length - 1]!;
    expect(saved.editor?.layers?.ground?.["device:light"]?.locked).toBe(true);
    expect(saved.editor?.layers?.ground?.devices?.locked).toBe(true);
    expect(saved.editor?.layers?.ground?.["device:switch"]?.locked).toBeUndefined();
    const restored = await mount(yamlRoundTrip(saved));
    pointerClick(restored.root.querySelector<HTMLElement>('.edit-item[style*="65%"] .badge')!, 54);
    await settle(restored.editor);
    expect(restored.root.querySelector(".edit-item.selected")).toBeNull();
    expect(restored.root.querySelector(".furn-hit.selected")).toBeNull();
  });
});
