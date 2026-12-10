import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "@vitest/browser/context";
import "./editor";
import type { FloorplanCardEditor } from "./editor";
import type { FloorplanCardConfig } from "./types";

const config = (): FloorplanCardConfig => ({
  type: "custom:easy-floorplan-card", title: "Workspace test", width: 1000, height: 1200,
  floors: [{
    id: "ground", name: "Ground", walls: [], openings: [], areas: [],
    items: [], texts: [], trackers: [],
    furniture: [{ id: "sofa", type: "sofa", x: 200, y: 200, w: 180, h: 80 }],
  }],
});

async function settle(editor: FloorplanCardEditor) {
  await editor.updateComplete;
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  await editor.updateComplete;
}

async function mount(width: number) {
  const editor = document.createElement("easy-floorplan-card-editor") as FloorplanCardEditor;
  editor.style.width = `${width}px`;
  editor.setConfig(config());
  document.body.append(editor);
  await settle(editor);
  const root = editor.shadowRoot!;
  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  return { editor, root, el, rect: (selector: string) => el(selector).getBoundingClientRect() };
}

afterEach(() => { document.body.innerHTML = ""; vi.unstubAllGlobals(); });

describe("responsive editor workspace", () => {
  it("docks the tools and inspector beside a fully visible tall plan", async () => {
    const t = await mount(1300);
    expect(t.rect(".tool-rail").right).toBeLessThanOrEqual(t.rect(".canvas-column").left + 1);
    expect(t.rect(".canvas-column").right).toBeLessThanOrEqual(t.rect(".side").left + 1);
    expect(t.rect(".canvas-wrap").width).toBeGreaterThan(500);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
    expect(t.rect(".stage").width).toBeLessThanOrEqual(t.el(".canvas-wrap").clientWidth + 1);
  });

  it.each([320, 360, 560, 740])("keeps controls and selected properties inside a %ipx editor", async (width) => {
    const t = await mount(width);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    expect(t.el(".side").checkVisibility()).toBe(false);
    expect(t.el(".tool-compact").checkVisibility()).toBe(true);
    expect(t.root.querySelectorAll(".tool-compact option")).toHaveLength(9);
    for (const button of t.root.querySelectorAll<HTMLElement>(".toolbar button, .canvas-heading button, .canvas-heading select")) {
      const r = button.getBoundingClientRect();
      expect(r.left).toBeGreaterThanOrEqual(t.rect(".editor").left);
      expect(r.right).toBeLessThanOrEqual(t.rect(".editor").right);
    }
    t.el(".inspector-jump").click();
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    expect(t.el(".side").checkVisibility()).toBe(true);
    expect(t.rect(".side").width).toBeLessThanOrEqual(width);
    for (const input of t.root.querySelectorAll<HTMLElement>(".side input, .side select")) {
      const r = input.getBoundingClientRect();
      expect(r.left).toBeGreaterThanOrEqual(t.rect(".side").left);
      expect(r.right).toBeLessThanOrEqual(t.rect(".side").right);
      expect(r.width).toBeGreaterThan(40);
    }
  });

  it.each([780, 842, 900, 999])("keeps plan and properties together at the %ipx tablet width", async (width) => {
    const t = await mount(width);
    expect(t.el(".tool-rail").checkVisibility()).toBe(false);
    expect(t.el(".tool-compact").checkVisibility()).toBe(true);
    expect(t.rect(".toolbar").height).toBeLessThan(70);
    expect(t.rect(".canvas-column").right).toBeLessThanOrEqual(t.rect(".side").left + 1);
    expect(t.rect(".canvas-wrap").width).toBeGreaterThan(450);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
    expect(t.rect(".stage").width).toBeLessThanOrEqual(t.el(".canvas-wrap").clientWidth + 1);
  });

  it("keeps raised HA field labels below the sticky project tabs while scrolling", async () => {
    const t = await mount(842);
    t.el("#project-tab").click();
    await settle(t.editor);
    const group = t.el('[data-group="Floor image"]');
    // HA text fields give their floating labels a positive z-index inside a shadow root.
    const field = document.createElement("div");
    const shadow = field.attachShadow({ mode: "open" });
    shadow.innerHTML = '<label style="position:relative;z-index:10;display:block;height:36px;background:red">Bg image</label>';
    group.prepend(field);
    const spacer = document.createElement("div");
    spacer.style.height = "600px";
    group.append(spacer);
    const tabs = t.el(".settings-category");
    const side = t.el(".side");
    side.scrollTop += field.getBoundingClientRect().top - tabs.getBoundingClientRect().top - 12;
    await settle(t.editor);
    // Re-align after the category row has reached its sticky position.
    side.scrollTop += field.getBoundingClientRect().top - tabs.getBoundingClientRect().top - 12;
    await settle(t.editor);
    tabs.scrollIntoView({ block: "nearest", inline: "nearest" });
    await settle(t.editor);
    const rect = tabs.getBoundingClientRect();
    const labelRect = field.getBoundingClientRect();
    const x = rect.left + 30;
    const y = rect.top + 20;
    expect(labelRect.top).toBeLessThan(y);
    expect(labelRect.bottom).toBeGreaterThan(y);
    expect(t.root.elementFromPoint(x, y)?.closest(".settings-category")).toBe(tabs);
  });

  it("opens project fields directly and switches tabs without moving the selected element", async () => {
    const t = await mount(1300);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    const emitted: unknown[] = [];
    t.editor.addEventListener("config-changed", (event) => emitted.push(event));
    const selection = t.el("#selection-tab");
    selection.focus();
    selection.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }));
    await settle(t.editor);
    const layers = t.el("#layers-tab");
    expect(layers.getAttribute("aria-selected")).toBe("true");
    expect(t.root.activeElement).toBe(layers);
    expect(t.el("#selection-panel").hidden).toBe(true);
    expect(t.el("#layers-panel").hidden).toBe(false);

    layers.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }));
    await settle(t.editor);
    expect(t.el("#project-tab").getAttribute("aria-selected")).toBe("true");
    expect(t.root.activeElement).toBe(t.el("#project-tab"));
    expect(t.root.querySelector("#field-title")).not.toBeNull();
    expect(t.el("#selection-panel").hidden).toBe(true);
    expect(t.el("#layers-panel").hidden).toBe(true);
    t.el("#project-tab").dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, composed: true }));
    await settle(t.editor);
    expect(t.root.activeElement).toBe(selection);
    expect(t.root.querySelector<HTMLInputElement>("#field-w")?.value).toBe("180");
    expect(emitted).toEqual([]);
  });

  it("returns to the selection inspector when a different canvas object is selected", async () => {
    const t = await mount(1300);
    t.el("#project-tab").click();
    await settle(t.editor);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    expect(t.el("#selection-tab").getAttribute("aria-selected")).toBe("true");
    expect(t.root.querySelector("#field-w")).not.toBeNull();
  });

  it("opens and closes mobile properties while preserving manual zoom", async () => {
    const t = await mount(360);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el('[title="Use full canvas width (100%)"]')?.click();
    await settle(t.editor);
    const canvas = t.el(".canvas-wrap");
    t.el(".inspector-jump").click();
    await settle(t.editor);
    expect(t.root.activeElement).toBe(t.el("#selection-tab"));
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    expect(t.el(".side").checkVisibility()).toBe(true);
    t.el(".canvas-jump").click();
    await settle(t.editor);
    expect(t.root.activeElement).toBe(canvas);
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    expect(t.el(".zoom-val-btn").textContent?.trim()).toBe("100% width");
    t.el(".inspector-jump").click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLInputElement>("#field-w")?.value).toBe("180");
  });

  it("contains long project and floor names without hiding document actions", async () => {
    const t = await mount(320);
    const c = config();
    c.title = "A long project title that should never hide Apply or Expand";
    c.floors![0].name = "A long ground floor name that should stay inside its picker";
    t.editor.setConfig(c);
    await settle(t.editor);
    expect(t.el(".editor").scrollWidth).toBeLessThanOrEqual(t.el(".editor").clientWidth);
    expect(t.rect(".apply-btn").right).toBeLessThanOrEqual(t.rect(".editor").right);
  });

  it("keeps the edited object visible in the phone preview while properties scroll", async () => {
    const t = await mount(360);
    const c = config();
    c.floors![0].furniture[0].y = 1000;
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el('[title="Use full canvas width (100%)"]').click();
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    const preview = t.rect(".canvas-wrap");
    const selected = t.rect(".stage .selected");
    expect(selected.top).toBeGreaterThanOrEqual(preview.top);
    expect(selected.bottom).toBeLessThanOrEqual(preview.bottom);
    expect(t.el(".zoom-val-btn").textContent?.trim()).toBe("100% width");
    // Zoom controls have their own space, so they cannot cover the edited object.
    expect(t.rect(".zoom-overlay").top).toBeGreaterThanOrEqual(preview.bottom);
    const width = t.el("#field-w") as HTMLInputElement;
    width.value = "240";
    width.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    expect(t.rect(".stage .selected").width).toBeGreaterThan(selected.width);
    t.el(".side").scrollTop = t.el(".side").scrollHeight;
    await settle(t.editor);
    expect(t.rect(".canvas-wrap").top).toBe(preview.top);
    expect(t.rect(".canvas-wrap").height).toBe(preview.height);
  });

  it.each([286, 320, 560])("fits a landscape plan in a %ipx editor without page overflow", async (width) => {
    const t = await mount(width);
    t.editor.setConfig({ ...config(), height: 720 });
    await settle(t.editor);
    expect(t.el(".editor").scrollWidth).toBeLessThanOrEqual(t.el(".editor").clientWidth);
    expect(t.rect(".stage").width).toBeLessThanOrEqual(t.el(".canvas-wrap").clientWidth + 1);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
    if (width < 400) expect(t.rect(".apply-btn").top).toBeCloseTo(t.rect(".expand-toggle").top, 0);
  });

  it("preserves manual zoom on resize and refits when requested", async () => {
    const t = await mount(1300);
    t.root.querySelector<HTMLButtonElement>('[title="Use full canvas width (100%)"]')!.click();
    await settle(t.editor);
    t.editor.style.width = "1100px";
    await settle(t.editor);
    expect(t.el(".zoom-val-btn").textContent?.trim()).toBe("100% width");
    t.root.querySelector<HTMLButtonElement>('[aria-label="Fit to view"]')!.click();
    await settle(t.editor);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
    // Home Assistant reparents the editor when its dialog changes layout.
    t.editor.remove();
    t.editor.style.width = "1250px";
    document.body.append(t.editor);
    await settle(t.editor);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
  });

  it.each(["resize", "inspector"])("preserves a scroll-panned fitted plan across %s changes", async (change) => {
    const t = await mount(360);
    // At the minimum fitted scale an unusually tall plan still overflows.
    // Do not use a zoom control: that already opts out of automatic fitting.
    const c = config();
    c.height = 1000000;
    c.floors![0].furniture[0].y = 100000;
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    const wrap = t.el(".canvas-wrap");
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("true");
    wrap.scrollTop = 200;
    await settle(t.editor);
    expect(wrap.scrollTop).toBe(200);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("false");
    const zoom = t.el(".zoom-val-btn").textContent;
    if (change === "inspector") {
      t.el(".inspector-jump").click();
      await settle(t.editor);
    }
    const pan = wrap.scrollTop;
    expect(pan).toBeGreaterThan(0);
    if (change === "resize") t.editor.style.width = "420px";
    else t.el(".canvas-jump").click();
    await settle(t.editor);
    expect(wrap.scrollTop).toBe(pan);
    expect(t.el(".zoom-val-btn").textContent).toBe(zoom);
    t.el('[aria-label="Fit to view"]').click();
    await settle(t.editor);
    expect(wrap.scrollTop).toBe(0);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("true");
  });

  it("fits changed plan dimensions in the same render as each edit", async () => {
    const t = await mount(1300);
    const render = vi.spyOn(t.editor as unknown as { render(): unknown }, "render");
    try {
      for (const height of [1600, 2400, 2401]) {
        render.mockClear();
        t.editor.setConfig({ ...config(), height });
        expect(await t.editor.updateComplete).toBe(true);
        await settle(t.editor);
        expect(render).toHaveBeenCalledTimes(1);
        expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
      }
    } finally {
      render.mockRestore();
    }
  });

  it("keeps automatic fitting after the phone preview pans to the selection", async () => {
    const t = await mount(360);
    const c = config();
    c.height = 720;
    c.floors![0].furniture[0].y = 550;
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    expect(t.el(".canvas-wrap").scrollTop).toBeGreaterThan(0);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("true");
    t.el(".preview-toggle").click();
    await settle(t.editor);
    t.el(".preview-toggle").click();
    await settle(t.editor);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("true");
    t.el(".canvas-jump").click();
    await settle(t.editor);
    t.editor.style.width = "560px";
    await settle(t.editor);
    expect(t.el(".canvas-wrap").scrollTop).toBe(0);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
  });

  it("explains snap distances visibly on a phone and labels the zoom reference", async () => {
    const t = await mount(286);
    t.editor.setConfig({ ...config(), grid: 40 });
    await settle(t.editor);
    expect(t.el("#snap-hint").textContent).toBe("Snapping to the 40-unit grid.");
    expect(t.el("#snap-hint").checkVisibility()).toBe(true);
    t.editor.setConfig({ ...config(), grid: 40, snap: 10 });
    await settle(t.editor);
    expect(t.el("#snap-hint").textContent).toBe("Snap = 25% of grid (10 units).");
    expect(t.el('[aria-label="Custom snap percentage"]').getAttribute("aria-describedby")).toBe("snap-hint");
    expect(t.rect("#snap-hint").left).toBeGreaterThanOrEqual(t.rect(".editor").left);
    expect(t.rect("#snap-hint").right).toBeLessThanOrEqual(t.rect(".editor").right);
    expect(t.rect(".zoom-overlay").left).toBeGreaterThanOrEqual(t.rect(".canvas-column").left);
    expect(t.el(".zoom-val-btn").textContent).toContain("% width");
    t.el(".zoom-val-btn").click();
    await settle(t.editor);
    expect(t.el(".zoom-val-btn").textContent?.trim()).toBe("100% width");
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("false");
    const snapping = t.el('[aria-label="Snapping"]') as HTMLSelectElement;
    snapping.value = "off";
    snapping.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    expect(t.el("#snap-hint").textContent).toBe("Snapping is off.");
  });

  it("treats scrolling the automatic phone preview back to the origin as a manual pan", async () => {
    const t = await mount(360);
    const c = config();
    c.height = 720;
    c.floors![0].furniture[0].y = 550;
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    const wrap = t.el(".canvas-wrap");
    expect(wrap.scrollTop).toBeGreaterThan(0);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("true");
    wrap.scrollTop = 0;
    await settle(t.editor);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("false");
  });

  it("moves keyboard focus to Sensors and resets inspector scroll from the unbound-opening shortcut", async () => {
    const t = await mount(360);
    const c = config();
    c.floors![0].openings = [{ id: "door", type: "door", x: 100, y: 100, length: 80, angle: 0 }];
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "opening", id: "door" }];
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    t.el("#object-category-actions").click();
    await settle(t.editor);
    const side = t.el(".side");
    side.style.height = "160px";
    side.scrollTop = 40;
    const shortcut = t.el(".unbound-actions button");
    shortcut.focus({ preventScroll: true });
    expect(side.scrollTop).toBeGreaterThan(0);
    await userEvent.keyboard("{Enter}");
    await settle(t.editor);
    expect(t.el("#object-category-sensors").getAttribute("aria-selected")).toBe("true");
    expect(t.root.activeElement).toBe(t.el("#object-category-sensors"));
    expect(side.scrollTop).toBe(0);
    expect(t.root.querySelector("#field-entity")).not.toBeNull();
  });

  it.each([286, 360, 560, 640, 842, 900, 1300])("keeps the insert menu inside a %ipx editor", async (width) => {
    const t = await mount(width);
    t.root.querySelector<HTMLButtonElement>('.toolbar button[aria-haspopup="true"]')!.click();
    await settle(t.editor);
    expect(t.rect(".add-pop").left).toBeGreaterThanOrEqual(t.rect(".editor").left);
    expect(t.rect(".add-pop").right).toBeLessThanOrEqual(t.rect(".editor").right);
    expect(t.rect(".add-pop").height).toBeLessThanOrEqual(window.innerHeight - 100);
    expect(t.rect(".furn-cell svg").height).toBeGreaterThanOrEqual(30);
  });

  it("draws the insert menu above the inspector's sticky tabs in the expanded editor", async () => {
    const before = { width: window.innerWidth, height: window.innerHeight };
    await page.viewport(1300, 800);
    try {
      const t = await mount(560);
      t.el(".expand-toggle").click();
      (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
      await settle(t.editor);
      t.root.querySelector<HTMLButtonElement>('.toolbar button[aria-haspopup="true"]')!.click();
      await settle(t.editor);
      const tabs = t.rect(".settings-category");
      const pop = t.rect(".add-pop");
      // The menu drops over the docked inspector; without that overlap this would prove nothing.
      expect(pop.right).toBeGreaterThan(tabs.left);
      expect(pop.top).toBeLessThan(tabs.top);
      expect(pop.bottom).toBeGreaterThan(tabs.bottom);
      const x = Math.max(pop.left, tabs.left) + 20;
      const y = tabs.top + tabs.height / 2;
      expect(t.root.elementFromPoint(x, y)?.closest(".add-pop")).not.toBeNull();
    } finally {
      await page.viewport(before.width, before.height);
    }
  });

  it("refits changed plan dimensions and can zoom out from below 50%", async () => {
    const t = await mount(1300);
    t.editor.setConfig({ ...config(), height: 3000 });
    await settle(t.editor);
    const before = t.rect(".stage").width;
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Zoom out"]')!.click();
    await settle(t.editor);
    expect(t.rect(".stage").width).toBeLessThan(before);
  });

  it("opens a narrow dialog into a fullscreen workspace and returns", async () => {
    const t = await mount(560);
    t.root.querySelector<HTMLButtonElement>(".expand-toggle")!.click();
    await settle(t.editor);
    expect(t.rect(".editor").width).toBeCloseTo(window.innerWidth, 0);
    expect(t.rect(".editor").height).toBeCloseTo(window.innerHeight, 0);
    expect(t.rect(".stage").height).toBeLessThanOrEqual(t.el(".canvas-wrap").clientHeight + 1);
    t.root.querySelector<HTMLButtonElement>(".expand-toggle")!.click();
    await settle(t.editor);
    expect(t.rect(".editor").width).toBeCloseTo(560, 0);
    expect(t.el(".side").checkVisibility()).toBe(false);
  });

  it("edits through the inspector and can undo the change", async () => {
    const t = await mount(1300);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    const emitted: FloorplanCardConfig[] = [];
    t.editor.addEventListener("config-changed", (event) => emitted.push((event as CustomEvent).detail.config));
    const width = t.root.querySelector<HTMLInputElement>("#field-w")!;
    expect(width).not.toBeNull(); // Essentials need no disclosure clicks.
    width.value = "240";
    width.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    expect(emitted[emitted.length - 1].floors![0].furniture[0].w).toBe(240);
    t.root.querySelector<HTMLButtonElement>('[aria-label="Undo"]')!.click();
    await settle(t.editor);
    expect(emitted[emitted.length - 1].floors![0].furniture[0].w).toBe(180);
    expect(t.root.querySelector<HTMLInputElement>("#field-w")?.value).toBe("180");
    t.el('[aria-label="Redo"]').click();
    await settle(t.editor);
    expect(t.root.querySelector<HTMLInputElement>("#field-w")?.value).toBe("240");
  });
  it("opens each furniture category directly without repeating its properties", async () => {
    const t = await mount(1300);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    const picker = t.el('[aria-label="Object settings"]');
    expect(t.root.querySelector("#field-type")).not.toBeNull();
    const seen = new Set<string>();
    for (const option of picker.querySelectorAll<HTMLButtonElement>("button")) {
      option.click();
      await settle(t.editor);
      expect(t.root.querySelector("button.cfg-group-title")).toBeNull();
      for (const field of t.root.querySelectorAll<HTMLInputElement>('[id^="field-"]')) {
        expect(seen.has(field.id)).toBe(false);
        seen.add(field.id);
      }
    }
    expect(seen).toEqual(new Set(["field-type", "field-w", "field-h", "field-angle", "field-entity", "field-goToFloor"]));
  });

  it("makes project settings reachable from the mobile plan", async () => {
    const t = await mount(360);
    t.el(".project-settings").click();
    await settle(t.editor);
    expect(t.el(".side").checkVisibility()).toBe(true);
    expect(t.el("#project-panel").hidden).toBe(false);
    expect(t.root.querySelector("#field-title")).not.toBeNull();
    expect(t.rect(".row.col > label").height).toBeLessThan(30);
    t.el(".canvas-jump").click();
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
  });

  it("chooses every mobile drawing tool without scrolling a toolbar", async () => {
    const t = await mount(320);
    const picker = t.el(".tool-compact select") as HTMLSelectElement;
    for (const option of picker.options) {
      picker.value = option.value;
      picker.dispatchEvent(new Event("change", { bubbles: true }));
      await settle(t.editor);
      expect(t.root.querySelector(".tool-rail button.active")?.textContent?.trim()).toBe(option.textContent);
      expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    }
  });

  it("keeps category navigation visible while scrolling a long settings page", async () => {
    const t = await mount(360);
    t.el(".project-settings").click();
    await settle(t.editor);
    const picker = t.el('[role="tablist"][aria-label="Project settings"]');
    t.el("#project-category-view").click();
    await settle(t.editor);
    t.el(".side").scrollTop = t.el(".side").scrollHeight;
    await settle(t.editor);
    const category = picker.getBoundingClientRect();
    expect(category.top).toBeGreaterThanOrEqual(t.rect(".inspector-heading").bottom);
    expect(category.bottom).toBeLessThan(t.rect(".side").bottom);
    t.el("#project-category-plan").click();
    await settle(t.editor);
    expect(t.el(".side").scrollTop).toBe(0);
    expect(t.el("#field-title").checkVisibility()).toBe(true);
  });

  it("shows staircase navigation without expanding Actions", async () => {
    const t = await mount(1300);
    const c = config();
    c.floors![0].furniture[0] = { ...c.floors![0].furniture[0], type: "stairs", goToFloor: "up" };
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    const field = t.el("#field-goToFloor") as HTMLSelectElement;
    expect(field.value).toBe("up");
    const emitted: FloorplanCardConfig[] = [];
    t.editor.addEventListener("config-changed", (event) => emitted.push((event as CustomEvent).detail.config));
    field.value = "down";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    expect(emitted[emitted.length - 1]!.floors![0].furniture[0].goToFloor).toBe("down");
  });

  it.each([
    { kind: "wall", collection: "walls", field: "kind", value: "railing", expected: "railing" },
    { kind: "opening", collection: "openings", field: "entity", value: "cover.test", expected: "cover.test" },
    { kind: "item", collection: "items", field: "entity", value: "light.test", expected: "light.test" },
    { kind: "text", collection: "texts", field: "entity", value: "", expected: undefined },
    { kind: "tracker", collection: "trackers", field: "w", value: "140", expected: 140 },
    { kind: "area", collection: "areas", field: "opacity", value: "0.3", expected: 0.3 },
  ] as const)("edits $kind essentials through the existing config rules", async (test) => {
    const t = await mount(1300);
    const c = config();
    Object.assign(c.floors![0], {
      walls: [{ id: "target", x1: 50, y1: 50, x2: 300, y2: 50 }],
      openings: [{ id: "target", type: "door", x: 150, y: 50, length: 80, angle: 0 }],
      items: [{ id: "target", entity: "sensor.test", kind: "sensor", x: 150, y: 100 }],
      texts: [{ id: "target", text: "Reading", entity: "sensor.test", attribute: "value", x: 150, y: 150 }],
      trackers: [{ id: "target", x: 100, y: 250, w: 100, h: 100 }],
      areas: [{ id: "target", name: "Room", points: [{ x: 50, y: 50 }, { x: 300, y: 50 }, { x: 300, y: 200 }] }],
    });
    t.editor.hass = { states: { "cover.test": { state: "closed", attributes: { device_class: "window" } } }, entities: {} } as unknown as FloorplanCardEditor["hass"];
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: test.kind, id: "target" }];
    await settle(t.editor);
    const emitted: FloorplanCardConfig[] = [];
    t.editor.addEventListener("config-changed", (event) => emitted.push((event as CustomEvent).detail.config));
    if (test.kind === "opening") {
      t.el("#object-category-sensors").click();
      await settle(t.editor);
    }
    const field = t.el(`#field-${test.field}`) as HTMLInputElement;
    expect(field.checkVisibility()).toBe(true);
    if (test.kind === "item") expect(t.el("#field-size").checkVisibility()).toBe(true);
    field.value = test.value;
    field.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    const element = emitted[emitted.length - 1]!.floors![0][test.collection]![0] as unknown as Record<string, unknown>;
    expect(element[test.field]).toBe(test.expected);
    if (test.kind === "item") expect(element.kind).toBe("light");
    if (test.kind === "opening") expect(element.type).toBe("window");
    if (test.kind === "text") expect(element.attribute).toBeUndefined();
    // Changing objects returns to its primary properties without carrying the old category.
    const picker = t.root.querySelector<HTMLElement>('[aria-label="Object settings"]');
    if (picker) {
      picker.querySelector<HTMLButtonElement>("button:last-child")!.click();
      await settle(t.editor);
      (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
      await settle(t.editor);
      expect(t.el("#object-category-properties").getAttribute("aria-selected")).toBe("true");
      expect(t.root.querySelector("#field-w")).not.toBeNull();
    }
  });

  it("returns to the mobile plan when undo removes the selected object", async () => {
    const t = await mount(360);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    t.el('[aria-label="Duplicate"]').click();
    await settle(t.editor);
    expect(t.el(".side").checkVisibility()).toBe(true);
    t.el('[aria-label="Undo"]').click();
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    expect(t.el(".side").checkVisibility()).toBe(false);
    expect(t.root.querySelector(".inspector-jump")).toBeNull();
  });

  it("puts sizing first, draws the selected symbol and supports keyboard category navigation", async () => {
    const t = await mount(1300);
    const c = config();
    c.floors![0].furniture[0].type = "stairs";
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    expect(t.rect("#field-w").top).toBeLessThan(t.rect("#field-type").top);
    expect(t.root.querySelector(".selection-symbol .fp-furniture-stairs")).not.toBeNull();
    expect(t.rect(".selection-symbol").left).toBeGreaterThan(t.rect(".side").left);
    const properties = t.el("#object-category-properties");
    properties.focus();
    properties.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }));
    await settle(t.editor);
    expect(t.root.activeElement).toBe(t.el("#object-category-sensor"));
    expect(t.el("#object-settings-page").getAttribute("aria-labelledby")).toBe("object-category-sensor");
    expect(t.root.querySelector("#field-entity")).not.toBeNull();
    t.el("#object-category-sensor").dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, composed: true }));
    await settle(t.editor);
    expect(t.root.activeElement).toBe(t.el("#object-category-visibility"));
    expect(t.el("#selection-tab").getAttribute("aria-selected")).toBe("true");
  });

  it.each([320, 360, 560, 780, 1300])("shows every project destination without a menu at %ipx", async (width) => {
    const t = await mount(width);
    t.el(".project-settings").click();
    await settle(t.editor);
    const buttons = [...t.root.querySelectorAll<HTMLElement>(".settings-category button")];
    expect(buttons).toHaveLength(6);
    for (const button of buttons) {
      const rect = button.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(t.rect(".side").left);
      expect(rect.right).toBeLessThanOrEqual(t.rect(".side").right);
      expect(rect.bottom).toBeLessThan(t.rect(".side").bottom);
      expect(button.scrollWidth).toBeLessThanOrEqual(button.clientWidth);
      if (width < 760) expect(rect.height).toBeGreaterThanOrEqual(44);
    }
  });

  it("gives phone fields more space without losing edits or the plan view", async () => {
    const t = await mount(360);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    const height = t.rect(".side").height;
    t.el(".preview-toggle").click();
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(false);
    expect(t.rect(".side").height).toBeGreaterThan(height + 100);
    expect(t.el(".preview-toggle").textContent?.trim()).toBe("Show plan");
    const width = t.el("#field-w") as HTMLInputElement;
    width.value = "240";
    width.dispatchEvent(new Event("change", { bubbles: true }));
    await settle(t.editor);
    t.el(".preview-toggle").click();
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    expect((t.el("#field-w") as HTMLInputElement).value).toBe("240");
  });

  it("adapts fullscreen height to the visual viewport and restores it after keyboard dismissal", async () => {
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    const t = await mount(360);
    t.el(".expand-toggle").click();
    await settle(t.editor);
    t.el(".project-settings").click();
    await settle(t.editor);
    t.el("#field-title").focus();
    viewport.height -= 280;
    viewport.dispatchEvent(new Event("resize"));
    await settle(t.editor);
    expect(t.el(".editor").classList.contains("keyboard-open")).toBe(true);
    expect(t.rect(".editor").height).toBeCloseTo(viewport.height, 0);
    expect(t.rect(".side").bottom).toBeLessThanOrEqual(viewport.height + 1);
    viewport.height = window.innerHeight;
    viewport.dispatchEvent(new Event("resize"));
    await settle(t.editor);
    expect(t.el(".editor").classList.contains("keyboard-open")).toBe(false);
    expect(t.rect(".editor").height).toBeCloseTo(window.innerHeight, 0);
  });

  it("temporarily hides the phone preview while a keyboard occupies the visual viewport", async () => {
    const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    const t = await mount(360);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    t.el(".inspector-jump").click();
    await settle(t.editor);
    t.el("#field-w").focus();
    viewport.height -= 280;
    viewport.dispatchEvent(new Event("resize"));
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(false);
    expect(t.el(".side").checkVisibility()).toBe(true);
    expect(t.el(".preview-toggle").checkVisibility()).toBe(false);
    viewport.height = window.innerHeight;
    viewport.dispatchEvent(new Event("resize"));
    await settle(t.editor);
    expect(t.el(".canvas-column").checkVisibility()).toBe(true);
    expect((t.el("#field-w") as HTMLInputElement).value).toBe("180");
  });

  it("preserves fitted drawing scale when opening a phone object preview", async () => {
    const t = await mount(360);
    const c = config();
    c.height = 720;
    c.floors![0].furniture[0].y = 550;
    t.editor.setConfig(c);
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    const zoom = t.el(".zoom-val-btn").textContent;
    t.el(".inspector-jump").click();
    await settle(t.editor);
    expect(t.el(".zoom-val-btn").textContent).toBe(zoom);
    const selected = t.rect(".stage .selected");
    expect(selected.top).toBeGreaterThanOrEqual(t.rect(".canvas-wrap").top);
    expect(selected.bottom).toBeLessThanOrEqual(t.rect(".canvas-wrap").top + t.el(".canvas-wrap").clientHeight);
  });

  it("pinches a narrow canvas without changing objects and clears canceled touches", async () => {
    const t = await mount(360);
    const svg = t.el(".stage svg");
    const wrap = t.rect(".canvas-wrap");
    const emitted: unknown[] = [];
    t.editor.addEventListener("config-changed", (event) => emitted.push(event));
    const touch = (type: string, id: number, x: number) => svg.dispatchEvent(new PointerEvent(type, {
      pointerType: "touch", pointerId: id, clientX: wrap.left + x, clientY: wrap.top + 150,
      bubbles: true, composed: true, cancelable: true, button: 0, buttons: type === "pointercancel" ? 0 : 1,
    }));
    const zoom = () => parseFloat(t.el(".zoom-val-btn").textContent!);
    const initial = zoom();
    touch("pointerdown", 21, 70);
    touch("pointerdown", 22, 150);
    touch("pointermove", 22, 210);
    await settle(t.editor);
    expect(zoom()).toBeGreaterThan(initial);
    touch("pointercancel", 21, 70);
    touch("pointercancel", 22, 210);
    const after = zoom();
    touch("pointerdown", 23, 70);
    touch("pointermove", 23, 90);
    touch("pointercancel", 23, 90);
    await settle(t.editor);
    expect(zoom()).toBe(after);
    expect(emitted).toEqual([]);
  });

  it.each([600, 1200])("keeps a %i-unit-tall plan still while the narrow dialog's tool changes", async (height) => {
    const t = await mount(480);
    t.editor.setConfig({ ...config(), height });
    await settle(t.editor);
    const picker = t.el(".tool-compact select") as HTMLSelectElement;
    const plan = () => { const r = t.rect(".stage svg"); return { top: r.top, height: r.height }; };
    const start = plan();
    for (const option of picker.options) {
      picker.value = option.value;
      picker.dispatchEvent(new Event("change", { bubbles: true }));
      await settle(t.editor);
      // The hint and options row below the plan changes height with the tool.
      expect({ tool: option.value, ...plan() }).toEqual({ tool: option.value, ...start });
    }
  });

  it("keeps the selection bar in view below a landscape plan in the narrow dialog", async () => {
    const t = await mount(480);
    t.editor.setConfig({ ...config(), height: 600 });
    (t.editor as unknown as { _selection: unknown[] })._selection = [{ kind: "furniture", id: "sofa" }];
    await settle(t.editor);
    // The canvas is as tall as the plan fitted to its width, without blank bands.
    expect(t.el(".zoom-val-btn").textContent?.trim()).toBe("100% width");
    expect(t.el(".canvas-wrap").clientHeight - t.rect(".stage").height).toBeLessThanOrEqual(1);
    // Home Assistant's card dialog shows about 691 px of the editor on a 1440x900 screen.
    expect(t.rect(".inspector-jump").bottom - t.rect(".editor").top).toBeLessThan(600);
    // Zooming scrolls inside the canvas rather than making it taller.
    const height = t.rect(".canvas-wrap").height;
    t.el('[aria-label="Zoom in"]').click();
    await settle(t.editor);
    expect(t.rect(".canvas-wrap").height).toBe(height);
    expect(t.el(".canvas-wrap").scrollHeight).toBeGreaterThan(t.el(".canvas-wrap").clientHeight);
  });

  it("keeps the zoom control off a fitted plan in the narrow dialog", async () => {
    const t = await mount(480);
    t.editor.setConfig({ ...config(), height: 600 });
    await settle(t.editor);
    expect(t.el('[aria-label="Fit to view"]').getAttribute("aria-pressed")).toBe("true");
    const zoom = t.rect(".zoom-overlay");
    const stage = t.rect(".stage");
    const overlaps = zoom.left < stage.right && zoom.right > stage.left
      && zoom.top < stage.bottom && zoom.bottom > stage.top;
    expect(overlaps).toBe(false);
  });

});
