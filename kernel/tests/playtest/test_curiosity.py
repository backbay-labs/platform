"""Tests for curiosity-driven exploration module."""

from __future__ import annotations

import math

import numpy as np
import pytest

from cyntra.eval.playtest.curiosity import (
    CuriosityController,
    CuriosityReward,
    CuriosityRewardComputer,
    ExplorationPolicy,
    StateHasher,
    UncertaintyEstimate,
    UncertaintyEstimator,
)


class TestUncertaintyEstimate:
    """Tests for UncertaintyEstimate dataclass."""

    def test_default_values(self):
        """Test default uncertainty values."""
        estimate = UncertaintyEstimate()

        assert estimate.prediction_error == 0.0
        assert estimate.ensemble_disagreement == 0.0
        assert estimate.novelty_score == 0.0
        assert estimate.visit_count == 0

    def test_total_uncertainty_calculation(self):
        """Test total uncertainty is weighted combination."""
        estimate = UncertaintyEstimate(
            prediction_error=1.0,
            ensemble_disagreement=1.0,
            novelty_score=1.0,
            visit_count=0,
        )

        # With all 1.0 and visit_count=0, total should be high
        total = estimate.total_uncertainty
        assert 0.0 < total <= 1.0

    def test_visit_count_reduces_uncertainty(self):
        """Test that higher visit count reduces uncertainty."""
        low_visits = UncertaintyEstimate(visit_count=1)
        high_visits = UncertaintyEstimate(visit_count=100)

        assert low_visits.total_uncertainty > high_visits.total_uncertainty

    def test_to_dict(self):
        """Test serialization."""
        estimate = UncertaintyEstimate(prediction_error=0.5)
        data = estimate.to_dict()

        assert "prediction_error" in data
        assert "total_uncertainty" in data
        assert data["prediction_error"] == 0.5


class TestStateHasher:
    """Tests for StateHasher."""

    def test_position_hashing(self):
        """Test position-only hashing."""
        hasher = StateHasher(position_resolution=1.0)

        # Same voxel
        h1 = hasher.hash_state((0.1, 0.2, 0.3))
        h2 = hasher.hash_state((0.4, 0.5, 0.6))
        assert h1 == h2  # Both in voxel (0, 0, 0)

        # Different voxel
        h3 = hasher.hash_state((1.5, 0.0, 0.0))
        assert h1 != h3

    def test_rotation_hashing(self):
        """Test position + rotation hashing."""
        hasher = StateHasher(position_resolution=1.0, rotation_resolution=15.0)

        h1 = hasher.hash_state((0.0, 0.0, 0.0), (0.0, 0.0, 0.0))
        h2 = hasher.hash_state((0.0, 0.0, 0.0), (0.0, 45.0, 0.0))

        # Same position, different rotation
        assert h1 != h2

    def test_resolution_scaling(self):
        """Test that resolution affects voxel boundaries."""
        hasher_small = StateHasher(position_resolution=0.5)
        hasher_large = StateHasher(position_resolution=2.0)

        pos = (0.6, 0.0, 0.0)

        # With 0.5 resolution, 0.6 is in voxel 1
        h_small = hasher_small.hash_state(pos)
        assert h_small[0] == 1

        # With 2.0 resolution, 0.6 is still in voxel 0
        h_large = hasher_large.hash_state(pos)
        assert h_large[0] == 0


class TestUncertaintyEstimator:
    """Tests for UncertaintyEstimator."""

    def test_basic_estimation(self):
        """Test basic uncertainty estimation."""
        estimator = UncertaintyEstimator()
        estimate = estimator.estimate(
            position=(0.0, 0.0, 0.0),
        )

        assert isinstance(estimate, UncertaintyEstimate)
        assert estimate.visit_count == 1  # First visit

    def test_visit_counting(self):
        """Test that visits are counted."""
        estimator = UncertaintyEstimator()

        # Visit same state multiple times
        for _ in range(5):
            estimate = estimator.estimate(position=(0.0, 0.0, 0.0))

        assert estimate.visit_count == 5

    def test_different_states(self):
        """Test different states have independent counts."""
        estimator = UncertaintyEstimator()

        estimator.estimate(position=(0.0, 0.0, 0.0))
        estimator.estimate(position=(0.0, 0.0, 0.0))
        estimate2 = estimator.estimate(position=(10.0, 0.0, 0.0))

        assert estimate2.visit_count == 1  # New state

    def test_prediction_error(self):
        """Test prediction error computation."""
        estimator = UncertaintyEstimator()

        estimate = estimator.estimate(
            position=(0.0, 0.0, 0.0),
            predicted_next_position=(1.0, 0.0, 0.0),
            actual_next_position=(2.0, 0.0, 0.0),
        )

        # Error should be normalized but non-zero
        assert estimate.prediction_error >= 0.0

    def test_ensemble_disagreement(self):
        """Test ensemble disagreement computation."""
        estimator = UncertaintyEstimator()

        # Highly disagreeing ensemble
        ensemble_preds = [
            (0.0, 0.0, 0.0),
            (10.0, 0.0, 0.0),
            (0.0, 10.0, 0.0),
        ]

        estimate = estimator.estimate(
            position=(0.0, 0.0, 0.0),
            ensemble_predictions=ensemble_preds,
        )

        assert estimate.ensemble_disagreement > 0.0

    def test_novelty_detection(self):
        """Test novelty score computation."""
        estimator = UncertaintyEstimator()

        # First state is always novel
        estimate1 = estimator.estimate(position=(0.0, 0.0, 0.0))
        assert estimate1.novelty_score == 1.0

        # Very different state should be novel
        estimate2 = estimator.estimate(position=(100.0, 100.0, 100.0))
        assert estimate2.novelty_score > 0.5

        # Similar state should be less novel
        estimate3 = estimator.estimate(position=(0.1, 0.1, 0.1))
        assert estimate3.novelty_score < 0.5

    def test_reset(self):
        """Test reset clears all state."""
        estimator = UncertaintyEstimator()

        estimator.estimate(position=(0.0, 0.0, 0.0))
        estimator.reset()

        # After reset, state should be novel again
        estimate = estimator.estimate(position=(0.0, 0.0, 0.0))
        assert estimate.visit_count == 1
        assert estimate.novelty_score == 1.0


