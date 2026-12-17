# Home Plan

[![hacs][hacs-badge]][hacs-url]
[![release][release-badge]][release-url]
[![license][license-badge]](LICENSE)

Home Plan is a Lovelace card for Home Assistant that turns your home into a plan you
can look at and operate. Lay out the rooms in a drag-and-drop editor — walls, doors,
windows, furniture, labels — attach your entities to it, and then watch and control
lights, covers, switches and sensors right where they sit, flat in 2D or raised in 3D.

<a href="https://buymeacoffee.com/midas_euro" target="_blank">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" style="height: 60px !important; width: 217px !important;" >
</a>

[Installation](#installation) · [Your first plan](#create-your-first-plan) · [Documentation](#documentation)

<a name="what-you-can-end-up-with"></a>

## Features

- **Trace what you already have** — load a PDF or a photo of your plan, set its scale,
  and draw the walls over it. See
  [Tracing over an existing plan](docs/editor.md#tracing-over-an-existing-plan).
- **Draw and arrange** — walls, doors snapped into place, windows, furniture, text and
  devices, with undo/redo, copy/paste and position locking. A room edge can be a wall,
  a divider or simply open, and Shift-click joins two adjoining rooms. See
  [Areas](docs/elements.md#areas).
- **Plan check** — the editor points out wall ends that almost meet and walls lying on
  top of each other, with one-click Join / Remove / Trim. See
  [Plan check](docs/editor.md#plan-check).
- **Your devices, live** — operate lights and switches, read sensors, and follow doors,
  windows, shutters, awnings and curtains as they move. Labels can sit on any side of an
  element, or [pick the clearest side](docs/elements.md#devices) for you
  (`labelPosition: auto`).
- **Readings inside the badge** — the value shows in the circle, rounded to fit; set
  `badgeDecimals` to keep decimals (`18.4°`) or follow the entity's own display
  precision. See [Item (device)](docs/configuration.md#item-device).
- **Fill-level icons** — the badge icon fills according to its reading, so a drop shows
  humidity and a battery its charge. See [Devices](docs/elements.md#devices) (`fill`).
- **Light** — coloured light from lamps and spots, day/night dimming, sunlight,
  moonlight and ambient daylight, with the sun at its real height on
  [vertical sections](docs/lighting.md#sunlight-on-a-section).
- **Rooms and presence** — zoom into a room, connect it to a Home Assistant area, show
  presence ripples and follow positions reported by distance sensors.
- **Profile pictures** — a person's Home Assistant picture can fill their badge
  (`badgeContent: picture`), clipped to the badge shape. See
  [Profile pictures](docs/elements.md#profile-pictures).
- **Zoom and pan** — optional +/− buttons that keep a zoom level, and a plan you can
  drag around while zoomed, with a mouse or one finger (`zoomControls`). See
  [Zoom buttons and dragging](docs/appearance.md#zoom-buttons-and-dragging).
- **Several floors** — move between floors, or walk up a staircase.
- **Floor summaries** — badges in the floor switcher aggregating temperature, humidity,
  presence, lights and windows.
- **Callout info-panels** — floating HUD panels with SVG leader lines anchored to a room,
  a piece of furniture, a roof or a coordinate, in 2D and 3D.
- **Actions on furniture** — give a piece a tap, hold or double-tap action. A round icon
  marks it as pressable, or set `showIcon: false` and the drawing itself becomes the
  button. See [actions on furniture](docs/behavior.md#actions-on-furniture).
- **2D and 3D** — the same plan flat, or with walls and furniture raised.
- **[Detailed 3D furniture](docs/appearance.md#detailed-3d-furniture)** — 35 opt-in
  models in the isometric view (`furniture3d`), with an optional separate cut height for
  furniture.
- **Window sill height** — floor-to-ceiling or high windows in 3D through `sill`. See
  [Configuration](docs/configuration.md#opening-door--window--skylight--passage).
- **Tilt-and-turn windows** — a second sensor (`tiltEntity`) tells a tilted window from a
  swung one. See [Tilt-and-turn windows](docs/configuration.md#tilt-and-turn-windows).
- **Multipane windows and doors** — several panes, with configurable glazing, infill and
  frames. See [Multipane windows and doors](docs/window-multipane.md).
- **Conditional visibility** — show a device only while a Home Assistant condition holds.
  See [Conditional device visibility](docs/behavior.md#conditional-device-visibility).
- **Shared floorplans** — an area card reuses a floorplan from a dashboard, with its own
  view settings. See [Shared floorplans](docs/shared-floorplan.md).
- **Outdoor courtyard and stacked house** — the outside of the whole house, all levels
  stacked at their real elevations, with ground slabs and 3D roofs.
- **Appearance** — skins and named colours, a background image to trace (inverted, or
  swapped for a dark version in dark mode), and a plan that scales to your screen.

## Installation

### HACS (recommended)

Home Plan is distributed as a **custom repository**. Add it in one click:

[![Open Home Plan in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=motaviegas&repository=home-plan&category=frontend)

Or do it by hand:

1. In Home Assistant, open **HACS**.
2. Open **⋮ → Custom repositories**.
3. Add `https://github.com/motaviegas/home-plan` with category **Dashboard** (also
   called Plugin).
4. Find **Home Plan** and click **Download**.
5. Hard-refresh your browser (Cmd/Ctrl-Shift-R).

HACS adds the dashboard resource automatically.

### Manual

1. Download `home-plan-card.js` from the [latest release][release-url].
2. Copy it to `<config>/www/home-plan-card.js`.
3. Add a dashboard resource under **Settings → Dashboards → ⋮ → Resources → Add**:
   - URL: `/local/home-plan-card.js`
   - Type: **JavaScript module**
4. Hard-refresh your browser.

## Create your first plan

1. Edit your Home Assistant dashboard, select **Add card**, open the **By card** tab and
   choose **Home Plan**. Its tile shows a sample room; your new card starts empty.
2. In the visual editor, choose **Wall** and drag to draw each wall.
3. Choose **Door** or **Window** and place it on a wall.
4. Choose **+ Add → Device**, move it into place, then select its Home Assistant
   entity in the **Selection** inspector.
5. **Save** the card and leave dashboard edit mode to try the controls.

The visual editor writes the configuration for you. To start through a **Manual**
card instead, paste this YAML and switch to the visual editor:

```yaml
type: custom:home-plan-card
overlayScale: plan
```

Use the [element guide](docs/elements.md) for device settings, rooms, trackers and
animations. The [editor guide](docs/editor.md) explains saving without closing the
editor and locking finished elements in place.

## Documentation

<!-- Preserve section links from older README versions. Each anchor lands beside the
     guide containing the moved material. Link directly to docs/ in new text. -->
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

See the [release notes][release-url] for published changes.

## Development

Build commands and test guidance are in [Contributing](CONTRIBUTING.md).
The [local Home Assistant guide](docker/README.md) explains the Docker demo,
its sample plan and the development workflow.

## Support

Use [Issues](https://github.com/motaviegas/home-plan/issues) to report bugs
or request features, and [Discussions](https://github.com/motaviegas/home-plan/discussions)
to ask questions and share your setup.

## Credits

Home Plan is a fork of [Easy Floorplan](https://github.com/nicosandller/easy-floorplan)
by Nicolas Sandller, taken under the MIT licence. The original copyright notice is kept
unchanged in [LICENSE](LICENSE).

## License

[MIT](LICENSE)

[hacs-badge]: https://img.shields.io/badge/HACS-Custom-41BDF5.svg
[hacs-url]: https://github.com/hacs/integration
[release-badge]: https://img.shields.io/github/v/release/motaviegas/home-plan
[release-url]: https://github.com/motaviegas/home-plan/releases
[license-badge]: https://img.shields.io/github/license/motaviegas/home-plan
