"""
Procedural Terrain Generation System.

Creates believable landscapes with climate-based biomes, geographic features,
and points of interest placement.

Key features:
- Multi-octave noise for natural terrain shapes
- Temperature/moisture-based biome determination
- Rain shadows from mountains
- Rivers that flow downhill to oceans
- Geographic features: mountains, coastlines, valleys
- Points of interest placement
"""

from __future__ import annotations

import enum
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from scipy.ndimage import gaussian_filter, label, distance_transform_edt


class BiomeType(enum.Enum):
    """Supported biome types based on Whittaker biome diagram."""
    OCEAN = "ocean"
    DESERT = "desert"
    GRASSLAND = "grassland"
    FOREST = "forest"
    JUNGLE = "jungle"
    TUNDRA = "tundra"
    MOUNTAINS = "mountains"
    SWAMP = "swamp"
    BEACH = "beach"
    SNOW = "snow"


@dataclass
class NoiseParams:
    """Parameters for multi-octave noise generation."""
    octaves: int = 6
    persistence: float = 0.5  # Amplitude decay per octave
    lacunarity: float = 2.0   # Frequency increase per octave
    scale: float = 0.005      # Base frequency
    seed: int = 42


@dataclass
class ClimateParams:
    """Parameters for climate simulation."""
    sea_level: float = 0.35           # Normalized height for ocean threshold
    latitude_temp_range: float = 40.0 # Temperature variation from equator to poles (C)
    base_temp: float = 25.0           # Temperature at equator at sea level (C)
    altitude_lapse_rate: float = 6.5  # Temperature drop per 1000m altitude (C)
    moisture_decay: float = 0.7       # Moisture decay in rain shadows
    prevailing_wind: str = "west"     # Direction moisture comes from
    seed: int = 42


@dataclass
class FeatureParams:
    """Parameters for geographic feature generation."""
    river_threshold: float = 0.01     # Flow accumulation threshold for rivers
    min_river_length: int = 20        # Minimum river length in cells
    poi_density: float = 0.0001       # POIs per cell
    mountain_threshold: float = 0.75  # Height threshold for mountain peaks
    seed: int = 42


@dataclass
class Feature:
    """A geographic feature or point of interest."""
    feature_type: str
    position: tuple[int, int]  # (row, col) in grid coordinates
    world_position: tuple[float, float] | None = None  # (x, y) in meters
    properties: dict[str, Any] = field(default_factory=dict)


@dataclass
class TerrainGenerationResult:
    """Result of terrain generation."""
    heightmap: np.ndarray           # 2D array of heights (0-1 normalized)
    biome_map: np.ndarray           # 2D array of BiomeType enum values
    temperature_map: np.ndarray     # 2D array of temperatures (Celsius)
    moisture_map: np.ndarray        # 2D array of moisture (0-1)
    river_map: np.ndarray           # 2D boolean array of river locations
    features: list[Feature]         # Points of interest
    metadata: dict[str, Any]        # Generation metadata


