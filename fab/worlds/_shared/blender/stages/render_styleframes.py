"""
Styleframe Render Stage

Blender stage script for generating theme validation styleframes.
Run by fab-world after the materials/lighting stages.

Usage in world.yaml:
  - id: styleframes
    type: blender
    script: ../_shared/blender/stages/render_styleframes.py
    requires: [lighting]
    outputs: ["styleframes/*.png", "styleframes/manifest.json"]

Environment Variables:
  FAB_THEME_ID: Theme ID to load (from fab/themes/)
  FAB_THEME_PATH: Explicit path to theme.yaml
  FAB_STYLEFRAME_QUICK: Set to "1" for quick mode (fewer samples)
  FAB_OUTPUT_DIR: Output directory for styleframes
"""

import json
import math
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

# Blender must be imported when running inside Blender
try:
    import bpy
    import mathutils
except ImportError:
    print("Error: This script must be run inside Blender")
    sys.exit(1)


def load_theme_config():
    """Load theme configuration from environment or default."""
    theme_path = os.environ.get("FAB_THEME_PATH")
    theme_id = os.environ.get("FAB_THEME_ID")

    if theme_path:
        # Load from explicit path
        import yaml

        with open(theme_path) as f:
            return yaml.safe_load(f)
    elif theme_id:
        # Load from fab/themes directory
        # Find project root (go up from current blend file)
        blend_dir = Path(bpy.data.filepath).parent
        project_root = blend_dir

        # Walk up to find fab/themes
        for _ in range(10):
            themes_dir = project_root / "fab" / "themes"
            if themes_dir.exists():
                theme_path = themes_dir / theme_id / "theme.yaml"
                if theme_path.exists():
                    import yaml

                    with open(theme_path) as f:
                        return yaml.safe_load(f)
            project_root = project_root.parent

    # Return minimal defaults if no theme found
    print("Warning: No theme found, using defaults")
    return {
        "theme_id": "default",
        "palette": {
            "dominant": {"hex": "#E8E4DF"},
            "secondary": {"hex": "#2D2D2D"},
            "accent": {"hex": "#00FFCC"},
        },
        "seeds": {"master_seed": 42},
        "gates": {"styleframe": {"min_frames": 6}},
    }


def get_output_dir():
    """Get output directory for styleframes."""
    output_dir = os.environ.get("FAB_OUTPUT_DIR")
    if output_dir:
        return Path(output_dir)

    # Default to styleframes/ next to blend file
    blend_dir = Path(bpy.data.filepath).parent
    return blend_dir / "styleframes"


def is_quick_mode():
    """Check if quick mode is enabled."""
    return os.environ.get("FAB_STYLEFRAME_QUICK", "0") == "1"


def setup_cycles_for_determinism(samples: int, seed: int):
    """Configure Cycles for deterministic rendering."""
    scene = bpy.context.scene

    # Use Cycles
    scene.render.engine = "CYCLES"

    # CPU only for determinism
    scene.cycles.device = "CPU"

    # Fixed seed
    scene.cycles.seed = seed

    # Samples and denoising
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True

    # Disable adaptive sampling for consistency
    scene.cycles.use_adaptive_sampling = False

    # Other determinism settings
    scene.cycles.use_progressive_refine = False
    scene.render.use_persistent_data = False


def get_scene_bounds():
    """Calculate bounding box of all mesh objects in scene."""
    min_corner = mathutils.Vector((float("inf"),) * 3)
    max_corner = mathutils.Vector((float("-inf"),) * 3)

    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        if not obj.visible_get():
            continue

        # Get world-space bounding box
        bbox_corners = [obj.matrix_world @ mathutils.Vector(corner) for corner in obj.bound_box]

        for corner in bbox_corners:
            min_corner.x = min(min_corner.x, corner.x)
            min_corner.y = min(min_corner.y, corner.y)
            min_corner.z = min(min_corner.z, corner.z)
            max_corner.x = max(max_corner.x, corner.x)
            max_corner.y = max(max_corner.y, corner.y)
            max_corner.z = max(max_corner.z, corner.z)

    center = (min_corner + max_corner) / 2
    size = max_corner - min_corner

    return center, size


def create_camera(name: str, focal_length: int = 35) -> bpy.types.Object:
    """Create a camera with the given settings."""
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = focal_length
    cam_data.clip_start = 0.1
    cam_data.clip_end = 1000

    cam_obj = bpy.data.objects.new(name, cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)

    return cam_obj


def position_camera_for_view(cam_obj, view_type: str, center, size):
    """Position camera based on view type."""
    max_dim = max(size.x, size.y, size.z)
    distance = max_dim * 2.5

    if view_type == "wide_establishing":
        # 3/4 high angle view
        angle = math.radians(45)
        height = max_dim * 1.5
        cam_obj.location = (
            center.x + distance * math.cos(angle),
            center.y + distance * math.sin(angle),
            center.z + height,
        )
        cam_obj.data.lens = 24

    elif view_type == "medium_corner":
        # Medium height corner
        angle = math.radians(30)
        height = max_dim * 0.8
        cam_obj.location = (
            center.x + distance * 0.7 * math.cos(angle),
            center.y + distance * 0.7 * math.sin(angle),
            center.z + height,
        )
        cam_obj.data.lens = 35

    elif view_type == "close_material":
        # Close-up on a surface
        cam_obj.location = (
            center.x + max_dim * 0.5,
            center.y + max_dim * 0.5,
            center.z + max_dim * 0.3,
        )
        cam_obj.data.lens = 50

    elif view_type == "lighting_mood":
        # Side view emphasizing lighting
        cam_obj.location = (
            center.x + distance * 0.8,
            center.y,
            center.z + max_dim * 0.5,
        )
        cam_obj.data.lens = 35

    elif view_type == "clay_render":
        # Similar to establishing but will have material override
        angle = math.radians(60)
        height = max_dim * 1.2
        cam_obj.location = (
            center.x + distance * 0.9 * math.cos(angle),
            center.y + distance * 0.9 * math.sin(angle),
            center.z + height,
        )
        cam_obj.data.lens = 35

    else:
        # Default: front 3/4
        cam_obj.location = (
            center.x + distance,
            center.y + distance * 0.5,
            center.z + max_dim * 0.6,
        )
        cam_obj.data.lens = 35

    # Point camera at center
    direction = center - cam_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()


