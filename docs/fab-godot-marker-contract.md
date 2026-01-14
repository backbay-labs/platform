# Fab → Godot Marker Contract v1.1

This document specifies the naming conventions for Blender objects that control Godot scene setup **at import time (post-import)** and/or **at runtime (loader)**.

## Overview

Markers are named objects in Blender (empties or meshes) that the Fab pipeline converts into Godot gameplay nodes.

Primary implementations in this repo:

- **Runtime loader**: `fab/godot/template/scripts/FabLevelLoader.gd` (walkaround template)
- **Import-time post-process**: `fab/godot/template/addons/fab_importer/post_import.gd` (Editor post-import hook)
- **Engine integration gate/harness**: `kernel/src/cyntra/fab/godot.py` + `fab/gates/godot_integration_v001.yaml`
- **Short contract summary (kept for compatibility)**: `fab/godot/CONTRACT.md`

## Pipeline Notes (Cyntra/Fab)

- **Preferred interchange format**: glTF 2.0 **`.glb`** (binary) for deterministic builds and CI-style automation.
- **Marker-driven pipeline**: We do **not** rely on Godot’s built-in name suffix import hints (e.g. `-col`, `-navmesh`) as the primary mechanism; mixing suffixes with this marker contract can create duplicate collisions/nav.
- **Template import defaults**: The template’s `assets/level.glb.import` enables name suffix parsing and sets mesh import defaults (ensure tangents, optional LODs/shadow meshes, static lightmap UV2 generation). Treat these as defaults, not part of the marker contract.
- **Choose one conversion mode**:
  - If you use `post_import.gd`, prefer using the imported scene directly (or disable runtime conversion).
  - If you use `FabLevelLoader.gd`, keep `post_import.gd` disabled for the same GLB to avoid double-processing.
- **Draco compression**: Godot 4.x cannot import `KHR_draco_mesh_compression`. The `fab-godot` harness can decode Draco via Blender before import when needed (`kernel/src/cyntra/fab/godot.py`).
- **Web exports**: Godot Web builds require the Compatibility renderer. The harness forces `renderer/rendering_method="gl_compatibility"` for Web exports.
- **Gameplay config**: The template includes `FabGameplayLoader.gd` (autoload) which reads `res://assets/gameplay.json` (exported from `gameplay.yaml`). Not all runtime systems consume this yet, and `fab-godot` does not currently auto-generate/copy `gameplay.json` into the build.
- **Non-glTF metadata**: Any sidecar JSON authored in Blender space (e.g. `water_volumes.json`) must be axis-converted to Godot space (`kernel/src/cyntra/fab/trajectory_space.py` shows the canonical basis mapping).

## Blender → Godot Authoring Notes (Godot 4.x)

These are the practical “gotchas” and defaults for producing GLBs that import cleanly into Godot **and** behave deterministically in the Fab pipeline.

### File Format

- Prefer **glTF 2.0 `.glb`** for Fab worlds (single file, deterministic, easiest to pass through gates/harnesses).
- Use **`.gltf` (JSON + `.bin` + textures)** only when you explicitly want text diffs/reviews in version control.
- Godot can import **`.blend`** by calling Blender’s glTF exporter, but we avoid this for CI/determinism (requires Blender installed everywhere and adds exporter-version variance).

### Coordinate System, Units, and “Forward”

- **Units**: Author in Blender with **metric scale** (`1.0` Blender unit = `1m`).
- **Up axis**: Blender is **Z-up**; Godot is **Y-up**. The Blender glTF exporter + Godot importer handle the conversion.
- **Oriented assets** (characters/vehicles/weapons): In Blender, model the “front” facing **-Y** so it becomes **+Z** in Godot. This matches the repo’s canonical mapping used for sidecar metadata (`kernel/src/cyntra/fab/trajectory_space.py`).

### Export Sanity Checklist (Blender)

