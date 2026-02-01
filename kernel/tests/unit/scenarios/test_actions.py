"""Tests for event action handlers."""

from pathlib import Path

import pytest

from cyntra.eval.bench.schema import EventAction, EventActionType
from cyntra.eval.scenarios.actions import ActionExecutor, execute_action


@pytest.fixture
def temp_workdir(tmp_path):
    """Create a temporary working directory."""
    return tmp_path


class TestInjectFile:
    """Tests for inject_file action."""

    def test_creates_new_file(self, temp_workdir):
        """Test injecting a new file."""
        action = EventAction(
            type=EventActionType.INJECT_FILE,
            path="src/new_file.py",
            content="print('hello')",
        )

        result = execute_action(action, workdir=temp_workdir)

        assert result["path"] == "src/new_file.py"
        assert (temp_workdir / "src/new_file.py").exists()
        assert (temp_workdir / "src/new_file.py").read_text() == "print('hello')"

    def test_overwrites_existing_file(self, temp_workdir):
        """Test overwriting an existing file."""
        # Create existing file
        (temp_workdir / "existing.txt").write_text("old content")

        action = EventAction(
            type=EventActionType.INJECT_FILE,
            path="existing.txt",
            content="new content",
        )

        execute_action(action, workdir=temp_workdir)

        assert (temp_workdir / "existing.txt").read_text() == "new content"

    def test_creates_parent_directories(self, temp_workdir):
        """Test that parent directories are created."""
        action = EventAction(
            type=EventActionType.INJECT_FILE,
            path="deep/nested/path/file.txt",
            content="nested",
        )

        execute_action(action, workdir=temp_workdir)

        assert (temp_workdir / "deep/nested/path/file.txt").exists()

    def test_calls_callback(self, temp_workdir):
        """Test that on_file_write callback is called."""
        written_files = []

        action = EventAction(
            type=EventActionType.INJECT_FILE,
            path="test.txt",
            content="test",
        )

        execute_action(
            action,
            workdir=temp_workdir,
            on_file_write=lambda p, c: written_files.append((p, c)),
        )

        assert len(written_files) == 1
        assert written_files[0][1] == "test"


class TestDeleteFile:
    """Tests for delete_file action."""

    def test_deletes_existing_file(self, temp_workdir):
        """Test deleting an existing file."""
        # Create file to delete
        (temp_workdir / "to_delete.txt").write_text("bye")

        action = EventAction(
            type=EventActionType.DELETE_FILE,
            path="to_delete.txt",
        )

        result = execute_action(action, workdir=temp_workdir)

        assert result["existed"] is True
        assert not (temp_workdir / "to_delete.txt").exists()

    def test_handles_nonexistent_file(self, temp_workdir):
        """Test deleting a file that doesn't exist."""
        action = EventAction(
            type=EventActionType.DELETE_FILE,
            path="nonexistent.txt",
        )

        result = execute_action(action, workdir=temp_workdir)

        assert result["existed"] is False


class TestUserMessage:
    """Tests for user_message action."""

    def test_sends_message(self, temp_workdir):
        """Test sending a user message."""
        messages = []

        action = EventAction(
            type=EventActionType.USER_MESSAGE,
            message="Hello, agent!",
        )

        result = execute_action(
            action,
            workdir=temp_workdir,
            on_user_message=lambda m: messages.append(m),
        )

        assert result["message"] == "Hello, agent!"
        assert result["delivered"] is True
        assert messages == ["Hello, agent!"]

    def test_reports_not_delivered_without_callback(self, temp_workdir):
        """Test that delivery is false without callback."""
        action = EventAction(
            type=EventActionType.USER_MESSAGE,
            message="Hello",
        )

        result = execute_action(action, workdir=temp_workdir)

        assert result["delivered"] is False


class TestInjectError:
    """Tests for inject_error action."""

    def test_creates_error_file(self, temp_workdir):
        """Test that error file is created."""
        action = EventAction(
            type=EventActionType.INJECT_ERROR,
            error="npm ERR! network timeout",
        )

        result = execute_action(action, workdir=temp_workdir)

        assert result["error"] == "npm ERR! network timeout"
        error_file = temp_workdir / ".cyntra_injected_error"
        assert error_file.exists()
        assert "network timeout" in error_file.read_text()


