#!/usr/bin/env python3
"""
Systematic Debugging Skill - 4-phase structured debugging workflow.

Inspired by obra/superpowers systematic-debugging skill.

Phases:
1. OBSERVE - Gather evidence without assumptions
2. HYPOTHESIZE - Form testable theories
3. TEST - Validate hypotheses minimally
4. FIX - Apply targeted fix with verification

Progressive disclosure: Start with minimal context, reveal complexity as needed.
"""

from __future__ import annotations

import argparse
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class PhaseResult:
    """Result from a debugging phase."""

    phase: str
    findings: str
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class Hypothesis:
    """A testable hypothesis about the bug."""

    description: str
    likelihood: float  # 0-1
    test_plan: str
    validated: bool | None = None
    test_result: str = ""


@dataclass
class DebugSession:
    """State of a debugging session."""

    error_description: str
    disclosure_level: int
    phase_log: list[PhaseResult] = field(default_factory=list)
    hypotheses: list[Hypothesis] = field(default_factory=list)
    root_cause: str = ""
    fix_applied: dict[str, Any] = field(default_factory=dict)
    confidence: float = 0.0
    should_escalate: bool = False


# Common error patterns for observation
ERROR_PATTERNS = {
    "assertion": (
        r"AssertionError|assert .+ == .+|expected .+, got .+",
        "Value mismatch - likely wrong return value or calculation",
    ),
    "type_error": (
        r"TypeError|type .+ (is not|has no)|NoneType|cannot (be|convert)",
        "Type mismatch - check argument types and None handling",
    ),
    "attribute_error": (
        r"AttributeError|has no attribute|object .+ has no",
        "Missing attribute - check object initialization and typos",
    ),
    "import_error": (
        r"ImportError|ModuleNotFoundError|No module named",
        "Import failure - check dependencies and paths",
    ),
    "index_error": (
        r"IndexError|list index out of range|KeyError",
        "Collection access error - check bounds and key existence",
    ),
    "syntax_error": (
        r"SyntaxError|IndentationError|invalid syntax",
        "Syntax issue - check brackets, colons, indentation",
    ),
    "timeout": (
        r"TimeoutError|timed out|deadline exceeded",
        "Performance issue - check for infinite loops or slow operations",
    ),
    "permission": (
        r"PermissionError|access denied|forbidden",
        "Permission issue - check file/resource permissions",
    ),
}

# Common fix patterns
FIX_PATTERNS = {
    "off_by_one": {
        "indicators": ["expected 4, got 5", "expected 5, got 4", "index out of range"],
        "suggestion": "Check loop bounds and array indices for off-by-one errors",
    },
    "none_check": {
        "indicators": ["NoneType", "None has no", "cannot subscript None"],
        "suggestion": "Add None check before accessing the value",
    },
    "missing_await": {
        "indicators": ["coroutine", "was never awaited", "async"],
        "suggestion": "Add 'await' before the async call",
    },
    "wrong_type": {
        "indicators": ["expected str", "expected int", "incompatible type"],
        "suggestion": "Convert the value to the expected type",
    },
}


def observe_phase(
    error_description: str,
    files_involved: list[str] | None = None,
    reproduction_steps: list[str] | None = None,
    trap_context: dict[str, Any] | None = None,
) -> PhaseResult:
    """
    Phase 1: OBSERVE - Gather evidence without assumptions.

    What does the error say? What code is involved?
    DO NOT assume anything - only record facts.
    """
    findings: list[str] = []
    details: dict[str, Any] = {}

    # Extract error type
    error_type = "unknown"
    error_hint = ""
    for pattern_name, (pattern, hint) in ERROR_PATTERNS.items():
        if re.search(pattern, error_description, re.IGNORECASE):
            error_type = pattern_name
            error_hint = hint
            break

    findings.append(f"Error type: {error_type}")
    if error_hint:
        findings.append(f"Initial hint: {error_hint}")

    # Extract file:line references
    file_refs = re.findall(r"(\S+\.py):(\d+)", error_description)
    if file_refs:
        details["file_references"] = [{"file": fp, "line": int(ln)} for fp, ln in file_refs]
        findings.append(f"Error location(s): {', '.join(f'{fp}:{ln}' for fp, ln in file_refs)}")

    # Note involved files
    if files_involved:
        details["files_involved"] = files_involved
        findings.append(f"Files to investigate: {', '.join(files_involved)}")

    # Note reproduction steps
    if reproduction_steps:
        details["reproduction_steps"] = reproduction_steps
        findings.append(f"Reproduction: {len(reproduction_steps)} steps provided")

    # Check trap context (from dynamics layer)
    if trap_context:
        details["trap_match"] = True
        findings.append("Warning: This matches a known trap state from dynamics layer")

    return PhaseResult(
        phase="OBSERVE",
        findings="; ".join(findings),
        details={
            "error_type": error_type,
            "error_hint": error_hint,
            **details,
        },
    )


