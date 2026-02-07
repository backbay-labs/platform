"""
Attribution Extractor - Deterministic pattern matcher on run telemetry.

For each run outcome, produces:
- Proximal cause: what directly triggered the outcome
- Structural cause: what strategic decision led there
- Mechanism tag(s): transferable principle(s) from the taxonomy
- Confidence score

Uses deterministic heuristics for common patterns. Flags ambiguous
cases for LLM attribution without implementing the LLM call.
"""

from __future__ import annotations

import logging
from dataclasses import asdict, dataclass, field
from typing import Any

from cyntra.cognition.attribution.taxonomy import MechanismTaxonomy

logger = logging.getLogger(__name__)


@dataclass
class Attribution:
    """A single causal attribution for a run outcome."""

    run_id: str
    issue_id: str | None
    outcome: str  # "success" or "failure"
    proximal_cause: str | None
    structural_cause: str | None
    mechanism_tags: list[str]
    confidence: float
    evidence: dict[str, Any] = field(default_factory=dict)
    needs_llm_review: bool = False

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# ── Heuristic rules ──────────────────────────────────────────────────────────
# Each rule is a function: (run_summary, taxonomy) -> list[Attribution] | None
# Rules return None if they don't match.


def _check_edit_without_read(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Detect Edit tool calls not preceded by Read on the same file."""
    tool_calls = run.get("tool_calls", [])
    seq = run.get("tool_sequence", [])
    if not seq:
        return []

    results = []
    read_files: set[str] = set()

    for i, call in enumerate(tool_calls):
        name = call.get("name", "") if isinstance(call, dict) else ""
        if name == "Read":
            # Track which files have been read (heuristic: look at args)
            read_files.add(str(i))  # Approximate: we don't have file args
        elif name == "Edit" and i > 0:
            # Check if any Read preceded this Edit
            preceding_reads = [
                s for s in seq[:i] if s == "Read"
            ]
            if not preceding_reads:
                results.append(
                    Attribution(
                        run_id=run.get("run_id", ""),
                        issue_id=run.get("issue_id"),
                        outcome=run.get("outcome", "unknown"),
                        proximal_cause="Edit tool used without prior Read",
                        structural_cause="Missing file inspection before modification",
                        mechanism_tags=["VERIFICATION/READ_BEFORE_EDIT"],
                        confidence=0.9,
                        evidence={"edit_index": i, "preceding_tools": seq[:i]},
                    )
                )
                break  # One attribution per pattern per run

    return results


def _check_search_before_edit(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Detect Edit without prior Grep/Glob search."""
    seq = run.get("tool_sequence", [])
    if not seq:
        return []

    search_tools = {"Grep", "Glob", "Search"}
    first_edit_idx = None
    has_search_before = False

    for i, tool in enumerate(seq):
        if tool in search_tools:
            has_search_before = True
        if tool == "Edit" and first_edit_idx is None:
            first_edit_idx = i
            break

    if first_edit_idx is not None and not has_search_before:
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=run.get("outcome", "unknown"),
                proximal_cause="First Edit without prior search",
                structural_cause="Editing without locating correct code first",
                mechanism_tags=["TOOL_STRATEGY/SEARCH_BEFORE_EDIT"],
                confidence=0.7,
                evidence={"first_edit_index": first_edit_idx},
            )
        ]
    return []


