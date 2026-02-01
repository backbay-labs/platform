from __future__ import annotations

import math
from typing import Iterable, Literal, Sequence

TrajectorySpace = Literal["blender", "godot"]


def _as_vec3(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float]:
    x, y, z = value
    return float(x), float(y), float(z)


def _as_quat_xyzw(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float, float]:
    qx, qy, qz, qw = value
    return float(qx), float(qy), float(qz), float(qw)


def _quat_mul_xyzw(
    left: Sequence[float] | Iterable[float],
    right: Sequence[float] | Iterable[float],
) -> tuple[float, float, float, float]:
    """Quaternion multiply in (x, y, z, w) ordering (w last)."""
    x1, y1, z1, w1 = _as_quat_xyzw(left)
    x2, y2, z2, w2 = _as_quat_xyzw(right)

    w = w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2
    x = w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2
    y = w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2
    z = w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2
    return (x, y, z, w)


def _quat_conjugate_xyzw(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float, float]:
    qx, qy, qz, qw = _as_quat_xyzw(value)
    return (-qx, -qy, -qz, qw)


def _quat_normalize_xyzw(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float, float]:
    qx, qy, qz, qw = _as_quat_xyzw(value)
    norm = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
    if norm == 0.0:
        return (0.0, 0.0, 0.0, 1.0)
    inv = 1.0 / norm
    return (qx * inv, qy * inv, qz * inv, qw * inv)


def convert_vector(space_from: TrajectorySpace, space_to: TrajectorySpace, value: Sequence[float]) -> list[float]:
    """Convert a 3D vector between coordinate spaces."""
    if space_from == space_to:
        x, y, z = _as_vec3(value)
        return [x, y, z]

    if space_from == "godot" and space_to == "blender":
        x, y, z = _as_vec3(value)
        return [x, -z, y]

    if space_from == "blender" and space_to == "godot":
        x, y, z = _as_vec3(value)
        return [x, z, -y]

    raise ValueError(f"Unsupported trajectory space conversion: {space_from} -> {space_to}")


def convert_quaternion(
    space_from: TrajectorySpace,
    space_to: TrajectorySpace,
    quat_xyzw: Sequence[float],
) -> list[float]:
    """
    Convert an orientation quaternion between coordinate spaces.

    Input/output ordering is `[qx, qy, qz, qw]` (w last).
    """
    if space_from == space_to:
        return list(_quat_normalize_xyzw(quat_xyzw))

    # Godot uses Y-up; Blender uses Z-up. The fixed basis rotation between them
    # is +90 degrees about +X (right-handed), which maps:
    #   (x, y, z)_godot -> (x, -z, y)_blender
    half = math.radians(90.0) * 0.5
    q_basis = (math.sin(half), 0.0, 0.0, math.cos(half))  # (x, y, z, w)

    if space_from == "godot" and space_to == "blender":
        return list(_quat_normalize_xyzw(_quat_mul_xyzw(q_basis, quat_xyzw)))

    if space_from == "blender" and space_to == "godot":
        q_inv = _quat_conjugate_xyzw(q_basis)
        return list(_quat_normalize_xyzw(_quat_mul_xyzw(q_inv, quat_xyzw)))

    raise ValueError(f"Unsupported trajectory space conversion: {space_from} -> {space_to}")


def convert_pose(
    space_from: TrajectorySpace,
    space_to: TrajectorySpace,
    pose_xyzw: Sequence[float],
) -> list[float]:
    """
    Convert a camera pose `[x, y, z, qx, qy, qz, qw]` between coordinate spaces.
    """
    if len(pose_xyzw) != 7:
        raise ValueError(f"Expected pose length 7, got {len(pose_xyzw)}")

    pos = convert_vector(space_from, space_to, pose_xyzw[:3])
    quat = convert_quaternion(space_from, space_to, pose_xyzw[3:7])
    return pos + quat

