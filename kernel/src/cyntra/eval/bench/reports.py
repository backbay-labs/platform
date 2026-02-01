"""
CyntraBench Reporting System.

Generates comparison reports, leaderboards, and detailed analysis.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field, asdict
from datetime import datetime
from pathlib import Path
from typing import Any, Literal

import structlog

from cyntra.eval.bench.schema import BenchmarkScore, ScenarioResult, Domain, Difficulty
from cyntra.eval.bench.scoring import (
    BenchmarkScorer,
    ScenarioMetadata,
    ScoreBreakdown,
    EloRatingSystem,
    AgentRating,
    compute_score_breakdown,
)

logger = structlog.get_logger()


@dataclass
class AgentComparison:
    """Comparison between two agents."""

    agent1_id: str
    agent2_id: str
    agent1_score: float
    agent2_score: float
    winner: str | None  # None if tie
    score_diff: float
    scenarios_compared: int
    agent1_wins: int
    agent2_wins: int
    ties: int


@dataclass
class LeaderboardEntry:
    """Entry in a leaderboard."""

    rank: int
    agent_id: str
    toolchain_id: str
    overall_score: float
    pass_rate: float
    avg_time_seconds: float
    avg_cost_usd: float
    total_scenarios: int
    elo_rating: float | None = None


@dataclass
class Leaderboard:
    """Complete leaderboard."""

    suite: str
    generated_at: str
    entries: list[LeaderboardEntry]
    total_agents: int
    total_scenarios: int


@dataclass
class ComparisonReport:
    """Detailed comparison report between agents."""

    title: str
    generated_at: str
    agents: list[str]
    suite: str

    # Summary
    winner: str | None
    summary: str

    # Per-agent breakdown
    agent_scores: dict[str, BenchmarkScore]
    agent_breakdowns: dict[str, ScoreBreakdown]

    # Head-to-head
    comparisons: list[AgentComparison]

    # Per-scenario details
    scenario_details: list[dict[str, Any]]


class ReportGenerator:
    """
    Generates benchmark reports.

    Supports:
    - Agent comparison reports
    - Leaderboard generation
    - Markdown and HTML output
    - JSON export for dashboards
    """

    def __init__(self, scorer: BenchmarkScorer | None = None):
        """
        Initialize report generator.

        Args:
            scorer: Scorer to use for calculations.
        """
        self.scorer = scorer or BenchmarkScorer()

    def generate_leaderboard(
        self,
        scores: list[BenchmarkScore],
        suite: str,
        include_elo: bool = True,
    ) -> Leaderboard:
        """
        Generate a leaderboard from benchmark scores.

        Args:
            scores: List of benchmark scores.
            suite: Benchmark suite name.
            include_elo: Whether to compute Elo ratings.

        Returns:
            Leaderboard with ranked entries.
        """
        if not scores:
            return Leaderboard(
                suite=suite,
                generated_at=datetime.now().isoformat(),
                entries=[],
                total_agents=0,
                total_scenarios=0,
            )

        # Compute Elo ratings if requested
        elo_ratings: dict[str, float] = {}
        if include_elo and len(scores) > 1:
            elo_ratings = self._compute_elo_ratings(scores)

        # Sort by overall score
        sorted_scores = sorted(scores, key=lambda s: s.overall_score, reverse=True)

        entries = []
        for rank, score in enumerate(sorted_scores, start=1):
            entries.append(LeaderboardEntry(
                rank=rank,
                agent_id=score.agent_id,
                toolchain_id=score.toolchain_id,
                overall_score=score.overall_score,
                pass_rate=score.pass_rate,
                avg_time_seconds=score.avg_time_seconds,
                avg_cost_usd=score.avg_cost_usd,
                total_scenarios=len(score.scenario_results),
                elo_rating=elo_ratings.get(score.agent_id),
            ))

        total_scenarios = sum(len(s.scenario_results) for s in scores)

        return Leaderboard(
            suite=suite,
            generated_at=datetime.now().isoformat(),
            entries=entries,
            total_agents=len(scores),
            total_scenarios=total_scenarios,
        )

    def _compute_elo_ratings(
        self,
        scores: list[BenchmarkScore],
    ) -> dict[str, float]:
        """Compute Elo ratings from pairwise comparisons."""
        elo = EloRatingSystem()

        # Compare each pair of agents on shared scenarios
        for i, score1 in enumerate(scores):
            for score2 in scores[i + 1:]:
                # Find shared scenarios
                results1 = {r.scenario_id: r for r in score1.scenario_results}
                results2 = {r.scenario_id: r for r in score2.scenario_results}

                shared = set(results1.keys()) & set(results2.keys())

                for scenario_id in shared:
                    r1 = results1[scenario_id]
                    r2 = results2[scenario_id]
                    elo.record_match(
                        score1.agent_id,
                        score2.agent_id,
                        r1.score,
                        r2.score,
                    )

        return {r.agent_id: r.rating for r in elo.ratings.values()}

    def compare_agents(
        self,
        scores: list[BenchmarkScore],
        metadata_lookup: dict[str, ScenarioMetadata] | None = None,
    ) -> ComparisonReport:
        """
        Generate a detailed comparison report.

        Args:
            scores: Benchmark scores to compare.
            metadata_lookup: Optional scenario metadata.

        Returns:
            Detailed comparison report.
        """
        if not scores:
            return ComparisonReport(
                title="Empty Comparison",
                generated_at=datetime.now().isoformat(),
                agents=[],
                suite="",
                winner=None,
                summary="No scores to compare",
                agent_scores={},
                agent_breakdowns={},
                comparisons=[],
                scenario_details=[],
            )

        agents = [s.agent_id for s in scores]
        suite = scores[0].suite

        # Agent scores dict
        agent_scores = {s.agent_id: s for s in scores}

        # Compute breakdowns
        agent_breakdowns = {}
        for score in scores:
            if metadata_lookup:
                results = [
                    (r, metadata_lookup[r.scenario_id])
                    for r in score.scenario_results
                    if r.scenario_id in metadata_lookup
                ]
            else:
                # Create dummy metadata
                results = [
                    (r, ScenarioMetadata(
                        id=r.scenario_id,
                        domain=Domain.CODE,
                        difficulty=Difficulty.MEDIUM,
                    ))
                    for r in score.scenario_results
                ]
            agent_breakdowns[score.agent_id] = compute_score_breakdown(
                results, self.scorer
            )

        # Pairwise comparisons
        comparisons = []
        for i, score1 in enumerate(scores):
            for score2 in scores[i + 1:]:
                comparison = self._compare_pair(score1, score2)
                comparisons.append(comparison)

        # Determine winner
        sorted_scores = sorted(scores, key=lambda s: s.overall_score, reverse=True)
        if len(sorted_scores) >= 2:
            if sorted_scores[0].overall_score > sorted_scores[1].overall_score:
                winner = sorted_scores[0].agent_id
            else:
                winner = None  # Tie
        else:
            winner = sorted_scores[0].agent_id if sorted_scores else None

        # Generate summary
        summary = self._generate_summary(scores, comparisons)

        # Scenario details
        scenario_details = self._collect_scenario_details(scores)

        return ComparisonReport(
            title=f"Agent Comparison: {', '.join(agents)}",
            generated_at=datetime.now().isoformat(),
            agents=agents,
            suite=suite,
            winner=winner,
            summary=summary,
            agent_scores=agent_scores,
            agent_breakdowns=agent_breakdowns,
            comparisons=comparisons,
            scenario_details=scenario_details,
        )

    def _compare_pair(
        self,
        score1: BenchmarkScore,
        score2: BenchmarkScore,
    ) -> AgentComparison:
        """Compare two agents."""
        # Find shared scenarios
        results1 = {r.scenario_id: r for r in score1.scenario_results}
        results2 = {r.scenario_id: r for r in score2.scenario_results}
        shared = set(results1.keys()) & set(results2.keys())

        wins1 = 0
        wins2 = 0
        ties = 0

        for scenario_id in shared:
            r1 = results1[scenario_id]
            r2 = results2[scenario_id]

            if r1.score > r2.score:
                wins1 += 1
            elif r2.score > r1.score:
                wins2 += 1
            else:
                ties += 1

        score_diff = score1.overall_score - score2.overall_score
        if score_diff > 0.1:
            winner = score1.agent_id
        elif score_diff < -0.1:
            winner = score2.agent_id
        else:
            winner = None

        return AgentComparison(
            agent1_id=score1.agent_id,
            agent2_id=score2.agent_id,
            agent1_score=score1.overall_score,
            agent2_score=score2.overall_score,
            winner=winner,
            score_diff=abs(score_diff),
            scenarios_compared=len(shared),
            agent1_wins=wins1,
            agent2_wins=wins2,
            ties=ties,
        )

    def _generate_summary(
        self,
        scores: list[BenchmarkScore],
        comparisons: list[AgentComparison],
    ) -> str:
        """Generate a text summary."""
        if not scores:
            return "No results to summarize."

        lines = []

        # Overall ranking
        sorted_scores = sorted(scores, key=lambda s: s.overall_score, reverse=True)
        lines.append("**Overall Ranking:**")
        for i, score in enumerate(sorted_scores, start=1):
            lines.append(
                f"{i}. {score.agent_id}: {score.overall_score:.1f} "
                f"({score.pass_rate:.0%} pass rate)"
            )

        # Key insights
        lines.append("\n**Key Insights:**")

        # Best at each domain
        for domain in ["code", "fab", "data"]:
            domain_scores = [
                (s.agent_id, s.domain_scores.get(domain, 0))
                for s in scores
                if domain in s.domain_scores
            ]
            if domain_scores:
                best = max(domain_scores, key=lambda x: x[1])
                lines.append(f"- Best at {domain}: {best[0]} ({best[1]:.1f})")

        # Most efficient
        if scores:
            fastest = min(scores, key=lambda s: s.avg_time_seconds)
            lines.append(
                f"- Fastest: {fastest.agent_id} ({fastest.avg_time_seconds:.1f}s avg)"
            )

            cheapest = min(scores, key=lambda s: s.avg_cost_usd)
            lines.append(
                f"- Most cost-effective: {cheapest.agent_id} (${cheapest.avg_cost_usd:.4f} avg)"
            )

        return "\n".join(lines)

    def _collect_scenario_details(
        self,
        scores: list[BenchmarkScore],
    ) -> list[dict[str, Any]]:
        """Collect per-scenario details across all agents."""
        # Group by scenario
        by_scenario: dict[str, dict[str, ScenarioResult]] = {}

        for score in scores:
            for result in score.scenario_results:
                if result.scenario_id not in by_scenario:
                    by_scenario[result.scenario_id] = {}
                by_scenario[result.scenario_id][score.agent_id] = result

        details = []
        for scenario_id, agent_results in by_scenario.items():
            detail = {
                "scenario_id": scenario_id,
                "agent_results": {
                    agent: {
                        "passed": r.passed,
                        "score": r.score,
                        "time_seconds": r.time_seconds,
                        "cost_usd": r.cost_usd,
                    }
                    for agent, r in agent_results.items()
                },
            }
            details.append(detail)

        return details


class ReportFormatter:
    """Formats reports for output."""

    def to_markdown(self, leaderboard: Leaderboard) -> str:
        """Format leaderboard as Markdown."""
        lines = [
            f"# Benchmark Leaderboard: {leaderboard.suite}",
            "",
            f"*Generated: {leaderboard.generated_at}*",
            "",
            f"**{leaderboard.total_agents} agents** | "
            f"**{leaderboard.total_scenarios} total scenario runs**",
            "",
            "| Rank | Agent | Toolchain | Score | Pass Rate | Avg Time | Avg Cost |",
            "|------|-------|-----------|-------|-----------|----------|----------|",
        ]

        for entry in leaderboard.entries:
            lines.append(
                f"| {entry.rank} | {entry.agent_id} | {entry.toolchain_id} | "
                f"{entry.overall_score:.1f} | {entry.pass_rate:.0%} | "
                f"{entry.avg_time_seconds:.1f}s | ${entry.avg_cost_usd:.4f} |"
            )

        return "\n".join(lines)

    def to_markdown_comparison(self, report: ComparisonReport) -> str:
        """Format comparison report as Markdown."""
        lines = [
            f"# {report.title}",
            "",
            f"*Generated: {report.generated_at}*",
            "",
            "## Summary",
            "",
            report.summary,
            "",
        ]

        # Head-to-head
        if report.comparisons:
            lines.extend([
                "## Head-to-Head Comparisons",
                "",
                "| Agent 1 | Agent 2 | Winner | Score Diff | Scenarios |",
                "|---------|---------|--------|------------|-----------|",
            ])

            for comp in report.comparisons:
                winner = comp.winner or "Tie"
                lines.append(
                    f"| {comp.agent1_id} ({comp.agent1_score:.1f}) | "
                    f"{comp.agent2_id} ({comp.agent2_score:.1f}) | "
                    f"{winner} | {comp.score_diff:.1f} | {comp.scenarios_compared} |"
                )

        # Detailed breakdowns
        lines.extend(["", "## Detailed Breakdowns", ""])

        for agent_id, breakdown in report.agent_breakdowns.items():
            lines.extend([
                f"### {agent_id}",
                "",
                f"**Overall Score:** {breakdown.overall:.1f}",
                "",
                "**By Domain:**",
            ])
            for domain, score in breakdown.by_domain.items():
                lines.append(f"- {domain}: {score:.1f}")

            lines.extend(["", "**By Difficulty:**"])
            for diff, score in breakdown.by_difficulty.items():
                lines.append(f"- {diff}: {score:.1f}")

            lines.extend(["", "**Efficiency:**"])
            for metric, value in breakdown.efficiency_metrics.items():
                if "cost" in metric:
                    lines.append(f"- {metric}: ${value:.4f}")
                elif "rate" in metric:
                    lines.append(f"- {metric}: {value:.0%}")
                else:
                    lines.append(f"- {metric}: {value:.2f}")

            lines.append("")

        return "\n".join(lines)

    def to_json(self, obj: Any) -> str:
        """Convert to JSON string."""
        if hasattr(obj, "__dataclass_fields__"):
            return json.dumps(asdict(obj), indent=2, default=str)
        return json.dumps(obj, indent=2, default=str)

    def to_html(self, leaderboard: Leaderboard) -> str:
        """Format leaderboard as HTML."""
        html = f"""<!DOCTYPE html>
