## Layers panel

The **Layers**  tab in the editor organizes the elements of the active floor into thematic groups and element categories, making complex floor plans easier to navigate, manage, and work with. This organization is based on the elements present on the floor, without modifying the underlying floor-plan structure. Empty categories are automatically hidden.

The groups and their layers are:

- **Structure:** Walls, Openings (Doors, Windows, Passages, Skylight), Roofs and Areas.
- **Devices:** a layer for each device kind present, such as Light, Switch, Sensor,
  Binary Sensor, Climate, Cover, Media Player, Fan, Camera, Lock, Humidifier, Vacuum
  or Generic.
- **Elements:** Furniture and Trackers.
- **Annotations:** Labels / Text and Info panels.

Each layer shows its element count and has two controls:

- **Eye:** hide or show that layer. Hiding temporarily removes its elements from the
  editor canvas; showing it restores them. The elements stay in the project. Group
  eye controls apply to all layers in that group.
- **Lock:** prevent or allow selection of that layer's elements on the canvas. Locked
  elements remain visible. Group lock controls apply to all layers in that group.

When a group has a mixture of visible and hidden, or locked and unlocked, child layers,
its control shows a mixed state. Clicking it applies one consistent state to every
child layer.

## Understanding Layer and Element Locking

Layer Lock and Element Lock serve different purposes.

- **Layer Lock** completely prevents elements in a layer from being selected or manipulated on the canvas
- **Element Lock**, available through the padlock in the **Selection** inspector, keeps an element selectable and its properties editable while preventing it from being moved.

Use Layer Lock to temporarily exclude an entire category from canvas interaction, or Element Lock to keep an individual element in place while continuing to edit its properties.

## Layers Example

The following example illustrates how the **Layers** panel organizes floor-plan elements into thematic groups and layers. It also demonstrates how individual layers can be shown or hidden and locked or unlocked, allowing you to control canvas visibility and interaction without modifying the underlying floor-plan elements.

![Layer Panel Example](img/editor-workspace-layers.png)

## Layer Properties Storage

Layer visibility and lock preferences are persisted with the project under `editor.layers`. Settings are organized by floor ID and stable layer category IDs, ensuring that preferences remain associated with the correct layers.

For device layers, the category ID includes the device kind, using the `device:` prefix (e.g., `device:light`). This allows each device category to maintain its own visibility and lock preferences independently.

```yaml
editor:
  layers:
    floor_main:
      walls:
        locked: true
        visible: false
      areas:
        locked: true
        visible: false
      openings:
        visible: false
        locked: true
      device:sensor:
        locked: true
        visible: false
      device:light:
        locked: true
        visible: false
      furniture:
        locked: true
        visible: false
      labels:
        locked: true
        visible: false
```

`locked: true` prevents selection; `visible: false` hides the layer in the editor. An
unspecified setting means visible and unlocked. Group controls save their resulting
states to the child layers, and the group's mixed state is derived from those layers.
Projects without an `editor.layers` section continue to use the visible and unlocked
defaults. These preferences affect only the editor workspace: they do not change floor
elements or how the dashboard card renders them.