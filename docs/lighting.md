# Lighting

How the plan lights itself — from your own lights, and from the sun outside.

For individual lamps, see [Cast light](configuration.md#cast-light).

Back to the [README](../README.md).

## Follow the sun

Set **`sunDimming: true`** and the plan dims through dusk and brightens through dawn.

<img width="441" height="301" alt="Floorplan in daylight" src="https://github.com/user-attachments/assets/f3dbfc88-9d06-4f44-81dc-bf499cbd9bd3" />
<img width="444" height="313" alt="Floorplan at night with lit rooms" src="https://github.com/user-attachments/assets/1590b710-d88f-4a34-986b-b08640a45f4c" />

```yaml
type: custom:easy-floorplan-card
sunDimming: true
sunBrightnessMin: 0.45   # brightness once the sun is fully down (default 0.45)
sunBrightnessMax: 1      # brightness in full daylight (default 1)
```

It reads **`sun.sun`'s `elevation`**, which HA computes continuously from your instance's
latitude, longitude and clock. Being a smooth signal there's nothing to interpolate, and
being server-side, a phone in another timezone sees the same picture. The ramp spans civil
twilight (−6° to +6°) and eases at both ends.

- **Device icons and labels are not dimmed** — they sit above the dimming layer, so a dark
  plan stays readable and lit rooms glow.
- **`sunBrightnessMin` defaults to 0.45, not 0** — a plan you can't read is worse than a
  dim one. Set it lower for a darker house.
- **It fails bright** — a missing or unreadable `sun.sun` leaves the plan at full
  brightness rather than stranded dark.

Toggle it in the editor under **Project → Follow the sun**; the brightness sliders appear
once it's on.

### Lit rooms hold back the night

A flat dim would darken a lit room as much as an empty one, leaving a lamp *less*
noticeable at night than at noon. Instead, **light withholds the dim**: any device with
**Cast light** on clears the darkness around itself, full at the centre and diffusing to
nothing at its `glowRadius` — the same shape and falloff as the pool it casts. Strength
follows brightness; a light that's off, unavailable, or has no Cast light clears nothing.
A [spot](configuration.md#spots) clears only its cone.

**Walls stop the clearing**, using the same visibility polygon that stops the pools, so a
lit room brightens itself and not the one next door. Walls are treated as solid along
their whole length — light reaches through no doorway, for the clearing or the pool.

## Sunlight

A floor plan is a section through a house, so it has no depth by construction. Letting the
sun in gives it some, from where depth actually comes from.

```yaml
sunlight: true    # light through the windows and open doors
north: 20         # north points 20° clockwise from the top of the canvas
sunBearing: 135   # the sun sits in the south-east; omit to follow the real one
```

**Sunlight** lets the light in through the openings. The sun is far enough away that its
rays arrive parallel, which makes this exact rather than an impression — a wall's shadow is
precisely that wall moved along the light, and the patch a window admits is precisely its
gap moved the same way. So:

- every **window** admits its whole gap, open or shut, because glass is transparent — and
  so does anything `glazed`, which is what a patio or French door is: drawn as a door
  because that is how it swings, but a wall of glass;
- anything **opaque** admits exactly as far as it is open, and no further: a door ajar
  throws a narrow patch, not the one it would throw standing wide open. Sliding styles
  count the gap they actually clear rather than the distance a leaf travels, so a
  converging pair reads the same here as it draws;
- a patch **fades out from its opening** over the distance the light actually travels
  before a wall stops it, so it is always faint by the time it ends, whatever size the
  room is. `sunReach` is the ceiling on that distance, not a fixed span. The falloff is
  an ellipse fitted to the patch — long along the light, narrow across it — so the tip
  rounds off and the flanks dim, instead of the light stopping at an edge;
  What ends a patch is that circle, not the edge of any shape: the beam's outline always
  extends past the point the light has faded to nothing, so you see the arc and never a
  straight cut across the room;
- while the plan follows the real sun, that reach **shortens as the sun climbs** — a patch
  is about as deep as the opening is tall over the tangent of the sun's angle, so a midday
  sun lays a short patch at your feet and an evening one rakes across the room. A pinned
  `sunBearing` states a picture rather than reading the sky, so it keeps the plain reach;
- **walls cast the shade behind them**, cutting the patches — and the part of a door that
  is still shut casts shade like the wall it stands in, while an open doorway casts none,
  the same rule the lamps already follow;
- **only the openings the sun shines on are sources.** Trace back along the light: if a
  wall stands between an opening and the sky, that opening is not letting the sun in. So
  the shaded façade stays dark, and an interior door is never a second sun. Light still
  travels *through* an interior doorway — the beam from the window upstream carries on,
  because that wall's shade has the same gap cut in it — it simply does not start there
  and widen to the doorway's own width (issues #177 / #178);
- a **shutter that is all the way down** stops the light whatever the glass says — that is
  what a shutter is for, and a window behind a closed one is as dark as a wall. That holds
  for a roller shutter bound as the window's **own** entity too (a `cover` with
  `device_class: shutter`, which the editor reads as `motion: roll`): it is a covering
  standing in for the glass, not the glass itself, so it admits light only as far as it is
  raised. A blind, shade or curtain defaults to `motion: slide` instead and is still read
  as the glass behind it;
- an opening with `sunlight: false` is **wall to the sun**: no patch of its own, and it
  stops a beam crossing it. That is the answer for a solid front door with no sensor bound
  — the plan draws such a door open, the light believes the drawing, and the corridor
  behind it filled with sunshine the door has never let in;
- everywhere the light never reaches is drawn a shade darker — turn `sunShade` off for the
  patches alone.

`sunBearing` says where the sun **is**; the light travels the opposite way. With the sun in
the south-west it comes in through the south-west windows and falls toward the north-east.

**North** is what makes the angle a statement about the *house*. Without it, "the sun is in
the south-east" would only mean "toward the bottom-left of the drawing", and the same house
traced at a different angle would be lit from the wrong side. Set it once and every bearing
turns with it.

**The sun's height** comes from the same entity while the plan follows it: `sun.sun`'s
`elevation` says whether there is any light at all. Below the horizon nothing is drawn — a
plan does not keep its beams all night — and over the first degrees above it the light
fades in, so sunrise and sunset are a ramp rather than a switch. An unreadable `sun.sun`
leaves the plan lit, never stuck in a night that never ends — and unaimed rather than
aimed wrongly: the bearing falls back to south-east instead of reading a missing azimuth
as due north.

Set `sunBearing` and **the light stays on**, at that angle, around the clock. Stating an
angle is a decision about the picture rather than a reading of the sky, so the elevation
stops applying with it: a plan that pins its sun and then goes dark every evening would be
half-following a sun it had already declined to follow.

**`sunBearing`** pins the light. Leave it out and the plan follows `sun.sun`'s azimuth, so
the light swings through the day — the better picture, but one that moves while you are
laying a plan out, and one with no sensible answer at night. It stacks with
[Follow the sun](lighting.md#follow-the-sun), which dims the whole plan after dark and has the last
word: there is nothing to let in at night.

### Sunlight on a section

A floor can be drawn as a vertical section instead of a plan: set its `sectionFacing` to
the compass bearing you look toward (issue #414). A plan's canvas is the ground, so only
the sun's bearing aims the light and its height shows up as how far a patch carries. A
section's canvas stands upright, so there the height *is* the angle: a noon sun comes
through the windows steeply, an evening one nearly level. The bearing decides which side
the light comes from — a sun on your right as you face the drawing lights the right-hand
windows — and a sun straight in front of you or behind you falls straight down the page.

Draw the floor slabs and the outside walls as walls and they stop the light just as they
do on a plan. Because the angle already carries the sun's height, `sunReach` is not
shortened as the sun climbs on a section. A pinned `sunBearing` keeps a 30° sun.

## Skylights

A wall is a line in plan, so the light through a hole in one is that gap swept
along the sun — it starts where the wall is, and you see the whole shaft. A
ceiling is not in the plan at all, so a roof window does something else:

```yaml
openings:
  - { id: velux, type: skylight, 'x': 450, 'y': 220, length: 100, width: 60, angle: 0,
      shutterEntity: cover.velux_blind }
skylightDrop: 0.55   # how far the patch slides before it lands (default)
```

Keep `skylightDrop` at card level, alongside `openings`. To adjust an individual
skylight, set its `ceilingHeight`. Quote the lowercase `'y'` key when hand-editing
coordinates; see [Writing coordinates in YAML](configuration.md#writing-coordinates-in-yaml).

**The patch is the skylight, moved.** Parallel light projects a horizontal
rectangle onto a horizontal floor unchanged — congruent, at every sun angle —
so a roof light lays a patch exactly its own size and shape, and the only
question it ever asks is *where*. That is why it needs no swept polygon and no
reach: four corners of arithmetic, and no approximation anywhere in it.

**Where is the ceiling height over the tangent of the sun's angle** — the same
`h/tan(e)` that says how deep a patch of window light is. `skylightDrop` states
it as a fraction of `sunReach`, and that is not a shortcut: the reach already
carries `1/tan(elevation)` (it is why patches shorten as the sun climbs), which
is exactly the factor the drop needs. So a midday sun drops the light almost
straight down the shaft, an evening one throws it right across the room, and
nothing in the skylight has to read the sky to do it. Per skylight,
`ceilingHeight` multiplies it — `2` for a stairwell, `0.6` for a low attic.

**A patch has an edge**, and this is where a skylight parts company with the
beams. A shaft of light through a window has no edge — it fades along its own
length, which is why its outline is always drawn past the point the light has
died and you never see a straight cut. A patch of sun on a floor is not a
shaft: being able to see that it is a *rectangle* is the whole of what makes it
read as a roof light rather than as a lamp someone left on. So it is drawn as
two shapes — the rectangle itself, lit evenly corner to corner, and the light
spilling past it, which is what keeps that outline from reading as a cut.

**It slides; it does not swing.** The patch keeps the skylight's own `angle` all
day, because a translation turns nothing. A roof light set square to the house
lays a patch square to the house at every hour.

**Only the walls downwind of it can shade it**, and this is the one rule that
had to be written specially rather than reused. A wall opening's light starts
*at* a wall, so every wall in the plan is fair game to shade it. A skylight's
starts at the ceiling — above every wall in the house — so a partition standing
between the roof light and the sun cannot block anything: at that partition the
ray was still outside, over the roof. Past the glass the ray is below ceiling
height and a full-height wall then blocks it completely, which makes the answer
downwind-or-nothing with no half-way case. (Given the plan's ordinary wall
shadows instead, a velux with a partition a couple of metres upwind lost its
patch entirely — the arrangement most real roof lights are in.)

**It is always a source.** The test that keeps a window on the shaded façade
from throwing sunshine into the garden asks which wall stands between it and
the sky; a skylight stands behind none of them, so it is never asked.

**And it is glass**, so what stops the light is the blind, not the sash — see
[The blind is the switch](appearance.md#the-blind-is-the-switch-not-the-sash).
A blind half down leaves half the patch — and leaves it **against the edge of
the glass that is still clear**, not in the middle. Nothing about a roof light
narrows from both sides: the blind comes down from the head edge and the sash
foreshortens toward that same edge, so what is open is always the strip at the
far one. A wall opening's shutter gets none of this, because the plan can only
draw it up or down. `glazed: false` makes it a roof hatch
instead, admitting light only as far as it is actually open.

Skins can restyle both through `--fp-skin-sunlight` and `--fp-skin-sunshade`.

## Moonlight

Once the sun is down, **`moonlight: true`** lets the moon in through the same openings:

```yaml
type: custom:easy-floorplan-card
sunlight: true
moonlight: true
sunDimming: true   # optional, but it is what makes the night dark enough to see it
```

It is the same light as [Sunlight](lighting.md#sunlight), through the same windows, doors,
shutters and skylights by the same rules, with three differences:

- **It comes from the moon.** Home Assistant has no entity for the moon's position (the
  `moon` integration only names the phase), so the card works it out from your instance's
  latitude and longitude and the clock. It is accurate to about half a degree, and during
  [replay](configuration.md#history-replay) it is the replayed moment's moon.
- **It is as bright as the moon is full.** A full moon high in a dark sky draws at 60% of
  the sun's strength, a thin crescent a trace of that, a new moon nothing. It climbs out of
  the horizon the way the sun's light does, and shortens as it rises the same way too. Set
  a [cloud entity](lighting.md#clouds) and cloud thins it as it thins the sun.
- **It holds the night back.** With [Follow the sun](lighting.md#follow-the-sun) on, a moonlit
  patch clears the dimming where it lands, as a lit lamp's pool does, so it reads as light
  on the floor rather than as a tint under the dark. It draws no shade of its own: the
  night already is one.

The moon takes over from the sun as dusk deepens: none while the sun is up, all of it once
the sun is 6° down, where Follow the sun reaches its night brightness. Sunrise hands the
light back the same way. An unreadable `sun.sun` shows no moon: the direct sun fails bright,
so an outage already looks like day.

It needs `sunlight` on and following the real sun. A pinned `sunBearing` keeps its light on
all night, so there is no night for the moon to light. Since nothing in Home Assistant
changes when the moon moves, the card redraws itself every four minutes while moonlight is
on (about a degree of the moon's travel).

Toggle it under **Project → Sunlight → Moonlight**, which appears while the light follows
the real sun. Skins can restyle its colour through `--fp-skin-moonlight`.

## Ambient daylight

Set **`ambientDaylight: true`** for soft room-aware daylight from the sky, independently
of the directional [Sunlight](lighting.md#sunlight) layer:

```yaml
type: custom:easy-floorplan-card
ambientDaylight: true
```

A north-facing window can therefore brighten its room even when no direct sun ray reaches
that wall. **Closed wall outlines** identify outside openings. The wash stops at solid
walls and can continue through open or glazed interior openings. Room labels and Area
boundaries do not cut the light, and a porch does not need an Area to receive it.
Room side walls participate; dividers and railings do not block light.

For plans without any closed wall outline, the original Area-based fallback remains:
an opening touching exactly one Area is a source, and the wash stays inside that Area
while also respecting any solid walls. In this fallback, complete Areas are still needed
to distinguish outside openings from interior ones.

The layer reuses the opening's existing travel, glazing and shutter state, including the
rule that a `motion: roll` window is the roller shutter across the glass rather than the
glass itself. `sunlight: false` on an opening remains the natural-light opt-out. Sky strength follows `sun.sun` elevation
through civil twilight (-6° to +6°), but never uses azimuth/bearing. Missing or unreadable
sun elevation fails dark until a valid HA state returns.

The switch is off by default and appears under **Project → Sunlight → Ambient daylight**,
beside the direct-sun rows it is independent of. V1 keeps
strength, spread, tint and blur as implementation defaults rather than exposing unstable
calibration knobs. See [Diffuse ambient daylight](ambient-daylight.md) for the geometry and
renderer contract.

## Rendered light layers

The sunlight, glows and spots above are drawn by the card: they suit a plan drawn as walls
and openings. A background **rendered from a 3D model** (Blender, SketchUp, an architect's
visualisation) already has walls, furniture and shadows in the picture, and painted glows
on top of it look stuck on. For that kind of plan, render the light itself as separate
pictures and let the card mix them live.

```yaml
floors:
  - id: ground
    image: /local/plan/base.jpg          # the house with every light off
    lightLayers:
      - { image: /local/plan/sky.jpg, sun: sky }
      - { image: /local/plan/sun_120.jpg, sun: 120 }
      - { image: /local/plan/sun_180.jpg, sun: 180 }
      - { image: /local/plan/sun_240.jpg, sun: 240 }
      - { image: /local/plan/kitchen.jpg, entity: light.kitchen_strip }
      - { image: /local/plan/garage.jpg, entity: light.garage, intensity: 1.3 }
```

| All lights off | A dimmed red lamp, the ceiling light and the pendants |
| --- | --- |
| ![The base render: the plan with every light off, at night.](img/light-layers-1-base.jpg) | ![Lamp layers added: a red floor lamp at half brightness, the ceiling light and kitchen pendants, each lighting only its own corner.](img/light-layers-2-lamps.jpg) |

| Afternoon sun | An overlay shown (the car is home) |
| --- | --- |
| ![Sun layers: the afternoon sun falling through the windows onto the floor.](img/light-layers-3-sun.jpg) | ![The same afternoon with the car overlay shown in the carport.](img/light-layers-4-overlay.jpg) |

Each layer holds **only light** — black wherever that light does not reach — and is the
same size and camera as `image`. The card adds it on top (`plus-lighter`), so the
renderer's shadows, bounce light and the way light stops at a wall all stay exactly right.

| Field | Meaning |
| --- | --- |
| `image` | URL of the light-only picture. |
| `entity` | The layer shows while this entity is `on`, scaled by its `brightness` and tinted by its `rgb_color` (normalised, so a dimmed red bulb is red and dim). Works for switches too (full strength). |
| `state` | With `entity`: show while the entity is in this state (or any of a list) instead of `on`, at `intensity`, e.g. moonlight with `entity: sun.sun`, `state: below_horizon`. |
| `range` | With a numeric `entity`: `[min, max]` — no light at or below `min`, full at `max`, linear between. For lamps that are not smart themselves but whose light a sensor sees, e.g. a room's lux sensor (feed it a template that reads 0 in daylight, since daylight is already the sun layers). |
| `tint` | `false` keeps an entity layer white whatever colour the bulb reports. |
| `sun` | A compass bearing (0 = north, 90 = east): a picture of the sun shining from there. The two pictures either side of the real sun share the weight, so the light slides from the morning picture to the afternoon one. `"sky"` is the diffuse daylight through the windows. |
| `sun: moon` | Moonlight: the picture of a full moon high up, scaled by the moon's real height, its phase (new moon: nothing), how dark it is (none until the sun is down) and the clouds, worked out from your instance's location exactly as [moonlight](#moonlight) does. |
| `intensity` | Multiplier, default 1. Above 1 brightens. |
| `flicker` | `true` lets the light pulse gently (opacity wandering between about 65 % and 100 %), like a TV changing scenes or a fire. Off with reduced motion. |

- A layer with **neither `entity` nor `sun`** is always on at its `intensity` — e.g. the
  garage light's picture at `intensity: 0.08` as a faint fill, so a windowless room is
  never pure black.
- Sun layers follow `sun.sun` (or a pinned `sunBearing`), fade with the sun's height like
  [sunlight](#sunlight) and thin with [clouds](#clouds). The sky layer fades with height
  only. Past the last picture (night side) the nearest one takes all the weight; the
  height has faded it out by then anyway.
- A layer weaker than 0.4% is not drawn at all.
- A layer gives either `entity` or `sun`: with both, the entity drives it and `sun` is
  ignored.
- The layers need `mix-blend-mode: plus-lighter`. In a browser without it (some older
  WebViews) they are skipped, so the plan shows its base `image` unlit rather than covered
  by black pictures; overlays still show, without their light.
- **Rendering them:** in Blender (Cycles), give each light its own *light group*, enable the
  light-group passes and write each `Combined_<group>` pass to its own file (denoise each
  one). Lights and sun lamps that are not in a group go to a `base` group: that render is
  your `image`. Store them as JPEG; light-only pictures are mostly black and compress to
  50–150 kB at 2000 px.

### Things that come and go: overlays

A car on the driveway, the garage door standing open: `overlays` draws a **cut-out** of
the object over the plan while an entity says it is there.

```yaml
    overlays:
      - image: /local/plan/car_explorer.png     # PNG with alpha, same framing as the floor image
        entity: person.ford_explorer
        state: home                             # default "on"; a list means any of them
        lightLayers:                            # the same lights, rendered with the car in place
          - { image: /local/plan/cars_sun_180.jpg, sun: 180 }
          - { image: /local/plan/cars_sky.jpg, sun: sky }
          - { image: /local/plan/cars_porch.jpg, entity: light.front_door }
```

The cut-out is the object as the *base* render shows it; its own light layers are the same
lights rendered with the object in place, added on top and clipped to the cut-out's
alpha. So a car is lit by the morning sun and the porch lamp exactly like the driveway
around it, and when it leaves the plan shows the empty driveway from the floor's own
layers. Overlays draw over the floor's light layers, in the order given, and need no
entity (always shown) when you only want a fixed foreground piece. They **fade** in and out over 0.6 s (off with reduced motion; fading in needs a browser with `@starting-style`), and one that has just gone keeps its light until it has faded. An overlay that is not shown is not in the page at all, so its pictures are only downloaded once it first shows.

In Blender, render the light groups a second time with the objects in place (a render
border around them keeps it quick) and write an *Object Index* mask per object (ID Mask
node); multiply the base render by the mask into a PNG's alpha.

## Clouds

Point **`cloudCoverEntity`** at your weather and the light thins as the sky clouds over:

```yaml
type: custom:easy-floorplan-card
sunlight: true
ambientDaylight: true
cloudCoverEntity: weather.forecast_home
```

A `weather` entity is read from its `cloud_coverage` attribute; Met.no, the integration a
new Home Assistant sets up for you, reports it. Anything else is read from its state as a
percentage, for weather integrations that split their readings into sensors.

- **Direct sunlight's patches** go down to a quarter of themselves at full cover, and so
  does [moonlight](lighting.md#moonlight). Not to nothing, although thick overcast does
  hide the sun: a cover reading cannot tell that overcast from a veil of high cirrus, which
  the sun still throws a patch through.
- **The shade stays.** Clouds hide the sun; they do not lift the shade it left. So an
  overcast plan reads evenly shaded with faint patches, darker and flatter than a sunny
  one, rather than brighter for having lost its shadows.
- **Ambient daylight** keeps most of itself, 70% at full cover. Clouds hide the sun, not
  the sky, and an overcast sky is roughly as bright as a clear one away from the sun. What
  makes a grey day read dim is the missing sun patches, and the direct layer already takes
  those away.
- Between clear and overcast the light scales linearly.
- **No reading dims nothing.** An unset, missing or unreadable entity leaves the light as
  it was before the card knew about the weather.
- A **pinned `sunBearing`** ignores the clouds, just as it ignores the sun's height: it
  states a picture rather than reading the sky. Ambient daylight never pins, so it keeps
  reading them.
- While ambient daylight or moonlight is on, the cloud entity joins `sun.sun` in the replay
  scope, so a replayed afternoon is dimmed by that afternoon's weather.

Set it in the editor under **Project → Sunlight → Clouds**, which appears once either
layer reads the real sky.
