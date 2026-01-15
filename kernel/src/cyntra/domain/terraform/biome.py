"""
Biome Auto-Paint System for Terraform.

Automatically assigns terrain materials based on slope, height, and noise rules.
Generates splatmaps for multi-layer terrain texturing in Godot Terrain3D.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np


@dataclass
class BiomeRule:
    """A single biome/material assignment rule."""
    layer_id: str
    display_name: str

    # Height constraints (in meters)
    height_min: float = -1000.0
    height_max: float = 10000.0

    # Slope constraints (in degrees)
    slope_min: float = 0.0
    slope_max: float = 90.0

    # Priority (higher = applied later, overrides lower)
    priority: int = 0

    # Noise modulation
    noise_scale: float = 0.0
    noise_threshold: float = 0.5
    noise_seed: int = 42

    # Blend settings
    blend_sharpness: float = 1.0  # Higher = sharper transitions
    blend_noise: float = 0.0  # Add noise to blend edges

    # Optional mask from ops
    mask_brush_id: str | None = None

    @classmethod
    def from_dict(cls, data: dict) -> BiomeRule:
        return cls(
            layer_id=data["layer_id"],
            display_name=data.get("display_name", data["layer_id"]),
            height_min=data.get("height_min", -1000.0),
            height_max=data.get("height_max", 10000.0),
            slope_min=data.get("slope_min", 0.0),
            slope_max=data.get("slope_max", 90.0),
            priority=data.get("priority", 0),
            noise_scale=data.get("noise_scale", 0.0),
            noise_threshold=data.get("noise_threshold", 0.5),
            noise_seed=data.get("noise_seed", 42),
            blend_sharpness=data.get("blend_sharpness", 1.0),
            blend_noise=data.get("blend_noise", 0.0),
            mask_brush_id=data.get("mask_brush_id"),
        )


@dataclass
class BiomeConfig:
    """Configuration for biome auto-paint."""
    rules: list[BiomeRule] = field(default_factory=list)
    default_layer: str = "grass"
    splatmap_resolution: tuple[int, int] = (1024, 1024)
    max_layers: int = 4  # Typically limited by shader

    @classmethod
    def from_dict(cls, data: dict) -> BiomeConfig:
        rules = [BiomeRule.from_dict(r) for r in data.get("rules", [])]
        return cls(
            rules=sorted(rules, key=lambda r: r.priority),
            default_layer=data.get("default_layer", "grass"),
            splatmap_resolution=tuple(data.get("splatmap_resolution", [1024, 1024])),
            max_layers=data.get("max_layers", 4),
        )

    @classmethod
    def load(cls, path: Path) -> BiomeConfig:
        """Load biome config from YAML file."""
        import yaml

        if path.is_dir():
            path = path / "biome.yaml"

        with open(path) as f:
            data = yaml.safe_load(f)

        return cls.from_dict(data.get("biome", data))


@dataclass
class BiomePaintResult:
    """Result of biome auto-paint operation."""
    splatmaps: dict[str, np.ndarray]  # layer_id -> weight map
    layer_order: list[str]  # Order of layers in splatmap
    statistics: dict[str, Any]
    warnings: list[str] = field(default_factory=list)


class BiomePainter:
    """Biome auto-paint system."""

    def __init__(self, config: BiomeConfig, seed: int = 42):
        self.config = config
        self.seed = seed
        self._rng = np.random.default_rng(seed)

    def compute_slope(self, heightmap: np.ndarray, meters_per_pixel: float) -> np.ndarray:
        """Compute slope in degrees from heightmap."""
        # Compute gradients
        gy, gx = np.gradient(heightmap, meters_per_pixel)

        # Compute slope magnitude
        slope_rad = np.arctan(np.sqrt(gx**2 + gy**2))
        slope_deg = np.degrees(slope_rad)

        return slope_deg

    def compute_aspect(self, heightmap: np.ndarray, meters_per_pixel: float) -> np.ndarray:
        """Compute aspect (direction of slope) in degrees from north."""
        gy, gx = np.gradient(heightmap, meters_per_pixel)

        # Aspect: 0 = north, 90 = east, 180 = south, 270 = west
        aspect = np.degrees(np.arctan2(gx, -gy))  # Note: -gy for north=0
        aspect = np.mod(aspect + 360, 360)

        return aspect

    def generate_noise(
        self,
        shape: tuple[int, int],
        scale: float,
        seed: int
    ) -> np.ndarray:
        """Generate Perlin-like noise for variation."""
        rng = np.random.default_rng(seed)

        # Multi-octave noise
        noise = np.zeros(shape, dtype=np.float32)
        amplitude = 1.0
        frequency = scale

        for _ in range(4):  # 4 octaves
            noise += amplitude * rng.random(shape).astype(np.float32)
            amplitude *= 0.5
            frequency *= 2

        # Smooth
        from scipy.ndimage import gaussian_filter
        noise = gaussian_filter(noise, sigma=shape[0] / (frequency * 10 + 1))

        # Normalize to 0-1
        noise = (noise - noise.min()) / (noise.max() - noise.min() + 1e-8)

        return noise

    def paint(
        self,
        heightmap: np.ndarray,
        height_min: float,
        height_max: float,
        meters_per_pixel: float,
        brush_masks: dict[str, np.ndarray] | None = None,
    ) -> BiomePaintResult:
        """
        Auto-paint biomes based on terrain analysis.

        Args:
            heightmap: 2D array of height values (already in meters)
            height_min: Minimum height in world (for normalization info)
            height_max: Maximum height in world
            meters_per_pixel: Scale of heightmap
            brush_masks: Optional masks from brush operations

        Returns:
            BiomePaintResult with splatmaps and statistics
        """
        h, w = heightmap.shape
        brush_masks = brush_masks or {}

        # Compute terrain properties
        slope = self.compute_slope(heightmap, meters_per_pixel)
        aspect = self.compute_aspect(heightmap, meters_per_pixel)

        # Initialize weight maps for each layer
        layer_weights: dict[str, np.ndarray] = {}
        layer_order: list[str] = []

        # Start with default layer
        default_weight = np.ones((h, w), dtype=np.float32)
        layer_weights[self.config.default_layer] = default_weight
        layer_order.append(self.config.default_layer)

        # Apply rules in priority order
        for rule in self.config.rules:
            if rule.layer_id not in layer_weights:
                layer_weights[rule.layer_id] = np.zeros((h, w), dtype=np.float32)
                layer_order.append(rule.layer_id)

            # Height mask
            height_mask = (heightmap >= rule.height_min) & (heightmap <= rule.height_max)

            # Smooth height transitions
            height_blend = np.ones((h, w), dtype=np.float32)
            transition_size = 10.0  # meters
            height_blend *= np.clip(
                (heightmap - rule.height_min) / transition_size, 0, 1
            )
            height_blend *= np.clip(
                (rule.height_max - heightmap) / transition_size, 0, 1
            )

            # Slope mask
            slope_mask = (slope >= rule.slope_min) & (slope <= rule.slope_max)

            # Smooth slope transitions
            slope_blend = np.ones((h, w), dtype=np.float32)
            slope_transition = 5.0  # degrees
            slope_blend *= np.clip(
                (slope - rule.slope_min) / slope_transition, 0, 1
            )
            slope_blend *= np.clip(
                (rule.slope_max - slope) / slope_transition, 0, 1
            )

            # Combine base mask
            base_weight = height_blend * slope_blend

            # Apply noise modulation
            if rule.noise_scale > 0:
                noise = self.generate_noise((h, w), rule.noise_scale, rule.noise_seed)
                noise_mask = noise > rule.noise_threshold
                base_weight = base_weight * noise_mask

            # Apply blend noise
            if rule.blend_noise > 0:
                blend_noise = self.generate_noise((h, w), 0.1, rule.noise_seed + 1000)
                base_weight = base_weight * (1 + (blend_noise - 0.5) * rule.blend_noise * 2)

            # Apply blend sharpness
            if rule.blend_sharpness != 1.0:
                base_weight = np.clip(base_weight, 0, 1) ** rule.blend_sharpness

            # Apply brush mask if specified
            if rule.mask_brush_id and rule.mask_brush_id in brush_masks:
                mask = brush_masks[rule.mask_brush_id]
                # Resize mask if needed
                if mask.shape != (h, w):
                    from scipy.ndimage import zoom
                    zoom_y = h / mask.shape[0]
                    zoom_x = w / mask.shape[1]
                    mask = zoom(mask, (zoom_y, zoom_x))
                base_weight = base_weight * mask

            # Update layer weight
            layer_weights[rule.layer_id] = np.maximum(
                layer_weights[rule.layer_id],
                base_weight.astype(np.float32)
            )

        # Normalize weights so they sum to 1 at each pixel
        total_weight = np.zeros((h, w), dtype=np.float32)
        for layer_id in layer_order:
            total_weight += layer_weights[layer_id]

        total_weight = np.maximum(total_weight, 1e-8)  # Prevent division by zero

        for layer_id in layer_order:
            layer_weights[layer_id] /= total_weight

        # Limit to max layers (keep highest weight ones)
        if len(layer_order) > self.config.max_layers:
            # For each pixel, keep only top N layers
            stacked = np.stack([layer_weights[l] for l in layer_order], axis=0)
            sorted_indices = np.argsort(-stacked, axis=0)

            # Zero out layers beyond max
            for i, layer_id in enumerate(layer_order):
                mask = sorted_indices[self.config.max_layers:] == i
                layer_weights[layer_id][np.any(mask, axis=0)] = 0

            # Re-normalize
            total_weight = np.zeros((h, w), dtype=np.float32)
            for layer_id in layer_order:
                total_weight += layer_weights[layer_id]
            total_weight = np.maximum(total_weight, 1e-8)
            for layer_id in layer_order:
                layer_weights[layer_id] /= total_weight

        # Compute statistics
        stats = {
            "layer_coverage": {},
            "height_range": (float(heightmap.min()), float(heightmap.max())),
            "slope_range": (float(slope.min()), float(slope.max())),
        }

        for layer_id in layer_order:
            coverage = float(np.mean(layer_weights[layer_id] > 0.1))
            stats["layer_coverage"][layer_id] = coverage

        return BiomePaintResult(
            splatmaps=layer_weights,
            layer_order=layer_order,
            statistics=stats,
        )

    def export_splatmap(
        self,
        result: BiomePaintResult,
        output_dir: Path,
        format: str = "png",
    ) -> list[Path]:
        """
        Export splatmaps as image files.

        For Terrain3D, exports as RGBA where each channel is a layer weight.
        """
        from PIL import Image

        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        exported = []

        # Group layers into sets of 4 (RGBA channels)
        layers = result.layer_order[:self.config.max_layers]
        num_maps = (len(layers) + 3) // 4

        for map_idx in range(num_maps):
            start = map_idx * 4
            end = min(start + 4, len(layers))
            map_layers = layers[start:end]

            # Get shape from first layer
            h, w = result.splatmaps[map_layers[0]].shape

            # Create RGBA image
            rgba = np.zeros((h, w, 4), dtype=np.uint8)

            for i, layer_id in enumerate(map_layers):
                weight = result.splatmaps[layer_id]
                rgba[:, :, i] = (np.clip(weight, 0, 1) * 255).astype(np.uint8)

            # Fill remaining channels with zeros (already done by zeros())

            # Save
            filename = f"splatmap_{map_idx:02d}.{format}"
            output_path = output_dir / filename

            img = Image.fromarray(rgba, mode="RGBA")
            img.save(output_path)

            exported.append(output_path)

        # Also save layer mapping
        mapping = {
            "layers": layers,
            "maps": [str(p.name) for p in exported],
            "format": format,
        }
        mapping_path = output_dir / "splatmap_layers.json"
        with open(mapping_path, "w") as f:
            json.dump(mapping, f, indent=2)
        exported.append(mapping_path)

        return exported


# Default biome rules for common scenarios
DEFAULT_BIOME_RULES = {
    "natural": [
        {
            "layer_id": "grass",
            "display_name": "Grass",
            "height_min": -10,
            "height_max": 200,
            "slope_min": 0,
            "slope_max": 30,
            "priority": 0,
        },
        {
            "layer_id": "rock",
            "display_name": "Rock",
            "height_min": 50,
            "height_max": 1000,
            "slope_min": 25,
            "slope_max": 90,
            "priority": 10,
        },
        {
            "layer_id": "snow",
            "display_name": "Snow",
            "height_min": 300,
            "height_max": 10000,
            "slope_min": 0,
            "slope_max": 45,
            "priority": 20,
            "noise_scale": 0.05,
            "noise_threshold": 0.4,
        },
        {
            "layer_id": "sand",
            "display_name": "Sand",
            "height_min": -10,
            "height_max": 5,
            "slope_min": 0,
            "slope_max": 15,
            "priority": 15,
        },
    ],
    "desert": [
        {
            "layer_id": "sand",
            "display_name": "Sand",
            "height_min": -100,
            "height_max": 500,
            "slope_min": 0,
            "slope_max": 35,
            "priority": 0,
        },
        {
            "layer_id": "rock",
            "display_name": "Desert Rock",
            "height_min": 0,
            "height_max": 1000,
            "slope_min": 30,
            "slope_max": 90,
            "priority": 10,
        },
        {
            "layer_id": "gravel",
            "display_name": "Gravel",
            "height_min": 100,
            "height_max": 400,
            "slope_min": 10,
            "slope_max": 40,
            "priority": 5,
            "noise_scale": 0.08,
            "noise_threshold": 0.5,
        },
    ],
    "arctic": [
        {
            "layer_id": "snow",
            "display_name": "Snow",
            "height_min": -100,
            "height_max": 10000,
            "slope_min": 0,
            "slope_max": 40,
            "priority": 0,
        },
        {
            "layer_id": "ice",
            "display_name": "Ice",
            "height_min": -100,
            "height_max": 10000,
            "slope_min": 0,
            "slope_max": 20,
            "priority": 5,
            "noise_scale": 0.1,
            "noise_threshold": 0.6,
        },
        {
            "layer_id": "rock",
            "display_name": "Exposed Rock",
            "height_min": 0,
            "height_max": 10000,
            "slope_min": 35,
            "slope_max": 90,
            "priority": 10,
        },
    ],
}


def get_default_biome_config(preset: str = "natural") -> BiomeConfig:
    """Get a default biome configuration preset."""
    if preset not in DEFAULT_BIOME_RULES:
        preset = "natural"

    return BiomeConfig.from_dict({
        "rules": DEFAULT_BIOME_RULES[preset],
        "default_layer": DEFAULT_BIOME_RULES[preset][0]["layer_id"],
    })
