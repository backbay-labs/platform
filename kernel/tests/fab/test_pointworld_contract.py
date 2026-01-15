import math

import pytest

from cyntra.fab.trajectory_space import convert_pose, convert_quaternion, convert_vector
from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics


def _quat_mul_xyzw(a: list[float], b: list[float]) -> list[float]:
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return [
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ]


def _quat_conj_xyzw(q: list[float]) -> list[float]:
    qx, qy, qz, qw = q
    return [-qx, -qy, -qz, qw]


def _quat_rotate_vec(q_xyzw: list[float], v_xyz: list[float]) -> list[float]:
    vq = [v_xyz[0], v_xyz[1], v_xyz[2], 0.0]
    return _quat_mul_xyzw(_quat_mul_xyzw(q_xyzw, vq), _quat_conj_xyzw(q_xyzw))[:3]


def test_trajectory_space_vector_roundtrip() -> None:
    v_g = [1.0, 2.0, 3.0]
    v_b = convert_vector("godot", "blender", v_g)
    assert v_b == [1.0, -3.0, 2.0]
    assert convert_vector("blender", "godot", v_b) == v_g


def test_trajectory_space_quaternion_godot_identity_maps_basis_rotation() -> None:
    q_identity = [0.0, 0.0, 0.0, 1.0]
    q_b = convert_quaternion("godot", "blender", q_identity)

    half = math.radians(90.0) * 0.5
    expected = [math.sin(half), 0.0, 0.0, math.cos(half)]
    assert q_b == pytest.approx(expected, abs=1e-6)

    # Local camera forward (-Z) should map to Blender +Y after conversion.
    forward_local = [0.0, 0.0, -1.0]
    forward_world = _quat_rotate_vec(q_b, forward_local)
    assert forward_world == pytest.approx([0.0, 1.0, 0.0], abs=1e-6)


def test_trajectory_space_pose_roundtrip() -> None:
    pose_g = [1.0, 2.0, 3.0, 0.0, 0.0, 0.0, 1.0]
    pose_b = convert_pose("godot", "blender", pose_g)
    assert pose_b[:3] == [1.0, -3.0, 2.0]
    assert convert_pose("blender", "godot", pose_b) == pytest.approx(pose_g, abs=1e-6)


def test_intrinsics_from_vertical_fov_respects_aspect_ratio() -> None:
    intrinsics = CameraIntrinsics.from_fov(fov_degrees=90.0, width=200, height=100)
    assert intrinsics.fy == pytest.approx(50.0, abs=1e-6)
    assert intrinsics.fx == pytest.approx(100.0, abs=1e-6)