class NoiseGenerator:
    """
    Multi-octave noise generator for natural-looking terrain.

    Uses gradient noise (Perlin-like) with multiple octaves for
    fractal detail at different scales.
    """

    def __init__(self, params: NoiseParams | None = None):
        self.params = params or NoiseParams()
        self._rng = np.random.default_rng(self.params.seed)

        # Pre-generate gradient vectors for smoother noise
        self._gradients = self._generate_gradients(256)

    def _generate_gradients(self, size: int) -> np.ndarray:
        """Generate random unit gradients for noise."""
        angles = self._rng.uniform(0, 2 * np.pi, size)
        return np.stack([np.cos(angles), np.sin(angles)], axis=1)

    def _fade(self, t: np.ndarray) -> np.ndarray:
        """Smoothstep fade function for interpolation."""
        return t * t * t * (t * (t * 6 - 15) + 10)

    def _lerp(self, a: np.ndarray, b: np.ndarray, t: np.ndarray) -> np.ndarray:
        """Linear interpolation."""
        return a + t * (b - a)

    def _gradient_noise_2d(
        self,
        shape: tuple[int, int],
        frequency: float,
        seed_offset: int = 0
    ) -> np.ndarray:
        """Generate a single octave of gradient noise."""
        h, w = shape

        # Create coordinate grid
        y = np.linspace(0, h * frequency, h)
        x = np.linspace(0, w * frequency, w)
        xv, yv = np.meshgrid(x, y)

        # Integer and fractional parts
        xi = np.floor(xv).astype(int)
        yi = np.floor(yv).astype(int)
        xf = xv - xi
        yf = yv - yi

        # Fade curves for smooth interpolation
        u = self._fade(xf)
        v = self._fade(yf)

        # Hash function using permutation table
        rng = np.random.default_rng(self.params.seed + seed_offset)
        perm = rng.permutation(256)

        def hash_coord(x: np.ndarray, y: np.ndarray) -> np.ndarray:
            return perm[(perm[x % 256] + y) % 256]

        # Get gradient indices for corners
        aa = hash_coord(xi, yi)
        ab = hash_coord(xi, yi + 1)
        ba = hash_coord(xi + 1, yi)
        bb = hash_coord(xi + 1, yi + 1)

        # Compute dot products with gradients
        def dot_gradient(gi: np.ndarray, dx: np.ndarray, dy: np.ndarray) -> np.ndarray:
            gradx = self._gradients[gi % len(self._gradients), 0]
            grady = self._gradients[gi % len(self._gradients), 1]
            return gradx * dx + grady * dy

        n00 = dot_gradient(aa, xf, yf)
        n10 = dot_gradient(ba, xf - 1, yf)
        n01 = dot_gradient(ab, xf, yf - 1)
        n11 = dot_gradient(bb, xf - 1, yf - 1)

        # Interpolate
        nx0 = self._lerp(n00, n10, u)
        nx1 = self._lerp(n01, n11, u)
        noise = self._lerp(nx0, nx1, v)

        return noise

    def generate(
        self,
        shape: tuple[int, int],
        params: NoiseParams | None = None
    ) -> np.ndarray:
        """
        Generate multi-octave noise.

        Args:
            shape: (height, width) of output array
            params: Override default noise parameters

        Returns:
            2D array of noise values normalized to [0, 1]
        """
        params = params or self.params

        noise = np.zeros(shape, dtype=np.float64)
        amplitude = 1.0
        frequency = params.scale
        max_value = 0.0

        for i in range(params.octaves):
            octave_noise = self._gradient_noise_2d(shape, frequency, seed_offset=i * 100)
            noise += amplitude * octave_noise
            max_value += amplitude
            amplitude *= params.persistence
            frequency *= params.lacunarity

        # Normalize to [0, 1]
        noise = (noise / max_value + 1) / 2
        noise = np.clip(noise, 0, 1)

        return noise.astype(np.float32)

    def generate_ridged(
        self,
        shape: tuple[int, int],
        params: NoiseParams | None = None
    ) -> np.ndarray:
        """Generate ridged multi-fractal noise for mountains."""
        params = params or self.params

        noise = np.zeros(shape, dtype=np.float64)
        amplitude = 1.0
        frequency = params.scale
        max_value = 0.0

        for i in range(params.octaves):
            octave_noise = self._gradient_noise_2d(shape, frequency, seed_offset=i * 100)
            # Ridge transformation: 1 - |noise|
            octave_noise = 1 - np.abs(octave_noise)
            octave_noise = octave_noise ** 2  # Sharpen ridges
            noise += amplitude * octave_noise
            max_value += amplitude
            amplitude *= params.persistence
            frequency *= params.lacunarity

        noise = noise / max_value
        return noise.astype(np.float32)


