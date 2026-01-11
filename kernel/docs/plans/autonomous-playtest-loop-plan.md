# Autonomous Playtest Loop Implementation Plan

**Version:** 1.0.0
**Created:** 2026-01-11
**Status:** PROPOSED

## Executive Summary

This plan covers two complementary workstreams:
1. **PhysicsCritic + MPC Planner** - Complete the predict→evaluate→plan loop
2. **Temporal Dataset Pipeline** - Create the data flywheel for world model improvement

Both are needed for a fully autonomous playtest system. The MPC planner uses GameWorld to predict physics outcomes before action execution; the temporal pipeline packages successful episodes into training data to improve GameWorld over time.

---

## Current State Analysis

### What Exists

| Component | Status | Location |
|-----------|--------|----------|
| GameWorld model | ✅ Complete | `playtest/world_model/model.py` |
| Streaming KV-cache | ✅ Complete | `playtest/world_model/cache.py` |
| Physics telemetry (Godot) | ✅ Complete | `FabPlaytest.gd` - 10+ metrics |
| PhysicsSanityCritic | ✅ Complete | `critics/episode.py` |
| Physics gates | ✅ Complete | `playtest/gates.py` |
| Temporal packager | ✅ Complete | `fab/temporal_packager.py` |
| TemporalZipDataset | ✅ Complete | `fab/temporal_dataset.py` |
| Schemas | ✅ Complete | `schemas/fab/temporal-*.json` |

### What's Missing

| Component | Impact | Priority |
|-----------|--------|----------|
| MPC Planner | Cannot pre-validate trajectories | P0 |
| Physics-aware action filter | All actions accepted blindly | P0 |
| Inverse dynamics model | Cannot plan to target states | P1 |
| Trajectory feasibility check | No pre-execution validation | P0 |
| Dataset index CLI | Manual indexing required | P1 |
| Normal frame consumer | Training ignores normals | P2 |
| Quaternion format docs | Silent training failures | P1 |

---

## Option 1: PhysicsCritic + MPC Planner

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Autonomous Playtest Loop                         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐          │
│  │ Frame t      │───▶│ GameWorld    │───▶│ PhysicsCritic│          │
│  │ (RGB+Depth)  │    │ .predict()   │    │ .evaluate()  │          │
│  └──────────────┘    └──────────────┘    └──────────────┘          │
│         │                   │                   │                   │
│         │                   ▼                   ▼                   │
│         │            ┌──────────────┐    ┌──────────────┐          │
│         │            │ Predicted    │    │ Violation    │          │
│         │            │ Flow (N,H,3) │    │ Score [0,1]  │          │
│         │            └──────────────┘    └──────────────┘          │
│         │                                       │                   │
│         │                                       ▼                   │
│         │                              ┌──────────────┐            │
│         │                              │ MPC Planner  │            │
│         │                              │ .plan()      │            │
│         │                              └──────────────┘            │
│         │                                       │                   │
│         │            ┌──────────────────────────┤                   │
│         │            │                          │                   │
│         ▼            ▼                          ▼                   │
│  ┌──────────────┐  [if safe]           [if violation]              │
│  │ VLA Policy   │    │                          │                   │
│  │ (Nitrogen)   │    │                   ┌──────────────┐          │
│  └──────────────┘    │                   │ Action       │          │
│         │            │                   │ Resampler    │          │
│         ▼            ▼                   └──────────────┘          │
│  ┌──────────────────────┐                       │                   │
│  │ Execute Best Action  │◀──────────────────────┘                   │
│  └──────────────────────┘                                          │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Phase 1: Physics-Aware Prediction Layer

**Goal:** Extend GameWorld to predict physics metrics alongside flow.

**Files to create/modify:**

#### 1.1 `playtest/world_model/physics_head.py` (NEW)

```python
"""
Physics prediction head for GameWorld.

Predicts physics metrics from point cloud trajectories:
- Per-point velocities (derived from flow)
- Contact likelihood
- Penetration risk scores
"""

@dataclass
class PhysicsPrediction:
    """Physics metrics predicted from GameWorld flow."""
    velocities: np.ndarray        # (N, H, 3) per-point velocities
    max_velocity: float           # Peak velocity across all points/frames
    contact_likelihood: np.ndarray  # (N, H) probability of contact
    penetration_risk: np.ndarray  # (N, H) risk of penetration [0,1]
    stability_score: float        # Overall physics stability [0,1]

class PhysicsHead(nn.Module):
    """Lightweight head predicting physics metrics from flows."""

    def __init__(self, flow_dim: int = 3, hidden_dim: int = 64):
        ...

    def forward(self, flows: Tensor, dt: float = 0.1) -> PhysicsPrediction:
        # Compute velocities from flows
        velocities = flows / dt

        # Predict contact likelihood (high acceleration = likely contact)
        acceleration = velocities[:, 1:] - velocities[:, :-1]
        contact_likelihood = torch.sigmoid(acceleration.norm(dim=-1) * 0.1)

        # Predict penetration risk (negative z-flow into ground)
        penetration_risk = torch.sigmoid(-flows[..., 2] * 10)

        return PhysicsPrediction(...)
```

