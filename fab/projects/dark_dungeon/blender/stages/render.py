"""
Render Stage - Render preview images of the dungeon.

Renders:
- Beauty passes from multiple angles
- Depth passes

Implements the standard Fab World stage contract.
"""

from pathlib import Path
from typing import Any, Dict, Mapping
import math


def execute(
    *,
    run_dir: Path,
    stage_dir: Path,
    inputs: Mapping[str, Path],
    params: Dict[str, Any],
    manifest: Dict[str, Any],
) -> Dict[str, Any]:
    """Execute the render stage."""

    errors = []
    metadata = {}

    try:
        import bpy
    except ImportError:
        return {
            "success": False,
            "outputs": [],
            "metadata": {},
            "errors": ["Blender Python (bpy) not available"],
        }

    # Load lighting scene
    lighting_dir = inputs.get("lighting")
    if not lighting_dir:
        errors.append("Missing 'lighting' stage input")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    lighting_blend = lighting_dir / "lighting.blend"
    if not lighting_blend.exists():
        errors.append(f"Lighting blend not found: {lighting_blend}")
        return {"success": False, "outputs": [], "metadata": {}, "errors": errors}

    bpy.ops.wm.open_mainfile(filepath=str(lighting_blend))

    # Create output directories
    beauty_dir = stage_dir / "beauty"
    depth_dir = stage_dir / "depth"
    beauty_dir.mkdir(parents=True, exist_ok=True)
    depth_dir.mkdir(parents=True, exist_ok=True)

    outputs = []

    # ==========================================================================
    # CONFIGURE RENDER SETTINGS
    # ==========================================================================

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64  # Lower for preview
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.film_transparent = False

    # ==========================================================================
    # CREATE RENDER CAMERA
    # ==========================================================================

    # Find spawn point for camera position reference
    spawn_pos = (0, 0, 0)
    for obj in bpy.data.objects:
        if obj.name == "SPAWN_PLAYER":
            spawn_pos = tuple(obj.location)
            break

    # Create camera
    camera_data = bpy.data.cameras.new("RenderCamera")
    camera_obj = bpy.data.objects.new("RenderCamera", camera_data)
    bpy.context.scene.collection.objects.link(camera_obj)
    scene.camera = camera_obj

    camera_data.lens = 35
    camera_data.clip_end = 100

    # ==========================================================================
    # RENDER FROM MULTIPLE ANGLES
    # ==========================================================================

    render_angles = [
        ("front", (spawn_pos[0], spawn_pos[2] + 8, 3), (-0.3, 0, 0)),
        ("top", (spawn_pos[0], spawn_pos[2], 15), (-math.pi/2, 0, 0)),
        ("corner", (spawn_pos[0] + 6, spawn_pos[2] + 6, 4), (-0.4, 0, 0.7)),
    ]

    renders_completed = 0

    for name, position, rotation in render_angles:
        camera_obj.location = position
        camera_obj.rotation_euler = rotation

        # Render beauty
        scene.render.filepath = str(beauty_dir / f"{name}.png")
        scene.render.image_settings.file_format = "PNG"
        bpy.ops.render.render(write_still=True)
        outputs.append(scene.render.filepath)
        renders_completed += 1

        print(f"✓ Rendered {name} beauty pass")

    # ==========================================================================
    # RENDER DEPTH PASS
    # ==========================================================================

    # Configure for depth output
    scene.use_nodes = True
    tree = scene.node_tree
    links = tree.links

    # Clear existing nodes
    for node in tree.nodes:
        tree.nodes.remove(node)

    # Create nodes for depth output
    render_layers = tree.nodes.new("CompositorNodeRLayers")
    normalize = tree.nodes.new("CompositorNodeNormalize")
    output = tree.nodes.new("CompositorNodeOutputFile")

    output.base_path = str(depth_dir)
    output.file_slots[0].path = "depth_"

    links.new(render_layers.outputs["Depth"], normalize.inputs[0])
    links.new(normalize.outputs[0], output.inputs[0])

    # Render one depth pass
    camera_obj.location = render_angles[0][1]
    camera_obj.rotation_euler = render_angles[0][2]
    bpy.ops.render.render()

    outputs.append(str(depth_dir / "depth_0001.png"))
    print("✓ Rendered depth pass")

    # ==========================================================================
    # METADATA
    # ==========================================================================

    metadata["renders_completed"] = renders_completed
    metadata["resolution"] = f"{scene.render.resolution_x}x{scene.render.resolution_y}"
    metadata["samples"] = scene.cycles.samples

    print(f"✓ Render stage complete: {renders_completed} renders")

    return {
        "success": True,
        "outputs": outputs,
        "metadata": metadata,
        "errors": [],
    }
