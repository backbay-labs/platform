"""Tests for the reporting system."""

import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.schema import BenchmarkScore, ScenarioResult, Domain, Difficulty
from cyntra.eval.bench.scoring import ScenarioMetadata
from cyntra.eval.bench.reports import (
    ReportGenerator,
    ReportFormatter,
    Leaderboard,
    LeaderboardEntry,
    save_report,
)


def make_benchmark_score(
    agent_id: str,
    overall_score: float,
    pass_rate: float,
    scenarios: list[tuple[str, bool, float]] | None = None,
) -> BenchmarkScore:
    """Helper to create benchmark scores."""
    scenario_results = []
    if scenarios:
        for sid, passed, score in scenarios:
            scenario_results.append(ScenarioResult(
                scenario_id=sid,
                passed=passed,
                score=score,
                time_seconds=100.0,
                tokens_used=1000,
                cost_usd=0.01,
            ))

    return BenchmarkScore(
        agent_id=agent_id,
        toolchain_id="default",
        suite="test-suite",
        run_id=f"run-{agent_id}",
        overall_score=overall_score,
        pass_rate=pass_rate,
        domain_scores={"code": overall_score},
        avg_time_seconds=100.0,
        avg_tokens_used=1000.0,
        avg_cost_usd=0.01,
        total_cost_usd=0.05,
        scenario_results=scenario_results,
    )


class TestReportGenerator:
    """Tests for ReportGenerator."""

    def test_generate_leaderboard(self):
        """Test generating a leaderboard."""
        generator = ReportGenerator()

        scores = [
            make_benchmark_score("claude", 85.0, 0.9, [("s1", True, 0.85)]),
            make_benchmark_score("gpt4", 80.0, 0.8, [("s1", True, 0.80)]),
            make_benchmark_score("llama", 70.0, 0.7, [("s1", False, 0.70)]),
        ]

        leaderboard = generator.generate_leaderboard(scores, "test-suite")

        assert leaderboard.suite == "test-suite"
        assert leaderboard.total_agents == 3
        assert len(leaderboard.entries) == 3

        # Check ranking
        assert leaderboard.entries[0].agent_id == "claude"
        assert leaderboard.entries[0].rank == 1
        assert leaderboard.entries[1].agent_id == "gpt4"
        assert leaderboard.entries[2].agent_id == "llama"

    def test_generate_leaderboard_with_elo(self):
        """Test leaderboard includes Elo ratings."""
        generator = ReportGenerator()

        # Need shared scenarios for Elo
        scores = [
            make_benchmark_score("claude", 85.0, 0.9, [
                ("s1", True, 0.90),
                ("s2", True, 0.80),
            ]),
            make_benchmark_score("gpt4", 80.0, 0.8, [
                ("s1", True, 0.80),
                ("s2", False, 0.60),
            ]),
        ]

        leaderboard = generator.generate_leaderboard(
            scores, "test-suite", include_elo=True
        )

        # Claude should have higher Elo (won both shared scenarios)
        claude_entry = next(e for e in leaderboard.entries if e.agent_id == "claude")
        gpt4_entry = next(e for e in leaderboard.entries if e.agent_id == "gpt4")

        assert claude_entry.elo_rating is not None
        assert gpt4_entry.elo_rating is not None
        assert claude_entry.elo_rating > gpt4_entry.elo_rating

    def test_generate_empty_leaderboard(self):
        """Test generating leaderboard with no scores."""
        generator = ReportGenerator()

        leaderboard = generator.generate_leaderboard([], "empty-suite")

        assert leaderboard.total_agents == 0
        assert len(leaderboard.entries) == 0

    def test_compare_agents(self):
        """Test comparing two agents."""
        generator = ReportGenerator()

        scores = [
            make_benchmark_score("claude", 85.0, 0.9, [
                ("s1", True, 0.90),
                ("s2", True, 0.80),
            ]),
            make_benchmark_score("gpt4", 70.0, 0.7, [
                ("s1", True, 0.70),
                ("s2", False, 0.50),
            ]),
        ]

        report = generator.compare_agents(scores)

        assert report.title
        assert report.agents == ["claude", "gpt4"]
        assert report.winner == "claude"
        assert len(report.comparisons) == 1

        # Check comparison
        comp = report.comparisons[0]
        assert comp.agent1_id == "claude"
        assert comp.agent2_id == "gpt4"
        assert comp.agent1_wins == 2  # Won both scenarios
        assert comp.agent2_wins == 0

    def test_compare_agents_tie(self):
        """Test comparing agents with equal scores."""
        generator = ReportGenerator()

        scores = [
            make_benchmark_score("agent-a", 75.0, 0.75),
            make_benchmark_score("agent-b", 75.0, 0.75),
        ]

        report = generator.compare_agents(scores)

        assert report.winner is None  # Tie


