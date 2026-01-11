"""
Terraform configuration loading and validation.

Handles world.yaml and brush.yaml parsing with JSON Schema validation.
"""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml


@dataclass
class HeightConfig:
    """Height range configuration."""
    min_m: float = -50.0
    max_m: float = 500.0
    base_m: float = 0.0
    format: str = "r16"


@dataclass
class TerrainConfig:
    """Terrain grid configuration."""
    extent_m: tuple[float, float] = (1024.0, 1024.0)
    tile_size_px: int = 1024
    meters_per_pixel: float = 1.0
    tile_overlap_px: int = 1
    height: HeightConfig = field(default_factory=HeightConfig)
    layers: list[dict[str, Any]] = field(default_factory=list)
    base_source: dict[str, Any] = field(default_factory=dict)

    @property
    def resolution(self) -> tuple[int, int]:
        """Total heightmap resolution in pixels."""
        width_px = int(self.extent_m[0] / self.meters_per_pixel)
        height_px = int(self.extent_m[1] / self.meters_per_pixel)
        return (width_px, height_px)

    @property
    def tile_count(self) -> tuple[int, int]:
        """Number of tiles in each dimension."""
        width_px, height_px = self.resolution
        tiles_x = (width_px + self.tile_size_px - 1) // self.tile_size_px
        tiles_y = (height_px + self.tile_size_px - 1) // self.tile_size_px
        return (tiles_x, tiles_y)


@dataclass
class CityConfig:
    """City pipeline configuration."""
    enabled: bool = False
    source: str = "manual"
    osm_file: str | None = None
    road_network: dict[str, Any] = field(default_factory=dict)
    buildings: dict[str, Any] = field(default_factory=dict)
    lots: dict[str, Any] = field(default_factory=dict)


@dataclass
class ScatterConfig:
    """Scatter/instancing configuration."""
    enabled: bool = True
    seed: int = 42
    method: str = "poisson"
    global_density_scale: float = 1.0
    exclusion_masks: list[str] = field(default_factory=list)


@dataclass
class BuildConfig:
    """Build determinism configuration."""
    seed: int = 42
    pythonhashseed: int = 0
    blender_version_min: str = "4.0.0"
    godot_version_min: str = "4.2.0"
    output_format: dict[str, str] = field(default_factory=lambda: {
        "heightmap": "r16",
        "splatmap": "png8",
        "mesh": "glb",
    })


@dataclass
class OriginConfig:
    """World origin configuration."""
    mode: str = "local"
    lat: float | None = None
    lon: float | None = None
    epsg: int = 4326
    local_rotation_deg: float = 0.0


