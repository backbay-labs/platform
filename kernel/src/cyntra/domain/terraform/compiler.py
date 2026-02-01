"""
Terraform compiler - deterministic terrain compilation.

Compiles world from sources + ops → artifacts with full reproducibility.
"""

import hashlib
import json
import os
import random
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

from .brush import BrushPack, blend_stamp, compute_falloff, load_brushpack
from .config import TerraformWorldConfig
from .ops import OpsLog, TerrainOp


@dataclass
class CompileResult:
    """Result of terrain compilation."""
    success: bool
    outputs: dict[str, str]  # output_path -> sha256 hash
    manifest: dict[str, Any]
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


@dataclass
class TerraformCompiler:
    """Compiler for terraform worlds."""
    config: TerraformWorldConfig
    brushpacks: dict[str, BrushPack] = field(default_factory=dict)
    output_dir: Path | None = None

    def __post_init__(self):
        """Initialize random state for determinism."""
        self._init_determinism()

    def _init_determinism(self):
        """Set up deterministic random state."""
        seed = self.config.build.seed
        os.environ["PYTHONHASHSEED"] = str(self.config.build.pythonhashseed)
        random.seed(seed)
        np.random.seed(seed)

    def load_brushpack(self, brush_id: str) -> BrushPack | None:
        """
        Load a brushpack by ID.

        Searches in order:
        1. World-local brushpacks directory
        2. Global fab/terraform/brushpacks directory
        """
        if brush_id in self.brushpacks:
            return self.brushpacks[brush_id]

        # Parse brush ID (remove version if present)
        base_id = brush_id.split("@")[0] if "@" in brush_id else brush_id

        # Search paths
        search_paths = [
            self.config.get_brushpacks_dir() / base_id,
            self.config.config_path.parent.parent.parent / "terraform" / "brushpacks" / base_id,
        ]

        # Also check repo root
        repo_root = self._find_repo_root()
        if repo_root:
            search_paths.append(repo_root / "fab" / "terraform" / "brushpacks" / base_id)

        for path in search_paths:
            if path.exists() and (path / "brush.yaml").exists():
                try:
                    pack = load_brushpack(path)
                    self.brushpacks[brush_id] = pack
                    return pack
                except Exception as e:
                    continue

        return None

    def _find_repo_root(self) -> Path | None:
        """Find repository root by looking for .git directory."""
        current = self.config.config_path.parent
        for _ in range(10):
            if (current / ".git").exists():
                return current
            if current.parent == current:
                break
            current = current.parent
        return None

    def compile(self, output_dir: Path) -> CompileResult:
        """
        Compile terrain from configuration and ops.

        Args:
            output_dir: Directory for build outputs

        Returns:
            CompileResult with outputs and manifest
        """
        self.output_dir = output_dir
        output_dir.mkdir(parents=True, exist_ok=True)

        errors: list[str] = []
        warnings: list[str] = []
        outputs: dict[str, str] = {}

        # Load operations log
        ops_path = self.config.get_ops_path("terrain")
        if ops_path.exists():
            ops_log = OpsLog.load(ops_path)
        else:
            ops_log = OpsLog()
            warnings.append(f"No terrain ops found at {ops_path}")

        # Create base heightmap
        try:
            heightmap = self._create_base_heightmap()
        except Exception as e:
            errors.append(f"Failed to create base heightmap: {e}")
            return CompileResult(
                success=False,
                outputs={},
                manifest={},
                errors=errors,
            )

        # Apply operations
        for op in ops_log:
            try:
                heightmap = self._apply_operation(heightmap, op)
            except Exception as e:
                errors.append(f"Failed to apply operation {op.op_id}: {e}")

        # Create splatmaps
        splatmaps = self._create_splatmaps(heightmap)

        # Generate scatter placements
        scatter_manifest = self._generate_scatter(heightmap, splatmaps)

        # Save outputs
        height_dir = output_dir / "height"
        splat_dir = output_dir / "splat"
        scatter_dir = output_dir / "scatter"
        preview_dir = output_dir / "preview"

        for d in [height_dir, splat_dir, scatter_dir, preview_dir]:
            d.mkdir(exist_ok=True)

        # Save heightmap tiles
        height_outputs = self._save_heightmap_tiles(heightmap, height_dir)
        outputs.update(height_outputs)

        # Save splatmaps
        splat_outputs = self._save_splatmaps(splatmaps, splat_dir)
        outputs.update(splat_outputs)

        # Save scatter manifest
        scatter_path = scatter_dir / "scatter.json"
        with open(scatter_path, "w") as f:
            json.dump(scatter_manifest, f, indent=2)
        outputs[str(scatter_path.relative_to(output_dir))] = self._hash_file(scatter_path)

        # Compile city if enabled
        city_result = None
        if self.config.city.enabled:
            city_dir = output_dir / "city"
            city_dir.mkdir(exist_ok=True)
            city_result = self._compile_city(heightmap, city_dir)
            if city_result:
                # Hash city outputs
                for filename in ["buildings_blockout.glb", "roads.glb", "lots.json", "spawns.json"]:
                    filepath = city_dir / filename
                    if filepath.exists():
                        outputs[str(filepath.relative_to(output_dir))] = self._hash_file(filepath)

        # Generate preview
        preview_path = preview_dir / "orthographic.png"
        self._generate_preview(heightmap, preview_path)
        outputs[str(preview_path.relative_to(output_dir))] = self._hash_file(preview_path)

        # Create manifest
        manifest = self._create_manifest(outputs, ops_log, city_result=city_result)
        manifest_path = output_dir / "manifest.json"
        with open(manifest_path, "w") as f:
            json.dump(manifest, f, indent=2)

        return CompileResult(
            success=len(errors) == 0,
            outputs=outputs,
            manifest=manifest,
            errors=errors,
            warnings=warnings,
        )

    def _create_base_heightmap(self) -> np.ndarray:
        """Create base heightmap from configuration."""
        width_px, height_px = self.config.terrain.resolution
        base_source = self.config.terrain.base_source

        source_type = base_source.get("type", "flat")

        if source_type == "flat":
            # Flat terrain at base height
            base_value = self._height_to_value(self.config.terrain.height.base_m)
            return np.full((height_px, width_px), base_value, dtype=np.float32)

        elif source_type == "noise":
            # Procedural noise terrain
            octaves = base_source.get("noise_octaves", 4)
            scale = base_source.get("noise_scale", 0.01)
            amplitude = base_source.get("noise_amplitude_m", 50.0)
            return self._generate_noise_terrain(width_px, height_px, octaves, scale, amplitude)

        elif source_type == "dem":
            # Load from DEM file
            dem_path = self.config.get_sources_dir() / base_source.get("file", "dem.tif")
            return self._load_dem(dem_path)

        elif source_type == "heightmap":
            # Load from heightmap file
            hm_path = self.config.get_sources_dir() / base_source.get("file", "height.r16")
            return self._load_source_heightmap(hm_path)

        else:
            raise ValueError(f"Unknown base source type: {source_type}")

    def _height_to_value(self, height_m: float) -> float:
        """Convert height in meters to normalized value."""
        height_cfg = self.config.terrain.height
        return (height_m - height_cfg.min_m) / (height_cfg.max_m - height_cfg.min_m)

    def _value_to_height(self, value: float) -> float:
        """Convert normalized value to height in meters."""
        height_cfg = self.config.terrain.height
        return value * (height_cfg.max_m - height_cfg.min_m) + height_cfg.min_m

    def _generate_noise_terrain(
        self,
        width: int,
        height: int,
        octaves: int,
        scale: float,
        amplitude: float,
    ) -> np.ndarray:
        """Generate procedural noise terrain."""
        result = np.zeros((height, width), dtype=np.float32)

        for octave in range(octaves):
            freq = scale * (2 ** octave)
            amp = amplitude / (2 ** octave)

            # Generate noise at this octave
            noise = np.random.random((height, width)).astype(np.float32)
            noise = self._smooth_array(noise, 3)

            result += noise * amp

        # Normalize to height range
        result = (result - result.min()) / (result.max() - result.min() + 1e-8)
        return result

    def _smooth_array(self, arr: np.ndarray, iterations: int) -> np.ndarray:
        """Simple box blur smoothing."""
        result = arr.copy()
        for _ in range(iterations):
            # Simple 3x3 box blur
            padded = np.pad(result, 1, mode="edge")
            result = (
                padded[:-2, :-2] + padded[:-2, 1:-1] + padded[:-2, 2:] +
                padded[1:-1, :-2] + padded[1:-1, 1:-1] + padded[1:-1, 2:] +
                padded[2:, :-2] + padded[2:, 1:-1] + padded[2:, 2:]
            ) / 9.0
        return result

    def _load_dem(self, path: Path) -> np.ndarray:
        """Load DEM file and convert to heightmap."""
        if not path.exists():
            raise FileNotFoundError(f"DEM file not found: {path}")

        try:
            from PIL import Image
            img = Image.open(path)
            data = np.array(img, dtype=np.float32)
        except ImportError:
            import tifffile
            data = tifffile.imread(str(path)).astype(np.float32)

        # Normalize to 0-1 range
        data = (data - data.min()) / (data.max() - data.min() + 1e-8)

        # Resize to target resolution
        target = self.config.terrain.resolution
        if data.shape != (target[1], target[0]):
            from PIL import Image
            img = Image.fromarray(data)
            img = img.resize(target, Image.BILINEAR)
            data = np.array(img)

        return data

    def _load_source_heightmap(self, path: Path) -> np.ndarray:
        """Load source heightmap file."""
        if not path.exists():
            raise FileNotFoundError(f"Heightmap not found: {path}")

        from .brush import _load_heightmap
        data = _load_heightmap(path, 16)

        # Normalize
        if data.dtype == np.uint16:
            data = data.astype(np.float32) / 65535.0
        elif data.dtype == np.float32:
            data = (data - data.min()) / (data.max() - data.min() + 1e-8)

        return data

    def _apply_operation(self, heightmap: np.ndarray, op: TerrainOp) -> np.ndarray:
        """Apply a terrain operation to heightmap."""
        if op.op_type == "stamp":
            return self._apply_stamp(heightmap, op)
        elif op.op_type == "spline":
            return self._apply_spline(heightmap, op)
        elif op.op_type == "clear":
            base_value = self._height_to_value(self.config.terrain.height.base_m)
            return np.full_like(heightmap, base_value)
        elif op.op_type == "set_base":
            # Set base height at specific region
            return heightmap
        else:
            return heightmap

    def _apply_stamp(self, heightmap: np.ndarray, op: TerrainOp) -> np.ndarray:
        """Apply stamp operation to heightmap."""
        if not op.brush_id or not op.pos:
            return heightmap

        # Load brushpack
        pack = self.load_brushpack(op.brush_id)
        if not pack:
            raise ValueError(f"Brushpack not found: {op.brush_id}")

        # Get brush parameters
        strength = op.get_param("strength", pack.config.defaults.strength)
        falloff = op.get_param("falloff", pack.config.defaults.falloff)
        blend_mode = op.get_param("blend_mode", pack.config.defaults.blend_mode)
        flip_x = op.get_param("flip_x", pack.config.defaults.flip_x)
        flip_y = op.get_param("flip_y", pack.config.defaults.flip_y)
        rotation = op.rot_deg if op.rot_deg != 0 else pack.config.defaults.rotation_deg

        # Calculate stamp size in pixels
        mpp = self.config.terrain.meters_per_pixel
        stamp_size_m = pack.config.stamp.size_m
        stamp_size_px = (
            int(stamp_size_m[0] * op.scale / mpp),
            int(stamp_size_m[1] * op.scale / mpp),
        )

        # Get stamp data at target size
        stamp = pack.get_stamp_at_scale(stamp_size_px, rotation, flip_x, flip_y)

        # Scale stamp height values
        height_range = pack.config.stamp.height_range_m
        height_scale = (height_range[1] - height_range[0]) / (
            self.config.terrain.height.max_m - self.config.terrain.height.min_m
        )
        stamp = stamp * height_scale * strength

        # Get mask
        mask = pack.get_mask_at_scale(stamp_size_px, rotation, flip_x, flip_y)

        # Compute falloff
        falloff_mask = compute_falloff(stamp_size_px, falloff)

        # Convert world position to pixel position
        pos_px = (
            int(op.pos[0] / mpp - stamp_size_px[0] / 2),
            int(op.pos[1] / mpp - stamp_size_px[1] / 2),
        )

        # Blend stamp into heightmap
        return blend_stamp(
            heightmap, stamp, mask, falloff_mask,
            blend_mode, strength, pos_px,
        )

    def _apply_spline(self, heightmap: np.ndarray, op: TerrainOp) -> np.ndarray:
        """Apply spline operation to heightmap."""
        if not op.brush_id or not op.points:
            return heightmap

        pack = self.load_brushpack(op.brush_id)
        if not pack or not pack.config.spline:
            return heightmap

        spline_cfg = pack.config.spline
        mpp = self.config.terrain.meters_per_pixel

        # Convert points to pixel coordinates
        points_px = [
            (int(pt.pos[0] / mpp), int(pt.pos[1] / mpp), pt.width_m or spline_cfg.width_m)
            for pt in op.points
        ]

        if len(points_px) < 2:
            return heightmap

        # Rasterize spline path
        for i in range(len(points_px) - 1):
            p1 = points_px[i]
            p2 = points_px[i + 1]
            heightmap = self._rasterize_spline_segment(
                heightmap, p1, p2, spline_cfg, mpp
            )

        return heightmap

    def _rasterize_spline_segment(
        self,
        heightmap: np.ndarray,
        p1: tuple[int, int, float],
        p2: tuple[int, int, float],
        spline_cfg: Any,
        mpp: float,
    ) -> np.ndarray:
        """Rasterize a single spline segment."""
        x1, y1, w1 = p1
        x2, y2, w2 = p2

        # Calculate segment length
        dx = x2 - x1
        dy = y2 - y1
        length = max(1, int(np.sqrt(dx * dx + dy * dy)))

        # Interpolate along segment
        for t in range(length + 1):
            alpha = t / max(1, length)
            x = int(x1 + dx * alpha)
            y = int(y1 + dy * alpha)
            width_m = w1 + (w2 - w1) * alpha
            width_px = int(width_m / mpp)

            # Apply cut/fill at this point
            heightmap = self._apply_spline_point(
                heightmap, x, y, width_px, spline_cfg
            )

        return heightmap

    def _apply_spline_point(
        self,
        heightmap: np.ndarray,
        x: int,
        y: int,
        width_px: int,
        spline_cfg: Any,
    ) -> np.ndarray:
        """Apply spline effect at a single point."""
        h, w = heightmap.shape
        half_width = width_px // 2

        # Clamp bounds
        x1 = max(0, x - half_width)
        x2 = min(w, x + half_width)
        y1 = max(0, y - half_width)
        y2 = min(h, y + half_width)

        if x2 <= x1 or y2 <= y1:
            return heightmap

        # Get current height at center
        center_height = heightmap[min(y, h-1), min(x, w-1)]

        # Create distance field
        yy, xx = np.ogrid[y1:y2, x1:x2]
        dist = np.sqrt((xx - x) ** 2 + (yy - y) ** 2)
        normalized_dist = np.clip(dist / half_width, 0, 1)

        # Apply falloff
        falloff = 1 - normalized_dist

        # Get target height (spline level)
        cut_depth = spline_cfg.cut_depth_m / (
            self.config.terrain.height.max_m - self.config.terrain.height.min_m
        )
        fill_height = spline_cfg.fill_height_m / (
            self.config.terrain.height.max_m - self.config.terrain.height.min_m
        )

        # Apply cut (lower terrain above spline level)
        if spline_cfg.cut_enabled:
            target = center_height - cut_depth
            region = heightmap[y1:y2, x1:x2]
            mask = region > target
            region[mask] = region[mask] * (1 - falloff[mask]) + target * falloff[mask]

        # Apply fill (raise terrain below spline level)
        if spline_cfg.fill_enabled:
            target = center_height + fill_height
            region = heightmap[y1:y2, x1:x2]
            mask = region < target
            region[mask] = region[mask] * (1 - falloff[mask]) + target * falloff[mask]

        return heightmap

    def _create_splatmaps(self, heightmap: np.ndarray) -> list[np.ndarray]:
        """Create splatmaps from heightmap using biome rules."""
        h, w = heightmap.shape
        layers = self.config.terrain.layers
        num_layers = len(layers)

        if num_layers == 0:
            # No layers defined, return empty
            return []

        # Check for biome config
        biome_config_path = self.config.world_dir / "biome.yaml"
        if biome_config_path.exists():
            return self._create_splatmaps_with_biome(heightmap, biome_config_path)

        # Convert height to meters
        height_m = self._value_to_height(heightmap)

        # Try to use biome system with layer-derived rules
        try:
            from .biome import BiomeConfig, BiomePainter, BiomeRule

            # Create rules from layer definitions
            rules = []
            for i, layer in enumerate(layers):
                rule_data = {
                    "layer_id": layer["id"],
                    "display_name": layer.get("display_name", layer["id"]),
                    "priority": i,
                }
                # Extract biome rules if defined in layer config
                if "slope_min" in layer:
                    rule_data["slope_min"] = layer["slope_min"]
                if "slope_max" in layer:
                    rule_data["slope_max"] = layer["slope_max"]
                if "height_min" in layer:
                    rule_data["height_min"] = layer["height_min"]
                if "height_max" in layer:
                    rule_data["height_max"] = layer["height_max"]

                rules.append(rule_data)

            if rules:
                biome_config = BiomeConfig.from_dict({
                    "rules": rules,
                    "default_layer": layers[0]["id"],
                    "max_layers": min(num_layers, 4),
                })

                painter = BiomePainter(biome_config, self.config.build.seed)
                result = painter.paint(
                    height_m,
                    self.config.terrain.height.min_m,
                    self.config.terrain.height.max_m,
                    self.config.terrain.meters_per_pixel,
                )

                # Convert result to splatmap format
                return self._biome_result_to_splatmaps(result, layers)

        except ImportError:
            pass  # Fall back to simple method

        # Simple fallback: Calculate slope from heightmap
        gy, gx = np.gradient(heightmap)
        slope = np.arctan(np.sqrt(gx*gx + gy*gy)) * 180 / np.pi

        # Initialize layer weights
        weights = np.zeros((num_layers, h, w), dtype=np.float32)

        # Apply each layer's default weight first
        for i, layer in enumerate(layers):
            weights[i] = layer.get("default_weight", 0.0)

        # Use simple slope-based rules
        if num_layers >= 2:
            # Layer 0 = flat areas, Layer 1 = steep areas
            flat_mask = slope < 30
            steep_mask = slope >= 30
            weights[0][flat_mask] = 1.0
            if num_layers > 1:
                weights[1][steep_mask] = 1.0

        # Normalize weights
        weight_sum = weights.sum(axis=0, keepdims=True)
        weight_sum = np.where(weight_sum > 0, weight_sum, 1.0)
        weights = weights / weight_sum

        # Pack into splatmap textures (4 channels each)
        splatmaps = []
        for i in range(0, num_layers, 4):
            chunk = weights[i:i+4]
            if chunk.shape[0] < 4:
                # Pad with zeros
                padding = np.zeros((4 - chunk.shape[0], h, w), dtype=np.float32)
                chunk = np.concatenate([chunk, padding], axis=0)
            # Transpose to HWC format
            splatmap = np.transpose(chunk, (1, 2, 0))
            splatmaps.append((splatmap * 255).astype(np.uint8))

        return splatmaps

    def _create_splatmaps_with_biome(
        self, heightmap: np.ndarray, biome_config_path: Path
    ) -> list[np.ndarray]:
        """Create splatmaps using biome configuration file."""
        from .biome import BiomeConfig, BiomePainter

        biome_config = BiomeConfig.load(biome_config_path)
        painter = BiomePainter(biome_config, self.config.build.seed)

        # Convert heightmap to world heights
        height_m = self._value_to_height(heightmap)

        result = painter.paint(
            height_m,
            self.config.terrain.height.min_m,
            self.config.terrain.height.max_m,
            self.config.terrain.meters_per_pixel,
        )

        return self._biome_result_to_splatmaps(result, self.config.terrain.layers)

    def _biome_result_to_splatmaps(
        self, result: Any, layers: list[dict]
    ) -> list[np.ndarray]:
        """Convert BiomePaintResult to splatmap textures."""
        h, w = list(result.splatmaps.values())[0].shape if result.splatmaps else (1, 1)
        num_layers = min(len(layers), result.config.max_layers if hasattr(result, 'config') else 4)

        # Map layer IDs to indices
        layer_ids = [layer["id"] for layer in layers[:num_layers]]

        # Build weight array
        weights = np.zeros((num_layers, h, w), dtype=np.float32)
        for i, layer_id in enumerate(layer_ids):
            if layer_id in result.splatmaps:
                weights[i] = result.splatmaps[layer_id]
            elif i == 0:
                # Default first layer if not in biome result
                weights[i] = 1.0

        # Normalize
        weight_sum = weights.sum(axis=0, keepdims=True)
        weight_sum = np.where(weight_sum > 0, weight_sum, 1.0)
        weights = weights / weight_sum

        # Pack into splatmap textures (4 channels each)
        splatmaps = []
        for i in range(0, num_layers, 4):
            chunk = weights[i:i+4]
            if chunk.shape[0] < 4:
                padding = np.zeros((4 - chunk.shape[0], h, w), dtype=np.float32)
                chunk = np.concatenate([chunk, padding], axis=0)
            splatmap = np.transpose(chunk, (1, 2, 0))
            splatmaps.append((splatmap * 255).astype(np.uint8))

        return splatmaps

    def _generate_scatter(
        self,
        heightmap: np.ndarray,
        splatmaps: list[np.ndarray],
    ) -> dict[str, Any]:
        """Generate scatter placements manifest."""
        if not self.config.scatter.enabled:
            return {"enabled": False, "placements": []}

        # Check for scatter config file
        scatter_config_path = self.config.world_dir / "scatter.yaml"

        try:
            from .scatter import ScatterConfig, ScatterSystem

            if scatter_config_path.exists():
                scatter_config = ScatterConfig.load(scatter_config_path)
            else:
                # Use default config from world config
                scatter_config = ScatterConfig(
                    enabled=self.config.scatter.enabled,
                    seed=self.config.scatter.seed,
                    method=self.config.scatter.method,
                    rules=[],
                )

            if not scatter_config.rules:
                # No rules defined, return empty
                return {
                    "enabled": True,
                    "seed": scatter_config.seed,
                    "method": scatter_config.method,
                    "placements": [],
                    "prefab_counts": {},
                }

            # Convert heightmap to world heights
            height_m = self._value_to_height(heightmap)

            # Build layer weights dict from splatmaps
            layer_weights = {}
            layers = self.config.terrain.layers
            for i, layer in enumerate(layers[:4]):  # Max 4 layers per splatmap
                if splatmaps:
                    channel = i % 4
                    splatmap_idx = i // 4
                    if splatmap_idx < len(splatmaps):
                        weight = splatmaps[splatmap_idx][:, :, channel].astype(np.float32) / 255.0
                        layer_weights[layer["id"]] = weight

            # Generate scatter
            scatter_system = ScatterSystem(scatter_config, self.config.build.seed)
            result = scatter_system.generate(
                height_m,
                tuple(self.config.terrain.extent_m),
                self.config.terrain.meters_per_pixel,
                layer_weights,
            )

            return result.to_dict()

        except ImportError:
            # Fall back to empty
            return {
                "enabled": True,
                "seed": self.config.scatter.seed,
                "method": self.config.scatter.method,
                "placements": [],
                "prefab_counts": {},
            }

    def _save_heightmap_tiles(
        self,
        heightmap: np.ndarray,
        output_dir: Path,
    ) -> dict[str, str]:
        """Save heightmap as tiles."""
        outputs = {}
        tile_size = self.config.terrain.tile_size_px
        tiles_x, tiles_y = self.config.terrain.tile_count
        h, w = heightmap.shape

        for ty in range(tiles_y):
            for tx in range(tiles_x):
                # Extract tile
                x1 = tx * tile_size
                y1 = ty * tile_size
                x2 = min(x1 + tile_size, w)
                y2 = min(y1 + tile_size, h)

                tile = heightmap[y1:y2, x1:x2]

                # Pad if necessary
                if tile.shape != (tile_size, tile_size):
                    padded = np.zeros((tile_size, tile_size), dtype=np.float32)
                    padded[:tile.shape[0], :tile.shape[1]] = tile
                    tile = padded

                # Save based on format
                fmt = self.config.build.output_format.get("heightmap", "r16")
                filename = f"tile_{tx}_{ty}.{fmt}"
                filepath = output_dir / filename

                if fmt == "r16":
                    # 16-bit raw
                    data = (tile * 65535).astype(np.uint16)
                    data.tofile(filepath)
                elif fmt == "r32f":
                    # 32-bit float
                    tile.astype(np.float32).tofile(filepath)
                else:
                    # PNG
                    from PIL import Image
                    data = (tile * 65535).astype(np.uint16)
                    img = Image.fromarray(data, mode="I;16")
                    img.save(filepath)

                outputs[str(filepath.relative_to(self.output_dir))] = self._hash_file(filepath)

        return outputs

    def _save_splatmaps(
        self,
        splatmaps: list[np.ndarray],
        output_dir: Path,
    ) -> dict[str, str]:
        """Save splatmaps as PNG files."""
        outputs = {}

        for i, splatmap in enumerate(splatmaps):
            from PIL import Image
            filename = f"splat_{i}.png"
            filepath = output_dir / filename

            # Convert RGBA
            img = Image.fromarray(splatmap, mode="RGBA")
            img.save(filepath)

            outputs[str(filepath.relative_to(self.output_dir))] = self._hash_file(filepath)

        return outputs

    def _generate_preview(self, heightmap: np.ndarray, output_path: Path) -> None:
        """Generate orthographic preview image."""
        from PIL import Image

        # Normalize to 0-255
        preview = ((heightmap - heightmap.min()) / (heightmap.max() - heightmap.min() + 1e-8) * 255)
        preview = preview.astype(np.uint8)

        # Apply colormap (terrain colors)
        # For now, just grayscale
        img = Image.fromarray(preview, mode="L")

        # Resize for preview
        max_size = 1024
        if max(img.size) > max_size:
            ratio = max_size / max(img.size)
            new_size = (int(img.size[0] * ratio), int(img.size[1] * ratio))
            img = img.resize(new_size, Image.BILINEAR)

        img.save(output_path)

    def _hash_file(self, path: Path) -> str:
        """Compute SHA256 hash of file."""
        hasher = hashlib.sha256()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                hasher.update(chunk)
        return f"sha256:{hasher.hexdigest()}"

    def _compile_city(
        self,
        heightmap: np.ndarray,
        output_dir: Path,
    ) -> Any:
        """Compile city operations to GLBs."""
        from .city_ops import CityOpsLog
        from .city_compiler import CityCompiler

        # Load city ops
        city_ops_path = self.config.world_dir / "city_ops.jsonl"
        if not city_ops_path.exists():
            return None

        city_ops = CityOpsLog.load(city_ops_path)
        if len(city_ops) == 0:
            return None

        # Create city compiler with heightmap for ground conforming
        # Convert heightmap to world height values
        height_range = self.config.terrain.height
        world_heightmap = heightmap * (height_range.max_m - height_range.min_m) + height_range.min_m

        compiler = CityCompiler(
            heightmap=world_heightmap,
            meters_per_pixel=self.config.terrain.meters_per_pixel,
        )

        # Compile
        result = compiler.compile(city_ops, output_dir, self.config)
        return result

    def _create_manifest(
        self,
        outputs: dict[str, str],
        ops_log: OpsLog,
        city_result: Any = None,
    ) -> dict[str, Any]:
        """Create build manifest."""
        import platform
        import sys

        # Hash input files
        world_yaml_hash = self._hash_file(self.config.config_path)
        ops_path = self.config.get_ops_path("terrain")
        ops_hash = self._hash_file(ops_path) if ops_path.exists() else ""

        # Hash city ops if present
        city_ops_path = self.config.world_dir / "city_ops.jsonl"
        city_ops_hash = self._hash_file(city_ops_path) if city_ops_path.exists() else ""

        # Collect brushpack hashes
        brushpack_hashes = {}
        for brush_id, pack in self.brushpacks.items():
            brushpack_hashes[brush_id] = pack.content_hash

        manifest = {
            "schema_version": "1.0",
            "world_id": self.config.world_id,
            "build_id": f"{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{hashlib.sha256(str(outputs).encode()).hexdigest()[:8]}",
            "seed": self.config.build.seed,
            "created_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "inputs": {
                "world_yaml_hash": world_yaml_hash,
                "terrain_ops_hash": ops_hash,
                "city_ops_hash": city_ops_hash,
                "ops_count": len(ops_log),
                "brushpacks": brushpack_hashes,
            },
            "outputs": outputs,
            "terrain": {
                "extent_m": list(self.config.terrain.extent_m),
                "resolution": list(self.config.terrain.resolution),
                "tile_size_px": self.config.terrain.tile_size_px,
                "tile_count": list(self.config.terrain.tile_count),
                "height_range_m": [
                    self.config.terrain.height.min_m,
                    self.config.terrain.height.max_m,
                ],
            },
            "tool_versions": {
                "fab_terraform": "1.0.0",
                "python": sys.version.split()[0],
                "numpy": np.__version__,
                "platform": platform.platform(),
            },
            "git_commit": self._get_git_commit(),
        }

        # Add city stats if compiled
        if city_result:
            manifest["city"] = {
                "lot_count": city_result.lot_count,
                "road_count": city_result.road_count,
                "spawn_count": city_result.spawn_count,
                "buildings_vertices": city_result.buildings_vertices,
                "buildings_triangles": city_result.buildings_triangles,
                "roads_vertices": city_result.roads_vertices,
                "roads_triangles": city_result.roads_triangles,
            }

        return manifest

    def _get_git_commit(self) -> str:
        """Get current git commit hash."""
        import subprocess
        try:
            result = subprocess.run(
                ["git", "rev-parse", "HEAD"],
                capture_output=True,
                text=True,
                cwd=self.config.config_path.parent,
            )
            if result.returncode == 0:
                return result.stdout.strip()[:12]
        except Exception:
            pass
        return ""