<html>
<head>
    <title>Benchmark Leaderboard: {leaderboard.suite}</title>
    <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 40px; }}
        h1 {{ color: #333; }}
        table {{ border-collapse: collapse; width: 100%; }}
        th, td {{ border: 1px solid #ddd; padding: 12px; text-align: left; }}
        th {{ background-color: #4CAF50; color: white; }}
        tr:nth-child(even) {{ background-color: #f2f2f2; }}
        tr:hover {{ background-color: #ddd; }}
        .rank-1 {{ background-color: #ffd700 !important; }}
        .rank-2 {{ background-color: #c0c0c0 !important; }}
        .rank-3 {{ background-color: #cd7f32 !important; }}
        .meta {{ color: #666; font-size: 0.9em; }}
    </style>
</head>
<body>
    <h1>Benchmark Leaderboard: {leaderboard.suite}</h1>
    <p class="meta">Generated: {leaderboard.generated_at}</p>
    <p class="meta">{leaderboard.total_agents} agents | {leaderboard.total_scenarios} total scenario runs</p>
    <table>
        <thead>
            <tr>
                <th>Rank</th>
                <th>Agent</th>
                <th>Toolchain</th>
                <th>Score</th>
                <th>Pass Rate</th>
                <th>Avg Time</th>
                <th>Avg Cost</th>
            </tr>
        </thead>
        <tbody>
"""
        for entry in leaderboard.entries:
            rank_class = f"rank-{entry.rank}" if entry.rank <= 3 else ""
            html += f"""            <tr class="{rank_class}">
                <td>{entry.rank}</td>
                <td>{entry.agent_id}</td>
                <td>{entry.toolchain_id}</td>
                <td>{entry.overall_score:.1f}</td>
                <td>{entry.pass_rate:.0%}</td>
                <td>{entry.avg_time_seconds:.1f}s</td>
                <td>${entry.avg_cost_usd:.4f}</td>
            </tr>
"""
        html += """        </tbody>
    </table>
</body>
</html>"""
        return html


def save_report(
    report: Leaderboard | ComparisonReport,
    output_path: Path,
    format: Literal["markdown", "json", "html"] = "markdown",
) -> None:
    """
    Save a report to file.

    Args:
        report: Report to save.
        output_path: Output file path.
        format: Output format.
    """
    formatter = ReportFormatter()

    if format == "markdown":
        if isinstance(report, Leaderboard):
            content = formatter.to_markdown(report)
        else:
            content = formatter.to_markdown_comparison(report)
    elif format == "json":
        content = formatter.to_json(report)
    elif format == "html":
        if isinstance(report, Leaderboard):
            content = formatter.to_html(report)
        else:
            # For comparison, fall back to markdown
            content = formatter.to_markdown_comparison(report)
    else:
        raise ValueError(f"Unknown format: {format}")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(content, encoding="utf-8")

    logger.info("report_saved", path=str(output_path), format=format)
