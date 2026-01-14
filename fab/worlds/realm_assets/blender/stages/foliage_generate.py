"""
Foliage/Rock Generation Stage - Create environment scatter assets.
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
import bmesh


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
        bsdf.inputs["Roughness"].default_value = 0.7
        for spec_key in ("Specular", "Specular IOR Level", "Specular IOR"):
            if spec_key in bsdf.inputs:
                bsdf.inputs[spec_key].default_value = 0.2
                break
    return material


def _join_objects(objects: list[bpy.types.Object]) -> bpy.types.Object:
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    return objects[0]


def _generate_tree(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(radius=0.08 * scale, depth=1.2 * scale)
    trunk = bpy.context.active_object
    trunk.location = (0, 0, 0.6 * scale)

    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.45 * scale, subdivisions=2)
    canopy = bpy.context.active_object
    canopy.location = (0, 0, 1.3 * scale)

    return _join_objects([trunk, canopy])


def _generate_bush(scale: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.5 * scale, subdivisions=2)
    bush = bpy.context.active_object
    bush.location = (0, 0, 0.5 * scale)
    return bush


def _generate_rock(scale: float) -> bpy.types.Object:
    mesh = bpy.data.meshes.new("rock_mesh")
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5 * scale)

    for vert in bm.verts:
        offset = random.uniform(-0.08, 0.08) * scale
        vert.co += vert.normal * offset

    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("Rock", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (0, 0, 0.5 * scale)
    return obj


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    foliage_type = params.get("foliage.type", "tree")
    style = params.get("foliage.style", "alien")
    color_hue = params.get("foliage.color_hue", 110)
    scale = params.get("foliage.scale", 1.0)
    seed = params.get("foliage.seed", 42)

    random.seed(seed)
    _clear_scene()

    generators = {
        "tree": _generate_tree,
        "bush": _generate_bush,
        "rock": _generate_rock,
    }

    generator = generators.get(foliage_type, _generate_tree)
    obj = generator(scale)

    material = _material_from_hue("foliage_material", color_hue)
    if obj.data.materials:
        obj.data.materials[0] = material
    else:
        obj.data.materials.append(material)

    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "foliage.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "foliage_type": foliage_type,
            "style": style,
            "vertex_count": len(obj.data.vertices),
            "face_count": len(obj.data.polygons),
        },
    }
