"""
Tests for streaming KV-cache implementation.

Tests cover:
- RollingKVCache: append, get, prune, reset operations
- KeySimilarityPruner: diversity scoring and pruning
- Layer budget allocation
- Determinism guarantees
- Memory bounds
"""

import pytest

# Skip if torch not available
torch = pytest.importorskip("torch")


class TestCacheConfig:
    """Tests for CacheConfig dataclass."""

    def test_default_config(self):
        """Default config should have sensible values."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig

        config = CacheConfig()

        assert config.total_budget == 4096
        assert config.max_anchor_tokens == 1024
        assert config.anchor_source == "first_frame"
        assert config.prune_temperature == 1.0
        assert config.min_retention_ratio == 0.3
        assert config.allocation_mode == "diversity_weighted"

    def test_custom_config(self):
        """Custom config values should be respected."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig

        config = CacheConfig(
            total_budget=2048,
            max_anchor_tokens=512,
            prune_frequency=5,
        )

        assert config.total_budget == 2048
        assert config.max_anchor_tokens == 512
        assert config.prune_frequency == 5


class TestCacheMetrics:
    """Tests for CacheMetrics dataclass."""

    def test_default_metrics(self):
        """Default metrics should be zero/empty."""
        from cyntra.eval.playtest.world_model.cache import CacheMetrics

        metrics = CacheMetrics()

        assert metrics.total_tokens_seen == 0
        assert metrics.anchor_tokens == 0
        assert metrics.candidate_tokens_current == 0
        assert metrics.retention_ratio == 1.0

    def test_to_dict(self):
        """Metrics should serialize to dict."""
        from cyntra.eval.playtest.world_model.cache import CacheMetrics

        metrics = CacheMetrics(
            total_tokens_seen=1000,
            anchor_tokens=256,
            candidate_tokens_current=500,
        )

        d = metrics.to_dict()

        assert d["total_tokens_seen"] == 1000
        assert d["anchor_tokens"] == 256
        assert d["candidate_tokens_current"] == 500


class TestRollingKVCache:
    """Tests for RollingKVCache."""

    def test_init(self):
        """Cache should initialize with correct structure."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(total_budget=1000)
        cache = RollingKVCache(config, num_layers=6)

        assert cache.config == config
        assert cache.num_layers == 6
        assert len(cache._anchor_cache) == 0
        assert len(cache._candidate_cache) == 0

    def test_append_first_frame(self):
        """First frame should become anchors."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(total_budget=1000, max_anchor_tokens=512)
        cache = RollingKVCache(config, num_layers=2)

        keys = torch.randn(100, 64)
        values = torch.randn(100, 64)

        cache.append(layer_idx=0, keys=keys, values=values, is_first_frame=True)

        assert 0 in cache._anchor_cache
        assert cache.metrics.anchor_tokens == 100
        assert cache.metrics.total_tokens_seen == 100

    def test_append_subsequent_frames(self):
        """Subsequent frames should become candidates."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(total_budget=1000, prune_frequency=0)  # Disable auto-prune
        cache = RollingKVCache(config, num_layers=2)

        # First frame
        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=True)

        # Second frame
        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=False)

        assert 0 in cache._candidate_cache
        k, v = cache._candidate_cache[0]
        assert k.shape[0] == 50

    def test_get_kv(self):
        """get_kv should return concatenated anchors + candidates."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(total_budget=1000, prune_frequency=0)
        cache = RollingKVCache(config, num_layers=2)

        # Add anchor
        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=True)

        # Add candidate
        cache.append(0, torch.randn(30, 64), torch.randn(30, 64), is_first_frame=False)

        k, v = cache.get_kv(0)

        assert k.shape[0] == 80  # 50 anchors + 30 candidates
        assert v.shape[0] == 80

    def test_get_kv_empty_layer(self):
        """get_kv should return None for empty layer."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig()
        cache = RollingKVCache(config, num_layers=2)

        k, v = cache.get_kv(0)

        assert k is None
        assert v is None

    def test_reset(self):
        """reset should clear all caches."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig()
        cache = RollingKVCache(config, num_layers=2)

        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=True)
        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=False)

        cache.reset()

        assert len(cache._anchor_cache) == 0
        assert len(cache._candidate_cache) == 0
        assert cache.metrics.total_tokens_seen == 0

    def test_cache_size(self):
        """get_cache_size should return total tokens."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(prune_frequency=0)
        cache = RollingKVCache(config, num_layers=2)

        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=True)
        cache.append(0, torch.randn(30, 64), torch.randn(30, 64), is_first_frame=False)

        assert cache.get_cache_size() == 80

    def test_health_report(self):
        """get_health_report should return status dict."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(total_budget=1000)
        cache = RollingKVCache(config, num_layers=2)

        cache.append(0, torch.randn(50, 64), torch.randn(50, 64), is_first_frame=True)

        report = cache.get_health_report()

        assert "passed" in report
        assert "within_budget" in report
        assert "retention_ratio" in report
        assert report["within_budget"] is True


