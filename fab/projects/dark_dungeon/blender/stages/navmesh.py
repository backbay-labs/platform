"""
Navmesh Stage - Generate navigation mesh for AI pathfinding.

Creates walkable area mesh based on dungeon layout.

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, Mapping
import math
import json


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the navmesh stage."""

    errors = []
    metadata = {}

    try:
        import bpy
        import bmesh
        from mathutils import Vector
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # Load architecture scene
    arch_dir = inputs.get("architecture")
    hazards_dir = inputs.get("hazards")

    # Use architecture as base
    if not arch_dir:
        errors.append("Missing 'architecture' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    arch_blend = arch_dir / "architecture.blend"
    if not arch_blend.exists():
        errors.append(f"Architecture blend not found: {arch_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(arch_blend))

    # Load layout data
    layout_json = bpy.context.scene.get("dungeon_layout", "{}")
    layout_data = json.loads(layout_json)
    rooms = layout_data.get("rooms", [])
    corridors = layout_data.get("corridors", [])
    corridor_width = layout_data.get("corridor_width", 3.0)

    # ==========================================================================
    # CREATE NAVMESH COLLECTION
    # ==========================================================================

    navmesh_collection = bpy.data.collections.new("Navmesh")
    bpy.context.scene.collection.children.link(navmesh_collection)

    def link_to_collection(obj):
        if obj.name in bpy.context.scene.collection.objects:
            bpy.context.scene.collection.objects.unlink(obj)
        navmesh_collection.objects.link(obj)

    # ==========================================================================
    # CREATE NAVMESH MATERIAL (for visualization)
    # ==========================================================================

    mat_navmesh = bpy.data.materials.new("Navmesh_Debug")
    mat_navmesh.use_nodes = True
    bsdf = mat_navmesh.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.2, 0.8, 0.3, 0.5)
        bsdf.inputs["Alpha"].default_value = 0.5
    mat_navmesh.blend_method = "BLEND"

    # ==========================================================================
    # CREATE ROOM NAVMESH AREAS
    # ==========================================================================

    navmesh_verts = []
    navmesh_faces = []
    vert_offset = 0

    nav_margin = 0.5  # Margin from walls

    for room in rooms:
        rx, rz = room["x"], room["z"]
        rw, rd = room["width"], room["depth"]

        # Create inset rectangle for walkable area
        x1, z1 = rx + nav_margin, rz + nav_margin
        x2, z2 = rx + rw - nav_margin, rz + rd - nav_margin

        # Add vertices for this room (at y=0.05, slightly above floor)
        room_verts = [
            (x1, 0.05, z1),
            (x2, 0.05, z1),
            (x2, 0.05, z2),
            (x1, 0.05, z2),
        ]
        navmesh_verts.extend(room_verts)

        # Add face
        navmesh_faces.append((
            vert_offset,
            vert_offset + 1,
            vert_offset + 2,
            vert_offset + 3
        ))
        vert_offset += 4

    # ==========================================================================
    # CREATE CORRIDOR NAVMESH AREAS
    # ==========================================================================

    # Get corridor segments from layout empties
    for obj in bpy.data.objects:
        if obj.name.startswith("CORRIDOR_") and "_SEG" in obj.name:
            start_x = obj.get("start_x", 0)
            start_z = obj.get("start_z", 0)
            end_x = obj.get("end_x", 0)
            end_z = obj.get("end_z", 0)
            c_width = obj.get("corridor_width", corridor_width)

            # Calculate corridor direction
            dx = end_x - start_x
            dz = end_z - start_z
            length = math.sqrt(dx*dx + dz*dz)

            if length < 0.1:
                continue

            # Perpendicular direction for width
            perp_x = -dz / length * (c_width / 2 - nav_margin)
            perp_z = dx / length * (c_width / 2 - nav_margin)

            # Four corners of corridor navmesh
            corridor_verts = [
                (start_x + perp_x, 0.05, start_z + perp_z),
                (start_x - perp_x, 0.05, start_z - perp_z),
                (end_x - perp_x, 0.05, end_z - perp_z),
                (end_x + perp_x, 0.05, end_z + perp_z),
            ]
            navmesh_verts.extend(corridor_verts)
            navmesh_faces.append((
                vert_offset,
                vert_offset + 1,
                vert_offset + 2,
                vert_offset + 3
            ))
            vert_offset += 4

    # ==========================================================================
    # CREATE NAVMESH MESH OBJECT
    # ==========================================================================

    # Create mesh from collected data
    navmesh_data = bpy.data.meshes.new("NAV_Dungeon")
    navmesh_obj = bpy.data.objects.new("NAV_Dungeon", navmesh_data)

    # Create mesh using bmesh
    bm = bmesh.new()

    # Add vertices
    bm_verts = []
    for v in navmesh_verts:
        bm_verts.append(bm.verts.new(v))

    bm.verts.ensure_lookup_table()

    # Add faces
    for face in navmesh_faces:
        try:
            bm.faces.new([bm_verts[i] for i in face])
        except ValueError:
            pass  # Skip duplicate faces

    bm.to_mesh(navmesh_data)
    bm.free()

    navmesh_obj.data.materials.append(mat_navmesh)
    link_to_collection(navmesh_obj)

    # ==========================================================================
    # CREATE COLLIDER MESHES
    # ==========================================================================

    # Floor collider
    bpy.ops.mesh.primitive_plane_add(
        size=100,
        location=(0, 0, 0)
    )
    floor_collider = bpy.context.active_object
    floor_collider.name = "COLLIDER_FLOOR"
    link_to_collection(floor_collider)

    # Wall colliders (simplified bounding box approach)
    # In a full implementation, we'd create individual wall colliders

    metadata["navmesh_vertices"] = len(navmesh_verts)
    metadata["navmesh_faces"] = len(navmesh_faces)
    metadata["rooms_covered"] = len(rooms)

    print(f"✓ Created navmesh: {len(navmesh_verts)} vertices, {len(navmesh_faces)} faces")

    # ==========================================================================
    # SAVE NAVMESH SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    navmesh_blend = stage_dir / "navmesh.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(navmesh_blend))

    print(f"✓ Navmesh stage complete")

    return {
        "success": True,
        "outputs": [str(navmesh_blend)],
        "metadata": metadata,
        "errors": [],
    }
