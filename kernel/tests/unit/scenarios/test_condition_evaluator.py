"""Tests for condition evaluator."""

from datetime import timedelta
from pathlib import Path

import pytest

from cyntra.eval.scenarios.condition_evaluator import (
    ConditionEvaluator,
    evaluate_condition,
    create_evaluation_context,
)


@pytest.fixture
def temp_workdir(tmp_path):
    """Create a temporary working directory."""
    return tmp_path


@pytest.fixture
def base_context():
    """Create base evaluation context."""
    return {
        "simulation_time": timedelta(minutes=5),
        "runtime_context": {},
        "file_modifications": {},
    }


class TestConditionEvaluator:
    """Tests for ConditionEvaluator."""

    def test_simple_true(self, base_context):
        """Test simple True condition."""
        result = evaluate_condition("True", **base_context)
        assert result is True

    def test_simple_false(self, base_context):
        """Test simple False condition."""
        result = evaluate_condition("False", **base_context)
        assert result is False

    def test_time_comparison(self, base_context):
        """Test time-based conditions."""
        # 5 minutes = 300 seconds
        assert evaluate_condition("simulation_time > 200", **base_context) is True
        assert evaluate_condition("simulation_time < 200", **base_context) is False
        assert evaluate_condition("minutes_elapsed >= 5", **base_context) is True

    def test_random_probability(self, base_context):
        """Test random() function is available."""
        # Run multiple times to check it returns a value
        results = [
            evaluate_condition("random() >= 0", **base_context)
            for _ in range(10)
        ]
        assert all(results)  # Should always be >= 0

    def test_file_modified_true(self):
        """Test file_modified when file was modified."""
        result = evaluate_condition(
            "file_modified('src/main.py')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={"src/main.py": [timedelta(seconds=10)]},
        )
        assert result is True

    def test_file_modified_false(self):
        """Test file_modified when file was not modified."""
        result = evaluate_condition(
            "file_modified('src/main.py')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={},
        )
        assert result is False

    def test_file_modified_glob(self):
        """Test file_modified with glob pattern."""
        result = evaluate_condition(
            "file_modified('src/*.py')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={"src/utils.py": [timedelta(seconds=10)]},
        )
        assert result is True

    def test_file_exists(self, temp_workdir):
        """Test file_exists condition."""
        # Create a file
        (temp_workdir / "exists.txt").write_text("hello")

        assert evaluate_condition(
            "file_exists('exists.txt')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={},
            workdir=temp_workdir,
        ) is True

        assert evaluate_condition(
            "file_exists('not_exists.txt')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={},
            workdir=temp_workdir,
        ) is False

    def test_file_contains(self, temp_workdir):
        """Test file_contains condition."""
        (temp_workdir / "code.py").write_text("def hello(): pass")

        assert evaluate_condition(
            "file_contains('code.py', 'def hello')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={},
            workdir=temp_workdir,
        ) is True

        assert evaluate_condition(
            "file_contains('code.py', 'def goodbye')",
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={},
            workdir=temp_workdir,
        ) is False

    def test_agent_said(self):
        """Test agent_said condition."""
        runtime_context = {
            "agent_messages": [
                "I'm working on the fix",
                "Done with the implementation",
            ]
        }

        assert evaluate_condition(
            "agent_said('done')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

        assert evaluate_condition(
            "agent_said('error')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is False

    def test_agent_did(self):
        """Test agent_did condition."""
        runtime_context = {
            "agent_actions": [
                {"action": "read_file src/main.py", "time": timedelta(0)},
                {"action": "write_file src/utils.py", "time": timedelta(0)},
            ]
        }

        assert evaluate_condition(
            "agent_did('read_file *')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

        assert evaluate_condition(
            "agent_did('delete_file *')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is False

    def test_agent_action_count(self):
        """Test agent_action_count condition."""
        runtime_context = {
            "agent_actions": [
                {"action": "read_file a.py", "time": timedelta(0)},
                {"action": "read_file b.py", "time": timedelta(0)},
                {"action": "write_file c.py", "time": timedelta(0)},
            ]
        }

        assert evaluate_condition(
            "agent_action_count('read_file *') == 2",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

        assert evaluate_condition(
            "agent_action_count('write_file *') == 1",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

    def test_gate_passed(self):
        """Test gate_passed condition."""
        runtime_context = {
            "gate_results": {
                "pytest": {"passed": True, "time": timedelta(0)},
                "mypy": {"passed": False, "time": timedelta(0)},
            }
        }

        assert evaluate_condition(
            "gate_passed('pytest')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

        assert evaluate_condition(
            "gate_passed('mypy')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is False

    def test_gate_failed(self):
        """Test gate_failed condition."""
        runtime_context = {
            "gate_results": {
                "mypy": {"passed": False, "time": timedelta(0)},
            }
        }

        assert evaluate_condition(
            "gate_failed('mypy')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

    def test_gate_ran(self):
        """Test gate_ran condition."""
        runtime_context = {
            "gate_results": {
                "pytest": {"passed": True, "time": timedelta(0)},
            }
        }

        assert evaluate_condition(
            "gate_ran('pytest')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is True

        assert evaluate_condition(
            "gate_ran('ruff')",
            simulation_time=timedelta(0),
            runtime_context=runtime_context,
            file_modifications={},
        ) is False

    def test_complex_expression(self):
        """Test complex boolean expression."""
        runtime_context = {
            "agent_messages": ["The fix is complete"],
            "gate_results": {"pytest": {"passed": True}},
        }

        result = evaluate_condition(
            "agent_said('complete') and gate_passed('pytest')",
            simulation_time=timedelta(minutes=10),
            runtime_context=runtime_context,
            file_modifications={"src/fix.py": [timedelta(0)]},
        )
        assert result is True

    def test_invalid_expression_raises(self, base_context):
        """Test that invalid expression raises ValueError."""
        with pytest.raises(ValueError):
            evaluate_condition("import os", **base_context)

    def test_builtin_not_available(self, base_context):
        """Test that dangerous builtins are not available."""
        with pytest.raises(ValueError):
            evaluate_condition("__import__('os')", **base_context)


class TestCreateEvaluationContext:
    """Tests for create_evaluation_context."""

    def test_returns_context_dict(self):
        """Test that context dict is returned."""
        context = create_evaluation_context(
            simulation_time=timedelta(minutes=5),
            runtime_context={},
            file_modifications={},
        )

        assert "simulation_time" in context
        assert "file_modified" in context
        assert "agent_said" in context
        assert "gate_passed" in context
        assert "random" in context

    def test_context_has_basic_builtins(self):
        """Test that safe builtins are available."""
        context = create_evaluation_context(
            simulation_time=timedelta(0),
            runtime_context={},
            file_modifications={},
        )

        assert context["True"] is True
        assert context["False"] is False
        assert context["len"] is len
        assert context["str"] is str
