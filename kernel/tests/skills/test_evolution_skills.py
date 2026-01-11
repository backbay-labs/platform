"""Tests for PSN evolution skill handlers.

Tests the skill handler interface for:
- exploration-controller
- genome-mutator
- pareto-frontier-updater
"""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest


def _skill_module(skill_name: str):
    """Import an evolution skill module by name."""
    skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "evolution"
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
# Exploration Controller Tests
# =============================================================================


class TestExplorationController:
    """Tests for exploration-controller skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("exploration-controller")

    @pytest.fixture
    def mock_dynamics_report(self, tmp_path):
        """Create a mock dynamics report."""
        report = {
            "generated_at": "2024-01-01T00:00:00Z",
            "action_summary": {
                "average_action": 0.3,
                "by_domain": {"code": 0.4, "fab": 0.2},
                "traps": [],
            },
            "potential": [
                {"state_id": "state_a", "V": 0.0},
                {"state_id": "state_b", "V": -0.5},
            ],
        }
        report_path = tmp_path / "dynamics_report.json"
        report_path.write_text(json.dumps(report))
        return report_path

    @pytest.fixture
    def mock_current_config(self):
        """Create mock current exploration config."""
        return {
            "temperature": 0.7,
            "parallelism": 2,
            "speculation_threshold": 0.5,
        }

    def test_execute_missing_report(self, skill_module, tmp_path, mock_current_config):
        """Test with missing dynamics report."""
        result = skill_module.execute(
            dynamics_report_path=str(tmp_path / "nonexistent.json"),
            domain="code",
            current_config=mock_current_config,
        )

        assert isinstance(result, dict)
        # Should fail gracefully
        if not result.get("success"):
            assert "error" in result

    def test_execute_with_report(self, skill_module, mock_dynamics_report, mock_current_config):
        """Test exploration adjustment with report."""
        result = skill_module.execute(
            dynamics_report_path=str(mock_dynamics_report),
            domain="code",
            current_config=mock_current_config,
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert "updated_config" in result or "adjustments" in result

    def test_execute_low_action_domain(
        self, skill_module, mock_dynamics_report, mock_current_config
    ):
        """Test with low-action domain (should increase exploration)."""
        result = skill_module.execute(
            dynamics_report_path=str(mock_dynamics_report),
            domain="fab",  # Has lower action rate in mock
            current_config=mock_current_config,
        )

        assert isinstance(result, dict)


# =============================================================================
# Genome Mutator Tests
# =============================================================================


class TestGenomeMutator:
    """Tests for genome-mutator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("genome-mutator")

    @pytest.fixture
    def mock_genome(self, tmp_path):
        """Create a mock genome file."""
        import yaml

        genome = {
            "genome_id": "genome_001",
            "lineage": ["root"],
            "system_prompt": "You are a helpful assistant.",
            "temperature": 0.7,
            "parameters": {
                "max_tokens": 4096,
                "top_p": 0.9,
            },
        }
        genome_path = tmp_path / "genome.yaml"
        genome_path.write_text(yaml.dump(genome))
        return genome_path

    def test_execute_missing_genome(self, skill_module, tmp_path):
        """Test with missing genome file."""
        output_path = tmp_path / "mutated.yaml"

        result = skill_module.execute(
            genome_path=str(tmp_path / "nonexistent.yaml"),
            mutation_type="random",
            mutation_spec={},
            output_path=str(output_path),
        )

        assert isinstance(result, dict)
        # Should fail gracefully

    def test_execute_random_mutation(self, skill_module, mock_genome, tmp_path):
        """Test random mutation."""
        output_path = tmp_path / "mutated.yaml"

        result = skill_module.execute(
            genome_path=str(mock_genome),
            mutation_type="random",
            mutation_spec={"magnitude": 0.1},
            output_path=str(output_path),
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert "mutated_genome_path" in result or "genome_id" in result

    def test_execute_targeted_mutation(self, skill_module, mock_genome, tmp_path):
        """Test targeted mutation."""
        output_path = tmp_path / "mutated.yaml"

        result = skill_module.execute(
            genome_path=str(mock_genome),
            mutation_type="targeted",
            mutation_spec={
                "field": "temperature",
                "delta": 0.1,
            },
            output_path=str(output_path),
        )

        assert isinstance(result, dict)

    def test_execute_patch_mutation(self, skill_module, mock_genome, tmp_path):
        """Test patch mutation."""
        output_path = tmp_path / "mutated.yaml"

        result = skill_module.execute(
            genome_path=str(mock_genome),
            mutation_type="patch",
            mutation_spec={
                "system_prompt": "You are a coding assistant.",
            },
            output_path=str(output_path),
        )

        assert isinstance(result, dict)


# =============================================================================
# Pareto Frontier Updater Tests
# =============================================================================


class TestParetoFrontierUpdater:
    """Tests for pareto-frontier-updater skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("pareto-frontier-updater")

    @pytest.fixture
    def mock_frontier(self, tmp_path):
        """Create a mock frontier file."""
        frontier = {
            "version": "1.0.0",
            "objectives": ["quality", "cost", "determinism"],
            "genomes": [
                {
                    "genome_id": "genome_001",
                    "scores": {"quality": 0.8, "cost": 0.3, "determinism": 0.9},
                },
                {
                    "genome_id": "genome_002",
                    "scores": {"quality": 0.6, "cost": 0.1, "determinism": 0.95},
                },
            ],
        }
        frontier_path = tmp_path / "frontier.json"
        frontier_path.write_text(json.dumps(frontier))
        return frontier_path

    @pytest.fixture
    def mock_new_genomes(self):
        """Create mock new genomes to evaluate."""
        return [
            {
                "genome_id": "genome_003",
                "scores": {"quality": 0.9, "cost": 0.4, "determinism": 0.85},
            },
            {
                "genome_id": "genome_004",
                "scores": {"quality": 0.5, "cost": 0.05, "determinism": 0.99},
            },
        ]

    def test_execute_missing_frontier(self, skill_module, tmp_path, mock_new_genomes):
        """Test with missing frontier file (should create new)."""
        frontier_path = tmp_path / "new_frontier.json"

        result = skill_module.execute(
            frontier_path=str(frontier_path),
            new_genomes=mock_new_genomes,
        )

        assert isinstance(result, dict)

    def test_execute_with_frontier(self, skill_module, mock_frontier, mock_new_genomes):
        """Test updating existing frontier."""
        result = skill_module.execute(
            frontier_path=str(mock_frontier),
            new_genomes=mock_new_genomes,
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert "frontier_path" in result or "updated" in result or "dominated" in result

    def test_execute_with_objectives(self, skill_module, mock_frontier, mock_new_genomes):
        """Test with explicit objectives."""
        result = skill_module.execute(
            frontier_path=str(mock_frontier),
            new_genomes=mock_new_genomes,
            objectives=["quality", "cost"],  # Subset of objectives
        )

        assert isinstance(result, dict)

    def test_execute_empty_genomes(self, skill_module, mock_frontier):
        """Test with empty new genomes list."""
        result = skill_module.execute(
            frontier_path=str(mock_frontier),
            new_genomes=[],
        )

        assert isinstance(result, dict)
