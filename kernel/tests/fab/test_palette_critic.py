"""
Tests for Palette Adherence Critic

Tests color analysis and palette matching functionality.
"""

from pathlib import Path

import pytest


# Find project root relative to test file
TEST_DIR = Path(__file__).parent
PROJECT_ROOT = TEST_DIR.parent.parent.parent


class TestColorUtilities:
    """Test color utility functions."""

    def test_hex_to_rgb(self):
        """Should convert hex to RGB."""
        from cyntra.fab.critics.palette import hex_to_rgb

        assert hex_to_rgb("#FFFFFF") == (255, 255, 255)
        assert hex_to_rgb("#000000") == (0, 0, 0)
        assert hex_to_rgb("#FF0000") == (255, 0, 0)
        assert hex_to_rgb("#00FF00") == (0, 255, 0)
        assert hex_to_rgb("#0000FF") == (0, 0, 255)
        assert hex_to_rgb("#E8E4DF") == (232, 228, 223)

    def test_rgb_to_hex(self):
        """Should convert RGB to hex."""
        from cyntra.fab.critics.palette import rgb_to_hex

        assert rgb_to_hex(255, 255, 255) == "#ffffff"
        assert rgb_to_hex(0, 0, 0) == "#000000"
        assert rgb_to_hex(255, 0, 0) == "#ff0000"

    def test_color_distance(self):
        """Should compute perceptual color distance."""
        from cyntra.fab.critics.palette import color_distance

        # Same color = 0 distance
        assert color_distance((100, 100, 100), (100, 100, 100)) == 0.0

        # Black and white = maximum distance
        dist = color_distance((0, 0, 0), (255, 255, 255))
        assert 0.9 < dist <= 1.0

        # Similar colors = small distance
        dist = color_distance((100, 100, 100), (110, 110, 110))
        assert dist < 0.1

    def test_get_color_temperature(self):
        """Should classify color temperature."""
        from cyntra.fab.critics.palette import get_color_temperature

        assert get_color_temperature((255, 100, 50)) == "warm"
        assert get_color_temperature((50, 100, 255)) == "cool"
        assert get_color_temperature((100, 100, 100)) == "neutral"


class TestPaletteAdherenceCritic:
    """Test PaletteAdherenceCritic class."""

    @pytest.fixture
    def basic_palette(self):
        """Create a basic test palette."""
        return {
            "dominant": "#E8E4DF",
            "secondary": "#2D2D2D",
            "accent": "#00FFCC",
        }

    @pytest.fixture
    def critic(self, basic_palette):
        """Create a critic with basic palette."""
        from cyntra.fab.critics.palette import PaletteAdherenceCritic

        return PaletteAdherenceCritic(
            palette_colors=basic_palette,
            threshold=0.65,
            tolerance_pct=15.0,
        )

    def test_critic_initialization(self, critic):
        """Should initialize correctly."""
        assert critic.threshold == 0.65
        assert critic.tolerance_pct == 0.15
        assert len(critic.palette) == 3

    def test_palette_rgb_precomputed(self, critic):
        """Should precompute RGB values."""
        assert critic.palette_rgb["dominant"] == (232, 228, 223)
        assert critic.palette_rgb["accent"] == (0, 255, 204)

    @pytest.fixture
    def theme_config(self):
        """Load a real theme config."""
        from cyntra.fab.theme import load_theme_by_id

        themes_dir = PROJECT_ROOT / "fab" / "themes"
        return load_theme_by_id("cyntra_sigil", themes_dir=themes_dir)

    def test_critic_from_theme(self, theme_config):
        """Should create critic from theme config."""
        from cyntra.fab.critics.palette import PaletteAdherenceCritic

        critic = PaletteAdherenceCritic(theme_config=theme_config)

        assert critic.palette["dominant"] == theme_config.palette.dominant.hex
        assert critic.saturation_band == theme_config.palette.saturation_band


class TestPaletteResult:
    """Test PaletteResult dataclass."""

    def test_result_structure(self):
        """Should have correct structure."""
        from cyntra.fab.critics.palette import PaletteResult

        result = PaletteResult(
            score=0.75,
            passed=True,
            palette_coverage=0.8,
            color_distance=0.1,
            saturation_compliance=0.9,
            temperature_compliance=1.0,
            dominant_colors=["#E8E4DF", "#2D2D2D"],
            matches=[],
            out_of_palette=["#FF0000"],
            violations=["Test violation"],
        )

        assert result.score == 0.75
        assert result.passed is True
        assert len(result.dominant_colors) == 2


class TestColorMatch:
    """Test ColorMatch dataclass."""

    def test_color_match_structure(self):
        """Should have correct structure."""
        from cyntra.fab.critics.palette import ColorMatch

        match = ColorMatch(
            palette_color_name="dominant",
            palette_hex="#E8E4DF",
            matched_hex="#E5E1DC",
            distance=0.05,
            pixel_coverage=0.45,
        )

        assert match.palette_color_name == "dominant"
        assert match.distance < 0.1
        assert match.pixel_coverage < 1.0
