"""Boundary coordinate conversions."""

from __future__ import annotations

import math
from typing import Iterable, Sequence

from cyntra.fab.trajectory_space import convert_pose, convert_quaternion, convert_vector

__all__ = [
    "BoundaryConverter",
    "convert_pose",
    "convert_quaternion",
    "convert_vector",
]


def _as_vec3(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float]:
    x, y, z = value
    return float(x), float(y), float(z)


def _quat_mul_xyzw(
    left: Sequence[float] | Iterable[float],
    right: Sequence[float] | Iterable[float],
) -> tuple[float, float, float, float]:
    x1, y1, z1, w1 = left
    x2, y2, z2, w2 = right
    return (
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
    )


def _quat_conjugate_xyzw(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float, float]:
    qx, qy, qz, qw = value
    return (-qx, -qy, -qz, qw)


def _quat_normalize_xyzw(value: Sequence[float] | Iterable[float]) -> tuple[float, float, float, float]:
    qx, qy, qz, qw = value
    norm = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
    if norm == 0.0:
        return (0.0, 0.0, 0.0, 1.0)
    inv = 1.0 / norm
    return (qx * inv, qy * inv, qz * inv, qw * inv)


def _matrix_to_quaternion_xyzw(matrix: Sequence[Sequence[float]]) -> tuple[float, float, float, float]:
    m00, m01, m02 = matrix[0]
    m10, m11, m12 = matrix[1]
    m20, m21, m22 = matrix[2]

    trace = m00 + m11 + m22
    if trace > 0.0:
        s = math.sqrt(trace + 1.0) * 2.0
        qw = 0.25 * s
        qx = (m21 - m12) / s
        qy = (m02 - m20) / s
        qz = (m10 - m01) / s
    elif m00 > m11 and m00 > m22:
        s = math.sqrt(1.0 + m00 - m11 - m22) * 2.0
        qw = (m21 - m12) / s
        qx = 0.25 * s
        qy = (m01 + m10) / s
        qz = (m02 + m20) / s
    elif m11 > m22:
        s = math.sqrt(1.0 + m11 - m00 - m22) * 2.0
        qw = (m02 - m20) / s
        qx = (m01 + m10) / s
        qy = 0.25 * s
        qz = (m12 + m21) / s
    else:
        s = math.sqrt(1.0 + m22 - m00 - m11) * 2.0
        qw = (m10 - m01) / s
        qx = (m02 + m20) / s
        qy = (m12 + m21) / s
        qz = 0.25 * s

    return _quat_normalize_xyzw((qx, qy, qz, qw))


def _apply_matrix(points: Sequence[Sequence[float]], matrix: Sequence[Sequence[float]]) -> list[list[float]]:
    result: list[list[float]] = []
    for point in points:
        x, y, z = _as_vec3(point)
        result.append(
            [
                x * matrix[0][0] + y * matrix[1][0] + z * matrix[2][0],
                x * matrix[0][1] + y * matrix[1][1] + z * matrix[2][1],
                x * matrix[0][2] + y * matrix[1][2] + z * matrix[2][2],
            ]
        )
    return result


class BoundaryConverter:
    """Convert between external coordinate frames and canonical (Blender) frame."""

    _OPENCV_TO_CANONICAL = [
        [1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0],
        [0.0, -1.0, 0.0],
    ]
    _CANONICAL_TO_GODOT = [
        [1.0, 0.0, 0.0],
        [0.0, 0.0, -1.0],
        [0.0, 1.0, 0.0],
    ]

    @staticmethod
    def from_opencv(points: Sequence[Sequence[float]] | Sequence[float]) -> list[list[float]]:
        """Convert OpenCV Y-down points to canonical Z-up."""
        import importlib

        np = importlib.util.find_spec("numpy")
        if np is not None:
            import numpy as _np

            arr = _np.asarray(points, dtype=float)
            if arr.ndim == 1:
                arr = arr[None, :]
            mat = _np.asarray(BoundaryConverter._OPENCV_TO_CANONICAL, dtype=float)
            converted = arr @ mat
            return converted.tolist()

        if isinstance(points, (list, tuple)) and len(points) == 3 and not isinstance(points[0], (list, tuple)):
            points = [points]  # type: ignore[list-item]
        return _apply_matrix(points, BoundaryConverter._OPENCV_TO_CANONICAL)

    @staticmethod
    def to_godot(points: Sequence[Sequence[float]] | Sequence[float]) -> list[list[float]]:
        """Convert canonical Z-up points to Godot Y-up with -Z forward."""
        import importlib

        np = importlib.util.find_spec("numpy")
        if np is not None:
            import numpy as _np

            arr = _np.asarray(points, dtype=float)
            if arr.ndim == 1:
                arr = arr[None, :]
            mat = _np.asarray(BoundaryConverter._CANONICAL_TO_GODOT, dtype=float)
            converted = arr @ mat
            return converted.tolist()

        if isinstance(points, (list, tuple)) and len(points) == 3 and not isinstance(points[0], (list, tuple)):
            points = [points]  # type: ignore[list-item]
        return _apply_matrix(points, BoundaryConverter._CANONICAL_TO_GODOT)

    @staticmethod
    def quaternion_opencv_to_canonical(q_xyzw: Sequence[float]) -> list[float]:
        """Convert quaternion from OpenCV frame to canonical (Blender) frame."""
        q_frame = _matrix_to_quaternion_xyzw(BoundaryConverter._OPENCV_TO_CANONICAL)
        q_opencv = _quat_normalize_xyzw(q_xyzw)
        q_rotated = _quat_mul_xyzw(q_frame, _quat_mul_xyzw(q_opencv, _quat_conjugate_xyzw(q_frame)))
        return list(_quat_normalize_xyzw(q_rotated))

    @staticmethod
    def from_gen3r(points, camera_poses: list[dict]) -> tuple[list[list[float]], list[dict]]:
        """Convert Gen3R output to canonical format."""
        canonical_points = BoundaryConverter.from_opencv(points)

        canonical_poses = []
        for pose in camera_poses:
            pose_vec = pose.get("camera_pose") or []
            if len(pose_vec) != 7:
                canonical_poses.append(pose)
                continue
            pos = pose_vec[:3]
            quat = pose_vec[3:]

            canonical_pos = BoundaryConverter.from_opencv([pos])[0]
            canonical_quat = BoundaryConverter.quaternion_opencv_to_canonical(quat)

            canonical_poses.append({**pose, "camera_pose": list(canonical_pos) + canonical_quat})

        return canonical_points, canonical_poses
