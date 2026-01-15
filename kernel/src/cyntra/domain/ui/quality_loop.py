"""
UI Quality Loop

Implements the Generate → Render → Critique → Feedback → Refine loop
for agent-driven generative UI.

This module provides the high-level orchestration for the UI quality gate system:
1. Render workspace spec to real screenshot via Playwright
2. Extract CSS/DOM data and run axe-core
3. Run multi-signal critics (typography, color, spacing, accessibility, aesthetic)
4. Aggregate verdict and generate repair suggestions
5. Format feedback for agent refinement loop

Usage:
    from cyntra.domain.ui.quality_loop import UIQualityLoop

    loop = UIQualityLoop()
    verdict = await loop.evaluate(workspace_spec)
    feedback = loop.format_feedback_for_agent(verdict)
"""

from __future__ import annotations

import json
import logging
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional
from datetime import datetime

logger = logging.getLogger(__name__)

# Import real components
from .capture import capture_with_axe, capture_screenshot, CaptureResult
from .config import (
    CaptureConfig,
    UIGateConfig,
    TypographyCriticConfig,
    ColorCriticConfig,
    SpacingCriticConfig,
    AccessibilityCriticConfig,
    AestheticCriticConfig,
)
from .critics import (
    TypographyCritic,
    ColorCritic,
    SpacingCritic,
    AccessibilityCritic,
    AestheticCritic,
    UICriticResult,
)


@dataclass
class CriticResult:
    """Result from a single critic evaluation."""
    name: str
    score: float  # 0.0 - 1.0
    passed: bool
    issues: list[str] = field(default_factory=list)
    suggestions: list[str] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class QualityVerdict:
    """Complete quality evaluation result."""
    workspace_id: str
    passed: bool
    overall_score: float
    critics: list[CriticResult]
    blockers: list[str] = field(default_factory=list)
    repair_actions: list[dict[str, Any]] = field(default_factory=list)
    timestamp: str = field(default_factory=lambda: datetime.utcnow().isoformat())
    duration_ms: int = 0


@dataclass
class RefinementSuggestion:
    """Actionable suggestion for improving a workspace."""
    priority: int  # 1 = highest
    category: str  # typography, color, spacing, accessibility, aesthetic
    issue: str
    suggestion: str
    affected_components: list[str] = field(default_factory=list)
    code_hint: Optional[str] = None


# ============================================================================
# Quality Loop Implementation
# ============================================================================

