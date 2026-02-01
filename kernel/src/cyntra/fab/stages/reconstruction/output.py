"""Reconstruction output model."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class ReconstructionOutput:
    success: bool
    point_cloud: Path | None = None
    camera_poses: Path | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)
