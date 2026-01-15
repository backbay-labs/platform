"""
Trace Analyzer for Evolution Feedback

Analyzes LLM traces from ultrathink runs to:
1. Extract successful patterns for prompt improvement
2. Identify failure modes for repair
3. Compute skill performance metrics
4. Feed into genome mutation
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog

log = structlog.get_logger()


@dataclass
class TraceMetrics:
    """Metrics extracted from a single trace."""

    scenario_id: str
    genome_id: str
    passed: bool
    duration_ms: int
    tokens_in: int = 0
    tokens_out: int = 0
    tool_calls: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    successful_patterns: list[str] = field(default_factory=list)


@dataclass
class SkillPerformance:
    """Performance metrics for a skill across runs."""

    skill_id: str
    total_invocations: int = 0
    successful: int = 0
    failed: int = 0
    avg_duration_ms: float = 0.0
    common_errors: dict[str, int] = field(default_factory=dict)
    maturity_score: float = 0.0  # 0-1, based on success rate


@dataclass
class EvolutionFeedback:
    """Feedback for prompt/skill evolution."""

    # Successful patterns to reinforce
    patterns_to_keep: list[str] = field(default_factory=list)

    # Failure modes to address
    failure_patterns: list[str] = field(default_factory=list)

    # Specific prompt mutations suggested
    mutation_suggestions: list[dict] = field(default_factory=list)

    # Skills needing improvement
    skills_to_repair: list[str] = field(default_factory=list)

    # Cross-scenario insights
    transfer_insights: list[str] = field(default_factory=list)


class TraceAnalyzer:
    """Analyzes traces from ultrathink runs for evolution feedback."""

    def __init__(self, run_dir: Path):
        self.run_dir = run_dir
        self.traces: list[TraceMetrics] = []
        self.skill_performance: dict[str, SkillPerformance] = {}

    def analyze_run(self) -> EvolutionFeedback:
        """Analyze all traces in a run and produce evolution feedback."""
        self._load_all_traces()
        self._compute_skill_performance()
        return self._generate_feedback()

    def _load_all_traces(self) -> None:
        """Load telemetry from all workcells in the run."""
        evo_dir = self.run_dir / "evo_*"
        for evo_path in self.run_dir.glob("evo_*"):
            for workcell_dir in (evo_path / "workcells").glob("*/*"):
                self._load_workcell_traces(workcell_dir)

    def _load_workcell_traces(self, workcell_dir: Path) -> None:
        """Load traces from a single workcell."""
        # Check archives first
        archives_dir = workcell_dir / "archives"
        if archives_dir.exists():
            for archive in archives_dir.iterdir():
                telemetry_path = archive / "telemetry.jsonl"
                if telemetry_path.exists():
                    self._parse_telemetry_file(telemetry_path, workcell_dir.name)

    def _parse_telemetry_file(self, path: Path, scenario_id: str) -> None:
        """Parse a telemetry.jsonl file."""
        events = []
        with open(path) as f:
            for line in f:
                if line.strip():
                    events.append(json.loads(line))

        if not events:
            return

        # Extract metrics from events
        metrics = TraceMetrics(
            scenario_id=scenario_id,
            genome_id=events[0].get("prompt_genome_id", "unknown"),
            passed=False,  # Updated from proof.json
            duration_ms=0,
        )

        # Parse events
        tool_calls = []
        response_text = []

        for event in events:
            event_type = event.get("type")

            if event_type == "prompt_sent":
                metrics.tokens_in = event.get("tokens", 0) or 0

            elif event_type == "response_chunk":
                content = event.get("content", "")
                response_text.append(content)

            elif event_type == "tool_call":
                tool_calls.append(event.get("tool_name", "unknown"))

            elif event_type == "completed":
                metrics.tokens_out = event.get("output_tokens", 0) or 0
                metrics.duration_ms = event.get("duration_ms", 0) or 0

        metrics.tool_calls = tool_calls

        # Extract patterns from response
        full_response = "".join(response_text)
        metrics.successful_patterns = self._extract_patterns(full_response)

        # Check for proof.json to get pass/fail
        proof_path = path.parent / "proof.json"
        if proof_path.exists():
            with open(proof_path) as f:
                proof = json.load(f)
                metrics.passed = proof.get("verdict", {}).get("passed", False)

        self.traces.append(metrics)

    def _extract_patterns(self, response: str) -> list[str]:
        """Extract successful patterns from LLM response."""
        patterns = []

        # Look for explicit planning
        if "## Plan" in response or "1." in response[:500]:
            patterns.append("explicit_planning")

        # Look for tool usage patterns
        if "ripgrep" in response.lower() or "`rg " in response:
            patterns.append("uses_ripgrep")

        if "pytest" in response.lower():
            patterns.append("runs_tests")

        # Look for structured thinking
        if "let me" in response.lower() or "first," in response.lower():
            patterns.append("structured_thinking")

        # Look for verification
        if "verify" in response.lower() or "check" in response.lower():
            patterns.append("verification_step")

        return patterns

    def _compute_skill_performance(self) -> None:
        """Compute performance metrics per skill (from InvocationTraces)."""
        # Look for invocation_traces.jsonl files
        for trace_file in self.run_dir.rglob("invocation_traces.jsonl"):
            with open(trace_file) as f:
                for line in f:
                    if not line.strip():
                        continue
                    trace = json.loads(line)
                    skill_id = trace.get("skill_id", "unknown")

                    if skill_id not in self.skill_performance:
                        self.skill_performance[skill_id] = SkillPerformance(skill_id=skill_id)

                    perf = self.skill_performance[skill_id]
                    perf.total_invocations += 1

                    gate_result = trace.get("gate_result", {})
                    if gate_result.get("passed"):
                        perf.successful += 1
                    else:
                        perf.failed += 1
                        # Track errors
                        for failure in gate_result.get("blocking_failures", []):
                            perf.common_errors[failure] = perf.common_errors.get(failure, 0) + 1

        # Compute maturity scores
        for perf in self.skill_performance.values():
            if perf.total_invocations > 0:
                perf.maturity_score = perf.successful / perf.total_invocations

    def _generate_feedback(self) -> EvolutionFeedback:
        """Generate evolution feedback from analyzed traces."""
        feedback = EvolutionFeedback()

        # Analyze passing vs failing traces
        passing_traces = [t for t in self.traces if t.passed]
        failing_traces = [t for t in self.traces if not t.passed]

        # Find patterns common in passing traces
        pattern_success_rate: dict[str, tuple[int, int]] = defaultdict(lambda: (0, 0))
        for trace in self.traces:
            for pattern in trace.successful_patterns:
                success, total = pattern_success_rate[pattern]
                pattern_success_rate[pattern] = (
                    success + (1 if trace.passed else 0),
                    total + 1,
                )

        # Patterns to keep (high success rate when present)
        for pattern, (success, total) in pattern_success_rate.items():
            if total >= 3 and success / total > 0.7:
                feedback.patterns_to_keep.append(pattern)

        # Identify failure patterns
        failure_tool_sequences = defaultdict(int)
        for trace in failing_traces:
            # Look for common tool sequences in failures
            if len(trace.tool_calls) >= 2:
                seq = "->".join(trace.tool_calls[:3])
                failure_tool_sequences[seq] += 1

        for seq, count in failure_tool_sequences.items():
            if count >= 2:
                feedback.failure_patterns.append(f"tool_sequence:{seq}")

        # Generate mutation suggestions
        if "explicit_planning" in feedback.patterns_to_keep:
            feedback.mutation_suggestions.append({
                "type": "reinforce",
                "target": "system_prompt",
                "suggestion": "Add instruction to always start with explicit plan",
            })

        if "runs_tests" in feedback.patterns_to_keep:
            feedback.mutation_suggestions.append({
                "type": "reinforce",
                "target": "instruction_blocks",
                "suggestion": "Emphasize running tests before completing",
            })

        # Identify skills needing repair
        for skill_id, perf in self.skill_performance.items():
            if perf.maturity_score < 0.5 and perf.total_invocations >= 3:
                feedback.skills_to_repair.append(skill_id)

        # Cross-scenario transfer insights
        if len(passing_traces) > 0 and len(failing_traces) > 0:
            # Compare token usage
            avg_passing_tokens = sum(t.tokens_out for t in passing_traces) / len(passing_traces)
            avg_failing_tokens = sum(t.tokens_out for t in failing_traces) / len(failing_traces)

            if avg_failing_tokens > avg_passing_tokens * 1.5:
                feedback.transfer_insights.append(
                    "Failing scenarios use significantly more tokens - may indicate confusion or thrashing"
                )

        return feedback


def analyze_ultrathink_run(run_dir: Path) -> dict[str, Any]:
    """Main entry point for analyzing an ultrathink run."""
    analyzer = TraceAnalyzer(run_dir)
    feedback = analyzer.analyze_run()

    return {
        "total_traces": len(analyzer.traces),
        "passing": sum(1 for t in analyzer.traces if t.passed),
        "failing": sum(1 for t in analyzer.traces if not t.passed),
        "patterns_to_keep": feedback.patterns_to_keep,
        "failure_patterns": feedback.failure_patterns,
        "mutation_suggestions": feedback.mutation_suggestions,
        "skills_to_repair": feedback.skills_to_repair,
        "transfer_insights": feedback.transfer_insights,
        "skill_performance": {
            k: {
                "total": v.total_invocations,
                "success_rate": v.maturity_score,
                "common_errors": v.common_errors,
            }
            for k, v in analyzer.skill_performance.items()
        },
    }


if __name__ == "__main__":
    import sys

    if len(sys.argv) > 1:
        run_path = Path(sys.argv[1])
    else:
        run_path = Path(".cyntra/runs").glob("ultrathink_*").__next__()

    result = analyze_ultrathink_run(run_path)
    print(json.dumps(result, indent=2))