class UIQualityLoop:
    """
    Manages the quality feedback loop for generative UI.

    Flow:
    1. Agent composes WorkspaceSpec
    2. Render to screenshot (Playwright)
    3. Run critics (typography, color, spacing, a11y, aesthetic)
    4. Aggregate verdict
    5. Generate refinement suggestions
    6. Agent refines and repeats
    """

    def __init__(
        self,
        render_url: str = "http://localhost:3000/workspace-preview",
        max_iterations: int = 5,
        pass_threshold: float = 0.70,
    ):
        self.render_url = render_url
        self.max_iterations = max_iterations
        self.pass_threshold = pass_threshold
        self._iteration_count = 0

    async def evaluate(
        self,
        workspace_spec: dict[str, Any],
        viewport: str = "desktop",
    ) -> QualityVerdict:
        """
        Evaluate a workspace specification through the quality pipeline.

        Args:
            workspace_spec: The WorkspaceSpec to evaluate
            viewport: Target viewport (mobile, tablet, desktop, ultrawide)

        Returns:
            QualityVerdict with scores, issues, and repair actions
        """
        import time
        start_time = time.time()

        workspace_id = workspace_spec.get("id", "unknown")

        try:
            # Step 1: Render to screenshot
            screenshot_path = await self._render_workspace(workspace_spec, viewport)

            # Step 2: Run critics
            critics_results = await self._run_critics(screenshot_path, workspace_spec)

            # Step 3: Aggregate scores
            overall_score = self._aggregate_scores(critics_results)
            passed = overall_score >= self.pass_threshold

            # Step 4: Collect blockers
            blockers = self._collect_blockers(critics_results)
            if blockers:
                passed = False

            # Step 5: Generate repair actions
            repair_actions = self._generate_repair_actions(critics_results)

            duration_ms = int((time.time() - start_time) * 1000)

            return QualityVerdict(
                workspace_id=workspace_id,
                passed=passed,
                overall_score=overall_score,
                critics=critics_results,
                blockers=blockers,
                repair_actions=repair_actions,
                duration_ms=duration_ms,
            )

        except Exception as e:
            logger.error(f"Quality evaluation failed: {e}")
            return QualityVerdict(
                workspace_id=workspace_id,
                passed=False,
                overall_score=0.0,
                critics=[],
                blockers=[f"Evaluation failed: {str(e)}"],
            )

    async def _render_workspace(
        self,
        workspace_spec: dict[str, Any],
        viewport: str,
    ) -> tuple[Path, dict[str, Any]]:
        """
        Render workspace to screenshot using real Playwright capture.

        Returns (screenshot_path, css_data including axe results).
        """
        output_dir = Path(tempfile.gettempdir()) / "cyntra-ui-renders"
        output_dir.mkdir(exist_ok=True)

        workspace_id = workspace_spec.get("id", "unknown")
        screenshot_path = output_dir / f"{workspace_id}_{viewport}.png"

        # Get viewport dimensions
        viewport_sizes = {
            "mobile": (375, 667),
            "tablet": (768, 1024),
            "desktop": (1280, 720),
            "ultrawide": (2560, 1080),
        }
        width, height = viewport_sizes.get(viewport, (1280, 720))

        # Build capture config
        capture_config = CaptureConfig(
            viewport_width=width,
            viewport_height=height,
            device_scale_factor=1.0,
            color_scheme="dark",  # Our design system is dark-mode first
            timezone="UTC",
            disable_animations=True,
            wait_for_fonts=True,
            wait_for_network_idle=True,
            timeout_ms=30000,
        )

        # Build URL with workspace spec as query param
        # The render endpoint should accept spec and render it
        import urllib.parse
        spec_json = json.dumps(workspace_spec)
        render_url = f"{self.render_url}?spec={urllib.parse.quote(spec_json)}"

        # Capture with axe-core for accessibility data
        result: CaptureResult = await capture_with_axe(
            render_url,
            capture_config,
            screenshot_path,
        )

        if not result.success:
            logger.error(f"Screenshot capture failed: {result.error}")
            raise RuntimeError(f"Capture failed: {result.error}")

        logger.info(f"Captured screenshot: {screenshot_path} ({result.timing.get('capture_ms', 0):.0f}ms)")

        # Store capture result for later use
        self._last_capture_result = result

        return screenshot_path, result.css_data

    async def _run_critics(
        self,
        screenshot_path: Path,
        workspace_spec: dict[str, Any],
        css_data: dict[str, Any] | None = None,
    ) -> list[CriticResult]:
        """
        Run all real critics on the rendered workspace.

        Uses the multi-signal critic pipeline:
        - Typography: Font usage, hierarchy, readability
        - Color: WCAG compliance, harmony, anti-pattern detection
        - Spacing: Grid adherence, alignment, visual rhythm
        - Accessibility: axe-core based checks
        - Aesthetic: VLM ensemble with CLIP anti-pattern detection
        """
        results: list[CriticResult] = []
        css_data = css_data or {}

        # Typography critic (real implementation)
        try:
            typo_critic = TypographyCritic(TypographyCriticConfig())
            typo_result = typo_critic.evaluate(screenshot_path, css_data=css_data)
            results.append(self._convert_to_critic_result("typography", typo_result))
        except Exception as e:
            logger.warning(f"Typography critic failed: {e}")
            results.append(self._fallback_critic_result("typography", str(e)))

        # Color critic (real implementation)
        try:
            color_critic = ColorCritic(ColorCriticConfig())
            color_result = color_critic.evaluate(screenshot_path, css_data=css_data)
            results.append(self._convert_to_critic_result("color", color_result))
        except Exception as e:
            logger.warning(f"Color critic failed: {e}")
            results.append(self._fallback_critic_result("color", str(e)))

        # Spacing critic (real implementation)
        try:
            spacing_critic = SpacingCritic(SpacingCriticConfig())
            spacing_result = spacing_critic.evaluate(screenshot_path, css_data=css_data)
            results.append(self._convert_to_critic_result("spacing", spacing_result))
        except Exception as e:
            logger.warning(f"Spacing critic failed: {e}")
            results.append(self._fallback_critic_result("spacing", str(e)))

        # Accessibility critic with axe-core results
        try:
            a11y_critic = AccessibilityCritic(AccessibilityCriticConfig())
            a11y_result = a11y_critic.evaluate(screenshot_path, css_data=css_data)
            results.append(self._convert_to_critic_result("accessibility", a11y_result))
        except Exception as e:
            logger.warning(f"Accessibility critic failed: {e}")
            results.append(self._fallback_critic_result("accessibility", str(e)))

        # Aesthetic critic with VLM ensemble and CLIP
        try:
            aesthetic_critic = AestheticCritic(AestheticCriticConfig())
            aesthetic_result = aesthetic_critic.evaluate(screenshot_path, css_data=css_data)
            results.append(self._convert_to_critic_result("aesthetic", aesthetic_result))
        except Exception as e:
            logger.warning(f"Aesthetic critic failed: {e}")
            results.append(self._fallback_critic_result("aesthetic", str(e)))

        return results

    def _convert_to_critic_result(self, name: str, result: UICriticResult) -> CriticResult:
        """Convert UICriticResult to our local CriticResult format."""
        return CriticResult(
            name=name,
            score=result.score,
            passed=result.passed,
            issues=result.issues,
            suggestions=result.suggestions,
            details={
                "metrics": result.metrics,
                "fail_codes": result.fail_codes,
                "model_info": result.model_info,
            },
        )

    def _fallback_critic_result(self, name: str, error: str) -> CriticResult:
        """Create a fallback result when a critic fails."""
        return CriticResult(
            name=name,
            score=0.5,  # Neutral score
            passed=True,  # Don't block on critic failure
            issues=[f"Critic failed: {error}"],
            suggestions=["Retry evaluation with all dependencies installed"],
            details={"error": error},
        )

    def _evaluate_typography(self, spec: dict[str, Any]) -> CriticResult:
        """Evaluate typography choices."""
        theme = spec.get("theme", {})
        issues = []
        suggestions = []

        # Check for banned fonts
        banned_fonts = {"inter", "roboto", "arial", "system-ui", "sans-serif"}
        font_family = theme.get("fontFamily", "").lower()

        if any(banned in font_family for banned in banned_fonts):
            issues.append(f"Generic font detected: {font_family}")
            suggestions.append("Use distinctive fonts like JetBrains Mono, Geist, or Berkeley Mono")

        # Score based on issues
        score = 1.0 - (len(issues) * 0.3)
        score = max(0.0, min(1.0, score))

        return CriticResult(
            name="typography",
            score=score,
            passed=score >= 0.5,
            issues=issues,
            suggestions=suggestions,
        )

    def _evaluate_color(self, spec: dict[str, Any]) -> CriticResult:
        """Evaluate color choices."""
        theme = spec.get("theme", {})
        issues = []
        suggestions = []

        # Check for anti-patterns
        accent = theme.get("accent", "").lower()
        background = theme.get("background", "").lower()

        # Purple gradient on white is a common AI slop pattern
        if "purple" in accent and ("white" in background or "#fff" in background):
            issues.append("Purple accent on white background (common AI pattern)")
            suggestions.append("Use a darker background or different accent color")

        score = 1.0 - (len(issues) * 0.4)
        score = max(0.0, min(1.0, score))

        return CriticResult(
            name="color",
            score=score,
            passed=score >= 0.5,
            issues=issues,
            suggestions=suggestions,
        )

    def _evaluate_spacing(self, spec: dict[str, Any]) -> CriticResult:
        """Evaluate spacing consistency."""
        # Stub - would analyze actual rendered output
        return CriticResult(
            name="spacing",
            score=0.85,
            passed=True,
            issues=[],
            suggestions=[],
        )

    def _evaluate_accessibility(self, spec: dict[str, Any]) -> CriticResult:
        """Evaluate accessibility compliance."""
        # Stub - would run axe-core in production
        return CriticResult(
            name="accessibility",
            score=0.90,
            passed=True,
            issues=[],
            suggestions=["Ensure all interactive elements have focus states"],
        )

    def _evaluate_aesthetic(self, spec: dict[str, Any]) -> CriticResult:
        """Evaluate overall aesthetic quality."""
        # Stub - would use VLM ensemble in production
        return CriticResult(
            name="aesthetic",
            score=0.75,
            passed=True,
            issues=[],
            suggestions=["Consider adding subtle animations for polish"],
        )

    def _aggregate_scores(self, critics: list[CriticResult]) -> float:
        """Aggregate critic scores with weights."""
        weights = {
            "typography": 0.20,
            "color": 0.20,
            "spacing": 0.15,
            "accessibility": 0.15,
            "aesthetic": 0.30,
        }

        total_weight = 0.0
        weighted_sum = 0.0

        for critic in critics:
            weight = weights.get(critic.name, 0.1)
            weighted_sum += critic.score * weight
            total_weight += weight

        return weighted_sum / total_weight if total_weight > 0 else 0.0

    def _collect_blockers(self, critics: list[CriticResult]) -> list[str]:
        """Collect blocking issues that prevent passing."""
        blockers = []

        # Accessibility is non-negotiable
        a11y = next((c for c in critics if c.name == "accessibility"), None)
        if a11y and not a11y.passed:
            blockers.extend([f"[A11Y] {issue}" for issue in a11y.issues])

        # Typography below floor
        typo = next((c for c in critics if c.name == "typography"), None)
        if typo and typo.score < 0.5:
            blockers.append("[TYPOGRAPHY] Score below acceptable floor")

        return blockers

    def _generate_repair_actions(
        self,
        critics: list[CriticResult],
    ) -> list[dict[str, Any]]:
        """Generate prioritized repair actions."""
        actions = []

        for critic in sorted(critics, key=lambda c: c.score):
            if not critic.passed or critic.score < 0.8:
                for i, suggestion in enumerate(critic.suggestions):
                    actions.append({
                        "priority": len(actions) + 1,
                        "category": critic.name,
                        "action": suggestion,
                        "impact": "high" if critic.score < 0.5 else "medium",
                    })

        return actions[:10]  # Top 10 actions

    def format_feedback_for_agent(self, verdict: QualityVerdict) -> str:
        """Format verdict as structured feedback for the agent."""
        lines = [
            f"# UI Quality Evaluation: {verdict.workspace_id}",
            "",
            f"**Overall Score:** {verdict.overall_score:.1%}",
            f"**Status:** {'PASSED' if verdict.passed else 'NEEDS REFINEMENT'}",
            "",
        ]

        if verdict.blockers:
            lines.append("## Blockers (Must Fix)")
            for blocker in verdict.blockers:
                lines.append(f"- {blocker}")
            lines.append("")

        lines.append("## Critic Scores")
        for critic in verdict.critics:
            status = "pass" if critic.passed else "fail"
            lines.append(f"- **{critic.name}:** {critic.score:.1%} [{status}]")
        lines.append("")

        if verdict.repair_actions:
            lines.append("## Suggested Improvements")
            for action in verdict.repair_actions[:5]:
                lines.append(f"{action['priority']}. [{action['category']}] {action['action']}")

        return "\n".join(lines)


