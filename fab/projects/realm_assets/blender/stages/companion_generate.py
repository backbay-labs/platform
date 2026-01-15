"""
Companion Generate Stage - Procedural companion mesh generation.

Generates AI agent companion avatars:
- Sprite: Floating magical orb/wisp
- Creature: Cute fantasy creature
- Construct: Small mechanical helper
- Elemental: Energy being/spirit

Each form has personality-driven variations.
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
from pathlib import Path


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    """
    Generate a companion mesh.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    form = params.get("companion.form", "sprite")
    personality = params.get("companion.personality", "curious")
    agent_type = params.get("companion.agent_type", "claude")
    color_hue = params.get("companion.color_hue", 45)
    seed = params.get("companion.seed", 42)

    random.seed(seed)

    # Clear existing objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    # Generate based on form
    generators = {
        "sprite": generate_sprite,
        "creature": generate_creature,
        "construct": generate_construct,
        "elemental": generate_elemental,
    }

    generator = generators.get(form, generate_sprite)
    companion = generator(personality, agent_type, seed)

    # Apply material based on color hue
    apply_companion_material(companion, color_hue, form, personality)

    # Center and scale
    companion.location = (0, 0, 0)

    # Save blend file
    output_path = output_dir / "companion.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(output_path))

    return {
        "success": True,
        "outputs": [str(output_path)],
        "metadata": {
            "form": form,
            "personality": personality,
            "agent_type": agent_type,
            "color_hue": color_hue,
            "seed": seed,
            "vertex_count": len(companion.data.vertices),
            "face_count": len(companion.data.polygons),
        },
    }


def generate_sprite(personality: str, agent_type: str, seed: int) -> bpy.types.Object:
    """Generate a floating magical orb/wisp sprite."""
    random.seed(seed)

    # Core orb
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16, ring_count=12, radius=0.3, location=(0, 0, 0)
    )
    core = bpy.context.active_object
    core.name = "companion_sprite"

    # Add personality-based details
    if personality == "curious":
        # Wide eye-like indentations
        add_eye_shapes(core, size=0.08, spacing=0.15)
    elif personality == "playful":
        # Bouncy antenna
        add_antenna(core, count=2, length=0.2, curl=True)
    elif personality == "serene":
        # Smooth glow rings
        add_orbit_rings(core, count=2, radius=0.4)
    elif personality == "guardian":
        # Protective shell segments
        add_shell_segments(core, count=6)
    elif personality == "diligent":
        # Small focused details
        add_focus_details(core)

    # Add floating particles (small spheres around)
    add_particle_spheres(core, count=random.randint(3, 6), radius=0.5)

    return core


def generate_creature(personality: str, agent_type: str, seed: int) -> bpy.types.Object:
    """Generate a cute fantasy creature companion."""
    random.seed(seed)

    # Body - rounded blob shape
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=12, ring_count=8, radius=0.25, location=(0, 0, 0.15)
    )
    body = bpy.context.active_object
    body.name = "companion_creature"

    # Scale to make it chubby
    body.scale = (1.0, 0.9, 0.8)
    bpy.ops.object.transform_apply(scale=True)

    # Head
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=12, ring_count=8, radius=0.2, location=(0, 0.1, 0.35)
    )
    head = bpy.context.active_object

    # Eyes
    eye_size = 0.06 if personality == "curious" else 0.04
    for x_offset in [-0.08, 0.08]:
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=eye_size,
            location=(x_offset, 0.18, 0.38)
        )

    # Ears/appendages based on personality
    if personality in ["curious", "playful"]:
        # Pointy ears
        for x_offset in [-0.12, 0.12]:
            bpy.ops.mesh.primitive_cone_add(
                vertices=8, radius1=0.05, depth=0.15,
                location=(x_offset, 0.05, 0.5)
            )
            ear = bpy.context.active_object
            ear.rotation_euler = (0.3 if x_offset > 0 else -0.3, 0, 0)

    elif personality == "guardian":
        # Armored crest
        bpy.ops.mesh.primitive_cube_add(size=0.15, location=(0, -0.05, 0.5))
        crest = bpy.context.active_object
        crest.scale = (1.5, 0.3, 0.8)

    # Small legs/feet
    for x_offset in [-0.1, 0.1]:
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=0.06,
            location=(x_offset, 0.05, 0)
        )

    # Tail
    if personality != "guardian":
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=0.08,
            location=(0, -0.25, 0.15)
        )

    # Join all objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()

    return body


