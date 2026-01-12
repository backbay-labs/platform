"""
Hazards Stage - Add traps and hazards.

Adds:
- Spike traps
- Pit traps
- Pressure plates (trigger markers)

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
    """Execute the hazards stage."""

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

    # Load layout scene (we branch from layout, not props, to avoid dependency issues)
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
    random.seed(seed + 100)  # Offset to get different positions than props

    # Get hazards parameters
    hazard_params = params.get("hazards", {})
    num_spike_traps = hazard_params.get("spike_traps", 2)
    num_pit_traps = hazard_params.get("pit_traps", 1)
    num_pressure_plates = hazard_params.get("pressure_plates", 3)
    marked_with_triggers = hazard_params.get("marked_with_triggers", True)

    # Load layout data for room positions
    layout_json = bpy.context.scene.get("dungeon_layout", "{}")
    layout_data = json.loads(layout_json)
    rooms = layout_data.get("rooms", [])
    corridors = layout_data.get("corridors", [])

    if not rooms:
        rooms = [{"x": -5, "z": -5, "width": 10, "depth": 10}]

    # ==========================================================================
    # CREATE MATERIALS
    # ==========================================================================

    def create_material(name: str, color: Tuple[float, ...], roughness: float = 0.7):
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*color, 1.0)
            bsdf.inputs["Roughness"].default_value = roughness
        return mat

    mat_metal_dark = create_material("Hazard_Metal", (0.15, 0.14, 0.13), 0.4)
    mat_stone_trap = create_material("Hazard_Stone", (0.1, 0.09, 0.08), 0.85)

    # ==========================================================================
    # CREATE HAZARDS COLLECTION
    # ==========================================================================

    hazards_collection = bpy.data.collections.new("Hazards")
    bpy.context.scene.collection.children.link(hazards_collection)

    def link_to_collection(obj):
        if obj.name in bpy.context.scene.collection.objects:
            bpy.context.scene.collection.objects.unlink(obj)
        hazards_collection.objects.link(obj)

    def get_random_room_position(margin: float = 2.0) -> Tuple[float, float]:
        room = random.choice(rooms)
        x = random.uniform(room["x"] + margin, room["x"] + room["width"] - margin)
        z = random.uniform(room["z"] + margin, room["z"] + room["depth"] - margin)
        return x, z

    hazards_created = 0
    triggers_created = 0

    # ==========================================================================
    # CREATE SPIKE TRAPS
    # ==========================================================================

    for i in range(num_spike_traps):
        x, z = get_random_room_position()

        # Trap base plate
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(x, -0.05, z)
        )
        base = bpy.context.active_object
        base.name = f"SpikeTrap_{i}_Base"
        base.scale = (1.5, 0.1, 1.5)
        bpy.ops.object.transform_apply(scale=True)
        base.data.materials.append(mat_stone_trap)
        link_to_collection(base)

        # Spikes (retracted position)
        for sx in range(-2, 3):
            for sz in range(-2, 3):
                spike_x = x + sx * 0.3
                spike_z = z + sz * 0.3
                bpy.ops.mesh.primitive_cone_add(
                    vertices=8,
                    radius1=0.08,
                    radius2=0,
                    depth=0.5,
                    location=(spike_x, 0.25, spike_z)
                )
                spike = bpy.context.active_object
                spike.name = f"SpikeTrap_{i}_Spike_{sx}_{sz}"
                spike.data.materials.append(mat_metal_dark)
                link_to_collection(spike)

        # Trigger marker
        if marked_with_triggers:
            bpy.ops.object.empty_add(
                type="CUBE",
                location=(x, 0.5, z)
            )
            trigger = bpy.context.active_object
            trigger.name = f"TRIGGER_SPIKE_{i}"
            trigger.scale = (1.5, 1.0, 1.5)
            trigger["hazard_type"] = "spike_trap"
            trigger["damage"] = 25
            link_to_collection(trigger)
            triggers_created += 1

        hazards_created += 1

    print(f"✓ Created {num_spike_traps} spike traps")

    # ==========================================================================
    # CREATE PIT TRAPS
    # ==========================================================================

    for i in range(num_pit_traps):
        x, z = get_random_room_position(margin=3.0)

        # Pit hole (visual marker - actual geometry would be a hole)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=1.2,
            depth=0.1,
            location=(x, -0.05, z)
        )
        pit = bpy.context.active_object
        pit.name = f"PitTrap_{i}_Edge"
        pit.data.materials.append(mat_stone_trap)
        link_to_collection(pit)

        # Dark interior (simulated depth)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=1.0,
            depth=0.05,
            location=(x, -0.1, z)
        )
        pit_dark = bpy.context.active_object
        pit_dark.name = f"PitTrap_{i}_Dark"
        mat_pit = create_material(f"PitTrap_{i}_Dark", (0.01, 0.01, 0.01), 1.0)
        pit_dark.data.materials.append(mat_pit)
        link_to_collection(pit_dark)

        # Trigger marker
        if marked_with_triggers:
            bpy.ops.object.empty_add(
                type="SPHERE",
                location=(x, 0, z)
            )
            trigger = bpy.context.active_object
            trigger.name = f"TRIGGER_PIT_{i}"
            trigger.scale = (1.2, 2.0, 1.2)
            trigger["hazard_type"] = "pit_trap"
            trigger["damage"] = 50
            trigger["fall_depth"] = 5.0
            link_to_collection(trigger)
            triggers_created += 1

        hazards_created += 1

    print(f"✓ Created {num_pit_traps} pit traps")

    # ==========================================================================
    # CREATE PRESSURE PLATES
    # ==========================================================================

    for i in range(num_pressure_plates):
        x, z = get_random_room_position()

        # Pressure plate
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(x, 0.02, z)
        )
        plate = bpy.context.active_object
        plate.name = f"PressurePlate_{i}"
        plate.scale = (0.8, 0.04, 0.8)
        bpy.ops.object.transform_apply(scale=True)
        plate.data.materials.append(mat_stone_trap)
        link_to_collection(plate)

        # Trigger marker
        if marked_with_triggers:
            bpy.ops.object.empty_add(
                type="PLAIN_AXES",
                location=(x, 0.1, z)
            )
            trigger = bpy.context.active_object
            trigger.name = f"TRIGGER_PLATE_{i}"
            trigger.scale = (0.8, 0.5, 0.8)
            trigger["hazard_type"] = "pressure_plate"
            trigger["triggers"] = f"unknown_{i}"  # Would be linked to other hazards
            link_to_collection(trigger)
            triggers_created += 1

        hazards_created += 1

    print(f"✓ Created {num_pressure_plates} pressure plates")

    # ==========================================================================
    # SAVE HAZARDS SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    hazards_blend = stage_dir / "hazards.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(hazards_blend))

    metadata["hazards_created"] = hazards_created
    metadata["triggers_created"] = triggers_created
    metadata["spike_traps"] = num_spike_traps
    metadata["pit_traps"] = num_pit_traps
    metadata["pressure_plates"] = num_pressure_plates

    print(f"✓ Hazards stage complete: {hazards_created} hazards, {triggers_created} triggers")

    return {
        "success": True,
        "outputs": [str(hazards_blend)],
        "metadata": metadata,
        "errors": [],
    }
