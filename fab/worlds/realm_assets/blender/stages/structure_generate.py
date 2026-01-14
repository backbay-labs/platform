"""
Structure Generation Stage - Create procedural realm structures.

Generates low-poly stylized structures based on type and style parameters:
- Spire: Tall architectural towers
- Garden: Organic crystalline plants
- Crystal: Prismatic formations
- Beacon: Signal/light towers
- Monument: Achievement sculptures
- Nexus: Central hub forms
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
from mathutils import Vector, Matrix


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    """
    Main stage execution.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    structure_type = params.get("structure.type", "spire")
    style = params.get("structure.style", "mystical")
    complexity = params.get("structure.complexity", 0.5)
    color_hue = params.get("structure.color_hue", 45)
    seed = params.get("structure.seed", 42)

    # Set random seed for reproducibility
    random.seed(seed)

    # Clear existing objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    # Generate structure based on type
    generators = {
        "spire": generate_spire,
        "garden": generate_garden,
        "crystal": generate_crystal,
        "beacon": generate_beacon,
        "monument": generate_monument,
        "nexus": generate_nexus,
        "portal": generate_portal,
        "archive": generate_archive,
    }

    generator = generators.get(structure_type, generate_spire)
    structure_obj = generator(complexity, style, seed)

    # Apply style-based material
    apply_material(structure_obj, style, color_hue)

    # Export stage blend
    blend_path = output_dir / "structure.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "structure_type": structure_type,
            "style": style,
            "vertex_count": len(structure_obj.data.vertices),
            "face_count": len(structure_obj.data.polygons),
        },
    }


def generate_spire(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate a tall architectural tower."""
    random.seed(seed)

    # Base parameters from complexity
    segments = int(6 + complexity * 10)  # 6-16 segments
    height = 3.0 + complexity * 2.0  # 3-5 units tall
    taper = 0.3 + complexity * 0.2  # How much it tapers

    # Create main spire body
    bpy.ops.mesh.primitive_cone_add(
        vertices=segments,
        radius1=0.5,
        radius2=0.5 * (1 - taper),
        depth=height,
        location=(0, 0, height / 2),
    )
    spire = bpy.context.active_object
    spire.name = "Spire"

    # Add detail rings based on complexity
    num_rings = int(2 + complexity * 4)
    for i in range(num_rings):
        ring_height = (i + 1) / (num_rings + 1) * height
        ring_radius = 0.5 * (1 - (ring_height / height) * taper) * 1.2

        bpy.ops.mesh.primitive_torus_add(
            major_radius=ring_radius,
            minor_radius=0.03 + complexity * 0.02,
            major_segments=segments,
            minor_segments=8,
            location=(0, 0, ring_height),
        )
        ring = bpy.context.active_object
        ring.name = f"Ring_{i}"

        # Join with main spire
        bpy.ops.object.select_all(action="DESELECT")
        ring.select_set(True)
        spire.select_set(True)
        bpy.context.view_layer.objects.active = spire
        bpy.ops.object.join()

    # Add top ornament
    top_height = height + 0.3
    bpy.ops.mesh.primitive_ico_sphere_add(
        subdivisions=2,
        radius=0.15 + complexity * 0.1,
        location=(0, 0, top_height),
    )
    ornament = bpy.context.active_object
    ornament.name = "Ornament"

    # Join ornament
    bpy.ops.object.select_all(action="DESELECT")
    ornament.select_set(True)
    spire.select_set(True)
    bpy.context.view_layer.objects.active = spire
    bpy.ops.object.join()

    return spire


def generate_garden(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate organic crystalline plants."""
    random.seed(seed)

    # Create base mound
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16,
        ring_count=8,
        radius=0.5,
        location=(0, 0, 0.25),
    )
    base = bpy.context.active_object
    base.name = "Garden"

    # Flatten the bottom
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(base.data)
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z = 0
    bmesh.update_edit_mesh(base.data)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Add crystal growths
    num_crystals = int(5 + complexity * 10)
    for i in range(num_crystals):
        angle = random.uniform(0, math.pi * 2)
        dist = random.uniform(0.1, 0.4)
        height = random.uniform(0.3, 0.8 + complexity * 0.5)

        x = math.cos(angle) * dist
        y = math.sin(angle) * dist
        z = 0.2 + height / 2

        bpy.ops.mesh.primitive_cone_add(
            vertices=5 + int(complexity * 3),
            radius1=0.05 + random.uniform(0, 0.05),
            radius2=0.01,
            depth=height,
            location=(x, y, z),
        )
        crystal = bpy.context.active_object

        # Random tilt
        crystal.rotation_euler.x = random.uniform(-0.3, 0.3)
        crystal.rotation_euler.y = random.uniform(-0.3, 0.3)

        # Join with base
        bpy.ops.object.select_all(action="DESELECT")
        crystal.select_set(True)
        base.select_set(True)
        bpy.context.view_layer.objects.active = base
        bpy.ops.object.join()

    return base


