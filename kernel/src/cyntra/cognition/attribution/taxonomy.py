"""
Mechanism Tag Taxonomy - Controlled vocabulary for causal attribution.

Defines ~30 mechanism tags organized in a parent-child hierarchy.
Each tag represents a transferable principle that explains *why*
a run succeeded or failed, not just *what* happened.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class MechanismTag:
    """A single mechanism tag in the taxonomy."""

    id: str
    parent_id: str | None
    name: str
    description: str
    examples: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    def to_db_row(self) -> tuple[str, str | None, str, str]:
        return (self.id, self.parent_id, self.name, self.description)


class MechanismTaxonomy:
    """
    Hierarchical taxonomy of mechanism tags.

    Each tag is a transferable principle that captures *why* an outcome
    occurred. Tags are organized as parent categories with specific
    child mechanisms.
    """

    def __init__(self) -> None:
        self._tags: dict[str, MechanismTag] = {}
        self._build_default_taxonomy()

    def _build_default_taxonomy(self) -> None:
        """Populate the default ~30 tags."""
        tags = [
            # ── VERIFICATION ─────────────────────────────────────
            MechanismTag(
                id="VERIFICATION",
                parent_id=None,
                name="Verification",
                description="Mechanisms related to checking correctness before/after changes.",
            ),
            MechanismTag(
                id="VERIFICATION/INCREMENTAL_VERIFY",
                parent_id="VERIFICATION",
                name="Incremental Verify",
                description="Running tests or checks after each small change rather than batching.",
                examples=["Run pytest after editing a single function"],
            ),
            MechanismTag(
                id="VERIFICATION/READ_BEFORE_EDIT",
                parent_id="VERIFICATION",
                name="Read Before Edit",
                description="Reading a file's contents before modifying it.",
                examples=["Read tool call preceding Edit tool call on same file"],
            ),
            MechanismTag(
                id="VERIFICATION/GATE_EARLY",
                parent_id="VERIFICATION",
                name="Gate Early",
                description="Running quality gates early in the process to catch issues sooner.",
                examples=["Lint check after first file edit, not after all edits"],
            ),
            MechanismTag(
                id="VERIFICATION/MISSING_VERIFICATION",
                parent_id="VERIFICATION",
                name="Missing Verification",
                description="Failing to verify changes before proceeding.",
                examples=["Edit without subsequent test run"],
            ),
            # ── SCOPE_CONTROL ────────────────────────────────────
            MechanismTag(
                id="SCOPE_CONTROL",
                parent_id=None,
                name="Scope Control",
                description="Mechanisms related to managing the breadth and depth of changes.",
            ),
            MechanismTag(
                id="SCOPE_CONTROL/UNDERSTAND_BEFORE_IMPLEMENT",
                parent_id="SCOPE_CONTROL",
                name="Understand Before Implement",
                description="Reading and analyzing code before making changes.",
                examples=["Multiple Grep/Read calls before first Edit"],
            ),
            MechanismTag(
                id="SCOPE_CONTROL/MINIMAL_DIFF",
                parent_id="SCOPE_CONTROL",
                name="Minimal Diff",
                description="Making the smallest change that solves the problem.",
                examples=["Changing 1 file instead of 5 for a bug fix"],
            ),
            MechanismTag(
                id="SCOPE_CONTROL/SCOPE_CREEP",
                parent_id="SCOPE_CONTROL",
                name="Scope Creep",
                description="Making changes beyond what was requested.",
                examples=["Refactoring unrelated code while fixing a bug"],
            ),
            MechanismTag(
                id="SCOPE_CONTROL/OVER_ENGINEERING",
                parent_id="SCOPE_CONTROL",
                name="Over-Engineering",
                description="Adding unnecessary abstractions or complexity.",
                examples=["Creating helper utilities for one-time operations"],
            ),
            # ── TOOL_STRATEGY ────────────────────────────────────
            MechanismTag(
                id="TOOL_STRATEGY",
                parent_id=None,
                name="Tool Strategy",
                description="Mechanisms related to tool selection and sequencing.",
            ),
            MechanismTag(
                id="TOOL_STRATEGY/SEARCH_BEFORE_EDIT",
                parent_id="TOOL_STRATEGY",
                name="Search Before Edit",
                description="Using search tools (Grep/Glob) to locate code before editing.",
                examples=["Grep for function name before editing its file"],
            ),
            MechanismTag(
                id="TOOL_STRATEGY/BATCH_OPERATIONS",
                parent_id="TOOL_STRATEGY",
                name="Batch Operations",
                description="Combining multiple independent operations for efficiency.",
                examples=["Parallel Read calls for independent files"],
            ),
            MechanismTag(
                id="TOOL_STRATEGY/WRONG_TOOL",
                parent_id="TOOL_STRATEGY",
                name="Wrong Tool",
                description="Using an inappropriate tool for the task.",
                examples=["Using Bash cat instead of Read tool"],
            ),
            MechanismTag(
                id="TOOL_STRATEGY/REPEATED_TOOL_FAILURE",
                parent_id="TOOL_STRATEGY",
                name="Repeated Tool Failure",
                description="Retrying the same failing tool call without adjusting.",
                examples=["Same Edit call failing 3+ times on unique string match"],
            ),
            # ── ERROR_HANDLING ───────────────────────────────────
            MechanismTag(
                id="ERROR_HANDLING",
                parent_id=None,
                name="Error Handling",
                description="Mechanisms related to responding to errors and failures.",
            ),
            MechanismTag(
                id="ERROR_HANDLING/ERROR_DIAGNOSIS",
                parent_id="ERROR_HANDLING",
                name="Error Diagnosis",
                description="Correctly identifying the root cause of an error.",
                examples=["Reading traceback, then navigating to the right file"],
            ),
            MechanismTag(
                id="ERROR_HANDLING/SHALLOW_FIX",
                parent_id="ERROR_HANDLING",
                name="Shallow Fix",
                description="Fixing symptoms rather than root causes.",
                examples=["Suppressing an exception instead of fixing the bug"],
            ),
            MechanismTag(
                id="ERROR_HANDLING/CASCADE_FAILURE",
                parent_id="ERROR_HANDLING",
                name="Cascade Failure",
                description="One error leading to a chain of subsequent errors.",
                examples=["Import error causing all downstream tests to fail"],
            ),
            MechanismTag(
                id="ERROR_HANDLING/RECOVERY_SUCCESS",
                parent_id="ERROR_HANDLING",
                name="Recovery Success",
                description="Successfully recovering from an error mid-run.",
                examples=["Failed edit, then re-read file, then successful edit"],
            ),
            # ── PLANNING ─────────────────────────────────────────
            MechanismTag(
                id="PLANNING",
                parent_id=None,
                name="Planning",
                description="Mechanisms related to task decomposition and strategy.",
            ),
            MechanismTag(
                id="PLANNING/DEPENDENCY_ORDERING",
                parent_id="PLANNING",
                name="Dependency Ordering",
                description="Handling dependencies in the correct order.",
                examples=["Creating base class before subclass"],
            ),
            MechanismTag(
                id="PLANNING/ITERATIVE_REFINEMENT",
                parent_id="PLANNING",
                name="Iterative Refinement",
                description="Building up a solution through successive improvements.",
                examples=["Write skeleton, test, flesh out, test again"],
            ),
            MechanismTag(
                id="PLANNING/WRONG_ENTRY_POINT",
                parent_id="PLANNING",
                name="Wrong Entry Point",
                description="Starting work in the wrong file or module.",
                examples=["Editing a test file when the source file needed changing"],
            ),
            # ── CONTEXT_MANAGEMENT ───────────────────────────────
            MechanismTag(
                id="CONTEXT_MANAGEMENT",
                parent_id=None,
                name="Context Management",
                description="Mechanisms related to gathering and maintaining context.",
            ),
            MechanismTag(
                id="CONTEXT_MANAGEMENT/SUFFICIENT_CONTEXT",
                parent_id="CONTEXT_MANAGEMENT",
                name="Sufficient Context",
                description="Gathering enough context before making decisions.",
                examples=["Reading 3+ related files before making architectural change"],
            ),
            MechanismTag(
                id="CONTEXT_MANAGEMENT/STALE_CONTEXT",
                parent_id="CONTEXT_MANAGEMENT",
                name="Stale Context",
                description="Acting on outdated information about file state.",
                examples=["Editing based on file contents that were already changed"],
            ),
            MechanismTag(
                id="CONTEXT_MANAGEMENT/CONTEXT_LOSS",
                parent_id="CONTEXT_MANAGEMENT",
                name="Context Loss",
                description="Losing track of earlier findings or decisions.",
                examples=["Re-reading a file that was already read and analyzed"],
            ),
            # ── GATE_INTERACTION ─────────────────────────────────
            MechanismTag(
                id="GATE_INTERACTION",
                parent_id=None,
                name="Gate Interaction",
                description="Mechanisms related to quality gate outcomes.",
            ),
            MechanismTag(
                id="GATE_INTERACTION/LINT_DISCIPLINE",
                parent_id="GATE_INTERACTION",
                name="Lint Discipline",
                description="Producing code that passes lint on first attempt.",
                examples=["Clean ruff check after edits"],
            ),
            MechanismTag(
                id="GATE_INTERACTION/TYPE_AWARENESS",
                parent_id="GATE_INTERACTION",
                name="Type Awareness",
                description="Writing type-correct code that passes mypy.",
                examples=["Correct type annotations on new functions"],
            ),
            MechanismTag(
                id="GATE_INTERACTION/TEST_REGRESSION",
                parent_id="GATE_INTERACTION",
                name="Test Regression",
                description="Changes that break existing tests.",
                examples=["Modifying function signature without updating callers"],
            ),
        ]

        for tag in tags:
            self._tags[tag.id] = tag

    @property
    def tags(self) -> dict[str, MechanismTag]:
        return dict(self._tags)

    def get(self, tag_id: str) -> MechanismTag | None:
        return self._tags.get(tag_id)

    def children_of(self, parent_id: str) -> list[MechanismTag]:
        return [t for t in self._tags.values() if t.parent_id == parent_id]

    def root_categories(self) -> list[MechanismTag]:
        return [t for t in self._tags.values() if t.parent_id is None]

    def leaf_tags(self) -> list[MechanismTag]:
        parent_ids = {t.parent_id for t in self._tags.values() if t.parent_id}
        return [t for t in self._tags.values() if t.id not in parent_ids]

    def all_tag_ids(self) -> set[str]:
        return set(self._tags.keys())

    def validate_tag_ids(self, tag_ids: list[str]) -> list[str]:
        """Return only tag IDs that exist in the taxonomy."""
        valid = self.all_tag_ids()
        return [tid for tid in tag_ids if tid in valid]

    def to_db_rows(self) -> list[tuple[str, str | None, str, str]]:
        """Return all tags as database-ready tuples."""
        return [tag.to_db_row() for tag in self._tags.values()]

    def to_dict(self) -> dict[str, Any]:
        return {tid: tag.to_dict() for tid, tag in self._tags.items()}

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), indent=2)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> MechanismTaxonomy:
        taxonomy = cls.__new__(cls)
        taxonomy._tags = {}
        for tid, tdata in data.items():
            taxonomy._tags[tid] = MechanismTag(**tdata)
        return taxonomy
