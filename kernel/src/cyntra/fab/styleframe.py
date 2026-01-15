"""
Styleframe Generator

Generates styleframe renders for theme validation before full asset production.
Styleframes are quick proof renders that validate theme adherence early in the pipeline.

Usage:
    from cyntra.fab.styleframe import StyleframeGenerator

    generator = StyleframeGenerator(theme, output_dir)
    result = generator.generate(blend_file)
"""

import json
import logging
import os
import subprocess
from dataclasses import dataclass, field
from datetime import datetime, UTC
from pathlib import Path
from typing import Any

from cyntra.fab.domain.themes.theme import ThemeConfig, load_theme

logger = logging.getLogger(__name__)


@dataclass
class StyleframeView:
    """Configuration for a single styleframe view."""

    id: str
    name: str
    description: str

    # Camera settings
    camera_type: str = "PERSP"  # PERSP, ORTHO
    focal_length: int = 35
    location: tuple[float, float, float] | None = None
    rotation: tuple[float, float, float] | None = None
    target: tuple[float, float, float] | None = None  # Look-at target

    # Render settings
    resolution: tuple[int, int] = (1024, 1024)
    samples: int = 64
    use_denoising: bool = True

    # Overrides
    override_world: str | None = None  # Clay, HDRI, etc.
    override_materials: bool = False  # Replace all materials


# Standard styleframe views
STANDARD_VIEWS = [
    StyleframeView(
        id="wide_establishing",
        name="Wide Establishing Shot",
        description="Full scene from corner at 3/4 angle",
        focal_length=24,
        samples=128,
    ),
    StyleframeView(
        id="medium_corner",
        name="Medium Corner Shot",
        description="Medium shot from corner showing depth",
        focal_length=35,
        samples=128,
    ),
    StyleframeView(
        id="close_material",
        name="Close Material Detail",
        description="Close-up of key material surfaces",
        focal_length=50,
        samples=256,
    ),
    StyleframeView(
        id="lighting_mood",
        name="Lighting Mood Shot",
        description="View emphasizing lighting and atmosphere",
        focal_length=35,
        samples=128,
    ),
    StyleframeView(
        id="clay_render",
        name="Clay Render",
        description="White material override for silhouette check",
        focal_length=35,
        samples=64,
        override_materials=True,
    ),
    StyleframeView(
        id="camera_movement",
        name="Camera Movement Test",
        description="Frame from animated camera path",
        focal_length=35,
        samples=64,
    ),
]


@dataclass
class StyleframeResult:
    """Result from styleframe generation."""

    success: bool
    output_dir: Path
    views: list[dict[str, Any]] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    timing_ms: int = 0
    manifest_path: Path | None = None


