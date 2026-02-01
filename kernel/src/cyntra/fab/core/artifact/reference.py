"""Artifact references with provenance."""

from dataclasses import dataclass, field
from pathlib import Path

from .contract import CANONICAL, CanonicalContract


@dataclass(frozen=True)
class ArtifactRef:
    """Reference to an artifact with provenance."""

    path: Path
    sha256: str
    stage_id: str
    created_at: str
    size_bytes: int | None = None
    metadata: dict = field(default_factory=dict)

    @property
    def contract(self) -> CanonicalContract:
        return CANONICAL
