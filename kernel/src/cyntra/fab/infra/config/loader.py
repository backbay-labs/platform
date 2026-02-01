"""Unified config loader."""

from __future__ import annotations

from pathlib import Path

from .gate_config import find_gate_config, load_gate_config
from .world_config import WorldConfig


def load_world_config(path: Path) -> WorldConfig:
    return WorldConfig(path)


__all__ = ["find_gate_config", "load_gate_config", "load_world_config"]
