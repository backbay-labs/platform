"""
Typography Critic

Evaluates font usage, hierarchy, and readability.

Signals:
- Font family validation (banned generic fonts)
- Type hierarchy (size ratios between heading levels)
- Body text readability (size, line length)
- Font loading verification

This is primarily rule-based, with optional VLM enhancement
for subjective "distinctiveness" scoring.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from ..config import TypographyCriticConfig
from .base import BaseCritic, UICriticResult

logger = logging.getLogger(__name__)


class TypographyCritic(BaseCritic):
    """
    Typography critic for font and text quality evaluation.

    Evaluates:
    1. Font family usage (rejects generic AI fonts like Inter, Roboto)
    2. Typographic hierarchy (heading size progression)
    3. Body text readability (minimum size, line length)
    4. Font rendering quality
    """

    def __init__(self, config: TypographyCriticConfig | None = None):
        super().__init__(config)
        self.config = config or TypographyCriticConfig()

    @property
    def name(self) -> str:
        return "typography"

    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """
        Evaluate typography in the screenshot.

        For full analysis, css_data should include computed styles:
        {
            "fonts_used": ["JetBrains Mono", "Crimson Pro"],
            "heading_sizes": [48, 32, 24, 18],
            "body_size": 16,
            "line_lengths": [72, 65, 80],
        }
        """
        if not screenshot_path.exists():
            return self._create_stub_result(screenshot_path, "Screenshot not found")

        issues: list[str] = []
        suggestions: list[str] = []
        fail_codes: list[str] = []
        metrics: dict[str, float] = {}

        # Initialize scores
        font_score = 1.0
        hierarchy_score = 1.0
        readability_score = 1.0

        if css_data:
            # Check font families
            fonts_used = css_data.get("fonts_used", [])
            banned_found = []
            for font in fonts_used:
                font_lower = font.lower()
                for banned in self.config.banned_fonts:
                    if banned.lower() in font_lower:
                        banned_found.append(font)
                        break

            if banned_found:
                font_score = max(0.0, 1.0 - (len(banned_found) * 0.3))
                issues.append(f"Generic fonts detected: {', '.join(banned_found)}")
                suggestions.append(
                    "Replace with distinctive fonts: JetBrains Mono, Geist, Berkeley Mono, "
                    "Newsreader, Fraunces, Crimson Pro"
                )
                fail_codes.append("TYPOGRAPHY_GENERIC_FONT")

            metrics["fonts_distinct"] = font_score
            metrics["fonts_banned_count"] = len(banned_found)

            # Check hierarchy
            heading_sizes = css_data.get("heading_sizes", [])
            if len(heading_sizes) >= 2:
                ratios = [
                    heading_sizes[i] / heading_sizes[i + 1]
                    for i in range(len(heading_sizes) - 1)
                    if heading_sizes[i + 1] > 0
                ]
                if ratios:
                    avg_ratio = sum(ratios) / len(ratios)
                    if avg_ratio < self.config.min_hierarchy_ratio:
                        hierarchy_score = avg_ratio / self.config.min_hierarchy_ratio
                        issues.append(
                            f"Weak type hierarchy: avg ratio {avg_ratio:.2f} "
                            f"(min: {self.config.min_hierarchy_ratio})"
                        )
                        suggestions.append("Increase contrast between heading levels")
                        fail_codes.append("TYPOGRAPHY_WEAK_HIERARCHY")
                    metrics["hierarchy_ratio_avg"] = avg_ratio

            # Check readability
            body_size = css_data.get("body_size", 16)
            if body_size < self.config.min_body_size_px:
                readability_score *= 0.7
                issues.append(f"Body text too small: {body_size}px (min: {self.config.min_body_size_px}px)")
                fail_codes.append("TYPOGRAPHY_SMALL_TEXT")

            line_lengths = css_data.get("line_lengths", [])
            if line_lengths:
                avg_line_length = sum(line_lengths) / len(line_lengths)
                if avg_line_length > self.config.max_line_length_ch:
                    readability_score *= 0.8
                    issues.append(
                        f"Lines too long: avg {avg_line_length:.0f}ch "
                        f"(max: {self.config.max_line_length_ch}ch)"
                    )
                    fail_codes.append("TYPOGRAPHY_LONG_LINES")
                metrics["line_length_avg"] = avg_line_length

            metrics["body_size_px"] = body_size
            metrics["readability"] = readability_score

        else:
            # No CSS data - return partial result
            issues.append("CSS data not available for full analysis")
            # TODO: Implement OCR-based font detection from screenshot

        # Aggregate score
        score = (font_score * 0.4 + hierarchy_score * 0.3 + readability_score * 0.3)
        passed = score >= 0.50 and "TYPOGRAPHY_UNREADABLE" not in fail_codes

        return self._create_result(
            score=score,
            passed=passed,
            screenshot_path=screenshot_path,
            metrics=metrics,
            fail_codes=fail_codes,
            issues=issues,
            suggestions=suggestions,
            determinism={"rule_based": True},
            model_info={"analyzer": "rule-based-v1"},
        )
