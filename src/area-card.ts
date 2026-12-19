import { sourcePlanArea } from "./area-types";
import { roomCanvas } from "./room-canvas";
import { fitAreaOverlays } from "./area-overlay-fit";
import type { AreaFloorplanCardConfig as FloorplanCardConfig } from "./area-types";
/** Source ownership stays here; the full card receives an ordinary resolved drawing. */
import { LitElement, html, css, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { FloorplanCard } from "./floorplan-card";
import { loadFloorplanSource } from "./floorplan-source";
import type { HomeAssistant } from "./types";

@customElement("easy-floorplan-area-card")
export class AreaFloorplanCard extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @state() private _error?: string;
  @state() private _config?: import("./types").FloorplanCardConfig;
  private _stopFit?: () => void;
  private _raw?: FloorplanCardConfig;
  private _request = 0;
  private _watchRequest = 0;
  private _loading = false;
  private _unsubscribe?: () => void;
  private _connection?: HomeAssistant["connection"];
  private _card = new FloorplanCard();
  static styles = css`:host { display:block; height:100%; } easy-floorplan-card { display:block; height:100%; } ha-card { padding:16px; }`;
  static async getConfigElement() {
    await import("./area-editor");
    return document.createElement("easy-floorplan-area-card-editor");
  }
  static getStubConfig() { return { type: "custom:easy-floorplan-area-card", source: { view: "" } }; }
  getCardSize() { return this._card.getCardSize(); }
  getGridOptions() { return this._card.getGridOptions(); }
  public setConfig(config: FloorplanCardConfig): void {
    if (!config?.source) throw new Error("Area Floorplan requires a source card. Set source.dashboard and source.view in YAML.");
    ++this._request;
    this._stopFit?.(); this._stopFit = undefined;
    this._stopWatch();
    this._raw = structuredClone(config);
    this._config = undefined;
    this._error = undefined;
    this._loading = false;
    this._watch();
    void this._load();
  }
  connectedCallback(): void {
    super.connectedCallback();
    this._watch();
    if (!this._loading) void this._load();
  }
  disconnectedCallback(): void {
    super.disconnectedCallback();
    ++this._request;
    this._loading = false;
    this._stopFit?.(); this._stopFit = undefined;
    this._stopWatch();
  }
  private _stopWatch(): void {
    ++this._watchRequest;
    this._unsubscribe?.();
    this._unsubscribe = undefined;
    this._connection = undefined;
  }
  private _watch(): void {
    const connection = this.hass?.connection;
    if (!this.isConnected || !this._raw || !connection || connection === this._connection) return;
    this._stopFit?.(); this._stopFit = undefined;
    this._stopWatch();
    this._connection = connection;
    const request = ++this._watchRequest;
    void connection.subscribeEvents((event: { data?: { url_path?: string | null } }) => {
      if ((event.data?.url_path || null) === (this._raw?.source.dashboard || null)) void this._load();
    }, "lovelace_updated").then(unsubscribe => {
      if (this.isConnected && request === this._watchRequest) this._unsubscribe = unsubscribe;
      else unsubscribe();
    }).catch(() => { /* Retry and reopening remain available. */ });
  }
  private async _load(): Promise<void> {
    if (!this.isConnected || !this.hass || !this._raw) return;
    if (typeof this._raw.source.view === "string" && !this._raw.source.view.trim()) return;
    const request = ++this._request, raw = this._raw;
    this._loading = true;
    this._error = undefined;
    try {
      const resolved = await loadFloorplanSource(this.hass, raw);
      if (request !== this._request) return;
      const config = roomCanvas(resolved, sourcePlanArea(raw.source), raw);
      config.type = "custom:easy-floorplan-card";
      this._card.setConfig(config);
      this._config = config;
    } catch (error) {
      if (request === this._request) this._error = error && typeof error === "object" && "message" in error ? String(error.message) : String(error);
    } finally {
      if (request === this._request) { this._loading = false; this.requestUpdate(); }
    }
  }
  protected willUpdate(changed: PropertyValues): void {
    if (changed.has("hass")) {
      this._card.hass = this.hass;
      this._watch();
      if (!this._config && !this._loading && !this._error) void this._load();
    }
  }
  protected updated(): void {
    if (this._config && sourcePlanArea(this._raw?.source) && this.isConnected && !this._stopFit) {
      void this._card.updateComplete.then(() => {
        if (this.isConnected && !this._stopFit) this._stopFit = fitAreaOverlays(this._card);
      });
    }
  }
  protected render() {
    if (this._error) return html`<ha-card><p role="alert">${this._error}</p><ha-button @click=${() => this._load()}>Retry source</ha-button></ha-card>`;
    if (!this._config) return html`<ha-card><p role="status">${typeof this._raw?.source?.view === "string" && this._raw.source.view.trim() ? "Loading floorplan source…" : "Set source.view in YAML to choose a source floorplan."}</p></ha-card>`;
    return html`${this._card}`;
  }
}