**Implementation steps:**
1. Create physics_head.py with PhysicsPrediction dataclass
2. Implement velocity derivation from flow predictions
3. Add contact likelihood estimation (acceleration-based)
4. Add penetration risk heuristic (z-axis flow analysis)
5. Compute stability score as weighted combination
6. Unit tests for physics head

**Estimated complexity:** ~150 lines, 1-2 hours

---

#### 1.2 Modify `playtest/world_model/model.py`

Add physics prediction integration:

```python
class GameWorld:
    def __init__(self, config: GameWorldConfig):
        ...
        self._physics_head: PhysicsHead | None = None

    def enable_physics_prediction(self) -> None:
        """Enable physics metric prediction from flows."""
        from .physics_head import PhysicsHead
        self._physics_head = PhysicsHead(
            flow_dim=3,
            hidden_dim=self.config.hidden_dim
        )

    def predict_with_physics(
        self,
        scene_points: PointCloud,
        action_flows: list[ActionFlow],
        dt: float = 0.1
    ) -> tuple[np.ndarray, PhysicsPrediction]:
        """Predict flows and physics metrics jointly."""
        flows = self.predict(scene_points, action_flows)

        if self._physics_head is not None:
            physics = self._physics_head(
                torch.from_numpy(flows), dt=dt
            )
            return flows, physics

        return flows, None
```

**Implementation steps:**
1. Add physics_head attribute to GameWorld
2. Implement enable_physics_prediction() method
3. Add predict_with_physics() method
4. Update docstrings and type hints
5. Add integration test

**Estimated complexity:** ~50 lines additions, 1 hour

---

### Phase 2: Trajectory Physics Critic

**Goal:** Evaluate predicted trajectories for physics violations.

#### 2.1 `playtest/world_model/trajectory_critic.py` (NEW)

```python
"""
Trajectory-level physics critic.

Evaluates GameWorld predictions for physics violations BEFORE execution.
Integrates with existing PhysicsSanityCritic patterns.
"""

@dataclass
class TrajectoryViolation:
    """Single physics violation in predicted trajectory."""
    frame: int
    violation_type: str  # "velocity_explosion", "penetration", "instability"
    severity: float      # [0,1] normalized severity
    location: np.ndarray # (3,) world position
    details: dict

@dataclass
class TrajectoryEvaluation:
    """Complete evaluation of a predicted trajectory."""
    is_safe: bool
    overall_score: float  # [0,1] where 1 = perfectly safe
    violations: list[TrajectoryViolation]
    metrics: dict  # Detailed metrics

class TrajectoryCritic:
    """Evaluates predicted trajectories for physics safety."""

    def __init__(
        self,
        max_velocity: float = 25.0,       # m/s
        max_acceleration: float = 50.0,   # m/s^2
        penetration_threshold: float = 0.1,  # m
        stability_threshold: float = 0.7,    # minimum stability score
    ):
        self.thresholds = {
            "max_velocity": max_velocity,
            "max_acceleration": max_acceleration,
            "penetration_threshold": penetration_threshold,
            "stability_threshold": stability_threshold,
        }

    def evaluate(
        self,
        flows: np.ndarray,           # (N, H, 3) predicted flows
        physics: PhysicsPrediction,  # Physics metrics
        scene_points: PointCloud,    # Original scene
        dt: float = 0.1
    ) -> TrajectoryEvaluation:
        """Evaluate trajectory for physics violations."""
        violations = []

        # Check velocity bounds
        if physics.max_velocity > self.thresholds["max_velocity"]:
            violations.append(TrajectoryViolation(
                frame=physics.velocities.argmax() // physics.velocities.shape[1],
                violation_type="velocity_explosion",
                severity=min(1.0, physics.max_velocity / 100.0),
                location=scene_points.xyz[physics.velocities.argmax() % len(scene_points)],
                details={"velocity": physics.max_velocity}
            ))

        # Check penetration risks
        high_penetration = physics.penetration_risk > self.thresholds["penetration_threshold"]
        if high_penetration.any():
            frame_idx, point_idx = np.unravel_index(
                physics.penetration_risk.argmax(),
                physics.penetration_risk.shape
            )
            violations.append(TrajectoryViolation(
                frame=frame_idx,
                violation_type="penetration",
                severity=float(physics.penetration_risk.max()),
                location=scene_points.xyz[point_idx],
                details={"risk": float(physics.penetration_risk.max())}
            ))

        # Check stability
        if physics.stability_score < self.thresholds["stability_threshold"]:
            violations.append(TrajectoryViolation(
                frame=0,
                violation_type="instability",
                severity=1.0 - physics.stability_score,
                location=scene_points.xyz.mean(axis=0),
                details={"stability": physics.stability_score}
            ))

        # Compute overall score
        if violations:
            overall_score = max(0, 1.0 - sum(v.severity for v in violations) / len(violations))
        else:
            overall_score = physics.stability_score

        return TrajectoryEvaluation(
            is_safe=len(violations) == 0,
            overall_score=overall_score,
            violations=violations,
            metrics={
                "max_velocity": physics.max_velocity,
                "stability_score": physics.stability_score,
                "penetration_max": float(physics.penetration_risk.max()),
                "violations_count": len(violations),
            }
        )
```

**Implementation steps:**
1. Create TrajectoryViolation and TrajectoryEvaluation dataclasses
2. Implement TrajectoryCritic with configurable thresholds
3. Add velocity explosion detection
4. Add penetration risk detection
5. Add stability score checking
6. Compute weighted overall score
7. Unit tests for each violation type

