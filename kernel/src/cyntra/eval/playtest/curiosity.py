"""
Curiosity-Driven Exploration - Use world model uncertainty to guide exploration.

Implements intrinsic curiosity motivation based on prediction errors from the world model.
States where the model is uncertain provide high curiosity reward, encouraging exploration
of novel areas.

Architecture:
    ┌─────────────────────────────────────────────────────────────────┐
    │                    CuriosityController                          │
    └─────────────────────────────────────────────────────────────────┘
                                   │
    ┌──────────────────────────────┴──────────────────────────────────┐
    │                                                                  │
    ▼                                                                  ▼
┌──────────────────────┐                              ┌──────────────────────┐
│  UncertaintyEstimator │                              │   ExplorationPolicy  │
│  - Prediction error   │                              │   - Curiosity bonus  │
│  - Ensemble disagreement│                            │   - UCB-style action │
│  - Novelty detection  │                              │   - Epsilon decay    │
└──────────────────────┘                              └──────────────────────┘
"""

from __future__ import annotations

import math
import random
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Any, Callable

import numpy as np


@dataclass
class UncertaintyEstimate:
    """Uncertainty estimate for a state-action pair."""

    prediction_error: float = 0.0  # How wrong was the model's prediction
    ensemble_disagreement: float = 0.0  # Variance across ensemble members
    novelty_score: float = 0.0  # How novel is this state
    visit_count: int = 0  # How many times we've seen this state

    @property
    def total_uncertainty(self) -> float:
        """Combined uncertainty score."""
        # Weighted combination of uncertainty sources
        return (
            0.4 * self.prediction_error
            + 0.3 * self.ensemble_disagreement
            + 0.2 * self.novelty_score
            + 0.1 * (1.0 / (1.0 + self.visit_count))  # UCB-style exploration bonus
        )

    def to_dict(self) -> dict[str, Any]:
        """Serialize to dict."""
        return {
            "prediction_error": self.prediction_error,
            "ensemble_disagreement": self.ensemble_disagreement,
            "novelty_score": self.novelty_score,
            "visit_count": self.visit_count,
            "total_uncertainty": self.total_uncertainty,
        }


class StateHasher:
    """Hash states for counting and novelty detection."""

    def __init__(self, position_resolution: float = 1.0, rotation_resolution: float = 15.0):
        """
        Initialize state hasher.

        Args:
            position_resolution: Grid size for position hashing (world units)
            rotation_resolution: Angle bin size for rotation hashing (degrees)
        """
        self.position_resolution = position_resolution
        self.rotation_resolution = rotation_resolution

    def hash_state(
        self,
        position: tuple[float, float, float],
        rotation: tuple[float, float, float] | None = None,
    ) -> tuple:
        """Hash a state to a discrete representation."""
        # Discretize position
        px = int(position[0] / self.position_resolution)
        py = int(position[1] / self.position_resolution)
        pz = int(position[2] / self.position_resolution)

        if rotation is None:
            return (px, py, pz)

        # Discretize rotation (yaw is most important for exploration)
        ry = int(rotation[1] / self.rotation_resolution) % int(360 / self.rotation_resolution)

        return (px, py, pz, ry)


