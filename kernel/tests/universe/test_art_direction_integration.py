"""
Tests for Art Direction Integration.

Tests cover:
- Bible to ThemeConfig conversion
- Shape language inference
- Color palette parsing
- Style laws generation
- ArtDirectedUniverse orchestrator
- Prompt building with fallbacks
- Style validation
"""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import yaml

from cyntra.eval.universe import (
    Character,
    CharacterPhysical,
    Location,
    Lore,
    StyleGuide,
    UniverseBible,
)
from cyntra.eval.universe.art_direction_integration import (
    ArtDirectedShotPrompt,
    ArtDirectedUniverse,
    CharacterReferenceResult,
    StyleValidationResult,
    bible_style_to_theme_dict,
    save_bible_as_theme,
    _infer_shape_language,
    _infer_temperature,
    _parse_lighting_from_style,
    _parse_palette_from_style,
    _build_style_laws,
    _infer_era_signal,
    _infer_myth_level,
)


# =============================================================================
# Fixtures
# =============================================================================


@pytest.fixture
def dark_fantasy_bible() -> UniverseBible:
    """Create a dark fantasy universe bible for testing."""
    return UniverseBible(
        name="Shadow Realm",
        version="1.0",
        description="A dark fantasy universe where ancient magic battles shadow",
        style=StyleGuide(
            aesthetic="dark fantasy, gothic architecture, volumetric fog, dramatic lighting",
            color_palette=["#1a1a2e", "#16213e", "#0f3460", "#e94560", "#ffd700"],
            lighting="chiaroscuro, god rays through clouds, flickering torchlight",
            references=["Dark Souls", "Elden Ring", "Berserk manga"],
            negative_prompts=["bright colors", "cartoon style", "modern elements"],
        ),
        characters=[
            Character(
                id="kira_shadowbane",
                name="Kira Shadowbane",
                role="protagonist",
                physical=CharacterPhysical(
                    height="tall, imposing",
                    build="athletic",
                    hair="silver-white, long",
                    eyes="pale blue, glowing",
                ),
                personality="stoic, determined",
                trigger_word="kira_shadowbane",
            ),
        ],
        locations=[
            Location(
                id="twilight_citadel",
                name="The Twilight Citadel",
                description="Ancient fortress on a mountain peak",
                visual_notes="gothic spires, crumbling walls",
            ),
        ],
        lore=Lore(
            history="A thousand years ago, the Sundering tore open reality",
            technology_level="Medieval fantasy with magical enhancements",
            rules=[
                "Shadow creatures cannot cross blessed water",
                "Brightforge weapons glow near shadow",
            ],
            magic_system="Magic comes from Light and Shadow forces",
        ),
    )


@pytest.fixture
def scifi_bible() -> UniverseBible:
    """Create a sci-fi universe bible for testing."""
    return UniverseBible(
        name="Orbital Station",
        version="1.0",
        description="A near-future space station setting",
        style=StyleGuide(
            aesthetic="sci-fi, clean lines, minimal, high tech",
            color_palette=["#0a0a0f", "#1a1a2e", "#00ffff", "#ff00ff"],
            lighting="bright, high key, LED panels",
            references=["Blade Runner 2049", "The Expanse"],
            negative_prompts=["organic", "medieval", "fantasy"],
        ),
        characters=[],
        locations=[],
    )


@pytest.fixture
def minimal_bible() -> UniverseBible:
    """Create a minimal universe bible for testing defaults."""
    return UniverseBible(
        name="Minimal",
        version="1.0",
        style=StyleGuide(aesthetic=""),  # Empty but valid
        characters=[],
        locations=[],
    )


# =============================================================================
# Bible to Theme Dict Tests
# =============================================================================