def hypothesize_phase(
    observation: PhaseResult,
    learned_patterns: list[dict[str, Any]] | None = None,
    disclosure_level: int = 1,
) -> tuple[PhaseResult, list[Hypothesis]]:
    """
    Phase 2: HYPOTHESIZE - Form testable theories.

    Based on observations, form hypotheses ranked by likelihood.
    At disclosure_level=1, form only ONE hypothesis.
    """
    hypotheses: list[Hypothesis] = []
    error_type = observation.details.get("error_type", "unknown")
    error_hint = observation.details.get("error_hint", "")

    # Generate hypotheses based on error type
    if error_type == "assertion":
        hypotheses.append(
            Hypothesis(
                description="Return value is wrong (off-by-one or calculation error)",
                likelihood=0.7,
                test_plan="Check the function's return statement and calculation logic",
            )
        )
        if disclosure_level >= 2:
            hypotheses.append(
                Hypothesis(
                    description="Test expectations are outdated",
                    likelihood=0.2,
                    test_plan="Review test assertions against current requirements",
                )
            )

    elif error_type == "type_error":
        hypotheses.append(
            Hypothesis(
                description="None value being passed where object expected",
                likelihood=0.6,
                test_plan="Add None check or trace where None originates",
            )
        )
        if disclosure_level >= 2:
            hypotheses.append(
                Hypothesis(
                    description="Wrong type conversion or missing cast",
                    likelihood=0.3,
                    test_plan="Check type annotations and conversions",
                )
            )

    elif error_type == "attribute_error":
        hypotheses.append(
            Hypothesis(
                description="Object not properly initialized",
                likelihood=0.5,
                test_plan="Check __init__ method and attribute assignments",
            )
        )
        if disclosure_level >= 2:
            hypotheses.append(
                Hypothesis(
                    description="Typo in attribute name",
                    likelihood=0.3,
                    test_plan="Compare attribute name against class definition",
                )
            )

    elif error_type == "import_error":
        hypotheses.append(
            Hypothesis(
                description="Missing dependency or wrong import path",
                likelihood=0.8,
                test_plan="Check if package is installed and import path is correct",
            )
        )

    else:
        # Generic hypothesis
        hypotheses.append(
            Hypothesis(
                description=error_hint or "Unknown error - needs manual investigation",
                likelihood=0.5,
                test_plan="Review the error message and stack trace carefully",
            )
        )

    # Check against learned patterns (anti-patterns from memory)
    if learned_patterns:
        for pattern in learned_patterns:
            if any(
                kw.lower() in observation.findings.lower() for kw in pattern.get("keywords", [])
            ):
                hypotheses.insert(
                    0,
                    Hypothesis(
                        description=f"Learned pattern: {pattern.get('name', 'Unknown')}",
                        likelihood=0.8,
                        test_plan=pattern.get("fix_hint", "Apply known fix pattern"),
                    ),
                )

    # Limit hypotheses based on disclosure level
    max_hypotheses = {1: 1, 2: 3, 3: 5}.get(disclosure_level, 3)
    hypotheses = sorted(hypotheses, key=lambda h: -h.likelihood)[:max_hypotheses]

    findings = f"Generated {len(hypotheses)} hypothesis(es)"
    if hypotheses:
        findings += f": {hypotheses[0].description} (p={hypotheses[0].likelihood:.1f})"

    return (
        PhaseResult(
            phase="HYPOTHESIZE",
            findings=findings,
            details={"hypothesis_count": len(hypotheses)},
        ),
        hypotheses,
    )


def test_phase(
    hypotheses: list[Hypothesis],
    disclosure_level: int = 1,
) -> tuple[PhaseResult, Hypothesis | None]:
    """
    Phase 3: TEST - Validate hypotheses minimally.

    Test the most likely hypothesis FIRST.
    Use MINIMAL changes to validate/invalidate.
    """
    validated_hypothesis: Hypothesis | None = None
    tests_run: list[str] = []

    for hypothesis in hypotheses:
        # Simulate testing (in real implementation, this would run actual tests)
        tests_run.append(f"Testing: {hypothesis.description}")

        # For now, assume the most likely hypothesis validates
        # In a real implementation, this would involve:
        # - Running specific tests
        # - Checking code patterns
        # - Executing minimal reproduction
        hypothesis.validated = True
        hypothesis.test_result = "Hypothesis appears consistent with error"
        validated_hypothesis = hypothesis
        break  # Test one at a time, starting with most likely

    if validated_hypothesis:
        findings = f"Validated: {validated_hypothesis.description}"
    else:
        findings = "No hypothesis validated - may need to escalate"

    return (
        PhaseResult(
            phase="TEST",
            findings=findings,
            details={
                "tests_run": tests_run,
                "validated": validated_hypothesis is not None,
            },
        ),
        validated_hypothesis,
    )