class UncertaintyEstimator:
    """
    Estimates uncertainty for states using multiple signals.

    Combines:
    - Prediction error from world model
    - Ensemble disagreement (if multiple models)
    - Novelty based on state visitation
    """

    def __init__(
        self,
        state_hasher: StateHasher | None = None,
        error_history_size: int = 100,
        novelty_decay: float = 0.99,
    ):
        """
        Initialize uncertainty estimator.

        Args:
            state_hasher: Optional custom state hasher
            error_history_size: Size of rolling error history
            novelty_decay: Decay rate for novelty scores
        """
        self.state_hasher = state_hasher or StateHasher()
        self.error_history_size = error_history_size
        self.novelty_decay = novelty_decay

        # State visitation counts
        self.visit_counts: dict[tuple, int] = defaultdict(int)

        # Rolling prediction error history for normalization
        self.error_history: deque[float] = deque(maxlen=error_history_size)

        # Feature vectors for novelty detection (simplified k-NN style)
        self.feature_memory: list[np.ndarray] = []
        self.max_memory_size = 1000

    def estimate(
        self,
        position: tuple[float, float, float],
        rotation: tuple[float, float, float] | None = None,
        predicted_next_position: tuple[float, float, float] | None = None,
        actual_next_position: tuple[float, float, float] | None = None,
        ensemble_predictions: list[tuple[float, float, float]] | None = None,
    ) -> UncertaintyEstimate:
        """
        Estimate uncertainty for a state.

        Args:
            position: Current position (x, y, z)
            rotation: Current rotation (rx, ry, rz) in degrees
            predicted_next_position: Model's predicted next position
            actual_next_position: Actual next position (for computing error)
            ensemble_predictions: Predictions from ensemble members

        Returns:
            UncertaintyEstimate with various uncertainty signals
        """
        state_hash = self.state_hasher.hash_state(position, rotation)

        # Count visitation
        self.visit_counts[state_hash] += 1
        visit_count = self.visit_counts[state_hash]

        # Compute prediction error
        prediction_error = 0.0
        if predicted_next_position is not None and actual_next_position is not None:
            prediction_error = self._compute_prediction_error(
                predicted_next_position, actual_next_position
            )
            self.error_history.append(prediction_error)

        # Normalize prediction error
        normalized_error = self._normalize_error(prediction_error)

        # Compute ensemble disagreement
        ensemble_disagreement = 0.0
        if ensemble_predictions and len(ensemble_predictions) > 1:
            ensemble_disagreement = self._compute_ensemble_disagreement(ensemble_predictions)

        # Compute novelty score
        novelty_score = self._compute_novelty(position, rotation)

        return UncertaintyEstimate(
            prediction_error=normalized_error,
            ensemble_disagreement=ensemble_disagreement,
            novelty_score=novelty_score,
            visit_count=visit_count,
        )

    def _compute_prediction_error(
        self,
        predicted: tuple[float, float, float],
        actual: tuple[float, float, float],
    ) -> float:
        """Compute L2 prediction error."""
        return math.sqrt(
            (predicted[0] - actual[0]) ** 2
            + (predicted[1] - actual[1]) ** 2
            + (predicted[2] - actual[2]) ** 2
        )

    def _normalize_error(self, error: float) -> float:
        """Normalize error using running statistics."""
        if len(self.error_history) < 2:
            return min(1.0, error)

        mean = sum(self.error_history) / len(self.error_history)
        std = max(0.001, np.std(list(self.error_history)))

        # Z-score normalization, clipped to [0, 1]
        z_score = (error - mean) / std
        return max(0.0, min(1.0, (z_score + 2) / 4))  # Map [-2, 2] -> [0, 1]

    def _compute_ensemble_disagreement(
        self, predictions: list[tuple[float, float, float]]
    ) -> float:
        """Compute variance across ensemble predictions."""
        if len(predictions) < 2:
            return 0.0

        # Compute variance of each coordinate
        xs = [p[0] for p in predictions]
        ys = [p[1] for p in predictions]
        zs = [p[2] for p in predictions]

        variance = np.var(xs) + np.var(ys) + np.var(zs)

        # Normalize (empirically, variance > 1 is high disagreement)
        return min(1.0, variance)

    def _compute_novelty(
        self,
        position: tuple[float, float, float],
        rotation: tuple[float, float, float] | None,
    ) -> float:
        """Compute novelty score using distance to nearest neighbors."""
        # Create feature vector
        if rotation:
            feature = np.array([*position, *rotation])
        else:
            feature = np.array(position)

        # If no memory yet, everything is novel
        if not self.feature_memory:
            self._add_to_memory(feature)
            return 1.0

        # Find minimum distance to any stored feature
        min_dist = float("inf")
        for stored in self.feature_memory:
            dist = np.linalg.norm(feature - stored)
            min_dist = min(min_dist, dist)

        # Add to memory
        self._add_to_memory(feature)

        # Normalize distance (empirically, distance > 5 is novel)
        return min(1.0, min_dist / 5.0)

    def _add_to_memory(self, feature: np.ndarray) -> None:
        """Add feature to memory, evicting old entries if needed."""
        self.feature_memory.append(feature)

        # Random eviction if memory is full
        if len(self.feature_memory) > self.max_memory_size:
            idx = random.randint(0, len(self.feature_memory) - 2)  # Don't evict newest
            self.feature_memory.pop(idx)

    def get_state_novelty_map(self) -> dict[tuple, float]:
        """Get novelty scores for all visited states."""
        if not self.visit_counts:
            return {}

        # Compute inverse visit count as novelty proxy
        max_visits = max(self.visit_counts.values())
        return {
            state: 1.0 - (count / max_visits)
            for state, count in self.visit_counts.items()
        }

    def reset(self) -> None:
        """Reset all state."""
        self.visit_counts.clear()
        self.error_history.clear()
        self.feature_memory.clear()


