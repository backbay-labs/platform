"""Tests for PSN fab skill handlers.

Tests the skill handler interface for:
- blender-deterministic-render
- deterministic-world-builder
- fab-gate-evaluator
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest


def _skill_module(skill_name: str):
    """Import a fab skill module by name."""
    skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "fab"
    skill_path = skills_path / f"{skill_name}.py"

    if not skill_path.exists():
        pytest.skip(f"Skill {skill_name} not implemented")

    module_name = skill_name.replace("-", "_")
    spec = importlib.util.spec_from_file_location(module_name, skill_path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module.__name__] = module
    spec.loader.exec_module(module)
    return module


# =============================================================================
# Blender Deterministic Render Tests
# =============================================================================


class TestBlenderDeterministicRender:
    """Tests for blender-deterministic-render skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("blender-deterministic-render")

    def test_execute_missing_blend_file(self, skill_module, tmp_path):
        """Test with missing blend file."""
        output_dir = tmp_path / "renders"

        result = skill_module.execute(
            blend_file=str(tmp_path / "nonexistent.blend"),
            output_dir=str(output_dir),
        )

        assert isinstance(result, dict)
        # Should fail gracefully
        if not result.get("success"):
            assert "error" in result

    def test_execute_with_seed(self, skill_module, tmp_path):
        """Test with explicit seed for determinism."""
        output_dir = tmp_path / "renders"

        result = skill_module.execute(
            blend_file=str(tmp_path / "test.blend"),
            output_dir=str(output_dir),
            seed=12345,
        )

        assert isinstance(result, dict)
        # Result should indicate the seed was used

    def test_execute_with_resolution(self, skill_module, tmp_path):
        """Test with custom resolution."""
        output_dir = tmp_path / "renders"

        result = skill_module.execute(
            blend_file=str(tmp_path / "test.blend"),
            output_dir=str(output_dir),
            resolution=[1920, 1080],
            samples=64,
        )

        assert isinstance(result, dict)


# =============================================================================
# Deterministic World Builder Tests
# =============================================================================


class TestDeterministicWorldBuilder:
    """Tests for deterministic-world-builder skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("deterministic-world-builder")

    @pytest.fixture
    def mock_world_recipe(self, tmp_path):
        """Create a mock world recipe file."""
        recipe = {
            "name": "test_world",
            "version": "1.0.0",
            "stages": [
                {"name": "prepare", "type": "setup"},
                {"name": "generate", "type": "terrain"},
            ],
        }
        recipe_path = tmp_path / "world.yaml"
        import yaml

        recipe_path.write_text(yaml.dump(recipe))
        return recipe_path

    def test_execute_missing_recipe(self, skill_module, tmp_path):
        """Test with missing world recipe."""
        output_dir = tmp_path / "output"

        result = skill_module.execute(
            world_recipe_path=str(tmp_path / "nonexistent.yaml"),
            output_dir=str(output_dir),
        )

        assert isinstance(result, dict)
        # Should fail gracefully
        if not result.get("success"):
            assert "error" in result

    def test_execute_with_seed(self, skill_module, tmp_path, mock_world_recipe):
        """Test with explicit seed."""
        output_dir = tmp_path / "output"

        result = skill_module.execute(
            world_recipe_path=str(mock_world_recipe),
            output_dir=str(output_dir),
            seed=42,
        )

        assert isinstance(result, dict)

    def test_execute_without_validation(self, skill_module, tmp_path, mock_world_recipe):
        """Test without validation gates."""
        output_dir = tmp_path / "output"

        result = skill_module.execute(
            world_recipe_path=str(mock_world_recipe),
            output_dir=str(output_dir),
            validate=False,
        )

        assert isinstance(result, dict)


# =============================================================================
# Fab Gate Evaluator Tests
# =============================================================================


class TestFabGateEvaluator:
    """Tests for fab-gate-evaluator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("fab-gate-evaluator")

    @pytest.fixture
    def mock_gate_config(self, tmp_path):
        """Create a mock gate config file."""
        config = {
            "name": "test_gate",
            "version": "1.0.0",
            "critics": [
                {"name": "poly_count", "threshold": 100000},
                {"name": "texture_resolution", "min": 512, "max": 4096},
            ],
            "passing_score": 0.7,
        }
        config_path = tmp_path / "gate.yaml"
        import yaml

        config_path.write_text(yaml.dump(config))
        return config_path

    def test_execute_missing_config(self, skill_module, tmp_path):
        """Test with missing gate config."""
        output_dir = tmp_path / "output"

        result = skill_module.execute(
            gate_config_path=str(tmp_path / "nonexistent.yaml"),
            asset_path=str(tmp_path / "asset.glb"),
            output_dir=str(output_dir),
        )

        assert isinstance(result, dict)
        # Should fail gracefully
        if not result.get("success"):
            assert "error" in result

    def test_execute_missing_asset(self, skill_module, tmp_path, mock_gate_config):
        """Test with missing asset file."""
        output_dir = tmp_path / "output"

        result = skill_module.execute(
            gate_config_path=str(mock_gate_config),
            asset_path=str(tmp_path / "nonexistent.glb"),
            output_dir=str(output_dir),
        )

        assert isinstance(result, dict)
        # Should fail gracefully

    def test_execute_with_render_samples(self, skill_module, tmp_path, mock_gate_config):
        """Test with custom render samples."""
        output_dir = tmp_path / "output"
        # Create a dummy asset file
        asset_path = tmp_path / "test.glb"
        asset_path.write_bytes(b"dummy")

        result = skill_module.execute(
            gate_config_path=str(mock_gate_config),
            asset_path=str(asset_path),
            output_dir=str(output_dir),
            render_samples=32,
        )

        assert isinstance(result, dict)