class TestCuriosityReward:
    """Tests for CuriosityReward dataclass."""

    def test_total_reward(self):
        """Test total reward computation."""
        reward = CuriosityReward(
            intrinsic_reward=1.0,
            extrinsic_reward=0.5,
            exploration_bonus=0.2,
        )

        assert reward.total_reward == 1.7

    def test_to_dict(self):
        """Test serialization."""
        reward = CuriosityReward(intrinsic_reward=0.5)
        data = reward.to_dict()

        assert "intrinsic_reward" in data
        assert "total_reward" in data


class TestCuriosityRewardComputer:
    """Tests for CuriosityRewardComputer."""

    def test_basic_reward_computation(self):
        """Test basic reward computation."""
        computer = CuriosityRewardComputer()
        uncertainty = UncertaintyEstimate(
            prediction_error=0.5,
            novelty_score=0.5,
        )

        reward = computer.compute_reward(uncertainty)

        assert reward.intrinsic_reward > 0.0
        assert reward.exploration_bonus > 0.0

    def test_extrinsic_reward_passthrough(self):
        """Test extrinsic reward is passed through."""
        computer = CuriosityRewardComputer()
        uncertainty = UncertaintyEstimate()

        reward = computer.compute_reward(uncertainty, extrinsic_reward=10.0)

        assert reward.extrinsic_reward == 10.0

    def test_exploration_bonus_ucb(self):
        """Test UCB-style exploration bonus."""
        computer = CuriosityRewardComputer()

        # Unvisited state gets high bonus
        unvisited = UncertaintyEstimate(visit_count=0)
        reward_unvisited = computer.compute_reward(unvisited, total_steps=100)

        # Visited state gets lower bonus
        visited = UncertaintyEstimate(visit_count=50)
        reward_visited = computer.compute_reward(visited, total_steps=100)

        assert reward_unvisited.exploration_bonus > reward_visited.exploration_bonus


class TestExplorationPolicy:
    """Tests for ExplorationPolicy."""

    def test_action_selection(self):
        """Test basic action selection."""
        policy = ExplorationPolicy(epsilon_start=0.0)  # No exploration
        actions = [{"move": "forward"}, {"move": "backward"}]
        values = [1.0, 0.5]

        idx, action = policy.select_action(actions, action_values=values)

        assert idx == 0  # Should select highest value
        assert action["move"] == "forward"

    def test_epsilon_decay(self):
        """Test epsilon decays over time."""
        policy = ExplorationPolicy(
            epsilon_start=1.0,
            epsilon_end=0.1,
            epsilon_decay=0.9,
        )

        initial = policy.get_epsilon()
        policy.select_action([{"a": 1}])
        after_one = policy.get_epsilon()

        assert after_one < initial
        assert after_one == 0.9

    def test_epsilon_minimum(self):
        """Test epsilon doesn't go below minimum."""
        policy = ExplorationPolicy(
            epsilon_start=0.15,
            epsilon_end=0.1,
            epsilon_decay=0.5,
        )

        # Decay many times
        for _ in range(100):
            policy.select_action([{"a": 1}])

        assert policy.get_epsilon() == 0.1

    def test_curiosity_weight(self):
        """Test curiosity weight affects selection."""
        # Policy that only considers curiosity
        policy = ExplorationPolicy(epsilon_start=0.0, curiosity_weight=1.0)

        actions = [{"a": 1}, {"a": 2}, {"a": 3}]
        values = [1.0, 0.0, 0.0]  # First has best value
        uncertainties = [0.0, 0.0, 1.0]  # Third has highest uncertainty

        idx, _ = policy.select_action(
            actions, action_values=values, action_uncertainties=uncertainties
        )

        assert idx == 2  # Should select most uncertain

    def test_reset_epsilon(self):
        """Test epsilon reset."""
        policy = ExplorationPolicy(epsilon_start=1.0, epsilon_decay=0.5)

        policy.select_action([{"a": 1}])
        policy.select_action([{"a": 1}])
        policy.reset_epsilon()

        assert policy.get_epsilon() == 1.0

    def test_empty_actions_raises(self):
        """Test empty actions raises error."""
        policy = ExplorationPolicy()

        with pytest.raises(ValueError):
            policy.select_action([])


