# Shared floorplans

**Home Plan Area** is a second card in the same installation. It reads an
existing Home Plan card and renders that drawing with independent display
settings. Keep walls, furniture and entities in one source card instead of copying
that configuration between dashboards. The original card and editor are unchanged.

## Configure a receiving card

Add a Manual card, or choose **Home Plan Area** and edit its YAML:

```yaml
type: custom:home-plan-area-card
source:
  dashboard: lovelace-home
  view: house
view: 3d
showViewControls: true
```

The source keeps `type: custom:home-plan-card`. Both card types are included
in the existing Home Plan JavaScript resource; do not install a second copy.

| Source option | Meaning |
| --- | --- |
| `dashboard` | Dashboard URL path; omit for the default dashboard. |
| `view` | Required view path. For a view without a path, use its zero-based index as a string, such as `"0"`. |
| `card_index` | Zero-based index among original Home Plan cards in the view. Required when more than one exists. |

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

## Scope of this first implementation

This version shares whole plans using YAML configuration. Source selection in a
visual editor, additional local entities, and floor/room-only filtering are planned
as separate follow-ups to issue #464. Local drawing arrays and unsupported source
filters are rejected explicitly. Reference an original Home Plan card, not
another Area card; chained references are not supported.
