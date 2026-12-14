# Shared floorplans

**Easy Floorplan Area** is a second card in the same installation. It reads an
existing Easy Floorplan card and renders that drawing with independent display
settings. Keep walls, furniture and entities in one source card instead of copying
that configuration between dashboards. The original card and editor are unchanged.

## Configure a receiving card

Choose **Easy Floorplan Area** in Add Card. Its visual editor provides dropdowns for
**Source dashboard**, **Source view**, **Source card**, and **Source floor**.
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

This step supports whole plans or a selected floor. Room filtering and automatic
room framing remain a separate follow-up to #464. Local walls, furniture, symbols
and other drawing geometry are rejected. Reference an original Easy Floorplan card,
not another Area card; chained references are not supported.

In the Area editor, only Select and Add Device are available. Change walls, openings, furniture and floors in the original card. Saved source choices remain selected when reopening the editor. For multi-floor sources local devices are always saved under `floors[].items`, even when only one floor is selected, so changing the floor filter does not move devices. Existing top-level devices with a selected floor are assigned to that floor when edited.

Inherited elements are read-only in the Area inspector: editing fields, Unlock, Duplicate and Delete are hidden. Keyboard actions on inherited or mixed selections also leave the source and local undo history untouched. Local devices retain their normal editing controls. Saves omit empty local item lists and empty local floor entries.
