"""
Evolution Feedback Integration

Integrates trace analysis into the GEPA evolution loop:
1. Trace Analysis → Pattern extraction from LLM traces
2. Skill Evolution → PSN skill repair and improvement
3. Curriculum Learning → Dynamic scenario difficulty adjustment
4. Cross-Domain Transfer → Pattern sharing between domains
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from cyntra.eval.bench.trace_analyzer import TraceAnalyzer, EvolutionFeedback


@dataclass
class SkillEvolutionPlan:
    """Plan for evolving a skill based on trace analysis."""

    skill_id: str
    current_maturity: float
    failure_modes: list[str] = field(default_factory=list)
    improvement_suggestions: list[str] = field(default_factory=list)
    example_traces: list[dict] = field(default_factory=list)


@dataclass
class CurriculumAdjustment:
    """Adjustment to scenario curriculum based on performance."""

    scenario_id: str
    current_difficulty: str
    suggested_difficulty: str
    reason: str


@dataclass
class IntegratedFeedback:
    """Complete feedback for next evolution generation."""

    # From trace analysis
    prompt_mutations: list[dict] = field(default_factory=list)
    patterns_to_reinforce: list[str] = field(default_factory=list)

    # For PSN skill evolution
    skill_evolution_plans: list[SkillEvolutionPlan] = field(default_factory=list)

    # For curriculum learning
    curriculum_adjustments: list[CurriculumAdjustment] = field(default_factory=list)

    # Cross-domain transfer
    transferable_patterns: dict[str, list[str]] = field(default_factory=dict)


class EvolutionFeedbackIntegrator:
    """
    Integrates all feedback sources into evolution loop.

    Flow:
      Generation N runs scenarios
      → Traces captured (telemetry.jsonl, invocation_traces.jsonl)
      → TraceAnalyzer extracts patterns
      → EvolutionFeedbackIntegrator produces:
         1. Prompt mutations for Generation N+1
         2. Skill evolution plans for PSN repair
         3. Curriculum adjustments (promote/demote scenarios)
         4. Transferable patterns for other domains
    """

    def __init__(self, run_dir: Path):
        self.run_dir = run_dir
        self.trace_analyzer = TraceAnalyzer(run_dir)

    def generate_integrated_feedback(self) -> IntegratedFeedback:
        """Generate complete feedback for next generation."""
        # Get base trace analysis
        base_feedback = self.trace_analyzer.analyze_run()

        integrated = IntegratedFeedback()

        # 1. Prompt mutations from trace analysis
        integrated.prompt_mutations = base_feedback.mutation_suggestions
        integrated.patterns_to_reinforce = base_feedback.patterns_to_keep

        # 2. Skill evolution plans
        for skill_id in base_feedback.skills_to_repair:
            perf = self.trace_analyzer.skill_performance.get(skill_id)
            if perf:
                plan = SkillEvolutionPlan(
                    skill_id=skill_id,
                    current_maturity=perf.maturity_score,
                    failure_modes=list(perf.common_errors.keys())[:3],
                    improvement_suggestions=self._suggest_skill_improvements(skill_id, perf),
                )
                integrated.skill_evolution_plans.append(plan)

        # 3. Curriculum adjustments based on performance
        integrated.curriculum_adjustments = self._compute_curriculum_adjustments()

        # 4. Cross-domain transfer patterns
        integrated.transferable_patterns = self._extract_transferable_patterns(base_feedback)

        return integrated

    def _suggest_skill_improvements(self, skill_id: str, perf) -> list[str]:
        """Generate improvement suggestions for a skill."""
        suggestions = []

        if perf.maturity_score < 0.3:
            suggestions.append("Consider rewriting skill from scratch with clearer examples")
        elif perf.maturity_score < 0.5:
            suggestions.append("Add more edge case handling")
            suggestions.append("Improve error messages for common failures")

        # Analyze common errors
        for error, count in list(perf.common_errors.items())[:2]:
            if "timeout" in error.lower():
                suggestions.append("Add streaming/progress feedback to prevent timeouts")
            elif "validation" in error.lower():
                suggestions.append("Strengthen input validation")
            elif "not found" in error.lower():
                suggestions.append("Add fallback paths for missing resources")

        return suggestions

    def _compute_curriculum_adjustments(self) -> list[CurriculumAdjustment]:
        """Adjust scenario difficulty based on performance."""
        adjustments = []

        # Group traces by scenario
        scenario_results: dict[str, list[bool]] = {}
        for trace in self.trace_analyzer.traces:
            if trace.scenario_id not in scenario_results:
                scenario_results[trace.scenario_id] = []
            scenario_results[trace.scenario_id].append(trace.passed)

        for scenario_id, results in scenario_results.items():
            pass_rate = sum(results) / len(results) if results else 0

            # If scenario is too easy (>90% pass), promote to harder
            if pass_rate > 0.9 and len(results) >= 3:
                adjustments.append(CurriculumAdjustment(
                    scenario_id=scenario_id,
                    current_difficulty="current",
                    suggested_difficulty="harder_variant",
                    reason=f"High pass rate ({pass_rate:.0%}) - scenario mastered",
                ))

            # If scenario is too hard (<20% pass), demote or add scaffolding
            elif pass_rate < 0.2 and len(results) >= 3:
                adjustments.append(CurriculumAdjustment(
                    scenario_id=scenario_id,
                    current_difficulty="current",
                    suggested_difficulty="add_scaffolding",
                    reason=f"Low pass rate ({pass_rate:.0%}) - needs more guidance",
                ))

        return adjustments

    def _extract_transferable_patterns(self, feedback: EvolutionFeedback) -> dict[str, list[str]]:
        """Extract patterns that can transfer across domains."""
        # Group traces by domain
        domain_patterns: dict[str, list[str]] = {}

        for trace in self.trace_analyzer.traces:
            # Infer domain from scenario_id
            if "code-" in trace.scenario_id:
                domain = "code"
            elif "fab-" in trace.scenario_id or "creative-" in trace.scenario_id:
                domain = "creative"
            elif "data-" in trace.scenario_id:
                domain = "data"
            else:
                domain = "general"

            if domain not in domain_patterns:
                domain_patterns[domain] = []

            if trace.passed:
                domain_patterns[domain].extend(trace.successful_patterns)

        # Find patterns common across domains (transferable)
        all_patterns = set()
        for patterns in domain_patterns.values():
            all_patterns.update(patterns)

        transferable = {}
        for pattern in all_patterns:
            domains_with_pattern = [
                d for d, patterns in domain_patterns.items() if pattern in patterns
            ]
            if len(domains_with_pattern) >= 2:
                transferable[pattern] = domains_with_pattern

        return transferable

    def apply_to_genome_mutation(self, genome_yaml: dict, feedback: IntegratedFeedback) -> dict:
        """Apply feedback to mutate a prompt genome."""
        mutated = dict(genome_yaml)

        # Apply reinforcement patterns
        if "instruction_blocks" not in mutated:
            mutated["instruction_blocks"] = []

        for pattern in feedback.patterns_to_reinforce:
            if pattern == "explicit_planning":
                if not any("plan" in str(b).lower() for b in mutated["instruction_blocks"]):
                    mutated["instruction_blocks"].insert(0, {
                        "name": "planning_requirement",
                        "content": "Always start with an explicit plan before implementing.",
                    })

            elif pattern == "runs_tests":
                if not any("test" in str(b).lower() for b in mutated["instruction_blocks"]):
                    mutated["instruction_blocks"].append({
                        "name": "testing_requirement",
                        "content": "Run tests to verify your changes before completing.",
                    })

            elif pattern == "verification_step":
                if not any("verify" in str(b).lower() for b in mutated["instruction_blocks"]):
                    mutated["instruction_blocks"].append({
                        "name": "verification_requirement",
                        "content": "Verify your solution addresses the original requirements.",
                    })

        return mutated


def integrate_feedback_into_evolution(run_dir: Path) -> dict[str, Any]:
    """Main entry point for feedback integration."""
    integrator = EvolutionFeedbackIntegrator(run_dir)
    feedback = integrator.generate_integrated_feedback()

    return {
        "prompt_mutations": feedback.prompt_mutations,
        "patterns_to_reinforce": feedback.patterns_to_reinforce,
        "skill_evolution_plans": [
            {
                "skill_id": p.skill_id,
                "maturity": p.current_maturity,
                "failure_modes": p.failure_modes,
                "suggestions": p.improvement_suggestions,
            }
            for p in feedback.skill_evolution_plans
        ],
        "curriculum_adjustments": [
            {
                "scenario": a.scenario_id,
                "adjustment": a.suggested_difficulty,
                "reason": a.reason,
            }
            for a in feedback.curriculum_adjustments
        ],
        "transferable_patterns": feedback.transferable_patterns,
    }


if __name__ == "__main__":
    import sys

    if len(sys.argv) > 1:
        run_path = Path(sys.argv[1])
    else:
        run_path = next(Path(".cyntra/runs").glob("ultrathink_*"), None)

    if run_path:
        result = integrate_feedback_into_evolution(run_path)
        print(json.dumps(result, indent=2))
    else:
        print("No ultrathink run found")