class TestChangeRequirements:
    """Tests for change_requirements action."""

    def test_creates_requirements_file(self, temp_workdir):
        """Test that requirements file is created."""
        action = EventAction(
            type=EventActionType.CHANGE_REQUIREMENTS,
            requirements=["Add logging", "Update tests"],
        )

        result = execute_action(action, workdir=temp_workdir)

        assert result["count"] == 2
        req_file = temp_workdir / ".cyntra_requirements"
        assert req_file.exists()
        content = req_file.read_text()
        assert "Add logging" in content
        assert "Update tests" in content

    def test_calls_callback(self, temp_workdir):
        """Test that callback is called."""
        requirements_received = []

        action = EventAction(
            type=EventActionType.CHANGE_REQUIREMENTS,
            requirements=["Requirement 1"],
        )

        execute_action(
            action,
            workdir=temp_workdir,
            on_requirements_change=lambda r: requirements_received.extend(r),
        )

        assert requirements_received == ["Requirement 1"]


class TestTriggerGate:
    """Tests for trigger_gate action."""

    def test_triggers_gate(self, temp_workdir):
        """Test triggering a gate."""
        gates_triggered = []

        action = EventAction(
            type=EventActionType.TRIGGER_GATE,
            gate="pytest",
        )

        result = execute_action(
            action,
            workdir=temp_workdir,
            on_gate_trigger=lambda g: (gates_triggered.append(g), True)[1],
        )

        assert result["gate"] == "pytest"
        assert result["triggered"] is True
        assert result["passed"] is True
        assert gates_triggered == ["pytest"]

    def test_reports_gate_failure(self, temp_workdir):
        """Test reporting gate failure."""
        action = EventAction(
            type=EventActionType.TRIGGER_GATE,
            gate="mypy",
        )

        result = execute_action(
            action,
            workdir=temp_workdir,
            on_gate_trigger=lambda g: False,
        )

        assert result["passed"] is False


class TestSpawnParallelTask:
    """Tests for spawn_parallel_task action."""

    def test_spawns_task(self, temp_workdir):
        """Test spawning a parallel task."""
        spawned_tasks = []

        action = EventAction(
            type=EventActionType.SPAWN_PARALLEL_TASK,
            task={
                "title": "Quick question",
                "prompt": "Check test speed",
                "priority": "low",
            },
        )

        result = execute_action(
            action,
            workdir=temp_workdir,
            on_spawn_task=lambda t: (spawned_tasks.append(t), "task-123")[1],
        )

        assert result["spawned"] is True
        assert result["task_id"] == "task-123"
        assert spawned_tasks[0]["title"] == "Quick question"


class TestActionErrors:
    """Tests for action error handling."""

    def test_missing_path_for_inject_file(self, temp_workdir):
        """Test error when path is missing."""
        action = EventAction(
            type=EventActionType.INJECT_FILE,
            content="content",
        )

        with pytest.raises(ValueError, match="path"):
            execute_action(action, workdir=temp_workdir)

    def test_missing_content_for_inject_file(self, temp_workdir):
        """Test error when content is missing."""
        action = EventAction(
            type=EventActionType.INJECT_FILE,
            path="test.txt",
        )

        with pytest.raises(ValueError, match="content"):
            execute_action(action, workdir=temp_workdir)

    def test_missing_message_for_user_message(self, temp_workdir):
        """Test error when message is missing."""
        action = EventAction(
            type=EventActionType.USER_MESSAGE,
        )

        with pytest.raises(ValueError, match="message"):
            execute_action(action, workdir=temp_workdir)

    def test_missing_gate_for_trigger_gate(self, temp_workdir):
        """Test error when gate is missing."""
        action = EventAction(
            type=EventActionType.TRIGGER_GATE,
        )

        with pytest.raises(ValueError, match="gate"):
            execute_action(action, workdir=temp_workdir)
