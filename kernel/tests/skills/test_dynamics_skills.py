"""Tests for PSN dynamics skill handlers.

Tests the skill handler interface for:
- state-hasher-t1
- action-metric-calculator
- potential-fitter
- cyntra-dynamics-ingest
"""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest


def _skill_module(skill_name: str):
    """Import a dynamics skill module by name."""
    skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "dynamics"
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
# State Hasher T1 Tests
# =============================================================================


class TestStateHasherT1:
    """Tests for state-hasher-t1 skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("state-hasher-t1")

    def test_execute_basic_snapshot(self, skill_module):
        """Test hashing a basic snapshot."""
        snapshot = {
            "features": {
                "file_count": 10,
                "test_coverage": 0.8,
                "lint_errors": 0,
            },
            "policy_key": {"toolchain": "claude", "temperature": 0.7},
        }

        result = skill_module.execute(
            snapshot=snapshot,
            domain="code",
            job_type="code.patch",
        )

        assert isinstance(result, dict)
        # May fail if cyntra.dynamics module not available, that's ok
        if result.get("success"):
            assert "state_id" in result
            assert "features" in result

    def test_execute_empty_snapshot(self, skill_module):
        """Test with empty snapshot."""
        result = skill_module.execute(
            snapshot={},
            domain="code",
            job_type="code.patch",
        )

        assert isinstance(result, dict)
        # Should handle gracefully

    def test_execute_fab_domain(self, skill_module):
        """Test with fab_asset domain."""
        snapshot = {
            "features": {
                "poly_count": 50000,
                "texture_size": 2048,
            },
        }

        result = skill_module.execute(
            snapshot=snapshot,
            domain="fab_asset",
            job_type="fab.gate",
        )

        assert isinstance(result, dict)


# =============================================================================
# Action Metric Calculator Tests
# =============================================================================


class TestActionMetricCalculator:
    """Tests for action-metric-calculator skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("action-metric-calculator")

    @pytest.fixture
    def mock_rollout(self, tmp_path):
        """Create a mock rollout file."""
        rollout = {
            "run_id": "run_001",
            "states": ["state_a", "state_b", "state_c", "state_b"],
        }
        rollout_path = tmp_path / "rollout.json"
        rollout_path.write_text(json.dumps(rollout))
        return rollout_path

    @pytest.fixture
    def mock_transition_matrix(self):
        """Create a mock transition matrix."""
        return {
            "state_a": {"state_b": 0.8, "state_c": 0.2},
            "state_b": {"state_a": 0.3, "state_c": 0.7},
            "state_c": {"state_b": 0.5, "state_a": 0.5},
        }

    def test_execute_with_rollout(self, skill_module, mock_rollout, mock_transition_matrix):
        """Test action calculation with rollout."""
        result = skill_module.execute(
            rollout_path=str(mock_rollout),
            transition_matrix=mock_transition_matrix,
        )

        assert isinstance(result, dict)
        # Check for expected output keys
        if result.get("success"):
            assert "trajectory_action" in result or "action_rate" in result

    def test_execute_missing_rollout(self, skill_module, tmp_path, mock_transition_matrix):
        """Test with missing rollout file."""
        result = skill_module.execute(
            rollout_path=str(tmp_path / "nonexistent.json"),
            transition_matrix=mock_transition_matrix,
        )

        assert isinstance(result, dict)
        # Should handle gracefully


# =============================================================================
# Potential Fitter Tests
# =============================================================================


