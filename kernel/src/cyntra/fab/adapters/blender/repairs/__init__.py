"""Auto-repair Blender scripts."""

from .auto_uv import execute as auto_uv
from .fix_normals import execute as fix_normals
from .make_watertight import execute as make_watertight
from .remove_degenerates import execute as remove_degenerates

__all__ = ["auto_uv", "fix_normals", "make_watertight", "remove_degenerates"]
