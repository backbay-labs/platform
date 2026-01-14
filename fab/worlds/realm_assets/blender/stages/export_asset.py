"""
Export Asset Stage - Export generated assets to GLB/GLTF.

Handles:
- GLB export with Draco compression
- Proper UV mapping
- Material baking if needed
- LOD generation
"""

import bpy
from pathlib import Path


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


def execute(context=None, *, run_dir=None, stage_dir=None, inputs=None, params=None, manifest=None):
    """
    Export the generated asset.

    Args:
        context: Stage execution context with params, inputs, output_dir
    """
    context = _coerce_context(context, run_dir=run_dir, stage_dir=stage_dir, inputs=inputs, params=params, manifest=manifest)

    params = context["params"]
    inputs = context["inputs"]
    output_dir = context["output_dir"]
    run_dir = context.get("run_dir")

    output_format = params.get("output.format", "glb")
    draco = params.get("output.draco_compression", True)

    # Find input blend file from previous stage
    input_stage = None
    for stage_id, stage_dir in inputs.items():
        blend_files = list(Path(stage_dir).glob("*.blend"))
        if blend_files:
            input_stage = blend_files[0]
            break

    if input_stage:
        bpy.ops.wm.open_mainfile(filepath=str(input_stage))

    # Select all mesh objects
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.select_set(True)

    if not bpy.context.selected_objects:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["No mesh objects to export"],
        }

    # Determine output path
    output_name = "asset"
    for stage_id in inputs.keys():
        if "structure" in stage_id:
            output_name = "structure"
        elif "companion" in stage_id:
            output_name = "companion"
        elif "terrain" in stage_id:
            output_name = "terrain"
        elif "spaceship" in stage_id:
            output_name = "spaceship"
        elif "props" in stage_id:
            output_name = "props"
        elif "corridor" in stage_id:
            output_name = "corridor"
        elif "weapon" in stage_id:
            output_name = "weapon"
        elif "vehicle" in stage_id:
            output_name = "vehicle"
        elif "foliage" in stage_id:
            output_name = "foliage"
        break

    export_dir = Path(run_dir) / "exports" if run_dir else output_dir
    export_dir.mkdir(parents=True, exist_ok=True)
    output_path = export_dir / f"{output_name}.{output_format}"

    # Export settings (filter to operator-supported keys for current Blender).
    export_settings = {
        "filepath": str(output_path),
        "use_selection": True,
        "export_format": "GLB" if output_format == "glb" else "GLTF_SEPARATE",
        "export_texcoords": True,
        "export_normals": True,
        "export_materials": "EXPORT",
        "export_vertex_color": True,
        "export_cameras": False,
        "export_lights": False,
        "export_apply": True,
    }

    # Add Draco compression if enabled
    if draco and output_format == "glb":
        export_settings["export_draco_mesh_compression_enable"] = True
        export_settings["export_draco_mesh_compression_level"] = 6

    # Export
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    supported_keys = {prop.identifier for prop in props}
    vertex_color_prop = props.get("export_vertex_color") if "export_vertex_color" in supported_keys else None
    if vertex_color_prop and vertex_color_prop.type == "ENUM":
        export_settings["export_vertex_color"] = "ACTIVE" if export_settings["export_vertex_color"] else "NONE"
    filtered_settings = {
        key: value for key, value in export_settings.items() if key in supported_keys
    }
    bpy.ops.export_scene.gltf(**filtered_settings)

    # Get stats
    total_verts = sum(len(obj.data.vertices) for obj in bpy.context.selected_objects if obj.type == "MESH")
    total_faces = sum(len(obj.data.polygons) for obj in bpy.context.selected_objects if obj.type == "MESH")

    return {
        "success": True,
        "outputs": [str(output_path)],
        "metadata": {
            "format": output_format,
            "draco_compression": draco,
            "vertex_count": total_verts,
            "face_count": total_faces,
            "file_size_bytes": output_path.stat().st_size if output_path.exists() else 0,
        },
    }
