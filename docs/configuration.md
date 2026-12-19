# Configuration reference

Every key the card accepts. The editor writes this for you — you only need this file
to hand-edit YAML or to see what a control maps to.

Back to the [README](../README.md).

## Writing coordinates in YAML

Quote the lowercase **key** `'y'` wherever you write a coordinate, including
openings, devices, furniture, text, trackers, area points and the floor switcher:

```yaml
'x': 480
'y': 141
```

Home Assistant's YAML 1.1 editor can interpret both unquoted `y` and `Y` as
boolean `true`, saving the coordinate as `'true': 141`. Replace that key with
`'y': 141`; quoting the value or using uppercase `'Y'` does not fix the key.
The card and visual editor report the affected configuration path when a
required `y` is missing or is not a finite number. The visual editor creates
the lowercase property and Home Assistant quotes it when writing YAML.

The examples also quote `'x'` for consistency. This is optional: unquoted `x`
is safe, and Home Assistant's YAML serializer may remove those unnecessary
quotes when saving while retaining the required quotes around `'y'`.

## Top level

| Option       | Type     | Default            | Description                                  |
| ------------ | -------- | ------------------ | -------------------------------------------- |
| `type`       | string   | —                  | `custom:easy-floorplan-card`                 |
| `title`      | string   | —                  | Optional card header.                        |
| `width`      | number   | `1000`             | Virtual canvas width, in canvas units.       |
| `height`     | number   | `600`              | Virtual canvas height, in canvas units.      |
| `grid`       | number   | `20`               | Gap between grid lines, in canvas units — smaller means finer. |
| `snap`       | number   | follows `grid`     | Snap step in canvas units, always absolute. Omit to follow the grid, `0` for free placement. The editor shows a custom step as a percentage of the grid. |
| `rotation`   | number   | `0`                | Rotate the card `90`, `180` or `270`° — a landscape plan on a portrait wall tablet. Icons and labels stay upright; the editor always shows the plan as drawn. |
| `rotationPortrait` | number | (same as `rotation`) | Rotation to use while the **screen** is portrait, overriding `rotation`. Unset means `rotation` applies whichever way the screen is. See [Rotation that follows the screen](appearance.md#rotation-that-follows-the-screen). |
| `rotationLandscape` | number | (same as `rotation`) | Rotation to use while the screen is landscape. The mirror of `rotationPortrait`; set either, or both. |
| `view` | string | `2d` | `3d` shows standing walls, openings and furniture. Display only; the editor stays flat. See [3D view](appearance.md#3d-view). |
| `projection` | string | `plan` | Prototype alias: `iso` selects 3D when `view` is unset. |
| `appearance` | string | `normal` | `line-art` draws crisp outlines on white while keeping device states and actions live. See [Live appearance and view controls](appearance.md#live-appearance-and-view-controls). |
| `showViewControls` | boolean | `false` (enabled for new plans) | Show 2D/3D, Normal/Line art, quarter-turn rotation and reset controls below the plan. Viewer choices stay local to this card. |
| `showExport` | boolean | `false` | Offer an optional SVG download in the view controls, or an **Export SVG** button when those controls are hidden. Downloads static line art of the active floor in the current view and rotation. See [SVG export](appearance.md#svg-export). |
| `wallHeight` | number | `60` | Standing wall height in canvas units, clamped to 0–400. Ignored in 2D. Can be overridden per wall via `height`. |
| `furniture3d` | boolean | `false` | Opt in to detailed furniture models in the isometric view; missing models retain block rendering. See [3D furniture](appearance.md#detailed-3d-furniture). |
| `furnitureSeparateSection` | boolean | `false` | With detailed models enabled, use a separate furniture cut instead of `wallHeight`. |
| `furnitureSectionHeight` | number | `180` | Separate furniture cut height in canvas units, clamped to 0–400. Used only when both furniture options are enabled. |
| `wallOpacity` | number | `1` | Standing wall opacity, clamped to 0–1. Furniture and opening panels keep their own paint. Ignored in 2D. |
| `showDeadSpaces` | boolean | `false` | Hatch every space the walls seal off that no door or window reaches, worked out from the walls and openings themselves. See [Dead spaces](behavior.md#dead-spaces). |
| `sunDimming` | boolean | `false` | Dim through dusk, brighten through dawn, from the HA instance's sun. See [Follow the sun](lighting.md#follow-the-sun). |
| `sunBrightnessMin` | number | `0.45` | Brightness once the sun is fully down, 0–1. |
| `sunBrightnessMax` | number | `1` | Brightness in full daylight, 0–1. |
| `sunlight`   | boolean  | `false`            | Let the sun in: light through every window and open door, walls casting the shade behind them. See [Sunlight](lighting.md#sunlight). |
| `north`      | number   | `0`                | Where north points on the plan, degrees clockwise from the top of the canvas. What makes the sun angle describe the house rather than the drawing. |
| `sunBearing` | number   | live sun           | Compass bearing of **where the sun is** (0 = north, 90 = east); the light travels the other way. Absent, the plan follows `sun.sun`'s azimuth and the light swings through the day. |
| `sunShade`   | boolean  | `true`             | Darken everywhere the light does not reach. Off draws the patches alone, leaving the plan as bright as it was. |
| `sunlightColor` | string | warm white        | Colour of the light the openings let in. |
| `sunShadeColor` | string | black             | Colour of that shade — a blue reads as cold north light, a warm grey as dusk. |
| `ambientDaylight` | boolean | `false`          | Soft room-aware daylight from the sky through exterior openings, independent of sun bearing. Needs Area polygons. See [Ambient daylight](lighting.md#ambient-daylight). |
| `sunReach`   | number   | `0.34`             | How far light carries from an opening, as a fraction of the plan's shorter side. It fades out over that distance rather than stopping at it, and shortens as the sun climbs. Clamped to `0.02`–`1.5`; anything unreadable falls back to the default. |
| `skylightDrop` | number | `0.55`             | How far a **skylight's** patch of sun slides from the skylight before it reaches the floor, as a fraction of `sunReach`. Stated against the reach because the reach already carries `1/tan(elevation)`, which is exactly the factor a ceiling height needs — so a midday sun drops the light nearly straight down and an evening one throws it across the room. Per skylight, `ceilingHeight` multiplies it. Clamped to `0`–`4`. |
| `moonlight` | boolean | `false` | Once the sun is down, let the moon in through the same openings: a cool light from the moon's real position, as bright as it is full. Needs `sunlight` following the real sun. See [Moonlight](lighting.md#moonlight). |
| `cloudCoverEntity` | string | — | A `weather` entity (its `cloud_coverage`) or a cloud cover sensor in %. Cloud thins the sun patches to a quarter at full cover, keeping the shade, and ambient daylight to 70%; unreadable dims nothing. See [Clouds](lighting.md#clouds). |
| `skin`       | string   | `default`          | Built-in look for the whole plan: `default`, `odnetnin`, `pastel` or `tron`. See [Skins](appearance.md#skins). |
| `pressEffect`| string   | `scale`            | Feedback when a device is pressed: `scale`, `ripple`, `flash` or `none`. Only devices that actually do something respond. See [Press feedback](elements.md#press-feedback). |
| `offlineStyle`| string  | `dim`              | How a device whose entity is **offline** is drawn: `dim`, `strike` (dimmed with a diagonal through the badge) or `none`. See [Offline devices](behavior.md#offline-devices). |
| `compactHeader`| boolean | `false`           | Draw the title inside the plan and the floor buttons in a row, instead of spending a card header row on them. See [Compact header](appearance.md#compact-header). |
| `overlayScale`| string  | `fixed`; `plan` in new plans | How badges, labels, room names and text are sized: `plan` = canvas units so they scale with the drawing, `fixed` = screen pixels. A card added from the picker is created with `plan`; a config that doesn't say renders `fixed`, which is what every plan drawn before the option existed was laid out in. See [Overlay scale](appearance.md#overlay-scale). |
| `overlayMinWidth` | number | — | Minimum displayed plan width (px) used to size the overlay under `plan`; 0 disables it. See [Minimum overlay size](appearance.md#minimum-overlay-size). |
| `zoomedOverlayScale` | number \| `auto` | `1` | Overlay size while zoomed in to a room, as a multiple of its size at full plan. `auto` grows badges with the room instead — bigger by exactly the room's own zoom factor, so a focused room reads larger while its devices crowd each other no worse than at full plan, which no fixed multiplier can express because the fitted zoom differs room by room. `1` — the default — holds badges, labels and text at the size they have unzoomed, which is what zooming has always done. Raise it for a wall tablet read at arm's length, lower it to get a dense room's badges out of the way. Applies to the whole overlay so a badge and its label scale as one thing, and does nothing at full plan. |
| `roomFocus`  | boolean \| object | — | Walk the zoom from room to room. `true` adds previous/next controls and lets the arrow keys move between rooms — the only way to zoom a room without a pointer, since a room that merely zooms is not a tab stop. As an object: `controls` (default `true`), `interval` seconds to dwell on each room before moving on (2–600, omitted means it only moves when asked), and `rooms` naming the visiting order. Any tap or key press restarts the dwell. See [Moving between rooms](appearance.md#moving-between-rooms). |
| `zoomControls` | boolean | `false` | Adds +/− buttons that zoom in steps of 1.5× about the middle of the view (up to 10×) and hold that level, lets the zoomed plan be dragged around with a mouse or one finger, makes Ctrl+wheel (or a trackpad pinch) zoom about the cursor, and lets two fingers pinch-zoom and pan on a touch screen. Starts from a zoomed room when there is one. Escape and the zoom-out button return to the whole plan. See [Zoom buttons and dragging](appearance.md#zoom-buttons-and-dragging). |
| `background` | string   | skin / card bg     | Canvas background color (CSS / hex). Overrides the skin's paper. |
| `palette`    | Palette[]| —                  | Named colours for this plan, referenced from any colour field as `var(--fp-color-<name>)`. See [Named colors](appearance.md#named-colors). |
| `roomTints`  | string   | `off`              | `auto` gives every room without its own `color` a soft tint, different from the rooms it shares a wall with and stable across reloads. See [Room tints](appearance.md#room-tints). |
| `floors`     | Floor[]  | —                  | Per-floor element groups (see [Floor](#floor)).   |
| `defaultFloor`| string  | first floor        | Id of the floor shown first, unless the URL names one (see [Floor](#floor)). |
| `floorSwitcher` | object | classic, automatic layout, top-right corner | Optional `style: default` or `buttons` (larger dashboard buttons); `layout: auto`, `horizontal` or `vertical`. Optional `x` and `y` place the centre in canvas units and follow `rotation`. Style and layout work without coordinates. See [Floor button appearance](appearance.md#floor-button-appearance) and [position](appearance.md#where-the-floor-switcher-sits). |
| `walls`      | Wall[]   | `[]`               | Wall segments (single-floor / floor 1).      |
| `openings`   | Opening[]| `[]`               | Doors, windows, skylights and passages.      |
| `items`      | Item[]   | `[]`               | Entity devices.                              |
| `texts`      | Text[]   | `[]`               | Free text labels.                            |
| `furniture`  | Furniture[]| `[]`             | Gray furniture/fixture diagrams.             |
| `trackers`   | Tracker[]| `[]`               | Live position trackers (see [Tracker](#tracker)).    |
| `areas`      | Area[]   | `[]`               | Named room polygons (see [Area](#area)).          |
| `panels`     | FloorInfoPanel[] | `[]`         | Floating callout HUD and telemetry panels (see [Callout panels](callout-panels.md)). |
| `symbols`    | map      | —                  | Furniture symbols this plan defines for itself, merged over the shipped library. See [Drawing your own](#drawing-your-own). |
| `historyReplay` | object | disabled | Optional history replay controls. Set `enabled: true` to show replay controls and load Home Assistant history for mapped entities only. |

When `floors` is present each floor carries its own `walls`, `openings`, `items`, `texts`,
`furniture`, `trackers`, `areas` and `panels`. The top-level arrays describe a single implicit floor
and remain valid for backward compatibility.

### Palette

One entry per named colour. See [Named colors](appearance.md#named-colors) for how to
point a field at one.

| Option  | Type   | Default | Description                                            |
| ------- | ------ | ------- | ------------------------------------------------------ |
| `name`  | string | —       | Shown in the dropdown, and what the reference is built from: lowercased, with anything but letters and digits turned into `-`. `Warm white` is `var(--fp-color-warm-white)`. |
| `color` | string | —       | Any colour the card accepts — hex, a CSS name, `rgb()`, `color-mix()`, or a theme `var()`. |

An entry with no usable name, or a colour the card would refuse anywhere else, is
dropped — the rest of the palette still works. Two names that reduce to the same
reference are the same colour, and only the first is kept.

## History replay

`historyReplay` is optional and off by default.

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | `false` | Offers the **Replay** button on the card. Replay itself stays off until you press it. |
| `lookbackSeconds` | number | `3600` | Initial replay window length in seconds. Must be positive. |
| `defaultSpeed` | number | auto | Playback speed in simulated seconds per real second. `1` means real-time. |
| `debug` | boolean | `false` | Log replay lifecycle (load, seek, play, pause) to the browser console. Off by default — seeking logs once per frame. |
| `numericSteps` | number | unset | Thin numeric sensor drift to this many levels of each sensor's observed range, to cut the time a freshly loaded window takes to draw. Discrete states — lights, doors, covers — are never thinned. Unset keeps every point. |

`enabled: true` puts a **Replay** button on the card and nothing else. The plan keeps
showing live state until you press it; opening the panel loads the chosen window and
puts the plan at the *start* of it, and the **live** button in the panel's corner
closes replay and hands the plan back to Home Assistant. There is no separate on/off
setting and no mode to be stuck in: open means replay, closed means live. The panel's
clock — the highlighted timestamp in its header, and the one riding the timeline
playhead — is where in time the plan is being drawn from.

Closing keeps the window loaded, so reopening on the same range does not fetch it
again.

A busy plan can load thousands of points a numeric sensor never meaningfully moved
through, and each one becomes a marker on the timeline. `numericSteps: 25` keeps the
shape of every curve — including its peaks — while drawing far fewer of them:

```yaml
historyReplay:
  enabled: true
  lookbackSeconds: 7200
  numericSteps: 25
```

In the expanded lane view, clicking a lane's label switches that lane off — its
markers go, and so does its contribution to the collapsed summary bar. The row stays
behind, struck through, so you can click it again; a "Show all" control appears while
anything is hidden, including after you collapse the lanes. It's a view preference for
the session, not config.

Separately from this, and not configurable: the timeline draws at most 150 markers
per lane, spending them on each sensor's largest moves. A sensor that genuinely
swings across its whole range — a distance tracker, say — survives `numericSteps`
almost intact and would still paint the lane as one solid bar. Replay steps through
every value it loaded either way; the cap only decides what gets a marker.

## Floor

`{ id, name, short?, color?, haFloor?, image?, imageFit?, imageOpacity?, walls, openings, items, texts, furniture, trackers, areas, panels }`
— a named floor with its own elements. Add, rename, reorder, switch and delete floors from
the editor's **floor** controls; the card shows a switcher when there is more than one.

- **`short`** — abbreviation for the card's switcher button (`GF`, `1st`…), full name as
  its tooltip. **`color`** accents that button while its floor is active. The top-level
  **`defaultFloor`** picks which floor the card opens on. `?floor=` in the URL opens another
  one by id or `haFloor`, for example `/dashboard-home/0?floor=basement`. A card without that
  floor ignores it.
- **`panels`** — floating callout HUD panels and telemetry cards anchored to rooms, furniture,
  roofs, or fixed coordinates. See [Callout info-panels](callout-panels.md).
- **`haFloor`** — id of a linked Home Assistant floor, set from the floor gear popover.
  It auto-names the floor and lets a `?floor=` link name it.
- **`sectionFacing`** — makes the floor a **vertical section** (issue #414): a cut through
  the building with the sky at the top and the ground at the bottom, storeys stacked one
  above the other. The value is the compass bearing you face when looking at the drawing
  (0 = north, 90 = east). Set it from the floor gear popover's **Vertical section** switch.
  See [Sunlight on a section](lighting.md#sunlight-on-a-section).
- **`image`** — a background URL (e.g. `/local/floorplan.png`) drawn behind the elements,
  for tracing over a real plan. **`imageOpacity`** (0–1, default 1) fades it.
- **`imageFit`** — how that image maps onto the canvas, per floor so scans of differing
  resolutions can each choose:

| `imageFit` | What it does |
| --- | --- |
| `stretch` *(default)* | Fills the canvas, distorting if the ratios disagree. |
| `contain` | Scales to fit, keeping proportions — may leave the canvas showing on two sides. |
| `cover` | Fills the canvas keeping proportions, cropping the overflow. |

`stretch` is the default so plans already traced over one don't shift away from their
walls. Note the card is still stretched into whatever box the dashboard gives it, so keep
`width` / `height` close to the shape it occupies on screen or a `contain` image looks
distorted anyway.

- **`lightLayers`** — pictures of light added on top of `image`, for a background rendered
  from a 3D model: one per lamp (`entity`), a few for the sun (`sun: <bearing>`) and one for
  the sky (`sun: "sky"`). See [Rendered light layers](lighting.md#rendered-light-layers).
- **`overlays`** — cut-outs of things that come and go (a car on the driveway, a door
  drawn open), shown while an entity is in a given state and lit by their own light
  layers. See [Things that come and go](lighting.md#things-that-come-and-go-overlays).
- **`screens`** — a media player's picture shown on a TV in the plan: `{ entity, corners:
  { tl, tr, bl }, states?, opacity? }`. The picture (`entity_picture`, e.g. the screen
  capture of an Android TV / Fire TV media player, or album art) is stretched onto the
  parallelogram given by the screen's top-left, top-right and bottom-left corners on the
  canvas, and follows the entity as the picture changes. It shows in any state but `off`,
  `standby`, `unavailable` and `unknown`, or only in the listed `states`. A capture that is entirely
  black (a streaming app that blocks screen capture) is not drawn unless `showBlank: true`,
  so a TV light layer (`flicker: true`) can stand in for it. During [History Replay](#history-replay)
  no picture is drawn: the player's picture is not part of its history, so live content would
  pass as the past. On a plan rendered with an
  orthographic camera every flat rectangle is a parallelogram on the canvas, so three
  corners place it exactly.

  ```yaml
  screens:
    - entity: media_player.living_room_tv
      corners: { tl: { x: 675, 'y': 88 }, tr: { x: 703, 'y': 144 }, bl: { x: 675, 'y': 112 } }
  ```

  ![A TV in a rendered demo apartment showing the player's picture, changing with it, and an all-black capture skipped](img/screens.gif)

### Background images on older WebViews

An older WebView can leave a device badge visible while the plan and background
image disappear because the plan has collapsed to zero width. The card includes
a width fallback to keep the plan visible when the WebView cannot use its normal
height-aware sizing.

The comparison below reproduces this layout failure, consistent with the symptoms
in [issue #339](https://github.com/nicosandller/easy-floorplan/issues/339). It uses
Chromium with missing CSS support simulated; the cause on the reporter's Android
device still needs confirmation.

![Before the fallback, the plan collapses and only a badge remains; after the fallback, the background image and badge stay aligned.](img/floor-image-cqh-fallback.jpg)

## Wall

`{ id, x1, y1, x2, y2, thickness?, height?, kind?, locked? }` — endpoints in virtual units.

**`thickness`** is the stroke width in virtual units, set per wall by the **Thickness**
slider in the editor. It defaults to `8` and is capped at `10`: a doorway is cut through
the wall layer with a mask sized off the shared default, not per wall, so a wall drawn
wider than the cap would not be fully cleared by its own door or window.

**`height`** is the standing wall height in canvas units (`0..400`) in 3D isometric view
(`view: 3d` / `projection: iso`). When unset, the wall defaults to the card's overall
`wallHeight` setting (default `60`). Openings (doors, windows, passages) placed along the
wall automatically scale to match its height. Editor: **Height**. See
[Wall height](appearance.md#wall-height).

**`kind`** is `wall` (the default, never written) or `railing` — the low edge of a
balcony, terrace or gallery. A railing is drawn at 40% of the wall weight, lamp light and
sunlight carry on over it, and it seals off no dead space. Editor: **Kind**. See
[Balcony railings](appearance.md#balcony-railings).

## Opening (door / window / skylight / passage)

A `skylight` is a hole in the **ceiling** — a velux, a roof light, a lantern —
rather than in a wall, so it reads a slightly different set of these fields.
See [Skylights](lighting.md#skylights) for what the sun does with one and
[Roof windows](appearance.md#roof-windows) for how it is drawn.

| Field         | Type                        | Description                                            |
| ------------- | --------------------------- | ------------------------------------------------------ |
| `id`          | string                      | Unique id.                                             |
| `type`        | `door` \| `window` \| `skylight` \| `passage` | The kind of opening. A `passage` is a gap in the wall with nothing in it — an open doorway or an archway: it cuts the wall like a door but draws no leaf, arc or jambs, and is always open to light, so it ignores `motion`, `sash`, `sashSpan`, `sliderStyle`, `glazed` and `invert`. See [Passages](appearance.md#passages). A `skylight` snaps to no wall, cuts no wall band, opens no doorway for a lamp's pool, and is never the way into a [dead space](behavior.md#dead-spaces) — it is not in a wall to begin with. It is always top-hung, so it ignores `motion`, `sash`, `sashSpan`, `sliderStyle` and `flipH`. |
| `width`       | number                      | **Skylights only**: the other plan dimension, across `length`. A roof window is a rectangle you look down on, so it needs both sides — and the patch of sun it lays is that rectangle, moved. Defaults to 0.62 of `length` (portrait, like an ordinary velux). |
| `ceilingHeight` | number (clamped `0.1`–`8`) | **Skylights only**: how high the ceiling is here, as a multiple of an ordinary storey (default `1`). Not a distance — the plan has no vertical unit — but the multiplier on how far the patch of light slides before it lands, which is the only thing a ceiling height changes about a plan view. `2` is a stairwell, `0.6` a low attic. Scales `skylightDrop`. The editor's slider offers `0.2`–`4`, which is the useful range; YAML may go further and is clamped. |
| `sill`        | number (clamped `0`–`0.8`)  | **Windows only**: sill height as a share of the wall height (default `0.35`). `0` is a floor-to-ceiling window — a French window, a glazed wall — whose glass starts at the floor; `0.6` a high bathroom window. Only the 3D view draws it: a plan shows a window the same at any height, and the light is worked out on the plan. The editor offers it as **Sill height** under Shape. |
| `motion`      | `swing` \| `slide` \| `roll` \| `fixed` \| `awning` | How it moves: hinged (default), sliding panels, a roll-up curtain (garage / roller shutter), `fixed` — a window that does not open (bay, picture, sealed pane) — or `awning`, hinged at the head and swung out at the sill. A fixed opening draws no leaf and no arc, ignores `entity` for its drawing, and never counts as a gap; glazing still applies, so it passes daylight like the glass it is. See [Top-hinged windows](appearance.md#top-hinged-windows) for `awning`. |
| `sunlight`    | boolean                     | `false` takes this opening out of the **natural** light entirely — both [Sunlight](lighting.md#sunlight) and [Ambient daylight](lighting.md#ambient-daylight) — it admits no light and blocks it like wall, however open it is drawn. Editor: **Lets sunlight in**. For the solid door with no sensor, which the plan draws open. |
| `glazed`      | boolean                     | Lets light through even when shut. Defaults per type — a window and a skylight are glass, a door is not. Set `true` on a **patio or French door**, which is drawn as a door because that is how it swings but is a wall of glass; set `false` on an opaque window like a glass-brick panel or a hatch, which then admits light only as far as it is open. Every light layer reads it — [Sunlight](lighting.md#sunlight), [Ambient daylight](ambient-daylight.md) and a lamp's own pool — so glass is glass to all three. A **skylight** is the exception, and only for ambient: that layer finds its sources by which Area boundary an opening sits on, and a roof light sits inside a room rather than on its edge, so it is not a V1 ambient source and its glazing is not read there. Direct sunlight and a lamp's pool are unaffected. A `motion: roll` window is the exception: that is a roller shutter standing in for the glass, so it is judged by how far down it is. **On a skylight this is the field to know about**: glazed (the default), the sash makes no difference to the light and only the blind does, which is the truth about a velux and a surprise to anyone who bound the sash expecting a switch. `false` is the roof **hatch** — a loft door, a smoke vent, a lantern with a solid flap — where the sash itself is what lets the light in. |
| `sashSpan`    | number (0.05–1)             | Share of the opening the operable leaf covers; the rest is drawn as a fixed pane — thin glass on a window, a solid panel on a door. Default 1 (the leaf fills the frame). Single-**leaf** swing openings, doors included — a double already splits the frame between its leaves. The leaf hangs at the hinge jamb, so `flipH` moves it and its pane together, and a half-width leaf swung wide open clears half the opening rather than all of it. Values below `0.05` are clamped to it: a leaf of no width is a fixed pane, which `motion: fixed` says properly. |
| `sash`        | `single` \| `double`        | Swing openings only: how many hinged leaves. The default differs by type, because the ordinary cases do — a window opens with `double` (two casement sashes), a door with `single` (one leaf across the opening). Set it to draw a single-sash window or a **double door**; both leaves then hinge at their own jamb and trace their own arc. Ignored by sliding and rolling openings. |
| `shutterEntity` | string                     | An external shutter over the same gap — a skylight's **blind** (`cover` or contact), with its own open/closed state. A skylight's blind is the one shutter in the plan you see face-on, so its half-way positions count: the slats are drawn across the glass at the fraction the cover reports and the patch of sun narrows to match. A wall opening's shutter is edge-on and can only be up or down. With `entity` bound too, the card draws the shutter's own icon beside the opening — open/closed in both glyph and colour — and tapping that icon opens the shutter. Bound alone, the icon is opt-in through `showShutterIcon`. |
| `shutterStyle` | `swing` \| `roll`           | Louvered panels or a roll-up curtain. Defaults from the entity (contact → `swing`, `cover` → `roll`). |
| `shutterInvert` | boolean                   | Flip the shutter's open/closed reading — a reed contact on hinged panels often reads `on` when they are shut. Separate from `invert`. |
| `shutterSecondaryEntity` | string            | Hinged shutters only: a second contact for the shutter's other panel, so one can be folded back while the other is still across the glass. Its own key rather than `secondaryEntity` — a double casement behind a pair of shutters has four leaves. `shutterInvert` covers both panels; the roll curtain ignores it. |
| `shutterActiveColor` | string               | Shutter color while open. Falls back to `activeColor`, then the accent. |
| `shutterFlipV` | boolean                    | Hang hinged panels on the sash's own side of the wall instead of the far side. Ignored by the roll curtain. |
| `x`, `y`      | number                      | Center position.                                       |
| `length`      | number                      | Length along the wall — and for a **skylight**, which is in no wall, its longer plan side. `width` is the other one. |
| `angle`       | number                      | Rotation in degrees.                                   |
| `entity`      | string                      | Contact `binary_sensor`, `cover` or `lock` driving open/closed (a `cover`'s `current_position` gives partial travel). A **lock** reads `unlocked` as open and `locked` as closed — see [Doors on locks](behavior.md#doors-on-locks). |
| `secondaryEntity` | string                  | Anything with **two leaves**: a second contact / `cover` for the other leaf, so each moves on its own state. That means the two-panel sliders (`biparting`, `biparting-bypass`, `converging`) and any hinged double — a casement window, or a `sash: double` door. `entity` drives the leaf at the −x jamb, so `flipH` swaps which sensor draws which. Unset = both follow `entity`; ignored where there is only one leaf. |
| `tiltEntity`  | string                      | Hinged windows only: a tilt-and-turn window's tilt sensor, an angle in degrees (a Shelly BLU Door/Window's `rotation`) or an on/off contact. While `entity` reads open and this reads tilted, the sash is drawn shut in its frame with its head leaning in (a dashed V in plan, leaning in 3D), and the light layers count it as only a little open. When `entity` reads shut the window is shut, whatever this says. A handle sensor whose `entity` state is `tilted` needs none. On a double sash the tilt is the first leaf's. See [Tilt-and-turn windows](#tilt-and-turn-windows). |
| `tiltThreshold` | number (°)                | The angle at or above which a numeric `tiltEntity` reads tilted. Default `2`. Ignored for an on/off sensor. |
| `tiltFull`    | number (°)                  | The angle a numeric `tiltEntity` reads fully tilted, against the tilt stop. Between `tiltThreshold` and this the sash leans in proportion. Default `5`. Ignored for an on/off sensor, which tilts all or nothing. |
| `invert`      | boolean                     | Flip the open/closed interpretation.                   |
| `activeColor` | string                      | Leaf/arc color while actively open (default primary). On a roll-up it colours the curtain and the track it leaves behind, so a fully raised shutter still reads as open. |
| `inactiveColor` | string                    | Leaf/arc color while **closed** (default: the wall color). The moving parts only — the jambs and frame stay the wall's color either way, so the symbol still reads as a hole in a wall. A shutter that is down follows it, as one that is up follows `activeColor`. An [offline](behavior.md#offline-devices) contact falls back to the wall color rather than drawing a confident "shut". See [Colors for on and off](behavior.md#colors-for-on-and-off). |
| `flipH`       | boolean                     | Mirror left↔right. Swing door: hinge jamb. Sliding: slide direction. |
| `flipV`       | boolean                     | Mirror across the wall so a swing opening faces the other room. |
| `showIcon`    | boolean                     | Draw this opening's **own** icon beside it (default `false`). Editor: **Show icon**. For the roll-up: raised, its curtain is gone and only the coloured track is left, which is easy to miss across a room. Tapping the badge opens the entity's dialog. It sits on the opposite face of the wall from the shutter's badge, so an opening with both never stacks them. |
| `icon`        | string                      | Override that icon. Absent, it is the entity's own — a **pair**, so the glyph itself says open or closed; an override is one glyph for both, and colour still reports the state. |
| `showShutterIcon` | boolean                 | Draw that icon. Defaults to `true` when `entity` is bound too, and `false` for a shutter bound alone — set `true` there for a roll-up shutter with no window contact, whose raised curtain leaves only its track line. Editor: **Shutter icon**. Turning it off changes nothing about the gestures — for a plan where every window has a shutter and the icons start to shout. |
| `shutterIcon` | string                      | Override the icon's glyph. Left unset it follows the shutter entity, whose default comes in an open/closed pair; an override is one glyph for both states, and colour still reports the state. |
| `tapTarget`   | `opening` \| `shutter`      | With both entities bound, which one a tap acts on (default `opening`); the other moves to press-and-hold. Editor: **Tap opens**. Pointing it at the shutter opens the shutter's dialog — it does not drive the motor; set `tap_action: toggle` for that. |
| `tap_action`  | ActionConfig                | Standard Lovelace action, acting on whichever entity `tapTarget` leads with (or on `shutterEntity` when it is the only one bound). By default an open/close `cover` toggles and everything else opens more-info. An action's own `entity` picks which of the two it acts on. |
| `hold_action` / `double_tap_action` | ActionConfig | With both entities bound, hold opens the shutter's more-info by default — a tap is never retargeted at the shutter motor. Double-tap does nothing unless configured. |
| `sliderStyle` | `single` \| `bypass` \| `biparting` \| `biparting-bypass` \| `converging` | With `motion: slide`: one panel (default), two stacking, two centre-parting into the walls, two centre-parting over a fixed panel at each jamb, or two running together to stack in the middle. |
| `locked`      | boolean                     | Pinned in place in the editor: it still selects, edits and deletes, but never moves, and it yields the click to anything unlocked on top of it. The editor writes it; the rendered card ignores it. See [Locking elements in place](editor.md#locking-elements-in-place). |

### Tilt-and-turn windows

A tilt-and-turn window opens two ways: tilted, leaning in from its head, or swung open
like a casement. Most contact sensors read open for both, so bind the sensor that tells
them apart as `tiltEntity`:

```yaml
- id: living_window
  type: window
  sash: single
  'x': 300
  'y': 40
  length: 90
  angle: 0
  entity: binary_sensor.living_window          # on when tilted or open
  tiltEntity: sensor.living_window_rotation    # 0° shut or swung, about 5° tilted
```

A Shelly BLU Door/Window reports its rotation as 0° shut, about 5° tilted and 0° again
swung open, so the default `tiltThreshold` of 2° separates them. Raise it if a sensor
drifts. The angle also sets how far the sash leans: fully at `tiltFull` (5° by default),
and in proportion below it, so a window part way to its tilt stop draws part tilted. Set
`tiltFull` to what your sensor reads with the window tilted fully. In the editor, these
are under **What it reads** as **Tilt sensor**, **Tilted from** and **Fully tilted at**.

How far a window is *swung* open comes from `entity`, as for any window: a contact is
shut or open, and a `cover` with a `current_position` draws part open. An accelerometer
like the Shelly's reads the lean against gravity, so it measures the tilt and not the
swing.

## Item (device)

| Field         | Type                                   | Default      | Description                                            |
| ------------- | -------------------------------------- | ------------ | ------------------------------------------------------ |
| `id`          | string                                 | —            | Unique id.                                             |
| `entity`      | string                                 | —            | Entity to bind. Without one the device is a static badge. |
| `secondaryEntity` | string                             | —            | **Legacy** spelling of the first `readings` row. Still read — it goes at the head of the list — but it has no editor field, and editing a device's readings rewrites it. Use `readings`. |
| `attribute`   | string                                 | —            | Show this attribute instead of the state (e.g. `current_temperature`). |
| `secondaryAttribute` | string                          | —            | **Legacy**, as above: the attribute for that first row — from `secondaryEntity`, or from `entity` when none. |
| `stateColor`  | rule[]                                 | —            | Badge/label color rules, regardless of on/off; beats `activeColor`. Each is `{ above? , state?, color, icon? }` — an exact `state` beats a threshold, the highest matching `above` wins, neither is the default, and a matching `icon` beats the device's own. |
| `x`, `y`      | number                                 | —            | Position.                                              |
| `kind`        | light/switch/sensor/binary_sensor/climate/cover/media_player/fan/camera/lock/humidifier/vacuum/generic | inferred | Used for the default icon. |
| `icon`        | string                                 | entity icon  | Override mdi icon.                                     |
| `name`        | string                                 | entity name  | Label / tooltip override. Unset, the device is named as Home Assistant's own cards name it. |
| `size`        | number                                 | `34`         | Icon badge diameter (px).                              |
| `elevation.from` | number | `0` | Badge and label height above the floor in canvas units (0–10000), for example `elevation: {from: 80}`. Editable as **Height above floor**. Only affects isometric view; the 2D position and floor lighting stay unchanged. Badges above the wall cutting height are displayed at that height; the stored physical height is preserved. Independent of furniture cutting height. |
| `angle`       | number                                 | `0`          | Icon rotation (deg).                                   |
| `display`     | `badge` \| `ripple` \| `iconRipple`    | `badge`      | How the device is drawn. The editor spells this as the **Ripple** toggle (plus **Badge shows: Nothing** for `ripple`) and offers it only on devices that detect something where they sit (see [Presence ripples](elements.md#presence-ripples)); in YAML it works on any entity. |
| `iconAnimation` | `auto` \| `none` \| `spin` \| `pulse` | `auto`       | Animate the icon while active. `auto`: fan spins; media player / vacuum pulse. A `climate` entity animates only while its `hvac_action` says it is working — an AC holding `cool` at temperature keeps its colour but stops moving. The editor spells this as the icon options of **Badge shows**, showing `auto` as whatever it resolves to. |
| `activeColor` | string                                 | theme color  | Badge color while on. Ignored while `stateColor` rules match. |
| `inactiveColor` | string                               | theme badge  | Badge color while **off** — closed, locked or docked, whichever this entity's domain says. Ignored while `stateColor` rules match, and while the entity is [offline](behavior.md#offline-devices). See [Colors for on and off](behavior.md#colors-for-on-and-off). |
| `rippleColor` | string                                 | `activeColor`| Ripple ring color, falling back to `activeColor` then the primary color. |
| `rippleSize`  | number                                 | `80`         | Max ripple diameter: screen px, or canvas units with `overlayScale: plan`. |
| `rippleDirection` | number                             | `0`          | Direction the ripple arc is centred on, in degrees clockwise from the top **of the plan**, not of the screen — a rotated card turns the arc with the drawing, so it keeps pointing at the wall it was aimed at. Only visible when `rippleWidth` is under `360`. Wraps to be between `0`–`360`. |
| `rippleWidth` | number                                 | `360`        | Angular width of the ripple arc in degrees. `360` rings all the way round; narrow it for a sensor on a wall that cannot see behind itself. Clamped to `0`–`360`. |
| `glow`        | boolean                                | `false`      | Cast a pool of light onto the plan (lights only). See [Cast light](#cast-light). |
| `glowRadius`  | number                                 | `140`        | Radius of the cast pool at full brightness, in canvas units. A dimmer lamp casts a proportionally smaller pool, down to half this. |
| `glowColor`   | string                                 | `#ffd9a0`    | Pool color for a bulb that can't report one; color-capable lights use their own. |
| `stripLength` | number                                 | —            | Cast the light along a run this long, centred on the device, instead of from a point — an LED strip. Under `4` (or unset) is an ordinary point lamp. Only read with `glow`. See [LED strips](#led-strips). |
| `stripAngle`  | number                                 | `0`          | Direction of the strip in degrees, measured on the plan: `0` runs to the right, `90` straight down. |
| `stripSide`   | `both` \| `left` \| `right`            | `both`       | Which side of the strip it lights, as seen walking from its first end to its second. `left`/`right` for a strip on a wall, so it lights one room and not both. |
| `glowWidth`   | number                                 | `360`        | Opening of the cast light in degrees. Under `360` it lights a cone — a spot, wall washer or picture light — instead of a pool all round. Not read on a strip. See [Spots](#spots). |
| `glowDirection` | number                               | `0`          | Which way a spot's cone points, in degrees measured on the plan like `rippleDirection`: `0` straight up, `90` to the right. |
| `badgeContent` | `icon` \| `value` \| `picture` \| `none` | `icon`       | What the badge holds. `value` draws the reading inside it, falling back to the icon when there is no number; `picture` draws `picture`, else the entity's `entity_picture` (a person's profile picture), clipped to the badge shape and falling back to the icon when there is none or the entity is offline; `none` leaves the label alone. See [Profile pictures](elements.md#profile-pictures). |
| `picture`     | string                                 | —            | Image URL for a `picture` badge, used instead of the entity's `entity_picture` — e.g. `/local/people/guest.png`. |
| `badgeEntity` | `primary` \| number                    | automatic    | Which reading a `value` badge shows: the device's own entity, or an index into `readings`. Unset picks the first with a number; set, only that one is read (an index past the end shows the icon). `secondary` is accepted as the legacy spelling of `0`. |
| `badgeDecimals` | number \| `auto`                    | rounded      | Decimals in a `value` badge. Unset rounds as always: one decimal below 10, whole numbers above (`18°`). `0`–`3` prints exactly that many on any reading (`1` → `18.4°`, `18.0°`; a plug at 1240 W → `1.2kW`). `auto` follows the entity's display precision from Home Assistant, where HA exposes one, when the badge reads an entity's state (a sensor, or a reading picked with `badgeEntity`); attribute readings, such as a thermostat's own temperature, keep the default rounding. The unit stays compact. More digits mean smaller text. |
| `fill`        | boolean \| `{ min?, max? }`            | —            | Fill an icon badge from the bottom in proportion to the reading (issue #421). `true` reads 0–100; `min`/`max` set another range (defaults 0 and 100). Reads `attribute` when set, else the state, clamped to the range; no number draws the plain icon. Ignored on `value` and `none` badges. See [Devices](elements.md#devices). |
| `showIcon`    | boolean                                | `true`       | **Deprecated** — use `badgeContent`. Honoured only when it is unset (`false` = `none`). |
| `hideWhenInactive` | boolean                           | `false`      | Hide on the card while the entity is inactive. Always shown, dimmed, in the editor. |
| `showOnlyWhenZoomed` | boolean                         | `false`      | Keep the device off the full plan and show it only while its room is zoomed into. Its room is the area polygon it sits inside, or the one `area` names. Always shown in the editor. See [Devices that only appear up close](behavior.md#devices-that-only-appear-up-close). |
| `area`        | string                                 | the polygon it's in | The room this device belongs to — an area `id` or `name` — for `showOnlyWhenZoomed` to read instead of asking where the device is drawn. For the one that belongs to a room without sitting inside it. |
| `showState`   | boolean                                | sensors only | Show the entity state in the label line. Governs this device's **own** state only — `readings` show regardless. |
| `showName`    | boolean                                | `false`      | Show the device's name in the label line (`Name · state` when combined). |
| `readings`    | `{ entity?, attribute?, showState? }[]` | —           | Everything this device reads beyond its own state — a sensor's humidity and pressure, a plug's power, link quality and battery. These print whatever the **device's** `showState` says, since that one is about the device's own entity. To hide one of *these*, set its **own** `showState: false`, which keeps it bound (the badge can still read it) without printing it. See [More readings per device](configuration.md#more-readings-per-device). |
| `labelPosition` | `below` \| `above` \| `left` \| `right` \| `auto` | `below`      | Where the label sits relative to the badge. `auto` picks, per device, the side that covers the least wall, opening, other badge or label, room name and plan edge (ties go below, right, left, above), and keeps it until another side is clearly better; the 3D view keeps it below. With `badgeContent: none`, `above`, `left` and `right` keep the badge's space empty, so hiding the badge does not move the label; `below` centres the label on the device's point. |
| `labelSize`   | number                                 | `12`         | Label line font size (px).                             |
| `tap_action`  | ActionConfig                           | per domain   | Standard Lovelace action. By default `light`, `switch`, `fan` and `input_boolean` toggle and everything else — covers included — opens more-info. |
| `hold_action` / `double_tap_action` | ActionConfig         | —            | Optional extra gestures.                               |
| `locked`      | boolean                                | `false`      | Pinned in place in the editor: it still selects, edits and deletes, but never moves, and it yields the click to anything unlocked on top of it. The editor writes it; the rendered card ignores it. See [Locking elements in place](editor.md#locking-elements-in-place). |
| `hide*` / `hideBadge*` / `hideState*` | — | — | Twenty-four keys that hide the device, its badge or its label from a second entity's state. Documented in full under [Advanced Hiding Logic](behavior.md#advanced-hiding-logic); the editor groups them under **Visibility**. |

A light's `brightness` reading uses a rounded percentage in a value badge,
matching the label (`128` becomes `50%`). An explicitly selected brightness
reading falls back to the icon when absent or null. Automatic selection may
choose another numeric reading. A `brightness` attribute from another entity
domain stays raw.

### Follow a room

`follow` moves a device to whichever room an entity names: a room-presence sensor
(Bermuda, ESPresense, a vacuum's "current room") whose state is a room's name. With a
person and `badgeContent: picture`, their photo floats in the room they are in and glides
to the next one as they move.

```yaml
items:
  - id: florian
    entity: person.florian
    badgeContent: picture
    follow:
      entity: sensor.bermuda_florian_phone_area   # state: "Kitchen", "Guest Room", …
      at:                                          # optional: exact spot for a state
        Garage: { x: 210, 'y': 160 }
      spacing: 44                                  # gap when several share a room
    visibility:
      - { condition: state, entity: person.florian, state: home }
```

![Two people's photos following their room sensors: one moves from the living room to the kitchen and back, the other from the kitchen to the bedroom; two in the same room line up side by side.](img/follow-room.gif)

- The device sits at the label point of the [area](#area) whose `name` (or `id`) matches the
  state, ignoring case, or at the `at` position given for that state. `x` / `y` are not used
  while it follows.
- A state that names no room (`unknown`, `not_home`, a room this plan doesn't have) hides
  the device. Add a `visibility` condition to show it only while the person is home.
- Devices in the same room line up side by side around its point, in list order.
- It glides between rooms (1.2 s, off with reduced motion).
- Only the rooms of the floor on screen are searched: a state naming a room on another
  floor hides the device here. Add the device to each floor (with that floor's rooms or
  `at` positions) to show it wherever it is.
- Devices sharing a room use one gap, the `spacing` of the first of them.
- What still uses the device's own `x` / `y`: its [cast light](#cast-light) glow, sun
  dimming around it, and the room check of "only when zoomed". For a person's photo none of
  these apply; for a lamp that follows a room, keep them in mind.

### Cast light

Set `glow: true` on a light and it pools its own color and brightness onto the plan,
centered where the device sits — not across the whole room. Several lights in one room
each cast their own pool, and overlapping pools **mix additively**: a warm lamp and a cool
one blend to a neutral tone between them, the way they would in the room.

<img width="195" height="278" alt="Overlapping pools of colored light blending on a floorplan" src="https://github.com/user-attachments/assets/23104587-687b-4c9a-83e8-e83c3d5eb6eb" />

```yaml
items:
  - id: lamp_warm
    entity: light.living_standing_lamp
    kind: light
    'x': 400
    'y': 300
    glow: true
    glowRadius: 200
```

It degrades in rungs, so every light does something sensible:

| The light | The pool |
| --- | --- |
| Reports a color (`rgb`, `xy`, or even `color_temp`) | Its own color, strength from `brightness` |
| Brightness only | `glowColor` (warm white), strength from `brightness` |
| On/off only | `glowColor`, at full strength |
| Off, `unavailable` or `unknown` | Casts nothing |

Brightness maps into a **0.18–0.6** opacity band, not 0–1, so a lamp dimmed to 10% stays
visible. It also sets how *far* the light reaches: `glowRadius` is the size at full
brightness, and the pool draws in to no less than half that as the lamp dims, the way it
does in a room. A bulb reporting no brightness always casts the full radius, and the
editor's dashed guide shows the configured size rather than the current one.

`glow` is independent of the icon — pair it with `badgeContent: none` for light without a
badge, or `hideWhenInactive` to drop both when the light is off.

**Walls block the light, and open doors don't.** A pool is clipped to what the lamp can
actually see, so it stops at its room's walls and fans out through anything open the way
real light does — an irregular shape rather than a clean circle. A lamp with no wall inside
its radius stays circular.

Light agrees with the picture: it passes exactly where the plan draws a hole. A shut door
blocks it, a door on a contact sensor lets it through the moment it opens, and a door you
never bound — which this card draws open, with its swing arc — lights the room beyond it
with nothing to configure. Windows behave the same way, so an open one spills light
outside. A cover reporting a partial position opens a proportional gap, and at night the
clearing a lit room holds against the dark reaches through the same doorways its pool does.

An opening with two leaves counts **both** of them, so one with a sensor on each opens a
gap when either one does. How wide follows what the symbol actually draws: `biparting`
sends its leaves into the walls and can clear the whole opening, as does a hinged double
— each sash swings clear of its own half — while `biparting-bypass` and `converging` keep
theirs inside the frame and so clear at most half of it however wide open they are.

Pools are drawn above room fills but below furniture and walls, so light reads as cast onto
the floor. Furniture under a lit lamp picks up about half the cast, enough to read as lit
without turning into the color of the light. Pools never intercept clicks.

### LED strips

A strip is a light with a length. Give a cast-light device a `stripLength` and the light
runs along a line centred on the device instead of pooling from its point — the same
colour, brightness, state rules and actions as any other light, because it *is* one.

```yaml
items:
  - id: kitchen_strip
    entity: light.kitchen_led_strip
    kind: light
    'x': 300
    'y': 100
    glow: true
    glowRadius: 90       # how far the light reaches from the strip
    stripLength: 400     # the run, centred on x/y
    stripAngle: 0        # along the plan's x axis
    stripSide: right     # lights the room below the top wall, not the one above
```

The glow fades across the strip the way a lamp's fades from its centre, with rounded
ends, so the run reads as one light rather than a row of beads. Walls stop it exactly as
they stop a lamp, and the night clears along the run when [sun dimming](lighting.md#lit-rooms-hold-back-the-night)
is on. The strip itself is drawn as a thin line — in the light's colour while it is on,
dashed while it is off — so it never reads as a wall.

A strip mounted on a wall should light only its own room: set `stripSide` to the side the
room is on. `left` and `right` are as seen walking the strip from its first end (behind
the device, against `stripAngle`) to its second. `both` is for a strip in free space,
under a cabinet or along a shelf. A one-sided strip is drawn just in front of its wall on
the lit side, so the line itself shows which room it lights.

In the editor, turn on **LED strip** under the device's Cast light settings. Its two ends
get handles on the plan, which drag and snap the way a wall's ends do; the device's icon
still moves the whole strip. Drag both ends onto one wall and, while **Lit side** is on
**Auto**, the strip lights the side it came from — the room you were laying it out in.
Choosing **Both sides** keeps it lit on both, wherever it is dragged. An L-shaped run is two strips bound to the same light.

In the 3D view the strip lies on the floor with its pool, so a standing wall that hides
that bit of floor hides the strip too.

### Spots

Not every light shines all round. Give a cast-light device a `glowWidth` under 360 and its
pool narrows to a cone — a downlight aimed at a wall, a track spot, a picture or reading
light.

```yaml
items:
  - id: spot_hall
    entity: light.spot_hall
    kind: light
    'x': 300
    'y': 100
    glow: true
    glowRadius: 200      # how far the beam reaches
    glowWidth: 60        # the cone's opening, in degrees
    glowDirection: 135   # down and to the right
```

The cone fades along its length the way a pool does, and softly at its edges rather than
in a hard cut. Everything else is the pool's: colour, brightness and the reach that comes
with it, walls and open doors in the way, and the night it clears when
[sun dimming](lighting.md#lit-rooms-hold-back-the-night) is on. Like a ripple's bearing,
the direction is measured on the plan, so a rotated display turns the beam with the drawing.

In the editor, **Beam width** under the device's Cast light settings narrows it, and
**Beam direction** aims it. A selected spot also has a handle at the tip of its cone: drag
it to aim the beam at the pointer. It settles on the nearest 45° when close to one, and
holding Alt aims it freely. A strip has a direction of its own and offers no cone.

## Text

`{ id, x, y, text, entity?, attribute?, size?, color?, angle?, locked? }` — `size` px (default 16),
`color` CSS/hex, `angle` degrees.

Bind an **`entity`** and the label shows its current value (issue #225) — a power reading
in the corner of the plan, a temperature over a room:

```yaml
texts:
  # The reading on its own.
  - { id: pv, 'x': 300, 'y': 80, text: "", entity: sensor.pv_output, size: 28 }
  # Words in front of it: "Grid 0.4 kW".
  - { id: grid, 'x': 300, 'y': 130, text: Grid, entity: sensor.grid_power }
  # An attribute rather than the state: "Hall 21.5".
  - { id: hall, 'x': 300, 'y': 180, text: Hall, entity: climate.hall, attribute: current_temperature }
```

`text` becomes a **prefix** when an entity is bound, and the value stands alone when you
leave it empty. Values are formatted the way Home Assistant formats them anywhere else,
units and display precision included — so rounding a reading is that entity's own
**display precision** setting rather than anything to configure here. An entity that isn't
there reads `—`, the same as a device's label.

## Furniture

`{ id, type, x, y, w, h, height3d?, angle?, hand?, color?, entity?, activeColor?, stateColor?, goToFloor?, tap_action?, hold_action?, double_tap_action?, showIcon?, locked?, visibility? }`

`type` names a **symbol** — one of the built-in symbols (`table`, `sofa`, `bed`,
`fridge`, `stairs`, …; the full set is [`furniture/`](../furniture), a file each), or one you
supply yourself. `color` defaults to gray so furniture reads differently from walls; `hand`
(`left` / `right`) mirrors the symbol, and picks which end an L-shaped `sectional`'s chaise
sits on. A curtain also takes `hand: center`, below. A `type` nothing answers to draws a
plain box, so a missing symbol is a visible placeholder rather than a hole in the plan.

`height3d` optionally sets the total detailed model height in canvas units (finite, greater
than zero, at most 10000). It defaults to `model3d.size.height`, scales the model
vertically independently of `w` and `h`, and applies before section clipping.
The editor offers this field only when 3D furniture is enabled and the selected
symbol has a valid detailed model. Existing height overrides are retained when
the field is hidden. It does not enable 3D models or affect 2D/block rendering. For a half-scale plan,
set it to half the authored model height as well as halving the footprint.
Detailed models use `elevation.from` as their bottom height in canvas units.
Their top is the bottom plus `height3d` (or the authored model height).
`elevation.to` is retained but ignored by detailed models.

The editor's **+ Add** picker draws every symbol at its real size and is searchable — type
`couch` and you get the sofa and the sectional.

Bind an **entity** and `stateColor` / `activeColor` recolor the whole diagram — a plant
goes red when its soil sensor says it needs watering, a cabinet highlights while its
contact sensor is open.

An **`awning`** or **`curtain`** bound to a `cover` entity is drawn at the cover's position
(issue #196). Its `w × h` is the fully extended size: an awning at 100 % open, a curtain
fully closed. As the cover moves, the moving side shrinks toward the edge that stays on
the wall — an awning folds back to its top edge, a curtain gathers at one end. `hand`
picks which end a curtain gathers at: the left by default (`hand: right`), the right with
`hand: left`. `hand: center`
makes it a pair that meets in the middle and gathers at both ends, still one piece with
one entity. If the cover drops out, an awning draws retracted and a curtain draws closed.
A cover that reports 100 % where the piece is retracted (some awnings driven as blinds do)
takes `invert: true`, **Invert cover position** in the editor; a dropout still draws it
retracted.
In 3D the awning hangs under the eaves rather than standing on the floor. Unbound, either
piece is drawn at full size.

```yaml
- { id: awning, type: awning, 'x': 400, 'y': 40, w: 300, h: 120, entity: cover.patio_awning }
- { id: curtains, type: curtain, 'x': 200, 'y': 300, w: 160, h: 12, hand: center,
    entity: cover.living_room_curtains }
```

**`goToFloor`** makes tapping the piece's icon change floor: `up` / `down` move one
floor, `top` / `bottom` choose the last / first floor, and `main` uses `defaultFloor`
(or the first floor if no valid default is set). Use `{ floor: upstairs }` to go
directly to a floor by id. Available on any furniture symbol; see
[Stairs that change floor](behavior.md#stairs-that-change-floor).

**`tap_action` / `hold_action` / `double_tap_action`** give a piece the same actions a room
has (same shape as a device's). `goToFloor` is to furniture what the zoom is to a room: what
a tap does when nothing else is set, so setting `tap_action` replaces it while hold and
double-tap stay free. An action with no `entity` of its own uses the piece's. See
[Actions on furniture](behavior.md#actions-on-furniture).

**`showIcon: false`** hides the round action icon on a piece with an action or a floor
destination. Tapping the drawing itself then runs it, instead of passing through to the
room. Default `true`.

**`visibility`** conditionally shows or hides furniture using Home Assistant dashboard
card visibility rules (state, numeric_state, screen, user, time, location, and logical groups). See
[Conditional furniture visibility](behavior.md#conditional-furniture-visibility).

```yaml
{ id: plant1, type: plant, 'x': 300, 'y': 220, w: 40, h: 40,
  entity: sensor.ficus_soil_moisture,
  stateColor: [ { above: 80, color: green }, { above: 65, color: yellow }, { color: red } ] }
```

### Drawing your own

The library will never have every piece of furniture — someone always has a wardrobe with
seven doors. So a symbol is **data**, not code: a list of primitives with numeric attributes
only, which the card assembles into SVG itself. Nothing you paste is ever parsed as markup.

Define one in a top-level `symbols:` block and use it like any other type:

```yaml
symbols:
  wardrobe7:
    name: wardrobe (7 doors)
    category: bedroom
    keywords: [closet, fitted]
    size: { w: 420, h: 55 }
    parts:
      - { rect: [0, 0, 100, 100], rx: 7.3 }
      - { repeat: 6, step: [14.29, 0], part: { line: [14.29, 0, 14.29, 100], role: line } }
      - { repeat: 7, step: [14.29, 0], part: { line: [11.4, 40, 11.4, 60], role: line } }

furniture:
  - { id: w1, type: wardrobe7, 'x': 300, 'y': 90, w: 420, h: 55 }
```

You don't have to hand-write it: **Project → Symbols** in the editor takes pasted JSON,
validates it, and drops it into `symbols:` — it then shows up in the picker beside the
built-ins. If it turns out to be generally useful, the same JSON is what you contribute to
[`furniture/`](../furniture). The full format is in
[`furniture/README.md`](../furniture/README.md).

## Tracker

A live (x, y) position estimate driven by one or two orthogonal distance sensors,
animated inside a rectangular tracked area:

```yaml
{ id, x, y, w, h, angle?, color?, dotSize?, locked?,
  xSensor?: { entity, min, max, invert?, presence?: { entity, invert? } },
  ySensor?: { entity, min, max, invert?, presence?: { entity, invert? } } }
```

- `x`, `y`, `w`, `h` — the rectangle in canvas units (top-left + size).
- `xSensor` / `ySensor` — each optional and independent. The card linearly maps
  `[min, max]` onto the rectangle's edges along that axis; `invert` flips the mapping.
- `presence` — a binary gate per axis; if either reports clear (or `unavailable` /
  `unknown`) the marker hides. `invert` flips on/off, never the unavailable case.
- Both sensors → a pulsating triangle with ripple rings. One → a faint pulsating line
  across the unknown axis. The rectangle is editor-only.

## Area

`{ id, points, name?, showName?, labelSize?, color?, opacity?, haArea?, filterEntities?, entity?, stateColor?, activeColor?, activeOpacity?, borderColor?, borderWidth?, highlight?, zoom?, tap_action?, hold_action?, double_tap_action?, locked? }`

- `points` — `{ x, y }` vertices in drawing order, implicitly closed last-to-first.
- `name` / `showName` — label centered on the polygon (`showName` defaults `true`).
  Mirrors the linked HA area's name when `haArea` is set.
- `labelSize` — that label's size, `8`–`40`, default `14`. Px under `overlayScale: fixed`,
  which is what a plan renders as unless it says otherwise; canvas units under `plan`,
  which is what a new plan is created with. Small rooms want a smaller number than the big
  ones beside them. Left unset on a `fixed` card the size stays in the stylesheet, so a
  card-mod rule on `.area-label` still wins; set it, or switch to `plan`, and it moves
  inline and takes over.
- `color` / `opacity` — the room's fill; theme primary and `0.25` by default, or a soft
  tint under [`roomTints: auto`](appearance.md#room-tints).
- `haArea` — id of a linked Home Assistant area, set by the editor when `name` matches one.
- `sideWalls` — rectangle-room edge overrides: keys `top`, `right`, `bottom`, `left`.
  Each value is either a plain state — `wall`, `divider` or `none` — for the whole
  edge, or an array of segments `{ start, end, state }` (`start`/`end` fractions
  `0`–`1` along the edge) so one edge can mix a wall section, a divider section and
  an open gap. In the editor: double-click an edge (or a segment) to cycle it
  through **wall → divider → none**; Ctrl/Cmd-click splits the clicked point into
  its own segment and selects it; Shift-click an open section of the actual shared
  edge joins two adjoining rectangle rooms. If either room is linked to a Home
  Assistant area, both must be linked to the same area; two unlinked rooms may
  also join. Shift-click an existing wall/divider splits it into a segment. A
  selected segment's midpoint handle drags the whole segment along the edge, its
  endpoint handles stretch just that end, and **Delete** removes it. A `divider`
  draws a dashed line instead of a full wall.
- `filterEntities` — with `haArea` set, scopes the entity picker for devices inside this
  polygon to that HA area's entities. Default `true`.
- `entity` — makes the room live, driving `stateColor` and `activeColor` the same way
  furniture does. Unbound areas stay static polygons.
- `stateColor` — threshold/state rules (same shape as a device's), beating `activeColor`
  and `color`. `activeColor` is the fill while `entity` is active and no rule matches.
- `activeOpacity` — fill opacity while a color resolves, so a room can lift out of the
  plan while live without being permanently darker. Falls back to `opacity`.
- `borderColor` / `borderWidth` — a static outline, off by default (`borderWidth` `3`).
- `highlight` — where a live color paints: `fill` (default), `border` or `both`. `border`
  suits a busy plan: the room outlines itself without tinting everything inside.

  The outline is drawn **on top of the walls it traces**, with doorways and windows cut
  out of it as they are of the wall, and clipped to its own room — a shared wall splits
  down the middle, an exterior wall colors on its inside face only. `borderWidth` is the
  width seen on the room's own side and defaults to `4` here; widen it and the band runs
  past the wall onto the floor.
- `zoom` — how close a tap goes, `1`–`10`. Unset, the room is fitted to the card (capped
  at `4`), which is what tapping a room has always done. Set it when the fit is not the
  picture you want: a small room fits at a scale that fills the card with one cupboard, and
  a long thin one binds on its long axis and barely zooms at all. The room stays centred
  either way — this sets how close, not where. A value below `1` becomes `1`; zooming out
  past the whole plan is what the zoom-out button does. In the editor, turn
  **Fit the room to the card** off and the **Zoom level** slider appears.
- `tap_action` / `hold_action` / `double_tap_action` — standard Lovelace actions on the
  room itself. **Tap already does something** — it zooms the plan to the room — so setting
  `tap_action` *replaces* that zoom; leaving it unset keeps it. Put the action on hold or
  double-tap to have both. An action's `entity` falls back to the area's own, so a room
  bound to a presence sensor needs no second mention of it. `tap_action: { action: none }`
  turns the zoom off without adding anything.

```yaml
areas:
  # A plain room, linked to an HA area.
  - id: living_room
    name: Living Room
    haArea: living_room
    color: "#26c6da"
    opacity: 0.15
    points: [{ 'x': 100, 'y': 100 }, { 'x': 900, 'y': 100 }, { 'x': 900, 'y': 500 }, { 'x': 100, 'y': 500 }]

  # Lights up green while occupied, lifting to a stronger fill.
  - id: kitchen
    name: Kitchen
    entity: binary_sensor.kitchen_occupancy
    activeColor: "#4caf50"
    opacity: 0.12
    activeOpacity: 0.35
    points: [{ 'x': 100, 'y': 500 }, { 'x': 500, 'y': 500 }, { 'x': 500, 'y': 900 }, { 'x': 100, 'y': 900 }]

  # Outline only: the hall's own walls turn green, its fill never changes.
  - id: hall
    name: Hall
    entity: binary_sensor.hall_occupancy
    activeColor: "#4caf50"
    highlight: border
    points: [{ 'x': 500, 'y': 100 }, { 'x': 900, 'y': 100 }, { 'x': 900, 'y': 500 }, { 'x': 500, 'y': 500 }]

  # Thresholded: the whole room reddens as air quality drops.
  - id: study
    name: Study
    entity: sensor.study_co2
    stateColor:
      - { above: 1200, color: "#e1243b" }
      - { above: 800, color: "#ff9300" }
      - { color: "#58d32f" }
    points: [{ 'x': 500, 'y': 500 }, { 'x': 900, 'y': 500 }, { 'x': 900, 'y': 900 }, { 'x': 500, 'y': 900 }]
```

## Example

```yaml
type: custom:easy-floorplan-card
title: Living Room
width: 1000
height: 600
grid: 20
background: "#fafafa"
walls:
  - { id: w1, x1: 100, y1: 100, x2: 900, y2: 100 }
  - { id: w2, x1: 900, y1: 100, x2: 900, y2: 500 }
  - { id: w3, x1: 900, y1: 500, x2: 100, y2: 500 }
  - { id: w4, x1: 100, y1: 500, x2: 100, y2: 100 }
openings:
  # Swings open when the contact opens.
  - { id: d1, type: door, 'x': 300, 'y': 500, length: 80, angle: 0,
      entity: binary_sensor.front_door, activeColor: "#ef5350" }
  - { id: win1, type: window, 'x': 600, 'y': 100, length: 140, angle: 0 }
  # An open doorway: the gap in the wall, and nothing drawn in it.
  - { id: arch1, type: passage, 'x': 100, 'y': 300, length: 90, angle: 90 }
  # A roof window over the middle of the room: no wall, two sides, and a
  # blind that is what darkens the room under it.
  - { id: sky1, type: skylight, 'x': 500, 'y': 300, length: 100, width: 60, angle: 0,
      entity: cover.velux, shutterEntity: cover.velux_blind }
items:
  - { id: i1, entity: light.living_room, 'x': 240, 'y': 200, kind: light, glow: true }
  - { id: i2, entity: binary_sensor.presence, 'x': 380, 'y': 380, kind: binary_sensor,
      display: iconRipple, rippleColor: "#26c6da", rippleSize: 120 }
  - { id: i3, entity: sensor.living_room_temperature,
      secondaryEntity: sensor.living_room_humidity,
      'x': 700, 'y': 380, kind: sensor, showState: true }
furniture:
  - { id: f1, type: sofa, 'x': 250, 'y': 420, w: 170, h: 72, angle: 0 }
texts:
  - { id: t1, 'x': 500, 'y': 60, text: Living Room, size: 22 }
areas:
  - id: a1
    name: Living Room
    haArea: living_room
    color: "#26c6da"
    opacity: 0.15
    points: [{ 'x': 100, 'y': 100 }, { 'x': 900, 'y': 100 }, { 'x': 900, 'y': 500 }, { 'x': 100, 'y': 500 }]
trackers:
  - id: pet
    'x': 120
    'y': 130
    w: 760
    h: 350
    color: "#26c6da"
    # `presence` hides the marker when the room is empty.
    xSensor:
      { entity: sensor.radar_x_distance, min: 0, max: 7.6,
        presence: { entity: binary_sensor.living_room_presence } }
    ySensor:
      { entity: sensor.radar_y_distance, min: 0, max: 3.5,
        presence: { entity: binary_sensor.living_room_presence } }
```

## More readings per device

One device, as many readings as it has. A sensor that reports temperature,
humidity and pressure needs one badge, not three:

```yaml
items:
  - id: study
    entity: sensor.study_temperature
    kind: sensor
    showName: true
    showState: true
    readings:
      - { entity: sensor.study_humidity }
      - { entity: sensor.study_pressure }
```

→ `Study · 21.5 °C · 48% · 1013 hPa`, on one line, in the order written.

Each row is `{ entity?, attribute?, showState? }`. `entity` and `attribute` say where the
number comes from:

| `entity` | `attribute` | reads |
| --- | --- | --- |
| set | — | that entity's state |
| set | set | that attribute of that entity |
| — | set | that attribute of **this device's own** entity |
| — | — | nothing — a blank row draws no text |

The third row is what lets one climate entity show four of its own attributes without
naming itself four times. The fourth is why the editor's **+ Add entity** can hand you an
empty row without a `—` appearing on the plan.

### Bound, but not printed

`showState: false` on a row keeps the entity bound to the device without putting its value
in the label:

```yaml
  - id: desk_plug
    entity: switch.desk_plug
    kind: switch
    badgeContent: value
    badgeEntity: 0             # the badge shows the power
    readings:
      - { entity: sensor.desk_plug_power, showState: false }
```

The badge reads `1.2 kW` in its circle and the label does not repeat it. The card still
watches the entity, so the badge stays live.

**Hiding a row does not renumber the others.** `badgeEntity` indexes the whole list,
visible or not, so switching a row off cannot silently repoint the badge at a different
entity. A device whose every extra row is hidden draws no label at all, and the editor
stops offering the label's size and position for it.

### Readings ignore the device's "Show state"

That is the point of them. A smart plug already says on/off through its badge colour, so
its label should carry the *other* numbers and not the word "on":

```yaml
  - id: desk_plug
    entity: switch.desk_plug
    kind: switch
    showName: true
    showState: false          # the badge colour already says on/off
    readings:
      - { entity: sensor.desk_plug_power }
      - { entity: sensor.desk_plug_lqi }
      - { attribute: battery }
```

→ `Desk plug · 1.2 kW · 84 · 84`. The device's `showState` is about its **own** entity;
the readings are their own statement, and each carries its own `showState` for the times
you want one bound but not printed (above).

### One list, not two mechanisms

There used to be a `secondaryEntity` / `secondaryAttribute` pair — one extra reading, with
its own pair of dropdowns and its own rule about when it showed. It is now simply the
**first row of `readings`**: still read, so no existing plan breaks, but with no field of
its own in the editor, and rewritten into `readings` the first time you touch a device's
readings. The order on the label is `entity`, then that legacy row, then the rest.

The badge follows the same list. **Badge reads** offers one option per reading rather than
just "the second one", so a plug reporting power, link quality and battery can badge
whichever it likes:

```yaml
    badgeContent: value
    badgeEntity: 1            # index into readings; "primary" is the device itself
```

`badgeEntity: secondary` still works and means index `0`.

A thermostat that should show tenths reads them off its temperature sensor, or rounds its
own reading to a fixed count:

```yaml
  - id: hall_thermostat
    entity: climate.hall
    kind: climate
    badgeContent: value
    badgeEntity: 0            # the first reading below
    badgeDecimals: auto       # that sensor's display precision: 18.4°
    readings:
      - { entity: sensor.hall_temperature, showState: false }
```

`badgeDecimals: 1` on the thermostat alone shows its `current_temperature` as `18.4°` too.

> **Upgrading?** One behaviour changed with the merge. `secondaryEntity` used to be part of
> the state line, so it only showed while **Show state** was on — which is off by default
> for anything that isn't a `sensor`. As a reading it now shows on its own terms. If you
> have a light or a switch with a second entity and Show state off, a reading will appear
> under it that wasn't there before; delete that row, or leave it — it is the number you
> pointed the device at. Sensors, which show state by default, are unaffected.

In the editor these sit **directly under the entity** as **Other entities**, added one at a
time with **+ Add entity** rather than by putting four entity dropdowns on every device
that will never use them. Each row's attribute box is HA's own attribute picker, listing
what that entity actually has.

Every element's panel is grouped under headings, on the same criteria: what it **is**
first, then what it **reads**, then how it **looks**, then what it **does**. Groups with
nothing to offer are left out — a sensor gets no Effects group, a device that draws no
label gets no Label group, and an opening with no shutter gets no Shutter group.

| Element | Groups |
| --- | --- |
| Device | Identity · What it reads · Label · Badge · Color · Effects · Behaviour · Visibility |
| Door / window / skylight / passage | Shape · What it reads · Sunlight · Shutter · Badge · Color · Behavior |
| Furniture | Shape · What it reads · Behavior · Color |
| Area | Identity · What it reads · Color · Behavior · Home Assistant area |
| Tracker | Zone · Sensors · Marker |
| Project | Project · Look · Floor · Floor image · View · Rotation · Size · Rooms · Sunlight · Night dimming · Devices · Symbols |

Walls and text keep a plain list: a wall is thickness and length, a text is its words, size
and angle. A heading over one or two fields is chrome rather than structure.

### Per-piece mounting height

A furniture entry can set `elevation: { from: 100 }` to place its detailed model
100 canvas units above the floor. The editor calls this **Height above floor**.
The placed value overrides the symbol's `elevation.from`, which defaults to zero.
Zero explicitly places the piece on the floor; clearing the field restores the
symbol default. `height3d` remains the piece's independent physical height.
`elevation.to` is preserved but ignored for detailed rendering.

```yaml
furniture:
  - { id: tv_living, type: tv, x: 400, "y": 300, w: 120, h: 10, elevation: { from: 100 } }
  - { id: tv_bedroom, type: tv, x: 800, "y": 300, w: 90, h: 10, elevation: { from: 140 } }
```
