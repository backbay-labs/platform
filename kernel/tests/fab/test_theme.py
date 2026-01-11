"""
Tests for Theme Configuration System

Tests theme loading, validation, and utility functions.
"""

import json
from pathlib import Path

import pytest
import yaml


# Find project root relative to test file
TEST_DIR = Path(__file__).parent
PROJECT_ROOT = TEST_DIR.parent.parent.parent


@pytest.fixture
def themes_dir():
    """Get the themes directory."""
    return PROJECT_ROOT / "fab" / "themes"


@pytest.fixture
def cyntra_sigil_path(themes_dir):
    """Get path to cyntra_sigil theme."""
    return themes_dir / "cyntra_sigil" / "theme.yaml"


@pytest.fixture
def theme_schema_path():
    """Get path to theme JSON schema."""
    return PROJECT_ROOT / "kernel" / "schemas" / "fab" / "art-direction" / "theme.schema.json"


class TestThemeFiles:
    """Test theme file existence and structure."""

    def test_themes_directory_exists(self, themes_dir):
        """Themes directory should exist."""
        assert themes_dir.exists(), f"Themes directory not found: {themes_dir}"

    def test_cyntra_sigil_theme_exists(self, cyntra_sigil_path):
        """Cyntra sigil theme should exist."""
        assert cyntra_sigil_path.exists(), f"Theme not found: {cyntra_sigil_path}"

    def test_industrial_ritual_theme_exists(self, themes_dir):
        """Industrial ritual theme should exist."""
        theme_path = themes_dir / "industrial_ritual" / "theme.yaml"
        assert theme_path.exists(), f"Theme not found: {theme_path}"

    def test_clean_scifi_theme_exists(self, themes_dir):
        """Clean sci-fi theme should exist."""
        theme_path = themes_dir / "clean_scifi" / "theme.yaml"
        assert theme_path.exists(), f"Theme not found: {theme_path}"


class TestThemeYamlParsing:
    """Test YAML parsing of theme files."""

    def test_cyntra_sigil_parses(self, cyntra_sigil_path):
        """Cyntra sigil theme should parse as valid YAML."""
        with open(cyntra_sigil_path) as f:
            data = yaml.safe_load(f)

        assert data is not None
        assert "theme_id" in data
        assert data["theme_id"] == "cyntra_sigil"

    def test_required_fields_present(self, cyntra_sigil_path):
        """Required fields should be present."""
        with open(cyntra_sigil_path) as f:
            data = yaml.safe_load(f)

        required_fields = [
            "schema_version",
            "theme_id",
            "theme_version",
            "identity",
            "shape_language",
            "materials",
            "palette",
            "lighting",
            "style_laws",
        ]

        for field in required_fields:
            assert field in data, f"Missing required field: {field}"

    def test_palette_has_all_colors(self, cyntra_sigil_path):
        """Palette should have all required color slots."""
        with open(cyntra_sigil_path) as f:
            data = yaml.safe_load(f)

        palette = data["palette"]
        required_colors = ["dominant", "secondary", "accent", "danger", "neutral"]

        for color in required_colors:
            assert color in palette, f"Missing palette color: {color}"
            assert "hex" in palette[color], f"Missing hex for {color}"
            assert "name" in palette[color], f"Missing name for {color}"


class TestThemeSchemaValidation:
    """Test theme validation against JSON schema."""

    def test_schema_exists(self, theme_schema_path):
        """Theme schema should exist."""
        assert theme_schema_path.exists(), f"Schema not found: {theme_schema_path}"

    @pytest.mark.skipif(
        not pytest.importorskip("jsonschema", reason="jsonschema not installed"),
        reason="jsonschema not installed",
    )
    def test_cyntra_sigil_validates(self, cyntra_sigil_path, theme_schema_path):
        """Cyntra sigil should validate against schema."""
        import jsonschema

        with open(cyntra_sigil_path) as f:
            theme_data = yaml.safe_load(f)

        with open(theme_schema_path) as f:
            schema = json.load(f)

        # Should not raise
        jsonschema.validate(instance=theme_data, schema=schema)

    @pytest.mark.skipif(
        not pytest.importorskip("jsonschema", reason="jsonschema not installed"),
        reason="jsonschema not installed",
    )
    def test_all_themes_validate(self, themes_dir, theme_schema_path):
        """All themes should validate against schema."""
        import jsonschema

        with open(theme_schema_path) as f:
            schema = json.load(f)

        for theme_dir in themes_dir.iterdir():
            if not theme_dir.is_dir():
                continue

            theme_path = theme_dir / "theme.yaml"
            if not theme_path.exists():
                continue

            with open(theme_path) as f:
                theme_data = yaml.safe_load(f)

            try:
                jsonschema.validate(instance=theme_data, schema=schema)
            except jsonschema.ValidationError as e:
                pytest.fail(f"Theme {theme_dir.name} failed validation: {e.message}")