**Estimated complexity:** ~200 lines, 2-3 hours

---

### Phase 3: MPC Planner

**Goal:** Sample and evaluate multiple action trajectories, select safest.

#### 3.1 `playtest/world_model/planner.py` (NEW)

```python
"""
Model Predictive Control planner using GameWorld.

Samples action sequences, predicts trajectories via GameWorld,
evaluates physics safety, selects best action.
"""

@dataclass
class PlannerConfig:
    """MPC planner configuration."""
    num_samples: int = 16           # Action sequences to sample
    horizon: int = 8                # Planning horizon (frames)
    temperature: float = 1.0        # Action sampling temperature
    safety_weight: float = 0.7      # Weight for safety vs progress
    progress_weight: float = 0.3    # Weight for goal progress
    replan_frequency: int = 4       # Replan every N frames
    use_cache: bool = True          # Use GameWorld streaming cache
    timeout_ms: float = 50.0        # Max planning time per frame

@dataclass
class ActionSequence:
    """Sampled action sequence with evaluation."""
    actions: list[ActionFlow]
    trajectory: np.ndarray          # (N, H, 3) predicted positions
    physics: PhysicsPrediction
    evaluation: TrajectoryEvaluation
    progress_score: float           # Goal progress estimate
    combined_score: float           # Weighted safety + progress

@dataclass
class PlanResult:
    """Result of MPC planning step."""
    best_action: ActionFlow         # Action to execute
    best_sequence: ActionSequence   # Full planned sequence
    all_sequences: list[ActionSequence]  # All evaluated sequences
    planning_time_ms: float
    replanning_needed: bool

class MPCPlanner:
    """
    Model Predictive Control planner.

    Uses GameWorld to predict outcomes of action sequences,
    TrajectoryCritic to evaluate physics safety,
    and selects the action sequence with best combined score.
    """

    def __init__(
        self,
        world_model: GameWorld,
        critic: TrajectoryCritic,
        config: PlannerConfig | None = None,
        action_sampler: ActionSampler | None = None,
    ):
        self.world_model = world_model
        self.critic = critic
        self.config = config or PlannerConfig()
        self.action_sampler = action_sampler or UniformActionSampler()

        # Enable caching for efficient rollouts
        if self.config.use_cache:
            self.world_model.enable_cache()

        # State
        self._current_plan: ActionSequence | None = None
        self._frames_since_replan: int = 0

    def plan(
        self,
        scene_points: PointCloud,
        current_pose: np.ndarray,      # (7,) position + quaternion
        goal: np.ndarray | None = None,  # (3,) target position
    ) -> PlanResult:
        """
        Plan next action using MPC.

        Args:
            scene_points: Current scene point cloud
            current_pose: Agent's current pose
            goal: Optional goal position for progress scoring

        Returns:
            PlanResult with best action and full evaluation
        """
        import time
        start_time = time.perf_counter()

        # Check if replanning needed
        if (
            self._current_plan is not None
            and self._frames_since_replan < self.config.replan_frequency
            and self._current_plan.evaluation.is_safe
        ):
            # Continue with current plan
            self._frames_since_replan += 1
            return PlanResult(
                best_action=self._current_plan.actions[self._frames_since_replan],
                best_sequence=self._current_plan,
                all_sequences=[],
                planning_time_ms=0,
                replanning_needed=False,
            )

        # Sample action sequences
        action_sequences = self.action_sampler.sample(
            num_samples=self.config.num_samples,
            horizon=self.config.horizon,
            temperature=self.config.temperature,
        )

        # Evaluate each sequence
        evaluated: list[ActionSequence] = []
        for actions in action_sequences:
            # Predict trajectory
            flows, physics = self.world_model.predict_with_physics(
                scene_points, actions
            )

            # Build trajectory from flows
            trajectory = self._flows_to_trajectory(scene_points.xyz, flows)

            # Evaluate physics safety
            evaluation = self.critic.evaluate(
                flows, physics, scene_points
            )

            # Score goal progress
            progress_score = self._compute_progress(
                trajectory, current_pose, goal
            ) if goal is not None else 0.5

            # Combined score
            combined = (
                self.config.safety_weight * evaluation.overall_score +
                self.config.progress_weight * progress_score
            )

            evaluated.append(ActionSequence(
                actions=actions,
                trajectory=trajectory,
                physics=physics,
                evaluation=evaluation,
                progress_score=progress_score,
                combined_score=combined,
            ))

        # Select best sequence
        evaluated.sort(key=lambda x: x.combined_score, reverse=True)
        best = evaluated[0]

        # Update state
        self._current_plan = best
        self._frames_since_replan = 0

        elapsed_ms = (time.perf_counter() - start_time) * 1000

        return PlanResult(
            best_action=best.actions[0],
            best_sequence=best,
            all_sequences=evaluated,
            planning_time_ms=elapsed_ms,
            replanning_needed=True,
        )

    def _flows_to_trajectory(
        self,
        initial_xyz: np.ndarray,
        flows: np.ndarray
    ) -> np.ndarray:
        """Convert flows to absolute trajectory positions."""
        # flows: (N, H, 3)
        trajectory = np.zeros_like(flows)
        trajectory[:, 0, :] = initial_xyz + flows[:, 0, :]
        for t in range(1, flows.shape[1]):
            trajectory[:, t, :] = trajectory[:, t-1, :] + flows[:, t, :]
        return trajectory

    def _compute_progress(
        self,
        trajectory: np.ndarray,
        current_pose: np.ndarray,
        goal: np.ndarray,
    ) -> float:
        """Compute progress toward goal."""
        current_pos = current_pose[:3]
        final_pos = trajectory[:, -1, :].mean(axis=0)  # Mean final position

        initial_dist = np.linalg.norm(goal - current_pos)
        final_dist = np.linalg.norm(goal - final_pos)

        if initial_dist < 0.1:
            return 1.0  # Already at goal

        progress = (initial_dist - final_dist) / initial_dist
        return max(0, min(1, progress))  # Clamp to [0, 1]

    def reset(self) -> None:
        """Reset planner state for new episode."""
        self._current_plan = None
        self._frames_since_replan = 0
        self.world_model.reset_cache()


class ActionSampler(ABC):
    """Base class for action sequence samplers."""

    @abstractmethod
    def sample(
        self,
        num_samples: int,
        horizon: int,
        temperature: float,
    ) -> list[list[ActionFlow]]:
        """Sample action sequences."""
        pass


class UniformActionSampler(ActionSampler):
    """Uniform random action sampling."""

    def __init__(
        self,
        move_range: tuple[float, float] = (-1.0, 1.0),
        look_range: tuple[float, float] = (-0.5, 0.5),
        jump_prob: float = 0.1,
    ):
        self.move_range = move_range
        self.look_range = look_range
        self.jump_prob = jump_prob

    def sample(
        self,
        num_samples: int,
        horizon: int,
        temperature: float = 1.0,
    ) -> list[list[ActionFlow]]:
        """Sample uniform random action sequences."""
        sequences = []
        for _ in range(num_samples):
            actions = []
            for _ in range(horizon):
                # Sample continuous actions
                move_x = np.random.uniform(*self.move_range) * temperature
                move_y = np.random.uniform(*self.move_range) * temperature
                look_x = np.random.uniform(*self.look_range) * temperature
                look_y = np.random.uniform(*self.look_range) * temperature

                # Sample discrete actions
                jump = np.random.random() < self.jump_prob * temperature

                actions.append(ActionFlow.from_action({
                    "move_x": move_x,
                    "move_y": move_y,
                    "look_x": look_x,
                    "look_y": look_y,
                    "jump": jump,
                }))
            sequences.append(actions)
        return sequences


class GaussianActionSampler(ActionSampler):
    """
    Gaussian action sampling around a mean trajectory.

    Useful for refining an initial trajectory from VLA.
    """

    def __init__(
        self,
        mean_actions: list[ActionFlow] | None = None,
        std_move: float = 0.3,
        std_look: float = 0.1,
    ):
        self.mean_actions = mean_actions
        self.std_move = std_move
        self.std_look = std_look

    def set_mean(self, mean_actions: list[ActionFlow]) -> None:
        """Set mean trajectory for sampling."""
        self.mean_actions = mean_actions

    def sample(
        self,
        num_samples: int,
        horizon: int,
        temperature: float = 1.0,
    ) -> list[list[ActionFlow]]:
        """Sample around mean trajectory."""
        if self.mean_actions is None:
            # Fall back to uniform
            return UniformActionSampler().sample(num_samples, horizon, temperature)

        sequences = []
        for _ in range(num_samples):
            actions = []
            for t in range(min(horizon, len(self.mean_actions))):
                mean = self.mean_actions[t]

                # Add Gaussian noise
                move_x = mean.move_x + np.random.normal(0, self.std_move * temperature)
                move_y = mean.move_y + np.random.normal(0, self.std_move * temperature)
                look_x = mean.look_x + np.random.normal(0, self.std_look * temperature)
                look_y = mean.look_y + np.random.normal(0, self.std_look * temperature)

                # Clamp to valid range
                move_x = np.clip(move_x, -1, 1)
                move_y = np.clip(move_y, -1, 1)
                look_x = np.clip(look_x, -1, 1)
                look_y = np.clip(look_y, -1, 1)

                actions.append(ActionFlow.from_action({
                    "move_x": move_x,
                    "move_y": move_y,
                    "look_x": look_x,
                    "look_y": look_y,
                    "jump": mean.jump,
                }))
            sequences.append(actions)
        return sequences
```

