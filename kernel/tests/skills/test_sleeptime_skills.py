"""Tests for PSN sleeptime skill handlers.

Tests the skill handler interface for:
- memory-search
- trap-detector
- context-injector
"""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest


def _skill_module(skill_name: str):
    """Import a sleeptime skill module by name."""
    skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "sleeptime"
    skill_path = skills_path / f"{skill_name.replace('-', '_')}.py"

    if not skill_path.exists():
        pytest.skip(f"Skill {skill_name} not implemented")

    module_name = skill_name.replace("-", "_")
    spec = importlib.util.spec_from_file_location(module_name, skill_path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module.__name__] = module
    spec.loader.exec_module(module)
    return module


# =============================================================================
# Memory Search Tests
# =============================================================================


class TestMemorySearch:
    """Tests for memory-search skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("memory-search")

    @pytest.fixture
    def mock_memory_path(self, tmp_path):
        """Create a mock memory store with blocks."""
        memory_path = tmp_path / "memory"
        blocks_dir = memory_path / "blocks" / "patterns"
        blocks_dir.mkdir(parents=True)

        # Create a test block
        block = {
            "block_id": "mb_test_001",
            "block_type": "pattern",
            "domain": "code",
            "tags": ["error-handling", "python"],
            "content": {
                "title": "Error Handling Pattern",
                "summary": "Common error handling approaches",
            },
        }
        (blocks_dir / "test_block.json").write_text(json.dumps(block))

        return memory_path

    def test_execute_empty_memory(self, skill_module, tmp_path):
        """Test searching empty memory store."""
        memory_path = tmp_path / "nonexistent"

        result = skill_module.execute(
            query="test query",
            memory_path=str(memory_path),
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert result.get("results") == []

    def test_execute_with_blocks(self, skill_module, mock_memory_path):
        """Test searching memory with blocks."""
        result = skill_module.execute(
            query="error handling",
            memory_path=str(mock_memory_path),
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "results" in result

    def test_execute_with_filters(self, skill_module, mock_memory_path):
        """Test searching with filters."""
        result = skill_module.execute(
            query="pattern",
            memory_path=str(mock_memory_path),
            filters={"domain": "code"},
        )

        assert isinstance(result, dict)
        assert result.get("success") is True

    def test_execute_fts_mode(self, skill_module, mock_memory_path):
        """Test full-text search mode."""
        result = skill_module.execute(
            query="error",
            memory_path=str(mock_memory_path),
            search_type="fts",
        )

        assert isinstance(result, dict)
        assert result.get("success") is True


# =============================================================================
# Trap Detector Tests
# =============================================================================


class TestTrapDetector:
    """Tests for trap-detector skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("trap-detector")

    @pytest.fixture
    def mock_dynamics_report(self, tmp_path):
        """Create a mock dynamics report."""
        report = {
            "generated_at": "2024-01-01T00:00:00Z",
            "action_summary": {
                "traps": [
                    {
                        "state_id": "state_abc123",
                        "reason": "Low success rate (10%) with 5 visits",
                        "recommendation": "Try different approach",
                    }
                ],
                "by_domain": {
                    "code": 0.8,
                    "fab": 0.1,  # Low action rate - should trigger trap
                },
            },
            "potential": [],
        }
        report_path = tmp_path / "dynamics_report.json"
        report_path.write_text(json.dumps(report))
        return report_path

    def test_execute_missing_report(self, skill_module, tmp_path):
        """Test with missing dynamics report."""
        result = skill_module.execute(
            dynamics_report_path=str(tmp_path / "nonexistent.json"),
            memory_path=str(tmp_path / "memory"),
        )

        assert isinstance(result, dict)
        assert result.get("success") is False
        assert "not found" in result.get("error", "").lower()

    def test_execute_with_report(self, skill_module, mock_dynamics_report, tmp_path):
        """Test trap detection with valid report."""
        memory_path = tmp_path / "memory"

        result = skill_module.execute(
            dynamics_report_path=str(mock_dynamics_report),
            memory_path=str(memory_path),
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "traps_detected" in result
        assert len(result["traps_detected"]) >= 1  # Should detect at least the explicit trap

    def test_execute_with_low_action_threshold(self, skill_module, mock_dynamics_report, tmp_path):
        """Test trap detection with custom threshold."""
        memory_path = tmp_path / "memory"

        result = skill_module.execute(
            dynamics_report_path=str(mock_dynamics_report),
            memory_path=str(memory_path),
            action_threshold=0.5,  # Higher threshold
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        # With higher threshold, fab domain should be detected as trap
        traps = result.get("traps_detected", [])
        fab_traps = [t for t in traps if "fab" in t.get("state_id", "").lower()]
        assert len(fab_traps) >= 1

    def test_trap_detector_class(self, skill_module, tmp_path):
        """Test TrapDetector class directly."""
        # Create a minimal dynamics DB
        import sqlite3

        db_path = tmp_path / "transitions.db"
        conn = sqlite3.connect(db_path)
        conn.execute("""
            CREATE TABLE transitions (
                id INTEGER PRIMARY KEY,
                s1_hash TEXT,
                s2_hash TEXT,
                outcome TEXT,
                domain TEXT
            )
        """)
        # Add some trap data - many visits, few successes
        for i in range(10):
            outcome = "success" if i < 1 else "failure"
            conn.execute(
                "INSERT INTO transitions (s1_hash, s2_hash, outcome, domain) VALUES (?, ?, ?, ?)",
                (f"state_trap_{i % 2}", f"state_next_{i}", outcome, "code"),
            )
        conn.commit()
        conn.close()

        detector = skill_module.TrapDetector(
            dynamics_db_path=db_path,
            action_threshold=0.2,
            min_visits=3,
        )
        result = detector.detect()

        assert isinstance(result, dict)
        assert "traps" in result
        assert "oscillations" in result


# =============================================================================
# Context Injector Tests
# =============================================================================


class TestContextInjector:
    """Tests for context-injector skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("context-injector")

    @pytest.fixture
    def mock_memory_store(self, tmp_path):
        """Create a mock memory store with blocks."""
        memory_path = tmp_path / "memory"
        blocks_dir = memory_path / "blocks" / "patterns"
        blocks_dir.mkdir(parents=True)

        # Create test blocks
        blocks = [
            {
                "block_id": "mb_pattern_001",
                "block_type": "pattern",
                "domain": "code",
                "tags": ["error-handling"],
                "content": {
                    "title": "Error Handling Pattern",
                    "summary": "Use try-except for external calls",
                },
                "usage": {"injection_count": 5, "effectiveness": 0.8},
            },
            {
                "block_id": "mb_trap_001",
                "block_type": "trap",
                "domain": "code",
                "tags": ["trap", "warning"],
                "content": {
                    "title": "Known Trap State",
                    "summary": "Avoid this pattern",
                },
                "usage": {"injection_count": 2, "effectiveness": 0.6},
            },
        ]

        for i, block in enumerate(blocks):
            block_path = blocks_dir / f"block_{i}.json"
            block_path.write_text(json.dumps(block))

        return memory_path

    @pytest.fixture
    def mock_issue(self):
        """Create a mock issue."""
        return {
            "id": "issue_001",
            "title": "Fix bug in parser",
            "domain": "code",
            "job_type": "code.patch",
        }

    def test_execute_empty_memory(self, skill_module, tmp_path, mock_issue):
        """Test with empty memory store."""
        memory_path = tmp_path / "nonexistent"

        result = skill_module.execute(
            issue=mock_issue,
            memory_path=str(memory_path),
        )

        assert isinstance(result, dict)
        assert "context" in result or "blocks_used" in result or "token_count" in result

    def test_execute_with_memory(self, skill_module, mock_memory_store, mock_issue):
        """Test context injection with memory blocks."""
        result = skill_module.execute(
            issue=mock_issue,
            memory_path=str(mock_memory_store),
        )

        assert isinstance(result, dict)

    def test_execute_with_domain_filter(self, skill_module, mock_memory_store, mock_issue):
        """Test with domain filter."""
        result = skill_module.execute(
            issue=mock_issue,
            memory_path=str(mock_memory_store),
            domain="code",
        )

        assert isinstance(result, dict)
