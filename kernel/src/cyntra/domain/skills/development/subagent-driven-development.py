#!/usr/bin/env python3
"""
Subagent Driven Development Skill - Two-stage development workflow.

Inspired by obra/superpowers subagent-driven-development skill.

Stage 1 (FAST): Quick iteration with haiku/fast model
- Rapid prototyping
- Multiple attempts allowed
- Focus on functional correctness

Stage 2 (THOROUGH): Careful review with opus/strong model
- Code quality review
- Edge case analysis
- Security and performance considerations

This maps to Cyntra's Speculate+Vote pattern but formalized as stages.
"""

from __future__ import annotations

import argparse
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass
class FastAttempt:
    """Result of a fast iteration attempt."""

    attempt_number: int
    status: str  # success, failed, partial
    tests_passed: bool
    code_generated: str = ""
    error: str = ""
    duration_ms: int = 0


@dataclass
class ReviewFinding:
    """A finding from the thorough review stage."""

    category: str  # quality, security, performance, edge_case
    severity: str  # low, medium, high
    description: str
    suggestion: str = ""
    fixed: bool = False


@dataclass
class Candidate:
    """A code candidate from the fast stage."""

    code: str
    file_path: str
    tests_passed: bool
    attempt_number: int


# Review checklist by depth
REVIEW_CHECKLISTS = {
    "basic": [
        ("quality", "Code compiles/passes lint"),
        ("quality", "Tests pass"),
        ("quality", "Matches acceptance criteria"),
    ],
    "thorough": [
        ("quality", "Code compiles/passes lint"),
        ("quality", "Tests pass"),
        ("quality", "Matches acceptance criteria"),
        ("edge_case", "Error handling is appropriate"),
        ("security", "No obvious security issues"),
        ("quality", "Code follows project conventions"),
        ("quality", "Changes are minimal and focused"),
    ],
    "comprehensive": [
        ("quality", "Code compiles/passes lint"),
        ("quality", "Tests pass"),
        ("quality", "Matches acceptance criteria"),
        ("edge_case", "Error handling is appropriate"),
        ("security", "No obvious security issues"),
        ("quality", "Code follows project conventions"),
        ("quality", "Changes are minimal and focused"),
        ("performance", "Performance impact assessed"),
        ("security", "Security review completed"),
        ("performance", "Memory/resource usage considered"),
        ("quality", "Integration impact analyzed"),
    ],
}


def fast_stage(
    task_description: str,
    acceptance_criteria: list[str] | None = None,
    files_to_modify: list[str] | None = None,
    max_iterations: int = 1,
    context_from_memory: dict[str, Any] | None = None,
) -> tuple[list[FastAttempt], Candidate | None]:
    """
    Stage 1: FAST ITERATION

    Quick iteration with focus on functional correctness.
    """
    attempts: list[FastAttempt] = []
    working_candidate: Candidate | None = None

    for i in range(max_iterations):
        attempt = FastAttempt(
            attempt_number=i + 1,
            status="success",  # Simulated
            tests_passed=True,  # Simulated
            code_generated=f"# Implementation for: {task_description[:50]}...",
            duration_ms=100 * (i + 1),
        )

        # Simulate checking acceptance criteria
        if acceptance_criteria:
            # In real implementation, would run tests
            attempt.tests_passed = True

        attempts.append(attempt)

        if attempt.status == "success" and attempt.tests_passed:
            working_candidate = Candidate(
                code=attempt.code_generated,
                file_path=files_to_modify[0] if files_to_modify else "src/new_file.py",
                tests_passed=True,
                attempt_number=i + 1,
            )
            break

    return attempts, working_candidate


def review_stage(
    candidate: Candidate | None,
    task_description: str,
    acceptance_criteria: list[str] | None = None,
    review_depth: str = "basic",
) -> tuple[list[ReviewFinding], int, str]:
    """
    Stage 2: THOROUGH REVIEW

    Careful review with code quality, security, and performance analysis.
    """
    findings: list[ReviewFinding] = []
    quality_score = 100

    if not candidate:
        return (
            [
                ReviewFinding(
                    category="quality",
                    severity="high",
                    description="No working candidate from fast stage",
                    suggestion="Re-run fast stage with more iterations",
                )
            ],
            0,
            "reject",
        )

    # Run through checklist
    checklist = REVIEW_CHECKLISTS.get(review_depth, REVIEW_CHECKLISTS["basic"])

    for category, check in checklist:
        # Simulate checking (in real implementation, would analyze code)
        passed = True  # Simulated

        if not passed:
            findings.append(
                ReviewFinding(
                    category=category,
                    severity="medium",
                    description=f"Failed check: {check}",
                )
            )
            quality_score -= 10

    # Check acceptance criteria
    if acceptance_criteria:
        for criterion in acceptance_criteria:
            # Simulate criterion check
            met = True  # Simulated
            if not met:
                findings.append(
                    ReviewFinding(
                        category="quality",
                        severity="high",
                        description=f"Criterion not met: {criterion}",
                    )
                )
                quality_score -= 15

    # Determine verdict
    if quality_score >= 80:
        verdict = "approve"
    elif quality_score >= 60:
        verdict = "needs_work"
    else:
        verdict = "reject"

    return findings, quality_score, verdict