**Implementation steps:**
1. Create PlannerConfig, ActionSequence, PlanResult dataclasses
2. Implement MPCPlanner core loop
3. Add flows_to_trajectory conversion
4. Add progress scoring toward goal
5. Implement UniformActionSampler
6. Implement GaussianActionSampler for refinement
7. Add replanning frequency logic
8. Add planning timeout enforcement
9. Comprehensive unit tests
10. Integration test with GameWorld + TrajectoryCritic

**Estimated complexity:** ~400 lines, 4-6 hours

---

### Phase 4: Policy Bridge Integration

**Goal:** Integrate MPC planner with existing GameVLA bridge.

#### 4.1 Modify `fab/gamevla_bridge.py`

```python
class MPCEnhancedBridge:
    """
    GameVLA bridge with MPC-based action filtering.

    Receives VLA action proposals, evaluates via MPC,
    and either approves or substitutes with safer action.
    """

    def __init__(
        self,
        vla_endpoint: str,
        world_model: GameWorld,
        planner: MPCPlanner,
        safety_mode: str = "filter",  # "filter", "refine", or "override"
    ):
        self.vla_endpoint = vla_endpoint
        self.world_model = world_model
        self.planner = planner
        self.safety_mode = safety_mode

    async def process_frame(
        self,
        frame: np.ndarray,
        depth: np.ndarray | None,
        game_state: dict,
    ) -> dict:
        """Process frame with MPC safety layer."""

        # Get VLA proposal
        vla_action = await self._call_vla(frame, game_state)

        # Build scene from depth
        if depth is not None:
            scene_points = PointCloud.from_rgbd(
                frame, depth, game_state["intrinsics"]
            )
        else:
            # Fallback: trust VLA without MPC
            return vla_action

        # Get current pose
        current_pose = np.array(game_state["camera_pose"])

        # Apply safety mode
        if self.safety_mode == "filter":
            # Evaluate VLA action, reject if unsafe
            return await self._filter_action(
                vla_action, scene_points, current_pose
            )
        elif self.safety_mode == "refine":
            # Use VLA action as mean, sample around it
            return await self._refine_action(
                vla_action, scene_points, current_pose
            )
        elif self.safety_mode == "override":
            # Ignore VLA, use pure MPC planning
            return await self._plan_action(scene_points, current_pose)

        return vla_action
```