def generate_crystal(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate prismatic crystal formations."""
    random.seed(seed)

    # Main central crystal
    bpy.ops.mesh.primitive_cone_add(
        vertices=6,
        radius1=0.3,
        radius2=0.05,
        depth=1.5 + complexity,
        location=(0, 0, 0.75 + complexity / 2),
    )
    crystal = bpy.context.active_object
    crystal.name = "Crystal"

    # Add bottom point
    bpy.ops.mesh.primitive_cone_add(
        vertices=6,
        radius1=0.05,
        radius2=0.3,
        depth=0.5,
        location=(0, 0, -0.25),
    )
    bottom = bpy.context.active_object
    bpy.ops.object.select_all(action="DESELECT")
    bottom.select_set(True)
    crystal.select_set(True)
    bpy.context.view_layer.objects.active = crystal
    bpy.ops.object.join()

    # Add surrounding smaller crystals
    num_small = int(4 + complexity * 6)
    for i in range(num_small):
        angle = (i / num_small) * math.pi * 2 + random.uniform(-0.2, 0.2)
        dist = 0.3 + random.uniform(0, 0.2)
        height = 0.5 + random.uniform(0, 0.5) * complexity

        x = math.cos(angle) * dist
        y = math.sin(angle) * dist

        bpy.ops.mesh.primitive_cone_add(
            vertices=6,
            radius1=0.1 + random.uniform(0, 0.05),
            radius2=0.02,
            depth=height,
            location=(x, y, height / 2),
        )
        small = bpy.context.active_object

        # Tilt outward
        small.rotation_euler.x = math.cos(angle) * 0.3
        small.rotation_euler.y = math.sin(angle) * 0.3

        bpy.ops.object.select_all(action="DESELECT")
        small.select_set(True)
        crystal.select_set(True)
        bpy.context.view_layer.objects.active = crystal
        bpy.ops.object.join()

    return crystal


def generate_beacon(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate signal/light tower."""
    random.seed(seed)

    height = 2.0 + complexity

    # Base pillar
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=8,
        radius=0.2,
        depth=height * 0.7,
        location=(0, 0, height * 0.35),
    )
    beacon = bpy.context.active_object
    beacon.name = "Beacon"

    # Light housing
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=12,
        ring_count=8,
        radius=0.25 + complexity * 0.1,
        location=(0, 0, height * 0.7 + 0.15),
    )
    light = bpy.context.active_object
    bpy.ops.object.select_all(action="DESELECT")
    light.select_set(True)
    beacon.select_set(True)
    bpy.context.view_layer.objects.active = beacon
    bpy.ops.object.join()

    # Signal rings
    num_rings = int(2 + complexity * 2)
    for i in range(num_rings):
        ring_radius = 0.4 + i * 0.15
        bpy.ops.mesh.primitive_torus_add(
            major_radius=ring_radius,
            minor_radius=0.02,
            major_segments=16,
            minor_segments=6,
            location=(0, 0, height * 0.7 + 0.15),
            rotation=(math.pi / 2, 0, 0),
        )
        ring = bpy.context.active_object
        bpy.ops.object.select_all(action="DESELECT")
        ring.select_set(True)
        beacon.select_set(True)
        bpy.context.view_layer.objects.active = beacon
        bpy.ops.object.join()

    return beacon


def generate_monument(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate achievement sculpture."""
    random.seed(seed)

    # Base pedestal
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.25))
    monument = bpy.context.active_object
    monument.name = "Monument"
    monument.scale = (0.6, 0.6, 0.25)
    bpy.ops.object.transform_apply(scale=True)

    # Main form - abstract star shape
    bpy.ops.mesh.primitive_ico_sphere_add(
        subdivisions=1,
        radius=0.4 + complexity * 0.2,
        location=(0, 0, 0.8 + complexity * 0.3),
    )
    form = bpy.context.active_object

    # Extrude faces for star effect
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(form.data)
    for face in bm.faces:
        center = face.calc_center_median()
        for v in face.verts:
            direction = (v.co - center).normalized()
            v.co += direction * (0.1 + complexity * 0.1)
    bmesh.update_edit_mesh(form.data)
    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.object.select_all(action="DESELECT")
    form.select_set(True)
    monument.select_set(True)
    bpy.context.view_layer.objects.active = monument
    bpy.ops.object.join()

    return monument


def generate_nexus(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate central hub form."""
    random.seed(seed)

    # Core sphere
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16,
        ring_count=12,
        radius=0.4,
        location=(0, 0, 0.6),
    )
    nexus = bpy.context.active_object
    nexus.name = "Nexus"

    # Orbital rings
    num_rings = int(2 + complexity * 2)
    for i in range(num_rings):
        radius = 0.6 + i * 0.15
        bpy.ops.mesh.primitive_torus_add(
            major_radius=radius,
            minor_radius=0.03,
            major_segments=24,
            minor_segments=8,
            location=(0, 0, 0.6),
            rotation=(math.pi / 3 * i, math.pi / 4 * i, 0),
        )
        ring = bpy.context.active_object
        bpy.ops.object.select_all(action="DESELECT")
        ring.select_set(True)
        nexus.select_set(True)
        bpy.context.view_layer.objects.active = nexus
        bpy.ops.object.join()

    # Base platform
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=6,
        radius=0.5,
        depth=0.1,
        location=(0, 0, 0.05),
    )
    base = bpy.context.active_object
    bpy.ops.object.select_all(action="DESELECT")
    base.select_set(True)
    nexus.select_set(True)
    bpy.context.view_layer.objects.active = nexus
    bpy.ops.object.join()

    return nexus


