"""Critic protocol and results."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol, runtime_checkable

from cyntra.fab.core.artifact import ArtifactRef
from cyntra.fab.core.gate.config import CriticConfig


@dataclass
class CriticResult:
    """Result from a critic evaluation."""

    critic_id: str
    score: float
    passed: bool
    fail_codes: list[str]
    details: dict
    duration_ms: int | None = None


@runtime_checkable
class Critic(Protocol):
    """Protocol for quality critics."""

    critic_id: str

    def evaluate(
        self,
        artifact: ArtifactRef,
        renders: list[Path] | None,
        config: CriticConfig,
    ) -> CriticResult:
        """Evaluate artifact quality."""
        ...
