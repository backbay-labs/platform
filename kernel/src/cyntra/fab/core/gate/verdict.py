"""Gate verdict model."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum

from .score import GateScore


@dataclass
class GateVerdict:
    """Verdict from gate evaluation."""

    passed: bool
    score: GateScore
    fail_codes: list[str] = field(default_factory=list)
    results: dict[str, object] = field(default_factory=dict)
    next_actions: list[dict[str, object]] = field(default_factory=list)
    metadata: dict[str, object] = field(default_factory=dict)


class FailCode(str, Enum):
    """Known failure codes (placeholder for extensibility)."""

    UNKNOWN = "UNKNOWN"