def generate_construct(personality: str, agent_type: str, seed: int) -> bpy.types.Object:
    """Generate a small mechanical helper construct."""
    random.seed(seed)

    # Main body - geometric
    bpy.ops.mesh.primitive_cube_add(size=0.3, location=(0, 0, 0.2))
    body = bpy.context.active_object
    body.name = "companion_construct"

    # Bevel the edges
    bpy.ops.object.modifier_add(type="BEVEL")
    body.modifiers["Bevel"].width = 0.02
    body.modifiers["Bevel"].segments = 2
    bpy.ops.object.modifier_apply(modifier="Bevel")

    # Eye/sensor panel
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=0.08, depth=0.02, location=(0, 0.16, 0.25)
    )
    sensor = bpy.context.active_object
    sensor.rotation_euler = (math.pi / 2, 0, 0)

    # Personality-based additions
    if personality == "diligent":
        # Tool arms
        for x_offset in [-0.2, 0.2]:
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.02, depth=0.15,
                location=(x_offset, 0.1, 0.15)
            )
            arm = bpy.context.active_object
            arm.rotation_euler = (math.pi / 4, 0, 0.2 if x_offset > 0 else -0.2)

    elif personality == "curious":
        # Scanning antenna
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.015, depth=0.2, location=(0, 0, 0.45)
        )
        # Antenna tip
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=0.03, location=(0, 0, 0.55)
        )

    elif personality == "guardian":
        # Shield plates
        bpy.ops.mesh.primitive_cube_add(size=0.15, location=(0, 0.2, 0.2))
        shield = bpy.context.active_object
        shield.scale = (1.5, 0.2, 1.2)

    # Hover base
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=0.12, depth=0.05, location=(0, 0, 0)
    )

    # Thruster vents
    for angle in range(0, 360, 90):
        rad = math.radians(angle)
        x = math.cos(rad) * 0.1
        y = math.sin(rad) * 0.1
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.025, depth=0.03, location=(x, y, -0.02)
        )

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()

    return body


def generate_elemental(personality: str, agent_type: str, seed: int) -> bpy.types.Object:
    """Generate an energy being/elemental spirit."""
    random.seed(seed)

    # Core energy form - twisted torus
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.15, minor_radius=0.08,
        major_segments=24, minor_segments=12,
        location=(0, 0, 0.2)
    )
    core = bpy.context.active_object
    core.name = "companion_elemental"

    # Add spiral distortion via mesh editing
    bm = bmesh.new()
    bm.from_mesh(core.data)
    for v in bm.verts:
        # Spiral twist based on height
        angle = v.co.z * 3.0
        dist = math.sqrt(v.co.x ** 2 + v.co.y ** 2)
        v.co.x = dist * math.cos(angle + math.atan2(v.co.y, v.co.x))
        v.co.y = dist * math.sin(angle + math.atan2(v.co.y, v.co.x))
    bm.to_mesh(core.data)
    bm.free()

    # Inner glow core
    bpy.ops.mesh.primitive_ico_sphere_add(
        subdivisions=2, radius=0.1, location=(0, 0, 0.2)
    )
    inner = bpy.context.active_object

    # Personality-based energy patterns
    if personality == "serene":
        # Calm orbiting rings
        for i, z_offset in enumerate([0.1, 0.3]):
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.2 + i * 0.05, minor_radius=0.01,
                location=(0, 0, z_offset)
            )

    elif personality == "playful":
        # Chaotic energy wisps
        for i in range(4):
            angle = i * math.pi / 2
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=8, ring_count=6, radius=0.04,
                location=(
                    math.cos(angle) * 0.25,
                    math.sin(angle) * 0.25,
                    0.15 + random.random() * 0.2
                )
            )

    elif personality == "guardian":
        # Protective energy shield
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=16, ring_count=12, radius=0.35, location=(0, 0, 0.2)
        )
        shield = bpy.context.active_object
        # Make it hollow by scaling inward
        bpy.ops.object.modifier_add(type="SOLIDIFY")
        shield.modifiers["Solidify"].thickness = -0.02

    # Energy tendrils rising up
    for i in range(3):
        angle = i * 2 * math.pi / 3
        create_energy_tendril(
            start=(math.cos(angle) * 0.1, math.sin(angle) * 0.1, 0.3),
            height=0.2 + random.random() * 0.1
        )

    # Join all
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = core
    bpy.ops.object.join()

    return core


# ---------------------------------------------------------------------------
# Helper functions for companion details
# ---------------------------------------------------------------------------

def add_eye_shapes(obj: bpy.types.Object, size: float, spacing: float):
    """Add eye-like indentations to a sprite."""
    for x_offset in [-spacing / 2, spacing / 2]:
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=size,
            location=(x_offset, 0.25, 0.05)
        )


def add_antenna(obj: bpy.types.Object, count: int, length: float, curl: bool):
    """Add antenna to a sprite."""
    for i in range(count):
        x_offset = (i - (count - 1) / 2) * 0.1
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.015, depth=length,
            location=(x_offset, 0, 0.35)
        )
        antenna = bpy.context.active_object
        if curl:
            antenna.rotation_euler = (0.3, 0.2 * (1 if i % 2 else -1), 0)
        # Tip ball
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=8, ring_count=6, radius=0.025,
            location=(x_offset, 0.05 if curl else 0, 0.35 + length / 2)
        )


