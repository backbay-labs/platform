"""
Props Stage - Add dungeon props and decorations.

Adds:
- Barrels and crates
- Bone piles
- Chains
- Treasure chests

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
    """Execute the props stage."""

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

    # Load architecture scene
    arch_dir = inputs.get("architecture")
    if not arch_dir:
        errors.append("Missing 'architecture' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    arch_blend = arch_dir / "architecture.blend"
    if not arch_blend.exists():
        errors.append(f"Architecture blend not found: {arch_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(arch_blend))

    # Re-seed RNG
    seed = manifest.get("determinism", {}).get("seed", 42)
    random.seed(seed)

    # Get props parameters
    props_params = params.get("props", {})
    num_barrels = props_params.get("barrels", 12)
    num_crates = props_params.get("crates", 8)
    num_bone_piles = props_params.get("bone_piles", 6)
    num_chains = props_params.get("chains", 4)
    num_chests = props_params.get("treasure_chests", 2)

    # Load layout data for room positions
    layout_json = bpy.context.scene.get("dungeon_layout", "{}")
    layout_data = json.loads(layout_json)
    rooms = layout_data.get("rooms", [])

    if not rooms:
        print("Warning: No rooms found in layout")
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

    mat_wood = create_material("Prop_Wood", (0.25, 0.15, 0.08), 0.8)
    mat_metal = create_material("Prop_Metal", (0.3, 0.28, 0.25), 0.5)
    mat_bone = create_material("Prop_Bone", (0.85, 0.82, 0.75), 0.6)
    mat_gold = create_material("Prop_Gold", (0.9, 0.7, 0.2), 0.3)

    # ==========================================================================
    # CREATE PROPS COLLECTION
    # ==========================================================================

    props_collection = bpy.data.collections.new("Props")
    bpy.context.scene.collection.children.link(props_collection)

    def link_to_collection(obj):
        if obj.name in bpy.context.scene.collection.objects:
            bpy.context.scene.collection.objects.unlink(obj)
        props_collection.objects.link(obj)

    def get_random_room_position(margin: float = 1.5) -> Tuple[float, float]:
        room = random.choice(rooms)
        x = random.uniform(room["x"] + margin, room["x"] + room["width"] - margin)
        z = random.uniform(room["z"] + margin, room["z"] + room["depth"] - margin)
        return x, z

    props_created = 0

    # ==========================================================================
    # CREATE BARRELS
    # ==========================================================================

    for i in range(num_barrels):
        x, z = get_random_room_position()
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16,
            radius=0.4,
            depth=1.0,
            location=(x, 0.5, z)
        )
        barrel = bpy.context.active_object
        barrel.name = f"Barrel_{i}"
        barrel.data.materials.append(mat_wood)

        # Add metal bands
        for band_y in [0.2, 0.8]:
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.41,
                minor_radius=0.03,
                location=(x, band_y, z)
            )
            band = bpy.context.active_object
            band.name = f"Barrel_{i}_Band_{int(band_y*10)}"
            band.rotation_euler.x = math.pi / 2
            band.data.materials.append(mat_metal)
            link_to_collection(band)

        link_to_collection(barrel)
        props_created += 1

    print(f"✓ Created {num_barrels} barrels")

    # ==========================================================================
    # CREATE CRATES
    # ==========================================================================

    for i in range(num_crates):
        x, z = get_random_room_position()
        size = random.uniform(0.6, 1.0)
        bpy.ops.mesh.primitive_cube_add(
            size=size,
            location=(x, size/2, z)
        )
        crate = bpy.context.active_object
        crate.name = f"Crate_{i}"
        crate.rotation_euler.y = random.uniform(0, math.pi/4)
        crate.data.materials.append(mat_wood)
        link_to_collection(crate)
        props_created += 1

    print(f"✓ Created {num_crates} crates")

    # ==========================================================================
    # CREATE BONE PILES
    # ==========================================================================

    for i in range(num_bone_piles):
        x, z = get_random_room_position()

        # Create pile of elongated bones
        for j in range(random.randint(3, 6)):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8,
                radius=0.05,
                depth=random.uniform(0.3, 0.6),
                location=(
                    x + random.uniform(-0.3, 0.3),
                    random.uniform(0.03, 0.15),
                    z + random.uniform(-0.3, 0.3)
                )
            )
            bone = bpy.context.active_object
            bone.name = f"Bone_{i}_{j}"
            bone.rotation_euler = (
                random.uniform(0, math.pi),
                random.uniform(0, 2*math.pi),
                random.uniform(0, math.pi)
            )
            bone.data.materials.append(mat_bone)
            link_to_collection(bone)

        # Add a skull
        bpy.ops.mesh.primitive_uv_sphere_add(
            radius=0.12,
            location=(x, 0.12, z)
        )
        skull = bpy.context.active_object
        skull.name = f"Skull_{i}"
        skull.scale = (1, 0.8, 1.2)
        skull.data.materials.append(mat_bone)
        link_to_collection(skull)
        props_created += 1

    print(f"✓ Created {num_bone_piles} bone piles")

    # ==========================================================================
    # CREATE CHAINS
    # ==========================================================================

    ceiling_height = layout_data.get("ceiling_height", 4.0)

    for i in range(num_chains):
        x, z = get_random_room_position()
        chain_length = random.uniform(1.5, 3.0)

        # Create chain links
        for j in range(int(chain_length * 4)):
            link_y = ceiling_height - 0.2 - j * 0.25
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.08,
                minor_radius=0.02,
                location=(x, link_y, z)
            )
            link = bpy.context.active_object
            link.name = f"Chain_{i}_Link_{j}"
            # Alternate rotation for chain links
            if j % 2 == 0:
                link.rotation_euler.x = math.pi / 2
            link.data.materials.append(mat_metal)
            link_to_collection(link)

        props_created += 1

    print(f"✓ Created {num_chains} chains")

    # ==========================================================================
    # CREATE TREASURE CHESTS
    # ==========================================================================

    for i in range(num_chests):
        x, z = get_random_room_position()

        # Chest body
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(x, 0.3, z)
        )
        chest_body = bpy.context.active_object
        chest_body.name = f"Chest_{i}_Body"
        chest_body.scale = (0.6, 0.3, 0.4)
        bpy.ops.object.transform_apply(scale=True)
        chest_body.data.materials.append(mat_wood)
        link_to_collection(chest_body)

        # Chest lid (half cylinder)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16,
            radius=0.4,
            depth=0.6,
            location=(x, 0.6, z)
        )
        chest_lid = bpy.context.active_object
        chest_lid.name = f"Chest_{i}_Lid"
        chest_lid.rotation_euler.y = math.pi / 2
        chest_lid.scale.z = 0.5
        bpy.ops.object.transform_apply(scale=True, rotation=True)

        # Delete bottom half
        bpy.ops.object.mode_set(mode="EDIT")
        import bmesh
        bm = bmesh.from_edit_mesh(chest_lid.data)
        verts_to_delete = [v for v in bm.verts if v.co.z < -0.01]
        bmesh.ops.delete(bm, geom=verts_to_delete, context="VERTS")
        bmesh.update_edit_mesh(chest_lid.data)
        bpy.ops.object.mode_set(mode="OBJECT")

        chest_lid.data.materials.append(mat_wood)
        link_to_collection(chest_lid)

        # Gold trim
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(x, 0.3, z + 0.21)
        )
        trim = bpy.context.active_object
        trim.name = f"Chest_{i}_Trim"
        trim.scale = (0.62, 0.05, 0.02)
        bpy.ops.object.transform_apply(scale=True)
        trim.data.materials.append(mat_gold)
        link_to_collection(trim)

        props_created += 1

    print(f"✓ Created {num_chests} treasure chests")

    # ==========================================================================
    # SAVE PROPS SCENE
    # ==========================================================================

    stage_dir.mkdir(parents=True, exist_ok=True)
    props_blend = stage_dir / "props.blend"

    bpy.ops.wm.save_as_mainfile(filepath=str(props_blend))

    metadata["props_created"] = props_created
    metadata["barrels"] = num_barrels
    metadata["crates"] = num_crates
    metadata["bone_piles"] = num_bone_piles
    metadata["chains"] = num_chains
    metadata["treasure_chests"] = num_chests

    print(f"✓ Props stage complete: {props_created} props")

    return {
        "success": True,
        "outputs": [str(props_blend)],
        "metadata": metadata,
        "errors": [],
    }