class TestKeySimilarityPruner:
    """Tests for KeySimilarityPruner."""

    def test_compute_diversity_scores(self):
        """Diversity scores should be computed correctly."""
        from cyntra.eval.playtest.world_model.pruning import KeySimilarityPruner

        pruner = KeySimilarityPruner(temperature=1.0)

        # Create keys where most are similar (pointing same direction)
        # and one is very different (pointing opposite direction)
        torch.manual_seed(42)
        base_direction = torch.randn(64)
        base_direction = base_direction / base_direction.norm()

        keys = torch.zeros(10, 64)
        # Keys 1-9: small perturbations around base direction
        for i in range(1, 10):
            noise = torch.randn(64) * 0.1
            keys[i] = base_direction + noise
        # Key 0: opposite direction (very different from the cluster)
        keys[0] = -base_direction * 2

        scores = pruner.compute_diversity_scores(keys)

        assert scores.shape[0] == 10
        # The outlier key (opposite direction) should have higher diversity
        # than the average of the similar keys
        assert scores[0] > scores[1:].mean()

    def test_prune_under_budget(self):
        """Pruning under budget should return all tokens."""
        from cyntra.eval.playtest.world_model.pruning import KeySimilarityPruner

        pruner = KeySimilarityPruner()

        keys = torch.randn(50, 64)
        values = torch.randn(50, 64)

        k_pruned, v_pruned, scores = pruner.prune(keys, values, keep_k=100)

        assert k_pruned.shape[0] == 50
        assert v_pruned.shape[0] == 50

    def test_prune_over_budget(self):
        """Pruning over budget should reduce to keep_k."""
        from cyntra.eval.playtest.world_model.pruning import KeySimilarityPruner

        pruner = KeySimilarityPruner()

        keys = torch.randn(100, 64)
        values = torch.randn(100, 64)

        k_pruned, v_pruned, scores = pruner.prune(keys, values, keep_k=50)

        assert k_pruned.shape[0] == 50
        assert v_pruned.shape[0] == 50
        assert scores.shape[0] == 50

    def test_prune_with_result(self):
        """prune_with_result should return PruneResult."""
        from cyntra.eval.playtest.world_model.pruning import KeySimilarityPruner

        pruner = KeySimilarityPruner()

        keys = torch.randn(100, 64)
        values = torch.randn(100, 64)

        result = pruner.prune_with_result(keys, values, keep_k=50)

        assert result.keys.shape[0] == 50
        assert result.tokens_pruned == 50
        assert result.mean_diversity != 0


class TestLayerBudgetAllocation:
    """Tests for layer budget allocation."""

    def test_uniform_allocation(self):
        """Uniform diversity should give equal budgets."""
        from cyntra.eval.playtest.world_model.pruning import allocate_layer_budgets

        # All layers have same diversity
        diversity_stats = {0: 0.5, 1: 0.5, 2: 0.5, 3: 0.5}

        budgets = allocate_layer_budgets(
            diversity_stats,
            total_budget=1000,
            min_per_layer=100,
            max_per_layer=500,
        )

        assert len(budgets) == 4
        # Should be roughly equal (within rounding)
        budget_values = list(budgets.values())
        assert max(budget_values) - min(budget_values) <= 1

    def test_weighted_allocation(self):
        """Higher diversity should get more budget."""
        from cyntra.eval.playtest.world_model.pruning import allocate_layer_budgets

        # Layer 0 has much higher diversity
        diversity_stats = {0: 1.0, 1: 0.1, 2: 0.1, 3: 0.1}

        budgets = allocate_layer_budgets(
            diversity_stats,
            total_budget=1000,
            min_per_layer=100,
            max_per_layer=500,
            temperature=0.5,
        )

        # Layer 0 should have highest budget
        assert budgets[0] >= budgets[1]
        assert budgets[0] >= budgets[2]
        assert budgets[0] >= budgets[3]

    def test_respects_min_max(self):
        """Allocation should respect min/max constraints."""
        from cyntra.eval.playtest.world_model.pruning import allocate_layer_budgets

        diversity_stats = {0: 10.0, 1: 0.01}  # Very extreme

        budgets = allocate_layer_budgets(
            diversity_stats,
            total_budget=1000,
            min_per_layer=200,
            max_per_layer=600,
        )

        assert budgets[0] <= 600
        assert budgets[1] >= 200


