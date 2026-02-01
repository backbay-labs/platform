"""Repair router - decides how to handle gate failures."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import structlog

logger = structlog.get_logger()


class RepairAction(Enum):
    """Types of repair actions."""

    AUTO_REPAIR = "auto_repair"  # Run Blender repair script
    AGENT_REPAIR = "agent_repair"  # Spawn workcell for LLM repair
    REGENERATE = "regenerate"  # Re-run mesh generation
    SKIP = "skip"  # Skip repair (for non-critical issues)
    ESCALATE = "escalate"  # Escalate to human review


@dataclass
class RepairDecision:
    """Decision for how to handle a failure."""

    action: RepairAction
    fail_code: str
    repair_script: str | None = None
    repair_instructions: str | None = None
    priority: int = 1
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class RepairHistory:
    """Track repair attempts for a mesh."""

    mesh_path: Path
    attempts: list[dict[str, Any]] = field(default_factory=list)
    max_attempts: int = 3

    def add_attempt(
        self,
        fail_code: str,
        action: RepairAction,
        success: bool,
        details: dict[str, Any] | None = None,
    ) -> None:
        """Record a repair attempt."""
        self.attempts.append({
            "fail_code": fail_code,
            "action": action.value,
            "success": success,
            "details": details or {},
            "attempt_number": len(self.attempts) + 1,
        })

    @property
    def attempt_count(self) -> int:
        """Number of repair attempts made."""
        return len(self.attempts)

    @property
    def exhausted(self) -> bool:
        """Check if max attempts reached."""
        return self.attempt_count >= self.max_attempts

    def attempts_for_code(self, fail_code: str) -> int:
        """Count attempts for a specific fail code."""
        return sum(1 for a in self.attempts if a["fail_code"] == fail_code)


class RepairRouter:
    """
    Routes gate failures to appropriate repair actions.

    The router decides between:
    - Auto-repair: Run a Blender script to fix the issue
    - Agent repair: Spawn a workcell for LLM-driven repair
    - Regenerate: Re-run mesh generation with different params
    - Skip: Ignore non-critical issues
    - Escalate: Require human intervention
    """

    # Default repair scripts for common issues
    DEFAULT_REPAIR_SCRIPTS = {
        "MESH_NOT_WATERTIGHT": "fab/blender/repairs/make_watertight.py",
        "MESH_HAS_HOLES": "fab/blender/repairs/make_watertight.py",
        "MISSING_UVS": "fab/blender/repairs/auto_uv.py",
        "MESH_DEGENERATE_FACES": "fab/blender/repairs/remove_degenerates.py",
        "MESH_INCONSISTENT_NORMALS": "fab/blender/repairs/fix_normals.py",
    }

    # Codes that should trigger regeneration instead of repair
    REGENERATE_CODES = {
        "ALIGNMENT_MISMATCH",
        "GENERATION_FAILED",
        "MESH_EMPTY",
    }

    # Codes that can be skipped (non-critical)
    SKIP_CODES: set[str] = set()  # None by default, all issues are critical

    def __init__(
        self,
        auto_repair_codes: list[str] | None = None,
        agent_repair_codes: list[str] | None = None,
        repair_scripts: dict[str, str] | None = None,
        max_attempts: int = 3,
    ) -> None:
        """
        Initialize repair router.

        Args:
            auto_repair_codes: Fail codes to handle with auto-repair
            agent_repair_codes: Fail codes to handle with agent repair
            repair_scripts: Custom mapping of fail_code -> repair script path
            max_attempts: Max repair attempts before escalation
        """
        self.auto_repair_codes = set(auto_repair_codes or [
            "MESH_NOT_WATERTIGHT",
            "MESH_HAS_HOLES",
            "MISSING_UVS",
            "MESH_DEGENERATE_FACES",
            "MESH_INCONSISTENT_NORMALS",
        ])
        self.agent_repair_codes = set(agent_repair_codes or [
            "TOPOLOGY_ISSUES",
            "COMPLEX_GEOMETRY_ERROR",
        ])
        self.repair_scripts = {
            **self.DEFAULT_REPAIR_SCRIPTS,
            **(repair_scripts or {}),
        }
        self.max_attempts = max_attempts

    def route(
        self,
        fail_codes: list[str],
        history: RepairHistory | None = None,
    ) -> list[RepairDecision]:
        """
        Route failures to repair actions.

        Args:
            fail_codes: List of fail codes from gate verdict
            history: Optional repair history for this mesh

        Returns:
            List of RepairDecision objects, sorted by priority
        """
        history = history or RepairHistory(mesh_path=Path("."), max_attempts=self.max_attempts)

        decisions = []

        for fail_code in fail_codes:
            # Check if we've exhausted attempts for this code
            if history.attempts_for_code(fail_code) >= self.max_attempts:
                decisions.append(RepairDecision(
                    action=RepairAction.ESCALATE,
                    fail_code=fail_code,
                    priority=0,  # Highest priority
                    metadata={"reason": "max_attempts_exceeded"},
                ))
                continue

            # Determine action
            decision = self._decide_action(fail_code)
            decisions.append(decision)

        # Sort by priority (lower = higher priority)
        decisions.sort(key=lambda d: d.priority)

        logger.info(
            "Repair routing complete",
            fail_codes=fail_codes,
            decisions=[
                {"fail_code": d.fail_code, "action": d.action.value}
                for d in decisions
            ],
        )

        return decisions

    def _decide_action(self, fail_code: str) -> RepairDecision:
        """Decide repair action for a single fail code."""
        # Skip codes
        if fail_code in self.SKIP_CODES:
            return RepairDecision(
                action=RepairAction.SKIP,
                fail_code=fail_code,
                priority=10,
            )

        # Regenerate codes
        if fail_code in self.REGENERATE_CODES:
            return RepairDecision(
                action=RepairAction.REGENERATE,
                fail_code=fail_code,
                priority=1,
                metadata={"reason": "regeneration_required"},
            )

        # Auto-repair codes
        if fail_code in self.auto_repair_codes:
            repair_script = self.repair_scripts.get(fail_code)
            return RepairDecision(
                action=RepairAction.AUTO_REPAIR,
                fail_code=fail_code,
                repair_script=repair_script,
                priority=2,
            )

        # Agent repair codes
        if fail_code in self.agent_repair_codes:
            return RepairDecision(
                action=RepairAction.AGENT_REPAIR,
                fail_code=fail_code,
                priority=3,
                repair_instructions=self._get_repair_instructions(fail_code),
            )

        # Unknown code - try auto-repair if we have a script, otherwise escalate
        repair_script = self.repair_scripts.get(fail_code)
        if repair_script:
            return RepairDecision(
                action=RepairAction.AUTO_REPAIR,
                fail_code=fail_code,
                repair_script=repair_script,
                priority=2,
            )

        # Default to escalation
        return RepairDecision(
            action=RepairAction.ESCALATE,
            fail_code=fail_code,
            priority=0,
            metadata={"reason": "unknown_fail_code"},
        )

    def _get_repair_instructions(self, fail_code: str) -> str:
        """Get repair instructions for agent-driven repair."""
        instructions = {
            "TOPOLOGY_ISSUES": """
The mesh has topology issues that require manual intervention.
Please analyze the mesh and fix:
- Self-intersecting geometry
- Complex non-manifold regions
- Topology that prevents proper UV unwrapping

Use Blender's mesh analysis tools to identify problem areas.
""",
            "COMPLEX_GEOMETRY_ERROR": """
The mesh has complex geometry errors.
Please review and fix:
- Overly dense mesh regions
- Disconnected components that should be merged
- Geometry that doesn't match the reference image

Consider simplifying or rebuilding problematic sections.
""",
        }
        return instructions.get(fail_code, f"Please fix the issue: {fail_code}")

    @classmethod
    def from_gate_config(cls, gate_config: dict[str, Any]) -> RepairRouter:
        """Create router from gate configuration."""
        repair_config = gate_config.get("repair", {})
        return cls(
            auto_repair_codes=repair_config.get("auto_repair_codes"),
            agent_repair_codes=repair_config.get("agent_repair_codes"),
            repair_scripts=repair_config.get("repair_scripts"),
            max_attempts=repair_config.get("max_attempts", 3),
        )
