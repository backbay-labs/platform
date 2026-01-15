"""
Evolution Harness for CyntraBench.

Wires together:
- CyntraBench scenarios (synthetic workloads)
- GEPA prompt evolution
- Kernel execution infrastructure
- Quality gates verification
- Dynamics-driven exploration control
- Multi-objective optimization

This is the "ultrathink" harness for massive training runs.
"""

from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

import structlog

from cyntra.eval.bench.kernel_runner import KernelBenchConfig, KernelBenchRunner
from cyntra.eval.bench.loader import load_scenarios_from_dir
from cyntra.eval.bench.metrics import MetricsCollector, compute_benchmark_metrics
from cyntra.eval.bench.regression import RegressionDetector, RegressionTracker
from cyntra.eval.bench.schema import Scenario, ScenarioResult

logger = structlog.get_logger()


@dataclass
class EvolutionHarnessConfig:
    """Configuration for evolution harness runs."""

    # Evolution parameters
    generations: int = 5
    population_size: int = 8
    seed: int = 42

    # Objectives (metric_name: "max" or "min")
    objectives: dict[str, str] = field(default_factory=lambda: {
        "pass_rate": "max",
        "avg_score": "max",
        "cost_usd": "min",
        "tokens_per_task": "min",
    })

    # Kernel settings
    toolchain: str = "codex"  # codex, claude, crush
    max_concurrent_workcells: int = 4
    timeout_seconds: int = 1800

    # Scenarios
    scenarios_per_genome: int | None = None  # None = all
    scenario_sampling: str = "stratified"  # stratified, random, sequential

    # Dynamics & Knowledge
    enable_dynamics: bool = True
    enable_memory: bool = True
    enable_sleeptime: bool = True
    action_rate_low: float = 0.1
    action_rate_high: float = 0.3
    sleeptime_after_n_generations: int = 2  # Run consolidation every N generations

    # Checkpointing
    checkpoint_every_n_generations: int = 1
    save_all_rollouts: bool = True

    # Early stopping
    convergence_threshold: float = 0.01  # Stop if improvement < this
    min_generations: int = 3

    # Ultrathink integration (trace-informed evolution)
    enable_ultrathink: bool = True
    ultrathink_feedback_strength: float = 0.8
    ultrathink_transfer_strength: float = 0.6
    ultrathink_skill_evolution_interval: int = 2
    ultrathink_curriculum_strategy: str = "weighted"  # weighted, balanced, struggling_focus

    # Topic mining (emergent clusters → curriculum weights)
    enable_topics: bool = True


@dataclass
class GenomeEvaluation:
    """Evaluation result for a single genome."""

    genome_id: str
    genome_path: Path
    parent_id: str | None

    # Metrics
    pass_rate: float
    avg_score: float
    total_cost_usd: float
    total_tokens: int
    avg_duration_seconds: float

    # Derived
    tokens_per_task: float
    cost_per_success: float | None

    # Per-scenario results
    scenario_results: list[ScenarioResult] = field(default_factory=list)

    # Metadata
    evaluated_at: datetime = field(default_factory=datetime.now)
    workcell_ids: list[str] = field(default_factory=list)

    def to_objectives_dict(self) -> dict[str, float]:
        """Convert to objectives dictionary for selection."""
        return {
            "pass_rate": self.pass_rate,
            "avg_score": self.avg_score,
            "cost_usd": self.total_cost_usd,
            "tokens_per_task": self.tokens_per_task,
        }


@dataclass
class EvolutionState:
    """Tracks evolution run state."""

    run_id: str
    config: EvolutionHarnessConfig
    output_dir: Path

    generation: int = 0
    population: list[GenomeEvaluation] = field(default_factory=list)
    frontier: list[GenomeEvaluation] = field(default_factory=list)

    # History
    generation_history: list[dict[str, Any]] = field(default_factory=list)
    best_pass_rate: float = 0.0
    best_genome_id: str | None = None

    # Timing
    start_time: datetime = field(default_factory=datetime.now)
    total_evaluations: int = 0


