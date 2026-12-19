# Shared floorplans

**Easy Floorplan Area** is a second card in the same installation. It reads an
existing Easy Floorplan card and renders that drawing with independent display
settings. Keep walls, furniture and entities in one source card instead of copying
that configuration between dashboards. The original card and editor are unchanged.

## Configure a receiving card

Choose **Easy Floorplan Area** in Add Card. Its visual editor provides dropdowns for
**Source dashboard**, **Source view**, **Source card**, **Source floor**, and **Source room**.
Choose **All floors** to share the complete plan. Changing a parent selection clears
its dependent selections. The default dashboard is always available; saved choices
remain visible if they cannot currently be listed.

You can also configure the same source in YAML:

```yaml
type: custom:easy-floorplan-area-card
source:
  dashboard: lovelace-home
  view: house
view: 3d
showViewControls: true
```

The source keeps `type: custom:easy-floorplan-card`. Both card types are included
in the existing Easy Floorplan JavaScript resource; do not install a second copy.

| Source option | Meaning |
| --- | --- |
| `dashboard` | Dashboard URL path; omit for the default dashboard. |
| `view` | Required view path. For a view without a path, use its zero-based index as a string, such as `"0"`. |
| `plan_area` | Optional floorplan room ID, not a Home Assistant area ID; omit to show all rooms on the selected floors. |
| `floor_id` | Optional floor ID from the source plan; omit to show all floors. |
| `card_index` | Zero-based index among original Easy Floorplan cards in the view. Required when more than one exists. |

Cards inside stacks, conditional cards and sections are found as well. The signed-in
user must be able to read the source dashboard. YAML dashboards must also be
accessible through Home Assistant's dashboard configuration API. Missing sources
and access errors are shown on the receiving card, with a retry button.

## Inherited settings and overrides

The complete drawing, including every floor and custom symbol, comes from the
source. Omitted display settings inherit the source value. Explicit receiving-card
settings override it, including `false` values: for example `view`, `rotation`,
`overlayScale`, `showViewControls` and appearance options. Overrides replace the
corresponding top-level setting; nested objects are not recursively merged.

`width` and `height` remain canvas dimensions in plan units, not screen pixels.
Use Home Assistant's view layout to determine the card's screen size. A panel view
is appropriate for a single floorplan occupying the available width.

Saved dashboard changes reload the shared drawing. Live entity updates are forwarded
to the renderer without rereading the dashboard on every state change. This shares
configuration, not a live editor session: save source edits before expecting them
in other cards. Viewing the receiving card never saves changes to the source.

## Visual editor and local devices

The canvas uses the existing floorplan editor. Inherited geometry and device items
are locked. Edit them in the original source card. The receiving editor saves only
changed display settings and local device items, without copying the shared drawing.
Removing an override in YAML restores inheritance.

Add devices using the canvas editor. On a single selected floor they are stored in
`items`; for multiple floors they are stored under `floors: [{id, items}]`. IDs must
be unique within each floor, including inherited items. Local devices can be moved,
configured and deleted without changing the source.

```yaml
source:
  dashboard: lovelace-home
  view: house
  floor_id: ground
items:
  - id: local_power
    entity: sensor.kettle_power
    kind: sensor
    x: 120
    "y": 80
```

Whole plans, selected floors and individual rooms are supported. Local walls, furniture, symbols
and other drawing geometry are rejected. Reference an original Easy Floorplan card,
not another Area card; chained references are not supported.

In the Area editor, only Select and Add Device are available. Change walls, openings, furniture and floors in the original card. Saved source choices remain selected when reopening the editor. For multi-floor sources local devices are always saved under `floors[].items`, even when only one floor is selected, so changing the floor filter does not move devices. Existing top-level devices with a selected floor are assigned to that floor when edited.

Inherited elements are read-only in the Area inspector: editing fields, Unlock, Duplicate and Delete are hidden. Keyboard actions on inherited or mixed selections also leave the source and local undo history untouched. Local devices retain their normal editing controls. Saves omit empty local item lists and empty local floor entries.

## Room filtering and automatic framing

![Source room and distance tolerance controls](img/area-room-choices.png)

The demo below shows the same living room in both views. The temperature sensor
belongs to the Area card. [Select it in the local editor](img/area-room-editor.png)
to edit its settings without changing the source floorplan.

| 2D | 3D |
| --- | --- |
| ![Living room in plan view](img/area-room-2d.png) | ![Living room in isometric view](img/area-room-3d.png) |

Choose **Source room** in the editor or set the floorplan room ID in YAML:

```yaml
source:
  dashboard: lovelace-home
  view: house
  floor_id: ground
  plan_area: bedroom
areaOffset:
  device: 10
  furniture: 20
```

The room must match exactly one floor. Choosing a different dashboard, view, card
or floor clears the room selection. Without a selected room the complete selected
floor(s) remain visible.

Filtering happens before rendering and collecting device entities, for both 2D and
3D. Walls are clipped to the room polygon, including concave shapes. Openings,
text and panels use their anchor. Trackers use their centre. Devices are included
when their anchor lies inside or on the boundary.

Furniture is included when its rotated rectangular footprint overlaps the room,
even if its centre lies outside. At the default tolerance of zero, touching the
boundary at an edge or corner is insufficient. For example, a cabinet flush
against a shared wall appears only in its own room. A cabinet extending across
the boundary appears in both rooms. In either case the full symbol is drawn.

**Device distance tolerance** and **Furniture distance tolerance** default to zero
and use plan units (normally cm). A positive furniture tolerance also includes
furniture touching the boundary or within the specified distance, measured from
the nearest point on its footprint. Neither setting includes neighbouring walls.

Room views omit whole-floor backgrounds, rendered light layers, overlays, roofs
and summaries. Selecting the whole floor keeps its light layers and overlays.

The room is moved to its own canvas before projection. Bounds include retained
furniture, badge anchors and the larger configured tolerance. Rendered badges and
labels receive additional screen-space padding, without changing their saved
coordinates. Manual zoom/pan does not trigger automatic refitting. Local `width`
and `height` override automatic dimensions independently; the room stays centred.
Remove these overrides to return to automatic framing.

The editor shows room-local coordinates and puts new devices inside the room,
including concave rooms. Saving translates positions back to source coordinates.
Local devices outside the filter remain saved, and source geometry stays read-only.

This is a display filter, not an access boundary: the browser first reads the
source dashboard's complete configuration. Other rooms are then excluded from
rendering and normal device-state watching by this receiving card.

### Preview migration and Spook (#486)

Earlier room-filtering previews used `source.area_id`. That name was interpreted
by Spook as a Home Assistant area reference. Use **`source.plan_area`** instead.
The old name remains readable; when both are present the new name wins, including
an empty value for all rooms. Opening the visual Area editor prepares the migration;
saving the card persists `plan_area` and removes the old key. Other HA area targets
are unchanged. No manual replacement of unrelated `area_id` fields is required.

This source-room key is distinct from the original card's device room reference
used by `showOnlyWhenZoomed` (addressed separately in PR #489).

If a floor disappears from the source, the Area editor lists its ID and keeps
its local devices in YAML. They reappear when that floor ID returns. Even with
one remaining floor, scoped devices keep their floor IDs. An explicitly selected
missing floor still requires choosing an available floor or All floors.
