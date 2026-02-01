"""Gate scoring models."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class GateScore:
    """Aggregate score for a gate evaluation."""

    overall: float
    by_critic: dict[str, float] = field(default_factory=dict)
    threshold: float | None = None


@dataclass
class WeightedScore:
    """Weighted scoring details."""

    weights: dict[str, float]

    def compute(self, scores: dict[str, float]) -> float:
        total = 0.0
        for critic_id, weight in self.weights.items():
            total += weight * scores.get(critic_id, 0.0)
        return total