**Implementation steps:**
1. Create MPCEnhancedBridge wrapper
2. Implement filter mode (approve/reject VLA actions)
3. Implement refine mode (Gaussian sampling around VLA)
4. Implement override mode (pure MPC planning)
5. Add depth extraction from frame request
6. Handle fallback when depth unavailable
7. Integration tests with mock VLA

**Estimated complexity:** ~200 lines, 2-3 hours

---

### Phase 5: Testing & Validation

#### 5.1 Unit Tests

| Test File | Coverage |
|-----------|----------|
| `test_physics_head.py` | PhysicsHead predictions |
| `test_trajectory_critic.py` | Violation detection |
| `test_planner.py` | MPC planning loop |
| `test_action_samplers.py` | Action sampling |
| `test_mpc_bridge.py` | Bridge integration |

#### 5.2 Integration Tests

```python
# test_mpc_integration.py

def test_full_mpc_loop():
    """Test complete MPC loop with GameWorld."""
    # Setup
    config = GameWorldConfig(num_layers=4)
    world_model = GameWorld(config)
    world_model.enable_cache()
    world_model.enable_physics_prediction()

    critic = TrajectoryCritic(max_velocity=25.0)
    planner = MPCPlanner(world_model, critic)

    # Create test scene
    scene = PointCloud.from_random(n_points=1000)
    pose = np.array([0, 1, 0, 0, 0, 0, 1])  # (x,y,z, qx,qy,qz,qw)
    goal = np.array([10, 1, 10])

    # Plan
    result = planner.plan(scene, pose, goal)

    # Verify
    assert result.best_action is not None
    assert result.best_sequence.evaluation.is_safe or len(result.all_sequences) > 1
    assert result.planning_time_ms < 100  # Should be fast
```

**Estimated complexity:** ~300 lines tests, 2-3 hours

---

## Option 2: Temporal Dataset Pipeline

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Temporal Dataset Pipeline                         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐          │
│  │ FabPlaytest  │───▶│ Episode Dir  │───▶│ Packager     │          │
│  │ (Godot)      │    │ frames/depth │    │ .zip+manifest│          │
│  └──────────────┘    └──────────────┘    └──────────────┘          │
│                                                 │                   │
│                                                 ▼                   │
│                              ┌──────────────────────────┐          │
│                              │ Dataset Index            │          │
│                              │ temporal_index.jsonl     │          │
│                              └──────────────────────────┘          │
│                                         │                           │
│           ┌─────────────────────────────┼─────────────────┐        │
│           ▼                             ▼                 ▼        │
│  ┌──────────────┐            ┌──────────────┐    ┌──────────────┐ │
│  │ Training     │            │ Validation   │    │ Eval         │ │
│  │ DataLoader   │            │ DataLoader   │    │ DataLoader   │ │
│  └──────────────┘            └──────────────┘    └──────────────┘ │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Phase 1: Fix Existing Gaps

#### 1.1 Document Quaternion Format

**File:** `kernel/docs/data-formats/quaternion-convention.md` (NEW)

```markdown
# Quaternion Convention

All pose quaternions in Cyntra use **W-last** format:
[x, y, z, qx, qy, qz, qw]

## Sources:
- FabPlaytest.gd line 904: `[x, y, z, qx, qy, qz, qw]`
- poses.jsonl: `camera_pose[7]` where indices 3-6 are quaternion (w last)
- GameWorld: Expects W-last for consistency

## Conversion:
```python
# Godot Quaternion (w, x, y, z) → Cyntra (x, y, z, w)
def godot_to_cyntra(q: Quaternion) -> list[float]:
    return [q.x, q.y, q.z, q.w]
```
```

#### 1.2 Add Alignment Semantics Documentation

**File:** `kernel/schemas/fab/README.md` (MODIFY)

