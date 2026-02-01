"""Artifact contract validation stubs."""

from __future__ import annotations

from pathlib import Path
from typing import Iterable


def validate_artifact_paths(paths: Iterable[Path]) -> list[str]:
    """Basic existence validation for artifact paths."""
    errors: list[str] = []
    for path in paths:
        if not path.exists():
            errors.append(f"Missing artifact: {path}")
    return errors