class StyleframeGenerator:
    """
    Generates styleframe renders for theme validation.

    Styleframes are quick proof renders that help validate:
    - Color palette adherence
    - Lighting mood compliance
    - Material appearance
    - Silhouette/shape language
    """

    def __init__(
        self,
        theme: ThemeConfig | Path | str,
        output_dir: Path | str,
        views: list[StyleframeView] | None = None,
        blender_executable: str | None = None,
    ):
        """
        Initialize styleframe generator.

        Args:
            theme: ThemeConfig instance or path to theme
            output_dir: Directory for output renders
            views: Custom views to render (uses STANDARD_VIEWS if None)
            blender_executable: Path to Blender executable
        """
        # Load theme if path provided
        if isinstance(theme, (str, Path)):
            self.theme = load_theme(Path(theme))
        else:
            self.theme = theme

        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)

        self.views = views or self._get_theme_views()
        self.blender_executable = blender_executable or self._find_blender()

    def _find_blender(self) -> str:
        """Find Blender executable."""
        # Check environment variable
        env_blender = os.environ.get("FAB_BLENDER") or os.environ.get("FAB_BLENDER_BIN")
        if env_blender:
            return env_blender

        # macOS default location
        mac_path = Path("/Applications/Blender.app/Contents/MacOS/Blender")
        if mac_path.exists():
            return str(mac_path)

        # Fall back to PATH
        return "blender"

    def _get_theme_views(self) -> list[StyleframeView]:
        """Get views based on theme configuration."""
        views = list(STANDARD_VIEWS)

        # Add theme-specific views based on gates config
        gates = self.theme.gates.get("styleframe", {})
        required_views = gates.get("required_views", [])

        # Map required view names to StyleframeView instances
        view_map = {v.id: v for v in STANDARD_VIEWS}

        result = []
        for view_id in required_views:
            if view_id in view_map:
                result.append(view_map[view_id])

        # If no specific views configured, use all standard views
        return result if result else views

    def generate(
        self,
        blend_file: Path | str,
        camera_collection: str | None = None,
        quick_mode: bool = False,
    ) -> StyleframeResult:
        """
        Generate styleframe renders from a Blender file.

        Args:
            blend_file: Path to .blend file
            camera_collection: Name of collection containing cameras
            quick_mode: Use lower samples for faster iteration

        Returns:
            StyleframeResult with render paths and status
        """
        blend_file = Path(blend_file)
        if not blend_file.exists():
            return StyleframeResult(
                success=False,
                output_dir=self.output_dir,
                errors=[f"Blend file not found: {blend_file}"],
            )

        start_time = datetime.now(UTC)

        # Create manifest
        manifest = {
            "schema_version": "1.0",
            "theme_id": self.theme.theme_id,
            "blend_file": str(blend_file),
            "generated_at": start_time.isoformat(),
            "views": [],
        }

        result_views = []
        errors = []

        for view in self.views:
            view_output = self.output_dir / f"{view.id}.png"

            # Adjust samples for quick mode
            samples = view.samples // 4 if quick_mode else view.samples

            try:
                self._render_view(
                    blend_file,
                    view,
                    view_output,
                    samples=samples,
                    camera_collection=camera_collection,
                )

                if view_output.exists():
                    view_data = {
                        "id": view.id,
                        "name": view.name,
                        "path": str(view_output),
                        "success": True,
                    }
                    result_views.append(view_data)
                    manifest["views"].append(view_data)
                else:
                    errors.append(f"Render failed for {view.id}: output not created")

            except Exception as e:
                errors.append(f"Render failed for {view.id}: {e}")
                logger.exception(f"Failed to render {view.id}")

        # Write manifest
        manifest_path = self.output_dir / "styleframe_manifest.json"
        with open(manifest_path, "w") as f:
            json.dump(manifest, f, indent=2)

        end_time = datetime.now(UTC)
        timing_ms = int((end_time - start_time).total_seconds() * 1000)

        return StyleframeResult(
            success=len(result_views) > 0 and len(errors) == 0,
            output_dir=self.output_dir,
            views=result_views,
            errors=errors,
            timing_ms=timing_ms,
            manifest_path=manifest_path,
        )

    def _render_view(
        self,
        blend_file: Path,
        view: StyleframeView,
        output_path: Path,
        samples: int = 64,
        camera_collection: str | None = None,
    ) -> None:
        """
        Render a single view using Blender.

        Args:
            blend_file: Path to .blend file
            view: View configuration
            output_path: Output image path
            samples: Number of render samples
            camera_collection: Optional collection containing cameras
        """
        # Get the styleframe render script path
        script_path = Path(__file__).parent / "blender_scripts" / "render_styleframe.py"

        if not script_path.exists():
            # Create the script directory if needed
            script_path.parent.mkdir(parents=True, exist_ok=True)

            # Use inline Python for Blender
            script_content = self._generate_render_script(view, output_path, samples)
            with open(script_path, "w") as f:
                f.write(script_content)

        # Build Blender command
        cmd = [
            self.blender_executable,
            "--background",
            "--factory-startup",
            str(blend_file),
            "--python-expr",
            self._get_inline_render_script(view, output_path, samples),
        ]

        # Set determinism environment
        env = os.environ.copy()
        env["PYTHONHASHSEED"] = "0"

        # Run Blender
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            env=env,
            timeout=300,  # 5 minute timeout
        )

        if result.returncode != 0:
            logger.error(f"Blender render failed: {result.stderr}")
            raise RuntimeError(f"Blender render failed: {result.stderr[:500]}")

    def _get_inline_render_script(
        self,
        view: StyleframeView,
        output_path: Path,
        samples: int,
    ) -> str:
        """Generate inline Python script for Blender render."""
        theme_palette = {
            "dominant": self.theme.palette.dominant.hex,
            "secondary": self.theme.palette.secondary.hex,
            "accent": self.theme.palette.accent.hex,
        }

        return f'''
import bpy
import json

# Configure render settings
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = {samples}
scene.cycles.use_denoising = {view.use_denoising}
scene.render.resolution_x = {view.resolution[0]}
scene.render.resolution_y = {view.resolution[1]}
scene.render.filepath = "{output_path}"
scene.render.image_settings.file_format = "PNG"

# Set seed for determinism
scene.cycles.seed = {self.theme.get_master_seed()}

# Find or create camera
camera_name = "{view.id}_camera"
if camera_name not in bpy.data.cameras:
    cam_data = bpy.data.cameras.new(camera_name)
    cam_data.lens = {view.focal_length}
    cam_obj = bpy.data.objects.new(camera_name, cam_data)
    scene.collection.objects.link(cam_obj)
else:
    cam_obj = bpy.data.objects[camera_name]

# Set camera as active
scene.camera = cam_obj

# If clay render, override materials
if {view.override_materials}:
    # Create clay material
    clay_mat = bpy.data.materials.new("STYLEFRAME_CLAY")
    clay_mat.use_nodes = True
    bsdf = clay_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.9

    # Apply to all objects
    for obj in scene.objects:
        if obj.type == "MESH":
            obj.data.materials.clear()
            obj.data.materials.append(clay_mat)

# Render
bpy.ops.render.render(write_still=True)

print(f"Styleframe rendered: {output_path}")
'''

    def _generate_render_script(
        self,
        view: StyleframeView,
        output_path: Path,
        samples: int,
    ) -> str:
        """Generate standalone render script."""
        return self._get_inline_render_script(view, output_path, samples)