```markdown
## Alignment Semantics

The `alignment` field in temporal manifests specifies how to join frames with actions/states:

```json
"alignment": {
  "type": "frame_index",
  "frame_field": "frame",      // Field in poses.jsonl
  "action_field": "timestep",  // Field in actions.jsonl
  "state_field": "timestep"    // Field in states.jsonl
}
```

**Usage:**
1. Read pose from poses.jsonl at line N
2. Extract `pose["frame"]` value (e.g., 42)
3. Find action where `action["timestep"] == 42`
4. Find state where `state["timestep"] == 42`
5. If no match, skip this transition
```

**Estimated complexity:** ~50 lines docs, 30 minutes

---

### Phase 2: Dataset CLI Tools

#### 2.1 `cli/temporal_dataset_cli.py` (NEW)

```python
"""
CLI for temporal dataset operations.

Commands:
- package: Bundle episode dir → .zip + manifest
- index: Build/update dataset index
- validate: Check dataset integrity
- stats: Compute dataset statistics
- split: Create train/val/test splits
"""

import click
from pathlib import Path

@click.group()
def cli():
    """Temporal dataset management."""
    pass

@cli.command()
@click.argument("episode_dir", type=click.Path(exists=True))
@click.option("--output", "-o", type=click.Path(), help="Output directory")
@click.option("--name", "-n", help="Dataset name")
@click.option("--include-video/--no-video", default=False)
@click.option("--hash-files/--no-hash", default=True)
def package(episode_dir: str, output: str, name: str, include_video: bool, hash_files: bool):
    """Package episode directory into temporal dataset."""
    from cyntra.fab.temporal_packager import package_temporal_dir

    result = package_temporal_dir(
        temporal_dir=Path(episode_dir),
        output_dir=Path(output) if output else Path(episode_dir).parent,
        dataset_name=name,
        include_video=include_video,
        include_file_hashes=hash_files,
    )

    click.echo(f"Created: {result.zip_path}")
    click.echo(f"Files: {result.file_count}")
    click.echo(f"Size: {result.total_bytes / 1e6:.1f} MB")
    click.echo(f"SHA256: {result.zip_sha256}")

@cli.command()
@click.argument("dataset_root", type=click.Path(exists=True))
@click.option("--output", "-o", type=click.Path(), help="Index output path")
@click.option("--recursive/--no-recursive", default=True)
def index(dataset_root: str, output: str, recursive: bool):
    """Build dataset index from .zip files."""
    from cyntra.fab.temporal_dataset import build_temporal_dataset_index

    index_path = build_temporal_dataset_index(
        dataset_root=Path(dataset_root),
        output_path=Path(output) if output else None,
        recursive=recursive,
    )

    # Count entries
    with open(index_path) as f:
        count = sum(1 for _ in f)

    click.echo(f"Index: {index_path}")
    click.echo(f"Datasets: {count}")

@cli.command()
@click.argument("dataset_path", type=click.Path(exists=True))
@click.option("--strict/--lenient", default=False)
def validate(dataset_path: str, strict: bool):
    """Validate dataset integrity."""
    from cyntra.fab.temporal_dataset import TemporalZipEpisode

    path = Path(dataset_path)

    if path.suffix == ".zip":
        episodes = [TemporalZipEpisode.load(path)]
    else:
        # Directory of zips
        episodes = [
            TemporalZipEpisode.load(p)
            for p in path.glob("**/*.zip")
        ]

    errors = []
    for ep in episodes:
        # Check required files
        if not ep.has_poses:
            errors.append(f"{ep.name}: Missing poses.jsonl")
        if not ep.has_actions:
            errors.append(f"{ep.name}: Missing actions.jsonl")

        # Check alignment
        if ep.pose_count != ep.action_count:
            errors.append(f"{ep.name}: Misaligned poses({ep.pose_count}) vs actions({ep.action_count})")

        # Check frame coverage
        missing = ep.missing_frames()
        if missing:
            errors.append(f"{ep.name}: Missing {len(missing)} frames")

    if errors:
        for e in errors:
            click.echo(f"ERROR: {e}", err=True)
        raise click.Abort()

    click.echo(f"Validated {len(episodes)} datasets: OK")

@cli.command()
@click.argument("index_path", type=click.Path(exists=True))
def stats(index_path: str):
    """Compute dataset statistics."""
    import json

    total_frames = 0
    total_episodes = 0
    total_bytes = 0

    with open(index_path) as f:
        for line in f:
            entry = json.loads(line)
            total_episodes += 1
            total_frames += entry["counts"]["frames"]
            # Estimate size from manifest

    click.echo(f"Episodes: {total_episodes}")
    click.echo(f"Total frames: {total_frames:,}")
    click.echo(f"Average frames/episode: {total_frames / total_episodes:.0f}")

@cli.command()
@click.argument("index_path", type=click.Path(exists=True))
@click.option("--train", default=0.8, help="Training fraction")
@click.option("--val", default=0.1, help="Validation fraction")
@click.option("--test", default=0.1, help="Test fraction")
@click.option("--output-dir", "-o", type=click.Path(), required=True)
@click.option("--seed", default=42)
def split(index_path: str, train: float, val: float, test: float, output_dir: str, seed: int):
    """Create train/val/test split indices."""
    import json
    import random

    random.seed(seed)

    # Load all entries
    with open(index_path) as f:
        entries = [json.loads(line) for line in f]

    random.shuffle(entries)

    n = len(entries)
    n_train = int(n * train)
    n_val = int(n * val)

    train_set = entries[:n_train]
    val_set = entries[n_train:n_train + n_val]
    test_set = entries[n_train + n_val:]

    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    for name, data in [("train", train_set), ("val", val_set), ("test", test_set)]:
        path = out / f"{name}.jsonl"
        with open(path, "w") as f:
            for entry in data:
                f.write(json.dumps(entry) + "\n")
        click.echo(f"{name}: {len(data)} datasets → {path}")

if __name__ == "__main__":
    cli()
```

