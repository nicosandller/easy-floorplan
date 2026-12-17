## Layers Panel

The **Layers** tab in the editor organizes the elements of the active floor into thematic groups and element categories, making complex floor plans easier to navigate, manage, and work with. This organization is based on the elements present on the floor and does not modify the underlying floor-plan structure.

Only groups and layers containing elements on the active floor are displayed in the **Layers Panel**. Empty categories and layers are automatically hidden.

The groups and their layers are:

- **Structure:** Walls, Openings (Doors, Windows, Passages, Skylight), Roofs, and Areas.
- **Devices:** A layer for each device kind present, such as Light, Switch, Sensor, Binary Sensor, Climate, Cover, Media Player, Fan, Camera, Lock, Humidifier, Vacuum, or Generic.
- **Objects:** Furniture and Trackers.
- **Annotations:** Labels / Text and Info panels.

Each group acts as a container for its related layers, allowing visibility and locking to be controlled either individually or collectively at the group level.

## Layer Controls

Each layer displays its element count and provides two controls:

- **Eye (Visibility):** Shows or hides the layer's elements on the editor canvas. Showing a hidden layer restores its visibility. The hiding behavior (Opacity or Exclude) is determined by the settings in the **Options Panel**.
- **Lock:** Prevents or allows selection of the layer's elements on the canvas. Locked elements remain visible but cannot be selected.

**Group Overrides**

Group-level visibility and lock controls override the corresponding settings of all child layers within that group.

When a group override is active, the corresponding child-layer icons appear dimmed to indicate that their individual settings are overridden by the group.

Group overrides do not replace or reset the individual child-layer settings:

- Each child layer retains its own visibility and lock configuration.
- Users can still change a child layer's settings while a group override is active.
- Changes to a child layer's settings are retained but do not affect its effective state while the group override is active.
- When the group override is no longer active, the child layer's retained settings take effect again.

## Layer State Icons

The table below illustrates the visibility and lock icon states.

<table>
  <thead>
    <tr>
      <th align="left">Layer Property</th>
      <th align="center">Inactive</th>
      <th align="center">Active</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Visibility (Opacity)</td>
      <td align="center">
        <img src="./img/editor-layers/dark/icons/eye-off-outline.svg#gh-dark-mode-only" width="18" height="18" alt="">
        <img src="./img/editor-layers/light/icons/eye-off-outline.svg#gh-light-mode-only" width="18" height="18" alt="">
        Hidden
      </td>
      <td align="center">
        <img src="./img/editor-layers/dark/icons/eye.svg#gh-dark-mode-only" width="18" height="18" alt="">
        <img src="./img/editor-layers/light/icons/eye.svg#gh-light-mode-only" width="18" height="18" alt="">
        Visible
      </td>
    </tr>
    <tr>
      <td>Visibility (Exclude)</td>
      <td align="center">
        <img src="./img/editor-layers/dark/icons/eye-remove-outline.svg#gh-dark-mode-only" width="18" height="18" alt="">
        <img src="./img/editor-layers/light/icons/eye-remove-outline.svg#gh-light-mode-only" width="18" height="18" alt="">
        Excluded
      </td>
      <td align="center">
        <img src="./img/editor-layers/dark/icons/eye-plus.svg#gh-dark-mode-only" width="18" height="18" alt="">
        <img src="./img/editor-layers/light/icons/eye-plus.svg#gh-light-mode-only" width="18" height="18" alt="">
        Included
      </td>
    </tr>
    <tr>
      <td>Lock</td>
      <td align="center">
        <img src="./img/editor-layers/dark/icons/lock-open-variant-outline.svg#gh-dark-mode-only" width="18" height="18" alt="">
        <img src="./img/editor-layers/light/icons/lock-open-variant-outline.svg#gh-light-mode-only" width="18" height="18" alt="">
        Unlocked
      </td>
      <td align="center">
        <img src="./img/editor-layers/dark/icons/lock.svg#gh-dark-mode-only" width="18" height="18" alt="">
        <img src="./img/editor-layers/light/icons/lock.svg#gh-light-mode-only" width="18" height="18" alt="">
        Locked
      </td>
    </tr>
  </tbody>
