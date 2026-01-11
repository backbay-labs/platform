"""
Cyntra Terraform - Cross-tool terrain and city pipeline.

This module provides deterministic terrain and city generation with:
- BrushPacks: Reusable terrain stamps and operations
- Ops Logs: Replayable operation sequences
- Compiler: Deterministic build from sources + ops → artifacts
- Adapters: Blender and Godot integration

The terraform pipeline produces gated, reproducible world artifacts.
"""

from .config import TerraformWorldConfig, BrushConfig
from .compiler import TerraformCompiler
from .brush import BrushPack, load_brushpack
from .ops import TerrainOp, parse_ops_log

__all__ = [
    "TerraformWorldConfig",
    "BrushConfig",
    "TerraformCompiler",
    "BrushPack",
    "load_brushpack",
    "TerrainOp",
    "parse_ops_log",
]
