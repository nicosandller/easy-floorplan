# Behaviour from entities

What elements *do* once a Home Assistant entity is bound to them.

Back to the [README](../README.md).

## Dead spaces

A **dead space** is a space the walls close off completely that no door and no window opens
onto: the void behind a boxed-in stairwell, a service shaft, the pocket left over between
two rooms. You cannot get into it, and a plan that draws it like a room is telling you
something untrue about the house. Floor plans conventionally hatch these, and that is what
**`showDeadSpaces: true`** does.

```yaml
type: custom:easy-floorplan-card
showDeadSpaces: true
```

There is nothing to draw and nothing stored. The regions are worked out from the walls and
openings themselves on every render, so they are never out of date:

- close the last wall of a shaft and it hatches itself;
- drop a door or a window anywhere on its boundary and the hatching goes away;
- move a wall and the hatching moves with it.

Toggle it in the editor under **Project → Mark dead spaces**. The editor draws it on the
canvas too, live as you draw — which is the quickest way to check the card agrees with you
about what is actually sealed.

**Why it is off by default.** Marking a doorway by simply leaving a gap in the wall, rather
than placing a door symbol in it, makes a perfectly good plan — and read literally, it is
also a house with no way in. Turning this on for everyone would hatch such a plan end to
end. Whether your walls tell the whole story is your call, so it is yours to switch on.

Two things worth knowing about how the regions are found:

- **A gap in the walls is not a dead space.** Only genuinely closed rings of wall are
  candidates at all, so a room you left open on purpose is never hatched — the feature can
  only ever be wrong in the quiet direction.
- **Walls have to actually meet.** Corners that merely come close do not close a ring. The
  editor's endpoint snapping already makes room corners exact; if a region you expected to
  hatch does not, a corner that missed by a unit or two is the first thing to check.

Anything below a single grid cell in area is ignored, so a sliver where two walls cross
does not leave a smudge on the plan.

## Doors on locks