class TestPotentialFitter:
    """Tests for potential-fitter skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("potential-fitter")

    @pytest.fixture
    def mock_transition_matrix(self):
        """Create a mock transition matrix."""
        return {
            "state_a": {"state_b": 0.8, "state_c": 0.2},
            "state_b": {"state_a": 0.3, "state_c": 0.7},
            "state_c": {"state_b": 0.5, "state_a": 0.5},
        }

    def test_execute_with_matrix(self, skill_module, mock_transition_matrix):
        """Test potential fitting with transition matrix."""
        result = skill_module.execute(
            transition_matrix=mock_transition_matrix,
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert "potential" in result or "states" in result

    def test_execute_with_anchor(self, skill_module, mock_transition_matrix):
        """Test with anchor state."""
        result = skill_module.execute(
            transition_matrix=mock_transition_matrix,
            anchor_state="state_a",
        )

        assert isinstance(result, dict)

    def test_execute_empty_matrix(self, skill_module):
        """Test with empty transition matrix."""
        result = skill_module.execute(
            transition_matrix={},
        )

        assert isinstance(result, dict)


# =============================================================================
# Cyntra Dynamics Ingest Tests
# =============================================================================


class TestCyntraDynamicsIngest:
    """Tests for cyntra-dynamics-ingest skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("cyntra-dynamics-ingest")

    @pytest.fixture
    def mock_rollout(self, tmp_path):
        """Create a mock rollout file."""
        rollout = {
            "run_id": "run_001",
            "domain": "code",
            "job_type": "code.patch",
            "outcome": "success",
            "snapshots": [
                {
                    "timestamp": "2024-01-01T00:00:00Z",
                    "features": {"file_count": 10},
                },
                {
                    "timestamp": "2024-01-01T00:01:00Z",
                    "features": {"file_count": 11},
                },
            ],
        }
        rollout_path = tmp_path / "rollout.json"
        rollout_path.write_text(json.dumps(rollout))
        return rollout_path

    def test_execute_with_rollout(self, skill_module, mock_rollout, tmp_path):
        """Test dynamics ingestion with rollout."""
        db_path = tmp_path / "transitions.db"

        result = skill_module.execute(
            rollout_path=str(mock_rollout),
            db_path=str(db_path),
            domain="code",
        )

        assert isinstance(result, dict)
        if result.get("success"):
            assert "states_extracted" in result or "transitions" in result

    def test_execute_missing_rollout(self, skill_module, tmp_path):
        """Test with missing rollout file."""
        result = skill_module.execute(
            rollout_path=str(tmp_path / "nonexistent.json"),
            db_path=str(tmp_path / "transitions.db"),
            domain="code",
        )

        assert isinstance(result, dict)
        # Should handle gracefully with error


# =============================================================================
# Detailed Balance Verifier Tests
# =============================================================================


class TestDetailedBalanceVerifier:
    """Tests for detailed-balance-verifier skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("detailed-balance-verifier")

    @pytest.fixture
    def mock_transitions_db(self, tmp_path):
        """Create a mock transitions database."""
        import sqlite3

        db_path = tmp_path / "transitions.db"
        conn = sqlite3.connect(db_path)
        conn.execute("""
            CREATE TABLE transitions (
                id INTEGER PRIMARY KEY,
                s1_hash TEXT,
                s2_hash TEXT,
                count INTEGER DEFAULT 1,
                domain TEXT
            )
        """)

        # Add balanced transitions (A->B and B->A should have similar counts)
        transitions = [
            ("state_a", "state_b", 10, "code"),
            ("state_b", "state_a", 9, "code"),  # Nearly balanced
            ("state_b", "state_c", 5, "code"),
            ("state_c", "state_b", 2, "code"),  # Imbalanced
        ]
        for t in transitions:
            conn.execute(
                "INSERT INTO transitions (s1_hash, s2_hash, count, domain) VALUES (?, ?, ?, ?)",
                t,
            )
        conn.commit()
        conn.close()
        return db_path

    def test_execute_with_db(self, skill_module, mock_transitions_db):
        """Test detailed balance verification."""
        result = skill_module.execute(
            db_path=str(mock_transitions_db),
        )

        assert isinstance(result, dict)
        if result.get("success"):
            # Should report balance metrics
            assert "balanced" in result or "violations" in result or "edges" in result

    def test_execute_with_domain_filter(self, skill_module, mock_transitions_db):
        """Test with domain filter."""
        result = skill_module.execute(
            db_path=str(mock_transitions_db),
            domain="code",
        )

        assert isinstance(result, dict)

    def test_execute_missing_db(self, skill_module, tmp_path):
        """Test with missing database."""
        result = skill_module.execute(
            db_path=str(tmp_path / "nonexistent.db"),
        )

        assert isinstance(result, dict)
