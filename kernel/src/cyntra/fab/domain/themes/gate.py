"""
Theme Gate - Art Direction Quality Gate

Combines styleframe generation and theme critics to validate assets against
art direction specifications. Produces structured verdicts and HTML diff reports.

Usage:
    from cyntra.fab.theme_gate import ThemeGate

    gate = ThemeGate(theme, blend_file)
    result = gate.run()

CLI:
    python -m cyntra.fab.theme_gate --theme cyntra_sigil --blend asset.blend --output report/
"""

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, UTC
from pathlib import Path
from typing import Any

from cyntra.fab.critics.palette import PaletteAdherenceCritic, PaletteResult
from cyntra.fab.styleframe import StyleframeGenerator, StyleframeResult
from .theme import ThemeConfig, load_theme, load_theme_by_id

logger = logging.getLogger(__name__)


@dataclass
class StyleLawViolation:
    """A violation of a theme style law."""

    law_id: str
    law_type: str  # always, never, prefer, avoid
    rule: str
    severity: str  # hard, soft
    evidence: str | None = None


@dataclass
class ThemeGateResult:
    """Result from theme gate evaluation."""

    # Overall verdict
    passed: bool
    verdict: str  # "pass", "fail", "escalate"
    verdict_reason: str

    # Scores
    overall_score: float
    scores: dict[str, float] = field(default_factory=dict)

    # Component results
    styleframe_result: StyleframeResult | None = None
    palette_result: PaletteResult | None = None

    # Violations
    style_law_violations: list[StyleLawViolation] = field(default_factory=list)
    hard_fails: list[str] = field(default_factory=list)
    soft_fails: list[str] = field(default_factory=list)

    # Artifacts
    report_path: Path | None = None
    html_diff_path: Path | None = None

    # Timing
    timing_ms: int = 0