class ClimateSimulator:
    """
    Simulates climate based on geography.

    Models:
    - Temperature variation with latitude and altitude
    - Moisture distribution with rain shadows
    - Prevailing wind effects on precipitation
    """

    def __init__(self, params: ClimateParams | None = None):
        self.params = params or ClimateParams()
        self._rng = np.random.default_rng(self.params.seed)

    def compute_temperature(
        self,
        heightmap: np.ndarray,
        height_min: float = 0.0,
        height_max: float = 1000.0
    ) -> np.ndarray:
        """
        Compute temperature map based on latitude and altitude.

        Temperature decreases:
        - Towards poles (latitude effect)
        - With altitude (lapse rate)
        """
        h, w = heightmap.shape

        # Latitude effect: assume y=0 is north pole, y=h is south pole
        # Temperature peaks at equator (y = h/2)
        y_coords = np.arange(h, dtype=np.float32)
        latitude_factor = 1 - 2 * np.abs(y_coords / h - 0.5)  # 0 at poles, 1 at equator
        latitude_temp = latitude_factor[:, np.newaxis] * self.params.latitude_temp_range

        # Base temperature with latitude
        temp = self.params.base_temp - self.params.latitude_temp_range / 2 + latitude_temp
        temp = np.broadcast_to(temp, (h, w)).copy()

        # Altitude effect
        altitude_m = heightmap * (height_max - height_min) + height_min
        altitude_m = np.maximum(altitude_m, 0)  # Only above sea level
        altitude_drop = (altitude_m / 1000) * self.params.altitude_lapse_rate
        temp = temp - altitude_drop

        return temp.astype(np.float32)

    def compute_moisture(
        self,
        heightmap: np.ndarray,
        sea_level: float | None = None
    ) -> np.ndarray:
        """
        Compute moisture map with rain shadow effects.

        Moisture is high near oceans and decreases:
        - With distance from ocean
        - In rain shadows of mountains
        """
        h, w = heightmap.shape
        sea_level = sea_level if sea_level is not None else self.params.sea_level

        # Ocean mask
        ocean_mask = heightmap < sea_level

        # Base moisture from distance to ocean
        if np.any(ocean_mask):
            # Distance transform gives distance to nearest ocean
            distance_to_ocean = distance_transform_edt(~ocean_mask)
            # Exponential decay with distance
            base_moisture = np.exp(-distance_to_ocean / (w * 0.3))
        else:
            # No ocean - use edge moisture
            base_moisture = np.zeros_like(heightmap)
            # Assume moisture comes from west
            for i in range(w):
                base_moisture[:, i] = 0.8 * (1 - i / w)

        # Rain shadow effect
        moisture = base_moisture.copy()

        # Wind direction determines shadow direction
        if self.params.prevailing_wind == "west":
            # Process west to east, mountains block moisture
            for x in range(1, w):
                # Moisture at this column depends on previous column
                prev_moisture = moisture[:, x - 1]
                # Height difference - positive means upslope
                height_diff = heightmap[:, x] - heightmap[:, x - 1]

                # Upslope: precipitation (lose moisture)
                # Downslope: slight moisture gain from remaining air
                upslope = height_diff > 0
                moisture[:, x] = np.where(
                    upslope,
                    prev_moisture * (1 - height_diff * 2),  # Lose moisture climbing
                    prev_moisture * (1 + np.minimum(0.1, -height_diff))  # Slight recovery
                )
                # Cap moisture
                moisture[:, x] = np.clip(moisture[:, x], 0.05, 1.0)

        elif self.params.prevailing_wind == "east":
            for x in range(w - 2, -1, -1):
                prev_moisture = moisture[:, x + 1]
                height_diff = heightmap[:, x] - heightmap[:, x + 1]
                upslope = height_diff > 0
                moisture[:, x] = np.where(
                    upslope,
                    prev_moisture * (1 - height_diff * 2),
                    prev_moisture * (1 + np.minimum(0.1, -height_diff))
                )
                moisture[:, x] = np.clip(moisture[:, x], 0.05, 1.0)

        # Smooth the moisture map
        moisture = gaussian_filter(moisture, sigma=3)

        # Ocean always has maximum moisture
        moisture[ocean_mask] = 1.0

        return moisture.astype(np.float32)


