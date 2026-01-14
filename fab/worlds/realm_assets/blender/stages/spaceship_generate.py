"""
Spaceship Generation Stage - Create procedural spaceships.

Wraps the vendored SpaceshipGenerator add-on to produce game-ready meshes.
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

from pathlib import Path
import sys

import bpy


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    """
    Generate a procedural spaceship and save a stage blend.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    output_dir = context["output_dir"]

    random_seed = params.get("spaceship.random_seed", "")
    seed_value = params.get("spaceship.seed", 42)

    num_hull_segments_min = params.get("spaceship.hull_segments_min", 3)
    num_hull_segments_max = params.get("spaceship.hull_segments_max", 6)
    create_asymmetry_segments = params.get("spaceship.create_asymmetry_segments", True)
    num_asymmetry_segments_min = params.get("spaceship.asymmetry_segments_min", 1)
    num_asymmetry_segments_max = params.get("spaceship.asymmetry_segments_max", 5)
    create_face_detail = params.get("spaceship.create_face_detail", True)
    allow_horizontal_symmetry = params.get("spaceship.allow_horizontal_symmetry", True)
    allow_vertical_symmetry = params.get("spaceship.allow_vertical_symmetry", False)
    apply_bevel_modifier = params.get("spaceship.apply_bevel_modifier", True)
    assign_materials = params.get("spaceship.assign_materials", True)

    # Clear existing objects
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    # Import vendored generator
    module_dir = Path(__file__).resolve().parents[4] / "blender" / "third_party" / "spaceship_generator"
    if str(module_dir) not in sys.path:
        sys.path.insert(0, str(module_dir))

    try:
        import spaceship_generator as sg
    except Exception as exc:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": [f"Failed to import spaceship generator: {exc}"],
        }

    seed_arg = random_seed if random_seed else str(seed_value)

    obj = sg.generate_spaceship(
        seed_arg,
        num_hull_segments_min,
        num_hull_segments_max,
        create_asymmetry_segments,
        num_asymmetry_segments_min,
        num_asymmetry_segments_max,
        create_face_detail,
        allow_horizontal_symmetry,
        allow_vertical_symmetry,
        apply_bevel_modifier,
        assign_materials,
    )

    # Export stage blend
    output_dir.mkdir(parents=True, exist_ok=True)
    blend_path = output_dir / "spaceship.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    return {
        "success": True,
        "outputs": [str(blend_path)],
        "metadata": {
            "seed": seed_arg,
            "object_name": obj.name if obj else "Spaceship",
            "vertex_count": len(obj.data.vertices) if obj else 0,
            "face_count": len(obj.data.polygons) if obj else 0,
        },
    }
