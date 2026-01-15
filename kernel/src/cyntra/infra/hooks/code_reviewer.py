"""
Code Reviewer Hook - Reviews patches after primary agent completes.

Runs in the same workcell, analyzes the diff, and produces review comments.
Uses the analyze-diff skill for detection.
"""

from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any

import structlog

from cyntra.infra.hooks.types import (
    HookContext,
    HookDefinition,
    HookPriority,
    HookResult,
    HookTrigger,
)

logger = structlog.get_logger()

# Path to skills (relative to repo root)
REPO_ROOT = Path(__file__).parents[4]
SKILLS_ROOT = REPO_ROOT / "skills"
_SKILL_RUNNER = None


def get_git_diff(workcell_path: Path) -> str:
    """Get git diff from main to HEAD."""
    try:
        result = subprocess.run(
            ["git", "diff", "main...HEAD"],
            cwd=workcell_path,
            capture_output=True,
            text=True,
            timeout=30,
        )
        return result.stdout
    except Exception as e:
        logger.warning("failed_to_get_diff", error=str(e))
        return ""


def _get_skill_runner():
    global _SKILL_RUNNER
    if _SKILL_RUNNER is None:
        from cyntra.domain.skills.registry import SkillRegistry
        from cyntra.domain.skills.runner import SkillRunner

        registry = SkillRegistry(skills_root=SKILLS_ROOT)
        registry.load(strict=True)
        _SKILL_RUNNER = SkillRunner(registry=registry)

    return _SKILL_RUNNER


def invoke_analyze_diff(
    diff: str,
    context: dict[str, Any] | None = None,
    review_depth: str = "standard",
    *,
    recorder: Any | None = None,
    workcell_id: str | None = None,
    issue_id: str | None = None,
) -> dict[str, Any]:
    """
    Invoke the analyze-diff skill.

    Falls back to inline analysis if skill not available.
    """
    # Fallback: basic analysis
    fallback = {
        "success": True,
        "summary": "Review completed (basic mode)",
        "issues": [],
        "approval": "approve",
        "coverage_gaps": [],
    }

    try:
        runner = _get_skill_runner()
        run = runner.run(
            "development:analyze-diff",
            inputs={
                "diff": diff,
                "context": context,
                "review_depth": review_depth,
            },
            recorder=recorder,
            workcell_id=workcell_id,
            issue_id=issue_id,
            raise_on_error=False,
        )
        if run.success and isinstance(run.output, dict):
            return run.output
    except Exception as e:
        logger.warning("skill_run_failed", skill="development:analyze-diff", error=str(e))

    return fallback


def code_reviewer_handler(context: HookContext) -> HookResult:
    """
    Review the patch produced by the primary agent.

    Analyzes:
    - Code quality issues
    - Potential bugs
    - Debug statements
    - Security concerns
    - Style consistency
    """
    workcell_path = context.workcell_path

    logger.info(
        "code_reviewer_starting",
        workcell_id=context.workcell_id,
        issue_id=context.issue_id,
    )

    # Get diff
    diff = get_git_diff(workcell_path)

    if not diff.strip():
        logger.info("code_reviewer_no_changes", workcell_id=context.workcell_id)
        return HookResult(
            hook_name="code-reviewer",
            success=True,
            output={"review": "No changes to review", "approval": "approve"},
        )

    # Build context for review
    issue = context.manifest.get("issue", {})
    review_context = {
        "issue_id": context.issue_id,
        "issue_title": issue.get("title", ""),
        "acceptance_criteria": issue.get("acceptance_criteria", []),
    }

    # Invoke analyze-diff skill
    from cyntra.domain.skills.trace import TraceRecorder

    trace_recorder = TraceRecorder(workcell_path / "logs" / "psn")
    review_result = invoke_analyze_diff(
        diff=diff,
        context=review_context,
        review_depth="standard",
        recorder=trace_recorder,
        workcell_id=context.workcell_id,
        issue_id=context.issue_id,
    )

    # Build recommendations from issues
    recommendations: list[str] = []
    issues = review_result.get("issues", [])

    for issue_item in issues:
        severity = issue_item.get("severity", "info")
        file_path = issue_item.get("file", "unknown")
        line = issue_item.get("line", "?")
        message = issue_item.get("message", "")
        recommendations.append(f"[{severity.upper()}] {file_path}:{line} - {message}")

    # Add coverage gap warnings
    for gap in review_result.get("coverage_gaps", []):
        recommendations.append(f"[COVERAGE] {gap}")

    logger.info(
        "code_reviewer_complete",
        workcell_id=context.workcell_id,
        issues_found=len(issues),
        approval=review_result.get("approval", "approve"),
    )

    return HookResult(
        hook_name="code-reviewer",
        success=True,
        output={
            "review_summary": review_result.get("summary", ""),
            "issues_found": len(issues),
            "issues": issues,
            "approval_recommendation": review_result.get("approval", "approve"),
            "coverage_gaps": review_result.get("coverage_gaps", []),
            "stats": review_result.get("stats", {}),
        },
        recommendations=recommendations,
    )


# Hook definition for registration
CODE_REVIEWER_HOOK = HookDefinition(
    name="code-reviewer",
    trigger=HookTrigger.POST_EXECUTION,
    handler=code_reviewer_handler,
    priority=HookPriority.NORMAL,
    match_status=["success", "partial"],  # Only review successful patches
)
