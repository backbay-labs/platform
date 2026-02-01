"""Godot stage package.

Keep imports lightweight so `cyntra.fab.stages` can be imported without pulling
in the full Godot toolchain (and its transitive deps) unless explicitly used.
"""

from .executor import GodotStageExecutor

__all__ = ["GodotStageExecutor"]