- **Apply transforms** for game-ready meshes (`Ctrl+A` → Rotation & Scale), and avoid negative scale/mirrors.
- **Triangulate before export** (Triangulate modifier at end of stack) to avoid importer-dependent triangulation on N-gons.
- **Normals + tangents**: If you use normal maps, ensure tangents exist. Godot can generate tangents on import, but exporting tangents from Blender is preferred for fidelity.
- **UVs**:
  - **UV1**: main textures.
  - **UV2**: lightmaps (if baking). Godot can auto-generate UV2 on import, but authoring UV2 in Blender is more predictable for large environments.
- **Backface culling**: Blender often previews double-sided by default; enable backface culling (or explicitly set cull mode in Godot) to avoid accidentally shipping lots of double-sided materials.

### Import Sanity Checklist (Godot Template)

The committed import preset at `fab/godot/template/assets/level.glb.import` currently enables:

- **Ensure Tangents** (`meshes/ensure_tangents=true`) for correct normal mapping.
- **Static lightmap baking** (`meshes/light_baking=1`) and related UV2 generation settings.
- Optional mesh optimizations like **LODs** and **shadow meshes**.

### Built-in Name Suffix Hints (Optional)

Godot supports name suffix import hints such as `-col`, `-navmesh`, and `-occ`. Our Fab worlds should not rely on these; prefer this marker contract instead.

If you import third-party GLBs that use suffix hints, be aware they may create collision/nav nodes during import. Avoid double-processing by picking a single “source of truth” (suffix hints *or* Fab markers + conversion scripts) per asset.

## Quick Reference

| Marker Prefix  | Type  | Godot Conversion                | Required               |
| -------------- | ----- | ------------------------------- | ---------------------- |
| `SPAWN_PLAYER` | Empty | Player spawn location           | Yes (exactly 1)        |
| `COLLIDER_*`   | Mesh  | StaticBody3D + CollisionShape3D | Yes (at least 1)       |
| `TRIGGER_*`    | Mesh  | Area3D + FabTriggerArea         | No                     |
| `INTERACT_*`   | Any   | Node with fab_interact metadata | No                     |
| `NAV_*`        | Mesh  | NavigationRegion3D              | No (required for NPCs) |
| `NPC_SPAWN_*`  | Empty | NPC spawn point with type       | No                     |
| `ITEM_SPAWN_*` | Empty | Item spawn point with ID        | No                     |
| `AUDIO_ZONE_*` | Mesh  | Area3D + AudioStreamPlayer3D    | No                     |
| `WAYPOINT_*`   | Empty | Patrol path points              | No                     |

## Required Markers

### SPAWN_PLAYER

**Purpose:** Defines where the player spawns when the level loads.

**Names:** `SPAWN_PLAYER`, `OL_SPAWN_PLAYER`

**Requirements:**

- Exactly 1 per level
- Must be an Empty object
- Position ~1.6m above floor (eye height)
- Rotation determines initial facing direction

**Godot Result:** Player scene is instantiated at this transform.

**Example:**

```
Empty: SPAWN_PLAYER
  Location: (0, 0, 1.6)
  Rotation: (0, 0, 0)
```

### COLLIDER\_\*

**Purpose:** Defines invisible collision geometry for the physics engine.

**Names:** `COLLIDER_<name>`, `OL_COLLIDER_<name>`

**Requirements:**

- At least 1 per level (for basic playability)
- Must be Mesh objects with geometry
- Use simplified geometry (boxes, low-poly shells)
- Name suffix describes the collider (e.g., `COLLIDER_GROUND`, `COLLIDER_WALLS`)

**Godot Result:** `StaticBody3D` with trimesh `CollisionShape3D`.

**Best Practices:**

- Keep colliders simple (fewer triangles = better performance)
- Avoid tiny slivers or non-manifold geometry
- Use convex shapes where possible

## Optional Markers

### TRIGGER\_\*

