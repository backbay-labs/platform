"""Gate evaluator orchestration."""

from __future__ import annotations

from pathlib import Path

from cyntra.fab.core.artifact import ArtifactRef
from cyntra.fab.core.gate.config import GateConfig
from cyntra.fab.core.gate.critic import Critic, CriticResult
from cyntra.fab.core.gate.score import GateScore, WeightedScore
from cyntra.fab.core.gate.verdict import GateVerdict


class GateEvaluator:
    """Orchestrates critic evaluation and verdict."""

    def __init__(self, critics: dict[str, Critic]):
        self._critics = critics

    def evaluate(
        self,
        artifact: ArtifactRef,
        config: GateConfig,
        renders: list[Path] | None = None,
    ) -> GateVerdict:
        results: dict[str, CriticResult] = {}
        scores: dict[str, float] = {}
        fail_codes: list[str] = []

        for critic_id, critic_config in config.critics.items():
            if not critic_config.enabled:
                continue
            critic = self._critics.get(critic_id)
            if not critic:
                continue
            result = critic.evaluate(artifact, renders, critic_config)
            results[critic_id] = result
            scores[critic_id] = result.score
            if not result.passed:
                fail_codes.extend(result.fail_codes)

        weighted = WeightedScore(config.decision.weights)
        overall = weighted.compute(scores)
        score = GateScore(
            overall=overall,
            by_critic=scores,
            threshold=config.decision.overall_pass_min,
        )

        for critic_id, floor in config.decision.subscore_floors.items():
            if scores.get(critic_id, 0.0) < floor:
                fail_codes.append(f"{critic_id.upper()}_FLOOR")

        hard_fail = any(code in config.hard_fail_codes for code in fail_codes)
        passed = overall >= config.decision.overall_pass_min and not fail_codes and not hard_fail

        return GateVerdict(
            passed=passed,
            score=score,
            fail_codes=fail_codes,
            results=results,
        )