class EvolutionHarness:
    """
    Orchestrates large-scale prompt evolution using CyntraBench.

    This harness:
    1. Loads scenarios from CyntraBench
    2. Evolves prompt genomes using NSGA-II selection
    3. Evaluates genomes against kernel infrastructure
    4. Tracks dynamics for exploration control
    5. Maintains Pareto frontier across objectives
    """

    def __init__(
        self,
        config: EvolutionHarnessConfig,
        scenarios_dir: Path,
        output_dir: Path,
        base_genome_path: Path | None = None,
    ):
        """
        Initialize evolution harness.

        Args:
            config: Evolution configuration.
            scenarios_dir: Directory containing CyntraBench scenarios.
            output_dir: Output directory for run artifacts.
            base_genome_path: Starting genome YAML (optional).
        """
        self.config = config
        self.scenarios_dir = scenarios_dir
        self.output_dir = output_dir
        self.base_genome_path = base_genome_path

        # Load scenarios
        self.scenarios = load_scenarios_from_dir(scenarios_dir)
        logger.info("scenarios_loaded", count=len(self.scenarios))

        # Initialize components
        self.metrics_collector = MetricsCollector()
        self.regression_tracker = RegressionTracker(
            history_path=output_dir / "regression_history.json"
        )

        # Knowledge system components (lazy init)
        self._dynamics_db = None
        self._memory_store = None
        self._sleeptime_orchestrator = None
        self._ultrathink = None  # Trace-informed evolution integration
        self._topics = None  # Topic mining + clustering

        # State
        self.state: EvolutionState | None = None
        self._current_feedback: dict | None = None  # Trace feedback for mutations

    def _init_knowledge_systems(self) -> None:
        """Initialize dynamics DB, memory store, and sleeptime."""
        if self.config.enable_dynamics:
            try:
                from cyntra.cognition.dynamics.transition_db import TransitionDB
                db_path = self.output_dir / "dynamics.db"
                self._dynamics_db = TransitionDB(db_path)
                logger.info("dynamics_db_initialized", path=str(db_path))
            except Exception as e:
                logger.warning("dynamics_db_init_failed", error=str(e))

        if self.config.enable_memory:
            try:
                from cyntra.cognition.memory.database import MemoryDB
                db_path = self.output_dir / "memory.db"
                self._memory_store = MemoryDB(db_path)
                logger.info("memory_store_initialized", path=str(db_path))
            except Exception as e:
                logger.warning("memory_store_init_failed", error=str(e))

        # Initialize ultrathink integration for trace-informed evolution
        if self.config.enable_ultrathink:
            try:
                from cyntra.cognition.evolve.ultrathink_integration import (
                    UltrathinkConfig,
                    UltrathinkIntegration,
                )
                ultrathink_config = UltrathinkConfig(
                    enable_trace_feedback=True,
                    enable_skill_evolution=True,
                    enable_curriculum=True,
                    enable_transfer=True,
                    feedback_strength=self.config.ultrathink_feedback_strength,
                    transfer_strength=self.config.ultrathink_transfer_strength,
                    skill_evolution_interval=self.config.ultrathink_skill_evolution_interval,
                    curriculum_strategy=self.config.ultrathink_curriculum_strategy,
                    persist_state=True,
                )
                self._ultrathink = UltrathinkIntegration(
                    ultrathink_config,
                    self.output_dir,
                )
                logger.info("ultrathink_integration_initialized")
            except Exception as e:
                logger.warning("ultrathink_init_failed", error=str(e))

        # Initialize topic system (best-effort)
        if self.config.enable_topics:
            try:
                from cyntra.cognition.topics import TopicSystem

                self._topics = TopicSystem()
                logger.info("topic_system_initialized")
            except Exception as e:
                logger.warning("topic_system_init_failed", error=str(e))
                self._topics = None

    def _log_transition(
        self,
        genome_eval: GenomeEvaluation,
        scenario_result: ScenarioResult,
        from_state: str,
        to_state: str,
    ) -> None:
        """Log a state transition to the dynamics DB."""
        if not self._dynamics_db:
            return

        try:
            import uuid
            transition_id = str(uuid.uuid4())
            self._dynamics_db.conn.execute(
                """
                INSERT INTO transitions (
                    transition_id, rollout_id, workcell_id, job_type, toolchain,
                    transition_kind, from_state, to_state, timestamp,
                    action_tool, context_json, observations_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    transition_id,
                    self.state.run_id,
                    genome_eval.genome_id,
                    "bench_scenario",
                    "evolution",
                    "pass" if scenario_result.passed else "fail",
                    from_state,
                    to_state,
                    datetime.now().isoformat(),
                    scenario_result.scenario_id,
                    json.dumps({"genome_id": genome_eval.genome_id}),
                    json.dumps({"score": scenario_result.score}),
                ),
            )
            self._dynamics_db.conn.commit()
        except Exception as e:
            logger.debug("transition_log_failed", error=str(e))

    def _record_observation(
        self,
        genome_eval: GenomeEvaluation,
        observation_type: str,
        content: dict[str, Any],
    ) -> None:
        """Record an observation to the memory store."""
        if not self._memory_store:
            return

        try:
            import uuid
            obs_id = str(uuid.uuid4())
            self._memory_store.add_observation(
                observation_id=obs_id,
                session_id=self.state.run_id,
                obs_type=observation_type,
                content=json.dumps(content),
                concept="pattern" if content.get("is_frontier_candidate") else None,
                importance="decision" if content.get("pass_rate", 0) > 0.8 else "info",
            )
        except Exception as e:
            logger.debug("observation_record_failed", error=str(e))

    def _collect_trace_feedback(self) -> None:
        """Collect trace feedback from ultrathink for next generation's mutations."""
        if not self._ultrathink:
            return

        try:
            # Build scenario_results as list of (scenario_id, passed, score) tuples
            # Aggregate across all genomes in the population
            scenario_results: list[tuple[str, bool, float]] = []

            for genome_eval in self.state.population:
                for r in genome_eval.scenario_results:
                    scenario_results.append((r.scenario_id, r.passed, r.score))

            # Analyze generation to get trace feedback
            analysis = self._ultrathink.analyze_generation(
                self.state.generation,
                scenario_results,
            )

            # Extract the feedback dict from analysis
            self._current_feedback = analysis.get("feedback")

            if self._current_feedback:
                patterns = len(self._current_feedback.get("patterns_to_reinforce", []))
                anti_patterns = len(self._current_feedback.get("patterns_to_avoid", []))
                logger.info(
                    "trace_feedback_collected",
                    generation=self.state.generation,
                    patterns_to_reinforce=patterns,
                    patterns_to_avoid=anti_patterns,
                    curriculum_adjustments=len(analysis.get("curriculum_adjustments", [])),
                )
            else:
                logger.debug(
                    "no_trace_feedback",
                    generation=self.state.generation,
                    scenarios_processed=len(scenario_results),
                )
        except Exception as e:
            logger.warning("trace_feedback_collection_failed", error=str(e))
            self._current_feedback = None

    def _collect_topic_feedback(self) -> None:
        """
        Mine topic candidates from this generation and bias curriculum selection.

        Best-effort: any failure here should not break evolution.
        """
        if not self._topics or not self.state:
            return
        if not self._ultrathink or not getattr(self._ultrathink, "curriculum", None):
            return

        try:
            from dataclasses import asdict

            scenarios_by_id = {s.id: s for s in self.scenarios}
            genome_evaluations: list[dict[str, Any]] = []
            for genome_eval in self.state.population:
                genome_evaluations.append(
                    {
                        "genome_id": genome_eval.genome_id,
                        "scenario_results": [asdict(r) for r in genome_eval.scenario_results],
                    }
                )

            ingest = self._topics.ingest_generation(
                run_id=self.state.run_id,
                generation=self.state.generation,
                genome_evaluations=genome_evaluations,
                scenarios_by_id=scenarios_by_id,
                run_dir=self.state.output_dir,
            )

            weights = self._topics.compute_external_scenario_weights(
                run_id=self.state.run_id,
                scenarios=self.scenarios,
            )
            self._ultrathink.curriculum.set_external_weights(weights)

            report_path = self.state.output_dir / "topics" / f"gen_{self.state.generation:03d}.json"
            self._topics.write_generation_report(
                run_id=self.state.run_id,
                generation=self.state.generation,
                scenarios=self.scenarios,
                out_path=report_path,
            )

            logger.info(
                "topic_feedback_collected",
                generation=self.state.generation,
                candidates_ingested=ingest.get("candidates_ingested", 0),
                weight_overrides=len(weights),
            )
        except Exception as e:
            logger.warning("topic_feedback_failed", error=str(e))

    def _run_sleeptime(self) -> None:
        """Trigger sleeptime consolidation."""
        if not self.config.enable_sleeptime:
            return

        try:
            from cyntra.cognition.sleeptime.orchestrator import SleeptimeOrchestrator
            from cyntra.cognition.sleeptime.config import SleeptimeConfig

            config = SleeptimeConfig()
            orchestrator = SleeptimeOrchestrator(config, self.output_dir.parent.parent)
            result = orchestrator.run_consolidation()

            if result.success:
                logger.info(
                    "sleeptime_completed",
                    patterns=result.patterns_found,
                    anti_patterns=result.anti_patterns_found,
                    blocks_updated=result.blocks_updated,
                )
            else:
                logger.warning("sleeptime_failed", error=result.error)
        except Exception as e:
            logger.debug("sleeptime_run_failed", error=str(e))

    def run(
        self,
        on_generation_complete: Callable[[int, list[GenomeEvaluation]], None] | None = None,
    ) -> EvolutionState:
        """
        Run the full evolution loop.

        Args:
            on_generation_complete: Callback after each generation.

        Returns:
            Final evolution state.
        """
        run_id = f"evo_{int(time.time())}"
        run_dir = self.output_dir / run_id
        run_dir.mkdir(parents=True, exist_ok=True)

        self.state = EvolutionState(
            run_id=run_id,
            config=self.config,
            output_dir=run_dir,
        )

        logger.info(
            "evolution_started",
            run_id=run_id,
            generations=self.config.generations,
            population_size=self.config.population_size,
            scenarios=len(self.scenarios),
        )

        try:
            # Initialize knowledge systems (dynamics DB, memory store)
            self._init_knowledge_systems()

            # Initialize population
            self._initialize_population()

            # Evolution loop
            for gen in range(self.config.generations):
                self.state.generation = gen
                logger.info("generation_started", generation=gen)

                # Evaluate population
                self._evaluate_population()

                # Update frontier
                self._update_frontier()

                # Collect trace feedback for next generation's mutations
                self._collect_trace_feedback()
                self._collect_topic_feedback()

                # Record generation stats
                gen_stats = self._record_generation_stats()

                # Callback
                if on_generation_complete:
                    on_generation_complete(gen, self.state.population)

                # Checkpoint
                if (gen + 1) % self.config.checkpoint_every_n_generations == 0:
                    self._save_checkpoint()

                # Sleeptime consolidation (build knowledge base)
                if (gen + 1) % self.config.sleeptime_after_n_generations == 0:
                    logger.info("triggering_sleeptime", generation=gen)
                    self._run_sleeptime()

                # Check convergence
                if self._check_convergence() and gen >= self.config.min_generations:
                    logger.info("convergence_detected", generation=gen)
                    break

                # Select and mutate for next generation
                if gen < self.config.generations - 1:
                    self._select_and_mutate()

            # Final outputs
            self._finalize_run()

        except Exception as e:
            logger.error("evolution_failed", error=str(e))
            self.state.generation_history.append({
                "generation": self.state.generation,
                "error": str(e),
            })
            raise

        return self.state

    def _initialize_population(self) -> None:
        """Initialize starting population via mutations."""
        from cyntra.cognition.evolve.genome import create_genome, load_genome, save_genome
        from cyntra.cognition.evolve.mutation import mutate_genome
        import random

        rng = random.Random(self.config.seed)

        # Load or create base genome
        if self.base_genome_path and self.base_genome_path.exists():
            base_genome = load_genome(self.base_genome_path)
            logger.info("base_genome_loaded", path=str(self.base_genome_path))
        else:
            base_genome = create_genome(
                domain="code",
                toolchain=self.config.toolchain,
                system_prompt="You are an expert software engineer.",
            )
            logger.info("base_genome_created", toolchain=self.config.toolchain)

        # Save base genome
        genomes_dir = self.state.output_dir / "genomes"
        genomes_dir.mkdir(exist_ok=True)
        base_path = save_genome(base_genome, genomes_dir)

        # Create initial population via mutations
        self.state.population = []

        # Include base genome
        self.state.population.append(GenomeEvaluation(
            genome_id=base_genome["genome_id"],
            genome_path=base_path,
            parent_id=None,
            pass_rate=0,
            avg_score=0,
            total_cost_usd=0,
            total_tokens=0,
            avg_duration_seconds=0,
            tokens_per_task=0,
            cost_per_success=None,
        ))

        # Mutate to fill population
        for i in range(1, self.config.population_size):
            mutant = mutate_genome(base_genome, rng)
            mutant_path = save_genome(mutant, genomes_dir)

            self.state.population.append(GenomeEvaluation(
                genome_id=mutant["genome_id"],
                genome_path=mutant_path,
                parent_id=base_genome["genome_id"],
                pass_rate=0,
                avg_score=0,
                total_cost_usd=0,
                total_tokens=0,
                avg_duration_seconds=0,
                tokens_per_task=0,
                cost_per_success=None,
            ))

        logger.info("population_initialized", size=len(self.state.population))

    def _evaluate_population(self) -> None:
        """Evaluate all genomes in population."""
        for i, genome_eval in enumerate(self.state.population):
            # Skip if already evaluated this generation
            if genome_eval.scenario_results:
                continue

            logger.info(
                "evaluating_genome",
                index=i + 1,
                total=len(self.state.population),
                genome_id=genome_eval.genome_id,
            )

            results = self._evaluate_genome(genome_eval)

            # Update evaluation
            passed = sum(1 for r in results if r.passed)
            total = len(results)

            genome_eval.scenario_results = results
            genome_eval.pass_rate = passed / total if total > 0 else 0
            genome_eval.avg_score = sum(r.score for r in results) / total if total > 0 else 0
            genome_eval.total_cost_usd = sum(r.cost_usd for r in results)
            genome_eval.total_tokens = sum(r.tokens_used for r in results)
            genome_eval.avg_duration_seconds = sum(r.time_seconds for r in results) / total if total > 0 else 0
            genome_eval.tokens_per_task = genome_eval.total_tokens / total if total > 0 else 0
            genome_eval.cost_per_success = genome_eval.total_cost_usd / passed if passed > 0 else None
            genome_eval.evaluated_at = datetime.now()

            self.state.total_evaluations += total

            # Track metrics
            self.metrics_collector.record_scenario_end(
                scenario_id=f"genome_{genome_eval.genome_id}",
                passed=genome_eval.pass_rate > 0.5,
                score=genome_eval.avg_score,
                duration_seconds=genome_eval.avg_duration_seconds * total,
                tokens_used=genome_eval.total_tokens,
                cost_usd=genome_eval.total_cost_usd,
            )

            # Log transitions and observations for knowledge building
            for result in results:
                from_state = f"scenario_{result.scenario_id}_start"
                to_state = f"scenario_{result.scenario_id}_{'pass' if result.passed else 'fail'}"
                self._log_transition(genome_eval, result, from_state, to_state)

            # Record aggregate observation for this genome evaluation
            self._record_observation(
                genome_eval,
                observation_type="genome_evaluation",
                content={
                    "genome_id": genome_eval.genome_id,
                    "generation": self.state.generation,
                    "pass_rate": genome_eval.pass_rate,
                    "avg_score": genome_eval.avg_score,
                    "cost_usd": genome_eval.total_cost_usd,
                    "tokens": genome_eval.total_tokens,
                    "scenarios_passed": passed,
                    "scenarios_total": total,
                    "is_frontier_candidate": genome_eval.pass_rate > 0.7,
                },
            )

    def _evaluate_genome(self, genome_eval: GenomeEvaluation) -> list[ScenarioResult]:
        """Evaluate a single genome against scenarios."""
        from cyntra.cognition.evolve.genome import load_genome

        genome = load_genome(genome_eval.genome_path)

        # Select scenarios
        scenarios = self._select_scenarios()

        # Create kernel runner with genome
        bench_config = KernelBenchConfig(
            toolchain=genome.get("toolchain", "claude"),
            temperature=genome.get("sampling", {}).get("temperature"),
            top_p=genome.get("sampling", {}).get("top_p"),
            max_concurrent=self.config.max_concurrent_workcells,
            timeout_seconds=self.config.timeout_seconds,
            prompt_genome_id=genome["genome_id"],
        )

        runner = KernelBenchRunner(bench_config=bench_config)

        # Run scenarios
        workdir = self.state.output_dir / "workcells" / genome_eval.genome_id
        kernel_results = runner.run_batch(scenarios, workdir_base=workdir)

        # Convert to ScenarioResults
        from cyntra.eval.bench.kernel_runner import convert_kernel_results_to_scenario_results
        results = convert_kernel_results_to_scenario_results(kernel_results)

        # Track workcell IDs
        genome_eval.workcell_ids = [kr.workcell_id for kr in kernel_results if kr.workcell_id]

        return results

    def _select_scenarios(self) -> list[Scenario]:
        """Select scenarios for evaluation using curriculum if available."""
        import random

        if self.config.scenarios_per_genome is None:
            return self.scenarios

        n = min(self.config.scenarios_per_genome, len(self.scenarios))

        # Use ultrathink curriculum-based selection if available
        if self._ultrathink and self.config.enable_ultrathink:
            try:
                selected = self._ultrathink.select_scenarios(self.scenarios, n)
                if selected:
                    logger.debug(
                        "curriculum_scenario_selection",
                        n=len(selected),
                        strategy=self.config.ultrathink_curriculum_strategy,
                    )
                    return selected
            except Exception as e:
                logger.debug("curriculum_selection_fallback", error=str(e))

        # Fallback to configured sampling strategy
        if self.config.scenario_sampling == "random":
            return random.sample(self.scenarios, n)
        elif self.config.scenario_sampling == "stratified":
            # Sample evenly across domains/difficulties
            by_domain: dict[str, list[Scenario]] = {}
            for s in self.scenarios:
                key = f"{s.domain.value}_{s.difficulty.value}"
                if key not in by_domain:
                    by_domain[key] = []
                by_domain[key].append(s)

            selected = []
            per_group = max(1, n // len(by_domain))
            for group_scenarios in by_domain.values():
                selected.extend(random.sample(
                    group_scenarios,
                    min(per_group, len(group_scenarios))
                ))

            return selected[:n]
        else:  # sequential
            return self.scenarios[:n]

    def _update_frontier(self) -> None:
        """Update Pareto frontier with current population."""
        from cyntra.cognition.evolve.pareto import pareto_frontier

        # Build items for frontier computation
        items = []
        for genome_eval in self.state.population:
            items.append({
                "genome_id": genome_eval.genome_id,
                "genome_eval": genome_eval,
                **genome_eval.to_objectives_dict(),
            })

        # Compute frontier
        frontier_items = pareto_frontier(items, self.config.objectives)

        # Update state
        self.state.frontier = [item["genome_eval"] for item in frontier_items]

        # Track best
        for genome_eval in self.state.frontier:
            if genome_eval.pass_rate > self.state.best_pass_rate:
                self.state.best_pass_rate = genome_eval.pass_rate
                self.state.best_genome_id = genome_eval.genome_id

        logger.info(
            "frontier_updated",
            frontier_size=len(self.state.frontier),
            best_pass_rate=self.state.best_pass_rate,
        )

    def _select_and_mutate(self) -> None:
        """Select survivors and create next generation with trace-informed mutation."""
        from cyntra.cognition.evolve.selection import select_survivors
        from cyntra.cognition.evolve.mutation import mutate_genome
        from cyntra.cognition.evolve.genome import load_genome, save_genome
        import random

        rng = random.Random(self.config.seed + self.state.generation)

        # Get trace-informed mutator if ultrathink is enabled
        mutate_fn = mutate_genome
        if self._ultrathink and self._current_feedback:
            try:
                from cyntra.cognition.evolve.trace_informed_mutation import mutate_genome_with_feedback

                def feedback_mutate(parent, rng_arg, **kwargs):
                    return mutate_genome_with_feedback(
                        parent,
                        rng_arg,
                        feedback=self._current_feedback,
                        feedback_strength=self.config.ultrathink_feedback_strength,
                        **kwargs,
                    )
                mutate_fn = feedback_mutate
                logger.info(
                    "using_trace_informed_mutation",
                    patterns=len(self._current_feedback.get("patterns_to_reinforce", [])),
                )
            except Exception as e:
                logger.warning("trace_informed_mutation_fallback", error=str(e))

        # Build items for selection
        items = []
        for genome_eval in self.state.population:
            items.append({
                "genome_id": genome_eval.genome_id,
                "genome_eval": genome_eval,
                **genome_eval.to_objectives_dict(),
            })

        # Select survivors (half of population)
        survivors = select_survivors(
            items,
            self.config.objectives,
            k=self.config.population_size // 2,
        )

        # Create next generation
        next_population = []
        genomes_dir = self.state.output_dir / "genomes"

        # Keep survivors
        for item in survivors:
            survivor_eval = item["genome_eval"]
            # Reset for next generation
            next_population.append(GenomeEvaluation(
                genome_id=survivor_eval.genome_id,
                genome_path=survivor_eval.genome_path,
                parent_id=survivor_eval.parent_id,
                pass_rate=0,
                avg_score=0,
                total_cost_usd=0,
                total_tokens=0,
                avg_duration_seconds=0,
                tokens_per_task=0,
                cost_per_success=None,
            ))

        # Mutate survivors to fill population
        while len(next_population) < self.config.population_size:
            parent_item = rng.choice(survivors)
            parent_eval = parent_item["genome_eval"]
            parent_genome = load_genome(parent_eval.genome_path)

            mutant = mutate_fn(parent_genome, rng)
            mutant_path = save_genome(mutant, genomes_dir)

            next_population.append(GenomeEvaluation(
                genome_id=mutant["genome_id"],
                genome_path=mutant_path,
                parent_id=parent_eval.genome_id,
                pass_rate=0,
                avg_score=0,
                total_cost_usd=0,
                total_tokens=0,
                avg_duration_seconds=0,
                tokens_per_task=0,
                cost_per_success=None,
            ))

        self.state.population = next_population

        logger.info(
            "next_generation_created",
            survivors=len(survivors),
            population_size=len(next_population),
        )

    def _record_generation_stats(self) -> dict[str, Any]:
        """Record statistics for current generation."""
        stats = {
            "generation": self.state.generation,
            "timestamp": datetime.now().isoformat(),
            "population_size": len(self.state.population),
            "frontier_size": len(self.state.frontier),
            "best_pass_rate": self.state.best_pass_rate,
            "best_genome_id": self.state.best_genome_id,
            "total_evaluations": self.state.total_evaluations,
            "population": [
                {
                    "genome_id": g.genome_id,
                    "pass_rate": g.pass_rate,
                    "avg_score": g.avg_score,
                    "cost_usd": g.total_cost_usd,
                    "tokens": g.total_tokens,
                }
                for g in self.state.population
            ],
            "frontier": [g.genome_id for g in self.state.frontier],
        }

        self.state.generation_history.append(stats)

        # Save generation log
        gen_log = self.state.output_dir / f"generation_{self.state.generation}.json"
        with open(gen_log, "w") as f:
            json.dump(stats, f, indent=2)

        return stats

    def _check_convergence(self) -> bool:
        """Check if evolution has converged."""
        if len(self.state.generation_history) < 2:
            return False

        prev_best = self.state.generation_history[-2].get("best_pass_rate", 0)
        curr_best = self.state.best_pass_rate

        improvement = curr_best - prev_best

        return improvement < self.config.convergence_threshold

    def _save_checkpoint(self) -> None:
        """Save checkpoint for resume."""
        checkpoint = {
            "run_id": self.state.run_id,
            "generation": self.state.generation,
            "best_pass_rate": self.state.best_pass_rate,
            "best_genome_id": self.state.best_genome_id,
            "frontier": [g.genome_id for g in self.state.frontier],
            "config": {
                "generations": self.config.generations,
                "population_size": self.config.population_size,
                "seed": self.config.seed,
            },
        }

        checkpoint_path = self.state.output_dir / "checkpoint.json"
        with open(checkpoint_path, "w") as f:
            json.dump(checkpoint, f, indent=2)

        logger.info("checkpoint_saved", path=str(checkpoint_path))

    def _finalize_run(self) -> None:
        """Finalize evolution run with outputs."""
        self.metrics_collector.finish()

        # Save final frontier
        frontier_data = {
            "run_id": self.state.run_id,
            "generations": self.state.generation + 1,
            "total_evaluations": self.state.total_evaluations,
            "frontier": [
                {
                    "genome_id": g.genome_id,
                    "genome_path": str(g.genome_path),
                    "pass_rate": g.pass_rate,
                    "avg_score": g.avg_score,
                    "cost_usd": g.total_cost_usd,
                    "tokens_per_task": g.tokens_per_task,
                }
                for g in self.state.frontier
            ],
        }

        frontier_path = self.state.output_dir / "frontier.json"
        with open(frontier_path, "w") as f:
            json.dump(frontier_data, f, indent=2)

        # Save metrics
        self.metrics_collector.save(self.state.output_dir / "metrics.json")

        # Final sleeptime consolidation for knowledge building
        if self.config.enable_sleeptime:
            logger.info("running_final_sleeptime_consolidation")
            self._run_sleeptime()

        # Close knowledge system resources
        if self._dynamics_db:
            try:
                # Log summary of transitions
                cursor = self._dynamics_db.conn.execute(
                    "SELECT COUNT(*) FROM transitions WHERE rollout_id = ?",
                    (self.state.run_id,)
                )
                transition_count = cursor.fetchone()[0]
                logger.info("dynamics_summary", transitions_logged=transition_count)
                self._dynamics_db.close()
            except Exception as e:
                logger.debug("dynamics_close_failed", error=str(e))

        if self._memory_store:
            try:
                observations = self._memory_store.get_observations(
                    session_id=self.state.run_id,
                    limit=10000,
                )
                logger.info("memory_summary", observations_recorded=len(observations))
            except Exception as e:
                logger.debug("memory_summary_failed", error=str(e))

        # Save ultrathink integration report
        ultrathink_report = None
        if self._ultrathink:
            try:
                self._ultrathink.save_state()
                ultrathink_report = self._ultrathink.get_integration_report()
                report_path = self.state.output_dir / "ultrathink_report.json"
                with open(report_path, "w") as f:
                    json.dump(ultrathink_report, f, indent=2)
                logger.info(
                    "ultrathink_summary",
                    patterns_discovered=len(ultrathink_report.get("state", {}).get("patterns_discovered", [])),
                    skills_improved=len(ultrathink_report.get("state", {}).get("skills_improved", [])),
                )
            except Exception as e:
                logger.debug("ultrathink_report_failed", error=str(e))

        # Save evolution summary
        summary = {
            "run_id": self.state.run_id,
            "completed_at": datetime.now().isoformat(),
            "duration_seconds": (datetime.now() - self.state.start_time).total_seconds(),
            "generations_completed": self.state.generation + 1,
            "total_evaluations": self.state.total_evaluations,
            "best_pass_rate": self.state.best_pass_rate,
            "best_genome_id": self.state.best_genome_id,
            "frontier_size": len(self.state.frontier),
            "scenarios_used": len(self.scenarios),
            "knowledge_systems": {
                "dynamics_enabled": self.config.enable_dynamics,
                "memory_enabled": self.config.enable_memory,
                "sleeptime_enabled": self.config.enable_sleeptime,
                "ultrathink_enabled": self.config.enable_ultrathink,
            },
            "ultrathink": ultrathink_report.get("state") if ultrathink_report else None,
        }

        summary_path = self.state.output_dir / "summary.json"
        with open(summary_path, "w") as f:
            json.dump(summary, f, indent=2)

        logger.info(
            "evolution_complete",
            run_id=self.state.run_id,
            generations=self.state.generation + 1,
            best_pass_rate=self.state.best_pass_rate,
            frontier_size=len(self.state.frontier),
        )


def run_evolution_harness(
    scenarios_dir: Path,
    output_dir: Path,
    generations: int = 5,
    population_size: int = 8,
    base_genome: Path | None = None,
    objectives: dict[str, str] | None = None,
    seed: int = 42,
    toolchain: str = "codex",
) -> EvolutionState:
    """
    Convenience function to run evolution harness.

    Args:
        scenarios_dir: Directory with CyntraBench scenarios.
        output_dir: Output directory.
        generations: Number of generations.
        population_size: Population size.
        base_genome: Starting genome path.
        objectives: Optimization objectives.
        seed: Random seed.

    Returns:
        Final evolution state.
    """
    config = EvolutionHarnessConfig(
        generations=generations,
        population_size=population_size,
        seed=seed,
        toolchain=toolchain,
        objectives=objectives or {
            "pass_rate": "max",
            "cost_usd": "min",
        },
    )

    harness = EvolutionHarness(
        config=config,
        scenarios_dir=scenarios_dir,
        output_dir=output_dir,
        base_genome_path=base_genome,
    )

    return harness.run()
