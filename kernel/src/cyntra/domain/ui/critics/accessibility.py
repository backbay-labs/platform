"""
Accessibility Critic

Evaluates WCAG compliance using axe-core results or computed checks.

Signals:
- Contrast ratios (text, UI components)
- Image alt text presence
- Form labeling
- Interactive element accessibility
- Keyboard navigation support

This integrates with axe-core output from Playwright or similar tools.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from ..config import AccessibilityCriticConfig
from .base import BaseCritic, UICriticResult

logger = logging.getLogger(__name__)


class AccessibilityCritic(BaseCritic):
    """
    Accessibility critic for WCAG compliance evaluation.

    Evaluates axe-core results or performs heuristic checks.
    This critic has higher weight in the final score because
    accessibility is non-negotiable.
    """

    def __init__(self, config: AccessibilityCriticConfig | None = None):
        super().__init__(config)
        self.config = config or AccessibilityCriticConfig()

    @property
    def name(self) -> str:
        return "accessibility"

    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """
        Evaluate accessibility compliance.

        For full analysis, css_data should include axe-core results:
        {
            "axe_results": {
                "violations": [
                    {
                        "id": "color-contrast",
                        "impact": "serious",
                        "nodes": [...]
                    }
                ],
                "passes": [...],
                "incomplete": [...]
            }
        }
        """
        if not screenshot_path.exists():
            return self._create_stub_result(screenshot_path, "Screenshot not found")

        issues: list[str] = []
        suggestions: list[str] = []
        fail_codes: list[str] = []
        metrics: dict[str, float] = {}

        if css_data and "axe_results" in css_data:
            score = self._evaluate_axe_results(
                css_data["axe_results"],
                issues,
                suggestions,
                fail_codes,
                metrics,
            )
        else:
            # No axe results - provide stub with instructions
            issues.append("axe-core results not available")
            suggestions.append(
                "Run axe-core via Playwright: "
                "await page.evaluate(() => axe.run())"
            )
            score = 0.5  # Neutral score without data

        # Check for critical failures
        has_critical = any(
            code.startswith("ACCESSIBILITY_CRITICAL") for code in fail_codes
        )
        passed = score >= 0.60 and not has_critical

        return self._create_result(
            score=score,
            passed=passed,
            screenshot_path=screenshot_path,
            metrics=metrics,
            fail_codes=fail_codes,
            issues=issues,
            suggestions=suggestions,
            determinism={"axe_based": "axe_results" in (css_data or {})},
            model_info={"analyzer": "axe-core"},
        )

    def _evaluate_axe_results(
        self,
        axe_results: dict[str, Any],
        issues: list[str],
        suggestions: list[str],
        fail_codes: list[str],
        metrics: dict[str, float],
    ) -> float:
        """Evaluate axe-core results."""
        violations = axe_results.get("violations", [])
        passes = axe_results.get("passes", [])

        # Count by impact level
        critical = []
        serious = []
        moderate = []
        minor = []

        for v in violations:
            rule_id = v.get("id", "unknown")
            impact = v.get("impact", "minor")
            node_count = len(v.get("nodes", []))

            # Only check rules we care about
            if self.config.rules and rule_id not in self.config.rules:
                continue

            if impact == "critical":
                critical.append((rule_id, node_count))
            elif impact == "serious":
                serious.append((rule_id, node_count))
            elif impact == "moderate":
                moderate.append((rule_id, node_count))
            else:
                minor.append((rule_id, node_count))

        metrics["violations_critical"] = len(critical)
        metrics["violations_serious"] = len(serious)
        metrics["violations_moderate"] = len(moderate)
        metrics["violations_minor"] = len(minor)
        metrics["passes"] = len(passes)

        # Generate issues and fail codes
        if critical:
            for rule_id, count in critical:
                issues.append(f"Critical a11y violation: {rule_id} ({count} elements)")
                fail_codes.append(f"ACCESSIBILITY_CRITICAL_{rule_id.upper()}")

        if serious:
            for rule_id, count in serious:
                issues.append(f"Serious a11y violation: {rule_id} ({count} elements)")
                if self.config.fail_on_serious:
                    fail_codes.append(f"ACCESSIBILITY_SERIOUS_{rule_id.upper()}")

        if moderate and self.config.fail_on_moderate:
            for rule_id, count in moderate:
                issues.append(f"Moderate a11y violation: {rule_id} ({count} elements)")
                fail_codes.append(f"ACCESSIBILITY_MODERATE_{rule_id.upper()}")

        # Calculate score
        # Critical = -0.3, Serious = -0.15, Moderate = -0.05, Minor = -0.02
        penalty = (
            len(critical) * 0.30 +
            len(serious) * 0.15 +
            len(moderate) * 0.05 +
            len(minor) * 0.02
        )
        score = max(0.0, 1.0 - penalty)

        # Suggestions based on common violations
        common_fixes = {
            "color-contrast": "Increase text/background contrast to WCAG AA (4.5:1)",
            "image-alt": "Add descriptive alt text to images",
            "label": "Associate form inputs with labels",
            "link-name": "Add descriptive text to links",
            "button-name": "Add accessible names to buttons",
        }

        for rule_id, _ in critical + serious:
            if rule_id in common_fixes:
                suggestions.append(common_fixes[rule_id])

        return score
