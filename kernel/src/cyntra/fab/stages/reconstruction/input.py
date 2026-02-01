"""Reconstruction input model."""

from dataclasses import dataclass
from pathlib import Path


@dataclass
class ReconstructionInput:
    video: Path | None = None
    frames: list[Path] | None = None
    trajectory: Path | None = None