class BiomeClassifier:
    """
    Classifies terrain into biomes based on temperature and moisture.

    Uses a simplified Whittaker biome diagram approach.
    """

    # Biome thresholds: (min_temp, max_temp, min_moisture, max_moisture)
    # Listed in priority order (later entries override earlier)
    BIOME_THRESHOLDS = [
        # Base biomes (checked first)
        (BiomeType.DESERT, -5, 45, 0.0, 0.2),
        (BiomeType.GRASSLAND, 5, 35, 0.2, 0.5),
        (BiomeType.FOREST, 0, 25, 0.4, 0.8),
        (BiomeType.JUNGLE, 20, 40, 0.7, 1.0),
        (BiomeType.TUNDRA, -30, 5, 0.0, 0.6),
        (BiomeType.SWAMP, 10, 35, 0.8, 1.0),
        # Cold high moisture -> tundra not swamp
        (BiomeType.TUNDRA, -30, 5, 0.6, 1.0),
    ]

    def __init__(self, sea_level: float = 0.35, mountain_threshold: float = 0.75):
        self.sea_level = sea_level
        self.mountain_threshold = mountain_threshold

    def classify(
        self,
        heightmap: np.ndarray,
        temperature: np.ndarray,
        moisture: np.ndarray
    ) -> np.ndarray:
        """
        Classify each cell into a biome type.

        Special rules:
        - Below sea level -> OCEAN
        - Just above sea level -> BEACH
        - Very high altitude -> MOUNTAINS or SNOW
        """
        h, w = heightmap.shape

        # Start with grassland as default
        biome_map = np.full((h, w), BiomeType.GRASSLAND.value, dtype=object)

        # Ocean
        ocean_mask = heightmap < self.sea_level
        biome_map[ocean_mask] = BiomeType.OCEAN.value

        # Beach (narrow band above sea level)
        beach_threshold = self.sea_level + 0.02
        beach_mask = (heightmap >= self.sea_level) & (heightmap < beach_threshold)
        biome_map[beach_mask] = BiomeType.BEACH.value

        # Land biomes based on temperature/moisture
        land_mask = heightmap >= beach_threshold

        for biome, min_temp, max_temp, min_moist, max_moist in self.BIOME_THRESHOLDS:
            temp_match = (temperature >= min_temp) & (temperature < max_temp)
            moist_match = (moisture >= min_moist) & (moisture < max_moist)
            biome_match = land_mask & temp_match & moist_match
            biome_map[biome_match] = biome.value

        # High altitude overrides
        mountain_mask = heightmap >= self.mountain_threshold
        biome_map[mountain_mask] = BiomeType.MOUNTAINS.value

        # Very cold mountain tops get snow
        snow_mask = mountain_mask & (temperature < 0)
        biome_map[snow_mask] = BiomeType.SNOW.value

        return biome_map