@dataclass
class CuriosityReward:
    """Curiosity reward signal for an action."""

    intrinsic_reward: float = 0.0  # Reward from uncertainty
    extrinsic_reward: float = 0.0  # External reward (if any)
    exploration_bonus: float = 0.0  # UCB-style bonus

    @property
    def total_reward(self) -> float:
        """Combined reward."""
        return self.intrinsic_reward + self.extrinsic_reward + self.exploration_bonus

    def to_dict(self) -> dict[str, Any]:
        return {
            "intrinsic_reward": self.intrinsic_reward,
            "extrinsic_reward": self.extrinsic_reward,
            "exploration_bonus": self.exploration_bonus,
            "total_reward": self.total_reward,
        }


class CuriosityRewardComputer:
    """Computes curiosity rewards based on uncertainty."""

    def __init__(
        self,
        intrinsic_scale: float = 1.0,
        exploration_bonus_scale: float = 0.5,
        reward_normalization: bool = True,
    ):
        """
        Initialize curiosity reward computer.

        Args:
            intrinsic_scale: Scale factor for intrinsic rewards
            exploration_bonus_scale: Scale for UCB-style exploration bonus
            reward_normalization: Whether to normalize rewards
        """
        self.intrinsic_scale = intrinsic_scale
        self.exploration_bonus_scale = exploration_bonus_scale
        self.reward_normalization = reward_normalization

        # Running reward statistics
        self.reward_history: deque[float] = deque(maxlen=100)

    def compute_reward(
        self,
        uncertainty: UncertaintyEstimate,
        extrinsic_reward: float = 0.0,
        total_steps: int = 1,
    ) -> CuriosityReward:
        """
        Compute curiosity reward from uncertainty estimate.

        Args:
            uncertainty: Uncertainty estimate for the transition
            extrinsic_reward: External reward signal
            total_steps: Total steps taken (for UCB bonus)

        Returns:
            CuriosityReward with all reward components
        """
        # Intrinsic reward from uncertainty
        intrinsic = uncertainty.total_uncertainty * self.intrinsic_scale

        # UCB-style exploration bonus
        if uncertainty.visit_count > 0:
            exploration_bonus = self.exploration_bonus_scale * math.sqrt(
                2 * math.log(max(1, total_steps)) / uncertainty.visit_count
            )
        else:
            exploration_bonus = self.exploration_bonus_scale * 2.0  # Max bonus for unvisited

        reward = CuriosityReward(
            intrinsic_reward=intrinsic,
            extrinsic_reward=extrinsic_reward,
            exploration_bonus=exploration_bonus,
        )

        # Track for normalization
        self.reward_history.append(reward.total_reward)

        # Normalize if enabled
        if self.reward_normalization and len(self.reward_history) > 10:
            reward = self._normalize_reward(reward)

        return reward

    def _normalize_reward(self, reward: CuriosityReward) -> CuriosityReward:
        """Normalize reward using running statistics."""
        mean = sum(self.reward_history) / len(self.reward_history)
        std = max(0.001, np.std(list(self.reward_history)))

        return CuriosityReward(
            intrinsic_reward=(reward.intrinsic_reward - mean / 3) / std,
            extrinsic_reward=reward.extrinsic_reward,
            exploration_bonus=(reward.exploration_bonus - mean / 3) / std,
        )