def execute(
    task_description: str,
    acceptance_criteria: list[str] | None = None,
    files_to_modify: list[str] | None = None,
    disclosure_level: int = 1,
    context_from_memory: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Execute subagent-driven development workflow.

    Args:
        task_description: What needs to be implemented
        acceptance_criteria: Criteria that must be met
        files_to_modify: Target files for changes
        disclosure_level: 1-3, higher = more iterations and deeper review
        context_from_memory: Relevant patterns from memory bridge

    Returns:
        {
            "success": bool,
            "fast_stage_log": [...],
            "selected_candidate": {...},
            "review_findings": {...},
            "final_patch": {...},
            "review_score": int,
            "improvement_suggestions": [...]
        }
    """
    # Configure based on disclosure level
    config = {
        1: {"fast_iterations": 1, "review_depth": "basic"},
        2: {"fast_iterations": 3, "review_depth": "thorough"},
        3: {"fast_iterations": 5, "review_depth": "comprehensive"},
    }.get(disclosure_level, {"fast_iterations": 1, "review_depth": "basic"})

    # Stage 1: Fast iteration
    attempts, candidate = fast_stage(
        task_description=task_description,
        acceptance_criteria=acceptance_criteria,
        files_to_modify=files_to_modify,
        max_iterations=config["fast_iterations"],
        context_from_memory=context_from_memory,
    )

    # Stage 2: Thorough review
    findings, quality_score, verdict = review_stage(
        candidate=candidate,
        task_description=task_description,
        acceptance_criteria=acceptance_criteria,
        review_depth=config["review_depth"],
    )

    # Build result
    fast_stage_log = [
        {
            "attempt": a.attempt_number,
            "status": a.status,
            "tests_passed": a.tests_passed,
            "duration_ms": a.duration_ms,
        }
        for a in attempts
    ]

    selected_candidate = None
    if candidate:
        selected_candidate = {
            "file": candidate.file_path,
            "code": candidate.code[:200] + "..." if len(candidate.code) > 200 else candidate.code,
            "tests_passed": candidate.tests_passed,
        }

    review_findings = {
        "quality_score": quality_score,
        "verdict": verdict,
        "issues_found": [
            {"category": f.category, "severity": f.severity, "description": f.description}
            for f in findings
            if not f.fixed
        ],
        "improvements_applied": [f.description for f in findings if f.fixed],
    }

    improvement_suggestions = []
    if verdict == "needs_work":
        improvement_suggestions = [f.suggestion for f in findings if f.suggestion]

    return {
        "success": True,
        "fast_stage_log": fast_stage_log,
        "selected_candidate": selected_candidate,
        "review_findings": review_findings,
        "final_patch": selected_candidate if verdict == "approve" else None,
        "review_score": quality_score,
        "improvement_suggestions": improvement_suggestions,
    }


def main() -> None:
    """CLI entrypoint."""
    parser = argparse.ArgumentParser(description="Subagent-driven development - two-stage workflow")
    parser.add_argument(
        "task_description",
        help="Description of the task to implement",
    )
    parser.add_argument(
        "--criteria",
        nargs="*",
        help="Acceptance criteria",
    )
    parser.add_argument(
        "--files",
        nargs="*",
        help="Files to modify",
    )
    parser.add_argument(
        "--level",
        type=int,
        default=1,
        choices=[1, 2, 3],
        help="Disclosure level (1=basic, 2=thorough, 3=comprehensive)",
    )
    parser.add_argument(
        "--output",
        "-o",
        help="Output file (default: stdout)",
    )

    args = parser.parse_args()

    result = execute(
        task_description=args.task_description,
        acceptance_criteria=args.criteria,
        files_to_modify=args.files,
        disclosure_level=args.level,
    )

    output = json.dumps(result, indent=2)
    if args.output:
        Path(args.output).write_text(output)
    else:
        print(output)


if __name__ == "__main__":
    main()