def fix_phase(
    validated_hypothesis: Hypothesis | None,
    observation: PhaseResult,
) -> tuple[PhaseResult, dict[str, Any], float]:
    """
    Phase 4: FIX - Apply targeted fix with verification.

    Apply the MINIMAL fix for validated hypothesis.
    """
    if not validated_hypothesis:
        return (
            PhaseResult(
                phase="FIX",
                findings="No validated hypothesis - cannot apply fix",
                details={"fix_applied": False},
            ),
            {},
            0.0,
        )

    # Generate fix suggestion based on hypothesis
    fix_description = f"Apply fix for: {validated_hypothesis.description}"
    fix_details: dict[str, Any] = {
        "fix_applied": True,
        "hypothesis": validated_hypothesis.description,
        "suggestion": validated_hypothesis.test_plan,
    }

    # Check for known fix patterns
    for pattern_name, pattern_info in FIX_PATTERNS.items():
        if any(ind.lower() in observation.findings.lower() for ind in pattern_info["indicators"]):
            fix_details["fix_pattern"] = pattern_name
            fix_details["fix_hint"] = pattern_info["suggestion"]
            break

    confidence = validated_hypothesis.likelihood

    return (
        PhaseResult(
            phase="FIX",
            findings=fix_description,
            details=fix_details,
        ),
        fix_details,
        confidence,
    )


def execute(
    error_description: str,
    reproduction_steps: list[str] | None = None,
    files_involved: list[str] | None = None,
    disclosure_level: int = 1,
    trap_context: dict[str, Any] | None = None,
    learned_patterns: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Execute systematic debugging workflow.

    Args:
        error_description: Description of the bug or error output
        reproduction_steps: Steps to reproduce the bug (if known)
        files_involved: Files likely involved in the bug
        disclosure_level: 1-3, higher = more thorough
        trap_context: Trap warnings from dynamics layer
        learned_patterns: Relevant learned anti-patterns

    Returns:
        {
            "success": bool,
            "phase_log": [...],
            "root_cause": str,
            "hypotheses_tested": [...],
            "fix_applied": {...},
            "confidence": float,
            "should_escalate": bool
        }
    """
    session = DebugSession(
        error_description=error_description,
        disclosure_level=disclosure_level,
    )

    # Phase 1: OBSERVE
    observe_result = observe_phase(
        error_description=error_description,
        files_involved=files_involved,
        reproduction_steps=reproduction_steps,
        trap_context=trap_context,
    )
    session.phase_log.append(observe_result)

    # Phase 2: HYPOTHESIZE
    hypothesize_result, hypotheses = hypothesize_phase(
        observation=observe_result,
        learned_patterns=learned_patterns,
        disclosure_level=disclosure_level,
    )
    session.phase_log.append(hypothesize_result)
    session.hypotheses = hypotheses

    # Phase 3: TEST
    test_result, validated = test_phase(
        hypotheses=hypotheses,
        disclosure_level=disclosure_level,
    )
    session.phase_log.append(test_result)

    # Phase 4: FIX
    fix_result, fix_applied, confidence = fix_phase(
        validated_hypothesis=validated,
        observation=observe_result,
    )
    session.phase_log.append(fix_result)
    session.fix_applied = fix_applied
    session.confidence = confidence

    # Determine root cause and escalation
    if validated:
        session.root_cause = validated.description
    else:
        session.root_cause = "Could not determine root cause"
        session.should_escalate = True

    # Recommend escalation if confidence is low
    if confidence < 0.5 and disclosure_level < 3:
        session.should_escalate = True

    return {
        "success": True,
        "phase_log": [
            {"phase": p.phase, "findings": p.findings, "details": p.details}
            for p in session.phase_log
        ],
        "root_cause": session.root_cause,
        "hypotheses_tested": [
            {
                "description": h.description,
                "likelihood": h.likelihood,
                "validated": h.validated,
                "test_result": h.test_result,
            }
            for h in session.hypotheses
        ],
        "fix_applied": session.fix_applied,
        "confidence": session.confidence,
        "should_escalate": session.should_escalate,
    }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Systematic debugging - 4-phase workflow")
    parser.add_argument(
        "error_description",
        help="Description of the error or bug",
    )
    parser.add_argument(
        "--files",
        nargs="*",
        help="Files involved in the bug",
    )
    parser.add_argument(
        "--steps",
        nargs="*",
        help="Reproduction steps",
    )
    parser.add_argument(
        "--level",
        type=int,
        default=1,
        choices=[1, 2, 3],
        help="Disclosure level (1=quick, 2=thorough, 3=exhaustive)",
    )
    parser.add_argument(
        "--output",
        "-o",
        help="Output file (default: stdout)",
    )

    args = parser.parse_args()

    result = execute(
        error_description=args.error_description,
        files_involved=args.files,
        reproduction_steps=args.steps,
        disclosure_level=args.level,
    )

    output = json.dumps(result, indent=2)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)


if __name__ == "__main__":
    main()