**Purpose:** Defines trigger volumes that detect player entry/exit.

**Names:** `TRIGGER_<name>`, `OL_TRIGGER_<name>`

**Requirements:**

- Mesh object defining the trigger volume
- Name suffix identifies the trigger (e.g., `TRIGGER_entrance`, `TRIGGER_secret_room`)

**Godot Result:** `Area3D` with `FabTriggerArea` script attached. Emits signals:

- `fab_trigger_entered(trigger_name, body)`
- `fab_trigger_exited(trigger_name, body)`

**Example:**

```gdscript
# In your game script
var trigger = get_node("Trigger_entrance")
trigger.fab_trigger_entered.connect(_on_entrance_triggered)

func _on_entrance_triggered(name: String, body: Node) -> void:
    print("Player entered: ", name)
```

### NAV\_\*

**Purpose:** Defines navigation meshes for NPC pathfinding.

**Names:** `NAV_<zone>`, `OL_NAV_<zone>`

**Requirements:**

- Mesh object covering walkable surfaces
- Should be flat or gently sloped
- Can have multiple zones (e.g., `NAV_GROUND`, `NAV_MEZZANINE`)

**Godot Result:** `NavigationRegion3D` with baked navigation mesh.

**Best Practices:**

- Generate using the `navmesh.py` Blender stage
- Include stairs/ramps for vertical navigation
- Keep geometry simple for faster pathfinding

### NPC*SPAWN*\*

**Purpose:** Defines spawn points for NPCs with type information.

**Names:** `NPC_SPAWN_<type>`, `OL_NPC_SPAWN_<type>`

**Requirements:**

- Empty object at ground level
- Rotation indicates initial facing direction
- Type is extracted from name (e.g., `NPC_SPAWN_librarian` → type "librarian")

**Godot Result:** Marker with metadata, or spawned NPC if `FabNPCSpawner` is active.

**Metadata Set:**

- `fab_npc_type`: The NPC type (e.g., "librarian")
- `fab_role`: "npc_spawn"

**Standard Types:**

- `librarian` - Library staff NPC
- `scholar` - Academic/research NPC
- `student` - Student NPC
- `guard` - Security NPC
- `merchant` - Shop/vendor NPC
- `default` - Generic NPC fallback

### ITEM*SPAWN*\*

**Purpose:** Defines spawn points for interactable items.

**Names:** `ITEM_SPAWN_<id>`, `OL_ITEM_SPAWN_<id>`

**Requirements:**

- Empty object at item position
- ID extracted from name (e.g., `ITEM_SPAWN_book_01` → id "book")

**Godot Result:** Marker with metadata, or spawned item if `FabItemSpawner` is active.

**Metadata Set:**

- `fab_item_id`: The item type (e.g., "book")
- `fab_item_variant`: Additional variant info (e.g., "01")
- `fab_role`: "item_spawn"

### AUDIO*ZONE*\*

**Purpose:** Defines areas with ambient audio.

**Names:** `AUDIO_ZONE_<name>`, `OL_AUDIO_ZONE_<name>`

**Requirements:**

- Mesh object defining the audio zone volume
- Name identifies the zone (e.g., `AUDIO_ZONE_reading_room`)

**Godot Result:** `Area3D` with `AudioStreamPlayer3D` child.

**Metadata Set:**

- `fab_audio_zone`: Zone name
- `fab_role`: "audio_zone"

### WAYPOINT\_\*

**Purpose:** Defines patrol path points for NPC navigation.

**Names:** `WAYPOINT_<n>`, `OL_WAYPOINT_<n>`

**Requirements:**

- Empty objects at patrol positions
- Number suffix determines order (e.g., `WAYPOINT_01`, `WAYPOINT_02`)

**Godot Result:** `Path3D` created from sorted waypoints.

**Metadata Set:**

- `fab_waypoint_index`: Numeric index
- `fab_role`: "waypoint"

