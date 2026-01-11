"""
Theme Analytics System

Provides insights on theme usage, gate pass rates, and performance patterns.

Features:
- Gate result aggregation across runs
- Per-critic performance analysis
- Trend detection over time
- Theme comparison metrics
- Actionable recommendations

Usage:
    from cyntra.fab.theme_analytics import ThemeAnalytics

    analytics = ThemeAnalytics(data_dir=Path(".cyntra/runs"))
    report = analytics.generate_theme_report("cyntra_sigil")
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta, UTC
from pathlib import Path
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)


@dataclass
class CriticStats:
    """Statistics for a single critic."""

    critic_name: str
    total_runs: int
    pass_count: int
    fail_count: int
    avg_score: float
    min_score: float
    max_score: float
    score_trend: float  # Positive = improving, negative = declining
    common_violations: list[tuple[str, int]]  # (violation, count)
    common_warnings: list[tuple[str, int]]


@dataclass
class ThemeStats:
    """Aggregate statistics for a theme."""

    theme_id: str
    total_runs: int
    overall_pass_rate: float
    avg_score: float
    score_std: float

    # Per-critic breakdown
    critic_stats: list[CriticStats]

    # Time-based trends
    weekly_pass_rates: list[tuple[str, float]]  # (week_start, rate)
    score_trend: float  # Overall score trend

    # Problem areas
    weakest_critics: list[str]
    most_common_violations: list[tuple[str, int]]

    # Recommendations
    recommendations: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "theme_id": self.theme_id,
            "total_runs": self.total_runs,
            "overall_pass_rate": self.overall_pass_rate,
            "avg_score": self.avg_score,
            "score_std": self.score_std,
            "critic_stats": [
                {
                    "critic_name": c.critic_name,
                    "total_runs": c.total_runs,
                    "pass_count": c.pass_count,
                    "fail_count": c.fail_count,
                    "avg_score": c.avg_score,
                    "min_score": c.min_score,
                    "max_score": c.max_score,
                    "score_trend": c.score_trend,
                    "common_violations": c.common_violations,
                    "common_warnings": c.common_warnings,
                }
                for c in self.critic_stats
            ],
            "weekly_pass_rates": self.weekly_pass_rates,
            "score_trend": self.score_trend,
            "weakest_critics": self.weakest_critics,
            "most_common_violations": self.most_common_violations,
            "recommendations": self.recommendations,
        }


@dataclass
class ComparisonReport:
    """Comparison between multiple themes."""

    themes: list[str]
    metrics: dict[str, dict[str, float]]  # theme_id -> metric_name -> value
    rankings: dict[str, list[str]]  # metric_name -> ranked theme_ids
    recommendations: list[str]


@dataclass
class GateRun:
    """Parsed gate run data."""

    run_id: str
    theme_id: str
    timestamp: datetime
    overall_score: float
    passed: bool
    critics: list[dict]


class ThemeAnalytics:
    """
    Analyzes theme performance across gate runs.
    """

    def __init__(
        self,
        data_dir: Path | None = None,
    ):
        """
        Initialize analytics with data directory.

        Args:
            data_dir: Directory containing run data (.cyntra/runs/)
        """
        self.data_dir = data_dir or Path(".cyntra/runs")
        self._runs_cache: dict[str, list[GateRun]] = {}

    def _load_runs(self, theme_id: str | None = None) -> list[GateRun]:
        """Load gate runs, optionally filtered by theme."""
        if theme_id and theme_id in self._runs_cache:
            return self._runs_cache[theme_id]

        runs = []

        # Scan run directories for gate results
        if not self.data_dir.exists():
            return runs

        for run_dir in self.data_dir.iterdir():
            if not run_dir.is_dir():
                continue

            # Look for gate result files
            gate_files = list(run_dir.glob("*gate*.json")) + list(run_dir.glob("*verdict*.json"))

            for gate_file in gate_files:
                try:
                    with open(gate_file) as f:
                        data = json.load(f)

                    run = GateRun(
                        run_id=run_dir.name,
                        theme_id=data.get("theme_id", "unknown"),
                        timestamp=datetime.fromisoformat(
                            data.get("timestamp", datetime.now(UTC).isoformat())
                        ),
                        overall_score=data.get("overall_score", 0.0),
                        passed=data.get("passed", False),
                        critics=data.get("critics", []),
                    )

                    if theme_id is None or run.theme_id == theme_id:
                        runs.append(run)

                except (json.JSONDecodeError, KeyError, ValueError) as e:
                    logger.debug(f"Skipping invalid gate file {gate_file}: {e}")

        # Sort by timestamp
        runs.sort(key=lambda r: r.timestamp)

        if theme_id:
            self._runs_cache[theme_id] = runs

        return runs

    def _compute_critic_stats(self, runs: list[GateRun], critic_name: str) -> CriticStats:
        """Compute stats for a specific critic across runs."""
        scores = []
        pass_count = 0
        violations: dict[str, int] = {}
        warnings: dict[str, int] = {}

        for run in runs:
            for critic in run.critics:
                if critic.get("name") == critic_name:
                    score = critic.get("score", 0.0)
                    scores.append((run.timestamp, score))

                    if critic.get("passed", False):
                        pass_count += 1

                    for v in critic.get("violations", []):
                        violations[v] = violations.get(v, 0) + 1

                    for w in critic.get("warnings", []):
                        warnings[w] = warnings.get(w, 0) + 1

        if not scores:
            return CriticStats(
                critic_name=critic_name,
                total_runs=0,
                pass_count=0,
                fail_count=0,
                avg_score=0.0,
                min_score=0.0,
                max_score=0.0,
                score_trend=0.0,
                common_violations=[],
                common_warnings=[],
            )

        score_values = [s[1] for s in scores]

        # Compute trend (linear regression slope)
        if len(scores) >= 3:
            x = np.arange(len(scores))
            y = np.array(score_values)
            slope = np.polyfit(x, y, 1)[0]
            trend = float(slope)
        else:
            trend = 0.0

        return CriticStats(
            critic_name=critic_name,
            total_runs=len(scores),
            pass_count=pass_count,
            fail_count=len(scores) - pass_count,
            avg_score=float(np.mean(score_values)),
            min_score=float(np.min(score_values)),
            max_score=float(np.max(score_values)),
            score_trend=trend,
            common_violations=sorted(violations.items(), key=lambda x: -x[1])[:5],
            common_warnings=sorted(warnings.items(), key=lambda x: -x[1])[:5],
        )

    def generate_theme_report(self, theme_id: str) -> ThemeStats:
        """
        Generate comprehensive analytics report for a theme.

        Args:
            theme_id: Theme to analyze

        Returns:
            ThemeStats with all metrics
        """
        runs = self._load_runs(theme_id)

        if not runs:
            return ThemeStats(
                theme_id=theme_id,
                total_runs=0,
                overall_pass_rate=0.0,
                avg_score=0.0,
                score_std=0.0,
                critic_stats=[],
                weekly_pass_rates=[],
                score_trend=0.0,
                weakest_critics=[],
                most_common_violations=[],
                recommendations=["No data available - run some gate checks first."],
            )

        # Overall stats
        scores = [r.overall_score for r in runs]
        pass_count = sum(1 for r in runs if r.passed)

        # Weekly pass rates
        weekly_rates = self._compute_weekly_rates(runs)

        # Score trend
        if len(scores) >= 3:
            x = np.arange(len(scores))
            slope = np.polyfit(x, np.array(scores), 1)[0]
            score_trend = float(slope)
        else:
            score_trend = 0.0

        # Collect all critic names
        all_critics = set()
        for run in runs:
            for critic in run.critics:
                all_critics.add(critic.get("name", "unknown"))

        # Compute per-critic stats
        critic_stats = [self._compute_critic_stats(runs, name) for name in all_critics]

        # Find weakest critics (lowest pass rate)
        weakest = sorted(critic_stats, key=lambda c: c.pass_count / max(c.total_runs, 1))[:3]
        weakest_critics = [c.critic_name for c in weakest if c.total_runs > 0]

        # Aggregate violations
        all_violations: dict[str, int] = {}
        for cs in critic_stats:
            for v, count in cs.common_violations:
                all_violations[v] = all_violations.get(v, 0) + count

        most_common = sorted(all_violations.items(), key=lambda x: -x[1])[:5]

        # Generate recommendations
        recommendations = self._generate_recommendations(
            pass_rate=pass_count / len(runs),
            score_trend=score_trend,
            weakest_critics=weakest_critics,
            common_violations=most_common,
        )

        return ThemeStats(
            theme_id=theme_id,
            total_runs=len(runs),
            overall_pass_rate=pass_count / len(runs),
            avg_score=float(np.mean(scores)),
            score_std=float(np.std(scores)),
            critic_stats=critic_stats,
            weekly_pass_rates=weekly_rates,
            score_trend=score_trend,
            weakest_critics=weakest_critics,
            most_common_violations=most_common,
            recommendations=recommendations,
        )

    def _compute_weekly_rates(self, runs: list[GateRun]) -> list[tuple[str, float]]:
        """Compute pass rates by week."""
        if not runs:
            return []

        # Group by week
        weekly: dict[str, list[bool]] = {}

        for run in runs:
            # Get week start (Monday)
            week_start = run.timestamp - timedelta(days=run.timestamp.weekday())
            week_key = week_start.strftime("%Y-%m-%d")

            if week_key not in weekly:
                weekly[week_key] = []
            weekly[week_key].append(run.passed)

        # Compute rates
        rates = []
        for week, passed_list in sorted(weekly.items()):
            rate = sum(passed_list) / len(passed_list)
            rates.append((week, rate))

        return rates

    def _generate_recommendations(
        self,
        pass_rate: float,
        score_trend: float,
        weakest_critics: list[str],
        common_violations: list[tuple[str, int]],
    ) -> list[str]:
        """Generate actionable recommendations."""
        recommendations = []

        # Pass rate recommendations
        if pass_rate < 0.5:
            recommendations.append(
                "Critical: Pass rate below 50%. Consider reviewing theme configuration."
            )
        elif pass_rate < 0.7:
            recommendations.append(
                "Pass rate is moderate. Focus on the weakest critics for improvement."
            )
        else:
            recommendations.append(
                "Good pass rate. Consider tightening thresholds for higher quality."
            )

        # Trend recommendations
        if score_trend < -0.01:
            recommendations.append(
                "Warning: Scores trending downward. Recent changes may have degraded quality."
            )
        elif score_trend > 0.01:
            recommendations.append(
                "Positive: Scores trending upward. Keep up the good work!"
            )

        # Critic-specific recommendations
        for critic in weakest_critics[:2]:
            recommendations.append(
                f"Focus area: {critic} has low pass rate. Review theme constraints for this critic."
            )

        # Violation-specific recommendations
        for violation, count in common_violations[:2]:
            recommendations.append(
                f"Common issue: '{violation}' occurred {count} times. Address this pattern."
            )

        return recommendations

    def compare_themes(self, theme_ids: list[str]) -> ComparisonReport:
        """
        Compare multiple themes across metrics.

        Args:
            theme_ids: List of themes to compare

        Returns:
            ComparisonReport with rankings
        """
        metrics: dict[str, dict[str, float]] = {}

        for theme_id in theme_ids:
            stats = self.generate_theme_report(theme_id)
            metrics[theme_id] = {
                "pass_rate": stats.overall_pass_rate,
                "avg_score": stats.avg_score,
                "score_std": stats.score_std,
                "score_trend": stats.score_trend,
                "total_runs": float(stats.total_runs),
            }

        # Generate rankings for each metric
        rankings: dict[str, list[str]] = {}

        for metric_name in ["pass_rate", "avg_score", "score_trend"]:
            ranked = sorted(theme_ids, key=lambda t: metrics[t][metric_name], reverse=True)
            rankings[metric_name] = ranked

        # Lower is better for std
        rankings["score_std"] = sorted(theme_ids, key=lambda t: metrics[t]["score_std"])

        # Recommendations
        recommendations = []

        best_overall = rankings["pass_rate"][0]
        recommendations.append(f"Best pass rate: {best_overall}")

        most_consistent = rankings["score_std"][0]
        recommendations.append(f"Most consistent: {most_consistent}")

        most_improving = rankings["score_trend"][0]
        if metrics[most_improving]["score_trend"] > 0:
            recommendations.append(f"Most improving: {most_improving}")

        return ComparisonReport(
            themes=theme_ids,
            metrics=metrics,
            rankings=rankings,
            recommendations=recommendations,
        )

    def get_recent_runs(
        self,
        theme_id: str | None = None,
        limit: int = 10,
    ) -> list[dict[str, Any]]:
        """
        Get recent gate runs with summary info.

        Args:
            theme_id: Optional filter by theme
            limit: Maximum number of runs to return

        Returns:
            List of run summaries
        """
        runs = self._load_runs(theme_id)
        runs = sorted(runs, key=lambda r: r.timestamp, reverse=True)[:limit]

        return [
            {
                "run_id": r.run_id,
                "theme_id": r.theme_id,
                "timestamp": r.timestamp.isoformat(),
                "overall_score": r.overall_score,
                "passed": r.passed,
                "critic_count": len(r.critics),
            }
            for r in runs
        ]

    def export_report(
        self,
        theme_id: str,
        output_path: Path,
        format: str = "json",
    ) -> None:
        """
        Export analytics report to file.

        Args:
            theme_id: Theme to export
            output_path: Output file path
            format: Output format (json, markdown)
        """
        stats = self.generate_theme_report(theme_id)

        if format == "json":
            with open(output_path, "w") as f:
                json.dump(stats.to_dict(), f, indent=2)

        elif format == "markdown":
            md = self._generate_markdown_report(stats)
            with open(output_path, "w") as f:
                f.write(md)

    def _generate_markdown_report(self, stats: ThemeStats) -> str:
        """Generate markdown format report."""
        lines = [
            f"# Theme Analytics: {stats.theme_id}",
            "",
            "## Overview",
            "",
            f"- **Total Runs:** {stats.total_runs}",
            f"- **Pass Rate:** {stats.overall_pass_rate:.1%}",
            f"- **Average Score:** {stats.avg_score:.2f}",
            f"- **Score Trend:** {'↑' if stats.score_trend > 0 else '↓' if stats.score_trend < 0 else '→'} {abs(stats.score_trend):.4f}",
            "",
            "## Critic Breakdown",
            "",
            "| Critic | Pass Rate | Avg Score | Trend |",
            "|--------|-----------|-----------|-------|",
        ]

        for cs in sorted(stats.critic_stats, key=lambda c: c.avg_score):
            pass_rate = cs.pass_count / max(cs.total_runs, 1)
            trend = "↑" if cs.score_trend > 0 else "↓" if cs.score_trend < 0 else "→"
            lines.append(
                f"| {cs.critic_name} | {pass_rate:.1%} | {cs.avg_score:.2f} | {trend} |"
            )

        lines.extend(
            [
                "",
                "## Top Issues",
                "",
            ]
        )

        for violation, count in stats.most_common_violations:
            lines.append(f"- {violation} ({count} occurrences)")

        lines.extend(
            [
                "",
                "## Recommendations",
                "",
            ]
        )

        for rec in stats.recommendations:
            lines.append(f"- {rec}")

        return "\n".join(lines)


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print("Usage: python -m cyntra.fab.theme_analytics <theme_id> [data_dir]")
        sys.exit(1)

    theme_id = sys.argv[1]
    data_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None

    analytics = ThemeAnalytics(data_dir=data_dir)
    report = analytics.generate_theme_report(theme_id)

    print(json.dumps(report.to_dict(), indent=2))
