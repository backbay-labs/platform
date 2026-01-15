"""
Event Engine for CyntraBench.

Handles dynamic events during scenario execution including:
- Time-based triggers (after delay)
- Condition-based triggers (when expression evaluates true)
- Agent action triggers (when agent uses specific tool)
- File change triggers (when file is modified)
- Gate result triggers (when validation passes/fails)
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.eval.bench.schema import (
    EventAction,
    EventActionType,
    EventTrigger,
    EventTriggerType,
    ScenarioEvent,
    parse_iso_duration,
)

logger = structlog.get_logger()


class EventState(str, Enum):
    """State of an event in the engine."""

    PENDING = "pending"
    READY = "ready"
    FIRED = "fired"
    SKIPPED = "skipped"
    FAILED = "failed"


@dataclass
class EventInstance:
    """Runtime instance of a scenario event."""

    event: ScenarioEvent
    state: EventState = EventState.PENDING
    ready_at: datetime | None = None
    fired_at: datetime | None = None
    retries: int = 0
    error: str | None = None
    result: dict[str, Any] | None = None


@dataclass
class EventContext:
    """Context available for event evaluation and actions."""

    workdir: Path
    scenario_id: str
    start_time: datetime
    simulation_time: timedelta = field(default_factory=lambda: timedelta(0))
    variables: dict[str, Any] = field(default_factory=dict)
    files_changed: set[str] = field(default_factory=set)
    agent_actions: list[dict[str, Any]] = field(default_factory=list)
    gate_results: dict[str, bool] = field(default_factory=dict)


class EventEngine:
    """
    Manages and triggers dynamic events during scenario execution.

    The engine maintains a queue of events and checks triggers
    on each tick. When an event fires, it executes the associated
    action and updates the context.
    """

    def __init__(self, events: list[ScenarioEvent], context: EventContext):
        """
        Initialize event engine.

        Args:
            events: List of scenario events to manage.
            context: Execution context for evaluation.
        """
        self.context = context
        self.instances: dict[str, EventInstance] = {}
        self.fired_events: list[str] = []
        self.action_handlers: dict[EventActionType, Callable] = {}

        # Create instances for all events
        for event in events:
            self.instances[event.id] = EventInstance(event=event)

        # Register default action handlers
        self._register_default_handlers()

    def _register_default_handlers(self) -> None:
        """Register default action handlers."""
        self.action_handlers = {
            EventActionType.INJECT_FILE: self._handle_inject_file,
            EventActionType.MODIFY_FILE: self._handle_modify_file,
            EventActionType.DELETE_FILE: self._handle_delete_file,
            EventActionType.USER_MESSAGE: self._handle_user_message,
            EventActionType.SYSTEM_NOTIFICATION: self._handle_system_notification,
            EventActionType.INJECT_ERROR: self._handle_inject_error,
            EventActionType.CHANGE_REQUIREMENTS: self._handle_change_requirements,
            EventActionType.TRIGGER_GATE: self._handle_trigger_gate,
        }

    def register_handler(
        self,
        action_type: EventActionType,
        handler: Callable[[EventAction, EventContext], dict[str, Any]],
    ) -> None:
        """Register a custom action handler."""
        self.action_handlers[action_type] = handler

    def tick(self, time_advance: timedelta | None = None) -> list[EventInstance]:
        """
        Process one tick of the event engine.

        Args:
            time_advance: Optional simulation time to advance.

        Returns:
            List of events that fired during this tick.
        """
        if time_advance:
            self.context.simulation_time += time_advance

        fired = []

        for event_id, instance in self.instances.items():
            if instance.state in (EventState.FIRED, EventState.SKIPPED, EventState.FAILED):
                continue

            # Check if event should be skipped
            if self._should_skip(instance):
                instance.state = EventState.SKIPPED
                continue

            # Check if event is ready
            if self._check_trigger(instance):
                instance.state = EventState.READY
                instance.ready_at = datetime.now()

            # Fire ready events
            if instance.state == EventState.READY:
                if self._fire_event(instance):
                    fired.append(instance)
                    self.fired_events.append(event_id)

        return fired

    def _should_skip(self, instance: EventInstance) -> bool:
        """Check if event should be skipped based on conditions."""
        event = instance.event

        # Check skip_if condition
        if event.skip_if:
            try:
                if self._evaluate_condition(event.skip_if):
                    return True
            except Exception as e:
                logger.warning("skip_if evaluation failed", event_id=event.id, error=str(e))

        # Check only_if condition
        if event.only_if:
            try:
                if not self._evaluate_condition(event.only_if):
                    return True
            except Exception as e:
                logger.warning("only_if evaluation failed", event_id=event.id, error=str(e))

        # Check dependencies
        for dep_id in event.depends_on:
            dep = self.instances.get(dep_id)
            if not dep or dep.state != EventState.FIRED:
                return False  # Not ready yet, don't skip

        return False

    def _check_trigger(self, instance: EventInstance) -> bool:
        """Check if event trigger conditions are met."""
        event = instance.event
        trigger = event.trigger

        # Check dependencies first
        for dep_id in event.depends_on:
            dep = self.instances.get(dep_id)
            if not dep or dep.state != EventState.FIRED:
                return False

        if trigger.type == EventTriggerType.TIME:
            return self._check_time_trigger(trigger)

        elif trigger.type == EventTriggerType.CONDITION:
            return self._check_condition_trigger(trigger)

        elif trigger.type == EventTriggerType.AGENT_ACTION:
            return self._check_agent_action_trigger(trigger)

        elif trigger.type == EventTriggerType.FILE_CHANGE:
            return self._check_file_change_trigger(trigger)

        elif trigger.type == EventTriggerType.GATE_RESULT:
            return self._check_gate_result_trigger(trigger)

        return False

    def _check_time_trigger(self, trigger: EventTrigger) -> bool:
        """Check if time-based trigger is ready."""
        if not trigger.delay:
            return True  # No delay = immediate

        delay = parse_iso_duration(trigger.delay)
        return self.context.simulation_time >= delay

    def _check_condition_trigger(self, trigger: EventTrigger) -> bool:
        """Check if condition-based trigger is ready."""
        if not trigger.condition:
            return False

        try:
            return self._evaluate_condition(trigger.condition)
        except Exception as e:
            logger.warning("condition evaluation failed", error=str(e))
            return False

    def _check_agent_action_trigger(self, trigger: EventTrigger) -> bool:
        """Check if agent action trigger is ready."""
        if not trigger.action:
            return False

        pattern = trigger.action
        for action in self.context.agent_actions:
            tool_name = action.get("tool", "")
            if re.match(pattern, tool_name):
                return True

        return False

    def _check_file_change_trigger(self, trigger: EventTrigger) -> bool:
        """Check if file change trigger is ready."""
        if not trigger.path:
            return False

        # Check if file matches pattern
        pattern = trigger.path
        for changed_file in self.context.files_changed:
            if re.match(pattern, changed_file):
                return True

        return False

    def _check_gate_result_trigger(self, trigger: EventTrigger) -> bool:
        """Check if gate result trigger is ready."""
        if not trigger.gate:
            return False

        gate_name = trigger.gate
        expected_result = trigger.result == "pass"

        if gate_name in self.context.gate_results:
            return self.context.gate_results[gate_name] == expected_result

        return False

    def _evaluate_condition(self, condition: str) -> bool:
        """
        Evaluate a condition expression.

        Available variables:
        - files_changed: set of changed file paths
        - agent_actions: list of agent actions
        - gate_results: dict of gate name -> pass/fail
        - variables: custom scenario variables
        - simulation_time: current simulation time in seconds
        """
        # Build evaluation context
        eval_context = {
            "files_changed": self.context.files_changed,
            "agent_actions": self.context.agent_actions,
            "gate_results": self.context.gate_results,
            "variables": self.context.variables,
            "simulation_time": self.context.simulation_time.total_seconds(),
            # Safe builtins
            "len": len,
            "any": any,
            "all": all,
            "True": True,
            "False": False,
        }

        # Evaluate in restricted context
        return bool(eval(condition, {"__builtins__": {}}, eval_context))

    def _fire_event(self, instance: EventInstance) -> bool:
        """
        Fire an event and execute its action.

        Returns True if event fired successfully.
        """
        event = instance.event
        action = event.action

        try:
            handler = self.action_handlers.get(action.type)
            if not handler:
                raise ValueError(f"No handler for action type: {action.type}")

            result = handler(action, self.context)
            instance.result = result
            instance.state = EventState.FIRED
            instance.fired_at = datetime.now()

            logger.info(
                "event_fired",
                event_id=event.id,
                action_type=action.type.value,
            )
            return True

        except Exception as e:
            instance.retries += 1
            instance.error = str(e)

            if event.retry_on_failure and instance.retries <= event.max_retries:
                instance.state = EventState.PENDING
                logger.warning(
                    "event_retry",
                    event_id=event.id,
                    retry=instance.retries,
                    error=str(e),
                )
                return False
            else:
                instance.state = EventState.FAILED
                logger.error(
                    "event_failed",
                    event_id=event.id,
                    error=str(e),
                )
                return False

    # Action Handlers

    def _handle_inject_file(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Inject a new file into the workspace."""
        if not action.path or action.content is None:
            raise ValueError("inject_file requires path and content")

        file_path = context.workdir / action.path
        file_path.parent.mkdir(parents=True, exist_ok=True)
        file_path.write_text(action.content)

        context.files_changed.add(action.path)

        return {"path": str(file_path), "size": len(action.content)}

    def _handle_modify_file(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Modify an existing file with a patch."""
        if not action.path:
            raise ValueError("modify_file requires path")

        file_path = context.workdir / action.path

        if not file_path.exists():
            raise FileNotFoundError(f"File not found: {action.path}")

        if action.patch:
            # Apply unified diff patch
            original = file_path.read_text()
            modified = self._apply_patch(original, action.patch)
            file_path.write_text(modified)
        elif action.content is not None:
            # Replace content entirely
            file_path.write_text(action.content)
        else:
            raise ValueError("modify_file requires patch or content")

        context.files_changed.add(action.path)

        return {"path": str(file_path), "modified": True}

    def _handle_delete_file(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Delete a file from the workspace."""
        if not action.path:
            raise ValueError("delete_file requires path")

        file_path = context.workdir / action.path

        if file_path.exists():
            file_path.unlink()
            context.files_changed.add(action.path)
            return {"path": str(file_path), "deleted": True}

        return {"path": str(file_path), "deleted": False}

    def _handle_user_message(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Queue a user message to be sent to the agent."""
        if not action.message:
            raise ValueError("user_message requires message")

        # Store in context for executor to handle
        if "pending_messages" not in context.variables:
            context.variables["pending_messages"] = []

        context.variables["pending_messages"].append({
            "type": "user",
            "content": action.message,
            "timestamp": datetime.now().isoformat(),
        })

        return {"message_queued": True, "content_preview": action.message[:100]}

    def _handle_system_notification(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Queue a system notification."""
        if not action.message:
            raise ValueError("system_notification requires message")

        if "pending_messages" not in context.variables:
            context.variables["pending_messages"] = []

        context.variables["pending_messages"].append({
            "type": "system",
            "content": action.message,
            "timestamp": datetime.now().isoformat(),
        })

        return {"notification_queued": True}

    def _handle_inject_error(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Inject an error into the scenario."""
        error_msg = action.error or "Injected error"

        context.variables["injected_error"] = {
            "message": error_msg,
            "timestamp": datetime.now().isoformat(),
        }

        return {"error_injected": error_msg}

    def _handle_change_requirements(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Change scenario requirements mid-execution."""
        if not action.requirements:
            raise ValueError("change_requirements requires requirements list")

        if "requirements_changes" not in context.variables:
            context.variables["requirements_changes"] = []

        context.variables["requirements_changes"].append({
            "new_requirements": action.requirements,
            "timestamp": datetime.now().isoformat(),
        })

        return {"requirements_changed": len(action.requirements)}

    def _handle_trigger_gate(
        self,
        action: EventAction,
        context: EventContext,
    ) -> dict[str, Any]:
        """Trigger a quality gate to run."""
        if not action.gate:
            raise ValueError("trigger_gate requires gate name")

        if "pending_gates" not in context.variables:
            context.variables["pending_gates"] = []

        context.variables["pending_gates"].append(action.gate)

        return {"gate_triggered": action.gate}

    def _apply_patch(self, original: str, patch: str) -> str:
        """Apply a unified diff patch to content."""
        # Simple line-based patch application
        # For production, use a proper diff library
        lines = original.splitlines(keepends=True)
        result = []
        patch_lines = patch.splitlines()

        line_idx = 0
        patch_idx = 0

        while patch_idx < len(patch_lines):
            patch_line = patch_lines[patch_idx]

            if patch_line.startswith("@@"):
                # Parse hunk header
                match = re.match(r"@@ -(\d+),?\d* \+(\d+),?\d* @@", patch_line)
                if match:
                    old_start = int(match.group(1)) - 1

                    # Copy lines before this hunk
                    while line_idx < old_start and line_idx < len(lines):
                        result.append(lines[line_idx])
                        line_idx += 1

                patch_idx += 1
                continue

            if patch_line.startswith("-"):
                # Remove line
                line_idx += 1
            elif patch_line.startswith("+"):
                # Add line
                result.append(patch_line[1:] + "\n")
            elif patch_line.startswith(" "):
                # Context line
                if line_idx < len(lines):
                    result.append(lines[line_idx])
                    line_idx += 1

            patch_idx += 1

        # Copy remaining lines
        while line_idx < len(lines):
            result.append(lines[line_idx])
            line_idx += 1

        return "".join(result)

    # Public API

    def record_agent_action(self, tool: str, args: dict[str, Any]) -> None:
        """Record an agent action for trigger evaluation."""
        self.context.agent_actions.append({
            "tool": tool,
            "args": args,
            "timestamp": datetime.now().isoformat(),
        })

    def record_file_change(self, path: str) -> None:
        """Record a file change for trigger evaluation."""
        self.context.files_changed.add(path)

    def record_gate_result(self, gate: str, passed: bool) -> None:
        """Record a gate result for trigger evaluation."""
        self.context.gate_results[gate] = passed

    def set_variable(self, name: str, value: Any) -> None:
        """Set a context variable."""
        self.context.variables[name] = value

    def get_variable(self, name: str, default: Any = None) -> Any:
        """Get a context variable."""
        return self.context.variables.get(name, default)

    def get_pending_messages(self) -> list[dict[str, Any]]:
        """Get and clear pending messages."""
        messages = self.context.variables.pop("pending_messages", [])
        return messages

    def get_pending_gates(self) -> list[str]:
        """Get and clear pending gates to run."""
        gates = self.context.variables.pop("pending_gates", [])
        return gates

    def get_status(self) -> dict[str, Any]:
        """Get current engine status."""
        return {
            "total_events": len(self.instances),
            "pending": sum(1 for i in self.instances.values() if i.state == EventState.PENDING),
            "ready": sum(1 for i in self.instances.values() if i.state == EventState.READY),
            "fired": sum(1 for i in self.instances.values() if i.state == EventState.FIRED),
            "skipped": sum(1 for i in self.instances.values() if i.state == EventState.SKIPPED),
            "failed": sum(1 for i in self.instances.values() if i.state == EventState.FAILED),
            "simulation_time_seconds": self.context.simulation_time.total_seconds(),
            "fired_events": self.fired_events,
        }

    def is_complete(self) -> bool:
        """Check if all events have been processed."""
        for instance in self.instances.values():
            if instance.state in (EventState.PENDING, EventState.READY):
                return False
        return True
