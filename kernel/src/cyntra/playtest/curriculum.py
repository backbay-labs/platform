"""
Curriculum Loop - Mutate world parameters based on playtest failures.

The "Digital Red Queen" - continuous adaptation of world generation
based on playtest feedback to produce challenging but completable worlds.
"""

from __future__ import annotations

import copy
import json
import random
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import yaml


@dataclass
class Mutation:
    """A single parameter mutation."""
    param_path: str  # e.g., "layout.room_count"
    old_value: Any
    new_value: Any
    reason: str


@dataclass
class CurriculumRun:
    """Result of a single curriculum iteration."""
    iteration: int
    world_config: dict
    mutations: list[Mutation]
    gate_results: list[dict]
    passed: bool
    score: float


@dataclass
class CurriculumConfig:
    """Configuration for curriculum loop."""
    max_iterations: int = 10
    target_pass_rate: float = 0.8
    mutation_strength: float = 0.2  # How aggressively to mutate
    seed: int = 42
    save_iterations: bool = True


class MutationEngine:
    """Generates parameter mutations based on gate failures."""

    # Mapping of gate failures to parameter adjustments
    FAILURE_MUTATIONS: dict[str, list[tuple[str, Callable[[Any, float], Any], str]]] = {
        "traversability_v001": [
            ("layout.complexity", lambda v, s: "simple" if v != "simple" else v, "simplify layout for traversability"),
            ("layout.corridor_width_m", lambda v, s: min(v * (1 + s * 0.3), 5.0), "widen corridors"),
            ("hazards.spike_traps", lambda v, s: max(0, int(v * (1 - s))), "reduce traps"),
            ("hazards.pit_traps", lambda v, s: max(0, int(v * (1 - s))), "reduce pits"),
            ("props.barrels", lambda v, s: max(0, int(v * (1 - s * 0.5))), "fewer obstacles"),
        ],
        "physics_sanity_v001": [
            ("architecture.decay_level", lambda v, s: max(0, v - s * 0.2), "reduce structural decay"),
            ("props.barrels", lambda v, s: max(0, int(v * (1 - s * 0.3))), "fewer physics objects"),
            ("props.crates", lambda v, s: max(0, int(v * (1 - s * 0.3))), "fewer physics objects"),
        ],
        "episode_completeness_v001": [
            ("layout.room_count", lambda v, s: max(3, int(v * (1 - s * 0.2))), "simpler world"),
        ],
        "frame_quality_v001": [
            ("lighting.ambient_darkness", lambda v, s: max(0.3, v - s * 0.2), "brighter lighting"),
            ("lighting.torch_spacing_m", lambda v, s: max(3, v * (1 - s * 0.2)), "more frequent lights"),
        ],
        "action_diversity_v001": [
            ("layout.complexity", lambda v, s: "labyrinth" if v == "simple" else "medium", "more interesting layout"),
            ("hazards.pressure_plates", lambda v, s: min(10, int(v * (1 + s))), "more interactive elements"),
            ("props.treasure_chests", lambda v, s: min(5, int(v * (1 + s * 0.5))), "more points of interest"),
        ],
    }

    def __init__(self, config: CurriculumConfig):
        self.config = config
        self.rng = random.Random(config.seed)

    def suggest_mutations(
        self,
        current_params: dict,
        gate_results: list[dict],
    ) -> list[Mutation]:
        """Suggest parameter mutations based on gate failures."""
        mutations = []

        for gate in gate_results:
            if gate.get("result") != "fail":
                continue

            gate_id = gate.get("gate_id", "")
            mutation_rules = self.FAILURE_MUTATIONS.get(gate_id, [])

            for param_path, mutator, reason in mutation_rules:
                # Get current value
                old_value = self._get_nested(current_params, param_path)
                if old_value is None:
                    continue

                # Apply mutation with some randomness
                strength = self.config.mutation_strength * (0.5 + self.rng.random())
                new_value = mutator(old_value, strength)

                if new_value != old_value:
                    mutations.append(Mutation(
                        param_path=param_path,
                        old_value=old_value,
                        new_value=new_value,
                        reason=f"{gate_id}: {reason}",
                    ))

        # Deduplicate by param_path (keep first mutation)
        seen = set()
        unique_mutations = []
        for m in mutations:
            if m.param_path not in seen:
                seen.add(m.param_path)
                unique_mutations.append(m)

        return unique_mutations

    def apply_mutations(
        self,
        params: dict,
        mutations: list[Mutation],
    ) -> dict:
        """Apply mutations to parameters, returning new params dict."""
        new_params = copy.deepcopy(params)

        for mutation in mutations:
            self._set_nested(new_params, mutation.param_path, mutation.new_value)

        return new_params

    def _get_nested(self, d: dict, path: str) -> Any:
        """Get nested value from dict using dot notation."""
        keys = path.split(".")
        current = d
        for key in keys:
            if not isinstance(current, dict):
                return None
            current = current.get(key)
            if current is None:
                return None
        return current

    def _set_nested(self, d: dict, path: str, value: Any) -> None:
        """Set nested value in dict using dot notation."""
        keys = path.split(".")
        current = d
        for key in keys[:-1]:
            if key not in current:
                current[key] = {}
            current = current[key]
        current[keys[-1]] = value


