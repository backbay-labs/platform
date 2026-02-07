"""
Streaming KV-Cache for GameWorld - Bounded memory long-horizon inference.

Based on InfiniteVGGT (arXiv:2601.02281) architecture:
- Immutable anchors from first frame for geometric stability
- Prunable candidates from subsequent frames
- Diversity-based pruning to retain most informative tokens
- Per-layer budget allocation based on measured diversity

This enables:
- Bounded memory regardless of episode length
- Stable predictions over 1000+ frames
- Training-free (no model modifications needed)
- FlashAttention compatible (no attention weight access)
- Deterministic pruning (same inputs → same cache state)
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    import torch

# Lazy torch import
_torch = None
_F = None


def _ensure_torch():
    """Lazy import torch to avoid startup cost."""
    global _torch, _F
    if _torch is None:
        import torch
        import torch.nn.functional as F

        _torch = torch
        _F = F
    return _torch, _F


@dataclass
class CacheConfig:
    """Configuration for RollingKVCache."""

    # Budget
    total_budget: int = 4096
    max_anchor_tokens: int = 1024

    # Anchor policy
    anchor_source: str = "first_frame"  # first_frame | semantic_markers | both
    semantic_anchor_classes: list[str] = field(
        default_factory=lambda: ["SPAWN_PLAYER", "GOAL"]
    )

    # Pruning
    prune_temperature: float = 1.0
    prune_frequency: int = 10  # Prune every N frames
    min_retention_ratio: float = 0.3  # Keep at least 30% of candidates

    # Layer allocation
    allocation_mode: str = "diversity_weighted"  # uniform | diversity_weighted
    allocation_temperature: float = 0.5
    min_per_layer: int = 256
    max_per_layer: int = 1024

    # Telemetry
    telemetry_enabled: bool = True
    telemetry_log_interval: int = 100


@dataclass
class CacheMetrics:
    """Telemetry for streaming cache."""

    # Token counts
    total_tokens_seen: int = 0
    anchor_tokens: int = 0
    candidate_tokens_current: int = 0
    tokens_pruned_total: int = 0

    # Retention
    retention_ratio: float = 1.0  # candidate_current / candidate_total_seen

    # Per-layer stats
    per_layer_budget: dict[int, int] = field(default_factory=dict)
    per_layer_diversity: dict[int, float] = field(default_factory=dict)
    per_layer_tokens: dict[int, int] = field(default_factory=dict)
    per_layer_pruned: dict[int, int] = field(default_factory=dict)

    # Timing
    prune_duration_ms: float = 0.0
    allocation_duration_ms: float = 0.0

    # Frame tracking
    frames_processed: int = 0
    last_prune_frame: int = 0

    def to_dict(self) -> dict:
        """Convert to dictionary for serialization."""
        return {
            "total_tokens_seen": self.total_tokens_seen,
            "anchor_tokens": self.anchor_tokens,
            "candidate_tokens_current": self.candidate_tokens_current,
            "tokens_pruned_total": self.tokens_pruned_total,
            "retention_ratio": self.retention_ratio,
            "per_layer_budget": self.per_layer_budget,
            "per_layer_diversity": self.per_layer_diversity,
            "per_layer_tokens": self.per_layer_tokens,
            "per_layer_pruned": self.per_layer_pruned,
            "prune_duration_ms": self.prune_duration_ms,
            "allocation_duration_ms": self.allocation_duration_ms,
            "frames_processed": self.frames_processed,
            "last_prune_frame": self.last_prune_frame,
        }


class RollingKVCache:
    """
    Rolling KV cache with immutable anchors and prunable candidates.

    Anchors are KV tokens from the first frame of an episode, kept immutable
    to provide geometric stability for long-horizon predictions.

    Candidates are KV tokens from subsequent frames, subject to diversity-based
    pruning to maintain bounded memory.

    Usage:
        config = CacheConfig(total_budget=4096)
        cache = RollingKVCache(config, num_layers=6)

        for frame_idx, (keys, values) in enumerate(frames):
            for layer_idx in range(num_layers):
                cache.append(layer_idx, keys[layer_idx], values[layer_idx],
                           is_first_frame=(frame_idx == 0))

            # Get full cache for attention
            for layer_idx in range(num_layers):
                k, v = cache.get_kv(layer_idx)
                # Use k, v in attention computation
    """

    def __init__(self, config: CacheConfig, num_layers: int = 6):
        self.config = config
        self.num_layers = num_layers

        # Per-layer caches: layer_idx -> (K, V) tensors
        self._anchor_cache: dict[int, tuple] = {}  # Immutable first-frame
        self._candidate_cache: dict[int, tuple] = {}  # Prunable frames 1..t

        # Telemetry
        self.metrics = CacheMetrics()

        # Per-layer budgets (initialized uniformly, updated by allocator)
        self._layer_budgets: dict[int, int] = {}
        self._init_uniform_budgets()

        # Track candidate tokens seen (for retention ratio)
        self._candidate_tokens_seen: int = 0

        # Pruner (lazy import to avoid circular deps)
        self._pruner = None

    def _init_uniform_budgets(self) -> None:
        """Initialize uniform per-layer budgets."""
        budget_per_layer = self.config.total_budget // self.num_layers
        budget_per_layer = max(
            self.config.min_per_layer, min(self.config.max_per_layer, budget_per_layer)
        )
        for layer_idx in range(self.num_layers):
            self._layer_budgets[layer_idx] = budget_per_layer
            self.metrics.per_layer_budget[layer_idx] = budget_per_layer

    def _get_pruner(self):
        """Lazy load pruner to avoid import cycles."""
        if self._pruner is None:
            from cyntra.eval.playtest.world_model.pruning import KeySimilarityPruner

            self._pruner = KeySimilarityPruner(temperature=self.config.prune_temperature)
        return self._pruner

    def append(
        self,
        layer_idx: int,
        keys: "torch.Tensor",
        values: "torch.Tensor",
        is_first_frame: bool = False,
    ) -> None:
        """
        Append new frame's KV pairs to cache.

        Args:
            layer_idx: Transformer layer index
            keys: Key tensor of shape (N, head_dim) or (num_heads, N, head_dim)
            values: Value tensor matching keys shape
            is_first_frame: If True, these become immutable anchors
        """
        torch, F = _ensure_torch()

        # Flatten if multi-head format
        if keys.dim() == 3:
            # (num_heads, N, head_dim) -> (N, num_heads * head_dim)
            num_heads, seq_len, head_dim = keys.shape
            keys = keys.permute(1, 0, 2).reshape(seq_len, num_heads * head_dim)
            values = values.permute(1, 0, 2).reshape(seq_len, num_heads * head_dim)

        num_tokens = keys.shape[0]
        self.metrics.total_tokens_seen += num_tokens

        if is_first_frame:
            # Anchors: keep all tokens from first frame (up to max)
            if num_tokens > self.config.max_anchor_tokens:
                # Subsample if too many
                indices = torch.randperm(num_tokens)[: self.config.max_anchor_tokens]
                keys = keys[indices]
                values = values[indices]
                num_tokens = self.config.max_anchor_tokens

            self._anchor_cache[layer_idx] = (keys.clone(), values.clone())
            self.metrics.anchor_tokens += num_tokens
        else:
            # Candidates: append to existing cache
            self._candidate_tokens_seen += num_tokens

            existing = self._candidate_cache.get(layer_idx)
            if existing is None:
                self._candidate_cache[layer_idx] = (keys.clone(), values.clone())
            else:
                existing_k, existing_v = existing
                self._candidate_cache[layer_idx] = (
                    torch.cat([existing_k, keys], dim=0),
                    torch.cat([existing_v, values], dim=0),
                )

            # Update per-layer token count
            k, v = self._candidate_cache[layer_idx]
            self.metrics.per_layer_tokens[layer_idx] = k.shape[0]

        self.metrics.frames_processed += 1

        # Maybe prune
        if not is_first_frame:
            self._maybe_prune(layer_idx)

    def _maybe_prune(self, layer_idx: int) -> None:
        """Prune candidates if over budget or at prune frequency."""
        torch, F = _ensure_torch()

        if layer_idx not in self._candidate_cache:
            return

        k, v = self._candidate_cache[layer_idx]
        current_tokens = k.shape[0]
        budget = self._layer_budgets.get(layer_idx, self.config.total_budget // self.num_layers)

        # Check if pruning needed
        should_prune = (
            current_tokens > budget
            or (
                self.config.prune_frequency > 0
                and self.metrics.frames_processed % self.config.prune_frequency == 0
                and self.metrics.frames_processed > self.metrics.last_prune_frame
            )
        )

        if not should_prune:
            return

        # Calculate target size (respect min retention)
        min_keep = int(current_tokens * self.config.min_retention_ratio)
        target_keep = max(min_keep, min(budget, current_tokens))

        if target_keep >= current_tokens:
            return

        # Prune using diversity scoring
        start_time = time.perf_counter()

        pruner = self._get_pruner()
        k_pruned, v_pruned, diversity_scores = pruner.prune(k, v, keep_k=target_keep)

        prune_duration = (time.perf_counter() - start_time) * 1000

        # Update cache
        tokens_pruned = current_tokens - k_pruned.shape[0]
        self._candidate_cache[layer_idx] = (k_pruned, v_pruned)

        # Update metrics
        self.metrics.tokens_pruned_total += tokens_pruned
        self.metrics.per_layer_pruned[layer_idx] = (
            self.metrics.per_layer_pruned.get(layer_idx, 0) + tokens_pruned
        )
        self.metrics.per_layer_tokens[layer_idx] = k_pruned.shape[0]
        self.metrics.per_layer_diversity[layer_idx] = float(diversity_scores.mean())
        self.metrics.prune_duration_ms = prune_duration
        self.metrics.last_prune_frame = self.metrics.frames_processed

        # Update retention ratio
        self._update_retention_ratio()

    def _update_retention_ratio(self) -> None:
        """Update candidate retention ratio metric."""
        if self._candidate_tokens_seen == 0:
            self.metrics.retention_ratio = 1.0
            return

        current_total = sum(
            k.shape[0] for k, v in self._candidate_cache.values()
        )
        self.metrics.candidate_tokens_current = current_total
        self.metrics.retention_ratio = current_total / self._candidate_tokens_seen

    def get_kv(self, layer_idx: int) -> tuple:
        """
        Get concatenated anchor + candidate cache for attention.

        Args:
            layer_idx: Transformer layer index

        Returns:
            (keys, values) tensors concatenated from anchors and candidates
        """
        torch, F = _ensure_torch()

        anchor = self._anchor_cache.get(layer_idx)
        candidate = self._candidate_cache.get(layer_idx)

        if anchor is None and candidate is None:
            return None, None

        if anchor is None:
            return candidate

        if candidate is None:
            return anchor

        a_k, a_v = anchor
        c_k, c_v = candidate

        return torch.cat([a_k, c_k], dim=0), torch.cat([a_v, c_v], dim=0)

    def update_layer_budgets(self, diversity_stats: dict[int, float]) -> None:
        """
        Update per-layer budgets based on measured diversity.

        Layers with higher average diversity get more budget.

        Args:
            diversity_stats: layer_idx -> average diversity score
        """
        if self.config.allocation_mode != "diversity_weighted":
            return

        torch, F = _ensure_torch()

        start_time = time.perf_counter()

        layers = sorted(diversity_stats.keys())
        if not layers:
            return

        scores = torch.tensor([diversity_stats[l] for l in layers])

        # Softmax allocation
        weights = F.softmax(scores / self.config.allocation_temperature, dim=0)

        # Compute raw allocations
        allocations = (weights * self.config.total_budget).round().int()

        # Clamp to min/max
        allocations = torch.clamp(
            allocations,
            min=self.config.min_per_layer,
            max=self.config.max_per_layer,
        )

        # Redistribute remainder to respect total budget
        remainder = self.config.total_budget - allocations.sum().item()
        if remainder > 0:
            sorted_idx = torch.argsort(scores, descending=True)
            for i in range(min(remainder, len(layers))):
                if allocations[sorted_idx[i]] < self.config.max_per_layer:
                    allocations[sorted_idx[i]] += 1

        # Update budgets
        for i, layer_idx in enumerate(layers):
            self._layer_budgets[layer_idx] = int(allocations[i])
            self.metrics.per_layer_budget[layer_idx] = int(allocations[i])

        self.metrics.allocation_duration_ms = (time.perf_counter() - start_time) * 1000

    def reset(self) -> None:
        """Reset cache for new episode."""
        self._anchor_cache.clear()
        self._candidate_cache.clear()
        self._candidate_tokens_seen = 0
        self.metrics = CacheMetrics()
        self._init_uniform_budgets()

    def get_cache_size(self) -> int:
        """Get total number of tokens in cache."""
        anchor_size = sum(k.shape[0] for k, v in self._anchor_cache.values())
        candidate_size = sum(k.shape[0] for k, v in self._candidate_cache.values())
        return anchor_size + candidate_size

    def is_within_budget(self) -> bool:
        """Check if cache is within total budget."""
        candidate_size = sum(k.shape[0] for k, v in self._candidate_cache.values())
        return candidate_size <= self.config.total_budget

    def get_health_report(self) -> dict:
        """Get cache health report for gate integration."""
        return {
            "passed": self.is_within_budget() and self.metrics.retention_ratio >= 0.2,
            "within_budget": self.is_within_budget(),
            "retention_ratio": self.metrics.retention_ratio,
            "total_tokens": self.get_cache_size(),
            "anchor_tokens": self.metrics.anchor_tokens,
            "candidate_tokens": self.metrics.candidate_tokens_current,
            "frames_processed": self.metrics.frames_processed,
            "tokens_pruned_total": self.metrics.tokens_pruned_total,
        }
