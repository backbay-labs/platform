"""Cyntra Playtest Module - Automated gameplay testing and world modeling.

Includes:
- EpisodeTrace capture and validation
- Headless Godot playtest orchestration
- Quality gates for episode validation
- Membox integration for pattern learning
- World model (PointWorld-style 3D dynamics)
"""

from cyntra.eval.playtest.world_model import (
    ActionFlow,
    CameraIntrinsics,
    PointCloud,
    decode_depth_rgb24,
    load_depth_frame,
)

# Episode trace and runner imports (lazy to avoid circular deps)
def get_playtest_runner():
    """Get PlaytestRunner class."""
    from cyntra.eval.playtest.runner import PlaytestRunner
    return PlaytestRunner

def get_batch_runner():
    """Get BatchPlaytestRunner class."""
    from cyntra.eval.playtest.runner import BatchPlaytestRunner
    return BatchPlaytestRunner

def get_gate_runner():
    """Get EpisodeGateRunner class."""
    from cyntra.eval.playtest.gates import EpisodeGateRunner
    return EpisodeGateRunner

def get_membox_bridge():
    """Get legacy PlaytestMemboxBridge class (deprecated)."""
    from cyntra.eval.playtest.membox_bridge import PlaytestMemboxBridge
    return PlaytestMemboxBridge


def get_autonomous_loop():
    """Get AutonomousPlaytestLoop class for closed-loop training."""
    from cyntra.eval.playtest.autonomous_loop import AutonomousPlaytestLoop
    return AutonomousPlaytestLoop


def get_loop_config():
    """Get LoopConfig class for configuring autonomous loop."""
    from cyntra.eval.playtest.autonomous_loop import LoopConfig
    return LoopConfig


def get_exploration_metrics():
    """Get exploration metrics classes."""
    from cyntra.eval.playtest.exploration_metrics import (
        EpisodeQualityAnalyzer,
        EpisodeQualityScore,
        SpatialCoverage,
        ActionDiversity,
        TrajectoryQuality,
        CumulativeCoverageTracker,
    )
    return {
        "EpisodeQualityAnalyzer": EpisodeQualityAnalyzer,
        "EpisodeQualityScore": EpisodeQualityScore,
        "SpatialCoverage": SpatialCoverage,
        "ActionDiversity": ActionDiversity,
        "TrajectoryQuality": TrajectoryQuality,
        "CumulativeCoverageTracker": CumulativeCoverageTracker,
    }


def get_curiosity_controller():
    """Get CuriosityController for curiosity-driven exploration."""
    from cyntra.eval.playtest.curiosity import CuriosityController
    return CuriosityController


def get_exploration_policy():
    """Get ExplorationPolicy for curiosity-based action selection."""
    from cyntra.eval.playtest.curiosity import ExplorationPolicy
    return ExplorationPolicy


__all__ = [
    "PointCloud",
    "ActionFlow",
    "CameraIntrinsics",
    "decode_depth_rgb24",
    "load_depth_frame",
    "get_playtest_runner",
    "get_batch_runner",
    "get_gate_runner",
    "get_membox_bridge",
    "get_autonomous_loop",
    "get_loop_config",
    "get_exploration_metrics",
    "get_curiosity_controller",
    "get_exploration_policy",
]


def get_game_world():
    """Lazy import GameWorld to avoid torch dependency at module load."""
    from cyntra.eval.playtest.world_model.model import GameWorld

    return GameWorld