def _check_repeated_tool_failure(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Detect 3+ consecutive failures of the same tool."""
    tool_calls = run.get("tool_calls", [])
    if len(tool_calls) < 3:
        return []

    consecutive = 1
    prev_name = None
    max_streak = 0
    streak_tool = None

    for call in tool_calls:
        if isinstance(call, dict):
            name = call.get("name", "")
            success = call.get("success", True)
            if not success and name == prev_name:
                consecutive += 1
                if consecutive > max_streak:
                    max_streak = consecutive
                    streak_tool = name
            else:
                consecutive = 1 if not (isinstance(call, dict) and not call.get("success", True)) else 1
            prev_name = name if not success else None

    if max_streak >= 3 and streak_tool:
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=run.get("outcome", "unknown"),
                proximal_cause=f"{streak_tool} failed {max_streak} consecutive times",
                structural_cause="Retrying same approach without adjusting strategy",
                mechanism_tags=["TOOL_STRATEGY/REPEATED_TOOL_FAILURE"],
                confidence=0.95,
                evidence={"tool": streak_tool, "streak": max_streak},
            )
        ]
    return []


def _check_understanding_depth(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Check ratio of read/search ops vs edit ops."""
    seq = run.get("tool_sequence", [])
    if not seq:
        return []

    read_ops = {"Read", "Grep", "Glob", "Search"}
    write_ops = {"Edit", "Write", "Bash"}

    reads = sum(1 for s in seq if s in read_ops)
    writes = sum(1 for s in seq if s in write_ops)

    if writes == 0:
        return []

    ratio = reads / writes
    outcome = run.get("outcome", "unknown")

    if ratio >= 2.0 and outcome == "success":
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=outcome,
                proximal_cause=f"High read:write ratio ({ratio:.1f}:1)",
                structural_cause="Thorough understanding before implementation",
                mechanism_tags=["SCOPE_CONTROL/UNDERSTAND_BEFORE_IMPLEMENT"],
                confidence=0.6,
                evidence={"reads": reads, "writes": writes, "ratio": round(ratio, 2)},
            )
        ]

    if ratio < 0.5 and outcome == "failure":
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=outcome,
                proximal_cause=f"Low read:write ratio ({ratio:.1f}:1)",
                structural_cause="Insufficient context gathering before changes",
                mechanism_tags=["CONTEXT_MANAGEMENT/SUFFICIENT_CONTEXT"],
                confidence=0.5,
                evidence={"reads": reads, "writes": writes, "ratio": round(ratio, 2)},
            )
        ]

    return []


def _check_gate_failures(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Attribute specific gate failure patterns."""
    gate_results = run.get("gate_results", {})
    if not gate_results:
        return []

    results = []
    outcome = run.get("outcome", "unknown")

    gate_to_tag = {
        "lint": "GATE_INTERACTION/LINT_DISCIPLINE",
        "ruff": "GATE_INTERACTION/LINT_DISCIPLINE",
        "mypy": "GATE_INTERACTION/TYPE_AWARENESS",
        "typecheck": "GATE_INTERACTION/TYPE_AWARENESS",
        "pytest": "GATE_INTERACTION/TEST_REGRESSION",
        "test": "GATE_INTERACTION/TEST_REGRESSION",
    }

    for gate_name, passed in gate_results.items():
        if passed:
            continue
        gate_key = gate_name.lower().split("_")[0].split("-")[0]
        tag = gate_to_tag.get(gate_key)
        if tag:
            results.append(
                Attribution(
                    run_id=run.get("run_id", ""),
                    issue_id=run.get("issue_id"),
                    outcome=outcome,
                    proximal_cause=f"Gate '{gate_name}' failed",
                    structural_cause=f"Code changes did not satisfy {gate_key} requirements",
                    mechanism_tags=[tag],
                    confidence=0.85,
                    evidence={"gate": gate_name, "passed": False},
                )
            )

    return results


def _check_recovery_pattern(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Detect successful recovery from errors mid-run."""
    tool_calls = run.get("tool_calls", [])
    outcome = run.get("outcome", "unknown")

    if outcome != "success" or len(tool_calls) < 4:
        return []

    # Look for failure followed by diagnostic reads then success
    had_failure = False
    had_diagnostic = False
    recovered = False

    for call in tool_calls:
        if not isinstance(call, dict):
            continue
        name = call.get("name", "")
        success = call.get("success", True)

        if not success:
            had_failure = True
        elif had_failure and name in ("Read", "Grep", "Glob"):
            had_diagnostic = True
        elif had_failure and had_diagnostic and success and name in ("Edit", "Write"):
            recovered = True
            break

    if recovered:
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=outcome,
                proximal_cause="Recovered from mid-run failure via diagnostic reads",
                structural_cause="Effective error diagnosis and correction strategy",
                mechanism_tags=["ERROR_HANDLING/RECOVERY_SUCCESS", "ERROR_HANDLING/ERROR_DIAGNOSIS"],
                confidence=0.7,
                evidence={"had_failure": True, "had_diagnostic": True},
            )
        ]
    return []