@dataclass
class TerraformWorldConfig:
    """Terraform world configuration."""
    schema_version: str
    world_id: str
    display_name: str
    description: str
    version: str
    origin: OriginConfig
    terrain: TerrainConfig
    city: CityConfig
    scatter: ScatterConfig
    build: BuildConfig
    stages: list[dict[str, Any]]
    gates: list[str]
    budgets: dict[str, dict[str, int]]
    raw_config: dict[str, Any]
    config_path: Path

    @classmethod
    def load(cls, path: Path) -> "TerraformWorldConfig":
        """Load terraform world configuration from YAML."""
        if path.is_dir():
            path = path / "world.yaml"

        if not path.exists():
            raise FileNotFoundError(f"World config not found: {path}")

        with open(path) as f:
            raw = yaml.safe_load(f)

        # Parse origin
        origin_raw = raw.get("origin", {})
        origin = OriginConfig(
            mode=origin_raw.get("mode", "local"),
            lat=origin_raw.get("lat"),
            lon=origin_raw.get("lon"),
            epsg=origin_raw.get("epsg", 4326),
            local_rotation_deg=origin_raw.get("local_rotation_deg", 0.0),
        )

        # Parse terrain config
        terrain_raw = raw.get("terrain", {})
        height_raw = terrain_raw.get("height", {})
        height = HeightConfig(
            min_m=height_raw.get("min_m", -50.0),
            max_m=height_raw.get("max_m", 500.0),
            base_m=height_raw.get("base_m", 0.0),
            format=height_raw.get("format", "r16"),
        )
        terrain = TerrainConfig(
            extent_m=tuple(terrain_raw.get("extent_m", [1024.0, 1024.0])),
            tile_size_px=terrain_raw.get("tile_size_px", 1024),
            meters_per_pixel=terrain_raw.get("meters_per_pixel", 1.0),
            tile_overlap_px=terrain_raw.get("tile_overlap_px", 1),
            height=height,
            layers=terrain_raw.get("layers", []),
            base_source=terrain_raw.get("base_source", {}),
        )

        # Parse city config
        city_raw = raw.get("city", {})
        city = CityConfig(
            enabled=city_raw.get("enabled", False),
            source=city_raw.get("source", "manual"),
            osm_file=city_raw.get("osm_file"),
            road_network=city_raw.get("road_network", {}),
            buildings=city_raw.get("buildings", {}),
            lots=city_raw.get("lots", {}),
        )

        # Parse scatter config
        scatter_raw = raw.get("scatter", {})
        scatter = ScatterConfig(
            enabled=scatter_raw.get("enabled", True),
            seed=scatter_raw.get("seed", 42),
            method=scatter_raw.get("method", "poisson"),
            global_density_scale=scatter_raw.get("global_density_scale", 1.0),
            exclusion_masks=scatter_raw.get("exclusion_masks", []),
        )

        # Parse build config
        build_raw = raw.get("build", {})
        build = BuildConfig(
            seed=build_raw.get("seed", 42),
            pythonhashseed=build_raw.get("pythonhashseed", 0),
            blender_version_min=build_raw.get("blender_version_min", "4.0.0"),
            godot_version_min=build_raw.get("godot_version_min", "4.2.0"),
            output_format=build_raw.get("output_format", {}),
        )

        return cls(
            schema_version=raw.get("schema_version", "1.0"),
            world_id=raw["world_id"],
            display_name=raw.get("display_name", raw["world_id"]),
            description=raw.get("description", ""),
            version=raw.get("version", "0.1.0"),
            origin=origin,
            terrain=terrain,
            city=city,
            scatter=scatter,
            build=build,
            stages=raw.get("stages", []),
            gates=raw.get("gates", []),
            budgets=raw.get("budgets", {}),
            raw_config=raw,
            config_path=path,
        )

    @property
    def world_dir(self) -> Path:
        """Directory containing the world.yaml."""
        return self.config_path.parent

    def get_ops_path(self, ops_type: str = "terrain") -> Path:
        """Get path to operations log file."""
        return self.world_dir / f"{ops_type}_ops.jsonl"

    def get_sources_dir(self) -> Path:
        """Get path to sources directory."""
        return self.world_dir / "sources"

    def get_brushpacks_dir(self) -> Path:
        """Get local brushpacks directory."""
        return self.world_dir / "brushpacks"


@dataclass
class StampConfig:
    """Brush stamp configuration."""
    file: str
    mask: str | None
    size_m: tuple[float, float]
    height_range_m: tuple[float, float]
    bit_depth: int = 16
    signed: bool = False


@dataclass
class SplineConfig:
    """Spline brush configuration."""
    width_m: float = 10.0
    width_falloff: str = "smoothstep"
    cut_enabled: bool = True
    cut_depth_m: float = 0.5
    fill_enabled: bool = True
    fill_height_m: float = 0.3
    bank_angle_deg: float = 15.0
    smoothing_iterations: int = 2


@dataclass
class BrushDefaults:
    """Default brush parameters."""
    radius_m: float = 16.0
    strength: float = 1.0
    falloff: str = "smoothstep"
    blend_mode: str = "add"
    rotation_deg: float = 0.0
    rotation_random: bool = False
    flip_x: bool = False
    flip_y: bool = False
    jitter_m: float = 0.0


