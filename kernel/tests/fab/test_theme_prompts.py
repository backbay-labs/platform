"""
Tests for Theme-Aware Prompt Engineering

Tests the ThemePromptEngine and PromptExperimentTracker.
"""

import tempfile
from pathlib import Path

import pytest


class MockPalette:
    """Mock palette for testing."""

    def __init__(self):
        self.dominant = MockColor("#2c3e50", "Midnight Blue")
        self.secondary = MockColor("#34495e", "Wet Asphalt")
        self.accent = MockColor("#3498db", "Peter River")
        self.danger = MockColor("#e74c3c", "Alizarin")
        self.neutral = MockColor("#95a5a6", "Concrete")
        self.temperature = "cool"


class MockColor:
    """Mock color for testing."""

    def __init__(self, hex_val: str, name: str):
        self.hex = hex_val
        self.name = name


class MockShapeLanguage:
    """Mock shape language for testing."""

    def __init__(self, softness: float = 0.3, ornamentation: float = 0.5, symmetry: float = 0.7):
        self.geometry_softness = softness
        self.ornamentation_level = ornamentation
        self.symmetry_preference = symmetry


class MockStyleLaw:
    """Mock style law for testing."""

    def __init__(self, law_type: str, rule: str):
        self.type = law_type
        self.rule = rule


class MockMaterial:
    """Mock material for testing."""

    def __init__(self, category: str):
        self.category = category


class MockTheme:
    """Mock theme for testing."""

    def __init__(
        self,
        theme_id: str = "test_theme",
        name: str = "Test Theme",
        tagline: str = "A test theme for unit tests",
    ):
        self.theme_id = theme_id
        self.name = name
        self.tagline = tagline
        self.palette = MockPalette()
        self.shape_language = MockShapeLanguage()
        self.style_laws = []
        self.materials = [
            MockMaterial("metal"),
            MockMaterial("stone"),
            MockMaterial("fabric"),
        ]


class TestPromptTemplate:
    """Test PromptTemplate dataclass."""

    def test_template_creation(self):
        """Should create template with correct fields."""
        from cyntra.fab.theme_prompts import PromptTemplate

        template = PromptTemplate(
            id="test_template",
            base_prompt="A {subject} in {style} style",
            negative_prompt="blurry, low quality",
            category="asset",
            description="Test template",
        )

        assert template.id == "test_template"
        assert "{subject}" in template.base_prompt
        assert "{style}" in template.base_prompt
        assert template.category == "asset"

    def test_template_default_values(self):
        """Should have correct default values."""
        from cyntra.fab.theme_prompts import PromptTemplate

        template = PromptTemplate(
            id="minimal",
            base_prompt="Minimal prompt",
        )

        assert template.slots == {}
        assert template.negative_prompt == ""
        assert template.category == "general"


class TestPromptVariant:
    """Test PromptVariant dataclass."""

    def test_variant_creation(self):
        """Should create variant with correct fields."""
        from cyntra.fab.theme_prompts import PromptVariant

        variant = PromptVariant(
            id="abc123",
            template_id="asset_general",
            prompt="A sword in fantasy style",
            negative_prompt="blurry",
            theme_id="test_theme",
            metadata={"slots": {"asset_type": "sword"}},
        )

        assert variant.id == "abc123"
        assert variant.template_id == "asset_general"
        assert "sword" in variant.prompt

    def test_variant_to_dict(self):
        """Should serialize to dict correctly."""
        from cyntra.fab.theme_prompts import PromptVariant

        variant = PromptVariant(
            id="abc123",
            template_id="test",
            prompt="Test prompt",
            negative_prompt="negative",
            theme_id="theme",
            metadata={"key": "value"},
        )

        data = variant.to_dict()

        assert data["id"] == "abc123"
        assert data["prompt"] == "Test prompt"
        assert data["metadata"]["key"] == "value"

    def test_variant_from_dict(self):
        """Should deserialize from dict correctly."""
        from cyntra.fab.theme_prompts import PromptVariant

        data = {
            "id": "xyz789",
            "template_id": "test",
            "prompt": "Loaded prompt",
            "negative_prompt": "loaded negative",
            "theme_id": "loaded_theme",
            "metadata": {"loaded": True},
        }

        variant = PromptVariant.from_dict(data)

        assert variant.id == "xyz789"
        assert variant.prompt == "Loaded prompt"
        assert variant.metadata["loaded"] is True


