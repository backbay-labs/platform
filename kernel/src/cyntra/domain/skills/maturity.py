from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pydantic import BaseModel, ConfigDict, field_validator


class SkillMaturity(BaseModel):
    """
    Uncertainty-aware maturity score from successes/failures.

    Uses a Beta(1,1) prior with an uncertainty penalty:
        p_hat = (s + 1) / (s + f + 2)
        uncertainty = sqrt(p_hat * (1 - p_hat) / (s + f + 2))
        V = p_hat - lambda * uncertainty
    """

    model_config = ConfigDict(extra="forbid")

    successes: int = 0
    failures: int = 0

    @field_validator("successes", "failures")
    @classmethod
    def _non_negative(cls, value: int) -> int:
        if value < 0:
            raise ValueError("must be >= 0")
        return value

    @property
    def trials(self) -> int:
        return self.successes + self.failures

    def p_hat(self) -> float:
        return (self.successes + 1.0) / (self.successes + self.failures + 2.0)

    def uncertainty(self) -> float:
        denom = self.successes + self.failures + 2.0
        p = self.p_hat()
        return math.sqrt((p * (1.0 - p)) / denom)

    def score(self, *, lambda_: float = 1.0) -> float:
        return self.p_hat() - lambda_ * self.uncertainty()

    def is_mature(
        self,
        *,
        min_trials: int = 20,
        min_score: float = 0.80,
        lambda_: float = 1.0,
    ) -> bool:
        return self.trials >= min_trials and self.score(lambda_=lambda_) >= min_score


@dataclass
class SkillMaturityStore:
    """
    Simple JSON-backed maturity store.

    Intended for local development and deterministic replay; does not attempt
    cross-process locking.
    """

    path: Path = Path(".cyntra/skills/maturity.json")

    def load(self) -> dict[str, SkillMaturity]:
        if not self.path.exists():
            return {}
        data = json.loads(self.path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return {}
        out: dict[str, SkillMaturity] = {}
        for skill_id, value in data.items():
            if not isinstance(skill_id, str) or not isinstance(value, dict):
                continue
            out[skill_id] = SkillMaturity.model_validate(value)
        return out

    def save(self, maturity: dict[str, SkillMaturity]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload: dict[str, Any] = {
            skill_id: m.model_dump() for skill_id, m in sorted(maturity.items(), key=lambda kv: kv[0])
        }
        tmp_path = self.path.with_suffix(self.path.suffix + ".tmp")
        tmp_path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        tmp_path.replace(self.path)

    def record_result(self, skill_id: str, *, passed: bool) -> SkillMaturity:
        maturity = self.load()
        current = maturity.get(skill_id) or SkillMaturity()
        updated = SkillMaturity(
            successes=current.successes + (1 if passed else 0),
            failures=current.failures + (0 if passed else 1),
        )
        maturity[skill_id] = updated
        self.save(maturity)
        return updated