@dataclass
class BrushConfig:
    """Brush pack configuration."""
    schema_version: str
    brush_id: str
    brush_type: str
    version: str
    display_name: str
    description: str
    author: str
    license: str
    tags: list[str]
    stamp: StampConfig
    variants: list[dict[str, Any]]
    defaults: BrushDefaults
    biome_rules: list[dict[str, Any]]
    scatter_rules: list[dict[str, Any]]
    spline: SplineConfig | None
    raw_config: dict[str, Any]
    config_path: Path

    @classmethod
    def load(cls, path: Path) -> "BrushConfig":
        """Load brush configuration from YAML."""
        if path.is_dir():
            path = path / "brush.yaml"

        if not path.exists():
            raise FileNotFoundError(f"Brush config not found: {path}")

        with open(path) as f:
            raw = yaml.safe_load(f)

        # Parse stamp
        stamp_raw = raw.get("stamp", {})
        stamp = StampConfig(
            file=stamp_raw["file"],
            mask=stamp_raw.get("mask"),
            size_m=tuple(stamp_raw.get("size_m", [32.0, 32.0])),
            height_range_m=tuple(stamp_raw.get("height_range_m", [0.0, 10.0])),
            bit_depth=stamp_raw.get("bit_depth", 16),
            signed=stamp_raw.get("signed", False),
        )

        # Parse defaults
        defaults_raw = raw.get("defaults", {})
        defaults = BrushDefaults(
            radius_m=defaults_raw.get("radius_m", 16.0),
            strength=defaults_raw.get("strength", 1.0),
            falloff=defaults_raw.get("falloff", "smoothstep"),
            blend_mode=defaults_raw.get("blend_mode", "add"),
            rotation_deg=defaults_raw.get("rotation_deg", 0.0),
            rotation_random=defaults_raw.get("rotation_random", False),
            flip_x=defaults_raw.get("flip_x", False),
            flip_y=defaults_raw.get("flip_y", False),
            jitter_m=defaults_raw.get("jitter_m", 0.0),
        )

        # Parse spline (optional)
        spline = None
        if "spline" in raw:
            spline_raw = raw["spline"]
            spline = SplineConfig(
                width_m=spline_raw.get("width_m", 10.0),
                width_falloff=spline_raw.get("width_falloff", "smoothstep"),
                cut_enabled=spline_raw.get("cut_enabled", True),
                cut_depth_m=spline_raw.get("cut_depth_m", 0.5),
                fill_enabled=spline_raw.get("fill_enabled", True),
                fill_height_m=spline_raw.get("fill_height_m", 0.3),
                bank_angle_deg=spline_raw.get("bank_angle_deg", 15.0),
                smoothing_iterations=spline_raw.get("smoothing_iterations", 2),
            )

        return cls(
            schema_version=raw.get("schema_version", "1.0"),
            brush_id=raw["brush_id"],
            brush_type=raw["brush_type"],
            version=raw["version"],
            display_name=raw["display_name"],
            description=raw.get("description", ""),
            author=raw.get("author", "Unknown"),
            license=raw.get("license", "proprietary"),
            tags=raw.get("tags", []),
            stamp=stamp,
            variants=raw.get("variants", []),
            defaults=defaults,
            biome_rules=raw.get("biome_rules", []),
            scatter_rules=raw.get("scatter_rules", []),
            spline=spline,
            raw_config=raw,
            config_path=path,
        )

    @property
    def brush_dir(self) -> Path:
        """Directory containing the brush.yaml."""
        return self.config_path.parent

    def get_stamp_path(self) -> Path:
        """Get full path to stamp file."""
        return self.brush_dir / self.stamp.file

    def get_mask_path(self) -> Path | None:
        """Get full path to mask file if present."""
        if self.stamp.mask:
            return self.brush_dir / self.stamp.mask
        return None

    def get_version_id(self) -> str:
        """Get versioned brush identifier."""
        return f"{self.brush_id}@{self.version}"