class ExplorationPolicy:
    """
    Policy that uses curiosity to guide exploration.

    Implements epsilon-greedy with curiosity bonus, where actions leading to
    uncertain states are preferred.
    """

    def __init__(
        self,
        epsilon_start: float = 1.0,
        epsilon_end: float = 0.1,
        epsilon_decay: float = 0.995,
        curiosity_weight: float = 0.5,
        temperature: float = 1.0,
    ):
        """
        Initialize exploration policy.

        Args:
            epsilon_start: Initial exploration rate
            epsilon_end: Minimum exploration rate
            epsilon_decay: Decay factor per step
            curiosity_weight: Weight for curiosity in action selection
            temperature: Temperature for softmax action selection
        """
        self.epsilon_start = epsilon_start
        self.epsilon_end = epsilon_end
        self.epsilon_decay = epsilon_decay
        self.curiosity_weight = curiosity_weight
        self.temperature = temperature

        self.epsilon = epsilon_start
        self.step_count = 0

    def select_action(
        self,
        available_actions: list[dict[str, Any]],
        action_uncertainties: list[float] | None = None,
        action_values: list[float] | None = None,
    ) -> tuple[int, dict[str, Any]]:
        """
        Select an action based on exploration policy.

        Args:
            available_actions: List of possible actions
            action_uncertainties: Uncertainty for each action (optional)
            action_values: Q-values for each action (optional)

        Returns:
            Tuple of (action_index, selected_action)
        """
        if not available_actions:
            raise ValueError("No actions available")

        n_actions = len(available_actions)
        self.step_count += 1

        # Epsilon-greedy exploration
        if random.random() < self.epsilon:
            # Random exploration, but prefer uncertain actions
            if action_uncertainties:
                idx = self._sample_by_uncertainty(action_uncertainties)
            else:
                idx = random.randint(0, n_actions - 1)
        else:
            # Exploit: combine value and curiosity
            if action_values is not None and action_uncertainties is not None:
                idx = self._select_with_curiosity(action_values, action_uncertainties)
            elif action_values is not None:
                idx = int(np.argmax(action_values))
            elif action_uncertainties is not None:
                idx = int(np.argmax(action_uncertainties))
            else:
                idx = random.randint(0, n_actions - 1)

        # Decay epsilon
        self.epsilon = max(self.epsilon_end, self.epsilon * self.epsilon_decay)

        return idx, available_actions[idx]

    def _sample_by_uncertainty(self, uncertainties: list[float]) -> int:
        """Sample action proportional to uncertainty."""
        # Softmax over uncertainties
        uncertainties_arr = np.array(uncertainties)
        exp_u = np.exp(uncertainties_arr / max(0.01, self.temperature))
        probs = exp_u / exp_u.sum()

        return int(np.random.choice(len(uncertainties), p=probs))

    def _select_with_curiosity(
        self, values: list[float], uncertainties: list[float]
    ) -> int:
        """Select action combining value and curiosity."""
        values_arr = np.array(values)
        uncertainties_arr = np.array(uncertainties)

        # Normalize both to [0, 1]
        if values_arr.max() > values_arr.min():
            values_norm = (values_arr - values_arr.min()) / (values_arr.max() - values_arr.min())
        else:
            values_norm = np.ones_like(values_arr) * 0.5

        if uncertainties_arr.max() > uncertainties_arr.min():
            uncert_norm = (uncertainties_arr - uncertainties_arr.min()) / (
                uncertainties_arr.max() - uncertainties_arr.min()
            )
        else:
            uncert_norm = np.ones_like(uncertainties_arr) * 0.5

        # Combine with curiosity weight
        combined = (1 - self.curiosity_weight) * values_norm + self.curiosity_weight * uncert_norm

        return int(np.argmax(combined))

    def get_epsilon(self) -> float:
        """Get current epsilon value."""
        return self.epsilon

    def reset_epsilon(self) -> None:
        """Reset epsilon to start value."""
        self.epsilon = self.epsilon_start
        self.step_count = 0