def generate_portal(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate dimensional gateway."""
    random.seed(seed)

    # Main ring
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.8,
        minor_radius=0.1,
        major_segments=24,
        minor_segments=12,
        location=(0, 0, 1.0),
        rotation=(math.pi / 2, 0, 0),
    )
    portal = bpy.context.active_object
    portal.name = "Portal"

    # Inner vortex disc
    bpy.ops.mesh.primitive_circle_add(
        vertices=24,
        radius=0.7,
        fill_type="NGON",
        location=(0, 0, 1.0),
        rotation=(math.pi / 2, 0, 0),
    )
    vortex = bpy.context.active_object
    bpy.ops.object.select_all(action="DESELECT")
    vortex.select_set(True)
    portal.select_set(True)
    bpy.context.view_layer.objects.active = portal
    bpy.ops.object.join()

    # Support pillars
    for angle in [0, math.pi]:
        x = math.cos(angle) * 0.9
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=6,
            radius=0.08,
            depth=1.8,
            location=(x, 0, 0.9),
        )
        pillar = bpy.context.active_object
        bpy.ops.object.select_all(action="DESELECT")
        pillar.select_set(True)
        portal.select_set(True)
        bpy.context.view_layer.objects.active = portal
        bpy.ops.object.join()

    return portal


def generate_archive(complexity: float, style: str, seed: int) -> bpy.types.Object:
    """Generate knowledge repository structure."""
    random.seed(seed)

    # Main cube structure
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    archive = bpy.context.active_object
    archive.name = "Archive"

    # Bevel edges
    bpy.ops.object.modifier_add(type="BEVEL")
    archive.modifiers["Bevel"].width = 0.05
    archive.modifiers["Bevel"].segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")

    # Floating data fragments
    num_fragments = int(4 + complexity * 8)
    for i in range(num_fragments):
        angle = random.uniform(0, math.pi * 2)
        dist = 0.8 + random.uniform(0, 0.3)
        height = 0.3 + random.uniform(0, 0.8)

        x = math.cos(angle) * dist
        y = math.sin(angle) * dist

        bpy.ops.mesh.primitive_cube_add(
            size=0.1 + random.uniform(0, 0.05),
            location=(x, y, height),
            rotation=(random.uniform(0, math.pi), random.uniform(0, math.pi), 0),
        )
        fragment = bpy.context.active_object
        bpy.ops.object.select_all(action="DESELECT")
        fragment.select_set(True)
        archive.select_set(True)
        bpy.context.view_layer.objects.active = archive
        bpy.ops.object.join()

    return archive


def apply_material(obj: bpy.types.Object, style: str, color_hue: float):
    """Apply style-based material to object."""
    # Create material
    mat = bpy.data.materials.new(name=f"Realm_{style}")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    nodes.clear()

    # Create nodes
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (400, 0)

    principled = nodes.new("ShaderNodeBsdfPrincipled")
    principled.location = (0, 0)

    # Style-based colors
    hue = color_hue / 360.0
    style_settings = {
        "dark": {"saturation": 0.4, "value": 0.2, "emission": 0.3, "metallic": 0.8},
        "light": {"saturation": 0.3, "value": 0.9, "emission": 0.5, "metallic": 0.2},
        "mystical": {"saturation": 0.7, "value": 0.5, "emission": 0.8, "metallic": 0.5},
        "technical": {"saturation": 0.2, "value": 0.4, "emission": 0.4, "metallic": 0.9},
        "organic": {"saturation": 0.6, "value": 0.4, "emission": 0.2, "metallic": 0.1},
        "abstract": {"saturation": 0.8, "value": 0.6, "emission": 0.6, "metallic": 0.4},
    }

    settings = style_settings.get(style, style_settings["mystical"])

    # Convert HSV to RGB
    import colorsys
    r, g, b = colorsys.hsv_to_rgb(hue, settings["saturation"], settings["value"])

    principled.inputs["Base Color"].default_value = (r, g, b, 1.0)
    principled.inputs["Metallic"].default_value = settings["metallic"]
    principled.inputs["Roughness"].default_value = 0.3

    # Emission for glow
    er, eg, eb = colorsys.hsv_to_rgb(hue, settings["saturation"] * 0.8, 1.0)
    principled.inputs["Emission Color"].default_value = (er, eg, eb, 1.0)
    principled.inputs["Emission Strength"].default_value = settings["emission"]

    # Connect nodes
    links.new(principled.outputs["BSDF"], output.inputs["Surface"])

    # Assign material
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)
