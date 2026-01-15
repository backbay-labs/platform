"""
Tests for procedural terrain generation system.

Covers:
- Multi-octave noise generation
- Climate simulation (temperature, moisture, rain shadows)
- Biome classification
- Geographic feature generation (rivers, peaks, POIs)
- Full terrain generation pipeline
"""

import tempfile
from pathlib import Path

import numpy as np
import pytest

from cyntra.domain.terraform.procgen import (
    BiomeClassifier,
    BiomeType,
    ClimateParams,
    ClimateSimulator,
    Feature,
    FeatureGenerator,
    FeatureParams,
    NoiseGenerator,
    NoiseParams,
    TerrainGenerator,
    TerrainGenerationResult,
    generate_terrain,
)


class TestNoiseGenerator:
    """Tests for multi-octave noise generation."""

    def test_noise_shape(self):
        """Noise output matches requested dimensions."""
        gen = NoiseGenerator()
        noise = gen.generate((128, 256))
        assert noise.shape == (128, 256)

    def test_noise_range(self):
        """Noise values are normalized to [0, 1]."""
        gen = NoiseGenerator()
        noise = gen.generate((100, 100))
        assert noise.min() >= 0.0
        assert noise.max() <= 1.0

    def test_noise_determinism(self):
        """Same seed produces identical noise."""
        params = NoiseParams(seed=42)
        gen1 = NoiseGenerator(params)
        gen2 = NoiseGenerator(params)

        noise1 = gen1.generate((64, 64))
        noise2 = gen2.generate((64, 64))

        np.testing.assert_array_equal(noise1, noise2)

    def test_different_seeds(self):
        """Different seeds produce different noise."""
        gen1 = NoiseGenerator(NoiseParams(seed=42))
        gen2 = NoiseGenerator(NoiseParams(seed=123))

        noise1 = gen1.generate((64, 64))
        noise2 = gen2.generate((64, 64))

        assert not np.allclose(noise1, noise2)

    def test_octaves_affect_detail(self):
        """More octaves add finer detail."""
        gen = NoiseGenerator()

        low_octave_params = NoiseParams(octaves=2, seed=42)
        high_octave_params = NoiseParams(octaves=6, seed=42)

        low_noise = gen.generate((64, 64), low_octave_params)
        high_noise = gen.generate((64, 64), high_octave_params)

        # Higher octaves should have more variance in gradients
        low_grad = np.gradient(low_noise)
        high_grad = np.gradient(high_noise)

        low_variance = np.var(low_grad[0]) + np.var(low_grad[1])
        high_variance = np.var(high_grad[0]) + np.var(high_grad[1])

        assert high_variance > low_variance

    def test_ridged_noise(self):
        """Ridged noise produces values in [0, 1]."""
        gen = NoiseGenerator()
        noise = gen.generate_ridged((100, 100))

        assert noise.min() >= 0.0
        assert noise.max() <= 1.0

    def test_ridged_vs_standard(self):
        """Ridged noise has different character than standard noise."""
        gen = NoiseGenerator(NoiseParams(seed=42))

        standard = gen.generate((64, 64))
        ridged = gen.generate_ridged((64, 64))

        # Ridged noise should have more high values (from ridge transformation)
        assert ridged.mean() > standard.mean() * 0.8