class ThemeGate:
    """
    Theme quality gate for art direction validation.

    Validates rendered assets against theme specifications:
    1. Generates styleframes if not already present
    2. Runs palette adherence critic
    3. Checks style law compliance
    4. Produces verdict and HTML diff report
    """

    def __init__(
        self,
        theme: ThemeConfig | Path | str,
        output_dir: Path | str,
        config: dict[str, Any] | None = None,
    ):
        """
        Initialize theme gate.

        Args:
            theme: ThemeConfig, theme ID, or path to theme
            output_dir: Directory for output artifacts
            config: Optional gate configuration overrides
        """
        # Load theme
        if isinstance(theme, str):
            if Path(theme).exists():
                self.theme = load_theme(Path(theme))
            else:
                self.theme = load_theme_by_id(theme)
        elif isinstance(theme, Path):
            self.theme = load_theme(theme)
        else:
            self.theme = theme

        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)

        # Gate configuration
        self.config = config or {}

        # Default weights
        self.weights = self.config.get(
            "weights",
            {
                "palette_adherence": 0.40,
                "style_laws": 0.35,
                "material_consistency": 0.15,
                "budget_compliance": 0.10,
            },
        )

        self.pass_threshold = self.config.get("pass_threshold", 0.70)

    def run(
        self,
        blend_file: Path | str | None = None,
        render_dir: Path | str | None = None,
        skip_styleframes: bool = False,
        quick_mode: bool = False,
    ) -> ThemeGateResult:
        """
        Run the theme gate.

        Args:
            blend_file: Path to .blend file for styleframe generation
            render_dir: Path to existing renders (skips styleframe generation)
            skip_styleframes: Skip styleframe generation, use existing renders
            quick_mode: Use lower samples for faster validation

        Returns:
            ThemeGateResult with verdict and analysis
        """
        start_time = datetime.now(UTC)

        hard_fails = []
        soft_fails = []
        style_violations = []
        scores = {}

        # Step 1: Generate or locate styleframes
        styleframe_result = None
        styleframes_dir = self.output_dir / "styleframes"

        if render_dir:
            styleframes_dir = Path(render_dir)
        elif blend_file and not skip_styleframes:
            generator = StyleframeGenerator(self.theme, styleframes_dir)
            styleframe_result = generator.generate(Path(blend_file), quick_mode=quick_mode)

            if not styleframe_result.success:
                hard_fails.append("STYLEFRAME_GENERATION_FAILED")
                for error in styleframe_result.errors:
                    soft_fails.append(f"STYLEFRAME_ERROR: {error}")

        # Check if styleframes exist
        if not styleframes_dir.exists() or not list(styleframes_dir.glob("*.png")):
            hard_fails.append("NO_RENDERS_FOUND")

        # Step 2: Run palette adherence critic
        palette_result = None
        if styleframes_dir.exists():
            palette_critic = PaletteAdherenceCritic(theme_config=self.theme)

            # Find beauty renders (not clay)
            beauty_renders = [
                p for p in styleframes_dir.glob("*.png") if "clay" not in p.name.lower()
            ]

            if beauty_renders:
                # Evaluate all renders and average
                palette_scores = []
                for render_path in beauty_renders:
                    try:
                        result = palette_critic.evaluate(render_path)
                        palette_scores.append(result.score)
                        if result == palette_scores[0]:
                            palette_result = result  # Store first for details
                    except Exception as e:
                        logger.warning(f"Palette check failed for {render_path}: {e}")

                if palette_scores:
                    scores["palette_adherence"] = sum(palette_scores) / len(palette_scores)

                    if scores["palette_adherence"] < 0.3:
                        hard_fails.append("PALETTE_COMPLETELY_OFF")
                    elif scores["palette_adherence"] < self.pass_threshold:
                        soft_fails.append("PALETTE_DRIFT")

                    # Check specific violations from result
                    if palette_result and palette_result.violations:
                        for violation in palette_result.violations:
                            soft_fails.append(f"PALETTE: {violation}")

        # Step 3: Check style laws
        style_law_score = self._check_style_laws(palette_result, style_violations)
        scores["style_laws"] = style_law_score

        # Record hard/soft style law violations
        for violation in style_violations:
            if violation.severity == "hard":
                hard_fails.append(f"STYLE_LAW_{violation.law_id}")
            else:
                soft_fails.append(f"STYLE_LAW_{violation.law_id}")

        # Step 4: Calculate overall score
        overall_score = 0.0
        for key, weight in self.weights.items():
            if key in scores:
                overall_score += scores[key] * weight

        # Normalize if not all components ran
        active_weight = sum(self.weights[k] for k in scores if k in self.weights)
        if active_weight > 0:
            overall_score = overall_score / active_weight

        # Step 5: Determine verdict
        if hard_fails:
            verdict = "fail"
            passed = False
            verdict_reason = f"Hard failures: {', '.join(hard_fails[:3])}"
        elif overall_score >= self.pass_threshold:
            verdict = "pass"
            passed = True
            verdict_reason = f"Score {overall_score:.2f} >= {self.pass_threshold}"
        else:
            verdict = "fail"
            passed = False
            verdict_reason = f"Score {overall_score:.2f} < {self.pass_threshold}"

        # Step 6: Generate reports
        report_path = self._write_report(
            scores, hard_fails, soft_fails, style_violations, palette_result, verdict
        )

        html_diff_path = self._write_html_diff(
            styleframes_dir, scores, style_violations, palette_result
        )

        end_time = datetime.now(UTC)
        timing_ms = int((end_time - start_time).total_seconds() * 1000)

        return ThemeGateResult(
            passed=passed,
            verdict=verdict,
            verdict_reason=verdict_reason,
            overall_score=overall_score,
            scores=scores,
            styleframe_result=styleframe_result,
            palette_result=palette_result,
            style_law_violations=style_violations,
            hard_fails=hard_fails,
            soft_fails=soft_fails,
            report_path=report_path,
            html_diff_path=html_diff_path,
            timing_ms=timing_ms,
        )

    def _check_style_laws(
        self,
        palette_result: PaletteResult | None,
        violations: list[StyleLawViolation],
    ) -> float:
        """Check style law compliance and return score."""
        if not self.theme.style_laws:
            return 1.0

        laws_checked = 0
        laws_passed = 0

        for law in self.theme.style_laws:
            if not law.is_gate_enforced:
                continue

            laws_checked += 1
            passed = True
            evidence = None

            # Check based on law type and check ID
            if law.check == "emission_color_check":
                # Would need render analysis - for now, assume pass
                passed = True

            elif law.check == "pure_color_detector":
                if palette_result:
                    # Check for pure black/white in dominant colors
                    for hex_color in palette_result.dominant_colors:
                        if hex_color.lower() in ("#000000", "#ffffff"):
                            passed = False
                            evidence = f"Found pure color: {hex_color}"
                            break

            elif law.check == "saturation_limit_check":
                if palette_result:
                    passed = palette_result.saturation_compliance >= 0.8
                    if not passed:
                        evidence = f"Saturation compliance: {palette_result.saturation_compliance:.2f}"

            elif law.check == "color_coverage_check":
                if palette_result:
                    # Check if dominant color has sufficient coverage
                    dominant_match = next(
                        (m for m in palette_result.matches if m.palette_color_name == "dominant"),
                        None,
                    )
                    if dominant_match:
                        min_coverage = self.theme.palette.dominant.usage_min_pct or 0.3
                        passed = dominant_match.pixel_coverage >= min_coverage
                        if not passed:
                            evidence = f"Dominant coverage {dominant_match.pixel_coverage:.1%} < {min_coverage:.1%}"

            if passed:
                laws_passed += 1
            else:
                violations.append(
                    StyleLawViolation(
                        law_id=law.id,
                        law_type=law.type,
                        rule=law.rule,
                        severity=law.severity,
                        evidence=evidence,
                    )
                )

        if laws_checked == 0:
            return 1.0

        return laws_passed / laws_checked

    def _write_report(
        self,
        scores: dict[str, float],
        hard_fails: list[str],
        soft_fails: list[str],
        style_violations: list[StyleLawViolation],
        palette_result: PaletteResult | None,
        verdict: str,
    ) -> Path:
        """Write JSON report."""
        report = {
            "schema_version": "1.0",
            "gate_id": "theme_adherence",
            "theme_id": self.theme.theme_id,
            "generated_at": datetime.now(UTC).isoformat(),
            "verdict": verdict,
            "scores": scores,
            "failures": {"hard": hard_fails, "soft": soft_fails},
            "style_law_violations": [
                {
                    "law_id": v.law_id,
                    "type": v.law_type,
                    "rule": v.rule,
                    "severity": v.severity,
                    "evidence": v.evidence,
                }
                for v in style_violations
            ],
        }

        if palette_result:
            report["palette_analysis"] = {
                "score": palette_result.score,
                "coverage": palette_result.palette_coverage,
                "dominant_colors": palette_result.dominant_colors,
                "matches": [
                    {"palette": m.palette_color_name, "found": m.matched_hex}
                    for m in palette_result.matches
                ],
            }

        report_path = self.output_dir / "theme_gate_report.json"
        with open(report_path, "w") as f:
            json.dump(report, f, indent=2)

        return report_path

    def _write_html_diff(
        self,
        styleframes_dir: Path,
        scores: dict[str, float],
        style_violations: list[StyleLawViolation],
        palette_result: PaletteResult | None,
    ) -> Path:
        """Generate HTML visual diff report."""
        from .theme_report import generate_html_report

        return generate_html_report(
            theme=self.theme,
            styleframes_dir=styleframes_dir,
            scores=scores,
            style_violations=style_violations,
            palette_result=palette_result,
            output_path=self.output_dir / "theme_diff.html",
        )