def add_orbit_rings(obj: bpy.types.Object, count: int, radius: float):
    """Add orbiting rings around a sprite."""
    for i in range(count):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=radius + i * 0.08, minor_radius=0.01,
            major_segments=32, minor_segments=8,
            location=(0, 0, 0)
        )
        ring = bpy.context.active_object
        ring.rotation_euler = (math.pi / 6 * (i + 1), math.pi / 8 * i, 0)


def add_shell_segments(obj: bpy.types.Object, count: int):
    """Add protective shell segments around a sprite."""
    for i in range(count):
        angle = i * 2 * math.pi / count
        bpy.ops.mesh.primitive_cube_add(
            size=0.1,
            location=(math.cos(angle) * 0.35, math.sin(angle) * 0.35, 0)
        )
        segment = bpy.context.active_object
        segment.rotation_euler = (0, 0, angle)
        segment.scale = (0.5, 1.2, 0.8)


def add_focus_details(obj: bpy.types.Object):
    """Add small focused details to a diligent sprite."""
    # Central focusing lens
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=0.08, depth=0.02, location=(0, 0.28, 0)
    )
    lens = bpy.context.active_object
    lens.rotation_euler = (math.pi / 2, 0, 0)

    # Small indicator dots
    for i in range(4):
        angle = i * math.pi / 2
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=6, ring_count=4, radius=0.02,
            location=(math.cos(angle) * 0.25, math.sin(angle) * 0.25, 0)
        )


def add_particle_spheres(obj: bpy.types.Object, count: int, radius: float):
    """Add small floating particle spheres around a companion."""
    for i in range(count):
        angle = random.random() * 2 * math.pi
        z = (random.random() - 0.5) * 0.3
        r = radius * (0.8 + random.random() * 0.4)
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=6, ring_count=4, radius=0.02 + random.random() * 0.02,
            location=(math.cos(angle) * r, math.sin(angle) * r, z)
        )


def create_energy_tendril(start: tuple, height: float):
    """Create a rising energy tendril."""
    bpy.ops.mesh.primitive_cone_add(
        vertices=8, radius1=0.03, radius2=0.01, depth=height,
        location=(start[0], start[1], start[2] + height / 2)
    )


def apply_companion_material(
    obj: bpy.types.Object, color_hue: float, form: str, personality: str
):
    """Apply material based on companion form and personality."""
    mat = bpy.data.materials.new(name=f"companion_{form}_{personality}")
    mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    for node in nodes:
        nodes.remove(node)

    # Create nodes
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (400, 0)

    principled = nodes.new("ShaderNodeBsdfPrincipled")
    principled.location = (0, 0)

    # Convert hue to RGB (simplified HSV to RGB)
    hue = color_hue / 360.0
    r, g, b = hsv_to_rgb(hue, 0.7, 0.9)

    principled.inputs["Base Color"].default_value = (r, g, b, 1.0)
    principled.inputs["Roughness"].default_value = 0.3

    # Form-specific material adjustments
    if form == "sprite":
        principled.inputs["Emission Color"].default_value = (r, g, b, 1.0)
        principled.inputs["Emission Strength"].default_value = 2.0
        principled.inputs["Alpha"].default_value = 0.85
        mat.blend_method = "BLEND"

    elif form == "elemental":
        principled.inputs["Emission Color"].default_value = (r * 1.2, g * 1.2, b * 1.2, 1.0)
        principled.inputs["Emission Strength"].default_value = 3.0
        principled.inputs["Alpha"].default_value = 0.7
        mat.blend_method = "BLEND"

    elif form == "construct":
        principled.inputs["Metallic"].default_value = 0.8
        principled.inputs["Roughness"].default_value = 0.2
        # Add slight emission for sensors
        principled.inputs["Emission Color"].default_value = (r, g, b, 1.0)
        principled.inputs["Emission Strength"].default_value = 0.5

    elif form == "creature":
        principled.inputs["Subsurface Weight"].default_value = 0.2
        principled.inputs["Roughness"].default_value = 0.6

    links.new(principled.outputs["BSDF"], output.inputs["Surface"])

    # Apply material
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def hsv_to_rgb(h: float, s: float, v: float) -> tuple:
    """Convert HSV to RGB."""
    if s == 0.0:
        return (v, v, v)
    i = int(h * 6.0)
    f = (h * 6.0) - i
    p = v * (1.0 - s)
    q = v * (1.0 - s * f)
    t = v * (1.0 - s * (1.0 - f))
    i = i % 6
    if i == 0:
        return (v, t, p)
    if i == 1:
        return (q, v, p)
    if i == 2:
        return (p, v, t)
    if i == 3:
        return (p, q, v)
    if i == 4:
        return (t, p, v)
    if i == 5:
        return (v, p, q)
    return (v, v, v)