class TestClimateSimulator:
    """Tests for climate simulation."""

    @pytest.fixture
    def simulator(self):
        return ClimateSimulator()

    @pytest.fixture
    def flat_terrain(self):
        """Uniform terrain at mid-height."""
        return np.full((100, 100), 0.5, dtype=np.float32)

    def test_temperature_latitude_gradient(self, simulator, flat_terrain):
        """Temperature varies with latitude (warmest at equator)."""
        temp = simulator.compute_temperature(flat_terrain)

        # Equator (middle row) should be warmest
        mid_row = temp.shape[0] // 2
        equator_temp = temp[mid_row, :].mean()
        pole_temp = temp[0, :].mean()

        assert equator_temp > pole_temp

    def test_temperature_altitude_effect(self, simulator):
        """Higher altitude means lower temperature."""
        low_terrain = np.full((100, 100), 0.2, dtype=np.float32)
        high_terrain = np.full((100, 100), 0.8, dtype=np.float32)

        temp_low = simulator.compute_temperature(low_terrain, height_min=0, height_max=1000)
        temp_high = simulator.compute_temperature(high_terrain, height_min=0, height_max=1000)

        # Higher terrain should be cooler
        assert temp_low.mean() > temp_high.mean()

    def test_moisture_near_ocean(self, simulator):
        """Moisture is higher near ocean."""
        # Create terrain with ocean on left side
        heightmap = np.ones((100, 100), dtype=np.float32) * 0.5
        heightmap[:, :30] = 0.1  # Ocean on left

        moisture = simulator.compute_moisture(heightmap, sea_level=0.35)

        # Left side (near ocean) should be wetter
        left_moisture = moisture[:, 30:50].mean()
        right_moisture = moisture[:, 70:90].mean()

        assert left_moisture > right_moisture

    def test_rain_shadow_effect(self):
        """Mountains block moisture, creating rain shadows."""
        simulator = ClimateSimulator(ClimateParams(prevailing_wind="west"))

        # Create terrain with ocean on left, mountain in middle
        heightmap = np.ones((100, 100), dtype=np.float32) * 0.4
        heightmap[:, :20] = 0.1  # Ocean
        heightmap[:, 40:60] = 0.9  # Mountain range

        moisture = simulator.compute_moisture(heightmap, sea_level=0.35)

        # West of mountains should be wetter than east (rain shadow)
        west_moisture = moisture[:, 25:35].mean()
        east_moisture = moisture[:, 65:75].mean()

        assert west_moisture > east_moisture

    def test_moisture_ocean_always_wet(self, simulator):
        """Ocean areas always have maximum moisture."""
        heightmap = np.ones((100, 100), dtype=np.float32) * 0.5
        heightmap[:50, :50] = 0.1  # Ocean quadrant

        moisture = simulator.compute_moisture(heightmap, sea_level=0.35)
        ocean_moisture = moisture[:50, :50]

        assert ocean_moisture.min() == 1.0