class TestThemePromptEngine:
    """Test ThemePromptEngine."""

    def test_engine_initialization(self):
        """Should initialize with default templates."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        # Should have default templates
        assert "asset_general" in engine.templates
        assert "material_study" in engine.templates
        assert "environment" in engine.templates
        assert "character" in engine.templates

    def test_build_prompt_basic(self):
        """Should build prompt from template."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        variant = engine.build_prompt(
            "asset_general",
            {"asset_type": "sword"},
        )

        assert variant.template_id == "asset_general"
        assert "sword" in variant.prompt.lower()
        assert variant.theme_id == "test_theme"

    def test_build_prompt_fills_theme_slots(self):
        """Should fill theme-derived slots automatically."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        variant = engine.build_prompt("asset_general", {"asset_type": "helmet"})

        # Should include theme style
        assert "test theme" in variant.prompt.lower()

        # Should include palette description
        assert any(
            color in variant.prompt.lower()
            for color in ["midnight", "peter river", "blue"]
        )

    def test_build_prompt_unknown_template_raises(self):
        """Should raise error for unknown template."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        with pytest.raises(ValueError, match="Unknown template"):
            engine.build_prompt("nonexistent_template")

    def test_build_prompt_generates_unique_ids(self):
        """Should generate unique variant IDs for different prompts."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        variant1 = engine.build_prompt("asset_general", {"asset_type": "sword"})
        variant2 = engine.build_prompt("asset_general", {"asset_type": "shield"})

        assert variant1.id != variant2.id

    def test_build_prompt_deterministic_ids(self):
        """Should generate same ID for identical prompts."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        variant1 = engine.build_prompt("asset_general", {"asset_type": "sword"})
        variant2 = engine.build_prompt("asset_general", {"asset_type": "sword"})

        assert variant1.id == variant2.id
        assert variant1.prompt == variant2.prompt

    def test_list_templates(self):
        """Should list available templates."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        all_templates = engine.list_templates()
        assert len(all_templates) > 5

        asset_templates = engine.list_templates(category="asset")
        assert all(t.category == "asset" for t in asset_templates)

    def test_register_custom_template(self):
        """Should register custom templates."""
        from cyntra.fab.theme_prompts import PromptTemplate, ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        custom = PromptTemplate(
            id="custom_weapon",
            base_prompt="{theme_style} legendary weapon, {weapon_name}",
            negative_prompt="mundane, common",
            category="asset",
        )
        engine.register_template(custom)

        variant = engine.build_prompt("custom_weapon", {"weapon_name": "Excalibur"})
        assert "excalibur" in variant.prompt.lower()

    def test_suggest_slots(self):
        """Should return slots used in template."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        slots = engine.suggest_slots("asset_general")

        assert "theme_style" in slots
        assert "asset_type" in slots
        assert "palette_description" in slots

    def test_generate_variants(self):
        """Should generate multiple variants from slot variations."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        variants = engine.generate_variants(
            "asset_general",
            {
                "asset_type": ["sword", "axe", "bow"],
            },
            max_variants=10,
        )

        assert len(variants) == 3
        prompts = [v.prompt.lower() for v in variants]
        assert any("sword" in p for p in prompts)
        assert any("axe" in p for p in prompts)
        assert any("bow" in p for p in prompts)

    def test_generate_variants_respects_max(self):
        """Should respect max_variants limit."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        engine = ThemePromptEngine(theme)

        variants = engine.generate_variants(
            "asset_general",
            {
                "asset_type": ["a", "b", "c", "d", "e"],
            },
            max_variants=3,
        )

        assert len(variants) == 3


