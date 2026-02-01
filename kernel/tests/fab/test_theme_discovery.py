"""
Tests for Theme Discovery System

Tests theme extraction from images and style clustering.
"""

import tempfile
from pathlib import Path

import numpy as np
import pytest
from PIL import Image


def create_test_image(
    color: tuple[int, int, int],
    size: tuple[int, int] = (100, 100),
    path: Path | None = None,
    gradient: bool = False,
) -> Path:
    """Create a test image with a dominant color."""
    if gradient:
        # Create gradient image
        arr = np.zeros((*size, 3), dtype=np.uint8)
        for i in range(size[0]):
            t = i / size[0]
            arr[i, :, 0] = int(color[0] * (1 - t))
            arr[i, :, 1] = int(color[1] * (1 - t))
            arr[i, :, 2] = int(color[2] * (1 - t))
        img = Image.fromarray(arr)
    else:
        img = Image.new("RGB", size, color)

    if path is None:
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
            path = Path(f.name)

    img.save(path)
    return path


class TestExtractedPalette:
    """Test ExtractedPalette dataclass."""

    def test_palette_creation(self):
        """Should create palette with correct fields."""
        from cyntra.fab.theme_discovery import ExtractedPalette

        palette = ExtractedPalette(
            dominant="#2c3e50",
            secondary="#34495e",
            accent="#3498db",
            danger="#e74c3c",
            neutral="#95a5a6",
            temperature="cool",
            confidence=0.8,
        )

        assert palette.dominant == "#2c3e50"
        assert palette.temperature == "cool"
        assert palette.confidence == 0.8

    def test_palette_to_dict(self):
        """Should convert to dict correctly."""
        from cyntra.fab.theme_discovery import ExtractedPalette

        palette = ExtractedPalette(
            dominant="#ff0000",
            secondary="#00ff00",
            accent="#0000ff",
            danger="#ff0000",
            neutral="#888888",
            temperature="warm",
            confidence=0.9,
            dominant_name="Red",
            accent_name="Blue",
        )

        data = palette.to_dict()

        assert data["dominant"]["hex"] == "#ff0000"
        assert data["dominant"]["name"] == "Red"
        assert data["accent"]["name"] == "Blue"
        assert data["temperature"] == "warm"


class TestExtractedShapeLanguage:
    """Test ExtractedShapeLanguage dataclass."""

    def test_shape_language_creation(self):
        """Should create shape language with correct fields."""
        from cyntra.fab.theme_discovery import ExtractedShapeLanguage

        shape = ExtractedShapeLanguage(
            geometry_softness=0.7,
            ornamentation_level=0.4,
            symmetry_preference=0.8,
            confidence=0.6,
        )

        assert shape.geometry_softness == 0.7
        assert shape.symmetry_preference == 0.8

    def test_shape_language_to_dict(self):
        """Should convert to dict with rounded values."""
        from cyntra.fab.theme_discovery import ExtractedShapeLanguage

        shape = ExtractedShapeLanguage(
            geometry_softness=0.7777,
            ornamentation_level=0.4444,
            symmetry_preference=0.8888,
            confidence=0.5,
        )

        data = shape.to_dict()

        assert data["geometry_softness"] == 0.78
        assert data["ornamentation_level"] == 0.44
        assert data["symmetry_preference"] == 0.89


class TestExtractedMaterials:
    """Test ExtractedMaterials dataclass."""

    def test_materials_creation(self):
        """Should create materials with correct fields."""
        from cyntra.fab.theme_discovery import ExtractedMaterials

        materials = ExtractedMaterials(
            categories=["metal", "wood"],
            surface_qualities=["reflective", "matte"],
            confidence=0.7,
        )

        assert "metal" in materials.categories
        assert "reflective" in materials.surface_qualities

    def test_materials_to_dict(self):
        """Should convert to list of dicts."""
        from cyntra.fab.theme_discovery import ExtractedMaterials

        materials = ExtractedMaterials(
            categories=["metal", "stone"],
            surface_qualities=["matte"],
            confidence=0.5,
        )

        data = materials.to_dict()

        assert len(data) == 2
        assert data[0]["category"] == "metal"
        assert data[0]["id"] == "metal"