def create_clay_material():
    """Create a white clay material for silhouette renders."""
    mat = bpy.data.materials.new("STYLEFRAME_CLAY")
    mat.use_nodes = True

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Clear default nodes
    nodes.clear()

    # Create principled BSDF
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)
    bsdf.inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.9
    bsdf.inputs["Specular IOR Level"].default_value = 0.0

    # Output node
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (300, 0)

    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])

    return mat


def apply_clay_override():
    """Apply clay material to all mesh objects."""
    clay_mat = create_clay_material()

    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue

        # Store original materials for potential restoration
        obj["_original_materials"] = [
            slot.material.name if slot.material else "" for slot in obj.material_slots
        ]

        # Apply clay material
        obj.data.materials.clear()
        obj.data.materials.append(clay_mat)


def restore_original_materials():
    """Restore original materials after clay render."""
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue

        if "_original_materials" not in obj:
            continue

        original_names = obj["_original_materials"]
        obj.data.materials.clear()

        for mat_name in original_names:
            if mat_name and mat_name in bpy.data.materials:
                obj.data.materials.append(bpy.data.materials[mat_name])
            else:
                obj.data.materials.append(None)


def render_view(
    view_id: str,
    output_path: Path,
    samples: int,
    resolution: tuple[int, int],
    theme_config: dict,
    center,
    size,
    use_clay: bool = False,
):
    """Render a single styleframe view."""
    scene = bpy.context.scene

    # Create camera for this view
    cam_name = f"styleframe_{view_id}"
    if cam_name in bpy.data.objects:
        cam_obj = bpy.data.objects[cam_name]
    else:
        cam_obj = create_camera(cam_name)

    position_camera_for_view(cam_obj, view_id, center, size)

    # Set as active camera
    scene.camera = cam_obj

    # Configure render
    scene.render.resolution_x = resolution[0]
    scene.render.resolution_y = resolution[1]
    scene.render.filepath = str(output_path)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # Setup Cycles
    seed = theme_config.get("seeds", {}).get("master_seed", 42)
    setup_cycles_for_determinism(samples, seed)

    # Apply clay override if needed
    if use_clay:
        apply_clay_override()

    # Render
    print(f"Rendering {view_id} to {output_path}...")
    bpy.ops.render.render(write_still=True)

    # Restore materials after clay render
    if use_clay:
        restore_original_materials()


def main():
    """Main entry point for styleframe rendering."""
    print("=" * 60)
    print("Styleframe Render Stage")
    print("=" * 60)

    # Load configuration
    theme_config = load_theme_config()
    output_dir = get_output_dir()
    quick_mode = is_quick_mode()

    print(f"Theme: {theme_config.get('theme_id', 'unknown')}")
    print(f"Output: {output_dir}")
    print(f"Quick mode: {quick_mode}")

    # Create output directory
    output_dir.mkdir(parents=True, exist_ok=True)

    # Get scene bounds for camera positioning
    center, size = get_scene_bounds()
    print(f"Scene center: {center}, size: {size}")

    # Define views to render
    views = [
        {"id": "wide_establishing", "samples": 128, "resolution": (1024, 1024)},
        {"id": "medium_corner", "samples": 128, "resolution": (1024, 1024)},
        {"id": "close_material", "samples": 256, "resolution": (1024, 1024)},
        {"id": "lighting_mood", "samples": 128, "resolution": (1024, 1024)},
        {"id": "clay_render", "samples": 64, "resolution": (1024, 1024), "clay": True},
    ]

    # Reduce samples in quick mode
    if quick_mode:
        for view in views:
            view["samples"] = max(16, view["samples"] // 4)

    # Render each view
    manifest = {
        "schema_version": "1.0",
        "theme_id": theme_config.get("theme_id"),
        "blend_file": bpy.data.filepath,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "quick_mode": quick_mode,
        "views": [],
    }

    for view in views:
        view_id = view["id"]
        output_path = output_dir / f"{view_id}.png"

        try:
            render_view(
                view_id=view_id,
                output_path=output_path,
                samples=view["samples"],
                resolution=view["resolution"],
                theme_config=theme_config,
                center=center,
                size=size,
                use_clay=view.get("clay", False),
            )

            manifest["views"].append(
                {
                    "id": view_id,
                    "path": str(output_path),
                    "samples": view["samples"],
                    "success": output_path.exists(),
                }
            )
        except Exception as e:
            print(f"Error rendering {view_id}: {e}")
            manifest["views"].append(
                {
                    "id": view_id,
                    "path": str(output_path),
                    "success": False,
                    "error": str(e),
                }
            )

    # Write manifest
    manifest_path = output_dir / "styleframe_manifest.json"
    with open(manifest_path, "w") as f:
        json.dump(manifest, f, indent=2)

    print("=" * 60)
    print(f"Styleframes complete: {len([v for v in manifest['views'] if v.get('success')])} / {len(views)}")
    print(f"Manifest: {manifest_path}")
    print("=" * 60)


if __name__ == "__main__":
    main()
