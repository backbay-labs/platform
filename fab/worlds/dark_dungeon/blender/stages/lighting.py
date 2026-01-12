"""
Lighting Stage - Add atmospheric dungeon lighting.

Adds:
- Torches/braziers with flickering light
- Ambient darkness
- Light pools

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, Mapping, Tuple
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
    """Execute the lighting stage."""

    errors = []
    metadata = {}

    try:
        import bpy
        from mathutils import Vector
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # Load architecture scene (with props)
    arch_dir = inputs.get("architecture")
    props_dir = inputs.get("props")

    # Prefer props if available, otherwise use architecture
    source_dir = props_dir if props_dir else arch_dir
    if not source_dir:
        errors.append("Missing 'architecture' or 'props' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    # Find the blend file
    for blend_name in ["props.blend", "architecture.blend"]:
        source_blend = source_dir / blend_name
        if source_blend.exists():
            break
    else:
        errors.append(f"No blend file found in {source_dir}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(source_blend))

    # Re-seed RNG
    seed = manifest.get("determinism", {}).get("seed", 42)
    random.seed(seed + 200)

    # Get lighting parameters
    light_params = params.get("lighting", {})
    primary_source = light_params.get("primary_source", "torches")
    torch_spacing = light_params.get("torch_spacing_m", 8.0)
    ambient_darkness = light_params.get("ambient_darkness", 0.85)
    flicker_intensity = light_params.get("flicker_intensity", 0.3)

    # Load layout data
    layout_json = bpy.context.scene.get("dungeon_layout", "{}")
    layout_data = json.loads(layout_json)
    rooms = layout_data.get("rooms", [])
    ceiling_height = layout_data.get("ceiling_height", 4.0)

    if not rooms:
        rooms = [{"x": -5, "z": -5, "width": 10, "depth": 10, "id": 0}]

    # ==========================================================================
    # CREATE LIGHTING COLLECTION
    # ==========================================================================

    lighting_collection = bpy.data.collections.new("Lighting")
    bpy.context.scene.collection.children.link(lighting_collection)

    def link_to_collection(obj):
        if obj.name in bpy.context.scene.collection.objects:
            bpy.context.scene.collection.objects.unlink(obj)
        lighting_collection.objects.link(obj)

    # ==========================================================================
    # CONFIGURE WORLD LIGHTING (AMBIENT DARKNESS)
    # ==========================================================================

    # Create dark world background
    world = bpy.data.worlds.new("Dungeon_World")
    bpy.context.scene.world = world
    world.use_nodes = True

    bg_node = world.node_tree.nodes.get("Background")
    if bg_node:
        # Very dark ambient (based on ambient_darkness parameter)
        darkness_value = 0.01 * (1 - ambient_darkness)
        bg_node.inputs["Color"].default_value = (darkness_value, darkness_value * 0.9, darkness_value * 0.8, 1)
        bg_node.inputs["Strength"].default_value = 0.5

    print(f"✓ Set ambient darkness to {ambient_darkness}")

    # ==========================================================================
    # CREATE TORCH MATERIAL
    # ==========================================================================

    def create_emission_material(name: str, color: Tuple[float, ...], strength: float):
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links

        for node in nodes:
            nodes.remove(node)

        output = nodes.new("ShaderNodeOutputMaterial")
        emission = nodes.new("ShaderNodeEmission")
        emission.inputs["Color"].default_value = (*color, 1.0)
        emission.inputs["Strength"].default_value = strength

        links.new(emission.outputs["Emission"], output.inputs["Surface"])
        output.location = (300, 0)
        emission.location = (0, 0)

        return mat

    mat_flame = create_emission_material("Torch_Flame", (1.0, 0.6, 0.2), 10.0)
    mat_torch_wood = bpy.data.materials.new("Torch_Wood")
    mat_torch_wood.use_nodes = True
    bsdf = mat_torch_wood.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.15, 0.08, 0.03, 1)
        bsdf.inputs["Roughness"].default_value = 0.9

    mat_brazier = bpy.data.materials.new("Brazier_Metal")
    mat_brazier.use_nodes = True
    bsdf = mat_brazier.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.2, 0.18, 0.15, 1)
        bsdf.inputs["Roughness"].default_value = 0.6
        bsdf.inputs["Metallic"].default_value = 0.8

    # ==========================================================================
    # PLACE TORCHES/BRAZIERS
    # ==========================================================================

    lights_created = 0

    # Light color based on source type
    light_colors = {
        "torches": (1.0, 0.7, 0.4),
        "braziers": (1.0, 0.6, 0.3),
        "bioluminescent": (0.3, 0.8, 0.5),
        "magical": (0.5, 0.5, 1.0),
    }
    light_color = light_colors.get(primary_source, (1.0, 0.7, 0.4))

    for room in rooms:
        rx, rz = room["x"], room["z"]
        rw, rd = room["width"], room["depth"]

        # Calculate torch positions along walls
        torch_positions = []

        # Torches along each wall
        for wall_start, wall_end, normal in [
            ((rx, rz), (rx + rw, rz), (0, -1)),        # North wall
            ((rx, rz + rd), (rx + rw, rz + rd), (0, 1)),  # South wall
            ((rx, rz), (rx, rz + rd), (-1, 0)),        # West wall
            ((rx + rw, rz), (rx + rw, rz + rd), (1, 0)),  # East wall
        ]:
            wall_length = abs(wall_end[0] - wall_start[0]) + abs(wall_end[1] - wall_start[1])
            num_torches = max(1, int(wall_length / torch_spacing))

            for i in range(num_torches):
                t = (i + 0.5) / num_torches
                tx = wall_start[0] + (wall_end[0] - wall_start[0]) * t
                tz = wall_start[1] + (wall_end[1] - wall_start[1]) * t

                # Offset from wall
                tx += normal[0] * 0.3
                tz += normal[1] * 0.3

                torch_positions.append((tx, tz, normal))

        # Create torches/braziers
        for i, (tx, tz, normal) in enumerate(torch_positions):
            torch_height = ceiling_height * 0.6

            if primary_source == "braziers":
                # Brazier (floor standing)
                bpy.ops.mesh.primitive_cone_add(
                    vertices=16,
                    radius1=0.4,
                    radius2=0.3,
                    depth=0.6,
                    location=(tx, 0.3, tz)
                )
                brazier = bpy.context.active_object
                brazier.name = f"Brazier_R{room['id']}_{i}"
                brazier.data.materials.append(mat_brazier)
                link_to_collection(brazier)
                torch_height = 0.6
            else:
                # Wall torch
                bpy.ops.mesh.primitive_cylinder_add(
                    vertices=8,
                    radius=0.05,
                    depth=0.4,
                    location=(tx, torch_height, tz)
                )
                torch = bpy.context.active_object
                torch.name = f"Torch_R{room['id']}_{i}"
                torch.rotation_euler.x = math.pi / 6  # Angled up
                torch.data.materials.append(mat_torch_wood)
                link_to_collection(torch)

            # Flame mesh
            bpy.ops.mesh.primitive_uv_sphere_add(
                radius=0.15,
                location=(tx, torch_height + 0.25, tz)
            )
            flame = bpy.context.active_object
            flame.name = f"Flame_R{room['id']}_{i}"
            flame.scale = (0.8, 0.8, 1.5)
            flame.data.materials.append(mat_flame)
            link_to_collection(flame)

            # Point light
            bpy.ops.object.light_add(
                type="POINT",
                location=(tx, torch_height + 0.3, tz)
            )
            light = bpy.context.active_object
            light.name = f"Light_R{room['id']}_{i}"
            light.data.color = light_color
            light.data.energy = 50 * (1 - ambient_darkness * 0.5)
            light.data.shadow_soft_size = 0.3
            light.data.use_shadow = True
            link_to_collection(light)

            lights_created += 1

    print(f"✓ Created {lights_created} {primary_source}")

    # ==========================================================================
    # ADD SPAWN POINT
    # ==========================================================================

    # Player spawn at first room center
    if rooms:
        spawn_room = rooms[0]
        spawn_x = spawn_room["x"] + spawn_room["width"] / 2
        spawn_z = spawn_room["z"] + spawn_room["depth"] / 2

        bpy.ops.object.empty_add(
            type="PLAIN_AXES",
            location=(spawn_x, 1.0, spawn_z)
        )
        spawn = bpy.context.active_object
        spawn.name = "SPAWN_PLAYER"
        spawn.empty_display_size = 0.5
        link_to_collection(spawn)

        print(f"✓ Created spawn point at ({spawn_x:.1f}, {spawn_z:.1f})")

    # ==========================================================================
    # SAVE LIGHTING SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    lighting_blend = stage_dir / "lighting.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(lighting_blend))

    metadata["lights_created"] = lights_created
    metadata["primary_source"] = primary_source
    metadata["ambient_darkness"] = ambient_darkness
    metadata["torch_spacing_m"] = torch_spacing

    print(f"✓ Lighting stage complete")

    return {
        "success": True,
        "outputs": [str(lighting_blend)],
        "metadata": metadata,
        "errors": [],
    }