class CuriosityController:
    """
    Main controller for curiosity-driven exploration.

    Combines uncertainty estimation, reward computation, and exploration policy.
    """

    def __init__(
        self,
        uncertainty_estimator: UncertaintyEstimator | None = None,
        reward_computer: CuriosityRewardComputer | None = None,
        exploration_policy: ExplorationPolicy | None = None,
    ):
        """
        Initialize curiosity controller.

        Args:
            uncertainty_estimator: Custom uncertainty estimator
            reward_computer: Custom reward computer
            exploration_policy: Custom exploration policy
        """
        self.uncertainty_estimator = uncertainty_estimator or UncertaintyEstimator()
        self.reward_computer = reward_computer or CuriosityRewardComputer()
        self.exploration_policy = exploration_policy or ExplorationPolicy()

        self.total_steps = 0
        self.episode_rewards: list[float] = []
        self.episode_uncertainties: list[float] = []

    def step(
        self,
        position: tuple[float, float, float],
        rotation: tuple[float, float, float] | None = None,
        predicted_next: tuple[float, float, float] | None = None,
        actual_next: tuple[float, float, float] | None = None,
        extrinsic_reward: float = 0.0,
    ) -> tuple[UncertaintyEstimate, CuriosityReward]:
        """
        Process a single step.

        Args:
            position: Current position
            rotation: Current rotation
            predicted_next: Model's predicted next position
            actual_next: Actual next position
            extrinsic_reward: External reward

        Returns:
            Tuple of (uncertainty_estimate, curiosity_reward)
        """
        self.total_steps += 1

        # Estimate uncertainty
        uncertainty = self.uncertainty_estimator.estimate(
            position=position,
            rotation=rotation,
            predicted_next_position=predicted_next,
            actual_next_position=actual_next,
        )

        # Compute curiosity reward
        reward = self.reward_computer.compute_reward(
            uncertainty=uncertainty,
            extrinsic_reward=extrinsic_reward,
            total_steps=self.total_steps,
        )

        # Track episode statistics
        self.episode_rewards.append(reward.total_reward)
        self.episode_uncertainties.append(uncertainty.total_uncertainty)

        return uncertainty, reward

    def select_action(
        self,
        available_actions: list[dict[str, Any]],
        action_uncertainties: list[float] | None = None,
        action_values: list[float] | None = None,
    ) -> tuple[int, dict[str, Any]]:
        """Select action using exploration policy."""
        return self.exploration_policy.select_action(
            available_actions=available_actions,
            action_uncertainties=action_uncertainties,
            action_values=action_values,
        )

    def end_episode(self) -> dict[str, Any]:
        """End episode and return statistics."""
        stats = {
            "episode_steps": len(self.episode_rewards),
            "mean_reward": sum(self.episode_rewards) / max(1, len(self.episode_rewards)),
            "mean_uncertainty": sum(self.episode_uncertainties)
            / max(1, len(self.episode_uncertainties)),
            "epsilon": self.exploration_policy.get_epsilon(),
            "unique_states": len(self.uncertainty_estimator.visit_counts),
        }

        # Reset episode tracking
        self.episode_rewards.clear()
        self.episode_uncertainties.clear()

        return stats

    def get_exploration_map(self) -> dict[tuple, int]:
        """Get map of state visit counts."""
        return dict(self.uncertainty_estimator.visit_counts)

    def reset(self, keep_memory: bool = False) -> None:
        """
        Reset controller state.

        Args:
            keep_memory: If True, keep learned state counts
        """
        if not keep_memory:
            self.uncertainty_estimator.reset()

        self.exploration_policy.reset_epsilon()
        self.total_steps = 0
        self.episode_rewards.clear()
        self.episode_uncertainties.clear()