class TestCuriosityController:
    """Tests for CuriosityController."""

    def test_step_returns_estimates(self):
        """Test step returns uncertainty and reward."""
        controller = CuriosityController()

        uncertainty, reward = controller.step(
            position=(0.0, 0.0, 0.0),
        )

        assert isinstance(uncertainty, UncertaintyEstimate)
        assert isinstance(reward, CuriosityReward)

    def test_step_counts(self):
        """Test step count is tracked."""
        controller = CuriosityController()

        controller.step(position=(0.0, 0.0, 0.0))
        controller.step(position=(1.0, 0.0, 0.0))

        assert controller.total_steps == 2

    def test_episode_statistics(self):
        """Test episode statistics are tracked."""
        controller = CuriosityController()

        # Run some steps
        for i in range(10):
            controller.step(position=(float(i), 0.0, 0.0))

        stats = controller.end_episode()

        assert stats["episode_steps"] == 10
        assert "mean_reward" in stats
        assert "mean_uncertainty" in stats
        assert "unique_states" in stats

    def test_select_action(self):
        """Test action selection through controller."""
        controller = CuriosityController()
        actions = [{"a": 1}, {"a": 2}]

        idx, action = controller.select_action(actions)

        assert 0 <= idx < len(actions)
        assert action in actions

    def test_exploration_map(self):
        """Test exploration map tracks visits."""
        controller = CuriosityController()

        controller.step(position=(0.0, 0.0, 0.0))
        controller.step(position=(0.0, 0.0, 0.0))
        controller.step(position=(5.0, 0.0, 0.0))

        map_data = controller.get_exploration_map()

        assert len(map_data) == 2  # Two unique states

    def test_reset(self):
        """Test full reset."""
        controller = CuriosityController()

        controller.step(position=(0.0, 0.0, 0.0))
        controller.reset(keep_memory=False)

        assert controller.total_steps == 0
        assert len(controller.get_exploration_map()) == 0

    def test_reset_keep_memory(self):
        """Test reset with memory preservation."""
        controller = CuriosityController()

        controller.step(position=(0.0, 0.0, 0.0))
        controller.reset(keep_memory=True)

        assert controller.total_steps == 0
        assert len(controller.get_exploration_map()) == 1  # State still remembered


class TestCuriosityIntegration:
    """Integration tests for curiosity system."""

    def test_exploration_loop(self):
        """Test a simple exploration loop."""
        controller = CuriosityController()

        # Simulate 100 steps of exploration
        positions = []
        for i in range(100):
            # Generate position based on step (spiral pattern)
            angle = i * 0.2
            x = 5 * math.cos(angle)
            z = 5 * math.sin(angle)
            pos = (x, 0.0, z)
            positions.append(pos)

            uncertainty, reward = controller.step(position=pos)

        stats = controller.end_episode()

        # Should have visited many unique states
        assert stats["unique_states"] > 10
        assert stats["episode_steps"] == 100

    def test_curiosity_encourages_exploration(self):
        """Test that curiosity rewards encourage visiting new states."""
        controller = CuriosityController()

        # Visit same state repeatedly
        same_state_rewards = []
        for _ in range(10):
            _, reward = controller.step(position=(0.0, 0.0, 0.0))
            same_state_rewards.append(reward.total_reward)

        # Reset controller
        controller.reset()

        # Visit different states
        different_state_rewards = []
        for i in range(10):
            _, reward = controller.step(position=(float(i * 2), 0.0, 0.0))
            different_state_rewards.append(reward.total_reward)

        # Different states should get higher mean reward
        assert np.mean(different_state_rewards) >= np.mean(same_state_rewards)

    def test_epsilon_greedy_with_curiosity(self):
        """Test epsilon-greedy with curiosity bonus."""
        controller = CuriosityController(
            exploration_policy=ExplorationPolicy(
                epsilon_start=0.5,
                curiosity_weight=0.5,
            )
        )

        actions = [
            {"dir": "forward"},
            {"dir": "backward"},
            {"dir": "left"},
            {"dir": "right"},
        ]

        # Select many actions
        selected = []
        for _ in range(100):
            idx, _ = controller.select_action(actions)
            selected.append(idx)

        # Should have selected multiple different actions
        unique_selected = len(set(selected))
        assert unique_selected >= 2  # At least some exploration
