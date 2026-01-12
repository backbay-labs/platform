"""
Architecture Stage - Create dungeon walls, floors, and ceilings.

Reads the layout markers and creates actual geometry:
- Stone brick walls with decay
- Flagstone floors
- Vaulted ceilings

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, List, Mapping, Tuple
import math
import random
import json


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the architecture stage."""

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

    # Load layout scene
    layout_dir = inputs.get("layout")
    if not layout_dir:
        errors.append("Missing 'layout' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    layout_blend = layout_dir / "layout.blend"
    if not layout_blend.exists():
        errors.append(f"Layout blend not found: {layout_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(layout_blend))

    # Re-seed RNG
    seed = manifest.get("determinism", {}).get("seed", 42)
    random.seed(seed)

    # Get architecture parameters
    arch_params = params.get("architecture", {})
    wall_style = arch_params.get("wall_style", "stone_brick")
    floor_style = arch_params.get("floor_style", "flagstone")
    decay_level = arch_params.get("decay_level", 0.4)
    cobwebs = arch_params.get("cobwebs", True)

    # Load layout data
    layout_json = bpy.context.scene.get("dungeon_layout", "{}")
    layout_data = json.loads(layout_json)
    rooms = layout_data.get("rooms", [])
    corridors = layout_data.get("corridors", [])
    ceiling_height = layout_data.get("ceiling_height", 4.0)
    corridor_width = layout_data.get("corridor_width", 3.0)

    wall_thickness = 0.5

    # ==========================================================================
    # CREATE MATERIALS
    # ==========================================================================

    def create_stone_material(name: str, base_color: Tuple[float, ...],
                              roughness: float = 0.85) -> "bpy.types.Material":
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
            bsdf.inputs["Roughness"].default_value = roughness
            bsdf.inputs["Metallic"].default_value = 0.0
        return mat

    # Wall material - dark stone
    mat_wall = create_stone_material("Dungeon_Wall", (0.15, 0.13, 0.12), 0.9)

    # Floor material - slightly lighter flagstone
    mat_floor = create_stone_material("Dungeon_Floor", (0.12, 0.11, 0.10), 0.85)

    # Ceiling material - very dark
    mat_ceiling = create_stone_material("Dungeon_Ceiling", (0.08, 0.07, 0.07), 0.95)

    # Trim/accent material
    mat_trim = create_stone_material("Dungeon_Trim", (0.06, 0.05, 0.05), 0.7)

    print("✓ Created dungeon materials")

    # ==========================================================================
    # CREATE ARCHITECTURE COLLECTION
    # ==========================================================================

    arch_collection = bpy.data.collections.new("Architecture")
    bpy.context.scene.collection.children.link(arch_collection)

    def link_to_collection(obj):
        if obj.name in bpy.context.scene.collection.objects:
            bpy.context.scene.collection.objects.unlink(obj)
        arch_collection.objects.link(obj)

    # ==========================================================================
    # CREATE ROOM GEOMETRY
    # ==========================================================================

    rooms_created = 0
    total_vertices = 0

    for room_data in rooms:
        room_id = room_data["id"]
        rx, rz = room_data["x"], room_data["z"]
        rw, rd = room_data["width"], room_data["depth"]
        cx, cz = rx + rw/2, rz + rd/2

        # --- FLOOR ---
        bpy.ops.mesh.primitive_plane_add(
            size=1,
            location=(cx, 0.01, cz)
        )
        floor = bpy.context.active_object
        floor.name = f"Floor_Room_{room_id}"
        floor.scale = (rw/2, 1, rd/2)
        bpy.ops.object.transform_apply(scale=True)
        floor.data.materials.append(mat_floor)
        link_to_collection(floor)

        # --- CEILING ---
        bpy.ops.mesh.primitive_plane_add(
            size=1,
            location=(cx, ceiling_height - 0.01, cz)
        )
        ceiling_obj = bpy.context.active_object
        ceiling_obj.name = f"Ceiling_Room_{room_id}"
        ceiling_obj.scale = (rw/2, 1, rd/2)
        ceiling_obj.rotation_euler.x = math.pi  # Flip normal down
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        ceiling_obj.data.materials.append(mat_ceiling)
        link_to_collection(ceiling_obj)

        # --- WALLS (4 sides) ---
        wall_configs = [
            # (position_offset, rotation, scale)
            ((0, ceiling_height/2, -rd/2), (math.pi/2, 0, 0), (rw, ceiling_height, 1)),  # North
            ((0, ceiling_height/2, rd/2), (math.pi/2, 0, 0), (rw, ceiling_height, 1)),   # South
            ((-rw/2, ceiling_height/2, 0), (math.pi/2, 0, math.pi/2), (rd, ceiling_height, 1)),  # West
            ((rw/2, ceiling_height/2, 0), (math.pi/2, 0, math.pi/2), (rd, ceiling_height, 1)),   # East
        ]

        for i, (pos_off, rot, scale) in enumerate(wall_configs):
            bpy.ops.mesh.primitive_plane_add(
                size=1,
                location=(cx + pos_off[0], pos_off[1], cz + pos_off[2])
            )
            wall = bpy.context.active_object
            wall.name = f"Wall_Room_{room_id}_{i}"
            wall.rotation_euler = rot
            wall.scale = (scale[0]/2, scale[1]/2, scale[2]/2)
            bpy.ops.object.transform_apply(scale=True, rotation=True)
            wall.data.materials.append(mat_wall)
            link_to_collection(wall)
            total_vertices += len(wall.data.vertices)

        # --- PILLARS at corners (decorative) ---
        if room_data["width"] > 8 or room_data["depth"] > 8:
            pillar_positions = [
                (rx + 1, rz + 1),
                (rx + rw - 1, rz + 1),
                (rx + 1, rz + rd - 1),
                (rx + rw - 1, rz + rd - 1),
            ]
            for pi, (px, pz) in enumerate(pillar_positions):
                bpy.ops.mesh.primitive_cube_add(
                    size=1,
                    location=(px, ceiling_height/2, pz)
                )
                pillar = bpy.context.active_object
                pillar.name = f"Pillar_Room_{room_id}_{pi}"
                pillar.scale = (0.4, ceiling_height/2, 0.4)
                bpy.ops.object.transform_apply(scale=True)
                pillar.data.materials.append(mat_trim)
                link_to_collection(pillar)
                total_vertices += len(pillar.data.vertices)

        rooms_created += 1
        total_vertices += len(floor.data.vertices) + len(ceiling_obj.data.vertices)

    print(f"✓ Created {rooms_created} room architectures")

    # ==========================================================================
    # CREATE CORRIDOR GEOMETRY
    # ==========================================================================

    corridor_segments = 0

    # Get corridor segments from layout empties
    for obj in bpy.data.objects:
        if obj.name.startswith("CORRIDOR_") and "_SEG" in obj.name:
            start_x = obj.get("start_x", 0)
            start_z = obj.get("start_z", 0)
            end_x = obj.get("end_x", 0)
            end_z = obj.get("end_z", 0)
            c_width = obj.get("corridor_width", corridor_width)
            c_height = obj.get("corridor_height", ceiling_height)

            # Calculate corridor length and direction
            dx = end_x - start_x
            dz = end_z - start_z
            length = math.sqrt(dx*dx + dz*dz)

            if length < 0.1:
                continue

            angle = math.atan2(dz, dx)
            cx = (start_x + end_x) / 2
            cz = (start_z + end_z) / 2

            # Floor
            bpy.ops.mesh.primitive_plane_add(size=1, location=(cx, 0.01, cz))
            c_floor = bpy.context.active_object
            c_floor.name = f"{obj.name}_Floor"
            c_floor.scale = (length/2, 1, c_width/2)
            c_floor.rotation_euler.y = -angle
            bpy.ops.object.transform_apply(scale=True, rotation=True)
            c_floor.data.materials.append(mat_floor)
            link_to_collection(c_floor)

            # Ceiling
            bpy.ops.mesh.primitive_plane_add(size=1, location=(cx, c_height - 0.01, cz))
            c_ceiling = bpy.context.active_object
            c_ceiling.name = f"{obj.name}_Ceiling"
            c_ceiling.scale = (length/2, 1, c_width/2)
            c_ceiling.rotation_euler = (math.pi, -angle, 0)
            bpy.ops.object.transform_apply(scale=True, rotation=True)
            c_ceiling.data.materials.append(mat_ceiling)
            link_to_collection(c_ceiling)

            # Walls (left and right)
            for side in [-1, 1]:
                wall_offset_x = math.sin(angle) * c_width/2 * side
                wall_offset_z = -math.cos(angle) * c_width/2 * side

                bpy.ops.mesh.primitive_plane_add(
                    size=1,
                    location=(cx + wall_offset_x, c_height/2, cz + wall_offset_z)
                )
                c_wall = bpy.context.active_object
                c_wall.name = f"{obj.name}_Wall_{'L' if side < 0 else 'R'}"
                c_wall.scale = (length/2, c_height/2, 1)
                c_wall.rotation_euler = (math.pi/2, 0, -angle)
                bpy.ops.object.transform_apply(scale=True, rotation=True)
                c_wall.data.materials.append(mat_wall)
                link_to_collection(c_wall)
                total_vertices += len(c_wall.data.vertices)

            corridor_segments += 1
            total_vertices += len(c_floor.data.vertices) + len(c_ceiling.data.vertices)

    print(f"✓ Created {corridor_segments} corridor segments")

    # ==========================================================================
    # ADD DECAY DETAILS (optional)
    # ==========================================================================

    if decay_level > 0:
        # Add some debris cubes
        debris_count = int(decay_level * 20)
        for i in range(debris_count):
            if rooms:
                room = random.choice(rooms)
                rx, rz = room["x"], room["z"]
                rw, rd = room["width"], room["depth"]

                dx = random.uniform(rx + 1, rx + rw - 1)
                dz = random.uniform(rz + 1, rz + rd - 1)

                bpy.ops.mesh.primitive_cube_add(
                    size=random.uniform(0.2, 0.5),
                    location=(dx, random.uniform(0.1, 0.3), dz)
                )
                debris = bpy.context.active_object
                debris.name = f"Debris_{i}"
                debris.rotation_euler = (
                    random.uniform(0, 0.3),
                    random.uniform(0, 2*math.pi),
                    random.uniform(0, 0.3)
                )
                debris.data.materials.append(mat_trim)
                link_to_collection(debris)

        print(f"✓ Added {debris_count} debris pieces")

    # ==========================================================================
    # SAVE ARCHITECTURE SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    arch_blend = stage_dir / "architecture.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(arch_blend))

    metadata["rooms_created"] = rooms_created
    metadata["corridor_segments"] = corridor_segments
    metadata["total_vertices"] = total_vertices
    metadata["wall_style"] = wall_style
    metadata["decay_level"] = decay_level

    print(f"✓ Architecture stage complete: {total_vertices} vertices")

    return {
        "success": True,
        "outputs": [str(arch_blend)],
        "metadata": metadata,
        "errors": [],
    }
