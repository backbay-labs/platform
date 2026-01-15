"""Coordinate system definitions."""

from dataclasses import dataclass


@dataclass(frozen=True)
class CoordinateSystem:
    """Coordinate system definition."""

    name: str
    up_axis: str
    forward_axis: str
    handedness: str


BLENDER = CoordinateSystem(name="blender", up_axis="Z", forward_axis="-Y", handedness="right")
GODOT = CoordinateSystem(name="godot", up_axis="Y", forward_axis="-Z", handedness="right")
OPENCV = CoordinateSystem(name="opencv", up_axis="-Y", forward_axis="Z", handedness="right")
CANONICAL = BLENDER