A door with a smart lock and no contact sensor already knows whether it is shut. Bind the
lock and it drives the door (issue #176):

```yaml
openings:
  - { id: front, type: door, 'x': 300, 'y': 100, length: 90, angle: 0, entity: lock.front_door }
```

`unlocked` draws the door open, `locked` draws it shut. The in-between states follow the
lock domain's own reading, the same table the device badges use: `unlocking` and a latch
`open` / `opening` count as open, and `locking` is on its way to shut and draws shut.
`invert` flips all of those, for a lock wired the other way round.

**`jammed` is not one of those readings.** A lock that tried to move and could not has a
bolt that is neither thrown nor withdrawn, so it is the same "we don't know" as an
`unavailable` or `unknown` entity: the door draws shut, and `invert` does not get to turn
that into a door standing open.

A lock publishes no position, so the door is fully open or fully shut, never partway.

**A tap on a lock-driven door opens its dialog; it never turns the lock.** That is the
same rule that keeps a tap off a shutter motor: unlocking a front door by brushing the
plan is the worst version of an accidental hardware move. `tap_action: { action: toggle }`
opts in, explicitly.

## Actions on rooms

Rooms answer gestures (issue #181) — tap the floor of a room to run a scene, toggle its
lights, or open a dashboard for it:

```yaml
areas:
  - id: kitchen
    points: [ … ]
    entity: light.kitchen_lights
    hold_action: { action: toggle }
```

**Tap already does something**: it zooms the plan to that room, and has since zooming
existed. So `tap_action` *replaces* the zoom rather than joining it, and leaving it unset
keeps the zoom exactly as it was — every plan drawn before this behaves identically.

That gives three arrangements:

| You want | Set |
| --- | --- |
| Zoom, and an action | the action on `hold_action` or `double_tap_action` |
| An action instead of the zoom | `tap_action` |
| Neither | `tap_action: { action: none }` |

An action's own `entity` wins; without one it falls back to the area's `entity`, so the
example above toggles `light.kitchen_lights` without naming it twice. With no entity
anywhere, only the actions that need none — `navigate`, `url`, `call-service` — do
anything.

A room with an action bound announces itself as a button and takes a tab stop; a room that
only zooms does not, exactly as before.

## Actions on furniture

Furniture used to have exactly one thing it could do when clicked: change floor. A room
has had tap, hold and double-tap actions since issue #181, and a piece of furniture is
just as reasonable a thing to press — a cabinet that opens its contact sensor's history, a
TV that toggles the lamp beside it.

```yaml
furniture:
  - id: tv
    type: tv
    entity: media_player.living
    tap_action: { action: toggle }
    hold_action: { action: more-info }
```

![The editor's Behavior group for a staircase: Go to floor, then Tap, Hold and Double-tap action](img/furniture-actions.png)

Actions live on a small, visible icon at the centre of the furniture. Its surface
passes taps through to the Area underneath, whether or not the piece has an action.
This works in both 2D and 3D; the editor still lets you select and move the drawing.
Only furniture with a runnable action or a floor destination gets an icon.

The icon shows a tap, hold or double-tap symbol according to the first gesture it
supports, or an up/down staircase for floor navigation. Its tooltip lists all
available gestures and names the entity or destination. The visible circle is its
whole touch target. It is sized like a device badge: 34 screen pixels across under
`overlayScale: fixed`, or 34 canvas units under `overlayScale: plan`, so it shrinks
with the drawing on a narrow card. Room zoom does not enlarge it. It stays upright
when the plan is rotated and sits on the raised furniture surface in 3D.

### Hiding the icon

On a plan where many pieces carry an action, the icons can crowd it (issue #362). Set
`showIcon: false` on a piece, or turn off **Action icon** under its **Behavior**, to
drop the circle. The drawing itself then takes the piece's gestures, as furniture did
before the icon existed: tapping it runs the action or changes floor, and only the room
around it focuses the Area. Name, tooltip and keyboard tap carry over unchanged.

```yaml
furniture:
  - { id: plant1, type: plant, 'x': 300, 'y': 220, w: 40, h: 40,
      entity: sensor.plant_moisture, tap_action: { action: more-info }, showIcon: false }
```

`goToFloor` is to a piece what the zoom is to a room: the thing tapping its icon does
when nothing else is configured. So the two compose rather than competing —

- **`goToFloor` alone** keeps changing floor on tap, exactly as before.
- **a `tap_action`** replaces the floor change. Its tooltip stops promising a floor it will
  no longer go to.
- **`goToFloor` plus a hold or double-tap action** keeps both: tap still moves you, hold
  does the other thing.
- **`tap_action: { action: none }`** is how you say "this staircase should not move me" —
  `none` is a configured action, not an absent one.

An action that names no `entity` falls back to the piece's own, so binding a cabinet's
contact sensor once is enough for `more-info` to know what to show. A piece with neither a
floor to go to nor any action stays inert: no button role, no tab stop, nothing that
announces itself and then does nothing.

"Any action" means one that could actually run, not merely one that is written down. A
`more-info` with no entity to show, a `navigate` with no path, a `call-service` with no
service and anything set to `none` all count as nothing to do: the piece stays inert, and
its hold and double-tap timers are never armed — otherwise every tap would wait out a hold
that was never going to fire. A staircase whose `goToFloor` is switched off by a
`tap_action` that cannot run is inert too; an unusable tap is still a configured one, so it
suppresses the floor change the same way `none` does.

An icon with a **tap** action or floor destination is a keyboard-focusable button;
Enter and Space activate that tap even when hold and double-tap are also configured.
A hold-only or double-tap-only icon is named and describes its available gestures,
but has no button role or tab stop. Those gestures remain pointer-only, as on items
and rooms. Tapping the furniture surface outside either icon still reaches the Area.

The icon's accessible label names its floor destination or the entity the action
targets. Where there is no floor destination, the card names it
after the entity the gesture will act on — the action's own `entity` where it names one —
using its name as Home Assistant shows it, or the entity id. Only `toggle` and `more-info` act on an entity,
so a `navigate` or a `url` supplies no name; the piece's own `entity` answers instead,
since that is what the drawing is bound to. Failing both, the symbol the piece is drawn as,
by the name its definition carries rather than its id — `cornerShowerCurved` is announced as
"curved corner shower", and a symbol your own config defines brings its own name with it.
When gestures target different entities the tap wins, then the hold, then the double-tap,
and a gesture that could not run never supplies the name.

## Actions in YAML from the editor

Some actions exist only in YAML — popup-card's `fire-dom-event`, for instance, carries
keys HA's action dropdowns cannot show. In the editor, **Behavior → Show code editor**
swaps the tap, hold and double-tap dropdowns for a YAML editor holding just those three
actions, for the one device, opening, room or piece of furniture you have selected. There
is no need to open the whole card's YAML:

```yaml
tap_action:
  action: fire-dom-event
  browser_mod:
    service: browser_mod.popup
    data: { title: Kitchen }
```

Any other key is refused with a message under the editor rather than half-applied.
Deleting an action's lines clears it. **Show visual editor** switches back.

## Stairs that change floor

A staircase already draws an arrow saying which way it goes. `goToFloor` makes that a
promise the card keeps (issue #121):

```yaml
floors:
  - id: ground
    name: Ground floor
    furniture:
      - { id: stairs_up, type: stairs, 'x': 640, 'y': 300, w: 80, h: 140, goToFloor: up }
  - id: upstairs
    name: Upstairs
    furniture:
      - { id: stairs_down, type: stairs, 'x': 640, 'y': 300, w: 80, h: 140, goToFloor: down }
```

Tap the stairs' up/down icon to change floor; the stair surface itself passes taps
to the room. `up` is the next entry in `floors`, `down` the previous — the list is
read bottom-to-top — and the icon's tooltip and accessible label name its destination.

The **Go to floor** selector also offers direct destinations (issue #327):

| Setting | Destination |
| --- | --- |
| `top` | Last entry in `floors` |
| `bottom` | First entry in `floors` |
| `main` | The configured `defaultFloor`, or the first floor when that id is unset or missing |
| `{ floor: upstairs }` | The floor whose `id` is `upstairs` |

![The Go to floor selector expanded to show relative, top, bottom, main and named floor destinations](img/floor-navigation-editor.jpg)

The standalone editor's native fallback selector is expanded here to show every option.

The editor lists each floor by name and id. A specific destination follows the id,
so renaming or reordering floors keeps the link intact. An explicit object also
allows a floor id such as `up` or `main` without confusing it with a navigation option.
For example, an elevator on the ground floor can skip directly to the loft:

```yaml
goToFloor: { floor: loft }
```

![Before and after tapping the staircase icon: the card jumps directly from Ground to Loft](img/floor-navigation-jump.jpg)

Selecting **Main floor** uses the floor marked **Default** in the editor's floor
menu; it does not use the last-viewed floor remembered by the card. Links to the
current floor or a deleted floor have no navigation icon. A missing specific
destination stays visible in the editor as **Missing floor** so it can be repaired.
Configured tap actions still replace floor navigation, while hold and double-tap
actions can be used alongside it.

**At the end of the list it leads nowhere, and stops being a button.** An `up` staircase
on the top floor still draws as a staircase; without another runnable action, it has
no icon or tab stop and its surface passes taps to the room. It does not
wrap either: the loft is not above the cellar.

The option is on **furniture generally**, not just the built-in `stairs` symbol — a plan
can [draw its own](configuration.md#drawing-your-own) staircase, and a rule keyed on one symbol id would
leave those out. It sits under **Behavior** in the furniture panel.

This does not replace the floor switcher — by default in the plan's top-right corner, or
[wherever you put it](appearance.md#where-the-floor-switcher-sits); the stairs are a second
way up. Set `floors` and you get both.

## Colors for on and off

A device badge has always been able to say what colour it is when it is **on**,
and nothing at all about when it is **off** — every off device is the same
neutral badge. Same for an opening: a closed door is a line the same colour as
the wall it sits in. Which is exactly backwards when the thing you need to
notice is the door that is *shut*, or the valve that is *closed*.

![The same plan twice: on the left every shut device is a neutral badge and every
closed sash is a line the colour of the wall; on the right they are red](img/inactive-color.png)

`inactiveColor` is the counterpart to `activeColor`, on both:

```yaml
items:
  - id: garage
    entity: cover.garage_door
    activeColor: "#2e7d32"    # open — fine
    inactiveColor: "#c62828"  # closed — look at me

openings:
  - id: front
    type: door
    entity: binary_sensor.front_door
    activeColor: "#2e7d32"
    inactiveColor: "#c62828"
```

### Why not just a state rule

A `stateColor` rule can already paint a badge, and for a plain switch
`{ state: "off", color: "#c62828" }` does the same job. The catch is that it
requires knowing the word. A lock says `locked`, a cover says `closed`, a vacuum
says `docked` — a rule written for one is silently wrong on the next, and the
symptom is a badge that simply never changes colour.

`inactiveColor` is resolved through the same domain table that decides whether a
device is drawn as "on" at all, so it means off for every domain at once.

Rules still win over it, exactly as they win over `activeColor`: a threshold or
an exact state is the more specific statement about what this element should
look like right now.

### What it does not touch

- **The jambs and frame of an opening.** Only the leaf, the sash and the swing
  arc move — recolouring the frame would turn the symbol from a hole in a wall
  into a coloured shape.
- **Furniture and areas.** Both already have a static `color`, which *is* their
  off colour: `activeColor` paints over it while the entity is on, and it shows
  through the rest of the time.
- **An entity that has dropped out.** `unavailable`, `unknown`, or an entity id
  Home Assistant does not answer to falls back to the resting badge and the wall
  colour, exactly as it did before this option existed. It is not active either,
  so without that it would wear the same emphatic "shut" as a device that really
  is — and under `offlineStyle: none`, which draws no fading, the two would be
  the same picture. See [Offline devices](#offline-devices).

An element with **no entity bound at all** is a different thing and does paint:
there is nothing about a hand-drawn shut window that could be wrong.

For an opening the question asked is whether it is *drawn shut*, not whether its
sensor is quiet. The two agree for anything with a contact on it, and come apart
without one: a swing door with no sensor is drawn **open** by the usual
floor-plan convention, so it keeps the wall colour, while an unbound window
renders shut and wears the closed one. Each leaf of a double is asked
separately, so a pair with one sash open and one shut shows both colours.

The editor's canvas follows the same rule. A preview that disagrees with the
card is worse than no preview, because the plan gets tuned against a picture the
dashboard will not draw.

## Offline devices

An entity that has dropped out no longer looks like one that is simply switched off.

```yaml
type: custom:easy-floorplan-card
offlineStyle: dim      # dim (default) | strike | none
```

A device counts as **offline** when its entity reads `unavailable` or `unknown`, or when
the entity id is not in Home Assistant at all — renamed, deleted, or from an integration
that failed to load. A device with no entity bound is not offline: those are plain
markers, and there is nothing about them to be wrong.

| `offlineStyle` | What it draws |
| --- | --- |
| `dim` *(default)* | The badge, its icon and its label fade back. |
| `strike` | The same fade, with a diagonal through the badge. Reads from further away. |
| `none` | The pre-#162 behaviour — an offline device looks like any other. |

The default is `dim`, and that **is** a change on upgrade: until now a dead bulb and a
bulb someone turned off were the same picture, and the plan gave that answer confidently.
`none` keeps it for anyone who wants it. Set it in the editor under **Project → Offline
devices**.

The mark's colour is `--fp-offline-mark`, falling back to the theme's `--error-color`, so
card-mod can recolour it without touching anything else. A device drawn as a bare ripple,
or as a label with no badge, has nothing to cross out and takes the fade alone.

## Visibility

Four settings keep something off the card, each for a different reason:

| You want to | Set | In the editor | On |
| --- | --- | --- | --- |
| Hide a device while its entity is off or idle | `hideWhenInactive` | **Only when active** | Devices |
| Keep a device off the full plan until its room is zoomed into | [`showOnlyWhenZoomed`](#devices-that-only-appear-up-close) | **Only show when zoomed into its room** | Devices |
| Show something only for some users, screens, times, places or states | [`visibility`](#visibility-conditions) | **Visibility** tab | Furniture and devices |
| Hide a device, its badge or its state text by a state or threshold, of its own entity or another | [`enableHideByEntity` and the `hide…` keys](#advanced-hiding-logic) | **Hide by condition** options | Devices |

On a device they add up: it is on the card only when none of them hides it. The one
exception is whole-device advanced hiding, which takes the place of `hideWhenInactive`,
so with both set only the advanced rule counts. The editor still draws a hidden device or
piece of furniture, faded, so it stays selectable.

### Devices that only appear up close

A busy plan cannot show every minor sensor at full zoom and stay readable. `showOnlyWhenZoomed`
keeps a device off the overview and brings it back when its room is zoomed into (issue #222):

```yaml
items:
  - id: bath_humidity
    entity: sensor.bathroom_humidity
    kind: sensor
    'x': 300
    'y': 250
    showOnlyWhenZoomed: true
```

Which room a device belongs to is answered from the plan itself: the area polygon it is drawn
inside. Nothing to keep in step — move the device or redraw the room and the answer follows.

For a device that belongs to a room without sitting inside it — a doorbell out on the porch, a
thermostat in the hall — name the room with `plan_area`, by its `id` or its `name`:

```yaml
  - id: doorbell
    entity: binary_sensor.doorbell
    'x': 960
    'y': 560
    showOnlyWhenZoomed: true
    plan_area: porch
```

`plan_area` wins over where the device is drawn, so it also corrects a device that sits in the wrong
polygon.

Two things worth knowing before you use it:

- A device with the flag and **no room to be in** — no `plan_area`, and inside no polygon — never
  appears on the card. The editor still draws it, so it stays selectable and fixable; the card
  is simply doing what it was asked.
- The way in is the room tap, so a room whose `tap_action` [replaces the zoom](#actions-on-rooms)
  has no way to reveal its devices. Put that action on `hold_action` instead.

The editor migrates legacy device `area` values to `plan_area` on save. If both keys exist, `plan_area` takes precedence. Home Assistant area targets in actions and visibility conditions stay unchanged.

### Visibility conditions

<a name="conditional-furniture-visibility"></a><a name="conditional-device-visibility"></a>
Furniture and devices take Home Assistant's native dashboard card `visibility` conditions
(issues #310 and #407). When the conditions are unmet, the element vanishes from both the
2D and the 3D view. A piece of furniture also clears its light glow masks and drops
hit-testing, so clicks pass through to the floor or room below. A device's glow and light
strip are not affected, the same as with [advanced hiding](#advanced-hiding-logic).

Parked cars, office chairs and seasonal outdoor settings are typical furniture:

```yaml
furniture:
  - id: garage_car
    type: car
    'x': 420
    'y': 180
    w: 90
    h: 180
    visibility:
      - condition: state
        entity: device_tracker.car
        state: home
```

A phone-only simplification for a device, for example:

```yaml
items:
  - id: hall_motion
    entity: binary_sensor.hall_motion
    x: 320
    'y': 140
    visibility:
      - condition: screen
        media_query: "(min-width: 768px)"
```

#### Supported conditions

Both follow Home Assistant's native dashboard card visibility schema:
- **`condition: state`**: matches entity state or attribute against `state` or `state_not` (single string or array of values). Requires an explicit `entity` or `entity_id`.
- **`condition: numeric_state`**: compares numerical values against `above` and/or `below` thresholds (with optional helper thresholds). Requires an explicit `entity` or `entity_id`.
- **`condition: screen`**: evaluates responsive CSS `media_query` expressions.
- **`condition: user`**: checks if the current user ID is contained within `users`.
- **`condition: time`**: evaluates time windows (`after`, `before` with midnight crossing support) and optional `weekdays` in server or local timezone.
- **`condition: location`**: checks if the logged-in user's person is in target zones (`locations` / `target.entity_id`) or `away` (with outage fail-open protection).
- **Logical groups**: nest complex logic using `and`, `or`, and `not` condition lists.

Unsupported condition types (such as automation-only conditions) and conditions with a missing or empty entity fail closed (hidden).

#### Fail-open outage protection

If a referenced entity becomes `unavailable`, `unknown`, or is missing during a Home Assistant restart or integration reconnect, conditions fail open (the element remains visible), unless the rule explicitly tested for `unavailable` or `unknown`.

#### Visual editor integration

In the visual editor, hidden furniture and devices are drawn faded rather than disappearing,
so they stay selectable, movable and editable. The **Visibility** tab shows a live status
(`Visible on floorplan`, `Hidden on floorplan`, or `Always visible`) above Home Assistant's
own condition builder. On a device, the older hide options sit above the builder.

### Advanced hiding logic

You can fine-tune when an item, its badge, or its state label is hidden. Instead of just hiding an element when its main entity is inactive, you can evaluate specific states, numeric thresholds, or even watch entirely different entities. 

This is available for the **whole item** (`hide...`), the **badge** (`hideBadge...`), and the **state text** (`hideState...`). 

| YAML Key | Type | Description |
| :--- | :--- | :--- |
| `enableHideByEntity` | `boolean` | Activates the advanced hide logic for the whole item. (Use `enableHideBadgeByEntity` / `enableHideStateByEntity` for specific parts). |
| `hideEntity` | `string` | The entity to evaluate. If omitted, the device's main `entity` is used. |
| `hideAttribute` | `string` | Evaluate a specific attribute (e.g., `current_temperature`) instead of the state. |
| `hideMode` | `string` | Set to `"state"` for text matching, or `"threshold"` for numeric comparisons. |
| `hideState` | `string` | The exact string to match (case-insensitive) when using `hideMode: "state"`. |
| `hideOperator` | `string` | The comparison operator (`<`, `<=`, `==`, `!=`, `>=`, `>`) used for thresholds or state matching. |
| `hideThreshold` | `number` | The numeric value to compare against when using `hideMode: "threshold"`. |
| `hideInvert` | `boolean` | If `true`, inverts the final result of the condition. |

The badge and state-text variants take the same eight keys with a `hideBadge` /
`hideState` prefix — `enableHideBadgeByEntity`, `hideBadgeEntity`, `hideBadgeAttribute`,
`hideBadgeMode`, `hideBadgeMatch`, `hideBadgeOperator`, `hideBadgeThreshold`,
`hideBadgeInvert`, and likewise for `hideState...`. (The whole-item key is `hideState`;
the state-text one is `hideStateMatch`.)

**Example:** Hide a badge if the temperature of another sensor drops below 20:
```yaml
enableHideBadgeByEntity: true
hideBadgeEntity: sensor.room_temperature
hideBadgeMode: threshold
hideBadgeOperator: "<"
hideBadgeThreshold: 20
```

**When the sensor doesn't answer.** A condition that can't be evaluated never hides —
a device that vanishes is the one thing you can't debug from the plan. A missing value,
a missing threshold, or a sensor gone `unavailable` under a numeric threshold all leave
the item on screen, and `hideInvert` doesn't flip that. The exception is an outage you
asked for by name: `hideMode: state` with `hideState: unavailable` does hide, so
"hide the badge while this sensor is dead" works as written.
