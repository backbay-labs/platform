"""
Spacing Critic

Evaluates layout consistency, grid adherence, and visual rhythm.

Signals:
- Grid adherence (default: 4px base, allowing 4, 8, 12, 16, 20, 24...)
- Element alignment consistency
- Vertical rhythm (baseline grid)
- Whitespace balance

This is primarily geometric/rule-based analysis.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from ..config import SpacingCriticConfig
from .base import BaseCritic, UICriticResult

logger = logging.getLogger(__name__)


class SpacingCritic(BaseCritic):
    """
    Spacing critic for layout consistency evaluation.

    Evaluates:
    1. Grid adherence (4px base by default, configurable)
    2. Element alignment
    3. Consistent spacing patterns
    4. Visual rhythm and balance
    """

    def __init__(self, config: SpacingCriticConfig | None = None):
        super().__init__(config)
        self.config = config or SpacingCriticConfig()

    @property
    def name(self) -> str:
        return "spacing"

    def evaluate(
        self,
        screenshot_path: Path,
        *,
        html_path: Path | None = None,
        css_data: dict[str, Any] | None = None,
        url: str | None = None,
    ) -> UICriticResult:
        """
        Evaluate spacing and layout consistency.

        For full analysis, css_data should include:
        {
            "element_bounds": [{"x": 16, "y": 24, "width": 200, "height": 48}],
            "margins": [8, 16, 24, 32],
            "paddings": [8, 12, 16, 24],
            "gaps": [8, 16, 24],
        }
        """
        if not screenshot_path.exists():
            return self._create_stub_result(screenshot_path, "Screenshot not found")

        issues: list[str] = []
        suggestions: list[str] = []
        fail_codes: list[str] = []
        metrics: dict[str, float] = {}

        grid_score = 1.0
        alignment_score = 1.0
        rhythm_score = 1.0

        if css_data:
            # Check grid adherence
            grid_score = self._check_grid_adherence(css_data, issues, fail_codes, metrics)

            # Check alignment
            alignment_score = self._check_alignment(css_data, issues, fail_codes, metrics)

            # Check visual rhythm
            if self.config.check_visual_rhythm:
                rhythm_score = self._check_rhythm(css_data, issues, fail_codes, metrics)

        else:
            issues.append("CSS/layout data not available for spacing analysis")
            # TODO: Implement edge detection based spacing analysis from screenshot

        # Aggregate score
        score = (grid_score * 0.4 + alignment_score * 0.35 + rhythm_score * 0.25)
        passed = score >= self.config.grid_adherence_min

        if not passed:
            if self.config.grid_base_px == 4:
                suggestions.append(
                    "Use consistent 4px grid spacing. "
                    "Common values: 4, 8, 12, 16, 20, 24, 32, 40, 48px"
                )
            else:
                suggestions.append(
                    f"Use consistent {self.config.grid_base_px}px grid spacing. "
                    f"Common values: multiples of {self.config.grid_base_px}px"
                )

        return self._create_result(
            score=score,
            passed=passed,
            screenshot_path=screenshot_path,
            metrics=metrics,
            fail_codes=fail_codes,
            issues=issues,
            suggestions=suggestions,
            determinism={"rule_based": True},
            model_info={"analyzer": "geometric-v1"},
        )

    def _check_grid_adherence(
        self,
        css_data: dict[str, Any],
        issues: list[str],
        fail_codes: list[str],
        metrics: dict[str, float],
    ) -> float:
        """Check if spacing values align to the grid."""
        grid = self.config.grid_base_px
        all_values: list[int] = []

        # Collect all spacing values
        all_values.extend(css_data.get("margins", []))
        all_values.extend(css_data.get("paddings", []))
        all_values.extend(css_data.get("gaps", []))

        if not all_values:
            return 1.0

        # Check adherence (allow 0 and values divisible by grid)
        on_grid = sum(1 for v in all_values if v == 0 or v % grid == 0)
        adherence = on_grid / len(all_values)

        metrics["grid_adherence"] = adherence
        metrics["spacing_values_total"] = len(all_values)
        metrics["spacing_values_on_grid"] = on_grid

        if adherence < self.config.grid_adherence_min:
            off_grid = [v for v in all_values if v != 0 and v % grid != 0]
            unique_off = sorted(set(off_grid))[:5]
            issues.append(
                f"Grid adherence: {adherence:.0%} (min: {self.config.grid_adherence_min:.0%}). "
                f"Off-grid values: {unique_off}"
            )
            fail_codes.append("SPACING_GRID_VIOLATION")

        return adherence

    def _check_alignment(
        self,
        css_data: dict[str, Any],
        issues: list[str],
        fail_codes: list[str],
        metrics: dict[str, float],
    ) -> float:
        """Check element alignment consistency."""
        bounds = css_data.get("element_bounds", [])

        if len(bounds) < 2:
            return 1.0

        # Extract x positions (left edges)
        x_positions = [b.get("x", 0) for b in bounds]
        tolerance = self.config.alignment_tolerance_px

        # Find alignment groups (elements that share similar x positions)
        alignment_groups: list[list[int]] = []
        for x in x_positions:
            found = False
            for group in alignment_groups:
                if any(abs(x - gx) <= tolerance for gx in group):
                    group.append(x)
                    found = True
                    break
            if not found:
                alignment_groups.append([x])

        # Score based on grouping (more elements aligned = better)
        largest_group = max(len(g) for g in alignment_groups) if alignment_groups else 0
        alignment_ratio = largest_group / len(x_positions) if x_positions else 1.0

        metrics["alignment_ratio"] = alignment_ratio
        metrics["alignment_groups"] = len(alignment_groups)

        if alignment_ratio < 0.5:
            issues.append(
                f"Poor element alignment: {len(alignment_groups)} different x-positions "
                f"for {len(bounds)} elements"
            )
            fail_codes.append("SPACING_MISALIGNMENT")

        return alignment_ratio

    def _check_rhythm(
        self,
        css_data: dict[str, Any],
        issues: list[str],
        fail_codes: list[str],
        metrics: dict[str, float],
    ) -> float:
        """Check visual rhythm (consistent spacing between elements)."""
        bounds = css_data.get("element_bounds", [])

        if len(bounds) < 3:
            return 1.0

        # Calculate vertical gaps between consecutive elements
        sorted_bounds = sorted(bounds, key=lambda b: b.get("y", 0))
        gaps = []
        for i in range(len(sorted_bounds) - 1):
            curr = sorted_bounds[i]
            next_elem = sorted_bounds[i + 1]
            gap = next_elem.get("y", 0) - (curr.get("y", 0) + curr.get("height", 0))
            if gap > 0:  # Only positive gaps (non-overlapping)
                gaps.append(gap)

        if not gaps:
            return 1.0

        # Check consistency (low variance = good rhythm)
        avg_gap = sum(gaps) / len(gaps)
        variance = sum((g - avg_gap) ** 2 for g in gaps) / len(gaps)
        std_dev = variance ** 0.5

        # Normalize: lower coefficient of variation = better rhythm
        cv = std_dev / avg_gap if avg_gap > 0 else 0
        rhythm_score = max(0, 1 - cv)  # CV of 0 = perfect, CV of 1+ = poor

        metrics["rhythm_score"] = rhythm_score
        metrics["gap_variance"] = variance

        if rhythm_score < 0.5:
            issues.append(f"Inconsistent vertical rhythm: gap variance {variance:.1f}px²")
            fail_codes.append("SPACING_IRREGULAR_RHYTHM")

        return rhythm_score
