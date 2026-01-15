"""
Export Stage - Export dungeon to GLB format.

Exports:
- Main dungeon GLB
- Navmesh GLB (separate)

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, Mapping, List
import json


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the export stage."""

    errors = []
    metadata = {}

    try:
        import bpy
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # Load lighting scene (final composed scene)
    lighting_dir = inputs.get("lighting")
    navmesh_dir = inputs.get("navmesh")

    if not lighting_dir:
        errors.append("Missing 'lighting' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    lighting_blend = lighting_dir / "lighting.blend"
    if not lighting_blend.exists():
        errors.append(f"Lighting blend not found: {lighting_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(lighting_blend))

    # Get export settings
    export_settings = params.get("export", {})
    draco_compression = export_settings.get("draco_compression", True)

    # ==========================================================================
    # PREPARE FOR EXPORT
    # ==========================================================================

    # Create output directory
    world_dir = stage_dir / "world"
    world_dir.mkdir(parents=True, exist_ok=True)

    outputs: List[str] = []

    # ==========================================================================
    # EXPORT MAIN DUNGEON GLB
    # ==========================================================================

    # Select all visible mesh objects (exclude empties, lights for main export)
    bpy.ops.object.select_all(action="DESELECT")

    export_objects = []
    for obj in bpy.context.view_layer.objects:
        # Include meshes and empties (for markers like SPAWN_PLAYER)
        if obj.type in ("MESH", "EMPTY"):
            # Skip navmesh and layout markers
            if obj.name.startswith("NAV_") or obj.name.startswith("ROOM_") or obj.name.startswith("CORRIDOR_"):
                continue
            # Skip trigger markers (keep them separate or include based on needs)
            if obj.name.startswith("TRIGGER_"):
                continue
            obj.select_set(True)
            export_objects.append(obj.name)

    dungeon_glb = world_dir / "dark_dungeon.glb"

    bpy.ops.export_scene.gltf(
        filepath=str(dungeon_glb),
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_lights=True,  # Include point lights
        export_cameras=False,
        export_extras=True,  # Include custom properties
        export_draco_mesh_compression_enable=draco_compression,
        export_draco_mesh_compression_level=6 if draco_compression else 0,
        export_apply=True,
    )

    outputs.append(str(dungeon_glb))
    metadata["main_glb_objects"] = len(export_objects)

    print(f"✓ Exported main dungeon GLB: {len(export_objects)} objects")

    # ==========================================================================
    # EXPORT NAVMESH GLB
    # ==========================================================================

    bpy.ops.object.select_all(action="DESELECT")

    navmesh_objects = []
    for obj in bpy.context.view_layer.objects:
        if obj.name.startswith("NAV_") or obj.name.startswith("COLLIDER_"):
            obj.select_set(True)
            navmesh_objects.append(obj.name)

    if navmesh_objects:
        navmesh_glb = world_dir / "navmesh.glb"

        bpy.ops.export_scene.gltf(
            filepath=str(navmesh_glb),
            export_format="GLB",
            use_selection=True,
            export_materials="NONE",
            export_lights=False,
            export_cameras=False,
            export_draco_mesh_compression_enable=draco_compression,
            export_draco_mesh_compression_level=6 if draco_compression else 0,
            export_apply=True,
        )

        outputs.append(str(navmesh_glb))
        metadata["navmesh_objects"] = len(navmesh_objects)
        print(f"✓ Exported navmesh GLB: {len(navmesh_objects)} objects")

    # ==========================================================================
    # EXPORT MARKERS/TRIGGERS AS JSON
    # ==========================================================================

    markers = {
        "spawn_points": [],
        "triggers": [],
        "colliders": [],
    }

    for obj in bpy.context.view_layer.objects:
        if obj.name.startswith("SPAWN_"):
            markers["spawn_points"].append({
                "name": obj.name,
                "position": list(obj.location),
                "rotation": list(obj.rotation_euler),
            })
        elif obj.name.startswith("TRIGGER_"):
            trigger_data = {
                "name": obj.name,
                "position": list(obj.location),
                "scale": list(obj.scale),
            }
            # Include custom properties
            for key in obj.keys():
                if not key.startswith("_"):
                    trigger_data[key] = obj[key]
            markers["triggers"].append(trigger_data)
        elif obj.name.startswith("COLLIDER_"):
            markers["colliders"].append({
                "name": obj.name,
                "position": list(obj.location),
                "scale": list(obj.scale),
                "type": obj.type,
            })

    markers_json = world_dir / "markers.json"
    markers_json.write_text(json.dumps(markers, indent=2))
    outputs.append(str(markers_json))

    metadata["spawn_points"] = len(markers["spawn_points"])
    metadata["triggers"] = len(markers["triggers"])
    metadata["colliders"] = len(markers["colliders"])

    print(f"✓ Exported markers JSON: {len(markers['spawn_points'])} spawns, {len(markers['triggers'])} triggers")

    # ==========================================================================
    # CALCULATE STATISTICS
    # ==========================================================================

    # Count totals
    total_vertices = 0
    total_triangles = 0
    total_materials = len(bpy.data.materials)

    for obj in bpy.context.view_layer.objects:
        if obj.type == "MESH":
            total_vertices += len(obj.data.vertices)
            total_triangles += len(obj.data.polygons)

    metadata["total_vertices"] = total_vertices
    metadata["total_triangles"] = total_triangles
    metadata["total_materials"] = total_materials
    metadata["draco_compression"] = draco_compression

    # File sizes
    import os
    for output_path in outputs:
        if os.path.exists(output_path):
            size_bytes = os.path.getsize(output_path)
            metadata[f"size_{Path(output_path).name}"] = size_bytes

    print(f"✓ Export stage complete: {total_vertices} verts, {total_triangles} tris")

    return {
        "success": True,
        "outputs": outputs,
        "metadata": metadata,
        "errors": [],
    }