**Implementation steps:**
1. Create CLI with click
2. Implement package command
3. Implement index command
4. Implement validate command with integrity checks
5. Implement stats command
6. Implement split command for train/val/test
7. Add to setup.py entry points
8. Write CLI tests

**Estimated complexity:** ~250 lines, 2-3 hours

---

### Phase 3: Enhanced TemporalZipEpisode

#### 3.1 Modify `fab/temporal_dataset.py`

Add missing functionality:

```python
class TemporalZipEpisode:
    """Enhanced episode loader with validation."""

    @property
    def has_poses(self) -> bool:
        return len(self._poses) > 0

    @property
    def has_actions(self) -> bool:
        return len(self._actions) > 0

    @property
    def has_depth(self) -> bool:
        return len(self._depth_frames) > 0

    @property
    def pose_count(self) -> int:
        return len(self._poses)

    @property
    def action_count(self) -> int:
        return len(self._actions)

    def missing_frames(self) -> list[int]:
        """Return list of missing frame indices."""
        if not self._rgb_frames:
            return []

        indices = sorted(self._rgb_frames.keys())
        expected = set(range(min(indices), max(indices) + 1))
        actual = set(indices)
        return sorted(expected - actual)

    def get_transition(self, timestep: int) -> dict | None:
        """Get single transition by timestep."""
        if timestep not in self._poses or timestep + 1 not in self._poses:
            return None

        pose_t = self._poses[timestep]
        pose_tp1 = self._poses[timestep + 1]
        action_t = self._actions.get(timestep)
        state_t = self._states.get(timestep)

        # Load frames
        scene_frame = pose_t["scene_frame"]
        rgb = self._load_frame(f"frames/frame_{scene_frame:06d}.png")
        depth = self._load_frame(f"depth/frame_{scene_frame:06d}.png") if self.has_depth else None

        return {
            "timestep": timestep,
            "rgb": rgb,
            "depth": depth,
            "pose_t": np.array(pose_t["camera_pose"]),
            "pose_tp1": np.array(pose_tp1["camera_pose"]),
            "action": action_t,
            "state": state_t,
            "intrinsics": self._intrinsics,
        }

    def iter_transitions(self) -> Iterator[dict]:
        """Iterate over all valid transitions."""
        timesteps = sorted(self._poses.keys())
        for t in timesteps[:-1]:
            transition = self.get_transition(t)
            if transition is not None:
                yield transition
```

**Implementation steps:**
1. Add property accessors for validation
2. Add missing_frames detection
3. Add get_transition method
4. Add iter_transitions generator
5. Handle missing depth gracefully
6. Unit tests for new methods

**Estimated complexity:** ~100 lines, 1-2 hours

---

### Phase 4: Training Integration

#### 4.1 `playtest/world_model/training.py` (NEW)

```python
"""
Training utilities for GameWorld using temporal datasets.
"""

from torch.utils.data import DataLoader

def create_training_dataloader(
    index_path: Path,
    batch_size: int = 8,
    num_workers: int = 4,
    shuffle: bool = True,
    split: str = "train",  # "train", "val", "test"
) -> DataLoader:
    """Create DataLoader from temporal dataset index."""
    from .temporal_dataset import TemporalZipTransitionDataset

    # Load split if specified
    split_path = index_path.parent / f"{split}.jsonl"
    if split_path.exists():
        dataset = TemporalZipTransitionDataset.from_index(split_path)
    else:
        dataset = TemporalZipTransitionDataset.from_index(index_path)

    return DataLoader(
        dataset,
        batch_size=batch_size,
        num_workers=num_workers,
        shuffle=shuffle,
        collate_fn=collate_transitions,
        pin_memory=True,
    )

def collate_transitions(batch: list[dict]) -> dict:
    """Collate transitions for batched training."""
    import torch

    return {
        "rgb": torch.stack([torch.from_numpy(b["rgb"]) for b in batch]),
        "depth": torch.stack([torch.from_numpy(b["depth"]) for b in batch])
                 if batch[0]["depth"] is not None else None,
        "pose_t": torch.stack([torch.from_numpy(b["pose_t"]) for b in batch]),
        "pose_tp1": torch.stack([torch.from_numpy(b["pose_tp1"]) for b in batch]),
        "action": [b["action"] for b in batch],
        "intrinsics": batch[0]["intrinsics"],  # Assume same for batch
    }

def train_epoch(
    model: GameWorld,
    dataloader: DataLoader,
    optimizer: torch.optim.Optimizer,
    device: torch.device = torch.device("cuda"),
) -> dict:
    """Train GameWorld for one epoch."""
    model.train()
    total_loss = 0
    num_batches = 0

    for batch in dataloader:
        # Move to device
        rgb = batch["rgb"].to(device)
        depth = batch["depth"].to(device) if batch["depth"] is not None else None
        pose_t = batch["pose_t"].to(device)
        pose_tp1 = batch["pose_tp1"].to(device)

        # Build point clouds from depth
        if depth is not None:
            scene_points = [
                PointCloud.from_rgbd(
                    rgb[i].cpu().numpy(),
                    depth[i].cpu().numpy(),
                    batch["intrinsics"],
                )
                for i in range(len(rgb))
            ]
        else:
            continue  # Skip batches without depth

        # Build action flows from pose delta
        action_flows = [
            [ActionFlow.from_poses(pose_t[i], pose_tp1[i])]
            for i in range(len(pose_t))
        ]

        # Compute target flows (pose_tp1 - pose_t)
        target_flows = [
            (pose_tp1[i, :3] - pose_t[i, :3]).unsqueeze(0).unsqueeze(0)
            for i in range(len(pose_t))
        ]

        # Training step
        optimizer.zero_grad()
        losses = model.train_step(scene_points, action_flows, target_flows)
        loss = losses["loss"]
        loss.backward()
        optimizer.step()

        total_loss += loss.item()
        num_batches += 1

    return {
        "epoch_loss": total_loss / max(1, num_batches),
        "num_batches": num_batches,
    }
```

