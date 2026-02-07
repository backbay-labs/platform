"""
Key Similarity Pruning for Streaming KV-Cache.

Based on InfiniteVGGT (arXiv:2601.02281) algorithm:
- Diversity score: negative cosine similarity to mean key vector
- Higher diversity = more informative = keep
- Training-free, attention-agnostic, FlashAttention compatible

This module provides:
- KeySimilarityPruner: Prunes candidates keeping most diverse tokens
- allocate_layer_budgets: Distributes cache budget across layers by diversity
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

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
class PruneResult:
    """Result of a pruning operation."""

    keys: "torch.Tensor"  # Pruned keys
    values: "torch.Tensor"  # Pruned values
    diversity_scores: "torch.Tensor"  # Diversity scores of kept tokens
    tokens_pruned: int  # Number of tokens removed
    mean_diversity: float  # Mean diversity of kept tokens


class KeySimilarityPruner:
    """
    Prunes KV cache candidates based on key diversity.

    Diversity is measured as negative cosine similarity to the mean key vector.
    Tokens that are more different from the mean are considered more informative
    and are kept during pruning.

    This approach is:
    - Training-free: No learned parameters
    - Attention-agnostic: Doesn't require attention weights
    - FlashAttention compatible: Only uses key vectors
    - Deterministic: Same inputs produce same outputs

    Usage:
        pruner = KeySimilarityPruner(temperature=1.0)
        k_pruned, v_pruned, scores = pruner.prune(keys, values, keep_k=512)
    """

    def __init__(self, temperature: float = 1.0):
        """
        Initialize pruner.

        Args:
            temperature: Temperature for diversity score scaling.
                         Higher = more uniform selection, Lower = more greedy.
        """
        self.temperature = temperature

    def compute_diversity_scores(self, keys: "torch.Tensor") -> "torch.Tensor":
        """
        Compute diversity scores for all keys.

        Diversity = -cos(mean, key_i)
        Higher score = more different from mean = more informative

        Args:
            keys: Key tensor of shape (N, d)

        Returns:
            Diversity scores of shape (N,)
        """
        torch, F = _ensure_torch()

        # L2 normalize keys
        k_norm = F.normalize(keys, dim=-1)  # (N, d)

        # Compute mean key
        mu = k_norm.mean(dim=0, keepdim=True)  # (1, d)

        # Diversity score: higher = more different from mean
        # s_div = -cos(mu, k_i) = -(mu @ k_i^T)
        scores = -torch.mm(k_norm, mu.T).squeeze(-1)  # (N,)

        # Temperature scaling
        if self.temperature != 1.0:
            scores = scores / self.temperature

        return scores

    def prune(
        self,
        keys: "torch.Tensor",
        values: "torch.Tensor",
        keep_k: int,
    ) -> tuple["torch.Tensor", "torch.Tensor", "torch.Tensor"]:
        """
        Prune candidates keeping most diverse tokens.

        Args:
            keys: Key tensor of shape (N, d)
            values: Value tensor of shape (N, d_v)
            keep_k: Number of tokens to keep

        Returns:
            (pruned_keys, pruned_values, diversity_scores)
        """
        torch, F = _ensure_torch()

        n_tokens = keys.shape[0]

        # If already under budget, return as-is
        if n_tokens <= keep_k:
            scores = self.compute_diversity_scores(keys)
            return keys, values, scores

        # Compute diversity scores
        scores = self.compute_diversity_scores(keys)

        # Keep top-k most diverse
        _, indices = torch.topk(scores, k=keep_k, largest=True)

        # Sort indices to maintain relative order (optional, for determinism)
        indices = indices.sort().values

        return keys[indices], values[indices], scores[indices]

    def prune_with_result(
        self,
        keys: "torch.Tensor",
        values: "torch.Tensor",
        keep_k: int,
    ) -> PruneResult:
        """
        Prune with detailed result object.

        Args:
            keys: Key tensor of shape (N, d)
            values: Value tensor of shape (N, d_v)
            keep_k: Number of tokens to keep

        Returns:
            PruneResult with pruned tensors and metrics
        """
        original_count = keys.shape[0]
        k_pruned, v_pruned, scores = self.prune(keys, values, keep_k)

        return PruneResult(
            keys=k_pruned,
            values=v_pruned,
            diversity_scores=scores,
            tokens_pruned=original_count - k_pruned.shape[0],
            mean_diversity=float(scores.mean()),
        )


def allocate_layer_budgets(
    diversity_stats: dict[int, float],
    total_budget: int,
    min_per_layer: int = 256,
    max_per_layer: int = 1024,
    temperature: float = 0.5,
) -> dict[int, int]:
    """
    Allocate per-layer budgets based on measured diversity.

    Layers with higher average diversity get more budget because they
    contain more informative/varied representations.

    Args:
        diversity_stats: layer_idx -> average diversity score
        total_budget: Total cache budget across all layers
        min_per_layer: Minimum budget per layer
        max_per_layer: Maximum budget per layer
        temperature: Softmax temperature (lower = more extreme allocation)

    Returns:
        layer_idx -> allocated budget
    """
    torch, F = _ensure_torch()

    if not diversity_stats:
        return {}

    layers = sorted(diversity_stats.keys())
    num_layers = len(layers)

    # Convert to tensor
    scores = torch.tensor([diversity_stats[l] for l in layers], dtype=torch.float32)

    # Handle edge case: all zeros or all same
    if scores.std() < 1e-6:
        # Uniform allocation
        budget_per_layer = total_budget // num_layers
        budget_per_layer = max(min_per_layer, min(max_per_layer, budget_per_layer))
        return {l: budget_per_layer for l in layers}

    # Softmax allocation
    weights = F.softmax(scores / temperature, dim=0)

    # Compute raw allocations
    allocations = (weights * total_budget).round().int()

    # Clamp to min/max
    allocations = torch.clamp(allocations, min=min_per_layer, max=max_per_layer)

    # Calculate remainder
    total_allocated = allocations.sum().item()
    remainder = total_budget - total_allocated

    # Redistribute remainder
    if remainder > 0:
        # Give extra to layers with highest diversity (under max)
        sorted_idx = torch.argsort(scores, descending=True)
        for i in range(len(layers)):
            if remainder <= 0:
                break
            layer_i = sorted_idx[i].item()
            if allocations[layer_i] < max_per_layer:
                add = min(remainder, max_per_layer - allocations[layer_i].item())
                allocations[layer_i] += add
                remainder -= add
    elif remainder < 0:
        # Take from layers with lowest diversity (above min)
        sorted_idx = torch.argsort(scores, descending=False)
        for i in range(len(layers)):
            if remainder >= 0:
                break
            layer_i = sorted_idx[i].item()
            if allocations[layer_i] > min_per_layer:
                remove = min(-remainder, allocations[layer_i].item() - min_per_layer)
                allocations[layer_i] -= remove
                remainder += remove

    return {l: int(allocations[i]) for i, l in enumerate(layers)}


def compute_layer_diversity_stats(
    cache_keys: dict[int, "torch.Tensor"],
) -> dict[int, float]:
    """
    Compute diversity statistics for each layer's cached keys.

    Args:
        cache_keys: layer_idx -> key tensor of shape (N, d)

    Returns:
        layer_idx -> mean diversity score
    """
    pruner = KeySimilarityPruner(temperature=1.0)
    stats = {}

    for layer_idx, keys in cache_keys.items():
        if keys.shape[0] == 0:
            stats[layer_idx] = 0.0
            continue

        scores = pruner.compute_diversity_scores(keys)
        stats[layer_idx] = float(scores.mean())

    return stats