class TestThemeLoader:
    """Test ThemeConfig loader."""

    def test_load_theme(self, cyntra_sigil_path):
        """Should load theme from path."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        assert theme.theme_id == "cyntra_sigil"
        assert theme.name == "Cyntra Sigil Techno-Academic"
        assert theme.schema_version == "1.0"

    def test_load_theme_by_id(self, themes_dir):
        """Should load theme by ID."""
        from cyntra.fab.theme import load_theme_by_id

        theme = load_theme_by_id("cyntra_sigil", themes_dir=themes_dir)

        assert theme.theme_id == "cyntra_sigil"

    def test_list_available_themes(self, themes_dir):
        """Should list available themes."""
        from cyntra.fab.theme import list_available_themes

        themes = list_available_themes(themes_dir=themes_dir)

        assert "cyntra_sigil" in themes
        assert "industrial_ritual" in themes
        assert "clean_scifi" in themes

    def test_palette_parsing(self, cyntra_sigil_path):
        """Should parse palette correctly."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        assert theme.palette.dominant.hex == "#E8E4DF"
        assert theme.palette.accent.hex == "#00FFCC"
        assert theme.palette.temperature == "cool"

    def test_color_slot_rgb_conversion(self, cyntra_sigil_path):
        """ColorSlot should convert to RGB correctly."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        # #E8E4DF = (232, 228, 223)
        assert theme.palette.dominant.rgb == (232, 228, 223)

        # Normalized
        r, g, b = theme.palette.dominant.rgb_normalized
        assert abs(r - 232 / 255) < 0.01
        assert abs(g - 228 / 255) < 0.01
        assert abs(b - 223 / 255) < 0.01

    def test_style_laws_parsing(self, cyntra_sigil_path):
        """Should parse style laws correctly."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        assert len(theme.style_laws) > 0

        # Find a specific law
        sigil_law = theme.get_style_law("SIGIL_ACCENT_COLOR")
        assert sigil_law is not None
        assert sigil_law.type == "always"
        assert sigil_law.severity == "hard"
        assert sigil_law.is_gate_enforced

    def test_materials_parsing(self, cyntra_sigil_path):
        """Should parse materials correctly."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        assert len(theme.materials) >= 3

        # Find a specific material
        concrete = theme.get_material("concrete_smooth")
        assert concrete is not None
        assert concrete.category == "stone"

    def test_get_materials_by_category(self, cyntra_sigil_path):
        """Should filter materials by category."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        stone_materials = theme.get_materials_by_category("stone")
        assert len(stone_materials) > 0
        assert all(m.category == "stone" for m in stone_materials)

    def test_to_prompt_context(self, cyntra_sigil_path):
        """Should generate prompt context."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)
        context = theme.to_prompt_context()

        assert "Theme: Cyntra Sigil Techno-Academic" in context
        assert "Shape Language" in context
        assert "Color Palette" in context
        assert "Style Laws" in context


class TestThemeInheritance:
    """Test theme inheritance (extends field)."""

    def test_extends_is_null_for_base_themes(self, cyntra_sigil_path):
        """Base themes should have extends=null."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)
        assert theme.extends is None


class TestThemeSeeds:
    """Test determinism seed handling."""

    def test_master_seed(self, cyntra_sigil_path):
        """Should have master seed."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)
        seed = theme.get_master_seed()

        assert isinstance(seed, int)
        assert seed >= 0

    def test_derived_seeds(self, cyntra_sigil_path):
        """Should get derived seeds."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        # If derived seed exists, return it; otherwise return master
        proc_seed = theme.get_derived_seed("procedural_placement")
        assert isinstance(proc_seed, int)


class TestThemeBudgets:
    """Test asset budget handling."""

    def test_get_budget_for_asset_class(self, cyntra_sigil_path):
        """Should get budget for asset class."""
        from cyntra.fab.theme import load_theme

        theme = load_theme(cyntra_sigil_path)

        hero_budget = theme.get_budget("hero_prop")
        assert "max_triangles" in hero_budget
        assert "texture_resolution" in hero_budget


class TestMoodboardSchema:
    """Test moodboard JSON schema."""

    def test_moodboard_schema_exists(self):
        """Moodboard schema should exist."""
        schema_path = (
            PROJECT_ROOT
            / "kernel"
            / "schemas"
            / "fab"
            / "art-direction"
            / "moodboard.schema.json"
        )
        assert schema_path.exists(), f"Schema not found: {schema_path}"

    def test_moodboard_schema_valid_json(self):
        """Moodboard schema should be valid JSON."""
        schema_path = (
            PROJECT_ROOT
            / "kernel"
            / "schemas"
            / "fab"
            / "art-direction"
            / "moodboard.schema.json"
        )
        with open(schema_path) as f:
            schema = json.load(f)

        assert "$schema" in schema
        assert "properties" in schema