class TestReportFormatter:
    """Tests for ReportFormatter."""

    def test_to_markdown_leaderboard(self):
        """Test formatting leaderboard as Markdown."""
        formatter = ReportFormatter()

        leaderboard = Leaderboard(
            suite="test-suite",
            generated_at="2024-01-01T00:00:00",
            entries=[
                LeaderboardEntry(
                    rank=1,
                    agent_id="claude",
                    toolchain_id="default",
                    overall_score=85.0,
                    pass_rate=0.9,
                    avg_time_seconds=100.0,
                    avg_cost_usd=0.01,
                    total_scenarios=10,
                ),
                LeaderboardEntry(
                    rank=2,
                    agent_id="gpt4",
                    toolchain_id="default",
                    overall_score=80.0,
                    pass_rate=0.8,
                    avg_time_seconds=120.0,
                    avg_cost_usd=0.02,
                    total_scenarios=10,
                ),
            ],
            total_agents=2,
            total_scenarios=20,
        )

        markdown = formatter.to_markdown(leaderboard)

        assert "# Benchmark Leaderboard" in markdown
        assert "claude" in markdown
        assert "gpt4" in markdown
        assert "85.0" in markdown
        assert "| Rank |" in markdown

    def test_to_html_leaderboard(self):
        """Test formatting leaderboard as HTML."""
        formatter = ReportFormatter()

        leaderboard = Leaderboard(
            suite="test-suite",
            generated_at="2024-01-01T00:00:00",
            entries=[
                LeaderboardEntry(
                    rank=1,
                    agent_id="claude",
                    toolchain_id="default",
                    overall_score=85.0,
                    pass_rate=0.9,
                    avg_time_seconds=100.0,
                    avg_cost_usd=0.01,
                    total_scenarios=10,
                ),
            ],
            total_agents=1,
            total_scenarios=10,
        )

        html = formatter.to_html(leaderboard)

        assert "<!DOCTYPE html>" in html
        assert "<table>" in html
        assert "claude" in html
        assert "rank-1" in html  # Gold styling

    def test_to_json(self):
        """Test JSON serialization."""
        formatter = ReportFormatter()

        leaderboard = Leaderboard(
            suite="test-suite",
            generated_at="2024-01-01T00:00:00",
            entries=[],
            total_agents=0,
            total_scenarios=0,
        )

        json_str = formatter.to_json(leaderboard)

        assert '"suite": "test-suite"' in json_str
        assert '"total_agents": 0' in json_str


class TestSaveReport:
    """Tests for save_report function."""

    def test_save_markdown(self):
        """Test saving report as Markdown."""
        leaderboard = Leaderboard(
            suite="test",
            generated_at="2024-01-01",
            entries=[],
            total_agents=0,
            total_scenarios=0,
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            output = Path(tmpdir) / "report.md"
            save_report(leaderboard, output, format="markdown")

            assert output.exists()
            content = output.read_text()
            assert "Benchmark Leaderboard" in content

    def test_save_json(self):
        """Test saving report as JSON."""
        leaderboard = Leaderboard(
            suite="test",
            generated_at="2024-01-01",
            entries=[],
            total_agents=0,
            total_scenarios=0,
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            output = Path(tmpdir) / "report.json"
            save_report(leaderboard, output, format="json")

            assert output.exists()
            content = output.read_text()
            assert '"suite": "test"' in content

    def test_save_html(self):
        """Test saving report as HTML."""
        leaderboard = Leaderboard(
            suite="test",
            generated_at="2024-01-01",
            entries=[],
            total_agents=0,
            total_scenarios=0,
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            output = Path(tmpdir) / "report.html"
            save_report(leaderboard, output, format="html")

            assert output.exists()
            content = output.read_text()
            assert "<!DOCTYPE html>" in content

    def test_save_creates_directories(self):
        """Test that save creates parent directories."""
        leaderboard = Leaderboard(
            suite="test",
            generated_at="2024-01-01",
            entries=[],
            total_agents=0,
            total_scenarios=0,
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            output = Path(tmpdir) / "nested" / "dirs" / "report.md"
            save_report(leaderboard, output, format="markdown")

            assert output.exists()
