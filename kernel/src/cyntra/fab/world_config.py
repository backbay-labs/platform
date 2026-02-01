"""World configuration loader - re-exports from canonical location."""

from __future__ import annotations

from pathlib import Path

from cyntra.fab.core.pipeline.world_config import WorldConfig, load_world_config

__all__ = ["WorldConfig", "load_world_config", "load_world_config_from_dir"]


def load_world_config_from_dir(world_dir: Path) -> WorldConfig:
    """Legacy helper: accept a directory and load its `world.yaml`."""
    return load_world_config(world_dir)