class FeatureGenerator:
    """
    Generates geographic features: rivers, peaks, and points of interest.
    """

    def __init__(self, params: FeatureParams | None = None):
        self.params = params or FeatureParams()
        self._rng = np.random.default_rng(self.params.seed)

    def _compute_flow_direction(self, heightmap: np.ndarray) -> np.ndarray:
        """
        Compute flow direction for each cell (D8 method).

        Returns array where value indicates direction of steepest descent:
        0=E, 1=SE, 2=S, 3=SW, 4=W, 5=NW, 6=N, 7=NE, -1=sink
        """
        h, w = heightmap.shape
        flow = np.full((h, w), -1, dtype=np.int8)

        # Direction offsets: E, SE, S, SW, W, NW, N, NE
        dy = [0, 1, 1, 1, 0, -1, -1, -1]
        dx = [1, 1, 0, -1, -1, -1, 0, 1]

        # Pad heightmap to handle edges
        padded = np.pad(heightmap, 1, mode='edge')

        for y in range(h):
            for x in range(w):
                current_height = padded[y + 1, x + 1]
                steepest_slope = 0
                steepest_dir = -1

                for d in range(8):
                    ny, nx = y + 1 + dy[d], x + 1 + dx[d]
                    neighbor_height = padded[ny, nx]

                    # Distance factor for diagonal
                    dist = np.sqrt(2) if d % 2 == 1 else 1.0
                    slope = (current_height - neighbor_height) / dist

                    if slope > steepest_slope:
                        steepest_slope = slope
                        steepest_dir = d

                flow[y, x] = steepest_dir

        return flow

    def _compute_flow_accumulation(
        self,
        heightmap: np.ndarray,
        flow_direction: np.ndarray
    ) -> np.ndarray:
        """Compute flow accumulation - number of upstream cells."""
        h, w = heightmap.shape
        accumulation = np.ones((h, w), dtype=np.float32)

        # Direction offsets
        dy = [0, 1, 1, 1, 0, -1, -1, -1]
        dx = [1, 1, 0, -1, -1, -1, 0, 1]

        # Process cells from highest to lowest
        indices = np.argsort(heightmap.ravel())[::-1]

        for idx in indices:
            y, x = divmod(idx, w)
            direction = flow_direction[y, x]

            if direction >= 0:
                ny = y + dy[direction]
                nx = x + dx[direction]

                if 0 <= ny < h and 0 <= nx < w:
                    accumulation[ny, nx] += accumulation[y, x]

        return accumulation

    def generate_rivers(
        self,
        heightmap: np.ndarray,
        sea_level: float = 0.35
    ) -> tuple[np.ndarray, list[Feature]]:
        """
        Generate rivers that flow downhill to ocean.

        Returns:
            river_map: Boolean array of river cells
            river_features: List of Feature objects for river sources/mouths
        """
        h, w = heightmap.shape

        # Compute flow
        flow_dir = self._compute_flow_direction(heightmap)
        flow_acc = self._compute_flow_accumulation(heightmap, flow_dir)

        # Rivers form where flow accumulation exceeds threshold
        threshold = flow_acc.max() * self.params.river_threshold
        river_mask = (flow_acc > threshold) & (heightmap >= sea_level)

        # Remove short rivers using connected component analysis
        labeled, num_features = label(river_mask)
        for i in range(1, num_features + 1):
            component_mask = labeled == i
            if np.sum(component_mask) < self.params.min_river_length:
                river_mask[component_mask] = False

        # Find river sources (highest points) and mouths (where they meet ocean)
        river_features = []
        ocean_mask = heightmap < sea_level

        # Find river mouths (river cells adjacent to ocean)
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if river_mask[y, x]:
                    # Check if adjacent to ocean
                    neighbors = ocean_mask[y-1:y+2, x-1:x+2]
                    if np.any(neighbors):
                        river_features.append(Feature(
                            feature_type="river_mouth",
                            position=(y, x),
                            properties={"flow_accumulation": float(flow_acc[y, x])}
                        ))

        return river_mask, river_features

    def find_mountain_peaks(self, heightmap: np.ndarray) -> list[Feature]:
        """Find local maxima that qualify as mountain peaks."""
        h, w = heightmap.shape
        peaks = []

        threshold = self.params.mountain_threshold

        # Check each cell for local maximum
        for y in range(2, h - 2):
            for x in range(2, w - 2):
                if heightmap[y, x] >= threshold:
                    # Check 5x5 neighborhood
                    neighborhood = heightmap[y-2:y+3, x-2:x+3]
                    if heightmap[y, x] >= neighborhood.max():
                        peaks.append(Feature(
                            feature_type="mountain_peak",
                            position=(y, x),
                            properties={
                                "height": float(heightmap[y, x]),
                                "prominence": float(heightmap[y, x] - neighborhood.mean())
                            }
                        ))

        return peaks

    def generate_poi(
        self,
        heightmap: np.ndarray,
        biome_map: np.ndarray,
        river_map: np.ndarray
    ) -> list[Feature]:
        """
        Generate points of interest based on geography.

        POI types:
        - village: Low slope, near water, temperate biome
        - ruins: Varied locations, prefer mysterious biomes
        - cave: Mountain/hill terrain
        - oasis: Desert biome near water source
        """
        h, w = heightmap.shape
        pois = []

        # Compute slope for settlement placement
        gy, gx = np.gradient(heightmap)
        slope = np.sqrt(gx**2 + gy**2)

        # Distance to river
        if np.any(river_map):
            river_distance = distance_transform_edt(~river_map)
        else:
            river_distance = np.full_like(heightmap, np.inf)

        # Calculate number of POIs based on density
        num_pois = int(h * w * self.params.poi_density)

        # POI type weights based on biome
        poi_types = {
            BiomeType.GRASSLAND.value: ["village", "farm", "tower"],
            BiomeType.FOREST.value: ["cabin", "ruins", "shrine"],
            BiomeType.JUNGLE.value: ["ruins", "temple", "camp"],
            BiomeType.DESERT.value: ["oasis", "ruins", "tomb"],
            BiomeType.TUNDRA.value: ["cabin", "cave", "camp"],
            BiomeType.MOUNTAINS.value: ["cave", "mine", "fortress"],
            BiomeType.SWAMP.value: ["ruins", "camp", "shrine"],
        }

        # Generate candidate positions
        candidates = []
        for _ in range(num_pois * 10):  # Generate more candidates than needed
            y = self._rng.integers(10, h - 10)
            x = self._rng.integers(10, w - 10)

            biome = biome_map[y, x]
            if biome in (BiomeType.OCEAN.value, BiomeType.BEACH.value):
                continue

            # Score based on suitability
            score = 1.0
            score -= slope[y, x] * 5  # Prefer flat terrain
            if river_distance[y, x] < 20:
                score += 0.3  # Near water is good

            candidates.append((score, y, x, biome))

        # Sort by score and pick top candidates with spacing
        candidates.sort(key=lambda c: -c[0])

        min_spacing = 30  # Minimum distance between POIs
        used_positions = []

        for score, y, x, biome in candidates:
            if len(pois) >= num_pois:
                break

            # Check spacing
            too_close = False
            for uy, ux in used_positions:
                if np.sqrt((y - uy)**2 + (x - ux)**2) < min_spacing:
                    too_close = True
                    break

            if too_close:
                continue

            # Select POI type based on biome
            available_types = poi_types.get(biome, ["ruins"])
            poi_type = self._rng.choice(available_types)

            pois.append(Feature(
                feature_type=poi_type,
                position=(y, x),
                properties={
                    "biome": biome,
                    "slope": float(slope[y, x]),
                    "near_water": bool(river_distance[y, x] < 20)
                }
            ))
            used_positions.append((y, x))

        return pois