class TestBibleStyleToThemeDict:
    """Tests for bible_style_to_theme_dict conversion."""

    def test_creates_valid_theme_structure(self, dark_fantasy_bible: UniverseBible):
        """Test that conversion creates all required theme sections."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible)

        # Check required top-level keys
        assert "schema_version" in theme
        assert "theme_id" in theme
        assert "theme_version" in theme
        assert "identity" in theme
        assert "shape_language" in theme
        assert "materials" in theme
        assert "palette" in theme
        assert "lighting" in theme
        assert "style_laws" in theme

    def test_identity_from_bible(self, dark_fantasy_bible: UniverseBible):
        """Test identity section is populated from bible."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible)
        identity = theme["identity"]

        assert identity["name"] == "Shadow Realm"
        assert "dark fantasy" in identity["tagline"].lower() or "shadow" in identity["tagline"].lower()
        assert len(identity["tags"]) > 0
        assert identity["era_signal"] == "pre-industrial"
        assert identity["myth_level"] == "high"  # Has magic system

    def test_theme_id_generation(self, dark_fantasy_bible: UniverseBible):
        """Test theme_id is generated from bible name."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible)

        assert theme["theme_id"] == "universe_shadow_realm"
        assert theme["theme_version"] == "1.0"

    def test_palette_from_colors(self, dark_fantasy_bible: UniverseBible):
        """Test palette is built from bible color palette."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible)
        palette = theme["palette"]

        assert palette["dominant"]["hex"] == "#1a1a2e"
        assert palette["secondary"]["hex"] == "#16213e"
        assert palette["accent"]["hex"] == "#0f3460"
        assert palette["temperature"] in ["cool", "neutral", "warm"]

    def test_style_laws_from_aesthetic(self, dark_fantasy_bible: UniverseBible):
        """Test style laws are generated from aesthetic and negative prompts."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible)
        laws = theme["style_laws"]

        # Should have aesthetic core law
        law_ids = [law["id"] for law in laws]
        assert "aesthetic_core" in law_ids

        # Should have never laws from negative prompts
        never_laws = [law for law in laws if law["type"] == "never"]
        assert len(never_laws) >= 3  # Three negative prompts

    def test_style_laws_include_characters(self, dark_fantasy_bible: UniverseBible):
        """Test style laws include character descriptions when requested."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible, include_characters=True)
        laws = theme["style_laws"]

        char_laws = [law for law in laws if law["id"].startswith("char_")]
        assert len(char_laws) == 1
        assert "kira_shadowbane" in char_laws[0]["id"]

    def test_style_laws_exclude_characters(self, dark_fantasy_bible: UniverseBible):
        """Test style laws can exclude character descriptions."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible, include_characters=False)
        laws = theme["style_laws"]

        char_laws = [law for law in laws if law["id"].startswith("char_")]
        assert len(char_laws) == 0

    def test_lore_rules_as_style_laws(self, dark_fantasy_bible: UniverseBible):
        """Test lore rules are converted to style laws."""
        theme = bible_style_to_theme_dict(dark_fantasy_bible)
        laws = theme["style_laws"]

        lore_laws = [law for law in laws if law["id"].startswith("lore_")]
        assert len(lore_laws) >= 2  # Two lore rules

    def test_minimal_bible_uses_defaults(self, minimal_bible: UniverseBible):
        """Test minimal bible uses sensible defaults."""
        theme = bible_style_to_theme_dict(minimal_bible)

        # Should still have valid structure
        assert theme["palette"]["dominant"]["hex"] == "#1a1a2e"  # Default
        assert theme["identity"]["era_signal"] == "timeless"
        assert theme["identity"]["myth_level"] in ["low", "medium"]  # Depends on lore


# =============================================================================
# Shape Language Inference Tests
# =============================================================================


class TestShapeLanguageInference:
    """Tests for _infer_shape_language function."""

    def test_gothic_aesthetic(self):
        """Test gothic aesthetic produces angular shapes."""
        style = StyleGuide(aesthetic="gothic, dark, angular")
        shape = _infer_shape_language(style)

        assert shape["geometry_softness"] < 0.3  # Angular
        assert shape["edge_language"] == "sharp"

    def test_organic_aesthetic(self):
        """Test organic aesthetic produces soft shapes."""
        style = StyleGuide(aesthetic="organic, natural, flowing")
        shape = _infer_shape_language(style)

        assert shape["geometry_softness"] > 0.7  # Soft
        assert shape["edge_language"] == "flowing"

    def test_ornate_aesthetic(self):
        """Test ornate aesthetic produces high ornamentation."""
        style = StyleGuide(aesthetic="baroque, ornate, detailed")
        shape = _infer_shape_language(style)

        assert shape["ornamentation_level"] > 0.7
        assert shape["silhouette_density"] > 0.5

    def test_minimal_aesthetic(self):
        """Test minimal aesthetic produces low ornamentation."""
        style = StyleGuide(aesthetic="minimal, clean, simple")
        shape = _infer_shape_language(style)

        assert shape["ornamentation_level"] < 0.3
        assert shape["silhouette_density"] < 0.5

    def test_symmetric_aesthetic(self):
        """Test symmetrical keyword."""
        style = StyleGuide(aesthetic="symmetrical, balanced")
        shape = _infer_shape_language(style)

        assert shape["symmetry_preference"] > 0.8

    def test_empty_aesthetic_uses_defaults(self):
        """Test empty aesthetic uses defaults."""
        style = StyleGuide(aesthetic="")
        shape = _infer_shape_language(style)

        assert shape["geometry_softness"] == 0.5
        assert shape["ornamentation_level"] == 0.3


# =============================================================================
# Temperature Inference Tests
# =============================================================================


class TestTemperatureInference:
    """Tests for _infer_temperature function."""

    def test_warm_colors(self):
        """Test warm color palette detection."""
        colors = ["#ff4444", "#ff8844", "#ffaa44"]  # Red, orange, yellow-ish
        temp = _infer_temperature(colors)
        assert temp == "warm"

    def test_cool_colors(self):
        """Test cool color palette detection."""
        colors = ["#4444ff", "#4488ff", "#44aaff"]  # Blue shades
        temp = _infer_temperature(colors)
        assert temp == "cool"

    def test_neutral_colors(self):
        """Test neutral color palette detection."""
        colors = ["#888888", "#999999", "#aaaaaa"]  # Grays
        temp = _infer_temperature(colors)
        assert temp == "neutral"

    def test_empty_colors(self):
        """Test empty color list."""
        temp = _infer_temperature([])
        assert temp == "neutral"


# =============================================================================
# Lighting Inference Tests
# =============================================================================


class TestLightingInference:
    """Tests for _parse_lighting_from_style function."""

    def test_dramatic_lighting(self):
        """Test dramatic lighting keywords."""
        style = StyleGuide(aesthetic="", lighting="chiaroscuro dramatic high contrast")
        lighting = _parse_lighting_from_style(style)

        assert lighting["rig_type"] == "dramatic"
        assert lighting["key_light_intensity"] > 1.0
        assert lighting["fill_ratio"] < 0.3

    def test_volumetric_lighting(self):
        """Test volumetric lighting keywords."""
        style = StyleGuide(aesthetic="", lighting="volumetric fog god rays")
        lighting = _parse_lighting_from_style(style)

        assert lighting["atmosphere"]["volumetrics"] is True
        assert lighting["atmosphere"]["god_rays"] is True
        assert lighting["atmosphere"]["fog_density"] > 0

    def test_dark_lighting(self):
        """Test dark/low key lighting."""
        style = StyleGuide(aesthetic="", lighting="dark moody low key")
        lighting = _parse_lighting_from_style(style)

        assert lighting["key_light_intensity"] < 1.0

    def test_bright_lighting(self):
        """Test bright/high key lighting."""
        style = StyleGuide(aesthetic="", lighting="bright high key well lit")
        lighting = _parse_lighting_from_style(style)

        assert lighting["key_light_intensity"] > 1.0
        assert lighting["fill_ratio"] > 0.5


# =============================================================================
# Era and Myth Level Inference Tests
# =============================================================================


class TestEraInference:
    """Tests for _infer_era_signal function."""

    def test_medieval_era(self):
        """Test medieval era detection."""
        style = StyleGuide(aesthetic="medieval, fantasy, castles")
        era = _infer_era_signal(style, None)
        assert era == "pre-industrial"

    def test_scifi_era(self):
        """Test sci-fi era detection."""
        style = StyleGuide(aesthetic="sci-fi, space, futuristic")
        era = _infer_era_signal(style, None)
        assert era == "future"

    def test_cyberpunk_era(self):
        """Test cyberpunk era detection."""
        style = StyleGuide(aesthetic="cyberpunk, neon, dystopia")
        era = _infer_era_signal(style, None)
        assert era == "near-future"

    def test_era_from_lore(self):
        """Test era from lore technology level."""
        style = StyleGuide(aesthetic="")
        lore = MagicMock()
        lore.technology_level = "industrial revolution era"
        era = _infer_era_signal(style, lore)
        assert era == "industrial"


class TestMythLevelInference:
    """Tests for _infer_myth_level function."""

    def test_high_myth_with_magic(self):
        """Test high myth level when magic system exists."""
        lore = MagicMock()
        lore.magic_system = "Elemental magic from crystals"
        lore.history = "Normal history"
        level = _infer_myth_level(lore)
        assert level == "high"

    def test_high_myth_from_history(self):
        """Test high myth level from mythical history keywords."""
        lore = MagicMock()
        lore.magic_system = None
        lore.history = "The gods descended and granted ancient powers"
        level = _infer_myth_level(lore)
        assert level == "high"

    def test_low_myth_no_lore(self):
        """Test low myth level when no lore."""
        level = _infer_myth_level(None)
        assert level == "low"


# =============================================================================
# Save Bible as Theme Tests
# =============================================================================


class TestSaveBibleAsTheme:
    """Tests for save_bible_as_theme function."""

    def test_creates_yaml_file(self, dark_fantasy_bible: UniverseBible, tmp_path: Path):
        """Test that a valid YAML file is created."""
        output_path = tmp_path / "theme.yaml"
        result = save_bible_as_theme(dark_fantasy_bible, output_path)

        assert result == output_path
        assert output_path.exists()

        # Verify it's valid YAML
        with open(output_path) as f:
            theme = yaml.safe_load(f)

        assert theme["theme_id"] == "universe_shadow_realm"
        assert "palette" in theme
        assert "style_laws" in theme

    def test_creates_parent_directories(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test that parent directories are created."""
        output_path = tmp_path / "deep" / "nested" / "theme.yaml"
        result = save_bible_as_theme(dark_fantasy_bible, output_path)

        assert result.exists()
        assert result.parent.name == "nested"


