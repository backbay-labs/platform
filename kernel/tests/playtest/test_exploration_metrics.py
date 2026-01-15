"""Tests for exploration quality metrics."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from cyntra.eval.playtest.exploration_metrics import (
    ActionDiversity,
    CumulativeCoverageTracker,
    EpisodeQualityAnalyzer,
    EpisodeQualityScore,
    SpatialCoverage,
    TrajectoryQuality,
    compute_episode_quality,
)


class TestSpatialCoverage:
    """Tests for SpatialCoverage."""

    def test_init(self):
        """Test initialization."""
        coverage = SpatialCoverage(voxel_size=2.0)
        assert coverage.voxel_size == 2.0
        assert len(coverage.visited_voxels) == 0
        assert len(coverage.position_history) == 0

    def test_add_position(self):
        """Test adding positions."""
        coverage = SpatialCoverage(voxel_size=1.0)
        coverage.add_position(1.5, 2.5, 3.5)

        assert len(coverage.position_history) == 1
        assert (1, 2, 3) in coverage.visited_voxels

    def test_position_to_voxel(self):
        """Test voxel coordinate calculation."""
        coverage = SpatialCoverage(voxel_size=2.0)

        # Positions within same voxel
        coverage.add_position(0.5, 0.5, 0.5)
        coverage.add_position(1.5, 1.5, 1.5)

        assert len(coverage.visited_voxels) == 1
        assert (0, 0, 0) in coverage.visited_voxels

    def test_unique_voxels(self):
        """Test counting unique voxels."""
        coverage = SpatialCoverage(voxel_size=1.0)

        # Add positions in different voxels
        coverage.add_position(0.5, 0.5, 0.5)
        coverage.add_position(1.5, 0.5, 0.5)
        coverage.add_position(2.5, 0.5, 0.5)

        assert coverage.unique_voxels == 3

    def test_total_distance(self):
        """Test distance calculation."""
        coverage = SpatialCoverage()

        coverage.add_position(0.0, 0.0, 0.0)
        coverage.add_position(3.0, 4.0, 0.0)  # 5 units away

        assert abs(coverage.total_distance - 5.0) < 0.01

    def test_total_distance_3d(self):
        """Test 3D distance calculation."""
        coverage = SpatialCoverage()

        coverage.add_position(0.0, 0.0, 0.0)
        coverage.add_position(1.0, 2.0, 2.0)  # sqrt(1 + 4 + 4) = 3

        assert abs(coverage.total_distance - 3.0) < 0.01

    def test_bounding_box_volume(self):
        """Test bounding box volume."""
        coverage = SpatialCoverage()

        coverage.add_position(0.0, 0.0, 0.0)
        coverage.add_position(10.0, 5.0, 2.0)

        # Volume should be 10 * 5.1 * 2 = 102 (with 0.1 padding on y)
        assert coverage.bounding_box_volume > 0

    def test_coverage_density(self):
        """Test coverage density calculation."""
        coverage = SpatialCoverage(voxel_size=1.0)

        # Fill a 3x3x3 cube completely
        for x in range(3):
            for y in range(3):
                for z in range(3):
                    coverage.add_position(x + 0.5, y + 0.5, z + 0.5)

        assert abs(coverage.coverage_density - 1.0) < 0.01

    def test_to_dict(self):
        """Test serialization."""
        coverage = SpatialCoverage()
        coverage.add_position(0.0, 0.0, 0.0)

        result = coverage.to_dict()

        assert "voxel_size" in result
        assert "unique_voxels" in result
        assert "total_distance" in result
        assert "coverage_density" in result

    def test_merge(self):
        """Test merging coverage from two instances."""
        cov1 = SpatialCoverage(voxel_size=1.0)
        cov1.add_position(0.5, 0.5, 0.5)
        cov1.add_position(1.5, 0.5, 0.5)

        cov2 = SpatialCoverage(voxel_size=1.0)
        cov2.add_position(2.5, 0.5, 0.5)
        cov2.add_position(3.5, 0.5, 0.5)

        merged = cov1.merge(cov2)

        assert merged.unique_voxels == 4
        assert len(merged.position_history) == 4


class TestActionDiversity:
    """Tests for ActionDiversity."""

    def test_init(self):
        """Test initialization."""
        diversity = ActionDiversity()
        assert len(diversity.continuous_actions) == 0

    def test_add_action(self):
        """Test adding actions."""
        diversity = ActionDiversity()
        diversity.add_action({
            "move_x": 0.5,
            "move_y": 0.3,
            "look_x": 0.1,
            "look_y": 0.0,
            "jump": True,
        })

        assert len(diversity.continuous_actions) == 1
        assert diversity.button_counts["jump"] == 1

    def test_movement_entropy_single_direction(self):
        """Test entropy with single direction."""
        diversity = ActionDiversity()

        # All movement in same direction
        for _ in range(10):
            diversity.add_action({"move_x": 1.0, "move_y": 0.0})

        # Low entropy (all same direction)
        assert diversity.movement_entropy < 1.0

    def test_movement_entropy_uniform(self):
        """Test entropy with uniform directions."""
        diversity = ActionDiversity()

        # Movement in all directions
        directions = [
            (1.0, 0.0), (0.0, 1.0), (-1.0, 0.0), (0.0, -1.0),
            (0.7, 0.7), (-0.7, 0.7), (-0.7, -0.7), (0.7, -0.7),
        ]
        for dx, dy in directions:
            diversity.add_action({"move_x": dx, "move_y": dy})

        # Higher entropy (varied directions)
        assert diversity.movement_entropy > 2.0

    def test_idle_ratio(self):
        """Test idle ratio calculation."""
        diversity = ActionDiversity()

        # 5 idle, 5 moving
        for _ in range(5):
            diversity.add_action({"move_x": 0.0, "move_y": 0.0})
        for _ in range(5):
            diversity.add_action({"move_x": 1.0, "move_y": 0.0})

        assert 0.4 < diversity.idle_ratio < 0.6

    def test_button_diversity(self):
        """Test button diversity counting."""
        diversity = ActionDiversity()

        diversity.add_action({"jump": True})
        diversity.add_action({"sprint": True})
        diversity.add_action({"interact": True})

        assert diversity.button_diversity == 3

    def test_movement_std(self):
        """Test movement standard deviation."""
        diversity = ActionDiversity()

        # Varied movement
        diversity.add_action({"move_x": 1.0, "move_y": 0.0})
        diversity.add_action({"move_x": -1.0, "move_y": 0.0})
        diversity.add_action({"move_x": 0.0, "move_y": 1.0})
        diversity.add_action({"move_x": 0.0, "move_y": -1.0})

        std_x, std_y = diversity.movement_std
        assert std_x > 0.5
        assert std_y > 0.5

    def test_to_dict(self):
        """Test serialization."""
        diversity = ActionDiversity()
        diversity.add_action({"move_x": 0.5, "move_y": 0.5, "jump": True})

        result = diversity.to_dict()

        assert "movement_entropy" in result
        assert "idle_ratio" in result
        assert "button_diversity" in result
        assert "action_distribution" in result


class TestTrajectoryQuality:
    """Tests for TrajectoryQuality."""

    def test_init(self):
        """Test initialization."""
        quality = TrajectoryQuality()
        assert len(quality.velocities) == 0

    def test_add_frame(self):
        """Test adding frames."""
        quality = TrajectoryQuality()

        quality.add_frame((0.0, 0.0, 0.0), None)
        quality.add_frame((1.0, 0.0, 0.0), (0.0, 0.0, 0.0), dt=0.1)

        assert len(quality.velocities) == 1
        assert abs(quality.velocities[0] - 10.0) < 0.1  # 1m / 0.1s = 10 m/s

    def test_stuck_detection(self):
        """Test stuck frame detection."""
        quality = TrajectoryQuality(stuck_threshold=0.1)

        # Nearly stationary
        quality.add_frame((0.001, 0.0, 0.0), (0.0, 0.0, 0.0), dt=0.1)

        assert quality.stuck_frames == 1

    def test_teleport_detection(self):
        """Test teleport detection."""
        quality = TrajectoryQuality(teleport_threshold=5.0)

        # Large jump
        quality.add_frame((10.0, 0.0, 0.0), (0.0, 0.0, 0.0), dt=0.1)

        assert quality.teleport_frames == 1

    def test_mean_velocity(self):
        """Test mean velocity calculation."""
        quality = TrajectoryQuality()

        quality.add_frame((1.0, 0.0, 0.0), (0.0, 0.0, 0.0), dt=0.1)
        quality.add_frame((3.0, 0.0, 0.0), (1.0, 0.0, 0.0), dt=0.1)

        assert abs(quality.mean_velocity - 15.0) < 0.1  # (10 + 20) / 2

    def test_smoothness(self):
        """Test smoothness calculation."""
        quality = TrajectoryQuality()

        # Constant velocity (smooth)
        for i in range(10):
            quality.add_frame((float(i), 0.0, 0.0), (float(i - 1), 0.0, 0.0) if i > 0 else None, dt=0.1)

        # Should be smooth (high smoothness value)
        assert quality.smoothness > 0.5

    def test_interaction_density(self):
        """Test interaction density."""
        quality = TrajectoryQuality()

        # Add 10 frames
        for i in range(10):
            quality.add_frame((float(i), 0.0, 0.0), (float(i - 1), 0.0, 0.0) if i > 0 else None)

        # Add 2 interactions
        quality.add_interaction()
        quality.add_interaction()

        # 2 interactions / 9 frames * 100 ≈ 22
        assert 20 < quality.interaction_density < 25

    def test_to_dict(self):
        """Test serialization."""
        quality = TrajectoryQuality()
        quality.add_frame((1.0, 0.0, 0.0), (0.0, 0.0, 0.0))

        result = quality.to_dict()

        assert "mean_velocity" in result
        assert "stuck_ratio" in result
        assert "smoothness" in result


class TestEpisodeQualityScore:
    """Tests for EpisodeQualityScore."""

    def test_init(self):
        """Test initialization."""
        score = EpisodeQualityScore()
        assert score.coverage is not None
        assert score.diversity is not None
        assert score.trajectory is not None

    def test_compute_score_empty(self):
        """Test score with no data."""
        score = EpisodeQualityScore()
        result = score.compute_score()

        assert 0.0 <= result <= 1.0

    def test_compute_score_good_episode(self):
        """Test score with good episode data."""
        score = EpisodeQualityScore()

        # Add good coverage
        for i in range(50):
            score.coverage.add_position(float(i), 0.0, 0.0)

        # Add diverse actions
        for i in range(50):
            angle = i * 0.5
            score.diversity.add_action({
                "move_x": math.cos(angle),
                "move_y": math.sin(angle),
            })

        # Add good trajectory
        for i in range(50):
            prev = (float(i - 1), 0.0, 0.0) if i > 0 else None
            score.trajectory.add_frame((float(i), 0.0, 0.0), prev)

        result = score.compute_score()
        assert result > 0.5  # Good episode should score above 0.5

    def test_is_valid_empty(self):
        """Test validity check with empty data."""
        score = EpisodeQualityScore(min_frames=50)
        assert not score.is_valid()

    def test_is_valid_good_episode(self):
        """Test validity check with good episode."""
        score = EpisodeQualityScore(min_frames=10, min_distance=5.0)

        # Add enough coverage
        for i in range(20):
            score.coverage.add_position(float(i), 0.0, 0.0)

        # Add diverse actions (non-idle)
        for i in range(20):
            score.diversity.add_action({"move_x": 1.0, "move_y": 0.0})

        # Add moving trajectory
        for i in range(20):
            prev = (float(i - 1), 0.0, 0.0) if i > 0 else None
            score.trajectory.add_frame((float(i), 0.0, 0.0), prev)

        assert score.is_valid()

    def test_get_rejection_reasons(self):
        """Test rejection reason generation."""
        score = EpisodeQualityScore(min_frames=100)

        # Add insufficient data
        for i in range(10):
            score.trajectory.add_frame((float(i), 0.0, 0.0), None if i == 0 else (float(i-1), 0.0, 0.0))

        reasons = score.get_rejection_reasons()
        assert len(reasons) > 0
        assert any("Too few frames" in r for r in reasons)

    def test_to_dict(self):
        """Test serialization."""
        score = EpisodeQualityScore()
        score.coverage.add_position(0.0, 0.0, 0.0)

        result = score.to_dict()

        assert "score" in result
        assert "is_valid" in result
        assert "rejection_reasons" in result
        assert "coverage" in result
        assert "diversity" in result
        assert "trajectory" in result


class TestEpisodeQualityAnalyzer:
    """Tests for EpisodeQualityAnalyzer."""

    def test_init(self):
        """Test initialization."""
        analyzer = EpisodeQualityAnalyzer(voxel_size=2.0)
        assert analyzer.voxel_size == 2.0

    def test_analyze_episode_no_files(self, tmp_path):
        """Test analyzing episode with no files."""
        episode_dir = tmp_path / "episode"
        episode_dir.mkdir()

        analyzer = EpisodeQualityAnalyzer()
        score = analyzer.analyze_episode(episode_dir)

        assert score.coverage.unique_voxels == 0

    def test_analyze_episode_with_poses(self, tmp_path):
        """Test analyzing episode with poses."""
        episode_dir = tmp_path / "episode"
        episode_dir.mkdir()

        # Create poses file
        poses = [
            {"camera_pose": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], "timestamp_ms": 0},
            {"camera_pose": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], "timestamp_ms": 100},
            {"camera_pose": [2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], "timestamp_ms": 200},
        ]
        with open(episode_dir / "poses.jsonl", "w") as f:
            for pose in poses:
                f.write(json.dumps(pose) + "\n")

        analyzer = EpisodeQualityAnalyzer()
        score = analyzer.analyze_episode(episode_dir)

        assert score.coverage.unique_voxels == 3
        assert score.coverage.total_distance > 0

    def test_analyze_episode_with_actions(self, tmp_path):
        """Test analyzing episode with actions."""
        episode_dir = tmp_path / "episode"
        episode_dir.mkdir()

        # Create actions file
        actions = [
            {"move_x": 1.0, "move_y": 0.0, "jump": False},
            {"move_x": 0.0, "move_y": 1.0, "jump": True},
            {"move_x": -1.0, "move_y": 0.0, "interact": True},
        ]
        with open(episode_dir / "actions.jsonl", "w") as f:
            for action in actions:
                f.write(json.dumps(action) + "\n")

        analyzer = EpisodeQualityAnalyzer()
        score = analyzer.analyze_episode(episode_dir)

        assert len(score.diversity.continuous_actions) == 3
        assert score.diversity.button_counts["jump"] == 1


class TestCumulativeCoverageTracker:
    """Tests for CumulativeCoverageTracker."""

    def test_init(self):
        """Test initialization."""
        tracker = CumulativeCoverageTracker(voxel_size=2.0)
        assert tracker.voxel_size == 2.0
        assert tracker.episode_count == 0

    def test_add_episode(self):
        """Test adding episode coverage."""
        tracker = CumulativeCoverageTracker()

        cov = SpatialCoverage()
        cov.add_position(0.5, 0.5, 0.5)
        cov.add_position(1.5, 0.5, 0.5)

        tracker.add_episode(cov, 0.8)

        assert tracker.episode_count == 1
        assert tracker.cumulative_voxels == 2
        assert tracker.mean_episode_score == 0.8

    def test_cumulative_voxels(self):
        """Test cumulative voxel counting."""
        tracker = CumulativeCoverageTracker()

        # First episode
        cov1 = SpatialCoverage()
        cov1.add_position(0.5, 0.5, 0.5)
        cov1.add_position(1.5, 0.5, 0.5)
        tracker.add_episode(cov1, 0.5)

        # Second episode with overlap
        cov2 = SpatialCoverage()
        cov2.add_position(1.5, 0.5, 0.5)  # Overlaps
        cov2.add_position(2.5, 0.5, 0.5)  # New
        tracker.add_episode(cov2, 0.5)

        assert tracker.cumulative_voxels == 3  # Union of voxels

    def test_coverage_growth_rate(self):
        """Test coverage growth rate calculation."""
        tracker = CumulativeCoverageTracker()

        for i in range(5):
            cov = SpatialCoverage()
            cov.add_position(float(i), 0.5, 0.5)
            tracker.add_episode(cov, 0.5)

        assert tracker.coverage_growth_rate == 1.0  # 5 voxels / 5 episodes

    def test_to_dict(self):
        """Test serialization."""
        tracker = CumulativeCoverageTracker()

        cov = SpatialCoverage()
        cov.add_position(0.5, 0.5, 0.5)
        tracker.add_episode(cov, 0.7)

        result = tracker.to_dict()

        assert "episode_count" in result
        assert "cumulative_voxels" in result
        assert "mean_episode_score" in result
        assert "coverage_growth_rate" in result


class TestConvenienceFunction:
    """Tests for compute_episode_quality function."""

    def test_compute_episode_quality(self, tmp_path):
        """Test convenience function."""
        episode_dir = tmp_path / "episode"
        episode_dir.mkdir()

        # Create minimal episode
        poses = [{"camera_pose": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], "timestamp_ms": 0}]
        with open(episode_dir / "poses.jsonl", "w") as f:
            for pose in poses:
                f.write(json.dumps(pose) + "\n")

        result = compute_episode_quality(episode_dir)

        assert "score" in result
        assert "is_valid" in result
        assert "coverage" in result
