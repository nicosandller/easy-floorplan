# Easy Floorplan

[![hacs][hacs-badge]][hacs-url]
[![release][release-badge]][release-url]
[![license][license-badge]](LICENSE)

A Home Assistant Lovelace card for building an interactive floorplan with a visual
drag-and-drop editor. Draw walls, place furniture and connect your devices to see
and control your home in 2D or 3D.

<a href="https://www.buymeacoffee.com/nicosandller" target="_blank">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" style="height: 60px !important; width: 217px !important;" >
</a>

[Installation](#installation) · [Your first plan](#create-your-first-plan) · [Documentation](#documentation)

<a name="what-you-can-end-up-with"></a>

https://github.com/user-attachments/assets/ee1d5fb9-e40e-43af-a748-70698e2e455e

See [Shared floorplans](docs/shared-floorplan.md) for using the Area card to display one source drawing with different view settings across dashboards.

## Features

- **Multipane windows and doors** — stack window panes with independent opening motions, or combine glass and solid door panels. Choose proportions and frame colors. See [Multipane configuration](docs/window-multipane.md).

- **Trace a plan** — load a PDF or image in the editor, calibrate its scale and trace walls over it. See [Tracing over an existing plan](docs/editor.md#tracing-over-an-existing-plan).

- **Visual editing** — draw walls, snap doors and windows into place, and arrange
  furniture, text and devices with undo/redo, copy/paste and position locking.
  Room edges can mix wall, divider and open segments, and adjoining rooms can be
  joined with a Shift-click. See [Areas](docs/elements.md#areas).
- **Plan check** — the editor flags wall ends that nearly meet and walls drawn on top of each other, with one-click Join / Remove / Trim. See [Plan check](docs/editor.md#plan-check).
- **Live devices** — control lights and switches, show sensor readings, and follow
  doors, windows, shutters, awnings and curtains as they open and close. Device
  labels can sit on any side, or [pick the clearest one](docs/elements.md#devices) (`labelPosition: auto`).
- **Readings in the badge** — a value badge shows the reading inside the circle, rounded
  to fit; set `badgeDecimals` to keep decimals (`18.4°`) or follow the entity's display
  precision. See [Item (device)](docs/configuration.md#item-device).
- **Fill-level icons** — a badge's icon fills with its reading, so a drop shows humidity
  and a battery its charge. See [Devices](docs/elements.md#devices) (`fill`).
- **Lighting** — colored light from your lamps and spots, day/night dimming, sunlight,
  moonlight and ambient daylight, with sunlight at the sun's real height on
  [vertical sections](docs/lighting.md#sunlight-on-a-section).
- **Rooms and presence** — zoom into rooms, link Home Assistant areas, show
  presence ripples and track positions from distance sensors.
- **Profile pictures** — show a person's Home Assistant picture in their badge
  (`badgeContent: picture`), clipped to the badge shape. See [Profile pictures](docs/elements.md#profile-pictures).
- **Zoom and pan** — opt-in +/− buttons that hold a zoom level, and dragging the
  plan around while zoomed, with a mouse or one finger (`zoomControls`). See
  [Zoom buttons and dragging](docs/appearance.md#zoom-buttons-and-dragging).
- **Multiple floors** — switch between floors or navigate with a staircase.
- **Floor summaries** — aggregated floor badges (temp, humidity, presence, lights, windows) directly in the switcher.
- **Spatial telemetry callouts** — floating HUD info-panels with SVG leader lines anchored to rooms, furniture, roofs or coordinates in 2D and 3D.
- **Furniture actions** — give a piece a tap, hold or double-tap action. A round
  action icon marks it, or set `showIcon: false` to make the drawing itself the
  button. See [actions on furniture](docs/behavior.md#actions-on-furniture).
- **2D and 3D views** — display the same plan flat or with raised walls and furniture.
- **[3D furniture models](docs/appearance.md#detailed-3d-furniture)** — 35 opt-in detailed furniture models in the isometric view (`furniture3d`), with an optional separate furniture cut height.
- **Window sill height** — draw floor-to-ceiling or high windows in 3D with `sill`. See [Configuration](docs/configuration.md#opening-door--window--skylight--passage).
- **Tilt-and-turn windows** — tell tilted from swung open with a second sensor (`tiltEntity`). See [Tilt-and-turn windows](docs/configuration.md#tilt-and-turn-windows).
- **Outdoor courtyard & 3D stacked house** — exterior view of the entire house stacking all levels at physical elevations, with ground slabs and 3D roofs.
- **Appearance** — choose skins and named colors, add a background image to trace
  (inverted, or swapped for a dark version, in dark mode), and let the plan scale to your screen.

## Installation

### HACS (recommended)

Distributed as a **custom repository**. Add it in one click:

[![Open Easy Floorplan in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=nicosandller&repository=easy-floorplan&category=frontend)

Or add it manually:

1. In Home Assistant, open **HACS**.
2. Open **⋮ → Custom repositories**.
3. Add `https://github.com/nicosandller/easy-floorplan` with category
   **Dashboard** (also called Plugin).
4. Find **Easy Floorplan** and click **Download**.
5. Hard-refresh your browser (Cmd/Ctrl-Shift-R).

HACS adds the dashboard resource automatically.

### Manual

1. Download `easy-floorplan-card.js` from the [latest release][release-url].
2. Copy it to `<config>/www/easy-floorplan-card.js`.
3. Add a dashboard resource under **Settings → Dashboards → ⋮ → Resources → Add**:
   - URL: `/local/easy-floorplan-card.js`
   - Type: **JavaScript module**
4. Hard-refresh your browser.

## Create your first plan

1. Edit your Home Assistant dashboard, select **Add card**, open the **By card** tab and
   choose **Easy Floorplan**. Its tile shows a sample room; your new card starts empty.
2. In the visual editor, choose **Wall** and drag to draw each wall.
3. Choose **Door** or **Window** and place it on a wall.
4. Choose **+ Add → Device**, move it into place, then select its Home Assistant
   entity in the **Selection** inspector.
5. **Save** the card and leave dashboard edit mode to try the controls.

The visual editor writes the configuration for you. To start through a **Manual**
card instead, paste this YAML and switch to the visual editor:

```yaml
type: custom:easy-floorplan-card
overlayScale: plan
```

Use the [element guide](docs/elements.md) for device settings, rooms, trackers and
animations. The [editor guide](docs/editor.md) explains saving without closing the
editor and locking finished elements in place.

## Documentation

<!-- Preserve section links from older README versions. Each anchor lands beside
     the guide containing the moved material. Link directly to docs/ in new text. -->
<a name="feature-guides"></a>

| Guide | What it covers |
| --- | --- |
| <a name="locking-elements-in-place"></a>[Editor](docs/editor.md) | Applying changes and locking elements in place. |
| [Editor workspace](docs/editor-workspace.md) | Drawing tools, settings tabs, zoom and phone layouts, with screenshots. |
| <a name="elements"></a><a name="devices"></a><a name="animations"></a><a name="press-feedback"></a><a name="doors-windows-skylights--passages"></a><a name="areas"></a><a name="live-position-trackers"></a><a name="presence-ripples"></a><a name="fans"></a>[Elements and controls](docs/elements.md) | Devices, openings, rooms, trackers and animations, with examples. |
| <a name="configuration-reference"></a><a name="more-readings-per-device"></a>[Configuration](docs/configuration.md) | YAML keys, defaults, coordinates and a complete example. |
| <a name="follow-the-sun"></a><a name="sunlight"></a>[Lighting](docs/lighting.md) | Device light, sun, moon, skylights, ambient daylight and clouds. |
| <a name="skins"></a><a name="overlay-scale"></a><a name="compact-header"></a><a name="rotation-that-follows-the-screen"></a><a name="styling-hooks-card-mod"></a>[Appearance](docs/appearance.md) | Skins, colors, line art, SVG export, 3D view, room navigation, scaling and styling. |
| <a name="dead-spaces"></a><a name="doors-on-locks"></a><a name="actions-on-rooms"></a><a name="stairs-that-change-floor"></a><a name="offline-devices"></a><a name="advanced-hiding-logic"></a>[Behaviour](docs/behavior.md) | Actions, visibility, floor navigation and unavailable entities. **Behavior → Show code editor** sets YAML-only actions, such as popup-card's `fire-dom-event`, on one element without the whole-card YAML. |
| [Roofs](docs/roofs.md) | Roof styles (gable, hip, shed, flat), configuration, overhang, and editing |
| [Outdoor 3D Stacking](docs/outdoor-3d-stacking.md) | Multi-floor exterior elevation, ground slabs, and roof rendering. |
| [Floor summaries](docs/floor-summaries.md) | Aggregated switcher badges (climate, presence, lights, openings) with sensor discovery. |
| [Callout info-panels](docs/callout-panels.md) | Spatial telemetry HUD cards with leader lines anchored to elements in 2D/3D. |
| [Furniture symbols](furniture/README.md) | Creating and contributing your own symbols. |
| [Video walkthrough](https://youtu.be/M-b7xK-4Bpw) | A community setup guide in Italian. |

See the [release notes][release-url] for published changes.

## Development

Build commands and test guidance are in [Contributing](CONTRIBUTING.md).
The [local Home Assistant guide](docker/README.md) explains the Docker demo,
its sample plan and the development workflow.

## Support

Use [Issues](https://github.com/nicosandller/easy-floorplan/issues) to report bugs
or request features, and [Discussions](https://github.com/nicosandller/easy-floorplan/discussions)
to ask questions and share your setup.

## License

[MIT](LICENSE)

[hacs-badge]: https://img.shields.io/badge/HACS-Custom-41BDF5.svg
[hacs-url]: https://github.com/hacs/integration
[release-badge]: https://img.shields.io/github/v/release/nicosandller/easy-floorplan
[release-url]: https://github.com/nicosandller/easy-floorplan/releases
[license-badge]: https://img.shields.io/github/license/nicosandller/easy-floorplan
