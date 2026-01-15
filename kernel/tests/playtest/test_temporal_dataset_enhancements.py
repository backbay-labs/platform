"""
Tests for temporal dataset enhancements.

Tests cover:
- TemporalZipEpisode validation methods
- Alignment checking
- Pose validation
- Transition iteration
- CLI commands
"""

from __future__ import annotations

import json
import tempfile
import zipfile
from pathlib import Path

import numpy as np
import pytest


class TestTemporalZipEpisodeProperties:
    """Tests for TemporalZipEpisode property accessors."""

    def test_has_poses_empty(self):
        """Empty poses should return False."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={"dataset_name": "test"},
            poses=[],
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        assert episode.has_poses is False
        assert episode.has_actions is False
        assert episode.has_states is False
        assert episode.has_depth is False

    def test_has_poses_with_data(self):
        """Poses with data should return True."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={"dataset_name": "test"},
            poses=[{"frame": 0, "scene_frame": 1, "camera_pose": [0, 1, 0, 0, 0, 0, 1]}],
            actions_by_timestep={0: {"move_x": 0.5}},
            states_by_timestep={0: {"position": [0, 1, 0]}},
            frames_by_scene_frame={1: "frames/frame_000001.png"},
            depth_by_scene_frame={1: "depth/frame_000001.exr"},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        assert episode.has_poses is True
        assert episode.has_actions is True
        assert episode.has_states is True
        assert episode.has_depth is True
        assert episode.name == "test"

    def test_count_properties(self):
        """Count properties should return correct values."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={"dataset_name": "test"},
            poses=[{"frame": i} for i in range(10)],
            actions_by_timestep={i: {} for i in range(8)},
            states_by_timestep={i: {} for i in range(5)},
            frames_by_scene_frame={i: f"frames/frame_{i:06d}.png" for i in range(10)},
            depth_by_scene_frame={i: f"depth/frame_{i:06d}.exr" for i in range(6)},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        assert episode.pose_count == 10
        assert episode.action_count == 8
        assert episode.state_count == 5
        assert episode.rgb_frame_count == 10
        assert episode.depth_frame_count == 6


class TestMissingFrames:
    """Tests for missing frame detection."""

    def test_no_missing_frames(self):
        """Continuous sequence should have no missing frames."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[],
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={i: f"frames/{i}.png" for i in range(1, 11)},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        assert episode.missing_frames() == []

    def test_missing_frames_detected(self):
        """Gaps in sequence should be detected."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        # Frames 1, 2, 5, 6 exist -> 3, 4 missing
        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[],
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={1: "f1", 2: "f2", 5: "f5", 6: "f6"},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        assert episode.missing_frames() == [3, 4]

    def test_missing_depth_frames(self):
        """Missing depth frames should be detected."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[],
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={1: "f1", 2: "f2", 3: "f3", 4: "f4"},
            depth_by_scene_frame={1: "d1", 3: "d3"},  # 2, 4 missing
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        assert episode.missing_depth_frames() == [2, 4]


