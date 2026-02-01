"""Spawn analysis schema."""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class SpawnAnalysis:
    spawns: list[dict[str, Any]] = field(default_factory=list)