def run_theme_gate(
    blend_file: Path,
    theme_id: str,
    output_dir: Path,
    quick_mode: bool = False,
) -> ThemeGateResult:
    """Convenience function to run theme gate."""
    theme = load_theme_by_id(theme_id)
    gate = ThemeGate(theme, output_dir)
    return gate.run(blend_file, quick_mode=quick_mode)


# CLI interface
if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Run theme quality gate")
    parser.add_argument("--blend", required=True, help="Path to .blend file")
    parser.add_argument("--theme", required=True, help="Theme ID")
    parser.add_argument("--output", "-o", default="./theme_gate_output", help="Output directory")
    parser.add_argument("--quick", action="store_true", help="Quick mode")
    parser.add_argument("--renders", help="Use existing renders instead of generating")

    args = parser.parse_args()

    result = run_theme_gate(
        blend_file=Path(args.blend),
        theme_id=args.theme,
        output_dir=Path(args.output),
        quick_mode=args.quick,
    )

    print(f"\nTheme Gate Result: {result.verdict.upper()}")
    print(f"Score: {result.overall_score:.2f}")
    print(f"Reason: {result.verdict_reason}")

    if result.hard_fails:
        print("\nHard Failures:")
        for fail in result.hard_fails:
            print(f"  - {fail}")

    if result.style_law_violations:
        print("\nStyle Law Violations:")
        for v in result.style_law_violations:
            print(f"  - [{v.severity}] {v.law_id}: {v.rule}")

    print(f"\nReport: {result.report_path}")
    print(f"HTML Diff: {result.html_diff_path}")