class TestStyleLawEnforcement:
    """Test style law enforcement in prompts."""

    def test_always_law_adds_term(self):
        """'always' law should add term if missing."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        theme.style_laws = [MockStyleLaw("always", "fantasy")]
        engine = ThemePromptEngine(theme)

        variant = engine.build_prompt("asset_general", {"asset_type": "sword"})

        assert "fantasy" in variant.prompt.lower()

    def test_never_law_removes_term(self):
        """'never' law should remove term from prompt."""
        from cyntra.fab.theme_prompts import PromptTemplate, ThemePromptEngine

        theme = MockTheme()
        theme.style_laws = [MockStyleLaw("never", "modern")]
        engine = ThemePromptEngine(theme)

        # Register template with forbidden term
        engine.register_template(
            PromptTemplate(
                id="test_modern",
                base_prompt="modern sword design",
                negative_prompt="",
            )
        )

        variant = engine.build_prompt("test_modern")

        assert "modern" not in variant.prompt.lower()
        assert "modern" in variant.negative_prompt.lower()
        assert len(variant.metadata.get("law_violations", [])) > 0

    def test_prefer_law_adds_term(self):
        """'prefer' law should add term if missing."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        theme.style_laws = [MockStyleLaw("prefer", "intricate")]
        engine = ThemePromptEngine(theme)

        variant = engine.build_prompt("asset_general", {"asset_type": "dagger"})

        assert "intricate" in variant.prompt.lower()

    def test_avoid_law_adds_to_negative(self):
        """'avoid' law should add term to negative prompt."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        theme.style_laws = [MockStyleLaw("avoid", "cartoonish")]
        engine = ThemePromptEngine(theme)

        variant = engine.build_prompt("asset_general", {"asset_type": "armor"})

        assert "cartoonish" in variant.negative_prompt.lower()

    def test_disable_law_enforcement(self):
        """Should skip law enforcement when disabled."""
        from cyntra.fab.theme_prompts import ThemePromptEngine

        theme = MockTheme()
        theme.style_laws = [MockStyleLaw("always", "MUST_APPEAR")]
        engine = ThemePromptEngine(theme)

        variant = engine.build_prompt(
            "asset_general",
            {"asset_type": "test"},
            enforce_laws=False,
        )

        # Without enforcement, the term might not appear
        # (depends on template content)
        assert variant.metadata.get("laws_enforced") is False


class TestPromptExperimentTracker:
    """Test PromptExperimentTracker."""

    @pytest.fixture
    def temp_storage(self):
        """Create temporary storage directory."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_tracker_initialization(self, temp_storage):
        """Should initialize with empty experiments."""
        from cyntra.fab.theme_prompts import PromptExperimentTracker

        tracker = PromptExperimentTracker(temp_storage)

        assert len(tracker.experiments) == 0
        assert temp_storage.exists()

    def test_create_experiment(self, temp_storage):
        """Should create and store experiment."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="v1",
                template_id="test",
                prompt="Prompt 1",
                negative_prompt="",
                theme_id="theme",
            ),
            PromptVariant(
                id="v2",
                template_id="test",
                prompt="Prompt 2",
                negative_prompt="",
                theme_id="theme",
            ),
        ]

        exp = tracker.create_experiment("test_theme", variants)

        assert exp.id in tracker.experiments
        assert len(exp.variants) == 2
        assert exp.theme_id == "test_theme"
        assert exp.status == "active"

        # Should be persisted
        assert (temp_storage / f"{exp.id}.json").exists()

    def test_record_result(self, temp_storage):
        """Should record metrics for variant."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="v1",
                template_id="test",
                prompt="Test",
                negative_prompt="",
                theme_id="theme",
            ),
        ]

        exp = tracker.create_experiment("theme", variants)

        tracker.record_result(exp.id, "v1", {"gate_score": 0.85, "render_time": 120})

        # Check result was recorded
        result = exp.results["v1"]
        assert result["gate_score_mean"] == 0.85
        assert len(result["runs"]) == 1

    def test_record_multiple_results(self, temp_storage):
        """Should aggregate multiple runs."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="v1",
                template_id="test",
                prompt="Test",
                negative_prompt="",
                theme_id="theme",
            ),
        ]

        exp = tracker.create_experiment("theme", variants)

        tracker.record_result(exp.id, "v1", {"gate_score": 0.80})
        tracker.record_result(exp.id, "v1", {"gate_score": 0.90})

        result = exp.results["v1"]
        assert abs(result["gate_score_mean"] - 0.85) < 0.001  # Average
        assert abs(result["gate_score_max"] - 0.90) < 0.001
        assert abs(result["gate_score_min"] - 0.80) < 0.001
        assert len(result["runs"]) == 2

    def test_record_result_invalid_variant_raises(self, temp_storage):
        """Should raise error for unknown variant."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="v1",
                template_id="test",
                prompt="Test",
                negative_prompt="",
                theme_id="theme",
            ),
        ]

        exp = tracker.create_experiment("theme", variants)

        with pytest.raises(ValueError, match="not in experiment"):
            tracker.record_result(exp.id, "nonexistent", {"gate_score": 0.5})

    def test_get_best_variant(self, temp_storage):
        """Should return best variant by metric."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="low",
                template_id="test",
                prompt="Low score",
                negative_prompt="",
                theme_id="theme",
            ),
            PromptVariant(
                id="high",
                template_id="test",
                prompt="High score",
                negative_prompt="",
                theme_id="theme",
            ),
        ]

        exp = tracker.create_experiment("theme", variants)

        tracker.record_result(exp.id, "low", {"gate_score": 0.60})
        tracker.record_result(exp.id, "high", {"gate_score": 0.95})

        best = tracker.get_best_variant(exp.id, "gate_score")

        assert best is not None
        assert best.id == "high"

    def test_get_patterns(self, temp_storage):
        """Should identify successful patterns."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        # Create experiment with variants that have slot metadata
        variants = [
            PromptVariant(
                id="sword1",
                template_id="asset",
                prompt="sword",
                negative_prompt="",
                theme_id="fantasy",
                metadata={"slots": {"asset_type": "sword"}},
            ),
            PromptVariant(
                id="sword2",
                template_id="asset",
                prompt="sword",
                negative_prompt="",
                theme_id="fantasy",
                metadata={"slots": {"asset_type": "sword"}},
            ),
            PromptVariant(
                id="axe1",
                template_id="asset",
                prompt="axe",
                negative_prompt="",
                theme_id="fantasy",
                metadata={"slots": {"asset_type": "axe"}},
            ),
        ]

        exp = tracker.create_experiment("fantasy", variants)

        # Swords score higher than axes
        tracker.record_result(exp.id, "sword1", {"gate_score": 0.90})
        tracker.record_result(exp.id, "sword2", {"gate_score": 0.85})
        tracker.record_result(exp.id, "axe1", {"gate_score": 0.60})

        patterns = tracker.get_patterns("fantasy", min_samples=2)

        # Should identify sword pattern (2+ samples)
        assert "asset_type:sword" in patterns
        assert patterns["asset_type:sword"] == 0.875  # Average of 0.90 and 0.85

    def test_list_experiments(self, temp_storage):
        """Should list experiments with filtering."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        v = PromptVariant(
            id="v",
            template_id="t",
            prompt="p",
            negative_prompt="",
            theme_id="t",
        )

        exp1 = tracker.create_experiment("theme_a", [v])
        exp2 = tracker.create_experiment("theme_b", [v])
        exp3 = tracker.create_experiment("theme_a", [v])

        tracker.complete_experiment(exp1.id)

        # List all
        all_exps = tracker.list_experiments()
        assert len(all_exps) == 3

        # Filter by theme
        theme_a = tracker.list_experiments(theme_id="theme_a")
        assert len(theme_a) == 2

        # Filter by status
        completed = tracker.list_experiments(status="completed")
        assert len(completed) == 1
        assert completed[0].id == exp1.id

    def test_experiment_summary(self, temp_storage):
        """Should return experiment summary."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        tracker = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="v1",
                template_id="t",
                prompt="p1",
                negative_prompt="",
                theme_id="t",
            ),
            PromptVariant(
                id="v2",
                template_id="t",
                prompt="p2",
                negative_prompt="",
                theme_id="t",
            ),
        ]

        exp = tracker.create_experiment("theme", variants)

        tracker.record_result(exp.id, "v1", {"gate_score": 0.95})
        tracker.record_result(exp.id, "v2", {"gate_score": 0.60})

        summary = tracker.get_experiment_summary(exp.id)

        assert summary["total_variants"] == 2
        assert summary["variants_with_results"] == 2
        assert summary["total_runs"] == 2
        assert summary["best_variant_id"] == "v1"
        assert summary["worst_variant_id"] == "v2"
        assert summary["best_score"] == 0.95

    def test_persistence(self, temp_storage):
        """Should persist and reload experiments."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            PromptVariant,
        )

        # Create tracker and experiment
        tracker1 = PromptExperimentTracker(temp_storage)

        variants = [
            PromptVariant(
                id="v1",
                template_id="t",
                prompt="persistent",
                negative_prompt="",
                theme_id="t",
            ),
        ]

        exp = tracker1.create_experiment("theme", variants)
        exp_id = exp.id

        tracker1.record_result(exp_id, "v1", {"gate_score": 0.77})

        # Create new tracker (simulates restart)
        tracker2 = PromptExperimentTracker(temp_storage)

        # Should load existing experiments
        loaded_exp = tracker2.get_experiment(exp_id)

        assert loaded_exp is not None
        assert loaded_exp.id == exp_id
        assert len(loaded_exp.variants) == 1
        assert loaded_exp.variants[0].prompt == "persistent"
        assert "v1" in loaded_exp.results
        assert loaded_exp.results["v1"]["gate_score_mean"] == 0.77


class TestPromptExperiment:
    """Test PromptExperiment dataclass."""

    def test_experiment_to_dict(self):
        """Should serialize experiment correctly."""
        from cyntra.fab.theme_prompts import PromptExperiment, PromptVariant

        exp = PromptExperiment(
            id="exp1",
            theme_id="theme",
            variants=[
                PromptVariant(
                    id="v1",
                    template_id="t",
                    prompt="p",
                    negative_prompt="n",
                    theme_id="theme",
                ),
            ],
            results={"v1": {"gate_score": 0.8}},
            created_at="2025-01-11T12:00:00",
            status="active",
        )

        data = exp.to_dict()

        assert data["id"] == "exp1"
        assert len(data["variants"]) == 1
        assert data["results"]["v1"]["gate_score"] == 0.8

    def test_experiment_from_dict(self):
        """Should deserialize experiment correctly."""
        from cyntra.fab.theme_prompts import PromptExperiment

        data = {
            "id": "loaded_exp",
            "theme_id": "loaded_theme",
            "variants": [
                {
                    "id": "v",
                    "template_id": "t",
                    "prompt": "loaded prompt",
                    "negative_prompt": "",
                    "theme_id": "loaded_theme",
                },
            ],
            "results": {},
            "created_at": "2025-01-11",
            "status": "completed",
        }

        exp = PromptExperiment.from_dict(data)

        assert exp.id == "loaded_exp"
        assert exp.status == "completed"
        assert exp.variants[0].prompt == "loaded prompt"


class TestIntegration:
    """Integration tests for prompt engineering workflow."""

    @pytest.fixture
    def temp_storage(self):
        """Create temporary storage directory."""
        with tempfile.TemporaryDirectory() as tmpdir:
            yield Path(tmpdir)

    def test_end_to_end_workflow(self, temp_storage):
        """Test complete workflow: generate variants, run experiment, find best."""
        from cyntra.fab.theme_prompts import (
            PromptExperimentTracker,
            ThemePromptEngine,
        )

        # Setup
        theme = MockTheme(theme_id="fantasy", name="Fantasy", tagline="Epic fantasy world")
        engine = ThemePromptEngine(theme)
        tracker = PromptExperimentTracker(temp_storage)

        # Generate variants
        variants = engine.generate_variants(
            "asset_general",
            {
                "asset_type": ["sword", "axe", "bow", "staff"],
            },
            max_variants=4,
        )

        # Create experiment
        exp = tracker.create_experiment("fantasy", variants)

        # Simulate gate results (sword best, staff worst)
        scores = {"sword": 0.92, "axe": 0.78, "bow": 0.85, "staff": 0.65}

        for variant in variants:
            # Find which asset type this variant has
            asset_type = variant.metadata["slots"]["asset_type"]
            score = scores.get(asset_type, 0.5)
            tracker.record_result(exp.id, variant.id, {"gate_score": score})

        # Find best variant
        best = tracker.get_best_variant(exp.id, "gate_score")

        assert best is not None
        assert "sword" in best.prompt.lower()

        # Get patterns
        patterns = tracker.get_patterns("fantasy", min_samples=1)

        # Sword should have highest pattern score
        sword_score = patterns.get("asset_type:sword", 0)
        assert sword_score > 0.9

        # Complete experiment
        tracker.complete_experiment(exp.id)

        assert tracker.get_experiment(exp.id).status == "completed"
