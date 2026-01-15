"""
Ultrathink Integration Module.

Wires together all evolution components:
1. Trace-informed mutation (feedback → genome changes)
2. Skill evolution (PSN improvement)
3. Curriculum learning (dynamic scenario selection)
4. Cross-domain transfer (pattern sharing)

This module provides hooks for the EvolutionHarness to call
at appropriate points in the evolution loop.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.eval.bench.trace_analyzer import TraceAnalyzer, analyze_ultrathink_run
from cyntra.eval.bench.evolution_feedback import (
    EvolutionFeedbackIntegrator,
    IntegratedFeedback,
)
from cyntra.cognition.evolve.curriculum import CurriculumController, integrate_with_evolution_harness
from cyntra.cognition.evolve.skill_evolution import run_skill_evolution
from cyntra.cognition.evolve.trace_informed_mutation import (
    create_feedback_aware_mutator,
    mutate_genome_with_feedback,
)
from cyntra.cognition.evolve.transfer import CrossDomainTransferManager

logger = structlog.get_logger()


@dataclass
class UltrathinkConfig:
    """Configuration for ultrathink integration."""

    # Enable/disable features
    enable_trace_feedback: bool = True
    enable_skill_evolution: bool = True
    enable_curriculum: bool = True
    enable_transfer: bool = True

    # Feedback strength (0-1)
    feedback_strength: float = 0.8
    transfer_strength: float = 0.6

    # Skill evolution settings
    skill_evolution_interval: int = 2  # Run every N generations
    skill_auto_apply: bool = False  # Auto-apply low-risk skill patches
    max_skill_plans: int = 5

    # Curriculum settings
    curriculum_strategy: str = "weighted"  # weighted, balanced, struggling_focus
    min_curriculum_data: int = 5  # Min attempts before curriculum adjustments

    # Transfer settings
    transfer_interval: int = 3  # Run transfer analysis every N generations
    max_patterns_to_transfer: int = 3

    # State persistence
    persist_state: bool = True


@dataclass
class UltrathinkState:
    """Tracks ultrathink integration state across generations."""

    generation: int = 0
    total_traces_analyzed: int = 0
    patterns_discovered: list[str] = field(default_factory=list)
    skills_improved: list[str] = field(default_factory=list)
    transfers_applied: int = 0

    # Per-generation feedback
    last_feedback: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "generation": self.generation,
            "total_traces_analyzed": self.total_traces_analyzed,
            "patterns_discovered": self.patterns_discovered,
            "skills_improved": self.skills_improved,
            "transfers_applied": self.transfers_applied,
        }


class UltrathinkIntegration:
    """
    Main integration class for ultrathink evolution enhancements.

    Usage:
        integration = UltrathinkIntegration(config, run_dir)

        # After each generation:
        feedback = integration.analyze_generation(generation_results)
        mutator = integration.get_feedback_aware_mutator()

        # Periodically:
        integration.run_skill_evolution()
        integration.run_transfer_analysis()
    """

    def __init__(
        self,
        config: UltrathinkConfig,
        run_dir: Path,
        memory_db_path: Path | None = None,
        skills_dir: Path | None = None,
        beads_path: Path | None = None,
    ):
        """
        Initialize ultrathink integration.

        Args:
            config: Configuration.
            run_dir: Evolution run directory.
            memory_db_path: Path to memory database.
            skills_dir: Path to skills directory.
            beads_path: Path to beads issues file.
        """
        self.config = config
        self.run_dir = run_dir

        # Paths
        self.memory_db_path = memory_db_path or run_dir.parent.parent / ".cyntra/memory/cyntra-mem.db"
        self.skills_dir = skills_dir or run_dir.parent.parent / "kernel/src/cyntra/skills"
        self.beads_path = beads_path or run_dir.parent.parent / ".beads/issues.jsonl"

        # State
        self.state = UltrathinkState()

        # Initialize components
        self._init_components()

    def _init_components(self) -> None:
        """Initialize integration components."""
        # Curriculum controller
        if self.config.enable_curriculum:
            curriculum_state = self.run_dir / "curriculum_state.json" if self.config.persist_state else None
            self.curriculum = CurriculumController(state_path=curriculum_state)
        else:
            self.curriculum = None

        # Transfer manager
        if self.config.enable_transfer:
            transfer_state = self.run_dir / "transfer_state.json" if self.config.persist_state else None
            self.transfer_manager = CrossDomainTransferManager(state_path=transfer_state)
        else:
            self.transfer_manager = None

        # Current feedback (updated after each generation)
        self._current_feedback: dict[str, Any] | None = None

    def analyze_generation(
        self,
        generation: int,
        scenario_results: list[tuple[str, bool, float]],
    ) -> dict[str, Any]:
        """
        Analyze results from a generation.

        Call this after each generation evaluation completes.

        Args:
            generation: The generation number.
            scenario_results: List of (scenario_id, passed, score) tuples.

        Returns:
            Analysis results including feedback for next generation.
        """
        self.state.generation = generation

        result = {
            "generation": generation,
            "scenarios_processed": len(scenario_results),
            "feedback": None,
            "curriculum_adjustments": [],
            "transfer_patterns": [],
        }

        # Trace analysis
        if self.config.enable_trace_feedback:
            try:
                integrator = EvolutionFeedbackIntegrator(self.run_dir)
                integrated = integrator.generate_integrated_feedback()

                self._current_feedback = {
                    "patterns_to_reinforce": integrated.patterns_to_reinforce,
                    "prompt_mutations": integrated.prompt_mutations,
                    "failure_patterns": [
                        p.failure_modes for p in integrated.skill_evolution_plans
                    ],
                    "transfer_insights": list(integrated.transferable_patterns.keys()),
                }

                result["feedback"] = self._current_feedback
                self.state.last_feedback = self._current_feedback

                # Track patterns
                for pattern in integrated.patterns_to_reinforce:
                    if pattern not in self.state.patterns_discovered:
                        self.state.patterns_discovered.append(pattern)

                self.state.total_traces_analyzed += len(scenario_results)

                logger.info(
                    "generation_analyzed",
                    generation=generation,
                    patterns_found=len(integrated.patterns_to_reinforce),
                )

            except Exception as e:
                logger.warning("trace_analysis_failed", error=str(e))

        # Curriculum update
        if self.config.enable_curriculum and self.curriculum:
            adjustments = integrate_with_evolution_harness(
                self.curriculum,
                scenario_results,
            )
            result["curriculum_adjustments"] = [
                {
                    "scenario": a.scenario_id,
                    "type": a.adjustment_type,
                    "reason": a.reason,
                }
                for a in adjustments
            ]

        # Transfer analysis (periodic)
        if (
            self.config.enable_transfer
            and self.transfer_manager
            and (generation + 1) % self.config.transfer_interval == 0
        ):
            if self._current_feedback:
                self.transfer_manager.ingest_trace_feedback(self._current_feedback)

            transferable = self.transfer_manager.analyzer.find_transferable_patterns()
            result["transfer_patterns"] = [
                p.pattern_id for p in transferable[:5]
            ]
            self.state.transfers_applied += len(transferable)

        return result

    def get_feedback_aware_mutator(self) -> Callable:
        """
        Get a mutation function that incorporates trace feedback.

        Returns:
            Mutation function compatible with evolution harness.
        """
        if not self.config.enable_trace_feedback or not self._current_feedback:
            # Return base mutator if feedback disabled
            from cyntra.cognition.evolve.mutation import mutate_genome
            return mutate_genome

        return create_feedback_aware_mutator(
            feedback=self._current_feedback,
            feedback_strength=self.config.feedback_strength,
        )

    def select_scenarios(
        self,
        available_scenarios: list,
        n: int,
    ) -> list:
        """
        Select scenarios using curriculum learning.

        Args:
            available_scenarios: All available scenarios.
            n: Number to select.

        Returns:
            Selected scenarios.
        """
        if not self.config.enable_curriculum or not self.curriculum:
            import random
            return random.sample(available_scenarios, min(n, len(available_scenarios)))

        return self.curriculum.select_scenarios(
            available_scenarios,
            n,
            strategy=self.config.curriculum_strategy,
        )

    def run_skill_evolution(self) -> dict[str, Any]:
        """
        Run skill evolution pipeline.

        Call this periodically (e.g., every few generations).

        Returns:
            Skill evolution results.
        """
        if not self.config.enable_skill_evolution:
            return {"skipped": True, "reason": "disabled"}

        try:
            result = run_skill_evolution(
                memory_db_path=self.memory_db_path,
                skills_dir=self.skills_dir,
                beads_path=self.beads_path,
                since_days=7,
                max_plans=self.config.max_skill_plans,
                auto_apply=self.config.skill_auto_apply,
                dry_run=False,
            )

            # Track improved skills
            for plan in result.get("plans", []):
                skill_id = plan.get("skill_id")
                if skill_id and skill_id not in self.state.skills_improved:
                    self.state.skills_improved.append(skill_id)

            logger.info(
                "skill_evolution_completed",
                plans=result.get("plans_generated", 0),
                issues=result.get("issues_created", 0),
            )

            return result

        except Exception as e:
            logger.warning("skill_evolution_failed", error=str(e))
            return {"success": False, "error": str(e)}

    def apply_transfer_to_genome(self, genome: dict[str, Any]) -> dict[str, Any]:
        """
        Apply cross-domain transfer to a genome.

        Args:
            genome: The genome to enhance.

        Returns:
            Enhanced genome with transferred patterns.
        """
        if not self.config.enable_transfer or not self.transfer_manager:
            return genome

        domain = genome.get("domain", "code")
        plans = self.transfer_manager.generate_transfer_plans()

        if domain in plans:
            return self.transfer_manager.apply_transfer_to_genome(
                genome,
                plans[domain],
            )

        return genome

    def get_integration_report(self) -> dict[str, Any]:
        """Generate comprehensive integration report."""
        report = {
            "state": self.state.to_dict(),
            "config": {
                "trace_feedback": self.config.enable_trace_feedback,
                "skill_evolution": self.config.enable_skill_evolution,
                "curriculum": self.config.enable_curriculum,
                "transfer": self.config.enable_transfer,
            },
        }

        # Curriculum report
        if self.curriculum:
            report["curriculum"] = self.curriculum.get_curriculum_report()

        # Transfer report
        if self.transfer_manager:
            report["transfer"] = self.transfer_manager.get_transfer_report()

        return report

    def save_state(self) -> None:
        """Persist all state."""
        if not self.config.persist_state:
            return

        # Save integration state
        state_path = self.run_dir / "ultrathink_state.json"
        with open(state_path, "w") as f:
            json.dump({
                "state": self.state.to_dict(),
                "last_feedback": self.state.last_feedback,
                "updated_at": datetime.now().isoformat(),
            }, f, indent=2)

        # Save component states
        if self.curriculum:
            self.curriculum.save_state()

        if self.transfer_manager:
            self.transfer_manager.save_state()


def create_ultrathink_hooks(
    config: UltrathinkConfig,
    run_dir: Path,
) -> dict[str, Callable]:
    """
    Create hook functions for integration with EvolutionHarness.

    Returns dict of hooks:
        - on_generation_start
        - on_generation_end
        - get_mutator
        - select_scenarios
        - on_run_complete
    """
    integration = UltrathinkIntegration(config, run_dir)

    def on_generation_start(generation: int) -> None:
        """Called at start of each generation."""
        logger.info("ultrathink_generation_start", generation=generation)

    def on_generation_end(
        generation: int,
        results: list[tuple[str, bool, float]],
    ) -> dict[str, Any]:
        """Called at end of each generation."""
        analysis = integration.analyze_generation(generation, results)

        # Run skill evolution periodically
        if (generation + 1) % config.skill_evolution_interval == 0:
            integration.run_skill_evolution()

        return analysis

    def get_mutator() -> Callable:
        """Get current feedback-aware mutator."""
        return integration.get_feedback_aware_mutator()

    def select_scenarios(available: list, n: int) -> list:
        """Select scenarios with curriculum."""
        return integration.select_scenarios(available, n)

    def on_run_complete() -> dict[str, Any]:
        """Called when run completes."""
        integration.save_state()
        return integration.get_integration_report()

    return {
        "on_generation_start": on_generation_start,
        "on_generation_end": on_generation_end,
        "get_mutator": get_mutator,
        "select_scenarios": select_scenarios,
        "on_run_complete": on_run_complete,
        "integration": integration,  # Direct access if needed
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Ultrathink integration CLI")
    parser.add_argument("run_dir", type=Path, help="Evolution run directory")
    parser.add_argument("--report", action="store_true", help="Generate integration report")
    args = parser.parse_args()

    config = UltrathinkConfig()
    integration = UltrathinkIntegration(config, args.run_dir)

    if args.report:
        report = integration.get_integration_report()
        print(json.dumps(report, indent=2))
