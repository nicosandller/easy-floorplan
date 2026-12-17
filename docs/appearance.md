# Appearance

How the plan presents itself: its colours, the size of what it draws, and the hooks to restyle it.

Back to the [README](../README.md).

## Skins

A skin restyles the whole plan at once — paper, walls, badges, accents — from one line.
Pick one under **Project → Skin**, or set it by hand:

```yaml
type: custom:home-plan-card
skin: tron
```

| Skin | What it looks like |
| --- | --- |
| `default` | Follows your Home Assistant theme, as the card always has. What you get with no `skin` set. |
| `odnetnin` | Playful and chunky: thick charcoal outlines on warm cream, rounded-square badges with a printed-sticker shadow, red accent, bright yellow for anything on. |
| `pastel` | Soft and low-contrast: muted mauve walls on blush paper, peach for active devices. Easy on a dashboard that stays on screen. |
| `tron` | Neon on near-black: thin glowing cyan walls, amber for active devices, light text. Light pools read best here. |

<img width="300" height="300" alt="Default skin" src="https://github.com/user-attachments/assets/ce2d6545-10f4-4aa2-bbd7-0dcae08c27f5" />
<img width="300" height="300" alt="Odnetnin skin" src="https://github.com/user-attachments/assets/1d46f7a3-b894-4fcb-bdb9-a55270b8e4e4" />
<img width="300" height="300" alt="Tron skin" src="https://github.com/user-attachments/assets/de5b0825-3bff-4817-8a26-8f887bab8c48" />

A skin only supplies **fallbacks**, so anything you set on an element yourself still wins —
a room's own `color`, a device's `activeColor`, a `background` on the plan. Switch skins
freely without losing colors you chose by hand.

It deliberately leaves two things alone: the **editor's own chrome** stays in your HA theme
so the canvas reads as the plan, and a **background image** still covers the skin's paper.

### Rolling your own

