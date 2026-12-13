# Editing a floorplan

Back to the [README](../README.md). Start with [your first plan](../README.md#create-your-first-plan),
then the [editor tasks](editor-tasks.md) for the five things you do most often. The
[element guide](elements.md) covers individual controls.

The visual editor lets you draw walls, place openings, move elements, nudge them with
the arrow keys, multi-select, copy/paste, undo/redo and zoom. Each floor holds its own
elements. You can also use a [background image](configuration.md#floor) as a tracing guide.

## Workspace

The editor keeps the drawing tools, plan and settings together. Select an object
to edit its dimensions and other common properties. The **Selection** inspector
shows labeled tabs for the remaining settings: Sensors or Readings, Style,
Actions and Visibility, as applicable to that object. **Project** opens the plan's
six settings destinations: Plan, Style, View, Lighting, Devices and Symbols. The cog
beside the plan name opens Project whether or not anything is selected.

![Desktop tools, fitted plan and selected stair properties](img/editor-workspace-preview.jpg)

The [project settings view](img/editor-workspace-project.jpg) shows all six
destinations together. Tabs stay visible while fields scroll; Left/Right, Home and
End move keyboard focus between tabs. **Choose a sensor** on an unbound opening's
Actions page opens Sensors and moves focus to that tab.

### Drawing and zoom

At wide desktop sizes the drawing tools sit in a rail beside the plan.
On narrower screens, use the **Drawing tool** picker in the toolbar. **+ Add**
opens devices, text, callout panels and the furniture library. Undo, redo, Expand
and Apply stay available in the toolbar.

**Fit** fits the full plan within the available canvas width and height. Its
highlight shows that automatic fitting is enabled: changing the editor size or
the plan dimensions fits it again. Zooming or scrolling the plan turns that off
so resizing the workspace keeps your chosen view. Press **Fit** to enable it
again. Extremely tall plans can still need scrolling at the minimum scale.

The zoom percentage is relative to the **canvas width**. At **100% width** the
plan fills that width and a tall plan may extend below the view; clicking the
percentage returns to this scale. Use +/−, Ctrl/Cmd + wheel or a two-finger pinch
to change it. The card's dashboard scale is a separate
[display setting](appearance.md#overlay-scale).

**Snap** applies to placement, dragging and wall drawing. Grid follows the
project's grid step; Off allows free positioning; Custom uses a percentage of
the grid. The visible hint states the resulting distance in canvas units, so
the custom percentage can be understood on a touch screen without a tooltip.

### Phone and tablet

On a phone, **Edit properties** opens the inspector below a live plan preview.
The preview keeps the drawing scale and pans to the selected object. **Hide
plan** gives fields the whole workspace; **Show plan** restores it. **Done**
returns to drawing. The expanded editor follows the available visual viewport
and temporarily hides the preview when the on-screen keyboard opens.

| Drawing | Properties with live preview |
| --- | --- |
| ![Phone drawing workspace](img/editor-workspace-mobile.jpg) | ![Phone properties and selected stairs](img/editor-workspace-mobile-inspector.jpg) |

Both phone screenshots are 360×780. At tablet widths the inspector sits beside
the plan, with a compact toolbar:

![Tablet workspace at 960×780](img/editor-workspace-tablet.jpg)

The [short landscape layout](img/editor-workspace-landscape.jpg) also keeps the
plan and inspector side by side, shown at 740×360 with Expand enabled.

### Home Assistant forms

Home Assistant supplies the entity, action and other native selectors. The
standalone preview uses simpler input fallbacks; it cannot apply changes to a
dashboard.

![Native Home Assistant editor and selectors](img/editor-workspace-ha.jpg)

The [native phone inspector](img/editor-workspace-ha-mobile.jpg) shows **Hide
plan** giving those forms more room. These screenshots were captured on
2026-10-03 using Home Assistant 2026.9.2; the zoom and Snap labels have since
been clarified. See the [development guide](../docker/README.md#standalone-editor-preview)
to run the preview and the [native acceptance record](../docker/README.md#native-acceptance-checked-on-2026-10-03)
for what was checked. Physical iOS/Android keyboard and gesture acceptance
remains outstanding.

## Applying changes

**Apply** saves the plan to the dashboard without closing the editor, so you can judge
a change on the real card in a second tab or by collapsing the editor, then keep editing.
It needs Home Assistant 2025.3 or newer; on older versions the button explains this and
**Save** still works. Use **Save** when you are ready to close the card editor. On a card
you are still adding, Apply stays disabled until you have saved the card once.

## Plan check

The editor checks the active floor's walls as you work and flags two mistakes that
the plan itself hides, usually left by YAML written by hand or by a tool:

- **A wall end that stops just short of another wall.** If the gap is within the two
  walls' drawn thickness (at least 8 units), the strokes overlap and the walls look
  joined, but nothing connects them, so dead spaces and room light see a slot.
  **Join** moves the end onto the other wall.
- **A wall drawn on top of another.** **Remove duplicate** deletes a wall that lies
  wholly on another one; **Trim overlap** shortens a wall that overlaps another part
  of the way, so the two just meet.

Each finding gets an orange ring on the canvas and a notice above the context bar;
with several, the arrows step through them. A fix is one edit, so **Undo** reverts
it. Corners, T-junctions and gaps wider than the tolerance, such as doorways, are
never flagged, and a plan with nothing to flag shows no notice. The check only reads
`walls:` (not walls generated from rooms), changes nothing by itself, and does not
affect the card.

## Locking elements in place

Select anything and press the padlock in the **Selection** inspector's header. It applies to every kind
of element — walls, doors and windows, devices, text, furniture, trackers and rooms — and
to a whole multi-selection at once.

A locked element:

- **still selects, still edits, still deletes.** Everything works except *moving* it.
- **never moves.** Not by dragging, not by its endpoint or vertex handles (which stop
  being drawn, so nothing on it pretends to be draggable), and not by arrow keys — alone
  or as part of a group. Drag a group by an unlocked member and the locked ones stay put
  while the rest travel.
- **yields the click.** Anything unlocked under the pointer is picked first, whatever kind
  it is. Lock the wall and a window drawn on it selects on the first click instead of
  after cycling past the wall.

Both halves are the point. Yielding alone would still let a stray drag move the wall;
pinning alone would still cost a click to get past it. Together they answer the thing
that prompted this: *"every time I want to move a window, I end up moving a wall
instead"*.

Locked elements stay selectable on purpose — a design tool hides them behind a layers
panel to unlock from, and this editor has none, so an element you could not click would
be one you could never unlock. Pasted copies are never locked: a duplicate lands offset
and the first thing you do is position it.

Nothing about the rendered card reads this — it is an editing aid, and `locked: true` in
the YAML changes nothing a viewer sees.

## Tracing over an existing plan

Open **Project → Plan → Trace template** and choose **Load PDF or image…**.
A PDF (with a page picker), PNG, JPG or SVG is laid under the canvas. Each floor
has its own template. It is editor-only: the template is not saved to YAML and
is not displayed by the dashboard card.

Use **Set by 2 points** to click the ends of a known length and enter its size in
canvas units (an ordinary door is 60, a wall is 8, a grid square is 20).
Then draw walls over the template. **Move**, position, rotation, width and opacity
adjust the placement. **Replace** loads another drawing; **Remove** drops it.
Escape or selecting a drawing tool ends moving or calibration.

**Floor under** displays another floor as a faint reference so you can align
storeys. Reference corners also participate in snapping when editing existing
wall ends and area vertices.

PDFs use pinned pdf.js 4.10.38, fetched on first use from jsDelivr. Both the reader
and its worker are checked against fixed SHA-384 hashes before execution; the
browser rejects changed files. Only verified source is imported from a blob URL,
and PDF font evaluation is disabled. This retains the single JS file installed
by HACS. PDF loading requires access to the CDN and permission for blob modules
and workers; without that, export the plan as PNG/JPG and load the image instead.
PDF files themselves stay in the browser and are not sent to the CDN.

### Remembered wall thickness

The Wall tool's **Thickness** stays in effect for every new wall until you change
it again. Setting thickness on a selected wall also updates this preference.
It is remembered in this browser across plans and dashboards. Clearing the input
keeps the previous thickness. Existing walls are not all changed together.

### Follow-up limitations

Templates remain in memory while their editor instance exists. Deleting a floor
releases its template and reference entries, but cleanup on a real editor close
is deferred because Home Assistant can temporarily reparent the editor.
Reference-wall style parity, applying the remembered thickness to automatic
room-outline walls, the image-size fallback and caching parsed PDFs between page
changes remain separate follow-ups.
