# Fab Blender→Godot Marker Contract (Summary)

Canonical spec: `docs/fab-godot-marker-contract.md`

This file is a short, stable summary kept near the Godot template and referenced by
some tooling defaults (e.g. validator scripts). The actual “source of truth” for the
contract is the spec doc above plus the implementations in the template/harness.

## Coordinate system & scale

- Author in Blender using **metric** scale: **1 Blender unit = 1 meter**.
- Blender is Z-up; glTF is Y-up. The Blender glTF exporter performs the axis conversion.
- For oriented assets, model “front” as **-Y in Blender → +Z in Godot** (matches `kernel/src/cyntra/fab/trajectory_space.py`).
- Apply transforms deterministically on export (prefer exporter `export_apply=true`).
- Avoid negative scale; apply transforms before export.

## Required markers (minimum playable)

1. **Exactly 1 player spawn** marker.
2. **≥ 1 collider** marker mesh (static collision).

## Naming conventions (supported aliases)

The loader recognizes both “Fab” names and Outora’s `ol_` prefix style (case-insensitive).

### Player spawn (required)

Empty (or any Node3D) named:

- `SPAWN_PLAYER` (or `SPAWN_PLAYER_*`)
- `OL_SPAWN_PLAYER` (or `OL_SPAWN_PLAYER_*`)

### Static colliders (required)

Simplified mesh objects named:

- `COLLIDER_*`
- `OL_COLLIDER_*`

Converted to `StaticBody3D` + `CollisionShape3D` (trimesh). Keep these meshes low-poly.

### Optional markers (supported)

- Triggers: `TRIGGER_*` / `OL_TRIGGER_*` → `Area3D`
- Interactables: `INTERACT_*` / `OL_INTERACT_*` → tagged nodes (gameplay decides)
- Navigation: `NAV_*` / `OL_NAV_*` → navigation regions/mesh
- NPC spawns: `NPC_SPAWN_*` / `OL_NPC_SPAWN_*`
- Item spawns: `ITEM_SPAWN_*` / `OL_ITEM_SPAWN_*`
- Audio zones: `AUDIO_ZONE_*` / `OL_AUDIO_ZONE_*`
- Waypoints: `WAYPOINT_*` / `OL_WAYPOINT_*`

## Pipeline constraints (Fab/Cyntra)

- **Draco**: Godot 4.x does not support `KHR_draco_mesh_compression`. The `fab-godot`
  harness can decode Draco via Blender when needed (`kernel/src/cyntra/fab/godot.py`).
- **Web exports**: Godot Web builds require the Compatibility renderer; the harness
  forces `renderer/rendering_method="gl_compatibility"` for Web exports.
- **Non-glTF metadata**: Sidecar JSON authored in Blender space must be axis-converted
  to Godot space (see `kernel/src/cyntra/fab/trajectory_space.py` for the mapping).

## Reference exporter

- `fab/assets/blender/export_fab_game_glb.py`