</table>

## Options Panel

Each Layer Group provides two options that control how layer visibility is handled:

- **Opacity** – Determines the transparency applied to hidden layers while keeping their elements in the scene. The default value is **10%**, creating a ghosting effect that allows hidden items to remain partially visible.
- **Exclude** – Completely removes a hidden layer from rendering, including its contribution to scene effects such as light casting.

Opacity and Exclude can be configured independently for each layer group. This allows different visibility behavior for Structure, Devices, Objects, and Annotations.

The selected options are saved as part of the floor plan project and apply consistently to layer visibility across all floors.

## Understanding Layer and Element Locking

Layer Lock and Element Lock serve different purposes:

- **Layer Lock** prevents elements in a layer from being selected or manipulated on the canvas.
- **Element Lock**, available through the padlock in the **Selection** inspector, keeps an element selectable and its properties editable while preventing it from being moved.

Use Layer Lock to temporarily exclude an entire category from canvas interaction, or Element Lock to keep an individual element in place while continuing to edit its properties.

## Layers Example

The following screenshots illustrate how the **Layers** and **Options** panels organize floor-plan elements into thematic groups and layers. The example floor plan also demonstrates the available visibility and lock states, including combinations of individual layer settings and group overrides.

<img src="img/editor-layers/dark/editor-workspace-layers.png#gh-dark-mode-only" alt="Editor Workspace Layers" height="600"><img src="img/editor-layers/light/editor-workspace-layers.png#gh-light-mode-only" alt="Editor Workspace Layers" height="600">&nbsp;<img src="img/editor-layers/dark/editor-workspace-layers-options.png#gh-dark-mode-only" alt="Editor Workspace Layers Options" height="600"><img src="img/editor-layers/light/editor-workspace-layers-options.png#gh-light-mode-only" alt="Editor Workspace Layers Options" height="600">

## Layer & Options Properties Storage

**Layer Options** and **Layer States** are stored in the floor plan project configuration under `editor.layers_options` and `editor.layers`, respectively.

**Layer Options**

Options are stored globally at the project level and define the visibility behavior for each layer group. These settings are shared across all floors.

<details>
<summary>Show YAML configuration example</summary>

```yaml
editor:
  layers_options:
    visibility:
      structure:
        opacity: 0.1
        exclude: false
      devices:
        opacity: 0.1
        exclude: false
      objects:
        opacity: 0.1
        exclude: false
      annotations:
        opacity: 0.1
        exclude: false
```
</details>

**Layer States**

Layer states are organized by floor ID and stable layer category IDs, ensuring that visibility and lock settings remain associated with the correct layers.

Device layers use category IDs that include the device kind, with the `device:` prefix (e.g., `device:light`). This allows each device category to maintain independent visibility and lock settings.

<details>
<summary>Show YAML configuration example</summary>

```yaml
editor:
  layers:
    floor_main:
      structure:
        locked: false
        visible: true
      walls:
        locked: false
        visible: true
      openings:
        locked: false
        visible: true
      roofs:
        locked: false
        visible: true
      areas:
        locked: false
        visible: true
      devices:
        locked: false
        visible: true
      device:generic:
        locked: false
        visible: true
      device:light:
        locked: false
        visible: true
      device:sensor:
        locked: false
        visible: true
      objects:
        locked: false
        visible: true
      furniture:
        locked: false
        visible: true
      trackers:
        locked: false
        visible: true
      annotations:
        locked: false
        visible: true
      labels:
        locked: false
        visible: true
      panels:
        locked: false
        visible: true
```
</details>

**Property Reference**

- Layer Options (`editor.layers_options`)

| Property | Type | Description |
|---|---|---|
| `opacity` | Number (`0–1`) | Controls the opacity applied to hidden layers, from 0% (fully transparent) to 100% (fully opaque). |
| `exclude` | Boolean | When enabled, excludes a hidden layer from rendering and scene effects. |

- Layer States (`editor.layers`)

| Property | Type | Description |
|---|---|---|
| `visible` | Boolean | Controls whether the layer is visible. |
| `locked` | Boolean | Prevents selection of the layer's elements on the canvas. |