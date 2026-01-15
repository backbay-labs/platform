"""
Vehicle Generation Stage - Create procedural vehicles.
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
        r, g, b = hsv_to_rgb((hue % 360) / 360.0, 0.5, 0.75)
        bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.4
        bsdf.inputs["Roughness"].default_value = 0.4
    return material


def _join_objects(objects: list[bpy.types.Object]) -> bpy.types.Object:
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    return objects[0]


def _generate_car(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    body = bpy.context.active_object
    body.scale = (1.2 * scale, 0.6 * scale, 0.3 * scale)
    body.location = (0, 0, 0.3 * scale)

    bpy.ops.mesh.primitive_cube_add(size=1.0)
    cabin = bpy.context.active_object
    cabin.scale = (0.6 * scale, 0.5 * scale, 0.25 * scale)
    cabin.location = (0, 0, 0.65 * scale)

    wheels = []
    wheel_positions = [
        (0.7 * scale, 0.45 * scale, 0.1 * scale),
        (-0.7 * scale, 0.45 * scale, 0.1 * scale),
        (0.7 * scale, -0.45 * scale, 0.1 * scale),
        (-0.7 * scale, -0.45 * scale, 0.1 * scale),
    ]
    for pos in wheel_positions:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.18 * scale, depth=0.2 * scale)
        wheel = bpy.context.active_object
        wheel.rotation_euler = (1.5708, 0, 0)
        wheel.location = pos
        wheels.append(wheel)

    return _join_objects([body, cabin] + wheels)


def _generate_drone(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.3 * scale)
    core = bpy.context.active_object

    arms = []
    arm_positions = [
        (0.6 * scale, 0, 0),
        (-0.6 * scale, 0, 0),
        (0, 0.6 * scale, 0),
        (0, -0.6 * scale, 0),
    ]
    for pos in arm_positions:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.05 * scale, depth=0.8 * scale)
        arm = bpy.context.active_object
        arm.rotation_euler = (0, 0, 1.5708)
        arm.location = pos
        arms.append(arm)

    rotors = []
    for pos in arm_positions:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.22 * scale, depth=0.05 * scale)
        rotor = bpy.context.active_object
        rotor.location = (pos[0], pos[1], 0.1 * scale)
        rotors.append(rotor)

    return _join_objects([core] + arms + rotors)


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    vehicle_type = params.get("vehicle.type", "car")
    style = params.get("vehicle.style", "futuristic")
    color_hue = params.get("vehicle.color_hue", 220)
    scale = params.get("vehicle.scale", 1.0)
    seed = params.get("vehicle.seed", 42)

    random.seed(seed)
    _clear_scene()

    generators = {
        "car": _generate_car,
        "drone": _generate_drone,
    }

    generator = generators.get(vehicle_type, _generate_car)
    obj = generator(scale)

    material = _material_from_hue("vehicle_material", color_hue)
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "vehicle.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "vehicle_type": vehicle_type,
            "style": style,
            "vertex_count": len(obj.data.vertices),
            "face_count": len(obj.data.polygons),
        },
    }