class TestDeterminism:
    """Tests for deterministic behavior."""

    def test_cache_determinism(self):
        """Same inputs should produce same cache state."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(total_budget=500, prune_frequency=5)

        # Create two caches with same inputs
        torch.manual_seed(42)
        keys1 = [torch.randn(100, 64) for _ in range(10)]
        values1 = [torch.randn(100, 64) for _ in range(10)]

        torch.manual_seed(42)
        keys2 = [torch.randn(100, 64) for _ in range(10)]
        values2 = [torch.randn(100, 64) for _ in range(10)]

        cache1 = RollingKVCache(config, num_layers=1)
        cache2 = RollingKVCache(config, num_layers=1)

        for i in range(10):
            cache1.append(0, keys1[i], values1[i], is_first_frame=(i == 0))
            cache2.append(0, keys2[i], values2[i], is_first_frame=(i == 0))

        k1, v1 = cache1.get_kv(0)
        k2, v2 = cache2.get_kv(0)

        assert torch.allclose(k1, k2)
        assert torch.allclose(v1, v2)

    def test_pruner_determinism(self):
        """Same inputs should produce same pruning results."""
        from cyntra.eval.playtest.world_model.pruning import KeySimilarityPruner

        pruner = KeySimilarityPruner()

        torch.manual_seed(42)
        keys = torch.randn(100, 64)
        values = torch.randn(100, 64)

        k1, v1, s1 = pruner.prune(keys, values, keep_k=50)
        k2, v2, s2 = pruner.prune(keys, values, keep_k=50)

        assert torch.allclose(k1, k2)
        assert torch.allclose(v1, v2)
        assert torch.allclose(s1, s2)


class TestMemoryBounds:
    """Tests for memory bounds enforcement."""

    def test_never_exceeds_budget(self):
        """Cache should never exceed total budget."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(
            total_budget=500,
            max_anchor_tokens=100,
            prune_frequency=1,  # Prune every frame
            min_retention_ratio=0.1,
        )
        cache = RollingKVCache(config, num_layers=1)

        # Add many frames
        for i in range(100):
            keys = torch.randn(50, 64)
            values = torch.randn(50, 64)
            cache.append(0, keys, values, is_first_frame=(i == 0))

            # Check bounds after each append
            assert cache.is_within_budget(), f"Exceeded budget at frame {i}"

    def test_anchor_limit_enforced(self):
        """Anchor tokens should be limited."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig, RollingKVCache

        config = CacheConfig(max_anchor_tokens=100)
        cache = RollingKVCache(config, num_layers=1)

        # Try to add more than max anchors
        keys = torch.randn(500, 64)
        values = torch.randn(500, 64)
        cache.append(0, keys, values, is_first_frame=True)

        assert cache.metrics.anchor_tokens <= 100


class TestIntegration:
    """Integration tests with GameWorld model."""

    def test_gameworld_cache_enable_disable(self):
        """GameWorld should support cache enable/disable."""
        from cyntra.eval.playtest.world_model.model import GameWorld, GameWorldConfig

        config = GameWorldConfig()
        model = GameWorld(config)

        # Initially disabled
        assert not model._cache_enabled

        # Enable
        model.enable_cache()
        assert model._cache_enabled
        assert model._cache is not None

        # Disable
        model.disable_cache()
        assert not model._cache_enabled
        assert model._cache is None

    def test_gameworld_cache_reset(self):
        """GameWorld cache reset should clear state."""
        from cyntra.eval.playtest.world_model.cache import CacheConfig
        from cyntra.eval.playtest.world_model.model import GameWorld, GameWorldConfig

        config = GameWorldConfig()
        model = GameWorld(config)

        cache_config = CacheConfig(total_budget=1000)
        model.enable_cache(cache_config)
        model._frame_idx = 100

        model.reset_cache()

        assert model._frame_idx == 0
        assert model._cache.metrics.total_tokens_seen == 0

    def test_gameworld_cache_health(self):
        """GameWorld should expose cache health."""
        from cyntra.eval.playtest.world_model.model import GameWorld, GameWorldConfig

        config = GameWorldConfig()
        model = GameWorld(config)

        # No cache
        assert model.get_cache_health() is None

        # With cache
        model.enable_cache()
        health = model.get_cache_health()

        assert health is not None
        assert "passed" in health
        assert "within_budget" in health
