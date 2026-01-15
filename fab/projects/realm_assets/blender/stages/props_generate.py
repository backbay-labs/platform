"""
Sci-fi Props Generation Stage - Create procedural props.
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

import random
from colorsys import hsv_to_rgb

import bpy


def _clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def _material_from_hue(name: str, hue: float) -> bpy.types.Material:
    material = bpy.data.materials.new(name=name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        r, g, b = hsv_to_rgb((hue % 360) / 360.0, 0.6, 0.8)
        bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.3
        bsdf.inputs["Roughness"].default_value = 0.4
    return material


def _join_objects(objects: list[bpy.types.Object]) -> bpy.types.Object:
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    return objects[0]


def _generate_crate(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    base = bpy.context.active_object
    base.scale = (scale, scale, scale)
    bevel = base.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = 0.03 * scale
    bevel.segments = 2

    bpy.ops.mesh.primitive_cube_add(size=0.6)
    panel = bpy.context.active_object
    panel.location = (0, 0, 0.3 * scale)
    panel.scale = (scale, scale, 0.3 * scale)

    return _join_objects([base, panel])


def _generate_console(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.2)
    base = bpy.context.active_object
    base.scale = (scale, scale, 0.5 * scale)

    bpy.ops.mesh.primitive_cube_add(size=0.6)
    screen = bpy.context.active_object
    screen.location = (0, -0.15 * scale, 0.45 * scale)
    screen.scale = (0.9 * scale, 0.15 * scale, 0.6 * scale)

    bpy.ops.mesh.primitive_cube_add(size=0.8)
    keyboard = bpy.context.active_object
    keyboard.location = (0, 0.2 * scale, 0.2 * scale)
    keyboard.scale = (0.9 * scale, 0.3 * scale, 0.1 * scale)

    return _join_objects([base, screen, keyboard])


def _generate_barrel(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.35 * scale, depth=0.9 * scale)
    barrel = bpy.context.active_object

    bpy.ops.mesh.primitive_torus_add(major_radius=0.36 * scale, minor_radius=0.03 * scale)
    ring_top = bpy.context.active_object
    ring_top.location = (0, 0, 0.35 * scale)

    bpy.ops.mesh.primitive_torus_add(major_radius=0.36 * scale, minor_radius=0.03 * scale)
    ring_bottom = bpy.context.active_object
    ring_bottom.location = (0, 0, -0.35 * scale)

    return _join_objects([barrel, ring_top, ring_bottom])


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    prop_type = params.get("props.type", "crate")
    style = params.get("props.style", "industrial")
    color_hue = params.get("props.color_hue", 210)
    scale = params.get("props.scale", 1.0)
    seed = params.get("props.seed", 42)

    random.seed(seed)
    _clear_scene()

    generators = {
        "crate": _generate_crate,
        "console": _generate_console,
        "barrel": _generate_barrel,
    }

    generator = generators.get(prop_type, _generate_crate)
    obj = generator(scale)

    material = _material_from_hue("prop_material", color_hue)
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "props.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "prop_type": prop_type,
            "style": style,
            "vertex_count": len(obj.data.vertices),
            "face_count": len(obj.data.polygons),
        },
    }
