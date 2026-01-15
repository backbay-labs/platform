"""
Weapon Generation Stage - Create procedural weapons.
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
        r, g, b = hsv_to_rgb((hue % 360) / 360.0, 0.5, 0.7)
        bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.6
        bsdf.inputs["Roughness"].default_value = 0.3
    return material


def _join_objects(objects: list[bpy.types.Object]) -> bpy.types.Object:
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    return objects[0]


def _generate_pistol(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    body = bpy.context.active_object
    body.scale = (0.7 * scale, 0.2 * scale, 0.2 * scale)

    bpy.ops.mesh.primitive_cube_add(size=1.0)
    grip = bpy.context.active_object
    grip.scale = (0.2 * scale, 0.2 * scale, 0.4 * scale)
    grip.location = (-0.2 * scale, 0, -0.3 * scale)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.08 * scale, depth=0.8 * scale)
    barrel = bpy.context.active_object
    barrel.rotation_euler = (0, 1.5708, 0)
    barrel.location = (0.5 * scale, 0, 0)

    return _join_objects([body, grip, barrel])


def _generate_rifle(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    body = bpy.context.active_object
    body.scale = (1.4 * scale, 0.2 * scale, 0.2 * scale)

    bpy.ops.mesh.primitive_cube_add(size=1.0)
    stock = bpy.context.active_object
    stock.scale = (0.4 * scale, 0.2 * scale, 0.2 * scale)
    stock.location = (-1.0 * scale, 0, -0.05 * scale)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.07 * scale, depth=1.8 * scale)
    barrel = bpy.context.active_object
    barrel.rotation_euler = (0, 1.5708, 0)
    barrel.location = (0.7 * scale, 0, 0)

    return _join_objects([body, stock, barrel])


def _generate_melee(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    blade = bpy.context.active_object
    blade.scale = (0.1 * scale, 0.6 * scale, 1.2 * scale)
    blade.location = (0, 0, 0.8 * scale)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.08 * scale, depth=0.6 * scale)
    handle = bpy.context.active_object
    handle.location = (0, 0, 0.1 * scale)

    return _join_objects([blade, handle])


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    weapon_type = params.get("weapon.type", "pistol")
    style = params.get("weapon.style", "futuristic")
    color_hue = params.get("weapon.color_hue", 15)
    scale = params.get("weapon.scale", 1.0)
    seed = params.get("weapon.seed", 42)

    random.seed(seed)
    _clear_scene()

    generators = {
        "pistol": _generate_pistol,
        "rifle": _generate_rifle,
        "melee": _generate_melee,
    }

    generator = generators.get(weapon_type, _generate_pistol)
    obj = generator(scale)

    material = _material_from_hue("weapon_material", color_hue)
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "weapon.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "weapon_type": weapon_type,
            "style": style,
            "vertex_count": len(obj.data.vertices),
            "face_count": len(obj.data.polygons),
        },
    }