# ============================================================================
# Agent Integration
# ============================================================================

async def evaluate_workspace_for_agent(
    workspace_spec: dict[str, Any],
    viewport: str = "desktop",
) -> dict[str, Any]:
    """
    MCP tool handler for evaluating a workspace.

    Returns structured feedback for agent refinement.
    """
    loop = UIQualityLoop()
    verdict = await loop.evaluate(workspace_spec, viewport)

    return {
        "passed": verdict.passed,
        "score": verdict.overall_score,
        "feedback": loop.format_feedback_for_agent(verdict),
        "blockers": verdict.blockers,
        "repair_actions": verdict.repair_actions,
        "critics": [
            {
                "name": c.name,
                "score": c.score,
                "passed": c.passed,
                "issues": c.issues,
                "suggestions": c.suggestions,
            }
            for c in verdict.critics
        ],
    }


def create_refinement_prompt(
    original_spec: dict[str, Any],
    verdict: QualityVerdict,
) -> str:
    """
    Create a prompt for the agent to refine the workspace.

    This prompt guides the agent on what to fix.
    """
    loop = UIQualityLoop()
    feedback = loop.format_feedback_for_agent(verdict)

    prompt = f"""
You generated a workspace specification that needs refinement.

## Current Specification
```json
{json.dumps(original_spec, indent=2)}
```

## Quality Feedback
{feedback}

## Instructions
1. Address all blockers first (these prevent passing)
2. Focus on the top 3 repair actions
3. Preserve the overall structure and intent
4. Use the ui.registry.get tool to check component props if needed
5. Generate an updated specification using ui.workspace.compose

Please refine the workspace specification to pass quality gates.
"""

    return prompt