A skin is a set of CSS custom properties, so [card-mod](appearance.md#styling-hooks-card-mod) can set
the same ones for the same result — including on top of a skin, to change one thing about
it rather than replace it. A skinned card also carries its id as `data-skin` on the card
element, so a rule can apply to one skin only:

```yaml
type: custom:home-plan-card
card_mod:
  style: |
    ha-card {
      --fp-skin-bg: #101820;
      --fp-skin-wall: #f2aa4c;
      --fp-skin-text: #f2f2f2;
      --fp-skin-accent: #f2aa4c;
    }
```

Values are plain CSS, so quoting them breaks the declaration rather than setting it:
`--fp-skin-wall-width: 5` works, `--fp-skin-wall-width: "5"` draws hairline walls. The
`var()` default can't catch that — a fallback only applies to a property that is *unset*,
never to one set to something invalid.

| Token | Default | Paints |
| --- | --- | --- |
| `--fp-skin-bg` | card background | The canvas paper. |
| `--fp-skin-card-bg` | card background | The card around the canvas. |
| `--fp-skin-wall` | theme text color | Walls, and the jambs and leaves of openings. |
| `--fp-skin-wall-width` | `8` | Wall stroke width. **Keep at 10 or below** — a doorway is a 12-unit gap cut through the wall layer, and a wider wall wouldn't be fully cleared by its own door. |
| `--fp-skin-wall-filter` | `none` | A CSS `filter` on the walls, e.g. `drop-shadow(0 0 4px #22d3ee)`. |
| `--fp-skin-accent` | theme primary | Ripples, trackers, room fills, active doors, the floor switcher. |
| `--fp-skin-accent-ink` | theme text-on-primary | Reading color on the accent. Set it whenever your accent is pale. |
| `--fp-skin-active` | theme active color | Badge color for a device that is on. |
| `--fp-skin-active-ink` | theme text color | Icon/reading color on that badge. Set it whenever the active color is pale. |
| `--fp-skin-text` | theme text color | Labels, free text, room names, card title, editor grid. |
| `--fp-skin-badge-bg` | card background | Badge and label-chip background. |
| `--fp-skin-badge-border` | divider color | Badge border color. |
| `--fp-skin-badge-border-width` | `1.5px` | Badge border weight. |
| `--fp-skin-badge-radius` | `50%` | Badge roundness — `50%` a circle, `30%` a rounded square. |
| `--fp-skin-badge-shadow` | `0 1px 3px rgba(0,0,0,0.2)` | Badge shadow. |
| `--fp-skin-furniture` | `#9e9e9e` | Furniture with no color of its own. |
| `--fp-skin-glow` | `#ffd9a0` | Light-pool color for a bulb that reports none. |

Set them on `ha-card` and the whole plan follows, editor included. Any token you leave
alone keeps its default, so you can restyle one thing without restating the rest.

**On top of a built-in skin, add `!important`.** A `skin:` is applied as an inline `style`
on the card, which outranks a card-mod rule — so without it your override is silently
ignored, and only while a skin is set:

```yaml
type: custom:home-plan-card
skin: tron
card_mod:
  style: |
    ha-card {
      --fp-skin-accent: #f2aa4c !important;
    }
```

## Named colors

If every temperature sensor on a plan turns red above 25°, that hex code is written into
every one of them — and changing your mind means finding them all again. Name the colour
once instead, and point the fields at the name.

Add names under **Project → Named colors**. Every colour field on the plan then grows a
dropdown listing them; pick one and the field follows that name from then on. The dropdown
only appears once a plan has a palette, so a plan that never names a colour sees the
editor it always did.

```yaml
type: custom:home-plan-card
palette:
  - name: Warm
    color: "#ff8800"
  - name: Alert
    color: "#e53935"
floors:
  - id: ground
    areas:
      - id: living
        color: var(--fp-color-warm)
    items:
      - id: thermostat
        entity: sensor.living_temperature
        stateColor:
          - above: 25
            color: var(--fp-color-alert)
          - above: 0
            color: var(--fp-color-warm)
```

A reference is an ordinary CSS custom property, which is what makes it work everywhere a
colour does — room fills, badges, state rules, text, furniture, trackers, the floor
buttons — with no separate syntax to learn. The name becomes the property by lowercasing
it and turning anything that is not a letter or digit into a `-`, so `Warm white` is
`var(--fp-color-warm-white)`.

Two consequences worth knowing:

- **Recolouring a name moves everything using it**, live. That is the point.
- **Renaming or deleting one leaves nothing dangling.** A rename rewrites every reference
  to the new name. A delete rewrites them to the colour the name held, so the plan looks
  exactly as it did and has simply lost the link — a reference to a colour that no longer
  exists is not a colour at all, and would paint black.

The editor refuses a rename that would collide with another entry, since two names
reducing to the same reference means one of them silently stops resolving.

Because a reference is just CSS, you can also point one at a Home Assistant theme
variable and let the palette follow your theme:

```yaml
palette:
  - name: Accent
    color: var(--primary-color)
```

## Room tints

A plan whose rooms have no colour of their own draws them all in the same accent wash.
Turn on **Look → Room tints** and each of those rooms gets a soft tint of its own instead:

```yaml
type: custom:home-plan-card
roomTints: auto
```

Rooms that share a wall avoid sharing a tint (only a room with eight or more tinted
neighbours can't), and a room keeps its tint from one load to the
next — it is picked from the room's id, moving on round the palette only when a neighbour
already holds it. Adding a room elsewhere on the plan leaves the others alone; adding one
beside a room can move that neighbour. Rooms meeting only at a corner count as apart.

It only fills in a room's resting colour. A room with its own `color` keeps it, as does an
outdoor zone with a default colour (a `zoneKind: lawn` stays lawn green), and a live
`stateColor` or `activeColor` still takes over the fill (or the outline, under
`highlight: border`) exactly as without tints. A tinted room rests at `0.18` opacity unless
it sets its own `opacity`. Line art stays white, and the 3D view tints the same floors.

There are eight tints, each with a value for light paper and a lighter one for dark: Home
Assistant's dark mode picks the side, and so does a skin whose paper is fixed (`tron` is
dark; `odnetnin` and `pastel` are light). To change one, set `--fp-room-tint-1` …
`--fp-room-tint-8` in a theme or with card-mod, or add a [named color](#named-colors) called
`Room tint 1` … `Room tint 8`:

| | Light | Dark |
| --- | --- | --- |
| 1 sage | `#5f9a68` | `#9fd8a8` |
| 2 sky | `#3f86c4` | `#8ec8f2` |
| 3 lilac | `#8c6cc0` | `#c8b0f2` |
| 4 sand | `#b48a48` | `#e6c790` |
| 5 teal | `#2f9a90` | `#7fdcd0` |
| 6 rose | `#bf6a8a` | `#f2aac4` |
| 7 slate | `#6a7c96` | `#b6c4da` |
| 8 olive | `#8c9640` | `#d0d884` |

## Top-hinged windows

*"My windows are hinged at the top and swing out at the bottom."*

Every other opening the card draws rotates **within** the plan: a casement
sweeps an arc across the floor, a slider travels along the wall. A top-hung
sash rotates about a horizontal axis and leaves the plan altogether — so in
plan you see it edge-on, a blade projecting from the wall and narrowing as it
goes, with the hinge knuckles left behind on the wall line and the glass it
vacated drawn as a broken line.

![A top-hinged window shut, part open, wide open, and opening inward](img/awning-window.png)

```yaml
openings:
  - id: bath
    type: window
    motion: awning
    'x': 300
    'y': 500
    length: 120
    angle: 0
    entity: binary_sensor.bathroom_window
```

Bind a position-aware `cover` and it projects proportionally, the way a partly
open casement swings partly.

### A motion, not a hinge direction

`awning` sits beside `swing`, `slide`, `roll` and `fixed` rather than being a
hinge setting on `swing`. Calling it a direction would have left two neighbours
meaningless without saying so: an awning has no hinge **jamb** to pick, so
`flipH` has nothing to mirror, and no second leaf to hang, so `sash` has nothing
to count. The editor offers neither, and the card ignores both.

`flipV` **does** still mean something — which side of the wall the sash swings
out to. Which is also how you draw a bottom-hinged **hopper** that tilts inward:
same picture, other side of the wall, so it needs no motion of its own.

Offered on windows only, for the same reason `fixed` is: a top-hung sash is a
window, and a top-hung door is not a thing. A hand-written config may still set
it on a door and the card draws it honestly — this is about what the editor
suggests, not what it allows.

## Roof windows

*A velux, a roof light, a lantern — a hole in the ceiling rather than in a wall.*

A skylight is drawn as the rectangle it is, seen from below, with four marks
each doing a job:

- **the kerb**, a plain rectangle in the wall's own colour, because that is what
  the hole is lined with and what makes it read as structure rather than as a rug;
- **dashed diagonals**, the floor-plan convention for anything above the cut
  plane. They are the only thing that tells a roof light from a rectangular
  piece of furniture at a glance;
- **the sash**, which foreshortens as it opens. A velux is hinged at its head
  and swings out, so from directly below you never see it sweep anywhere — you
  see it get shorter, until wide open it is the edge-on sliver beside its own
  hinge. It is the [top-hinged window](#top-hinged-windows) one axis further
  round, and it is the honest picture: a plan view of a top-hung sash has
  nowhere else to go;
- **the hinge line**, thicker, along the head edge, so a shut skylight still
  says which way it opens. Editor: **Hinged at**.

```yaml
openings:
  - id: velux
    type: skylight
    'x': 450
    'y': 220
    length: 100      # the long side
    width: 60        # the short one — a roof window is a rectangle
    angle: 0
    entity: cover.velux            # the sash
    shutterEntity: cover.velux_blind   # the blind, which is what darkens the room
```

Because it stands in no wall, a skylight snaps to none: click anywhere inside a
room to drop one, and it stays where you put it. Nothing cuts the wall band for
it, no lamp's pool passes through it, and it is never the way into a
[dead space](behavior.md#dead-spaces) — you cannot walk through a ceiling.

### The blind is the switch, not the sash

The thing about a velux that surprises people. It is glass, so `glazed` defaults
**on** and opening the sash changes nothing about the light: what darkens the
room under it is the blackout blind. Bind it to `shutterEntity` and the slats
are drawn across the glass, from the same edge the sash is hung at.

A skylight's blind is the one shutter in the plan you look at **face-on** — a
wall opening's is edge-on, so however far it has travelled the drawing can only
say up or down. Here half a blind is visibly half a blind, and the patch of sun
on the floor narrows to match it — and slides to the edge of the glass the blind
has not reached, which is where the light is actually coming through.

For the roof **hatch** — a loft door, a smoke vent, a lantern with a solid flap
— set `glazed: false` and the sash itself becomes what lets the light in.

See [Skylights](lighting.md#skylights) for where that light lands. In the
[3D view](#3d-view) the same skylight lies at the wall tops and tilts open from
its hinge, with the blind drawn flat beneath the glass.

## Passages

*An open doorway, an archway, the frame an internal door was taken out of.*

A `passage` is a gap in a wall with nothing in it. It is placed like a door —
it snaps onto the nearest wall and takes one number, its width — but the card
draws only the gap: no leaf, no swing arc, no jambs.

```yaml
openings:
  - id: dining_arch
    type: passage
    'x': 428
    'y': 1532
    length: 82
    angle: -90
```

It is always open. Lamps and the sun pass through its whole width, and it is a
way into a [dead space](behavior.md#dead-spaces) exactly as a door is. Nothing
can shut it: `invert` does not reach it, a bound `entity` only gives it a badge
and tap actions, and binding one never turns it back into a door, whatever the
entity's device class. A `shutterEntity` still hangs over the gap — a roller
grille across a serving hatch — and stops the light when it is down.

On the card there is nothing to press unless an entity is bound. In the editor
a dashed line marks the gap, so there is something to see and pick up. Pick
**Passage** from the toolbar, or turn an existing door into one with **Type**,
which drops the settings only a leaf had: leaves, sliding style, glazing and
`invert`. Turning a passage back into a door drops them too, so a hand-written
passage that carried them comes back as a plain door.

In the [3D view](#3d-view) the wall is cut for a passage as for a door, and
nothing stands in the gap but its shutter.

## Balcony railings

In **3D view**, railings stand at half the configured wall height and retain
their 40% thickness. They follow the wall colour and opacity, while continuing
to let light through. At zero wall height the normal flat railing is drawn.

*"Allow a wall in the floor plan to be marked as belonging to a balcony, rather than being
treated as a full-height wall."* (issue #182)

Every line the card draws used to be a wall, and walls stop light. A balcony drawn with
walls came out as a sealed box: its lamp stopped dead at the edge, and the railing stood
between the sun and the balcony door behind it, so no sunlight ever came in that way.

Set a wall's **Kind** to **Railing** and it is drawn thin, and light carries on over it —
a lamp's pool spills past the edge, and the sun reaches the door again.

The sun comes in over the whole length of a railing, so it lights the balcony floor and
not only the door behind it. A glazed or open door carries that same light on into the
room; it does not add a second patch of its own. A window or door in the railing adds
none either, as the railing already lets the light through there.

![Before and after: a lamp pool clipped at the balcony edge, then spilling over a thin railing with sunlight entering the balcony door](img/balcony-railing.png)

```yaml
walls:
  - { id: rail-west,  x1: 220, y1: 250, x2: 220, y2: 380, kind: railing }
  - { id: rail-south, x1: 220, y1: 380, x2: 540, y2: 380, kind: railing }
  - { id: rail-east,  x1: 540, y1: 380, x2: 540, y2: 250, kind: railing }
```

A railing also seals off no [dead space](behavior.md#dead-spaces): whatever it encloses is
open to the air. It still takes doors and windows the way a wall does — a gate in a
railing is a door — and an explicit **Thickness** is scaled down with it, so a railing
stays thinner than the walls beside it.

## Floor button appearance

Choose **Project → Floor switcher → Style → Dashboard buttons** for larger floor
buttons that use Home Assistant's theme colours and card radius. **Layout** chooses a
horizontal row or vertical column independently of the compact header. Automatic keeps
the existing behaviour: a column normally, a row with `compactHeader: true`.

![The same floorplan with classic floor labels and dashboard buttons](../assets/issue-353/comparison.jpg)

```yaml
type: custom:home-plan-card
floorSwitcher:
  style: buttons
  layout: horizontal
  'x': 200
  'y': 152
```

Omit `x` and `y` to keep the top-right position. Classic (`style: default`) keeps the
small labels and plan skin colours; Dashboard buttons use the dashboard theme even when
the plan has a different skin. Both styles use each floor's existing `short` label and
active `color`. The full name remains available as the tooltip and accessible name, and
the selected floor is announced as pressed. Horizontal rows wrap on narrow cards.
Moving the switcher or choosing **Back to the corner** preserves its style and layout.
See the [phone and native editor checks](../assets/issue-353/README.md) for examples.

For a custom look, set the switcher variables through your theme or
[card-mod](https://github.com/thomasloven/lovelace-card-mod). They affect only floor
buttons, leaving device badges and the rest of the plan's skin alone:

```yaml
card_mod:
  style: |
    ha-card {
      --fp-floor-switcher-background: var(--secondary-background-color);
      --fp-floor-switcher-color: var(--primary-text-color);
      --fp-floor-switcher-active-background: #00695c;
      --fp-floor-switcher-active-color: white;
      --fp-floor-switcher-border-radius: 24px;
      --fp-floor-switcher-border-width: 0px;
      --fp-floor-switcher-padding: 12px 20px;
      --fp-floor-switcher-gap: 8px;
      --fp-floor-switcher-box-shadow: none;
    }
```

All variables below start with `--fp-floor-switcher-`. Unset values come from the
selected preset; explicit values override the preset and per-floor active colour.

| Suffix | Controls |
| --- | --- |
| `background`, `color`, `border-color` | Resting button colours |
| `active-background`, `active-color`, `active-border-color` | Selected button colours; active border defaults to the active background |
| `border-width`, `border-radius`, `box-shadow` | Outline, corners and shadow |
| `padding`, `gap` | Space inside and between buttons |
| `font-size`, `font-weight` | Label typography |
| `min-height`, `max-width` | Button dimensions; dashboard buttons default to at least 44px high, both styles limit labels to 120px wide |

For CSS beyond these variables, card-mod can target `.floor-switcher`, `.floor-button`,
`.floor-button.active`, or `[data-floor-id="your-floor-id"]`. For example:

```yaml
card_mod:
  style: |
    .floor-switcher .floor-button {
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .floor-switcher [data-floor-id="ground"].active {
      background: linear-gradient(120deg, #00695c, #0277bd);
      color: white;
      border-color: transparent;
    }
```

The card also exposes CSS parts `floor-switcher`, `floor-button` and
`floor-button-active` for stylesheets outside its shadow root, for example
`home-plan-card::part(floor-button) { border-radius: 0; }`. These are styling hooks
for the built-in floor controls; they do not embed other Lovelace cards. One-floor plans
still have no switcher.

## Where the floor switcher sits

The floor buttons have always been pinned to the plan's top-right corner. That is a guess
about the drawing, and only the author knows whether their plan has anything there — *"they
often end up right in the middle of the floor plan on smaller screens"* (issue #281).

![The same plan twice: the switcher over the bedroom, and moved down into the empty hall](img/floor-switcher-position.png)

Drag it. In the editor the switcher appears on the canvas as a handle — dimmed while it is
still in its default corner — and dropping it anywhere stores the point:

```yaml
type: custom:home-plan-card
floorSwitcher: { 'x': 200, 'y': 152 }
```

**Canvas units, not screen pixels**, because it is a statement about the drawing: put it in
the hall, not twelve pixels from an edge whose position depends on the phone. That also
means it follows `rotation` exactly as devices and labels do, so a plan turned for a wall
tablet keeps the switcher in the same corner of the house.

A point outside the canvas is kept rather than clamped — a plan whose walls stop short of
the edge has real margin to park it in.

**Zooming into a room does not carry the switcher with it.** The buttons are how you change
floor, and a zoom can scale the plan well past the card, so a switcher that travelled with
the drawing would leave the screen the moment you tapped a room at the far end — with no
way to change floor until you zoomed back out. It holds its place in the card instead. The
position you choose is measured against the unzoomed plan, which is the view people
normally see.

**Project → Floor switcher** carries X and Y fields and a *Back to the corner* button —
the coordinates because a drag needs a pointer and is aimed by eye, and the button because
returning to the default is the one thing a drag cannot express. Leave it alone and nothing changes: a plan
that stores no position emits no positioning at all and renders exactly as it always has.

## Overlay scale

The card draws in two layers. Walls, doors, furniture and room fills are SVG, scaled from
the canvas to whatever width the card gets — draw at any size, they always fit. Badges,
labels, room names and text are HTML on top of that, so they stay upright under `rotation`
and can take clicks.

**A new plan is created with the overlay in canvas units too** (`overlayScale: plan`), so
both layers shrink together and the card looks the same at every size — a scale drawing
rather than a drawing with fixed-size furniture on it. Every measure follows: `size` and
`labelSize` on a device, the reading drawn inside a badge, `size` on text, an area's
`labelSize`, and `rippleSize`. Hairlines deliberately don't — a badge border and a label's
drop shadow are about a pixel either way, and scaling them down is how you lose them.

Sizes then mean the same thing as everything else in the config: `labelSize: 14` is 14
units on a `980`-unit-wide canvas, about 1.4 % of the card's width whatever that turns out
to be.

**The editor previews whichever mode the plan uses.** The canvas sizes its badges and
labels the same way the card will, so the number you type is the number that renders — and
zooming the canvas previews the card at other widths. (Before this it always drew screen
pixels, so a plan in canvas units looked right in the editor and small on the dashboard,
which is what made 1.5's change so hard to place.)

### `fixed`, and when to reach for it

`overlayScale: fixed` pins the overlay to **screen pixels** instead:

```yaml
type: custom:home-plan-card
width: 980
height: 700
overlayScale: fixed
```

That is the original behaviour, and what a config that doesn't mention `overlayScale`
still renders as. It agrees with the drawing only while the card renders at roughly its
canvas size — which is not something a plan gets to
decide, because the dashboard hands it whatever width it has. Below that the two come
apart: a `980`-wide plan shown `500` wide draws every wall at half size while a 14px room
name stays 14px, so names spill past their rooms and collide with the badges under them.
Nothing in the config fixes it, because a label's px size doesn't know what scale the plan
ended up at.

It also loses a **cluster**. A group of badges placed close together — three sensors of the
same physical device, say — has positions that scale with the plan and sizes that do not,
so a cluster neatly spaced on a wide card collides on a narrow one: the badges stay 34px
while the gaps between them shrink. Under `plan` the whole cluster shrinks as one and the
spacing you set is the spacing you keep. (That is the answer to "my grouped icons drift
apart when the card resizes" — though the better answer is often to have no cluster at
all: put the readings on **one** device with [`readings`](configuration.md#more-readings-per-device) and
there is no relative position left to preserve.)

> **"It looks right on my computer and wrong on my phone."** Same plan, same config —
> a phone just gives the card less width. Under `fixed` the badges stay 34px and the text
> stays 12px while everything they were spaced against halves, so a badge ends up sitting
> on the label or the free text beside it, and it reads as a label that has moved. Nothing
> has moved: the gaps shrank and the badges did not. `overlayScale: plan` is the answer —
> it is what a plan drawn once and shown at two sizes wants. (Issue #217.)

Reach for `fixed` when the card renders **larger** than its canvas, or on a wall tablet
where a px floor under the text is what keeps it readable from across the room.

> **Upgrading from 1.5.x?** 1.5.0 changed what a *missing* `overlayScale` meant, which
> resized the overlay of every plan that had never set one — including plans whose author
> had deliberately chosen the pixels, since that was the default at the time and the editor
> wrote nothing down for it. On a card narrower than its canvas the badges came out a
> fraction of their size (issue #192). That is undone: **a config with no `overlayScale`
> renders in pixels, as it always did.** Canvas units are what a plan wants, so a card
> added from the picker is created with `overlayScale: plan` written into it — a new
> default belongs in new configs, not in a changed reading of old ones.
>
> If you liked what 1.5 did, add `overlayScale: plan` and keep it — or pick **Canvas
> units** under **Project → View → Size** in the editor, which now writes your choice down instead of
> omitting it for being the default. Merely opening that panel changes nothing: a plan's
> YAML gains the key when you choose a mode, not because you looked at the setting.

### Where it helps, and where it costs

Scaling with the drawing cuts both ways: it stops text overflowing its room, and it also
keeps shrinking past the point text can be read. On a `980`-wide canvas at the default
sizes (room name `14`, device label `12`):

| Card width | Room name | Device label |
| --- | --- | --- |
| 1200 | 17px | 15px |
| 800 | 11px | 10px |
| 600 | 9px | 7px |
| 450 | 6px | 6px |
| 350 | 5px | 4px |

So `plan` suits a card rendering down to roughly **two-thirds of its canvas width** on the
defaults. Below that it trades collision for illegibility, and the sizes have to come up
to compensate — a `labelSize` of `20`–`24` on a card at half its canvas width lands back
where the default was. Alternatively, set `overlayMinWidth` to stop shrinking the
overlay below a chosen displayed plan width.

So the escape hatch runs both ways. On a card **much** smaller than its canvas, raise the
sizes rather than switching to `fixed` — the geometry is still right, only the numbers are
too small. Switch to `fixed` when the card is rendered **larger** than its canvas, or on a
wall tablet showing the plan at full size where a px floor is what keeps text legible from
across the room.

The rule of thumb: `plan` is what a plan wants, and the size numbers are yours to set.

### Minimum overlay size

Under **Project → View → Size → Stop shrinking below**, choose the displayed plan width
(in pixels) below which badges and labels should stop shrinking. This setting appears
only with **Canvas units** selected. Zero turns it off.

```yaml
overlayScale: plan
overlayMinWidth: 800
```

On a 980-unit-wide plan, a 14-unit room name scales normally down to an 800px-wide
plan, then stays about 11.4px tall even in a 505px-wide widget. Badges, readings,
room names and the other HTML overlays use the same minimum scaling unit, so their
relative sizes stay consistent. The drawing and label positions continue shrinking.

This trades space for readability: below the threshold, labels and badges can overlap.
Choose a width that still leaves room for them. The setting is optional, accepts values
up to 4000px, and has no effect in **Fixed pixels** mode. Rotation uses the displayed
canvas width; the zoomed badge-size setting still applies independently.

## Compact header

For a dashboard where the top of the card is mostly empty:

```yaml
type: custom:home-plan-card
title: Ground floor
compactHeader: true
```

- The **title** becomes a small chip in the plan's top-left corner instead of an
  `ha-card` header. That header is a fixed ~76px whatever it says — 48px of line-height
  plus its padding — and none of it is reachable from outside `ha-card`, so the only way
  to stop spending it is not to use it.
- The **floor buttons** lay out as a row rather than a column, sharing that one strip
  with the title instead of running down the side.

Off by default, because the title then sits over the drawing — the right trade only when
there is room for it, which is the author's call. Set it in the editor under
**Project → Compact header**.

## Rotation that follows the screen

A rectangular flat wants its long side across the screen, and which side that is changes
with the device. One `rotation` cannot be right for both, so there are two more:

```yaml
type: custom:home-plan-card
rotation: 0            # the fallback, and what an unset override falls back to
rotationPortrait: 270  # phones
rotationLandscape: 0   # desktop, wall tablet
```

- Set **either** override, or both. An unset one means "same as `rotation`", which is what
  every plan did before these existed — a config that sets neither is completely
  unaffected.
- `0` in an override is a real answer, not "unset". On a plan that is otherwise rotated,
  `rotationLandscape: 0` says *don't* rotate on a desktop. Writing the key with **no
  value** (`rotationPortrait:`) is unset, though — not 0°.
- It follows the **screen's** orientation, not the card's own box. That is what "my
  vertical devices" means, and it keeps a narrow card in a sidebar from rotating itself on
  a landscape desktop. On any current browser it follows the device being turned live,
  with no reload; on an older WebView without a subscribable `matchMedia` it is still
  correct when the page loads and simply stops following turns after that.
- Editing is unaffected. The editor always shows the plan as drawn, as it does for plain
  `rotation`.

In the editor: **Project → View**, under **Rotation**.

Icons and labels stay upright at every angle, so a rotated plan is still readable.
A device or text given an **angle** of its own turns with the plan instead, since that
angle lines it up with something in the drawing — an LED strip along a wall. Use `360`
(the Angle slider's far end) rather than `0` for one that lies along a horizontal wall and should follow it too. Text
that would end up upside down is flipped to read along the same line the right way up.

A **bearing** is the exception, and has to be: a ripple's `rippleDirection` says which way
a sensor looks *in the room*, so it turns with the drawing rather than staying put on
screen. Otherwise a cone aimed at a wall in the editor pointed at open space once the card
was rotated (issue #280).

![The same sensor at every rotation: before, the cone stays pointing up the screen while the wall moves; after, it follows the wall](img/ripple-direction-rotation.png)

<a id="isometric-view"></a>

## Live appearance and view controls

Choose **Project → View → View → Appearance → Line art** for a live architectural
drawing of your existing plan. Enable **Show view controls** in the same group
to give viewers these controls directly on the card:

- **2D / 3D** changes the projection.
- **Normal / Line art** changes the drawing style.
- **Rotate left / right** turns through the four viewing directions in 90° steps.
  In 3D the house moves smoothly around its centre; in 2D it switches immediately.
- **Reset view** returns to the saved view, appearance and rotation and zooms out.

![Live line art with view controls and simulated devices](img/line-art-live-desktop.png)

The same controls [wrap on a narrow screen](img/line-art-live-mobile.png).

The controls are enabled for new plans; existing plans can opt in without changing
their saved layout. Choose the initial appearance and view in the editor:

```yaml
view: 3d
appearance: line-art
showViewControls: true
```

Line art keeps entity readings, device actions, animated opening positions,
furniture actions, floor switching and room zoom live. Light pools and state
colours still show what is happening at home. The canvas uses white surfaces and
dark outlines; standing walls become opaque and background images turn grayscale.
Environmental sunlight, moonlight and night dimming pause while Line art is
selected. **Normal** restores your configured colours, skin, opacity and lighting.

View choices last while the card is mounted, including through entity updates
and floor changes. They do not modify the saved configuration. Changing a saved
default in the editor replaces the corresponding temporary choice; reloading the
card also restores its defaults. Reset keeps the active floor selected. The 3D
view uses the existing isometric renderer and four viewing corners, with no free
orbit camera.

A 3D quarter-turn takes about half a second. Click again to keep turning or
reverse direction; the next movement starts from the current position. Labels
stay upright, device and opening actions follow the drawing, and a focused room
stays selected. The angle beside the buttons is the destination. Reset cancels
an unfinished turn and restores the saved defaults.

With view controls enabled, 3D reserves enough space for every intermediate
angle, including when a room is focused. Long, narrow plans can therefore look
slightly smaller than a fixed-corner view, but keep the same scale while turning.
The system's **Reduce motion** preference makes turns instantaneous; changing it
mid-turn immediately settles the view. Switching to 2D or changing the screen's
orientation also settles an unfinished turn.

![A smooth 90-degree turn with simulated entities](../assets/issue-354/rotation-after.gif)

The toolbar follows the Home Assistant theme, wraps for narrow cards, and supports
keyboard focus and touch. Try the [live preview](../docker/README.md#live-appearance-preview)
with simulated lights, doors and both themes.

## SVG export

Enable **Project → View → View → Allow SVG download**, or add `showExport: true`, for
an optional download button at the end of the view controls. Without view controls,
it appears as **Export SVG** below the plan. Select a floor, then download it.
The download uses the current 2D or 3D view and the selected destination rotation
(even while a turn is still moving), including orientation overrides. It always includes the full canvas, even while
zoomed into a room. Open the SVG directly in a browser, print it, or insert it into
a document or vector editor.

![Downloaded 3D line-art example](img/line-art-example.svg)

```yaml
showExport: true
view: 3d
wallHeight: 60
```

The file uses the live Line art's dark ink on white for walls, openings, furniture
(including custom symbols), dividers and room names. It needs no Home Assistant connection, theme,
external fonts or linked images. Openings use their static drawing convention:
swing doors open and windows closed, respecting the configured inversion.
Background images, free text, device badges, entity readings, lighting
and replay state are omitted. The live card is unchanged by exporting.

Standing faces are opaque and use the existing 3D painter's ordering to cover
geometry behind them. This is an illustration in canvas units, not a survey or
a general hidden-line CAD export. White faces and SVG masks remain in the file;
it is intended for printing and documents, not optimised pen-plotter paths.

Try the [local live preview](../docker/README.md#live-appearance-preview) to switch
views and floors and download the example drawing.

## 3D view

Choose **Project → View → View → View: 3D isometric** to see the plan from a corner.
The editor stays flat; all stored coordinates and entity bindings stay the same.

```yaml
view: 3d          # 2d is the default
wallHeight: 60    # canvas units, adjustable from 0 to 400
wallOpacity: 0.65 # 0 = invisible, 1 = solid (default)
rotation: 90     # optional: choose the viewing corner
```

### Detailed 3D furniture

In **Project → View → View**, choosing **3D isometric** reveals **3D furniture**.
Enable it to use the 35 built-in detailed models, including beds, shelving,
bathroom fittings, appliances and plants. `awning` and `curtain` retain block
rendering, as do custom symbols without valid models. 2D plans are unchanged.

Enabling models reveals **Separate furniture cut height**; enabling that option
reveals **Furniture cut height** (0–400 canvas units, default 180).

```yaml
view: 3d
wallHeight: 60
furniture3d: true
furnitureSeparateSection: true
furnitureSectionHeight: 180
```

`furniture3d` and `furnitureSeparateSection` both default to `false`. Without a
separate cut, models are clipped at `wallHeight`. With it, walls keep their height
while furniture uses `furnitureSectionHeight`: parts above the plane disappear,
and intersecting parts receive a flat top. Zero hides model geometry. Turning
the options off retains the saved cut height. Models without a valid definition
keep their usual block rendering, including its wall-relative height.

Each placed piece can set `height3d` (**3D height** in the editor) to scale its
model vertically before clipping. It defaults to the authored model height and
is independent of footprint resizing; use half the height for a half-scale plan.
See [Furniture configuration](configuration.md#furniture) for the accepted range.
Detailed models use `elevation.from` as their bottom height in canvas units.
Their top is the bottom plus the model height; `elevation.to` is preserved but ignored.
See the [symbol author guide](../furniture/README.md#optional-3d-models-version-1)
for the model format and limitations.

The same four pieces with detailed models off, enabled at full height, and cut
at 100 canvas units (wall height remains 60):

| Default blocks | Detailed models, cut 220 | Separate cut 100 |
| --- | --- | --- |
| ![Default block furniture](img/furniture-3d-off.png) | ![Four detailed furniture models](img/furniture-3d-full.png) | ![Models with a separate cut at 100](img/furniture-3d-cut.png) |

The expanded catalog includes beds, a bunk bed, vanity and indoor palm:

![Bed, bunk bed, vanity and indoor palm from two angles](img/furniture-3d-complex.png)

Appliance panels, the rug border and water-heater fittings remain lightweight
geometry. The stairs model is 220 cm high; use `height3d` for another height.

![Air handler, rug, water heater and 220 cm stairs](img/furniture-3d-details.png)

The curved corner shower has two glass doors with a central gap, hinges, slim
profiles, flared handles on both sides of each door, and a drain grille.

![Detailed corner shower from two angles](img/furniture-3d-corner-shower.png)

### Isometric rendering

The prototype's `projection: iso` still works. An explicit `view` takes precedence;
selecting a view in the editor removes the old alias.

- Walls stand above the floor and leave gaps for doors and windows. A rectangle room's
  own walls stand with them; its dividers stay dashed lines on the floor. Swinging leaves,
  sliding panels, roll-up curtains and awning windows now stand in those gaps and
  update with their entities, including partial positions, independent second leaves,
  and external shutters. The same opening actions work in either view. A panel
  eases to its new position over half a second, the same travel the flat view's
  leaf uses, and goes straight there for viewers whose system asks for reduced
  motion. Scrubbing history steps from state to state without easing.
- A [roof window](#roof-windows) lies in the roof plane at the wall tops, the
  rectangle it is, and tilts up out of the roof from its hinge as the sash opens.
  Its blind is drawn flat under the glass, as far down as the cover reports. It
  cuts no wall, in this view as in the flat one.
- Furniture defaults to a block with its usual glyph on top; opt-in detailed models
  use the settings above. Furniture actions and
  staircase navigation continue to work.
- Rooms, light pools, direct sunlight, ambient daylight and background images stay
  on the floor. Lighting reads the same opening/shutter state in both views,
  including during history replay. This is floor lighting, not a simulation of
  light striking the vertical faces.
- Badges and labels stay upright. Their positions follow the projected floor,
  including on narrow cards and after rotation. Room zoom reserves space for wall
  tops, and the canvas includes a margin for wall caps at its edges.
- Lower **Wall height** or **Wall opacity** to reveal more of a room. Everything
  standing in the wall plane fades together, doors and shutters included, while
  glass keeps its own tint and furniture stays solid inside the room. Height is
  60 canvas units by default, and can be customized globally (`wallHeight`) or
  overridden on individual walls (`height`).
  Zero height lays the flat plan on an isometric floor: walls, furniture and opening
  symbols drawn exactly as the 2D view draws them.

Windows support a configurable [sill height](configuration.md#opening-door--window--skylight--passage): `sill: 0` starts at the floor, while `sill: 0.6` makes a high window.

Screenshots from the standalone preview with simulated entities and placeholder
icons (`wallHeight: 60`, `wallOpacity: 0.65`):

| Doors and windows closed | Doors and windows open |
| --- | --- |
| ![3D view with closed doors and windows](img/3d-view-closed.png) | ![3D view with open doors and windows](img/3d-view-open.png) |

![Night view with a lit reading lamp](img/3d-view-night.png)

The repository's own demo plan, with its two roof windows: the blind down on
one, the hatch open on the other.

![The demo plan in 3D](img/3d-view-demo.png)

A casement window closing, sampled by frame number from the moment its sensor
changed. The panels ease to the new position rather than arriving in one frame:

![Window sashes easing shut over five frames](img/3d-view-panel-travel.png)

This remains an isometric 2.5D view. Wall corners share a joined outline, and
overlapping solids are ordered by their separation and visible faces, so glass
stays above its sill and a nearer wall hides furniture. Physically intersecting
objects or cyclic overlaps can still fall back to an approximate painter order.
Very acute wall joins are bevelled to avoid long spikes; their caps can still
overlap and show a faint darker patch when walls are translucent.
Furniture still uses a shared height. Pin-shaped device markers and per-symbol
heights are also follow-ups.

### Wall height

Individual walls can override the card's global `wallHeight` with their own `height` property
(from `0` to `400` canvas units):

```yaml
walls:
  - id: wall_bar
    x1: 100
    y1: 150
    x2: 180
    y2: 150
    height: 30 # half-wall / counter
```

Select any wall in the editor to adjust the **Height** slider under wall properties.
- **Low walls and partitions**: Setting a lower height (e.g. `25`–`35`) creates half-walls, bar counters, pony walls, or partitions that don't block the view of furniture or room interiors behind them.
- **Opening height matching**: Doors, windows, and passages placed along a wall automatically inherit the wall's height (`height * 0.85`), keeping the frame proportionate. When a wall is taller than standard height (`60`), a wall header (lintel) is drawn above standard doors and openings.

For a local preview with simulated entities and view, height, opacity and state
controls, see [the development preview](../docker/README.md#3d-development-preview).

## Moving between rooms

Tapping a room zooms the plan to it, and tapping it again zooms back out. `roomFocus`
adds a way to move *between* rooms without aiming at each one:

```yaml
roomFocus: true        # previous/next controls, and the arrow keys
```

```yaml
roomFocus:
  controls: true       # the arrows; on unless you turn them off
  interval: 10         # seconds per room before it moves on
  rooms: [kitchen, living]   # the visiting order, defaulting to the floor's own
```

The controls step forwards and backwards through the rooms of the floor on show,
wrapping at both ends. From the whole plan, forwards goes to the first room and
backwards to the last, so either arrow is a way in. With the controls present the plan
is also a tab stop: **←/→** (or **↑/↓**) move between rooms and **Escape** returns to the
whole plan. That is worth having on its own — a room only becomes keyboard-reachable
when it is given an explicit action, so a room that merely zooms could not be reached
without a pointer at all.

`interval` turns it into a slow tour for a wall tablet: each room is held for that many
seconds, then the plan moves on. Any tap or key press starts the count again, so the
view never moves out from under someone using the card. Set `controls: false` with an
interval for a display nobody touches. The move itself is the zoom's own transition, so
it travels rather than cutting — and in the [3D view](#3d-view) it frames each room
where it is drawn, which makes the tour read as a camera crossing the house.

Two steps of a tour through the demo plan in 3D, taken with the next control:

![Whole plan, then the living room, then the kitchen](img/room-focus-steps.png)

Per-room `zoom` and `zoomedOverlayScale` apply exactly as they do to a tapped room, and
a device set to [only appear up close](behavior.md#devices-that-only-appear-up-close)
appears as the tour reaches its room.

### What focusing a room does to the badges

Worth being precise about, because it is not what "zoom in" suggests: by default
focusing a room does **not** draw the badges any bigger. `zoomedOverlayScale` is `1`,
which holds the overlay at the size it has at full plan while the drawing grows
underneath it — so the badges stay put and move *apart*. On the demo plan in a 420px
card, focusing a room left the badges at 36px and opened the gap between their centres
from 27px to 36px, in step with the 1.32× zoom. That is why focusing helps a crowded
plan: more space between the same badges, not larger ones.

If what you wanted from zooming was **bigger icons**, that is `zoomedOverlayScale` — but
a fixed multiplier is the wrong shape for it. At `2` those badges are drawn 72px wide
with the same 36px between them, so they overlap *worse* than at full plan. The safe
ceiling is the room's own zoom factor, and that is fitted per room: the `2` that suits a
small bathroom overshoots a living room that only zooms 1.3×.

`auto` is that ceiling, named:

```yaml
zoomedOverlayScale: auto   # badges grow with the room, and no further
```

Badges then ride the zoom transform instead of being counter-scaled against it, so they
grow by exactly the factor the room grew by. On the same 420px card:

| | Badge width | Gap between centres | Gap ÷ badge |
| --- | --- | --- | --- |
| Full plan | 36px | 27.4px | 0.76 |
| Focused, default `1` | 36px | 36.1px | 1.00 |
| Focused, `auto` | 47.4px | 36.1px | 0.76 |
| Focused, `2` | 72px | 36.1px | 0.50 |

The same 420px card, unfocused and then focused both ways:

![Full plan, focused with the default, and focused with auto](img/zoomed-badge-size.png)

`auto` is a third larger and crowds exactly as the full plan did; `2` is twice the size
and crowds half again as much. Use `auto` when you zoom to read a device, the default
`1` when you zoom to separate devices that sit on top of each other, and a fixed
multiplier when a wall tablet is read from across the room and you want to say precisely
how big.

## Zoom buttons and dragging

Zooming to a room frames that room. To zoom anywhere, by as much as you like, and move
around the plan while zoomed, turn on `zoomControls` (**Zoom buttons and dragging** in the
editor, beside the room arrows):

```yaml
zoomControls: true
```

- **+ / −** in the bottom-right corner zoom in steps of 1.5× about the middle of what is
  on screen, up to 10×, and the plan stays at that level until you change it. With a room
  zoomed, they step on from the room's framing. Stepping back down to 1× is the whole plan.
- **Drag** the zoomed plan to move around it: click and drag with a mouse, or drag with
  one finger. It stops at the plan's edge. A press that moves less than a few pixels is
  still a tap, hold or double-tap on whatever is under it; one that moves further only
  pans.
- **Ctrl+wheel** zooms about the cursor (so does a trackpad pinch on a desktop browser).
  A plain wheel keeps scrolling the dashboard.
- **Escape** (with the plan focused) and the zoom-out button return to the whole plan,
  pan included. Tapping another room, the room arrows and changing floor start from that
  room's own framing.

On a touch screen the card only claims a one-finger drag while it is zoomed in. At the
whole plan a finger on the card scrolls the dashboard exactly as before. Badges follow
`zoomedOverlayScale` just as they do for a zoomed room.

## Navigating the 3D view

The 3D view has no room to spare: the plan is small, and what you want to look at is
often in a corner or on the far side. Turn on `navigation3d` to use it like a 3D
viewer:

```yaml
view: 3d
navigation3d: true
```

- **Drag with the left mouse button, or with one finger, to turn the house** around its
  centre. A drag across the plan is one full turn, and it works at any zoom, from the
  whole plan.
- **Right-drag**, or **two fingers moving together**, moves the picture while zoomed;
  the right button opens no menu here.
- **The mouse wheel** zooms about the cursor, with no key to hold. **Two fingers** pinch
  to zoom about the point between them, and move the picture at the same time.
- **+ / −** appear too, and **Escape** returns to the whole plan at the angle it is
  configured with. A press that does not move is still a tap: a room opens, a device
  toggles.

The house turns all the way round, and its frame is sized for every angle, so the scale
stays steady while it turns. Moving stops where the zoomed plan's move has always
stopped: at the plan's own edge. The picture is never pushed far enough to leave a band
of empty card, and at 1× that limit is zero — the whole plan already fills the frame —
so the picture can be moved from the first zoom step, not before.

The camera still looks at the house from one fixed isometric elevation: a drag turns it
around, not up and down. A tilt would need a new renderer, not a gesture.

Two limits, both deliberate:

- **The plan claims the sideways part of a touch gesture.** It asks the browser for
  `touch-action: pan-y`: a swipe up or down on the plan still scrolls the dashboard, a
  swipe across it turns the house, and two fingers pinch or move. A browser decides what
  a gesture means when the finger lands, so a diagonal swipe belongs to the page — and
  that is why this is an option and not a default.
- **It does nothing in the 2D view**, which reads at 1× and keeps the dashboard's own
  scrolling.

On the phone apps, keep *Pinch to zoom* in the app's own settings **off** (the default):
when it is on, the app zooms the whole page and the card may never see the gesture.

## Styling hooks (card-mod)

Every rendered element carries its config `id` as `data-id`, plus a type class, so
[card-mod](https://github.com/thomasloven/lovelace-card-mod) and any other CSS can target
it by something stable.

| Element | Class | Attributes |
| --- | --- | --- |
| Area (fill) | `fp-area` | `data-id`, `data-entity` |
| Dead space | `fp-dead-space` (hatch lines: `fp-dead-space-line`) | — |
| Area (outline) | `fp-area-border` | `data-id`, `data-entity` |
| Furniture | `fp-furniture`, `fp-furniture-<type>` | `data-id`, `data-entity` |
| Door / window / skylight / passage | `fp-opening`, `fp-opening-door` \| `fp-opening-window` \| `fp-opening-skylight` \| `fp-opening-passage` | `data-id`, `data-entity` |
| Wall | `wall`, `fp-wall` | `data-id` |
| Device | `item`, `fp-item` (plus `offline` while its entity has dropped out) | `data-id`, `data-entity`, `data-kind` |
| Text | `text`, `fp-text` | `data-id` |
| Room name | `area-label` | — |
| Tracker | `tracker`, `fp-tracker` | `data-id` |

Ids come from the editor (`area_a5r5nwl`, `furn_3j66s50`, …) and are stable across edits.

The stage carries the plan-wide modes as classes too — `press-scale` … `press-none`, and
`offline-dim` / `offline-strike` / `offline-none` — so a rule can be scoped to one of
them. The offline mark's own colour is `--fp-offline-mark` (see
[Offline devices](behavior.md#offline-devices)).

A dead space has no `data-id`, and cannot: it's derived from the walls rather than placed,
so there's nothing for an id to be stable against. Style them as a group —
`.fp-dead-space { fill-opacity: 0.7; }` for a heavier hatch, `.fp-dead-space-line
{ stroke: #c62828; }` to color the lines.

An area is **two** elements answering the same `data-id`: the fill, under the walls, and
the outline, over them. Scope `fill` rules to `.fp-area` — the outline is drawn
`fill="none"`, so an unscoped rule floods it solid:

```css
[data-id="area_hall"]          { fill: #62f202; }  /* also floods the outline */
.fp-area[data-id="area_hall"]  { fill: #62f202; }  /* the fill, as intended */
.fp-area-border[data-id="area_hall"] { stroke-dasharray: 6 4; }
```

Non-`fill` properties — `opacity`, `filter`, `stroke` — are usually fine on both, which is
why the `data-entity` example below is left unscoped.

```yaml
type: custom:home-plan-card
card_mod:
  style: |
    /* One specific room */
    .fp-area[data-id="area_a5r5nwl"] { fill: #62f202; fill-opacity: 0.35; }
    /* Every sofa on the plan */
    .fp-furniture-sofa { opacity: 0.5; }
    /* The element bound to one entity, whatever kind it is */
    [data-entity="light.kitchen"] { filter: drop-shadow(0 0 6px gold); }
```

CSS wins over SVG presentation attributes, so `fill` and `fill-opacity` set this way
override what the card draws.

Note that colouring a room from a sensor needs no CSS — areas take `entity`, `stateColor`,
`activeColor` and `activeOpacity` natively (see [Area](configuration.md#area)) — and restyling the whole
plan doesn't either: the `--fp-skin-*` tokens in [Skins](appearance.md#skins) are the supported way to
build a look of your own. These hooks are a *styling* surface, not an API: class names are
stable, but the SVG inside an element may change between releases, so target the element
rather than its internals.
