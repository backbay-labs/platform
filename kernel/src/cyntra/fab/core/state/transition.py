"""Fab transition model."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .asset_state import FabAssetState


@dataclass(frozen=True)
class FabTransition:
    """State transition for fab dynamics tracking."""

    from_state: FabAssetState
    to_state: FabAssetState
    action: dict[str, Any]
    context: dict[str, Any] = field(default_factory=dict)
    observations: dict[str, Any] = field(default_factory=dict)
