"""
World Configuration Loading and Validation.

This module re-exports from the canonical location at core/pipeline/world_config.py.
Import from here for backward compatibility.
"""

from cyntra.fab.core.pipeline.world_config import WorldConfig, load_world_config

__all__ = ["WorldConfig", "load_world_config"]
