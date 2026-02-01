"""
Event Action Handlers.

Implements execution of different action types:
- INJECT_FILE: Create or overwrite a file
- MODIFY_FILE: Apply a patch to a file
- DELETE_FILE: Remove a file
- USER_MESSAGE: Send a message to the agent
- SYSTEM_NOTIFICATION: Display a system notification
- INJECT_ERROR: Simulate an error condition
- CHANGE_REQUIREMENTS: Update task requirements
- SPAWN_PARALLEL_TASK: Create a parallel task
- TRIGGER_GATE: Run a quality gate
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.eval.bench.schema import EventAction, EventActionType

logger = structlog.get_logger()


class ActionExecutor:
    """
    Executes event actions in the scenario working directory.

    Provides isolated execution of actions with callbacks for
    external integration (file writes, user messages, gates).
    """

    def __init__(
        self,
        workdir: Path,
        *,
        on_file_write: Callable[[Path, str], None] | None = None,
        on_user_message: Callable[[str], None] | None = None,
        on_gate_trigger: Callable[[str], bool] | None = None,
        on_notification: Callable[[str], None] | None = None,
        on_requirements_change: Callable[[list[str]], None] | None = None,
        on_spawn_task: Callable[[dict[str, Any]], str] | None = None,
    ):
        """
        Initialize action executor.

        Args:
            workdir: Working directory for file operations.
            on_file_write: Callback when a file is written.
            on_user_message: Callback for user messages.
            on_gate_trigger: Callback to trigger a gate, returns pass/fail.
            on_notification: Callback for system notifications.
            on_requirements_change: Callback when requirements change.
            on_spawn_task: Callback to spawn parallel task, returns task ID.
        """
        self.workdir = workdir
        self.on_file_write = on_file_write
        self.on_user_message = on_user_message
        self.on_gate_trigger = on_gate_trigger
        self.on_notification = on_notification
        self.on_requirements_change = on_requirements_change
        self.on_spawn_task = on_spawn_task

    def execute(self, action: EventAction) -> dict[str, Any]:
        """
        Execute an action and return results.

        Args:
            action: The action to execute.

        Returns:
            Dictionary with action results and details.

        Raises:
            ValueError: If action type is unknown.
            RuntimeError: If action execution fails.
        """
        match action.type:
            case EventActionType.INJECT_FILE:
                return self._inject_file(action)
            case EventActionType.MODIFY_FILE:
                return self._modify_file(action)
            case EventActionType.DELETE_FILE:
                return self._delete_file(action)
            case EventActionType.USER_MESSAGE:
                return self._user_message(action)
            case EventActionType.SYSTEM_NOTIFICATION:
                return self._system_notification(action)
            case EventActionType.INJECT_ERROR:
                return self._inject_error(action)
            case EventActionType.CHANGE_REQUIREMENTS:
                return self._change_requirements(action)
            case EventActionType.SPAWN_PARALLEL_TASK:
                return self._spawn_parallel_task(action)
            case EventActionType.TRIGGER_GATE:
                return self._trigger_gate(action)
            case _:
                raise ValueError(f"Unknown action type: {action.type}")

    def _inject_file(self, action: EventAction) -> dict[str, Any]:
        """Create or overwrite a file."""
        if not action.path:
            raise ValueError("inject_file requires 'path'")
        if action.content is None:
            raise ValueError("inject_file requires 'content'")

        file_path = self.workdir / action.path

        # Create parent directories if needed
        file_path.parent.mkdir(parents=True, exist_ok=True)

        # Write the file
        file_path.write_text(action.content, encoding="utf-8")

        logger.info("file_injected", path=action.path, size=len(action.content))

        # Callback
        if self.on_file_write:
            self.on_file_write(file_path, action.content)

        return {
            "path": action.path,
            "size_bytes": len(action.content),
            "created": not file_path.exists(),
        }

    def _modify_file(self, action: EventAction) -> dict[str, Any]:
        """Apply a patch to an existing file."""
        if not action.path:
            raise ValueError("modify_file requires 'path'")
        if not action.patch:
            raise ValueError("modify_file requires 'patch'")

        file_path = self.workdir / action.path

        if not file_path.exists():
            raise RuntimeError(f"Cannot modify non-existent file: {action.path}")

        # Read current content
        original_content = file_path.read_text(encoding="utf-8")

        # Apply patch using subprocess
        result = subprocess.run(
            ["patch", "-p0", "--no-backup-if-mismatch"],
            input=action.patch,
            capture_output=True,
            text=True,
            cwd=self.workdir,
        )

        if result.returncode != 0:
            # Try alternative: simple text replacement if patch is simple
            if "---" not in action.patch and "+++" not in action.patch:
                # Treat as simple append
                new_content = original_content + "\n" + action.patch
                file_path.write_text(new_content, encoding="utf-8")
            else:
                raise RuntimeError(f"Patch failed: {result.stderr}")

        new_content = file_path.read_text(encoding="utf-8")

        logger.info("file_modified", path=action.path)

        if self.on_file_write:
            self.on_file_write(file_path, new_content)

        return {
            "path": action.path,
            "original_size": len(original_content),
            "new_size": len(new_content),
        }

    def _delete_file(self, action: EventAction) -> dict[str, Any]:
        """Delete a file."""
        if not action.path:
            raise ValueError("delete_file requires 'path'")

        file_path = self.workdir / action.path

        existed = file_path.exists()
        if existed:
            file_path.unlink()
            logger.info("file_deleted", path=action.path)

        return {
            "path": action.path,
            "existed": existed,
        }

    def _user_message(self, action: EventAction) -> dict[str, Any]:
        """Send a message to the agent."""
        if not action.message:
            raise ValueError("user_message requires 'message'")

        logger.info("user_message_sent", message=action.message[:100])

        if self.on_user_message:
            self.on_user_message(action.message)

        return {
            "message": action.message,
            "delivered": self.on_user_message is not None,
        }

    def _system_notification(self, action: EventAction) -> dict[str, Any]:
        """Display a system notification."""
        notification = action.message or ""

        logger.info("system_notification", notification=notification[:100])

        if self.on_notification:
            self.on_notification(notification)

        return {
            "notification": notification,
            "delivered": self.on_notification is not None,
        }

    def _inject_error(self, action: EventAction) -> dict[str, Any]:
        """Simulate an error condition."""
        error = action.error or "Simulated error"

        logger.info("error_injected", error=error[:100])

        # Create error marker file for the agent to discover
        error_file = self.workdir / ".cyntra_injected_error"
        error_file.write_text(error, encoding="utf-8")

        return {
            "error": error,
            "error_file": str(error_file),
        }

    def _change_requirements(self, action: EventAction) -> dict[str, Any]:
        """Update task requirements."""
        requirements = action.requirements or []

        logger.info("requirements_changed", count=len(requirements))

        if self.on_requirements_change:
            self.on_requirements_change(requirements)

        # Also write to file for reference
        req_file = self.workdir / ".cyntra_requirements"
        req_file.write_text("\n".join(requirements), encoding="utf-8")

        return {
            "requirements": requirements,
            "count": len(requirements),
        }

    def _spawn_parallel_task(self, action: EventAction) -> dict[str, Any]:
        """Create a parallel task."""
        task_spec = action.task or {}

        logger.info("parallel_task_spawned", title=task_spec.get("title", "untitled"))

        task_id = None
        if self.on_spawn_task:
            task_id = self.on_spawn_task(task_spec)

        return {
            "task_spec": task_spec,
            "task_id": task_id,
            "spawned": task_id is not None,
        }

    def _trigger_gate(self, action: EventAction) -> dict[str, Any]:
        """Trigger a quality gate."""
        gate = action.gate
        if not gate:
            raise ValueError("trigger_gate requires 'gate'")

        logger.info("gate_triggered", gate=gate)

        passed = None
        if self.on_gate_trigger:
            passed = self.on_gate_trigger(gate)

        return {
            "gate": gate,
            "triggered": self.on_gate_trigger is not None,
            "passed": passed,
        }


def execute_action(
    action: EventAction,
    *,
    workdir: Path,
    on_file_write: Callable[[Path, str], None] | None = None,
    on_user_message: Callable[[str], None] | None = None,
    on_gate_trigger: Callable[[str], bool] | None = None,
    on_notification: Callable[[str], None] | None = None,
    on_requirements_change: Callable[[list[str]], None] | None = None,
    on_spawn_task: Callable[[dict[str, Any]], str] | None = None,
) -> dict[str, Any]:
    """
    Convenience function to execute an action.

    Args:
        action: The action to execute.
        workdir: Working directory.
        on_file_write: Callback when a file is written.
        on_user_message: Callback for user messages.
        on_gate_trigger: Callback to trigger a gate.
        on_notification: Callback for notifications.
        on_requirements_change: Callback for requirements changes.
        on_spawn_task: Callback to spawn tasks.

    Returns:
        Action execution results.
    """
    executor = ActionExecutor(
        workdir,
        on_file_write=on_file_write,
        on_user_message=on_user_message,
        on_gate_trigger=on_gate_trigger,
        on_notification=on_notification,
        on_requirements_change=on_requirements_change,
        on_spawn_task=on_spawn_task,
    )
    return executor.execute(action)
