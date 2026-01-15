"""
World Model Module - PointWorld-based action-conditioned 3D world model.

This module implements GameWorld, a port of the PointWorld architecture for
predicting scene point displacements given action sequences.

Components:
- PointCloud: 3D point cloud with DINO features
- ActionFlow: Action represented as 3D point displacement
- CameraIntrinsics: Camera parameters for depth unprojection
- GameWorld: nn.Module for flow prediction
- RollingKVCache: Streaming KV-cache for long-horizon inference
- KeySimilarityPruner: Diversity-based cache pruning
- MPCPlanner: Model-Predictive Control using GameWorld
- PhysicsCritic: Physics violation detection
"""

from cyntra.eval.playtest.world_model.point_flow import (
    ActionFlow,
    CameraIntrinsics,
    PointCloud,
    decode_depth_rgb24,
    load_depth_frame,
)

__all__ = [
    # Point flow representations
    "PointCloud",
    "ActionFlow",
    "CameraIntrinsics",
    "decode_depth_rgb24",
    "load_depth_frame",
    # Lazy loaders
    "get_game_world",
    "get_cache_classes",
    "get_pruner_classes",
]


def get_game_world():
    """Lazy import to avoid torch dependency at module load."""
    from cyntra.eval.playtest.world_model.model import GameWorld

    return GameWorld


def get_cache_classes():
    """Lazy import cache classes to avoid torch dependency."""
    from cyntra.eval.playtest.world_model.cache import (
        CacheConfig,
        CacheMetrics,
        RollingKVCache,
    )

    return RollingKVCache, CacheConfig, CacheMetrics


def get_pruner_classes():
    """Lazy import pruner classes to avoid torch dependency."""
    from cyntra.eval.playtest.world_model.pruning import (
        KeySimilarityPruner,
        PruneResult,
        allocate_layer_budgets,
        compute_layer_diversity_stats,
    )

    return KeySimilarityPruner, PruneResult, allocate_layer_budgets, compute_layer_diversity_stats
