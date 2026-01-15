"""
Curriculum Controller for Ultrathink Evolution.

Dynamically adjusts which scenarios are used based on performance:
1. Mastered scenarios (>90% pass) → Graduate to harder variants or reduce frequency
2. Learning scenarios (30-90%) → Continue in curriculum
3. Struggling scenarios (<30%) → Add scaffolding or break into sub-scenarios

This implements curriculum learning to maximize learning efficiency:
- Don't waste compute on mastered scenarios
- Focus on scenarios at the "edge" of capability
- Gradually increase difficulty as skills improve
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import structlog

from cyntra.eval.bench.schema import Scenario, Difficulty

logger = structlog.get_logger()


@dataclass
class ScenarioMastery:
    """Track mastery level for a scenario."""

    scenario_id: str
    domain: str
    difficulty: str

    # Performance history
    attempts: int = 0
    passes: int = 0
    recent_results: list[bool] = field(default_factory=list)  # Last N results

    # Computed
    pass_rate: float = 0.0
    mastery_level: str = "learning"  # mastered, learning, struggling
    trend: str = "stable"  # improving, stable, declining

    # Curriculum state
    frequency_weight: float = 1.0  # Sampling weight in curriculum
    scaffolding_level: int = 0  # Amount of additional guidance added
    graduated_to: str | None = None  # If mastered, link to harder variant

    def update(self, passed: bool) -> None:
        """Update mastery with new result."""
        self.attempts += 1
        if passed:
            self.passes += 1

        # Keep last 10 results for trend analysis
        self.recent_results.append(passed)
        if len(self.recent_results) > 10:
            self.recent_results = self.recent_results[-10:]

        # Recompute metrics
        self.pass_rate = self.passes / self.attempts if self.attempts > 0 else 0.0
        self._update_mastery_level()
        self._update_trend()
        self._update_frequency_weight()

    def _update_mastery_level(self) -> None:
        """Update mastery level based on pass rate."""
        if self.attempts < 3:
            self.mastery_level = "learning"
        elif self.pass_rate >= 0.9:
            self.mastery_level = "mastered"
        elif self.pass_rate < 0.3:
            self.mastery_level = "struggling"
        else:
            self.mastery_level = "learning"

    def _update_trend(self) -> None:
        """Update performance trend."""
        if len(self.recent_results) < 5:
            self.trend = "stable"
            return

        # Compare first half to second half of recent results
        mid = len(self.recent_results) // 2
        old_rate = sum(self.recent_results[:mid]) / mid
        new_rate = sum(self.recent_results[mid:]) / (len(self.recent_results) - mid)

        if new_rate > old_rate + 0.15:
            self.trend = "improving"
        elif new_rate < old_rate - 0.15:
            self.trend = "declining"
        else:
            self.trend = "stable"

    def _update_frequency_weight(self) -> None:
        """Update sampling weight based on mastery."""
        if self.mastery_level == "mastered":
            # Reduce frequency for mastered scenarios
            self.frequency_weight = 0.2
        elif self.mastery_level == "struggling":
            # Increase frequency for struggling scenarios
            self.frequency_weight = 1.5
        else:
            # Normal frequency for learning scenarios
            self.frequency_weight = 1.0

        # Boost declining scenarios
        if self.trend == "declining":
            self.frequency_weight *= 1.3

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "scenario_id": self.scenario_id,
            "domain": self.domain,
            "difficulty": self.difficulty,
            "attempts": self.attempts,
            "passes": self.passes,
            "pass_rate": round(self.pass_rate, 3),
            "mastery_level": self.mastery_level,
            "trend": self.trend,
            "frequency_weight": round(self.frequency_weight, 3),
            "scaffolding_level": self.scaffolding_level,
            "graduated_to": self.graduated_to,
        }


@dataclass
class CurriculumAdjustment:
    """A suggested adjustment to the curriculum."""

    scenario_id: str
    adjustment_type: str  # promote, demote, scaffold, graduate
    reason: str
    new_frequency: float | None = None
    scaffolding_hint: str | None = None
    harder_variant_id: str | None = None


class CurriculumController:
    """
    Controls scenario curriculum for evolution runs.

    Key responsibilities:
    1. Track mastery per scenario
    2. Adjust sampling weights
    3. Suggest scaffolding for struggling scenarios
    4. Graduate mastered scenarios to harder variants
    """

    # Thresholds
    MASTERY_THRESHOLD = 0.9
    STRUGGLING_THRESHOLD = 0.3
    MIN_ATTEMPTS_FOR_GRADUATION = 5
    MAX_SCAFFOLDING_LEVEL = 3

    def __init__(self, state_path: Path | None = None):
        """
        Initialize curriculum controller.

        Args:
            state_path: Path to persist curriculum state.
        """
        self.state_path = state_path
        self.mastery: dict[str, ScenarioMastery] = {}
        self.external_weights: dict[str, float] = {}
        self._load_state()

    def set_external_weights(self, weights: dict[str, float] | None) -> None:
        """
        Set external per-scenario sampling multipliers.

        This is designed for auxiliary controllers (e.g. topic mastery) to bias
        scenario selection without changing the underlying mastery model.
        """
        if not weights:
            self.external_weights = {}
            return

        cleaned: dict[str, float] = {}
        for scenario_id, weight in weights.items():
            if not isinstance(scenario_id, str) or not scenario_id:
                continue
            if not isinstance(weight, (int, float)):
                continue
            weight_f = float(weight)
            if not math.isfinite(weight_f) or weight_f <= 0:
                continue
            cleaned[scenario_id] = weight_f
        self.external_weights = cleaned

    def get_scenario_weight(self, scenario: Scenario, *, strategy: str = "weighted") -> float:
        """
        Compute the sampling weight for a scenario.

        Includes:
        - mastery-based frequency weights
        - optional `external_weights` multipliers
        - strategy-specific adjustments
        """
        mastery = self.mastery.get(scenario.id)
        weight = float(mastery.frequency_weight) if mastery else 1.0

        external = self.external_weights.get(scenario.id)
        if external is not None:
            weight *= float(external)

        if strategy == "struggling_focus":
            if mastery and mastery.mastery_level == "struggling":
                weight *= 2.0
            elif mastery and mastery.mastery_level == "mastered":
                weight *= 0.1

        elif strategy == "balanced":
            if scenario.difficulty == Difficulty.HARD:
                weight *= 1.2
            elif scenario.difficulty == Difficulty.EASY:
                weight *= 0.8

        return max(0.0, float(weight))

    def _load_state(self) -> None:
        """Load persisted state if available."""
        if not self.state_path or not self.state_path.exists():
            return

        try:
            with open(self.state_path) as f:
                data = json.load(f)

            for scenario_id, mastery_data in data.get("mastery", {}).items():
                self.mastery[scenario_id] = ScenarioMastery(
                    scenario_id=scenario_id,
                    domain=mastery_data.get("domain", "code"),
                    difficulty=mastery_data.get("difficulty", "medium"),
                    attempts=mastery_data.get("attempts", 0),
                    passes=mastery_data.get("passes", 0),
                    recent_results=mastery_data.get("recent_results", []),
                    pass_rate=mastery_data.get("pass_rate", 0.0),
                    mastery_level=mastery_data.get("mastery_level", "learning"),
                    trend=mastery_data.get("trend", "stable"),
                    frequency_weight=mastery_data.get("frequency_weight", 1.0),
                    scaffolding_level=mastery_data.get("scaffolding_level", 0),
                    graduated_to=mastery_data.get("graduated_to"),
                )

            logger.info("curriculum_state_loaded", scenarios=len(self.mastery))

        except Exception as e:
            logger.warning("curriculum_state_load_failed", error=str(e))

    def save_state(self) -> None:
        """Persist curriculum state."""
        if not self.state_path:
            return

        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)

            data = {
                "version": "1.0",
                "updated_at": datetime.now().isoformat(),
                "mastery": {
                    scenario_id: mastery.to_dict()
                    for scenario_id, mastery in self.mastery.items()
                },
            }

            with open(self.state_path, "w") as f:
                json.dump(data, f, indent=2)

            logger.info("curriculum_state_saved", scenarios=len(self.mastery))

        except Exception as e:
            logger.warning("curriculum_state_save_failed", error=str(e))

    def record_result(
        self,
        scenario_id: str,
        passed: bool,
        domain: str = "code",
        difficulty: str = "medium",
    ) -> None:
        """
        Record a scenario execution result.

        Args:
            scenario_id: The scenario identifier.
            passed: Whether the scenario passed.
            domain: Scenario domain.
            difficulty: Scenario difficulty.
        """
        if scenario_id not in self.mastery:
            self.mastery[scenario_id] = ScenarioMastery(
                scenario_id=scenario_id,
                domain=domain,
                difficulty=difficulty,
            )

        self.mastery[scenario_id].update(passed)

    def record_batch_results(
        self,
        results: list[tuple[str, bool, str, str]],
    ) -> None:
        """
        Record multiple results at once.

        Args:
            results: List of (scenario_id, passed, domain, difficulty) tuples.
        """
        for scenario_id, passed, domain, difficulty in results:
            self.record_result(scenario_id, passed, domain, difficulty)

    def select_scenarios(
        self,
        available_scenarios: list[Scenario],
        n: int,
        strategy: str = "weighted",
    ) -> list[Scenario]:
        """
        Select scenarios for next evaluation batch.

        Args:
            available_scenarios: All available scenarios.
            n: Number of scenarios to select.
            strategy: Selection strategy (weighted, balanced, struggling_focus).

        Returns:
            Selected scenarios.
        """
        import random

        if strategy == "sequential":
            return available_scenarios[:n]

        # Build weighted list
        weighted_scenarios: list[tuple[Scenario, float]] = []

        for scenario in available_scenarios:
            weighted_scenarios.append((scenario, self.get_scenario_weight(scenario, strategy=strategy)))

        # Weighted random selection without replacement
        selected = []
        remaining = list(weighted_scenarios)

        while len(selected) < n and remaining:
            total_weight = sum(w for _, w in remaining)
            if total_weight == 0:
                break

            # Weighted random choice
            r = random.random() * total_weight
            cumulative = 0
            chosen_idx = 0

            for i, (_, weight) in enumerate(remaining):
                cumulative += weight
                if r < cumulative:
                    chosen_idx = i
                    break

            scenario, _ = remaining.pop(chosen_idx)
            selected.append(scenario)

        return selected

    def get_adjustments(self) -> list[CurriculumAdjustment]:
        """
        Get suggested curriculum adjustments.

        Returns:
            List of adjustments to apply.
        """
        adjustments = []

        for scenario_id, mastery in self.mastery.items():
            # Graduate mastered scenarios
            if (
                mastery.mastery_level == "mastered"
                and mastery.attempts >= self.MIN_ATTEMPTS_FOR_GRADUATION
                and not mastery.graduated_to
            ):
                adjustments.append(CurriculumAdjustment(
                    scenario_id=scenario_id,
                    adjustment_type="graduate",
                    reason=f"Pass rate {mastery.pass_rate:.1%} exceeds mastery threshold",
                    harder_variant_id=f"{scenario_id}-hard",
                ))

            # Add scaffolding for struggling scenarios
            elif (
                mastery.mastery_level == "struggling"
                and mastery.scaffolding_level < self.MAX_SCAFFOLDING_LEVEL
            ):
                scaffolding_hint = self._generate_scaffolding_hint(mastery)
                adjustments.append(CurriculumAdjustment(
                    scenario_id=scenario_id,
                    adjustment_type="scaffold",
                    reason=f"Pass rate {mastery.pass_rate:.1%} below struggling threshold",
                    scaffolding_hint=scaffolding_hint,
                ))

            # Demote declining scenarios
            elif mastery.trend == "declining" and mastery.frequency_weight < 1.5:
                adjustments.append(CurriculumAdjustment(
                    scenario_id=scenario_id,
                    adjustment_type="demote",
                    reason="Performance declining - increase focus",
                    new_frequency=min(2.0, mastery.frequency_weight * 1.5),
                ))

        return adjustments

    def _generate_scaffolding_hint(self, mastery: ScenarioMastery) -> str:
        """Generate scaffolding hint based on mastery state."""
        if mastery.scaffolding_level == 0:
            return "Add step-by-step breakdown of expected approach"
        elif mastery.scaffolding_level == 1:
            return "Include partial solution as starting point"
        elif mastery.scaffolding_level == 2:
            return "Provide explicit hints about common pitfalls"
        else:
            return "Consider splitting into smaller sub-scenarios"

    def apply_adjustment(self, adjustment: CurriculumAdjustment) -> None:
        """Apply a curriculum adjustment."""
        mastery = self.mastery.get(adjustment.scenario_id)
        if not mastery:
            return

        if adjustment.adjustment_type == "graduate":
            mastery.graduated_to = adjustment.harder_variant_id
            mastery.frequency_weight = 0.1

        elif adjustment.adjustment_type == "scaffold":
            mastery.scaffolding_level += 1
            # Reset pass tracking after scaffolding
            mastery.recent_results = []

        elif adjustment.adjustment_type == "demote":
            if adjustment.new_frequency:
                mastery.frequency_weight = adjustment.new_frequency

        elif adjustment.adjustment_type == "promote":
            mastery.frequency_weight = max(0.2, mastery.frequency_weight * 0.7)

        logger.info(
            "curriculum_adjustment_applied",
            scenario_id=adjustment.scenario_id,
            adjustment_type=adjustment.adjustment_type,
        )

    def get_curriculum_report(self) -> dict[str, Any]:
        """Generate a curriculum status report."""
        by_level = {"mastered": [], "learning": [], "struggling": []}
        by_domain: dict[str, list[str]] = {}
        by_trend = {"improving": [], "stable": [], "declining": []}

        for scenario_id, mastery in self.mastery.items():
            by_level[mastery.mastery_level].append(scenario_id)
            by_trend[mastery.trend].append(scenario_id)

            if mastery.domain not in by_domain:
                by_domain[mastery.domain] = []
            by_domain[mastery.domain].append(scenario_id)

        return {
            "total_scenarios": len(self.mastery),
            "mastery_distribution": {
                level: len(scenarios)
                for level, scenarios in by_level.items()
            },
            "trend_distribution": {
                trend: len(scenarios)
                for trend, scenarios in by_trend.items()
            },
            "domain_coverage": {
                domain: len(scenarios)
                for domain, scenarios in by_domain.items()
            },
            "top_performers": [
                {"id": m.scenario_id, "pass_rate": m.pass_rate}
                for m in sorted(
                    self.mastery.values(),
                    key=lambda x: x.pass_rate,
                    reverse=True,
                )[:5]
            ],
            "needs_attention": [
                {"id": m.scenario_id, "pass_rate": m.pass_rate, "trend": m.trend}
                for m in self.mastery.values()
                if m.mastery_level == "struggling" or m.trend == "declining"
            ],
        }


def integrate_with_evolution_harness(
    curriculum: CurriculumController,
    scenario_results: list[tuple[str, bool, float]],
) -> list[CurriculumAdjustment]:
    """
    Integrate curriculum controller with evolution harness.

    Call this after each generation to update curriculum.

    Args:
        curriculum: The curriculum controller.
        scenario_results: List of (scenario_id, passed, score) tuples.

    Returns:
        List of suggested adjustments.
    """
    # Record results
    for scenario_id, passed, _ in scenario_results:
        # Extract domain from scenario_id if possible
        parts = scenario_id.split("-")
        domain = parts[0] if parts else "code"

        curriculum.record_result(
            scenario_id=scenario_id,
            passed=passed,
            domain=domain,
        )

    # Get and apply adjustments
    adjustments = curriculum.get_adjustments()

    # Auto-apply safe adjustments
    for adjustment in adjustments:
        if adjustment.adjustment_type in ("demote", "promote"):
            curriculum.apply_adjustment(adjustment)

    # Save state
    curriculum.save_state()

    return adjustments


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Curriculum controller CLI")
    parser.add_argument("--state", type=Path, default=".cyntra/curriculum_state.json")
    parser.add_argument("--report", action="store_true", help="Print curriculum report")
    args = parser.parse_args()

    controller = CurriculumController(state_path=args.state)

    if args.report:
        report = controller.get_curriculum_report()
        print(json.dumps(report, indent=2))