**Implementation steps:**
1. Create DataLoader factory
2. Implement collate function
3. Implement train_epoch loop
4. Handle missing depth gracefully
5. Add validation epoch function
6. Add checkpoint saving/loading
7. Integration tests

**Estimated complexity:** ~200 lines, 2-3 hours

---

## Implementation Timeline

### Week 1: Foundation

| Day | Task | Output |
|-----|------|--------|
| 1-2 | PhysicsHead + model integration | `physics_head.py`, model updates |
| 3-4 | TrajectoryCritic | `trajectory_critic.py` + tests |
| 5 | Documentation fixes | Quaternion docs, alignment docs |

### Week 2: MPC Planner

| Day | Task | Output |
|-----|------|--------|
| 1-2 | MPCPlanner core | `planner.py` core loop |
| 3 | Action samplers | Uniform + Gaussian samplers |
| 4-5 | Integration tests | Full MPC loop tests |

### Week 3: Pipeline & Integration

| Day | Task | Output |
|-----|------|--------|
| 1-2 | Dataset CLI | `temporal_dataset_cli.py` |
| 3 | TemporalZipEpisode enhancements | Validation, iteration |
| 4-5 | Training integration | `training.py`, DataLoaders |

### Week 4: Bridge & Polish

| Day | Task | Output |
|-----|------|--------|
| 1-2 | MPCEnhancedBridge | Bridge integration |
| 3-4 | End-to-end testing | Full pipeline tests |
| 5 | Documentation + cleanup | Updated specs, API docs |

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Physics predictions inaccurate | Start with conservative thresholds, tune based on real data |
| MPC planning too slow | Use KV-cache, limit samples, add timeout |
| Depth data unavailable | Fallback to VLA-only mode, log warnings |
| Training data imbalanced | Add dataset stats CLI, implement weighted sampling |
| Quaternion format bugs | Add explicit format validation, conversion utils |

---

## Success Criteria

### Option 1: PhysicsCritic + MPC Planner
- [ ] GameWorld predicts physics metrics (velocity, contact, penetration)
- [ ] TrajectoryCritic detects 3 violation types
- [ ] MPCPlanner samples and evaluates 16 trajectories in <50ms
- [ ] 90% of predicted safe trajectories execute without physics violations
- [ ] Integration with GameVLA bridge works end-to-end

### Option 2: Temporal Dataset Pipeline
- [ ] CLI can package, index, validate, split datasets
- [ ] TemporalZipEpisode loads and validates all required fields
- [ ] DataLoader produces valid batches for training
- [ ] Train one epoch of GameWorld successfully on real episode data
- [ ] Documentation covers quaternion format and alignment semantics

---

## Appendix: File Inventory

### New Files (Option 1)
```
kernel/src/cyntra/playtest/world_model/
├── physics_head.py       # Physics prediction head
├── trajectory_critic.py  # Trajectory evaluation
└── planner.py           # MPC planner

kernel/src/cyntra/fab/
└── mpc_bridge.py        # Enhanced GameVLA bridge

kernel/tests/playtest/
├── test_physics_head.py
├── test_trajectory_critic.py
├── test_planner.py
└── test_mpc_integration.py
```

### New Files (Option 2)
```
kernel/src/cyntra/cli/
└── temporal_dataset_cli.py  # CLI tools

kernel/src/cyntra/playtest/world_model/
└── training.py             # Training utilities

kernel/docs/data-formats/
└── quaternion-convention.md  # Format documentation

kernel/tests/fab/
├── test_temporal_cli.py
└── test_training_integration.py
```

### Modified Files
```
kernel/src/cyntra/playtest/world_model/model.py  # Add physics prediction
kernel/src/cyntra/fab/temporal_dataset.py        # Add validation methods
kernel/schemas/fab/README.md                     # Add alignment docs
```