class TestThemeDiscovery:
    """Test ThemeDiscovery class."""

    @pytest.fixture
    def temp_dir(self):
        """Create temporary directory for test images."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_discovery_initialization(self):
        """Should initialize without CLIP."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()
        assert discovery.clip is None

    def test_extract_from_single_image(self, temp_dir):
        """Should extract theme from a single image."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create blue image
        img_path = create_test_image((50, 100, 200), path=temp_dir / "blue.png")

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images([img_path], name_hint="ocean")

        assert theme.suggested_name == "ocean"
        assert theme.palette.confidence > 0
        assert len(theme.source_images) == 1

    def test_extract_from_multiple_images(self, temp_dir):
        """Should extract theme from multiple images."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create several images with similar colors
        paths = [
            create_test_image((50, 100, 150), path=temp_dir / "img1.png"),
            create_test_image((60, 110, 160), path=temp_dir / "img2.png"),
            create_test_image((45, 95, 145), path=temp_dir / "img3.png"),
        ]

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images(paths, name_hint="azure")

        assert len(theme.source_images) == 3
        # More images = higher confidence
        assert theme.palette.confidence >= 0.6

    def test_extract_empty_list_raises(self):
        """Should raise error for empty image list."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()

        with pytest.raises(ValueError, match="Need at least one image"):
            discovery.extract_from_images([])

    def test_extract_nonexistent_files(self, temp_dir):
        """Should handle missing files gracefully."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()

        # Mix of existing and non-existing
        real_path = create_test_image((100, 100, 100), path=temp_dir / "real.png")
        fake_path = temp_dir / "fake.png"

        theme = discovery.extract_from_images([real_path, fake_path])

        # Should use only valid files
        assert len(theme.source_images) == 1

    def test_temperature_detection_warm(self, temp_dir):
        """Should detect warm temperature from red/orange images."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create warm-colored images
        paths = [
            create_test_image((200, 100, 50), path=temp_dir / "warm1.png"),
            create_test_image((220, 120, 60), path=temp_dir / "warm2.png"),
        ]

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images(paths)

        assert theme.palette.temperature == "warm"

    def test_temperature_detection_cool(self, temp_dir):
        """Should detect cool temperature from blue images."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create cool-colored images
        paths = [
            create_test_image((50, 100, 200), path=temp_dir / "cool1.png"),
            create_test_image((60, 120, 220), path=temp_dir / "cool2.png"),
        ]

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images(paths)

        assert theme.palette.temperature == "cool"

    def test_color_name_inference(self):
        """Should infer color names correctly."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()

        assert discovery._infer_color_name((255, 0, 0)) == "Red"
        assert "Green" in discovery._infer_color_name((0, 200, 0))
        assert "Blue" in discovery._infer_color_name((50, 100, 200))
        # Very dark colors should be identified as black or dark
        dark_name = discovery._infer_color_name((30, 30, 30))
        assert "Dark" in dark_name or "Black" in dark_name

    def test_shape_language_extraction(self, temp_dir):
        """Should extract shape language from images."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create a simple image
        img_path = create_test_image((100, 100, 100), path=temp_dir / "shape.png")

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images([img_path])

        # Should have shape language values between 0 and 1
        assert 0 <= theme.shape_language.geometry_softness <= 1
        assert 0 <= theme.shape_language.symmetry_preference <= 1

    def test_to_yaml_output(self, temp_dir):
        """Should generate valid YAML output."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        img_path = create_test_image((100, 150, 200), path=temp_dir / "test.png")

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images([img_path], name_hint="test_theme")
        yaml_str = discovery.to_yaml(theme)

        # Should contain expected fields
        assert "theme_id: test_theme" in yaml_str
        assert "palette:" in yaml_str
        assert "shape_language:" in yaml_str
        assert "materials:" in yaml_str
        assert "_discovery:" in yaml_str

    def test_save_theme(self, temp_dir):
        """Should save theme to file."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        img_path = create_test_image((100, 100, 100), path=temp_dir / "src.png")
        output_path = temp_dir / "themes" / "test" / "theme.yaml"

        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images([img_path])
        discovery.save_theme(theme, output_path)

        assert output_path.exists()
        content = output_path.read_text()
        assert "theme_id:" in content

    def test_compare_similar_themes(self, temp_dir):
        """Should find high similarity between similar themes."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create similar images
        paths_a = [create_test_image((100, 100, 200), path=temp_dir / "a1.png")]
        paths_b = [create_test_image((110, 110, 210), path=temp_dir / "b1.png")]

        discovery = ThemeDiscovery()
        theme_a = discovery.extract_from_images(paths_a)
        theme_b = discovery.extract_from_images(paths_b)

        similarity = discovery.compare_themes(theme_a, theme_b)

        # Similar colors should have high palette similarity
        assert similarity["palette"] > 0.8
        assert similarity["overall"] > 0.5

    def test_compare_different_themes(self, temp_dir):
        """Should find low similarity between different themes."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create very different images
        paths_a = [create_test_image((255, 0, 0), path=temp_dir / "red.png")]
        paths_b = [create_test_image((0, 0, 255), path=temp_dir / "blue.png")]

        discovery = ThemeDiscovery()
        theme_a = discovery.extract_from_images(paths_a)
        theme_b = discovery.extract_from_images(paths_b)

        similarity = discovery.compare_themes(theme_a, theme_b)

        # Different colors should have lower palette similarity
        assert similarity["palette"] < 0.8