def generate_styleframes_for_world(
    world_dir: Path,
    theme_id: str | None = None,
    output_dir: Path | None = None,
    quick_mode: bool = False,
) -> StyleframeResult:
    """
    Convenience function to generate styleframes for a world.

    Args:
        world_dir: Path to world directory containing world.yaml
        theme_id: Override theme ID (uses world.yaml theme_ref if not specified)
        output_dir: Output directory (defaults to world/styleframes/)
        quick_mode: Use lower samples for faster iteration

    Returns:
        StyleframeResult
    """
    from .world_config import load_world_config

    world_config = load_world_config(world_dir)

    # Get theme
    if theme_id:
        from .theme import load_theme_by_id

        theme = load_theme_by_id(theme_id)
    else:
        # Try to get from world config
        theme_ref = world_config.raw_config.get("theme_ref", {})
        theme_id = theme_ref.get("id")
        if theme_id:
            from .theme import load_theme_by_id

            theme = load_theme_by_id(theme_id)
        else:
            raise ValueError("No theme specified and no theme_ref in world.yaml")

    # Output directory
    if output_dir is None:
        output_dir = world_dir / "styleframes"

    # Find baked blend file
    baked_blend = world_dir / "world" / f"{world_config.world_id}_baked.blend"
    if not baked_blend.exists():
        # Try template
        baked_blend = world_config.get_template_blend_path()

    if not baked_blend or not baked_blend.exists():
        return StyleframeResult(
            success=False,
            output_dir=output_dir,
            errors=["No blend file found for styleframe generation"],
        )

    generator = StyleframeGenerator(theme, output_dir)
    return generator.generate(baked_blend, quick_mode=quick_mode)


# CLI interface
if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Generate styleframe renders")
    parser.add_argument("blend_file", help="Path to .blend file")
    parser.add_argument("--theme", required=True, help="Theme ID or path")
    parser.add_argument("--output", "-o", default="./styleframes", help="Output directory")
    parser.add_argument("--quick", action="store_true", help="Quick mode (fewer samples)")

    args = parser.parse_args()

    theme = load_theme(Path(args.theme)) if Path(args.theme).exists() else None
    if theme is None:
        from .theme import load_theme_by_id

        theme = load_theme_by_id(args.theme)

    generator = StyleframeGenerator(theme, args.output)
    result = generator.generate(Path(args.blend_file), quick_mode=args.quick)

    if result.success:
        print(f"Styleframes generated: {result.output_dir}")
        for view in result.views:
            print(f"  - {view['id']}: {view['path']}")
    else:
        print("Styleframe generation failed:")
        for error in result.errors:
            print(f"  - {error}")