class CurriculumLoop:
    """
    Run curriculum optimization loop.

    Iteratively:
    1. Run playtest
    2. Check gates
    3. Mutate parameters based on failures
    4. Repeat until pass rate target or max iterations
    """

    def __init__(
        self,
        world_dir: Path,
        config: CurriculumConfig | None = None,
    ):
        self.world_dir = Path(world_dir)
        self.config = config or CurriculumConfig()
        self.mutation_engine = MutationEngine(self.config)
        self.runs: list[CurriculumRun] = []

    def load_world_config(self) -> dict:
        """Load world.yaml configuration."""
        world_yaml = self.world_dir / "world.yaml"
        if not world_yaml.exists():
            raise FileNotFoundError(f"world.yaml not found in {self.world_dir}")

        with open(world_yaml) as f:
            return yaml.safe_load(f)

    def save_world_config(self, config: dict, suffix: str = "") -> Path:
        """Save modified world config."""
        if suffix:
            output_path = self.world_dir / f"world_{suffix}.yaml"
        else:
            output_path = self.world_dir / "world.yaml"

        with open(output_path, "w") as f:
            yaml.dump(config, f, default_flow_style=False, sort_keys=False)

        return output_path

    def run_playtest(self, world_config: dict) -> list[dict]:
        """Run playtest and return gate results."""
        from .runner import PlaytestRunner, PlaytestConfig

        # Find the Godot project
        project_dir = self.world_dir / "godot" / "project"
        if not project_dir.exists():
            # Try the fab game template
            project_dir = Path("fab/vault/godot/templates/fab_game_template/project")

        config = PlaytestConfig(
            world_dir=self.world_dir,
            project_dir=project_dir,
            scene_path="res://scenes/playtest.tscn",
            duration_s=world_config.get("stages", [{}])[-1].get("config", {}).get("playtest", {}).get("duration_seconds", 30),
            seed=self.config.seed,
            headless=True,
        )

        runner = PlaytestRunner(config)
        result = runner.run()

        return result.gate_results

    def calculate_score(self, gate_results: list[dict]) -> float:
        """Calculate overall score from gate results."""
        if not gate_results:
            return 0.0

        passed = sum(1 for g in gate_results if g.get("result") == "pass")
        return passed / len(gate_results)

    def run_iteration(self, iteration: int, world_config: dict) -> CurriculumRun:
        """Run a single curriculum iteration."""
        # Run playtest
        gate_results = self.run_playtest(world_config)

        # Calculate score
        score = self.calculate_score(gate_results)
        passed = score >= self.config.target_pass_rate

        # Suggest mutations
        params = world_config.get("parameters", {}).get("defaults", {})
        mutations = self.mutation_engine.suggest_mutations(params, gate_results)

        run = CurriculumRun(
            iteration=iteration,
            world_config=world_config,
            mutations=mutations,
            gate_results=gate_results,
            passed=passed,
            score=score,
        )

        self.runs.append(run)
        return run

    def run(self) -> list[CurriculumRun]:
        """Run the full curriculum loop."""
        world_config = self.load_world_config()

        for i in range(self.config.max_iterations):
            print(f"\n[Curriculum] Iteration {i + 1}/{self.config.max_iterations}")

            run = self.run_iteration(i, world_config)

            print(f"  Score: {run.score:.1%}")
            print(f"  Gates: {sum(1 for g in run.gate_results if g['result'] == 'pass')}/{len(run.gate_results)} passed")

            if run.passed:
                print(f"  ✓ Target pass rate achieved!")
                break

            if not run.mutations:
                print(f"  No mutations suggested, stopping")
                break

            # Apply mutations for next iteration
            print(f"  Applying {len(run.mutations)} mutations:")
            for m in run.mutations:
                print(f"    - {m.param_path}: {m.old_value} → {m.new_value}")
                print(f"      ({m.reason})")

            params = world_config.get("parameters", {}).get("defaults", {})
            new_params = self.mutation_engine.apply_mutations(params, run.mutations)
            world_config["parameters"]["defaults"] = new_params

            # Save iteration config
            if self.config.save_iterations:
                self.save_world_config(world_config, f"iter_{i + 1}")

        return self.runs

    def summarize(self) -> dict:
        """Summarize curriculum results."""
        if not self.runs:
            return {"iterations": 0, "success": False}

        final_run = self.runs[-1]

        return {
            "iterations": len(self.runs),
            "success": final_run.passed,
            "final_score": final_run.score,
            "score_progression": [r.score for r in self.runs],
            "total_mutations": sum(len(r.mutations) for r in self.runs),
            "final_gate_results": final_run.gate_results,
        }

    def save_report(self, output_path: Path | None = None) -> Path:
        """Save curriculum run report."""
        if output_path is None:
            output_path = self.world_dir / ".cyntra" / "curriculum" / f"report_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.json"

        output_path.parent.mkdir(parents=True, exist_ok=True)

        report = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "world_dir": str(self.world_dir),
            "config": {
                "max_iterations": self.config.max_iterations,
                "target_pass_rate": self.config.target_pass_rate,
                "mutation_strength": self.config.mutation_strength,
                "seed": self.config.seed,
            },
            "summary": self.summarize(),
            "iterations": [
                {
                    "iteration": r.iteration,
                    "score": r.score,
                    "passed": r.passed,
                    "mutations": [
                        {
                            "param_path": m.param_path,
                            "old_value": str(m.old_value),
                            "new_value": str(m.new_value),
                            "reason": m.reason,
                        }
                        for m in r.mutations
                    ],
                    "gate_results": r.gate_results,
                }
                for r in self.runs
            ],
        }

        with open(output_path, "w") as f:
            json.dump(report, f, indent=2)

        return output_path


def run_curriculum(
    world_dir: Path | str,
    max_iterations: int = 10,
    target_pass_rate: float = 0.8,
    mutation_strength: float = 0.2,
    seed: int = 42,
) -> dict:
    """Convenience function to run curriculum loop."""
    config = CurriculumConfig(
        max_iterations=max_iterations,
        target_pass_rate=target_pass_rate,
        mutation_strength=mutation_strength,
        seed=seed,
    )

    loop = CurriculumLoop(Path(world_dir), config)
    loop.run()

    report_path = loop.save_report()
    summary = loop.summarize()
    summary["report_path"] = str(report_path)

    return summary
