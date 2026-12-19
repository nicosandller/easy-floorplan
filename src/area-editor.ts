import { sourcePlanArea, migratePlanArea } from "./area-types";
import { nearRoom } from "./room-overlap";
import { LitElement, html, css, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { FloorplanCardEditor } from "./editor";
import type { FloorplanCardConfig, HomeAssistant } from "./types";
import { emptyConfig, getFloors } from "./types";
import type { AreaFloorplanCardConfig } from "./area-types";
import { projectSourceForm, type SourceChoices } from "./area-editor-forms";
import { loadFloorplanSource, sourceCards, type SourceDashboard } from "./floorplan-source";
import { bindLocalItemsToFloor, sourceEditorView, sourceEditorSave, sourceEditorInsertion } from "./source-editor";

function errorMessage(error: unknown): string {
  return error && typeof error === "object" && "message" in error ? String(error.message) : String(error);
}

/** Owns source selection and serialization; the original editor is an unchanged child. */
@customElement("easy-floorplan-area-card-editor")
export class AreaFloorplanCardEditor extends LitElement {
  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private _raw?: AreaFloorplanCardConfig;
  @state() private _error?: string;
  @state() private _loading = false;
  @state() private _choices: SourceChoices = { dashboards: [], views: [], cards: [] };
  @state() private _choiceError?: string;
  @state() private _choicesLoading = false;
  private _choiceDashboard?: string;
  private _choiceRequest = 0;
  private _catalog?: FloorplanCardConfig;
  private _base?: FloorplanCardConfig;
  private _view?: FloorplanCardConfig & AreaFloorplanCardConfig;
  private _request = 0;
  private _editor = new FloorplanCardEditor();
  static styles = css`:host{display:block}.source{padding:16px;border:1px solid var(--divider-color);border-radius:8px;margin-bottom:12px}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}label{display:flex;flex-direction:column;gap:4px}input,select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);padding:8px}small{color:var(--secondary-text-color)}`;
  constructor() {
    super();
    this._editor.localDevicesOnly = true;
    this._editor.addEventListener("config-changed", e => this._saveCanvas(e as CustomEvent));
  }
  public setConfig(config: AreaFloorplanCardConfig): void {
    const migrated = migratePlanArea(config);
    if (migrated !== config) { config = migrated; queueMicrotask(() => this._emit()); }
    if (JSON.stringify(config) === JSON.stringify(this._raw)) return;
    const sameSource = JSON.stringify(config.source) === JSON.stringify(this._raw?.source);
    this._raw = { ...structuredClone(config), type: "custom:easy-floorplan-area-card", source: config.source ?? { view: "" } };
    if (!sameSource) { ++this._request; this._base = undefined; this._catalog = undefined; this._view = undefined; this._error = undefined; this._loading = false; }
    void this._loadChoices();
    if (this._base) this._materialize();
    else if (!this._loading) void this._load();
  }
  disconnectedCallback(): void { super.disconnectedCallback(); ++this._request; ++this._choiceRequest; this._choiceDashboard = undefined; this._loading = false; }
  connectedCallback(): void { super.connectedCallback(); void this._loadChoices(); if (!this._base && !this._loading) void this._load(); }
  protected willUpdate(changed: PropertyValues): void {
    if (changed.has("hass")) {
      this._editor.hass = this.hass;
      void this._loadChoices();
      if (!this._base && !this._loading && !this._error) void this._load();
    }
  }
  private async _loadChoices(force = false): Promise<void> {
    if (!this.isConnected || !this.hass || !this._raw?.source) return;
    const dashboard = this._raw.source.dashboard ?? "";
    const choiceKey = JSON.stringify([dashboard, this._raw.source.view]);
    if (!force && choiceKey === this._choiceDashboard) return;
    this._choiceDashboard = choiceKey;
    const request = ++this._choiceRequest;
    this._choices = { ...this._choices, views: [], cards: [] };
    this._choicesLoading = true;
    this._choiceError = undefined;
    const results = await Promise.allSettled([
      this.hass.callWS<{ url_path: string; title: string }[]>({ type: "lovelace/dashboards/list" }),
      this.hass.callWS<SourceDashboard>({ type: "lovelace/config", url_path: dashboard || null }),
    ]);
    if (request !== this._choiceRequest) return;
    const [dashboards, config] = results;
    const selected = config.status === "fulfilled" ? config.value.views?.find((v,i) => (v.path || String(i)) === this._raw?.source.view) : undefined;
    this._choices = {
      cards: selected ? sourceCards(selected).map((c,i) => ({value:String(i),label:c.title || `Floorplan ${i+1}`})) : [],
      dashboards: dashboards.status === "fulfilled" ? dashboards.value.map(d => ({ value: d.url_path, label: d.title || d.url_path })) : this._choices.dashboards,
      views: config.status === "fulfilled" ? (config.value.views ?? []).map((v, i) => ({ value: v.path || String(i), label: v.title || v.path || `View ${i + 1}` })) : [],
    };
    const failed = results.find(r => r.status === "rejected");
    if (failed?.status === "rejected") this._choiceError = `Could not load source choices: ${errorMessage(failed.reason)}`;
    this._choicesLoading = false;
  }
  private async _load(): Promise<void> {
    if (!this.isConnected || !this.hass || !this._raw) return;
    if (typeof this._raw.source.view === "string" && !this._raw.source.view.trim()) return;
    const request = ++this._request, raw = this._raw;
    this._loading = true; this._error = undefined;
    try {
      const catalog = await loadFloorplanSource(this.hass, { type: raw.type, source: { ...raw.source, floor_id: undefined, plan_area: undefined, area_id: undefined } });
      if (request !== this._request) return;
      this._catalog = catalog;
      this._raw = bindLocalItemsToFloor(this._raw!, catalog);
      this._base = catalog;
      this._materialize();
    } catch (error) {
      if (request === this._request) this._error = errorMessage(error);
    } finally { if (request === this._request) this._loading = false; }
  }
  private _materialize(): void {
    if (!this._base || !this._raw) return;
    this._view = { ...emptyConfig(this._raw.type), ...sourceEditorView(this._base, this._raw) };
    const config: FloorplanCardConfig = { ...this._view, type: "custom:easy-floorplan-card" };
    delete config.source; delete config.areaOffset;
    for (const key of ["walls", "openings", "items", "texts", "furniture", "trackers", "areas"] as const) {
      if (!config[key]?.length) delete config[key];
    }
    this._editor.inheritedItemIds = new Set(getFloors(this._base).flatMap(f => f.items.map(i => i.id)));
    this._editor.setConfig(config);
  }
  private _emit(): void {
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: structuredClone(this._raw) }, bubbles: true, composed: true }));
  }
  private _saveCanvas(event: CustomEvent): void {
    event.stopPropagation();
    if (!this._raw || !this._base || !this._view) return;
    const edited = structuredClone(event.detail.config) as FloorplanCardConfig & AreaFloorplanCardConfig;
    edited.type = this._raw.type;
    edited.areaOffset = this._raw.areaOffset;
    const oldIds = new Set(getFloors(this._view).flatMap(f => f.items.map(i => i.id)));
    const area = getFloors(this._view).flatMap(f => f.areas).find(a => a.id === sourcePlanArea(this._raw?.source));
    let repositioned = false;
    if (area) for (const f of getFloors(edited)) for (const item of f.items) {
      if (!oldIds.has(item.id) && !nearRoom(item, area.points)) { Object.assign(item, sourceEditorInsertion(this._view)); repositioned = true; }
    }
    this._raw = sourceEditorSave(this._raw, this._catalog ?? this._base, this._view, edited);
    // Keep the child editor's own change in place so its undo history survives.
    this._view = { ...this._view, ...edited, source: this._raw.source };
    if (repositioned) this._materialize();
    this._emit();
  }
  private _change(name: string, value: unknown): void {
    if (!this._raw) return;
    if (this._catalog) this._raw = bindLocalItemsToFloor(this._raw, this._catalog);
    const form = projectSourceForm(this._raw, this._catalog, true, this._choices);
    this.setConfig({ ...this._raw, ...form.toPatch({ ...form.data, [name]: value }) });
    this._emit();
  }
  protected render() {
    if (!this._raw) return nothing;
    const form = projectSourceForm(this._raw, this._catalog, true, this._choices);
    const available = this._catalog && new Set(getFloors(this._catalog).map(f => f.id));
    const missing = this._raw.floors?.filter(f => f.items?.length && available && !available.has(f.id));
    return html`<section class="source"><h3>Source floorplan</h3><div class="fields">${form.fields.map(field => {
      const selector = field.selector as {select?: {options: {value:string;label:string}[]}; number?: {min?:number}};
      return html`<label>${field.label}${selector.select
        ? html`<select .value=${String(form.data[field.name] ?? "")} @change=${(e: Event) => this._change(field.name, (e.target as HTMLSelectElement).value)}>${selector.select.options.map(o => html`<option value=${o.value} ?selected=${o.value === String(form.data[field.name] ?? "")}>${o.label}</option>`)}</select>`
        : html`<input type=${selector.number ? "number" : "text"} min=${selector.number?.min ?? nothing} .value=${String(form.data[field.name] ?? "")} @change=${(e: Event) => {const value=(e.target as HTMLInputElement).value; this._change(field.name, selector.number && value !== "" ? Number(value) : value);}}>`}<small>${field.helper ?? ""}</small></label>`;
    })}</div><p>The shared drawing is read-only. Edit its geometry in the source card. Use the canvas below to add local devices and change this view’s appearance.</p>
    ${missing?.length ? html`<p role="status">Local devices on missing source floors (${missing.map(f => f.id).join(", ")}) are hidden. Saving keeps them attached to their original floors.</p>` : nothing}
    ${this._choicesLoading ? html`<p role="status">Loading dashboards and views…</p>` : nothing}
    ${this._choiceError ? html`<p role="alert">${this._choiceError}</p><ha-button @click=${() => this._loadChoices(true)}>Retry source choices</ha-button>` : nothing}
    ${this._loading ? html`<p role="status">Loading source drawing…</p>` : nothing}
    ${this._error ? html`<p role="alert">${this._error}</p><ha-button @click=${() => this._load()}>Retry source</ha-button>` : nothing}</section>
    ${this._view ? this._editor : nothing}`;
  }
}
