"""Game-ready critics."""

from .godot_compat import GodotCompatCritic
from .material_slots import MaterialSlotsCritic
from .uv_coverage import UVCoverageCritic

__all__ = ["GodotCompatCritic", "MaterialSlotsCritic", "UVCoverageCritic"]