### INTERACT\_\*

**Purpose:** Marks objects as interactable without defining specific behavior.

**Names:** `INTERACT_<name>`, `OL_INTERACT_<name>`

**Requirements:**

- Any node type

**Godot Result:** Node with `fab_interact = true` metadata.

## Physics Layer Convention

Append `_LAYER<n>` to collision marker names to set specific physics layers:

```
COLLIDER_LAYER2_furniture  → collision_layer = 2 (bit 1)
COLLIDER_LAYER3_props      → collision_layer = 4 (bit 2)
TRIGGER_LAYER4_zone        → area collision_layer = 8 (bit 3)
```

## Blender Export Requirements

1. **Apply Transforms:** All marker objects should have transforms applied
2. **World Space:** Use world-space coordinates
3. **Include in Export:** Ensure markers are in the exported collection/selection
4. **Empties for Spawns:** Use Empty objects for spawn points
5. **Meshes for Volumes:** Use Mesh objects for collision/trigger/nav volumes
6. **Collision geometry is trimesh:** Keep collider/trigger meshes low-poly; triangulate/clean meshes in Blender to avoid non-manifold artifacts.
7. **Avoid negative scale:** Apply transforms and remove negative scale before export.

## Pipeline Stages

The markers are processed at different points:

1. **Blender `navmesh.py` Stage:** Generates NAV\_ meshes from floor geometry
2. **Blender `export.py` Stage:** Adds NPC*SPAWN*, WAYPOINT\_ markers
3. **Godot `post_import.gd`:** Converts markers at import time (editor)
4. **Godot `FabLevelLoader.gd`:** Converts markers at runtime (if not pre-processed)
5. **`fab-godot` harness:** Optionally imports and exports a deterministic Web build (and writes `godot_report.json`).

## Validation

The `godot_integration_v001.yaml` gate validates:

- Exactly 1 SPAWN_PLAYER marker exists
- At least 1 COLLIDER\_ marker exists (if `require_colliders: true`)
- NAV\_ markers exist (if `require_navmesh: true`)
- NPC*SPAWN* markers exist (if `require_npc_spawns: true`)
- Complexity budgets (materials / node count / draw-call estimate) from the GLB JSON
- Godot import/export (when enabled) including Draco handling

Warnings are issued for:

- NPC spawns without navigation meshes
- Waypoints without NPC spawns

## Examples

### Minimal Level Setup

```
SPAWN_PLAYER           # Player spawn at origin
COLLIDER_GROUND        # Ground collision mesh
COLLIDER_WALLS         # Wall collision mesh
```

### Full Gameplay Setup

```
SPAWN_PLAYER           # Player spawn
COLLIDER_GROUND        # Ground collision
COLLIDER_WALLS         # Wall collision
TRIGGER_entrance       # Entry trigger
NAV_WALKABLE           # Navigation mesh
NPC_SPAWN_librarian    # NPC at desk
NPC_SPAWN_scholar_01   # NPC in alcove
WAYPOINT_01            # Patrol point 1
WAYPOINT_02            # Patrol point 2
WAYPOINT_03            # Patrol point 3
AUDIO_ZONE_reading     # Ambient audio zone
```

## Cogito Integration

When `use_cogito: true` is set on `FabLevelLoader`:

- `cogito_player_scene` is spawned instead of basic player
- NPC*SPAWN* markers spawn CogitoNPC instances
- ITEM*SPAWN* markers spawn Cogito interactables
- Patrol paths are assigned to NPCs with `set_patrol_path()`
- Audio zones integrate with Cogito's audio system

## Version History

- **v1.1** (2024-12): Added NAV*, NPC_SPAWN*, ITEM*SPAWN*, AUDIO*ZONE*, WAYPOINT\_ markers
- **v1.0** (2024-11): Initial contract with SPAWN*PLAYER, COLLIDER*, TRIGGER*, INTERACT*
