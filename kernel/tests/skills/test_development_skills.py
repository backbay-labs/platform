"""Tests for PSN development skill handlers.

Tests the skill handler interface for:
- explain-failure
- analyze-diff
- find-tests
- beads-graph-ops
- quality-gate-runner
- check-coverage
- systematic-debugging
- subagent-driven-development
- brainstorm-design
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest


def _skill_module(skill_name: str):
    """Import a development skill module by name."""
    skills_path = Path(__file__).parent.parent.parent / "src" / "cyntra" / "skills" / "development"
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
# Explain Failure Tests
# =============================================================================


class TestExplainFailure:
    """Tests for explain-failure skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("explain-failure")

    def test_execute_pytest_assertion(self, skill_module):
        """Test analyzing a pytest assertion failure."""
        result = skill_module.execute(
            gate_name="test",
            error_output="AssertionError: expected 5, got 4",
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "Assertion" in result.get("root_cause", "")
        assert result.get("category") == "test"

    def test_execute_mypy_type_error(self, skill_module):
        """Test analyzing a mypy type error."""
        result = skill_module.execute(
            gate_name="mypy",
            error_output='src/foo.py:42: error: Argument 1 has incompatible type "str"; expected "int"',
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert result.get("category") == "type"
        assert result.get("line_number") == 42

    def test_execute_ruff_lint_error(self, skill_module):
        """Test analyzing a ruff lint error."""
        result = skill_module.execute(
            gate_name="ruff",
            error_output="src/foo.py:10:1: F401 'os' imported but unused",
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert result.get("category") == "lint"
        assert "F401" in result.get("error_type", "")

    def test_execute_import_error(self, skill_module):
        """Test analyzing an import error."""
        result = skill_module.execute(
            gate_name="test",
            error_output="ModuleNotFoundError: No module named 'nonexistent_package'",
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert result.get("category") == "import"
        assert "nonexistent_package" in result.get("root_cause", "")

    def test_execute_empty_output(self, skill_module):
        """Test handling empty error output."""
        result = skill_module.execute(
            gate_name="test",
            error_output="",
        )

        assert isinstance(result, dict)
        assert result.get("success") is True


# =============================================================================
# Analyze Diff Tests
# =============================================================================


class TestAnalyzeDiff:
    """Tests for analyze-diff skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("analyze-diff")

    def test_execute_simple_diff(self, skill_module):
        """Test analyzing a simple diff."""
        diff = """
diff --git a/src/foo.py b/src/foo.py
--- a/src/foo.py
+++ b/src/foo.py
@@ -1,3 +1,3 @@
 def hello():
-    return "hello"
+    return "world"
"""
        result = skill_module.execute(diff=diff)

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "files" in result or "summary" in result

    def test_execute_empty_diff(self, skill_module):
        """Test handling empty diff."""
        result = skill_module.execute(diff="")

        assert isinstance(result, dict)
        # Should handle gracefully


# =============================================================================
# Find Tests Tests
# =============================================================================


class TestFindTests:
    """Tests for find-tests skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("find-tests")

    def test_execute_find_for_source(self, skill_module):
        """Test finding tests for a source file."""
        repo_path = str(Path(__file__).parent.parent.parent.parent)
        result = skill_module.execute(
            source_files=["src/cyntra/kernel/scheduler.py"],
            repo_path=repo_path,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "tests" in result or "test_files" in result or "test_mapping" in result


# =============================================================================
# Beads Graph Ops Tests
# =============================================================================


class TestBeadsGraphOps:
    """Tests for beads-graph-ops skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("beads-graph-ops")

    def test_execute_list(self, skill_module):
        """Test listing issues from the beads graph."""
        result = skill_module.execute(
            operation="list",
            filters={"status": "open"},
        )

        assert isinstance(result, dict)
        # Should handle gracefully even if no beads repo exists


# =============================================================================
# Quality Gate Runner Tests
# =============================================================================


class TestQualityGateRunner:
    """Tests for quality-gate-runner skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("quality-gate-runner")

    def test_execute_run_gates(self, skill_module):
        """Test running quality gates."""
        workcell_path = str(Path(__file__).parent.parent.parent.parent)
        result = skill_module.execute(
            workcell_path=workcell_path,
            gates={"code.lint": {"enabled": True}},
        )

        assert isinstance(result, dict)
        # Gate runner returns results even on failures


# =============================================================================
# Check Coverage Tests
# =============================================================================


class TestCheckCoverage:
    """Tests for check-coverage skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("check-coverage")

    def test_execute_analyze(self, skill_module):
        """Test coverage analysis."""
        repo_path = str(Path(__file__).parent.parent.parent.parent)
        result = skill_module.execute(
            repo_path=repo_path,
            source_paths=["src/cyntra/kernel/scheduler.py"],
            run_tests=False,  # Don't run tests, just check
        )

        assert isinstance(result, dict)
        # Should handle gracefully


# =============================================================================
# Systematic Debugging Tests
# =============================================================================


class TestSystematicDebugging:
    """Tests for systematic-debugging skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("systematic-debugging")

    def test_execute_simple_error(self, skill_module):
        """Test debugging a simple error."""
        result = skill_module.execute(
            error_description="AssertionError: expected 5, got 4",
            files_involved=["src/calculator.py"],
            disclosure_level=1,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "phase_log" in result or "phases" in result

    def test_execute_with_reproduction_steps(self, skill_module):
        """Test debugging with reproduction steps."""
        result = skill_module.execute(
            error_description="TypeError: 'NoneType' object is not subscriptable",
            reproduction_steps=["Run pytest tests/test_foo.py"],
            disclosure_level=2,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True


# =============================================================================
# Subagent Driven Development Tests
# =============================================================================


class TestSubagentDrivenDevelopment:
    """Tests for subagent-driven-development skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("subagent-driven-development")

    def test_execute_simple_task(self, skill_module):
        """Test a simple development task."""
        result = skill_module.execute(
            task_description="Add a helper function to validate email format",
            acceptance_criteria=[
                "Returns true for valid emails",
                "Returns false for invalid emails",
            ],
            disclosure_level=1,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True

    def test_execute_with_files(self, skill_module):
        """Test with specified files to modify."""
        result = skill_module.execute(
            task_description="Fix the bug in validation logic",
            files_to_modify=["src/validation.py"],
            disclosure_level=1,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True


# =============================================================================
# Brainstorm Design Tests
# =============================================================================


class TestBrainstormDesign:
    """Tests for brainstorm-design skill."""

    @pytest.fixture
    def skill_module(self):
        """Import the skill module."""
        return _skill_module("brainstorm-design")

    def test_execute_design_problem(self, skill_module):
        """Test brainstorming a design problem."""
        result = skill_module.execute(
            problem_statement="API responses are slow due to repeated DB queries",
            constraints=["Cannot use Redis", "Must invalidate on data changes"],
            disclosure_level=1,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
        assert "design_options" in result or "options" in result

    def test_execute_quick_mode(self, skill_module):
        """Test quick brainstorming mode."""
        result = skill_module.execute(
            problem_statement="Need to add user authentication",
            time_budget="quick",
            disclosure_level=1,
        )

        assert isinstance(result, dict)
        assert result.get("success") is True