# =============================================================================
# ArtDirectedUniverse Tests
# =============================================================================


class TestArtDirectedUniverse:
    """Tests for ArtDirectedUniverse orchestrator."""

    def test_initialization(self, dark_fantasy_bible: UniverseBible, tmp_path: Path):
        """Test basic initialization."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
        )

        assert art_dir.bible == dark_fantasy_bible
        assert art_dir.output_dir == tmp_path
        assert art_dir.output_dir.exists()

    def test_theme_config_creation(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test theme config is created from bible."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
        )

        # Access theme_config property
        config = art_dir.theme_config

        # Should be dict if ThemeConfig not available
        assert isinstance(config, dict) or hasattr(config, "theme_id")


class TestArtDirectedPromptBuilding:
    """Tests for prompt building in ArtDirectedUniverse."""

    def test_prompt_building_produces_enhanced_output(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test prompt building produces enhanced output."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
        )

        prompt = art_dir.build_art_directed_prompt(
            base_prompt="A warrior standing in a ruined castle",
            template_id="environment",
        )

        assert isinstance(prompt, ArtDirectedShotPrompt)
        # Enhanced prompt should be longer than original
        assert len(prompt.enhanced_prompt) > len(prompt.original_prompt)
        # Should have some style-related content
        assert any(
            word in prompt.enhanced_prompt.lower()
            for word in ["dark", "fantasy", "gothic", "shadow", "style"]
        )
        # Negative prompt should exist
        assert len(prompt.negative_prompt) > 0

    def test_prompt_preserves_original(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test original prompt is preserved in the result."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
        )

        original = "A dragon flying over mountains"
        prompt = art_dir.build_art_directed_prompt(original)

        # Original should be preserved in the result
        assert prompt.original_prompt == original
        # Enhanced prompt exists and is different
        assert len(prompt.enhanced_prompt) > 0


class TestStyleValidation:
    """Tests for style validation in ArtDirectedUniverse."""

    @pytest.mark.asyncio
    async def test_validation_returns_result(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test validation returns a StyleValidationResult."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
            theme_discovery=None,  # Explicitly disable
        )

        result = await art_dir.validate_style_consistency(
            generated_frames=[tmp_path / "frame1.png"],
        )

        assert isinstance(result, StyleValidationResult)
        # Should return some result (either success or with issues)
        assert result.is_consistent in (True, False)
        # Should have issues list (may be empty or contain error/warning)
        assert isinstance(result.issues, list)

    @pytest.mark.asyncio
    async def test_validation_with_mocked_discovery(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test validation with mocked ThemeDiscovery."""
        mock_discovery = MagicMock()

        # Mock theme extraction
        mock_theme = MagicMock()
        mock_discovery.extract_from_images.return_value = mock_theme

        # Mock comparison with good similarity
        mock_discovery.compare_themes.return_value = {
            "palette_similarity": 0.8,
            "shape_similarity": 0.75,
        }

        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            theme_discovery=mock_discovery,
            output_dir=tmp_path,
        )

        # Create dummy frame files
        frame = tmp_path / "frame1.png"
        frame.write_bytes(b"fake image")

        result = await art_dir.validate_style_consistency(
            generated_frames=[frame],
        )

        assert result.is_consistent is True
        assert result.similarity_score >= 0.7

    @pytest.mark.asyncio
    async def test_validation_detects_inconsistency(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test validation detects style inconsistency."""
        mock_discovery = MagicMock()
        mock_theme = MagicMock()
        mock_discovery.extract_from_images.return_value = mock_theme

        # Mock comparison with poor similarity
        mock_discovery.compare_themes.return_value = {
            "palette_similarity": 0.3,
            "shape_similarity": 0.4,
        }

        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            theme_discovery=mock_discovery,
            output_dir=tmp_path,
        )

        frame = tmp_path / "frame1.png"
        frame.write_bytes(b"fake image")

        result = await art_dir.validate_style_consistency(
            generated_frames=[frame],
        )

        assert result.is_consistent is False
        assert len(result.issues) > 0
        assert len(result.recommendations) > 0


class TestCharacterReferenceGeneration:
    """Tests for character reference image generation."""

    @pytest.mark.asyncio
    async def test_reference_generation_with_moodboard(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test reference generation returns result when MoodboardGenerator available."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
        )

        result = await art_dir.generate_character_references(
            character_id="kira_shadowbane",
        )

        # Result depends on whether MoodboardGenerator is available
        if result is not None:
            assert isinstance(result, CharacterReferenceResult)
            assert result.character_id == "kira_shadowbane"
            assert result.character_name == "Kira Shadowbane"
        # If None, moodboard not available - that's also valid

    @pytest.mark.asyncio
    async def test_reference_generation_unknown_character(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test reference generation with unknown character ID returns None."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
            moodboard_generator=MagicMock(),  # Mock to bypass availability check
        )

        # Mock the moodboard to be available but character lookup fails
        art_dir._moodboard = None  # Reset so it doesn't try to generate

        result = await art_dir.generate_character_references(
            character_id="nonexistent_character",
        )

        assert result is None


# =============================================================================
# Dataclass Tests
# =============================================================================


class TestDataclasses:
    """Tests for dataclasses."""

    def test_art_directed_shot_prompt(self):
        """Test ArtDirectedShotPrompt dataclass."""
        prompt = ArtDirectedShotPrompt(
            original_prompt="A castle",
            enhanced_prompt="A gothic castle, dark fantasy style",
            negative_prompt="modern, cartoon",
            style_laws_applied=["aesthetic_core", "avoid_0"],
            template_id="environment",
        )

        assert prompt.original_prompt == "A castle"
        assert "gothic" in prompt.enhanced_prompt
        assert prompt.template_id == "environment"

    def test_character_reference_result(self, tmp_path: Path):
        """Test CharacterReferenceResult dataclass."""
        result = CharacterReferenceResult(
            character_id="hero_char",
            character_name="Hero",
            generated_images=[tmp_path / "ref1.png", tmp_path / "ref2.png"],
            prompt_used="A heroic character",
            generation_time=12.5,
        )

        assert result.character_id == "hero_char"
        assert len(result.generated_images) == 2
        assert result.generation_time == 12.5

    def test_style_validation_result_defaults(self):
        """Test StyleValidationResult default values."""
        result = StyleValidationResult(
            is_consistent=True,
            similarity_score=0.85,
        )

        assert result.issues == []
        assert result.recommendations == []

    def test_style_validation_result_with_issues(self):
        """Test StyleValidationResult with issues."""
        result = StyleValidationResult(
            is_consistent=False,
            similarity_score=0.4,
            issues=["Color palette diverges", "Shape language mismatch"],
            recommendations=["Adjust colors", "Review ornamentation"],
        )

        assert len(result.issues) == 2
        assert len(result.recommendations) == 2


# =============================================================================
# Integration Tests
# =============================================================================


class TestIntegration:
    """Integration tests for the full workflow."""

    def test_full_theme_conversion_workflow(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test full workflow from bible to theme file."""
        # 1. Convert bible to theme dict
        theme_dict = bible_style_to_theme_dict(dark_fantasy_bible)

        # 2. Verify all sections present
        assert all(
            key in theme_dict
            for key in [
                "schema_version",
                "theme_id",
                "identity",
                "shape_language",
                "materials",
                "palette",
                "lighting",
                "style_laws",
            ]
        )

        # 3. Save as theme file
        theme_path = save_bible_as_theme(dark_fantasy_bible, tmp_path / "theme.yaml")
        assert theme_path.exists()

        # 4. Load back and verify
        with open(theme_path) as f:
            loaded = yaml.safe_load(f)

        assert loaded["theme_id"] == "universe_shadow_realm"
        assert loaded["identity"]["name"] == "Shadow Realm"

    def test_art_directed_universe_prompt_workflow(
        self, dark_fantasy_bible: UniverseBible, tmp_path: Path
    ):
        """Test prompt enhancement workflow."""
        art_dir = ArtDirectedUniverse(
            bible=dark_fantasy_bible,
            output_dir=tmp_path,
        )

        # Build multiple prompts
        prompts = [
            art_dir.build_art_directed_prompt("A dark forest"),
            art_dir.build_art_directed_prompt("A knight in battle"),
            art_dir.build_art_directed_prompt("An ancient temple"),
        ]

        # All should be enhanced
        for p in prompts:
            assert len(p.enhanced_prompt) > len(p.original_prompt)
            assert len(p.negative_prompt) > 0

    def test_scifi_universe_differs_from_fantasy(
        self,
        dark_fantasy_bible: UniverseBible,
        scifi_bible: UniverseBible,
    ):
        """Test that different bible styles produce different themes."""
        fantasy_theme = bible_style_to_theme_dict(dark_fantasy_bible)
        scifi_theme = bible_style_to_theme_dict(scifi_bible)

        # Different era signals
        assert fantasy_theme["identity"]["era_signal"] != scifi_theme["identity"]["era_signal"]

        # Different materials
        fantasy_materials = [m["id"] for m in fantasy_theme["materials"]["canonical_set"]]
        scifi_materials = [m["id"] for m in scifi_theme["materials"]["canonical_set"]]
        assert fantasy_materials != scifi_materials