class TestClusterDiscovery:
    """Test style cluster discovery."""

    @pytest.fixture
    def temp_dir(self):
        """Create temporary directory for test images."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_discover_clusters_by_color(self, temp_dir):
        """Should discover clusters based on color similarity."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create three distinct color groups
        asset_renders = {
            "red_1": [create_test_image((200, 50, 50), path=temp_dir / "red1.png")],
            "red_2": [create_test_image((210, 60, 60), path=temp_dir / "red2.png")],
            "blue_1": [create_test_image((50, 50, 200), path=temp_dir / "blue1.png")],
            "blue_2": [create_test_image((60, 60, 210), path=temp_dir / "blue2.png")],
            "green_1": [create_test_image((50, 200, 50), path=temp_dir / "green1.png")],
        }

        discovery = ThemeDiscovery()
        themes = discovery.discover_clusters(asset_renders, n_clusters=3)

        assert len(themes) == 3

        # Each theme should have cluster info
        for theme in themes:
            assert theme.cluster_id >= 0
            assert theme.cluster_size >= 1

    def test_discover_clusters_fewer_assets_than_clusters(self, temp_dir):
        """Should handle fewer assets than requested clusters."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        asset_renders = {
            "only_one": [create_test_image((100, 100, 100), path=temp_dir / "one.png")],
        }

        discovery = ThemeDiscovery()
        themes = discovery.discover_clusters(asset_renders, n_clusters=5)

        # Should create at most as many clusters as assets
        assert len(themes) == 1

    def test_discover_clusters_empty_renders(self, temp_dir):
        """Should handle empty render lists."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        asset_renders = {
            "no_renders": [],
            "has_renders": [create_test_image((100, 100, 100), path=temp_dir / "x.png")],
        }

        discovery = ThemeDiscovery()
        themes = discovery.discover_clusters(asset_renders, n_clusters=2)

        # Should only process assets with renders
        assert len(themes) == 1


class TestColorUtilities:
    """Test color utility methods."""

    def test_color_saturation_gray(self):
        """Should return low saturation for gray colors."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()

        assert discovery._color_saturation("#808080") < 0.1
        assert discovery._color_saturation("#ffffff") == 0.0
        assert discovery._color_saturation("#000000") == 0.0

    def test_color_saturation_vivid(self):
        """Should return high saturation for vivid colors."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()

        assert discovery._color_saturation("#ff0000") > 0.9
        assert discovery._color_saturation("#00ff00") > 0.9
        assert discovery._color_saturation("#0000ff") > 0.9

    def test_danger_color_detection(self):
        """Should find danger color in palette."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        discovery = ThemeDiscovery()

        # With red color present
        colors_with_red = [(200, 50, 50), (100, 100, 100)]
        danger = discovery._find_danger_color(colors_with_red)
        assert danger == "#c83232"

        # Without red, should return default
        colors_no_red = [(100, 100, 100), (50, 100, 200)]
        danger = discovery._find_danger_color(colors_no_red)
        assert danger == "#c0392b"


class TestIntegration:
    """Integration tests for theme discovery workflow."""

    @pytest.fixture
    def temp_dir(self):
        """Create temporary directory for test images."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_full_workflow(self, temp_dir):
        """Test complete workflow from images to YAML."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create themed image set
        images = [
            create_test_image((100, 50, 150), path=temp_dir / "purple1.png"),
            create_test_image((110, 60, 160), path=temp_dir / "purple2.png"),
            create_test_image((90, 40, 140), path=temp_dir / "purple3.png"),
        ]

        # Extract theme
        discovery = ThemeDiscovery()
        theme = discovery.extract_from_images(images, name_hint="mystical")

        # Verify extraction
        assert theme.suggested_name == "mystical"
        assert theme.overall_confidence > 0

        # Generate YAML
        yaml_str = discovery.to_yaml(theme)

        # Verify YAML content
        assert "mystical" in yaml_str
        assert "palette:" in yaml_str
        assert "hex:" in yaml_str

        # Save and reload
        output_path = temp_dir / "mystical_theme.yaml"
        discovery.save_theme(theme, output_path)

        # Verify file
        loaded = output_path.read_text()
        assert "theme_id: mystical" in loaded
        assert "requires_review:" in loaded

    def test_cluster_to_themes_workflow(self, temp_dir):
        """Test discovering and saving multiple themes from clusters."""
        from cyntra.fab.theme_discovery import ThemeDiscovery

        # Create asset library with different styles
        asset_renders = {}

        # Fantasy theme assets (warm, golden)
        for i in range(3):
            asset_renders[f"fantasy_{i}"] = [
                create_test_image((180, 140, 60), path=temp_dir / f"fantasy_{i}.png")
            ]

        # Sci-fi theme assets (cool, blue)
        for i in range(3):
            asset_renders[f"scifi_{i}"] = [
                create_test_image((60, 100, 180), path=temp_dir / f"scifi_{i}.png")
            ]

        # Discover clusters
        discovery = ThemeDiscovery()
        themes = discovery.discover_clusters(asset_renders, n_clusters=2)

        assert len(themes) == 2

        # Save each theme
        for theme in themes:
            output = temp_dir / f"cluster_{theme.cluster_id}.yaml"
            discovery.save_theme(theme, output)
            assert output.exists()

        # Compare the discovered themes
        if len(themes) >= 2:
            similarity = discovery.compare_themes(themes[0], themes[1])
            # Different clusters should be somewhat different
            assert similarity["overall"] < 0.9