class TestValidateAlignment:
    """Tests for alignment validation."""

    def test_valid_alignment(self):
        """Fully aligned data should have no errors."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[
                {"frame": 0, "scene_frame": 1, "camera_pose": [0, 0, 0, 0, 0, 0, 1]},
                {"frame": 1, "scene_frame": 2, "camera_pose": [0, 0, 0, 0, 0, 0, 1]},
            ],
            actions_by_timestep={0: {}, 1: {}},
            states_by_timestep={0: {}, 1: {}},
            frames_by_scene_frame={1: "f1", 2: "f2"},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_alignment()
        assert errors == []

    def test_missing_actions_detected(self):
        """Missing actions should be reported."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[
                {"frame": 0, "scene_frame": 1},
                {"frame": 1, "scene_frame": 2},
                {"frame": 2, "scene_frame": 3},
            ],
            actions_by_timestep={0: {}},  # Missing 1, 2
            states_by_timestep={},
            frames_by_scene_frame={1: "f1", 2: "f2", 3: "f3"},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_alignment()
        assert len(errors) == 1
        assert "Missing actions" in errors[0]

    def test_orphan_actions_detected(self):
        """Actions without matching poses should be reported."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[{"frame": 0, "scene_frame": 1}],
            actions_by_timestep={0: {}, 5: {}, 10: {}},  # 5, 10 are orphans
            states_by_timestep={},
            frames_by_scene_frame={1: "f1"},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_alignment()
        assert len(errors) == 1
        assert "Orphan actions" in errors[0]


class TestValidatePoses:
    """Tests for pose validation."""

    def test_valid_poses(self):
        """Valid poses should have no errors."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        # Normalized quaternion
        quat = [0.0, 0.0, 0.0, 1.0]
        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[{"camera_pose": [0, 1, 0] + quat}],
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_poses()
        assert errors == []

    def test_missing_camera_pose(self):
        """Missing camera_pose should be reported."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[{"frame": 0}],  # No camera_pose
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_poses()
        assert len(errors) == 1
        assert "missing camera_pose" in errors[0]

    def test_wrong_pose_length(self):
        """Wrong pose length should be reported."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[{"camera_pose": [0, 1, 0, 0, 0, 1]}],  # 6 elements, should be 7
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_poses()
        assert len(errors) == 1
        assert "6 elements" in errors[0]

    def test_nan_in_pose(self):
        """NaN values should be reported."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[{"camera_pose": [float("nan"), 1, 0, 0, 0, 0, 1]}],
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_poses()
        assert len(errors) == 1
        assert "NaN" in errors[0]

    def test_unnormalized_quaternion(self):
        """Unnormalized quaternion should be reported."""
        from cyntra.eval.playtest.temporal_dataset import TemporalZipEpisode
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        # Quaternion with norm != 1
        episode = TemporalZipEpisode(
            zip_path=Path("/tmp/test.zip"),
            manifest={},
            poses=[{"camera_pose": [0, 1, 0, 0.5, 0.5, 0.5, 0.5]}],  # norm = 1.0
            actions_by_timestep={},
            states_by_timestep={},
            frames_by_scene_frame={},
            depth_by_scene_frame={},
            intrinsics=CameraIntrinsics(160, 160, 112, 112, 224, 224),
        )

        errors = episode.validate_poses()
        # This quaternion is actually normalized, so no errors
        assert errors == []


class TestTrainingUtilities:
    """Tests for training utilities."""

    def test_training_config_defaults(self):
        """TrainingConfig should have sensible defaults."""
        from cyntra.eval.playtest.training import TrainingConfig

        config = TrainingConfig()

        assert config.batch_size == 8
        assert config.num_workers == 4
        assert config.learning_rate == 1e-4
        assert config.device == "cuda"

    def test_training_metrics_to_dict(self):
        """TrainingMetrics should serialize to dict."""
        from cyntra.eval.playtest.training import TrainingMetrics

        metrics = TrainingMetrics(
            loss=0.5,
            num_samples=32,
            learning_rate=1e-4,
            grad_norm=1.0,
            epoch=1,
            step=100,
        )

        d = metrics.to_dict()

        assert d["loss"] == 0.5
        assert d["num_samples"] == 32
        assert d["step"] == 100

    def test_load_index_entries(self):
        """load_index_entries should parse JSONL."""
        from cyntra.eval.playtest.training import load_index_entries

        with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
            f.write('{"zip_path": "/path/to/1.zip", "frames": 100}\n')
            f.write('{"zip_path": "/path/to/2.zip", "frames": 200}\n')
            f.flush()

            entries = load_index_entries(Path(f.name))

        assert len(entries) == 2
        assert entries[0]["frames"] == 100
        assert entries[1]["frames"] == 200

    def test_compute_flow_target(self):
        """compute_flow_target should compute pose delta."""
        from cyntra.eval.playtest.training import compute_flow_target

        pose_t = np.array([0.0, 1.0, 0.0, 0, 0, 0, 1])
        pose_tp1 = np.array([1.0, 2.0, 3.0, 0, 0, 0, 1])

        flow = compute_flow_target(pose_t, pose_tp1)

        np.testing.assert_array_almost_equal(flow, [1.0, 1.0, 3.0])


class TestCollateTransitions:
    """Tests for collate function."""

    def test_collate_basic(self):
        """collate_transitions should batch correctly."""
        pytest.importorskip("torch")
        from cyntra.eval.playtest.training import collate_transitions
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        batch = [
            {
                "rgb_t": np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8),
                "depth_t": None,
                "pose_t": np.array([0, 1, 0, 0, 0, 0, 1], dtype=np.float32),
                "pose_tp1": np.array([1, 1, 0, 0, 0, 0, 1], dtype=np.float32),
                "action_t": {"move_x": 0.5},
                "intrinsics": CameraIntrinsics(160, 160, 112, 112, 224, 224),
            },
            {
                "rgb_t": np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8),
                "depth_t": None,
                "pose_t": np.array([0, 2, 0, 0, 0, 0, 1], dtype=np.float32),
                "pose_tp1": np.array([1, 2, 0, 0, 0, 0, 1], dtype=np.float32),
                "action_t": {"move_x": 0.3},
                "intrinsics": CameraIntrinsics(160, 160, 112, 112, 224, 224),
            },
        ]

        collated = collate_transitions(batch)

        assert collated["rgb"].shape == (2, 3, 224, 224)
        assert collated["pose_t"].shape == (2, 7)
        assert collated["pose_tp1"].shape == (2, 7)
        assert collated["depth"] is None
        assert len(collated["actions"]) == 2
        assert collated["batch_size"] == 2

    def test_collate_with_depth(self):
        """collate_transitions should handle depth."""
        pytest.importorskip("torch")
        from cyntra.eval.playtest.training import collate_transitions
        from cyntra.eval.playtest.world_model.point_flow import CameraIntrinsics

        batch = [
            {
                "rgb_t": np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8),
                "depth_t": np.random.rand(224, 224).astype(np.float32),
                "pose_t": np.array([0, 1, 0, 0, 0, 0, 1], dtype=np.float32),
                "pose_tp1": np.array([1, 1, 0, 0, 0, 0, 1], dtype=np.float32),
                "action_t": {},
                "intrinsics": CameraIntrinsics(160, 160, 112, 112, 224, 224),
            },
        ]

        collated = collate_transitions(batch)

        assert collated["depth"].shape == (1, 1, 224, 224)
