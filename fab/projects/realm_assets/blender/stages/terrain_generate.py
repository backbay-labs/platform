"""
Terrain Generate Stage - Procedural terrain feature generation.

Generates terrain elements for floating realms:
- Island: Floating island chunk
- Bridge: Magical bridge/pathway
- Crystal Cluster: Crystal formations
- Pillar: Ancient columns/pillars
- Energy Well: Magical fountain/source
- Rock: Floating boulder/stone

All features designed for modular composition.
"""


def _coerce_context(context, *, run_dir, stage_dir, inputs, params, manifest):
    if context is not None:
        return context
    return {
        "run_dir": run_dir,
        "stage_dir": stage_dir,
        "inputs": inputs or {},
        "params": params or {},
        "manifest": manifest or {},
        "output_dir": stage_dir,
    }

import bpy
import bmesh
import math
import random
from mathutils import Vector, noise
from pathlib import Path


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    """
    Generate a terrain feature mesh.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    feature_type = params.get("terrain.feature_type", "island")
    style = params.get("terrain.style", "floating_islands")
    seed = params.get("terrain.seed", 42)
    scale = params.get("terrain.scale", 1.0)
    detail_level = params.get("terrain.detail_level", "medium")

    random.seed(seed)

    # Clear existing objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    # Detail level affects subdivision
    detail_subdiv = {"low": 1, "medium": 2, "high": 3}.get(detail_level, 2)

    # Generate based on feature type
    generators = {
        "island": generate_island,
        "bridge": generate_bridge,
        "crystal_cluster": generate_crystal_cluster,
        "pillar": generate_pillar,
        "energy_well": generate_energy_well,
        "rock": generate_rock,
    }

    generator = generators.get(feature_type, generate_island)
    terrain = generator(style, seed, detail_subdiv)

    # Apply style-based material
    apply_terrain_material(terrain, style, feature_type)

    # Scale
    terrain.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(scale=True)

    # Center
    terrain.location = (0, 0, 0)

    # Save blend file
    output_path = output_dir / "terrain.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_path))

    return {
        "success": True,
        "outputs": [str(output_path)],
        "metadata": {
            "feature_type": feature_type,
            "style": style,
            "seed": seed,
            "scale": scale,
            "detail_level": detail_level,
            "vertex_count": len(terrain.data.vertices),
            "face_count": len(terrain.data.polygons),
        },
    }


def generate_island(style: str, seed: int, detail: int) -> bpy.types.Object:
    """Generate a floating island chunk."""
    random.seed(seed)

    # Base mesh - flattened sphere
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail + 1, radius=1.0)
    island = bpy.context.active_object
    island.name = "terrain_island"

    # Flatten top, extend bottom
    bm = bmesh.new()
    bm.from_mesh(island.data)

    for v in bm.verts:
        # Flatten the top
        if v.co.z > 0.2:
            v.co.z = 0.2 + (v.co.z - 0.2) * 0.3
        # Extend and taper bottom
        elif v.co.z < -0.2:
            factor = abs(v.co.z + 0.2) / 0.8
            v.co.z = -0.2 - factor * 1.2  # Extend down
            # Taper toward point
            v.co.x *= 1.0 - factor * 0.6
            v.co.y *= 1.0 - factor * 0.6

        # Add noise displacement
        noise_val = noise.noise(Vector((v.co.x * 2, v.co.y * 2, v.co.z * 2 + seed)))
        displacement = 0.1 + abs(v.co.z) * 0.15
        v.co += v.normal * noise_val * displacement

    bm.to_mesh(island.data)
    bm.free()

    # Style-based additions
    if style == "floating_islands":
        # Add rock layers on sides
        add_rock_layers(island, seed)
        # Add grass tufts on top
        add_grass_tufts(island, seed)

    elif style == "crystalline":
        # Add crystal growths
        add_crystal_growths_to_island(island, seed)

    elif style == "organic":
        # Add moss and roots
        add_organic_details(island, seed)

    elif style == "ancient_ruins":
        # Add broken pillar stumps
        add_ruin_fragments(island, seed)

    elif style == "digital_void":
        # Add grid lines effect
        add_digital_grid(island, seed)

    # Join all added objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = island
    bpy.ops.object.join()

    return island


def generate_bridge(style: str, seed: int, detail: int) -> bpy.types.Object:
    """Generate a magical bridge/pathway."""
    random.seed(seed)

    # Base path - curved cylinder
    length = 3.0
    segments = 12 * detail

    # Create curve for bridge path
    curve_data = bpy.data.curves.new("bridge_curve", type="CURVE")
    curve_data.dimensions = "3D"

    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(2)  # 3 points total

    # Slight arc
    points = spline.bezier_points
    points[0].co = (-length / 2, 0, 0)
    points[0].handle_right = (-length / 4, 0, 0.3)
    points[0].handle_left = (-length / 2 - 0.3, 0, 0)

    points[1].co = (0, 0, 0.4)
    points[1].handle_left = (-length / 6, 0, 0.4)
    points[1].handle_right = (length / 6, 0, 0.4)

    points[2].co = (length / 2, 0, 0)
    points[2].handle_left = (length / 4, 0, 0.3)
    points[2].handle_right = (length / 2 + 0.3, 0, 0)

    curve_obj = bpy.data.objects.new("bridge_path", curve_data)
    bpy.context.collection.objects.link(curve_obj)

    # Create bridge deck profile
    bpy.ops.mesh.primitive_cube_add(size=1)
    deck = bpy.context.active_object
    deck.name = "terrain_bridge"
    deck.scale = (0.1, 0.4, 0.05)
    bpy.ops.object.transform_apply(scale=True)

    # Add array and curve modifiers
    array_mod = deck.modifiers.new("Array", "ARRAY")
    array_mod.fit_type = "FIT_CURVE"
    array_mod.curve = curve_obj
    array_mod.use_merge_vertices = True

    curve_mod = deck.modifiers.new("Curve", "CURVE")
    curve_mod.object = curve_obj

    bpy.ops.object.modifier_apply(modifier="Array")
    bpy.ops.object.modifier_apply(modifier="Curve")

    # Delete curve helper
    bpy.data.objects.remove(curve_obj)

    # Add railings
    add_bridge_railings(deck, length, style, seed)

    # Style-based details
    if style == "crystalline":
        # Crystal pillars at ends
        for x in [-length / 2, length / 2]:
            add_crystal_pillar((x, 0, 0), height=0.6, seed=seed)

    elif style == "ancient_ruins":
        # Cracked stone texture, broken sections
        add_bridge_damage(deck, seed)

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = deck
    bpy.ops.object.join()

    return deck


def generate_crystal_cluster(style: str, seed: int, detail: int) -> bpy.types.Object:
    """Generate a crystal formation."""
    random.seed(seed)

    # Central large crystal
    bpy.ops.mesh.primitive_cone_add(
        vertices=6, radius1=0.15, radius2=0.02, depth=0.8,
        location=(0, 0, 0.4)
    )
    main_crystal = bpy.context.active_object
    main_crystal.name = "terrain_crystal_cluster"

    # Add random rotation
    main_crystal.rotation_euler = (
        random.uniform(-0.2, 0.2),
        random.uniform(-0.2, 0.2),
        random.uniform(0, math.pi * 2)
    )

    # Surrounding smaller crystals
    crystal_count = 5 + detail * 2
    for i in range(crystal_count):
        angle = random.uniform(0, math.pi * 2)
        dist = random.uniform(0.2, 0.5)
        height = random.uniform(0.2, 0.5)

        bpy.ops.mesh.primitive_cone_add(
            vertices=6,
            radius1=random.uniform(0.05, 0.12),
            radius2=0.01,
            depth=height,
            location=(
                math.cos(angle) * dist,
                math.sin(angle) * dist,
                height / 2
            )
        )
        crystal = bpy.context.active_object

        # Tilt outward
        crystal.rotation_euler = (
            random.uniform(-0.5, 0.3),
            random.uniform(-0.3, 0.3),
            angle + random.uniform(-0.3, 0.3)
        )

    # Base rock
    bpy.ops.mesh.primitive_ico_sphere_add(
        subdivisions=1, radius=0.3, location=(0, 0, 0)
    )
    base = bpy.context.active_object
    base.scale = (1.2, 1.2, 0.4)

    # Deform base
    bm = bmesh.new()
    bm.from_mesh(base.data)
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z *= 0.5
        noise_val = noise.noise(Vector((v.co.x * 3 + seed, v.co.y * 3, v.co.z * 3)))
        v.co += v.normal * noise_val * 0.05
    bm.to_mesh(base.data)
    bm.free()

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = main_crystal
    bpy.ops.object.join()

    return main_crystal


def generate_pillar(style: str, seed: int, detail: int) -> bpy.types.Object:
    """Generate an ancient column/pillar."""
    random.seed(seed)

    height = 1.5 + random.uniform(-0.3, 0.3)
    radius = 0.15

    # Main column shaft
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=12 + detail * 4, radius=radius, depth=height,
        location=(0, 0, height / 2)
    )
    pillar = bpy.context.active_object
    pillar.name = "terrain_pillar"

    # Column fluting (vertical grooves)
    if style != "digital_void":
        bm = bmesh.new()
        bm.from_mesh(pillar.data)
        for v in bm.verts:
            angle = math.atan2(v.co.y, v.co.x)
            groove = math.sin(angle * 8) * 0.02
            dist = math.sqrt(v.co.x ** 2 + v.co.y ** 2)
            new_dist = dist + groove
            v.co.x = math.cos(angle) * new_dist
            v.co.y = math.sin(angle) * new_dist
        bm.to_mesh(pillar.data)
        bm.free()

    # Base
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=8, radius=radius * 1.5, depth=0.1, location=(0, 0, 0.05)
    )

    # Capital (top)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=8, radius=radius * 1.3, depth=0.1, location=(0, 0, height + 0.05)
    )

    # Style-based modifications
    if style == "ancient_ruins":
        # Break off top section
        add_pillar_damage(pillar, seed)

    elif style == "crystalline":
        # Crystal cap
        bpy.ops.mesh.primitive_cone_add(
            vertices=6, radius1=radius, radius2=0.02, depth=0.3,
            location=(0, 0, height + 0.25)
        )

    elif style == "digital_void":
        # Holographic rings
        for z in [0.3, 0.7, 1.1]:
            bpy.ops.mesh.primitive_torus_add(
                major_radius=radius * 1.5, minor_radius=0.01,
                location=(0, 0, z * height / 1.5)
            )

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = pillar
    bpy.ops.object.join()

    return pillar


def generate_energy_well(style: str, seed: int, detail: int) -> bpy.types.Object:
    """Generate a magical fountain/energy source."""
    random.seed(seed)

    # Base basin
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16 + detail * 4, radius=0.5, depth=0.15, location=(0, 0, 0.075)
    )
    well = bpy.context.active_object
    well.name = "terrain_energy_well"

    # Hollow out the center
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=0.4, depth=0.2, location=(0, 0, 0.1)
    )
    inner = bpy.context.active_object

    # Boolean subtract (or just leave as visual)
    mod = well.modifiers.new("Boolean", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.object = inner
    bpy.context.view_layer.objects.active = well
    bpy.ops.object.modifier_apply(modifier="Boolean")
    bpy.data.objects.remove(inner)

    # Rim decoration
    rim_segments = 8
    for i in range(rim_segments):
        angle = i * 2 * math.pi / rim_segments
        bpy.ops.mesh.primitive_cube_add(
            size=0.08,
            location=(math.cos(angle) * 0.45, math.sin(angle) * 0.45, 0.15)
        )
        ornament = bpy.context.active_object
        ornament.rotation_euler = (0, 0, angle)

    # Central energy column
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=12, radius=0.08, depth=0.6, location=(0, 0, 0.35)
    )

    # Energy rings rising
    for i, z in enumerate([0.3, 0.5, 0.7]):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.15 + i * 0.05, minor_radius=0.02,
            location=(0, 0, z)
        )
        ring = bpy.context.active_object
        ring.rotation_euler = (random.uniform(-0.2, 0.2), random.uniform(-0.2, 0.2), 0)

    # Top energy burst
    bpy.ops.mesh.primitive_ico_sphere_add(
        subdivisions=2, radius=0.12, location=(0, 0, 0.8)
    )

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = well
    bpy.ops.object.join()

    return well


def generate_rock(style: str, seed: int, detail: int) -> bpy.types.Object:
    """Generate a floating boulder/stone."""
    random.seed(seed)

    # Base rock shape
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=0.4)
    rock = bpy.context.active_object
    rock.name = "terrain_rock"

    # Random scale for variety
    rock.scale = (
        random.uniform(0.8, 1.3),
        random.uniform(0.8, 1.3),
        random.uniform(0.6, 1.0)
    )
    bpy.ops.object.transform_apply(scale=True)

    # Deform with noise for rocky appearance
    bm = bmesh.new()
    bm.from_mesh(rock.data)

    for v in bm.verts:
        # Multi-octave noise for natural look
        noise_val = 0
        for octave in range(3):
            freq = 2 ** octave
            amp = 0.15 / freq
            noise_val += noise.noise(Vector((
                v.co.x * freq * 2 + seed,
                v.co.y * freq * 2,
                v.co.z * freq * 2
            ))) * amp

        v.co += v.normal * noise_val

    bm.to_mesh(rock.data)
    bm.free()

    # Style additions
    if style == "organic":
        # Add moss patches
        add_moss_patches(rock, seed)

    elif style == "crystalline":
        # Embed some crystals
        for _ in range(random.randint(2, 4)):
            angle = random.uniform(0, math.pi * 2)
            z = random.uniform(-0.2, 0.3)
            bpy.ops.mesh.primitive_cone_add(
                vertices=6, radius1=0.05, radius2=0.01, depth=0.15,
                location=(
                    math.cos(angle) * 0.35,
                    math.sin(angle) * 0.35,
                    z
                )
            )
            crystal = bpy.context.active_object
            crystal.rotation_euler = (
                random.uniform(-0.5, 0.5),
                random.uniform(-0.5, 0.5),
                angle
            )

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = rock
    bpy.ops.object.join()

    return rock


# ---------------------------------------------------------------------------
# Helper functions for terrain details
# ---------------------------------------------------------------------------

def add_rock_layers(island: bpy.types.Object, seed: int):
    """Add exposed rock layer details to island sides."""
    random.seed(seed + 100)
    for i in range(random.randint(3, 6)):
        angle = random.uniform(0, math.pi * 2)
        z = random.uniform(-0.8, -0.2)
        bpy.ops.mesh.primitive_cube_add(
            size=0.15,
            location=(math.cos(angle) * 0.7, math.sin(angle) * 0.7, z)
        )
        layer = bpy.context.active_object
        layer.scale = (
            random.uniform(1.5, 3.0),
            random.uniform(0.5, 1.0),
            random.uniform(0.3, 0.6)
        )
        layer.rotation_euler = (
            random.uniform(-0.3, 0.3),
            random.uniform(-0.3, 0.3),
            angle
        )


def add_grass_tufts(island: bpy.types.Object, seed: int):
    """Add grass tufts to island top."""
    random.seed(seed + 200)
    for _ in range(random.randint(5, 10)):
        x = random.uniform(-0.6, 0.6)
        y = random.uniform(-0.6, 0.6)
        if x * x + y * y < 0.5:  # Keep on top surface
            bpy.ops.mesh.primitive_cone_add(
                vertices=4, radius1=0.05, radius2=0.01, depth=0.15,
                location=(x, y, 0.25)
            )


def add_crystal_growths_to_island(island: bpy.types.Object, seed: int):
    """Add crystal growths to a crystalline island."""
    random.seed(seed + 300)
    for _ in range(random.randint(3, 7)):
        angle = random.uniform(0, math.pi * 2)
        dist = random.uniform(0.3, 0.8)
        bpy.ops.mesh.primitive_cone_add(
            vertices=6, radius1=0.08, radius2=0.01,
            depth=random.uniform(0.2, 0.4),
            location=(math.cos(angle) * dist, math.sin(angle) * dist, 0.15)
        )


def add_organic_details(island: bpy.types.Object, seed: int):
    """Add organic moss and root details."""
    random.seed(seed + 400)
    # Hanging roots from bottom
    for _ in range(random.randint(4, 8)):
        angle = random.uniform(0, math.pi * 2)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=6, radius=0.02, depth=random.uniform(0.3, 0.6),
            location=(
                math.cos(angle) * random.uniform(0.3, 0.5),
                math.sin(angle) * random.uniform(0.3, 0.5),
                random.uniform(-1.0, -0.5)
            )
        )


def add_ruin_fragments(island: bpy.types.Object, seed: int):
    """Add broken pillar stumps and stone blocks."""
    random.seed(seed + 500)
    for _ in range(random.randint(2, 4)):
        x = random.uniform(-0.5, 0.5)
        y = random.uniform(-0.5, 0.5)
        if x * x + y * y < 0.4:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.08, depth=random.uniform(0.1, 0.25),
                location=(x, y, 0.25)
            )


def add_digital_grid(island: bpy.types.Object, seed: int):
    """Add digital/holographic grid effect."""
    # Add wireframe-style edge loops
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.8, minor_radius=0.01, location=(0, 0, 0)
    )
    for z in [-0.3, 0.1]:
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.6, minor_radius=0.01, location=(0, 0, z)
        )


def add_bridge_railings(bridge: bpy.types.Object, length: float, style: str, seed: int):
    """Add railings to a bridge."""
    random.seed(seed + 600)
    post_count = int(length * 3)

    for side in [-0.18, 0.18]:
        for i in range(post_count):
            x = -length / 2 + (i + 0.5) * length / post_count
            # Approximate Z from bridge curve
            t = (x + length / 2) / length
            z = 0.4 * math.sin(t * math.pi) + 0.05

            bpy.ops.mesh.primitive_cylinder_add(
                vertices=6, radius=0.015, depth=0.2,
                location=(x, side, z + 0.1)
            )


def add_crystal_pillar(location: tuple, height: float, seed: int):
    """Add a crystal pillar at location."""
    bpy.ops.mesh.primitive_cone_add(
        vertices=6, radius1=0.1, radius2=0.02, depth=height,
        location=(location[0], location[1], location[2] + height / 2)
    )


def add_bridge_damage(bridge: bpy.types.Object, seed: int):
    """Add weathering/damage to bridge."""
    random.seed(seed + 700)
    bm = bmesh.new()
    bm.from_mesh(bridge.data)
    for v in bm.verts:
        # Random displacement for worn look
        v.co += Vector((
            random.uniform(-0.01, 0.01),
            random.uniform(-0.01, 0.01),
            random.uniform(-0.01, 0.01)
        ))
    bm.to_mesh(bridge.data)
    bm.free()


def add_pillar_damage(pillar: bpy.types.Object, seed: int):
    """Add damage to make pillar look ancient."""
    random.seed(seed + 800)
    bm = bmesh.new()
    bm.from_mesh(pillar.data)
    for v in bm.verts:
        if v.co.z > 1.0:  # Top section
            # Random breakage
            if random.random() > 0.7:
                v.co.z -= random.uniform(0.1, 0.3)
        # General weathering
        v.co += v.normal * random.uniform(-0.01, 0.01)
    bm.to_mesh(pillar.data)
    bm.free()


def add_moss_patches(rock: bpy.types.Object, seed: int):
    """Add moss patches to organic rocks."""
    random.seed(seed + 900)
    for _ in range(random.randint(3, 6)):
        angle = random.uniform(0, math.pi * 2)
        z = random.uniform(-0.1, 0.3)
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=0.08,
            location=(math.cos(angle) * 0.3, math.sin(angle) * 0.3, z)
        )
        moss = bpy.context.active_object
        moss.scale = (1.5, 1.5, 0.3)


def apply_terrain_material(
    obj: bpy.types.Object, style: str, feature_type: str
):
    """Apply material based on terrain style."""
    mat = bpy.data.materials.new(name=f"terrain_{style}_{feature_type}")
    mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    for node in nodes:
        nodes.remove(node)

    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (400, 0)

    principled = nodes.new("ShaderNodeBsdfPrincipled")
    principled.location = (0, 0)

    # Style-based colors and properties
    style_colors = {
        "floating_islands": (0.4, 0.35, 0.3, 1.0),  # Earthy brown
        "crystalline": (0.6, 0.7, 0.9, 1.0),  # Crystal blue
        "organic": (0.3, 0.5, 0.3, 1.0),  # Mossy green
        "ancient_ruins": (0.5, 0.48, 0.45, 1.0),  # Stone gray
        "digital_void": (0.1, 0.8, 0.9, 1.0),  # Cyan
    }

    color = style_colors.get(style, (0.5, 0.5, 0.5, 1.0))
    principled.inputs["Base Color"].default_value = color
    principled.inputs["Roughness"].default_value = 0.7

    # Style-specific adjustments
    if style == "crystalline":
        principled.inputs["Roughness"].default_value = 0.1
        principled.inputs["IOR"].default_value = 1.5
        if feature_type == "crystal_cluster":
            principled.inputs["Emission Color"].default_value = color
            principled.inputs["Emission Strength"].default_value = 0.5

    elif style == "digital_void":
        principled.inputs["Emission Color"].default_value = color
        principled.inputs["Emission Strength"].default_value = 1.0
        principled.inputs["Roughness"].default_value = 0.0
        principled.inputs["Metallic"].default_value = 0.9

    elif feature_type == "energy_well":
        # Glowing energy well regardless of style
        principled.inputs["Emission Color"].default_value = (0.8, 0.6, 1.0, 1.0)
        principled.inputs["Emission Strength"].default_value = 1.5

    links.new(principled.outputs["BSDF"], output.inputs["Surface"])

    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)