def _check_incremental_verify(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Detect runs with test/check calls interleaved with edits."""
    seq = run.get("tool_sequence", [])
    if len(seq) < 4:
        return []

    edit_tools = {"Edit", "Write"}
    check_tools = {"Bash"}  # pytest/ruff/mypy are run via Bash

    edit_count = 0
    checks_after_edit = 0

    for tool in seq:
        if tool in edit_tools:
            edit_count += 1
        elif tool in check_tools and edit_count > 0:
            checks_after_edit += 1

    if edit_count == 0:
        return []

    check_ratio = checks_after_edit / edit_count
    outcome = run.get("outcome", "unknown")

    if check_ratio >= 0.5 and outcome == "success":
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=outcome,
                proximal_cause=f"Frequent verification ({checks_after_edit} checks / {edit_count} edits)",
                structural_cause="Incremental verification after changes",
                mechanism_tags=["VERIFICATION/INCREMENTAL_VERIFY"],
                confidence=0.6,
                evidence={
                    "edit_count": edit_count,
                    "checks_after_edit": checks_after_edit,
                    "ratio": round(check_ratio, 2),
                },
            )
        ]
    return []


def _check_scope_creep(
    run: dict[str, Any],
    taxonomy: MechanismTaxonomy,
) -> list[Attribution]:
    """Flag runs with excessive file modifications."""
    files_modified = run.get("files_modified", [])
    outcome = run.get("outcome", "unknown")

    if len(files_modified) > 15 and outcome == "failure":
        return [
            Attribution(
                run_id=run.get("run_id", ""),
                issue_id=run.get("issue_id"),
                outcome=outcome,
                proximal_cause=f"Modified {len(files_modified)} files",
                structural_cause="Excessive scope of changes",
                mechanism_tags=["SCOPE_CONTROL/SCOPE_CREEP"],
                confidence=0.5,
                evidence={"files_modified_count": len(files_modified)},
                needs_llm_review=True,
            )
        ]
    return []


# Ordered list of all heuristic rules
HEURISTIC_RULES = [
    _check_edit_without_read,
    _check_search_before_edit,
    _check_repeated_tool_failure,
    _check_understanding_depth,
    _check_gate_failures,
    _check_recovery_pattern,
    _check_incremental_verify,
    _check_scope_creep,
]


class AttributionExtractor:
    """
    Deterministic pattern matcher for causal attribution.

    Runs a battery of heuristic rules over run telemetry to produce
    attributions with mechanism tags. Ambiguous cases are flagged
    for LLM review (not implemented here).
    """

    def __init__(
        self,
        taxonomy: MechanismTaxonomy | None = None,
        rules: list[Any] | None = None,
    ) -> None:
        self.taxonomy = taxonomy or MechanismTaxonomy()
        self.rules = rules or HEURISTIC_RULES

    def extract(self, run_summary: dict[str, Any]) -> list[Attribution]:
        """
        Run all heuristic rules against a single run summary.

        Returns a list of attributions (may be empty if no rules match).
        """
        attributions: list[Attribution] = []

        for rule in self.rules:
            try:
                results = rule(run_summary, self.taxonomy)
                if results:
                    # Validate mechanism tags against taxonomy
                    for attr in results:
                        attr.mechanism_tags = self.taxonomy.validate_tag_ids(
                            attr.mechanism_tags
                        )
                    attributions.extend(results)
            except Exception:
                logger.debug(
                    "Heuristic rule %s failed on run %s",
                    rule.__name__,
                    run_summary.get("run_id", "?"),
                    exc_info=True,
                )

        # If no rules matched but the run failed, flag for LLM review
        if not attributions and run_summary.get("outcome") == "failure":
            attributions.append(
                Attribution(
                    run_id=run_summary.get("run_id", ""),
                    issue_id=run_summary.get("issue_id"),
                    outcome="failure",
                    proximal_cause=None,
                    structural_cause=None,
                    mechanism_tags=[],
                    confidence=0.0,
                    needs_llm_review=True,
                )
            )

        return attributions

    def extract_batch(
        self,
        run_summaries: list[dict[str, Any]],
    ) -> list[Attribution]:
        """Extract attributions from multiple run summaries."""
        all_attributions: list[Attribution] = []
        for run in run_summaries:
            all_attributions.extend(self.extract(run))
        return all_attributions
