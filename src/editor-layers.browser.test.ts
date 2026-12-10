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

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("Layers panel canvas behavior and project persistence", () => {
  it("hides rendered elements and restores the setting after a YAML round-trip", async () => {
    const t = await mount(config());
    expect(t.root.querySelector(".furn-hit")).not.toBeNull();
    expect(t.root.querySelector(".edit-item")).not.toBeNull();

    t.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(t.editor);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Hide Furniture"]')!.click();
    await settle(t.editor);

    // Both the SVG object and its HTML device counterpart are real rendered
    // canvas nodes, and the emitted project still contains the original data.
    expect(t.root.querySelector(".furn-hit")).toBeNull();
    expect(t.root.querySelectorAll(".edit-item")).toHaveLength(2);
    const saved = t.emitted[t.emitted.length - 1]!;
    expect(saved.editor?.layers?.ground?.furniture?.visible).toBe(false);
    expect(saved.floors?.[0]?.furniture).toHaveLength(1);

    const restored = await mount(yamlRoundTrip(saved));
    expect(restored.root.querySelector(".furn-hit")).toBeNull();
    restored.root.querySelector<HTMLButtonElement>("#layers-tab")!.click();
    await settle(restored.editor);
    restored.root.querySelector<HTMLButtonElement>('[aria-label="Show Furniture"]')!.click();
    await settle(restored.editor);
    expect(restored.root.querySelector(".furn-hit")).not.toBeNull();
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
    expect(groupLock.getAttribute("aria-pressed")).toBe("mixed");
    groupLock.click();
    await settle(t.editor);

    const saved = t.emitted[t.emitted.length - 1]!;
    expect(saved.editor?.layers?.ground?.["device:light"]?.locked).toBe(true);
    expect(saved.editor?.layers?.ground?.["device:switch"]?.locked).toBe(true);
    const restored = await mount(yamlRoundTrip(saved));
    pointerClick(restored.root.querySelector<HTMLElement>('.edit-item[style*="65%"] .badge')!, 54);
    await settle(restored.editor);
    expect(restored.root.querySelector(".edit-item.selected")).toBeNull();
    expect(restored.root.querySelector(".furn-hit.selected")).toBeNull();
  });
});