class TerrainGenerator:
    """
    Main terrain generation orchestrator.

    Combines noise generation, climate simulation, biome classification,
    and feature placement into a complete terrain generation pipeline.
    """

    def __init__(
        self,
        noise_params: NoiseParams | None = None,
        climate_params: ClimateParams | None = None,
        feature_params: FeatureParams | None = None,
        seed: int = 42
    ):
        self.noise_params = noise_params or NoiseParams(seed=seed)
        self.climate_params = climate_params or ClimateParams(seed=seed)
        self.feature_params = feature_params or FeatureParams(seed=seed)
        self.seed = seed

        # Initialize components
        self.noise_gen = NoiseGenerator(self.noise_params)
        self.climate_sim = ClimateSimulator(self.climate_params)
        self.biome_classifier = BiomeClassifier(
            sea_level=self.climate_params.sea_level,
            mountain_threshold=self.feature_params.mountain_threshold
        )
        self.feature_gen = FeatureGenerator(self.feature_params)

    def generate(
        self,
        width: int,
        height: int,
        height_min: float = 0.0,
        height_max: float = 1000.0,
        meters_per_pixel: float = 1.0
    ) -> TerrainGenerationResult:
        """
        Generate complete terrain with all features.

        Args:
            width: Width of terrain in pixels
            height: Height of terrain in pixels
            height_min: Minimum height in meters
            height_max: Maximum height in meters
            meters_per_pixel: Scale of the terrain

        Returns:
            TerrainGenerationResult with all terrain data
        """
        shape = (height, width)

        # Step 1: Generate base heightmap with multi-octave noise
        base_noise = self.noise_gen.generate(shape)

        # Add ridged noise for mountains
        mountain_params = NoiseParams(
            octaves=4,
            persistence=0.45,
            lacunarity=2.2,
            scale=0.003,
            seed=self.seed + 100
        )
        mountain_noise = self.noise_gen.generate_ridged(shape, mountain_params)

        # Add continent shapes with low-frequency noise
        continent_params = NoiseParams(
            octaves=3,
            persistence=0.4,
            lacunarity=2.0,
            scale=0.001,
            seed=self.seed + 200
        )
        continent_noise = self.noise_gen.generate(shape, continent_params)

        # Combine noise layers
        heightmap = (
            0.5 * base_noise +
            0.3 * mountain_noise +
            0.2 * continent_noise
        )

        # Apply continental shelf effect - push edges down for oceans
        edge_falloff = self._create_edge_falloff(shape, margin=0.15)
        heightmap = heightmap * edge_falloff

        # Normalize
        heightmap = (heightmap - heightmap.min()) / (heightmap.max() - heightmap.min() + 1e-8)

        # Apply slight blur for smoother terrain
        heightmap = gaussian_filter(heightmap, sigma=1.5)

        # Step 2: Simulate climate
        temperature = self.climate_sim.compute_temperature(
            heightmap, height_min, height_max
        )
        moisture = self.climate_sim.compute_moisture(
            heightmap, self.climate_params.sea_level
        )

        # Step 3: Classify biomes
        biome_map = self.biome_classifier.classify(heightmap, temperature, moisture)

        # Step 4: Generate features
        river_map, river_features = self.feature_gen.generate_rivers(
            heightmap, self.climate_params.sea_level
        )
        mountain_peaks = self.feature_gen.find_mountain_peaks(heightmap)
        pois = self.feature_gen.generate_poi(heightmap, biome_map, river_map)

        # Combine all features
        all_features = river_features + mountain_peaks + pois

        # Add world coordinates to features
        for feature in all_features:
            y, x = feature.position
            feature.world_position = (
                x * meters_per_pixel,
                y * meters_per_pixel
            )

        # Compute statistics
        biome_counts = {}
        unique_biomes = np.unique(biome_map)
        for biome in unique_biomes:
            count = np.sum(biome_map == biome)
            biome_counts[biome] = float(count / biome_map.size)

        metadata = {
            "seed": self.seed,
            "dimensions": {"width": width, "height": height},
            "height_range": {"min": height_min, "max": height_max},
            "meters_per_pixel": meters_per_pixel,
            "biome_coverage": biome_counts,
            "feature_counts": {
                "rivers": len(river_features),
                "mountain_peaks": len(mountain_peaks),
                "pois": len(pois)
            },
            "climate": {
                "temperature_range": (float(temperature.min()), float(temperature.max())),
                "moisture_range": (float(moisture.min()), float(moisture.max()))
            }
        }

        return TerrainGenerationResult(
            heightmap=heightmap,
            biome_map=biome_map,
            temperature_map=temperature,
            moisture_map=moisture,
            river_map=river_map,
            features=all_features,
            metadata=metadata
        )

    def _create_edge_falloff(
        self,
        shape: tuple[int, int],
        margin: float = 0.15
    ) -> np.ndarray:
        """Create a falloff map to push terrain down at edges."""
        h, w = shape

        y = np.linspace(0, 1, h)
        x = np.linspace(0, 1, w)
        xv, yv = np.meshgrid(x, y)

        # Distance from center (0-1)
        dist_x = np.abs(xv - 0.5) * 2
        dist_y = np.abs(yv - 0.5) * 2

        # Smooth falloff starting at margin from edge
        falloff_x = np.clip((1 - dist_x - margin) / margin, 0, 1)
        falloff_y = np.clip((1 - dist_y - margin) / margin, 0, 1)

        # Combine with smooth minimum
        falloff = falloff_x * falloff_y

        # Smoothstep
        falloff = falloff * falloff * (3 - 2 * falloff)

        return falloff.astype(np.float32)

    def export(
        self,
        result: TerrainGenerationResult,
        output_dir: Path,
        prefix: str = "terrain"
    ) -> dict[str, Path]:
        """
        Export terrain data to files.

        Exports:
        - heightmap as 16-bit PNG
        - biome_map as categorical image
        - features as JSON
        - metadata as JSON
        """
        from PIL import Image

        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        exported = {}

        # Heightmap as 16-bit
        heightmap_16bit = (result.heightmap * 65535).astype(np.uint16)
        img = Image.fromarray(heightmap_16bit, mode='I;16')
        heightmap_path = output_dir / f"{prefix}_heightmap.png"
        img.save(heightmap_path)
        exported["heightmap"] = heightmap_path

        # Biome map as colored image
        biome_colors = {
            BiomeType.OCEAN.value: [0, 100, 200],
            BiomeType.BEACH.value: [240, 220, 150],
            BiomeType.DESERT.value: [230, 200, 100],
            BiomeType.GRASSLAND.value: [100, 180, 80],
            BiomeType.FOREST.value: [30, 120, 50],
            BiomeType.JUNGLE.value: [20, 90, 40],
            BiomeType.TUNDRA.value: [200, 210, 220],
            BiomeType.MOUNTAINS.value: [120, 110, 100],
            BiomeType.SWAMP.value: [60, 80, 50],
            BiomeType.SNOW.value: [250, 250, 255],
        }

        h, w = result.biome_map.shape
        biome_rgb = np.zeros((h, w, 3), dtype=np.uint8)
        for biome_type, color in biome_colors.items():
            mask = result.biome_map == biome_type
            biome_rgb[mask] = color

        # Overlay rivers
        biome_rgb[result.river_map] = [30, 80, 180]

        biome_img = Image.fromarray(biome_rgb, mode='RGB')
        biome_path = output_dir / f"{prefix}_biome.png"
        biome_img.save(biome_path)
        exported["biome_map"] = biome_path

        # Temperature map as grayscale
        temp_normalized = (result.temperature_map - result.temperature_map.min())
        temp_normalized = temp_normalized / (temp_normalized.max() + 1e-8)
        temp_8bit = (temp_normalized * 255).astype(np.uint8)
        temp_img = Image.fromarray(temp_8bit, mode='L')
        temp_path = output_dir / f"{prefix}_temperature.png"
        temp_img.save(temp_path)
        exported["temperature"] = temp_path

        # Moisture map as grayscale
        moisture_8bit = (result.moisture_map * 255).astype(np.uint8)
        moisture_img = Image.fromarray(moisture_8bit, mode='L')
        moisture_path = output_dir / f"{prefix}_moisture.png"
        moisture_img.save(moisture_path)
        exported["moisture"] = moisture_path

        # Features as JSON
        features_data = [
            {
                "type": f.feature_type,
                "position": f.position,
                "world_position": f.world_position,
                "properties": f.properties
            }
            for f in result.features
        ]
        features_path = output_dir / f"{prefix}_features.json"
        with open(features_path, "w") as fp:
            json.dump(features_data, fp, indent=2)
        exported["features"] = features_path

        # Metadata
        metadata_path = output_dir / f"{prefix}_metadata.json"
        with open(metadata_path, "w") as fp:
            json.dump(result.metadata, fp, indent=2)
        exported["metadata"] = metadata_path

        return exported


# Convenience function for quick terrain generation
def generate_terrain(
    width: int = 512,
    height: int = 512,
    seed: int = 42,
    **kwargs: Any
) -> TerrainGenerationResult:
    """
    Quick terrain generation with sensible defaults.

    Args:
        width: Terrain width in pixels
        height: Terrain height in pixels
        seed: Random seed for reproducibility
        **kwargs: Additional parameters for TerrainGenerator

    Returns:
        TerrainGenerationResult with complete terrain data
    """
    generator = TerrainGenerator(seed=seed)
    return generator.generate(width, height, **kwargs)