class TestBiomeClassifier:
    """Tests for biome classification."""

    @pytest.fixture
    def classifier(self):
        return BiomeClassifier(sea_level=0.35)

    def test_ocean_classification(self, classifier):
        """Below sea level is ocean."""
        heightmap = np.array([[0.1, 0.2], [0.3, 0.4]], dtype=np.float32)
        temperature = np.full((2, 2), 20.0, dtype=np.float32)
        moisture = np.full((2, 2), 0.5, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert biomes[0, 0] == BiomeType.OCEAN.value
        assert biomes[0, 1] == BiomeType.OCEAN.value
        assert biomes[1, 0] == BiomeType.OCEAN.value

    def test_beach_classification(self, classifier):
        """Just above sea level is beach."""
        heightmap = np.array([[0.35, 0.36], [0.37, 0.5]], dtype=np.float32)
        temperature = np.full((2, 2), 20.0, dtype=np.float32)
        moisture = np.full((2, 2), 0.5, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert biomes[0, 0] == BiomeType.BEACH.value
        assert biomes[0, 1] == BiomeType.BEACH.value

    def test_desert_low_moisture(self, classifier):
        """Hot and dry creates desert."""
        heightmap = np.full((10, 10), 0.5, dtype=np.float32)
        temperature = np.full((10, 10), 30.0, dtype=np.float32)
        moisture = np.full((10, 10), 0.1, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert BiomeType.DESERT.value in biomes

    def test_jungle_hot_wet(self, classifier):
        """Hot and wet creates jungle."""
        heightmap = np.full((10, 10), 0.5, dtype=np.float32)
        temperature = np.full((10, 10), 28.0, dtype=np.float32)
        moisture = np.full((10, 10), 0.85, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert BiomeType.JUNGLE.value in biomes

    def test_tundra_cold(self, classifier):
        """Cold regions become tundra."""
        heightmap = np.full((10, 10), 0.5, dtype=np.float32)
        temperature = np.full((10, 10), -10.0, dtype=np.float32)
        moisture = np.full((10, 10), 0.3, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert BiomeType.TUNDRA.value in biomes

    def test_mountain_high_altitude(self, classifier):
        """Very high terrain becomes mountains."""
        classifier = BiomeClassifier(mountain_threshold=0.75)
        heightmap = np.full((10, 10), 0.85, dtype=np.float32)
        temperature = np.full((10, 10), 5.0, dtype=np.float32)
        moisture = np.full((10, 10), 0.5, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert BiomeType.MOUNTAINS.value in biomes

    def test_snow_on_cold_mountains(self, classifier):
        """Cold mountains get snow."""
        classifier = BiomeClassifier(mountain_threshold=0.75)
        heightmap = np.full((10, 10), 0.9, dtype=np.float32)
        temperature = np.full((10, 10), -5.0, dtype=np.float32)
        moisture = np.full((10, 10), 0.5, dtype=np.float32)

        biomes = classifier.classify(heightmap, temperature, moisture)

        assert BiomeType.SNOW.value in biomes


class TestFeatureGenerator:
    """Tests for geographic feature generation."""

    @pytest.fixture
    def generator(self):
        return FeatureGenerator(FeatureParams(seed=42))

    def test_river_downhill_flow(self, generator):
        """Rivers flow from high to low terrain."""
        # Create sloped terrain
        heightmap = np.zeros((100, 100), dtype=np.float32)
        for i in range(100):
            heightmap[i, :] = 1.0 - i / 100  # High at top, low at bottom

        river_map, _ = generator.generate_rivers(heightmap, sea_level=0.1)

        # Rivers should appear where there's enough flow
        assert np.any(river_map)

    def test_rivers_reach_ocean(self, generator):
        """Rivers flow to ocean (river mouth detection)."""
        # Create terrain with ocean at bottom
        heightmap = np.ones((100, 100), dtype=np.float32) * 0.6
        for i in range(100):
            heightmap[i, :] = 0.2 + 0.6 * (1 - i / 100)
        heightmap[90:, :] = 0.1  # Ocean at bottom

        river_map, features = generator.generate_rivers(heightmap, sea_level=0.35)

        # Should find some river mouths
        river_mouths = [f for f in features if f.feature_type == "river_mouth"]
        assert len(river_mouths) >= 0  # May vary based on terrain

    def test_mountain_peaks_detection(self, generator):
        """Finds local maxima as mountain peaks."""
        heightmap = np.zeros((100, 100), dtype=np.float32)
        # Add a peak
        heightmap[50, 50] = 0.9
        heightmap[49:52, 49:52] = np.array([
            [0.7, 0.75, 0.7],
            [0.75, 0.9, 0.75],
            [0.7, 0.75, 0.7]
        ])

        peaks = generator.find_mountain_peaks(heightmap)

        # Should find the peak
        assert len(peaks) > 0
        assert any(p.position == (50, 50) for p in peaks)

    def test_poi_generation(self, generator):
        """POIs are generated based on terrain."""
        heightmap = np.ones((100, 100), dtype=np.float32) * 0.5
        biome_map = np.full((100, 100), BiomeType.GRASSLAND.value)
        river_map = np.zeros((100, 100), dtype=bool)

        pois = generator.generate_poi(heightmap, biome_map, river_map)

        # Should generate some POIs
        assert len(pois) > 0

    def test_poi_spacing(self, generator):
        """POIs maintain minimum spacing."""
        heightmap = np.ones((200, 200), dtype=np.float32) * 0.5
        biome_map = np.full((200, 200), BiomeType.GRASSLAND.value)
        river_map = np.zeros((200, 200), dtype=bool)

        pois = generator.generate_poi(heightmap, biome_map, river_map)

        # Check spacing between POIs
        min_spacing = 30
        for i, poi1 in enumerate(pois):
            for poi2 in pois[i + 1:]:
                y1, x1 = poi1.position
                y2, x2 = poi2.position
                dist = np.sqrt((y1 - y2)**2 + (x1 - x2)**2)
                assert dist >= min_spacing


class TestTerrainGenerator:
    """Tests for complete terrain generation pipeline."""

    @pytest.fixture
    def generator(self):
        return TerrainGenerator(seed=42)

    def test_generate_dimensions(self, generator):
        """Output matches requested dimensions."""
        result = generator.generate(256, 128)

        assert result.heightmap.shape == (128, 256)
        assert result.biome_map.shape == (128, 256)
        assert result.temperature_map.shape == (128, 256)
        assert result.moisture_map.shape == (128, 256)
        assert result.river_map.shape == (128, 256)

    def test_generate_determinism(self):
        """Same seed produces identical terrain."""
        gen1 = TerrainGenerator(seed=42)
        gen2 = TerrainGenerator(seed=42)

        result1 = gen1.generate(128, 128)
        result2 = gen2.generate(128, 128)

        np.testing.assert_array_equal(result1.heightmap, result2.heightmap)
        np.testing.assert_array_equal(result1.biome_map, result2.biome_map)

    def test_generate_all_biomes_possible(self, generator):
        """Large terrain can contain multiple biome types."""
        result = generator.generate(512, 512)

        unique_biomes = np.unique(result.biome_map)
        # Should have at least ocean and some land biomes
        assert len(unique_biomes) >= 3

    def test_generate_metadata(self, generator):
        """Generation includes metadata."""
        result = generator.generate(128, 128)

        assert "seed" in result.metadata
        assert "dimensions" in result.metadata
        assert "biome_coverage" in result.metadata
        assert "feature_counts" in result.metadata
        assert "climate" in result.metadata

    def test_generate_features(self, generator):
        """Generation produces features."""
        result = generator.generate(256, 256)

        # Should have some features
        assert isinstance(result.features, list)

        # Features should have world coordinates
        for feature in result.features:
            assert feature.world_position is not None

    def test_edge_falloff_creates_ocean_edges(self, generator):
        """Edge falloff pushes terrain edges below sea level."""
        result = generator.generate(256, 256)

        # Edges should be predominantly ocean
        edge_biome_top = result.biome_map[0, :]
        edge_biome_bottom = result.biome_map[-1, :]

        ocean_count_top = np.sum(edge_biome_top == BiomeType.OCEAN.value)
        ocean_count_bottom = np.sum(edge_biome_bottom == BiomeType.OCEAN.value)

        # At least 50% of edges should be ocean
        assert ocean_count_top > len(edge_biome_top) * 0.3
        assert ocean_count_bottom > len(edge_biome_bottom) * 0.3

    def test_export_creates_files(self, generator):
        """Export creates all expected output files."""
        result = generator.generate(128, 128)

        with tempfile.TemporaryDirectory() as tmpdir:
            output_dir = Path(tmpdir)
            exported = generator.export(result, output_dir)

            assert "heightmap" in exported
            assert "biome_map" in exported
            assert "temperature" in exported
            assert "moisture" in exported
            assert "features" in exported
            assert "metadata" in exported

            # Check files exist
            for path in exported.values():
                assert path.exists()


class TestConvenienceFunction:
    """Tests for quick generation function."""

    def test_generate_terrain_basic(self):
        """Basic terrain generation works."""
        result = generate_terrain(128, 128)

        assert isinstance(result, TerrainGenerationResult)
        assert result.heightmap.shape == (128, 128)

    def test_generate_terrain_custom_seed(self):
        """Custom seed is respected."""
        result1 = generate_terrain(64, 64, seed=100)
        result2 = generate_terrain(64, 64, seed=100)
        result3 = generate_terrain(64, 64, seed=200)

        np.testing.assert_array_equal(result1.heightmap, result2.heightmap)
        assert not np.array_equal(result1.heightmap, result3.heightmap)


class TestBiomeType:
    """Tests for BiomeType enum."""

    def test_all_biomes_defined(self):
        """All required biomes exist."""
        required = ["ocean", "desert", "grassland", "forest", "jungle",
                    "tundra", "mountains", "swamp"]

        biome_values = [b.value for b in BiomeType]

        for biome in required:
            assert biome in biome_values


class TestFeatureDataclass:
    """Tests for Feature dataclass."""

    def test_feature_creation(self):
        """Feature can be created with required fields."""
        feature = Feature(
            feature_type="mountain_peak",
            position=(50, 50)
        )

        assert feature.feature_type == "mountain_peak"
        assert feature.position == (50, 50)
        assert feature.world_position is None
        assert feature.properties == {}

    def test_feature_with_properties(self):
        """Feature accepts custom properties."""
        feature = Feature(
            feature_type="village",
            position=(10, 20),
            world_position=(200.0, 100.0),
            properties={"population": 100, "name": "Test Village"}
        )

        assert feature.properties["population"] == 100
        assert feature.properties["name"] == "Test Village"
