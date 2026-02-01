# InfiniteVGGT Streaming Cache Specification

**Version:** 1.1.0
**Date:** 2026-01-11
**Status:** IMPLEMENTED
**Inspired by:** arXiv:2601.02281 (InfiniteVGGT)

---

## 1. Goals

1. **Bounded memory**: Cap KV cache size to `B_total` tokens regardless of episode length
2. **Long-horizon stability**: Maintain consistent predictions across 1000+ frames
3. **Training-free**: No model retraining; works with existing GameWorld weights
4. **FlashAttention compatible**: No attention weight access required
5. **Deterministic pruning**: Same inputs → same cache state (reproducible)

## Non-Goals

- Modifying transformer architecture (attention patterns, layer structure)
- Adding trainable parameters for cache management
- Real-time latency optimization (batched inference is acceptable)
- Multi-GPU cache sharding

---

## 2. Terminology and Definitions

| Term | Definition |
|------|------------|
| **Token** | A single KV pair in the transformer cache; corresponds to one point in `PointCloud.points` with xyz + RGB + DINO features (774-dim) |
| **Anchor** | KV tokens from the **first frame/segment** of an episode; kept immutable for the entire episode to stabilize long-horizon geometry |
| **Candidate** | KV tokens from frames 1..t that are eligible for pruning |
| **Cache Budget** | `B_total` - maximum number of tokens across all layers; anchors count toward budget |
| **Diversity Score** | `s_div(k_i) = -cos(mu, k_i)` where `mu` is the mean normalized key vector over candidates |
| **Per-Layer Budget** | `B_l` - cache capacity for layer `l`, dynamically allocated based on measured diversity |

### Anchor Definition (Critical)

**Anchors are NOT semantic markers** (spawn points, goals). Anchors are:

> The complete KV cache state from the first observation (frame 0) of an episode.

This follows the InfiniteVGGT design where the first frame provides a stable geometric reference that all subsequent predictions are grounded to.

**Optional semantic anchors**: Points with markers in `{SPAWN_PLAYER, GOAL, TRIGGER_*}` may be additionally pinned, but they do not replace the first-frame anchors.

---

## 3. Architecture

### 3.1 Integration Point

**Target Module:** `kernel/src/cyntra/playtest/world_model/model.py`

The `_GameWorldModule` class contains a 6-layer, 8-head TransformerEncoder:

```python
# model.py:298-305
encoder_layer = nn.TransformerEncoderLayer(
    d_model=cfg.hidden_dim,  # 512
    nhead=cfg.num_heads,     # 8
    dim_feedforward=cfg.hidden_dim * 4,
    dropout=cfg.dropout,
    batch_first=True,
)
self.transformer = nn.TransformerEncoder(encoder_layer, num_layers=cfg.num_layers)  # 6
```

**PROPOSED** location for cache wrapper:

```
kernel/src/cyntra/playtest/world_model/
├── model.py          # Existing GameWorld
├── cache.py          # PROPOSED: RollingKVCache
├── pruning.py        # PROPOSED: KeySimilarityPruner
└── point_flow.py     # Existing PointCloud, ActionFlow
```

### 3.2 Data Flow

```
Godot Frame Stream
        │
        ▼
PointCloud.from_rgbd(frame)
        │
        ▼
┌───────────────────────────────────┐
│        RollingKVCache             │
│  ┌─────────────┬────────────────┐ │
│  │   Anchors   │   Candidates   │ │
│  │  (frame 0)  │  (frames 1..t) │ │
│  │  immutable  │   prunable     │ │
│  └─────────────┴────────────────┘ │
│                │                  │
│                ▼                  │
│   KeySimilarityPruner             │
│   s_div = -cos(mu, k_i)           │
│   keep top-K by diversity         │
│                │                  │
│                ▼                  │
│   AdaptiveCacheBudget             │
│   B_l = softmax(div_l/tau)*B_total│
└───────────────────────────────────┘
        │
        ▼
GameWorld.transformer.forward()
        │
        ▼
ActionFlow prediction (horizon=16)
```

---

## 4. Algorithms

### 4.1 Rolling KV Cache Structure

```python
@dataclass
class RollingKVCache:
    """Rolling KV cache with immutable anchors and prunable candidates."""

    # Per-layer caches: layer_idx -> (K, V) tensors
    anchor_cache: dict[int, tuple[Tensor, Tensor]]   # Immutable first-frame
    candidate_cache: dict[int, tuple[Tensor, Tensor]]  # Prunable frames 1..t

    # Budget configuration
    config: CacheConfig

    # Telemetry
    metrics: CacheMetrics

    def append_frame(self, layer_idx: int, keys: Tensor, values: Tensor, is_first: bool) -> None:
        """Append new frame's KV pairs to cache."""
        if is_first:
            self.anchor_cache[layer_idx] = (keys.clone(), values.clone())
        else:
            existing_k, existing_v = self.candidate_cache.get(layer_idx, (None, None))
            if existing_k is None:
                self.candidate_cache[layer_idx] = (keys.clone(), values.clone())
            else:
                self.candidate_cache[layer_idx] = (
                    torch.cat([existing_k, keys], dim=0),
                    torch.cat([existing_v, values], dim=0),
                )
            self._maybe_prune(layer_idx)

    def get_full_cache(self, layer_idx: int) -> tuple[Tensor, Tensor]:
        """Return concatenated anchor + candidate cache for attention."""
        a_k, a_v = self.anchor_cache.get(layer_idx, (None, None))
        c_k, c_v = self.candidate_cache.get(layer_idx, (None, None))

        if a_k is None:
            return c_k, c_v
        if c_k is None:
            return a_k, a_v
        return torch.cat([a_k, c_k], dim=0), torch.cat([a_v, c_v], dim=0)
```

### 4.2 Pruning Criterion: Key Diversity vs Mean

This is the core InfiniteVGGT algorithm (attention-agnostic, training-free):

```python
def prune_candidate_keys(
    K: Tensor,  # [N, d] candidate keys
    V: Tensor,  # [N, d_v] candidate values
    keep_k: int,
    temperature: float = 1.0,
) -> tuple[Tensor, Tensor, Tensor]:
    """
    Prune candidates keeping most diverse tokens.

    Diversity = negative cosine similarity to mean key.
    Higher diversity → more informative → keep.
    """
    # L2 normalize keys
    K_norm = F.normalize(K, dim=-1)  # [N, d]

    # Compute mean key
    mu = K_norm.mean(dim=0, keepdim=True)  # [1, d]

    # Diversity score: higher = more different from mean
    # s_div = -cos(mu, k_i) = -(mu @ k_i)
    scores = -torch.mm(K_norm, mu.T).squeeze(-1)  # [N]

    # Temperature scaling (optional)
    scores = scores / temperature

    # Keep top-k most diverse
    _, idx = torch.topk(scores, k=min(keep_k, len(scores)))

    return K[idx], V[idx], scores[idx]
```

### 4.3 Layer-Wise Budget Allocation

Allocate more cache to layers with higher diversity (more informative):

```python
def allocate_layer_budgets(
    diversity_stats: dict[int, float],  # layer_idx -> avg diversity score
    B_total: int,
    min_per_layer: int,
    max_per_layer: int,
    temperature: float = 1.0,
) -> dict[int, int]:
    """
    Allocate per-layer budgets based on measured diversity.

    Layers with higher average diversity get more budget.
    """
    layers = sorted(diversity_stats.keys())
    scores = torch.tensor([diversity_stats[l] for l in layers])

    # Softmax allocation
    weights = F.softmax(scores / temperature, dim=0)

    # Compute raw allocations
    allocations = (weights * B_total).round().int()

    # Clamp to min/max
    allocations = torch.clamp(allocations, min=min_per_layer, max=max_per_layer)

    # Redistribute remainder to respect B_total
    remainder = B_total - allocations.sum().item()
    if remainder > 0:
        # Give to layers with highest diversity
        sorted_idx = torch.argsort(scores, descending=True)
        for i in range(min(remainder, len(layers))):
            if allocations[sorted_idx[i]] < max_per_layer:
                allocations[sorted_idx[i]] += 1

    return {l: int(allocations[i]) for i, l in enumerate(layers)}
```

---

## 5. Configuration Surface

### 5.1 YAML Config

Add to `.cyntra/config.yaml`:

```yaml
streaming_cache:
  enabled: true

  # Total budget across all layers (excluding anchors)
  total_budget: 4096

  # Anchor policy
  anchor_policy:
    source: "first_frame"  # first_frame | semantic_markers | both
    max_anchor_tokens: 1024
    semantic_classes:  # Only used if source includes semantic_markers
      - SPAWN_PLAYER
      - GOAL
      - TRIGGER_*

  # Pruning configuration
  pruning:
    temperature: 1.0       # Diversity score temperature
    frequency: 10          # Prune every N frames
    min_retention: 0.3     # Keep at least 30% of candidates

  # Per-layer budget allocation
  layer_allocation:
    mode: "diversity_weighted"  # uniform | diversity_weighted
    temperature: 0.5            # Softmax temperature for allocation
    min_per_layer: 256
    max_per_layer: 1024

  # Telemetry
  telemetry:
    enabled: true
    log_interval: 100      # Log metrics every N frames
    include_diversity_histogram: false  # Expensive, for debugging
```

### 5.2 Python Config Dataclass

```python
@dataclass
class CacheConfig:
    """Configuration for RollingKVCache."""

    # Budget
    total_budget: int = 4096
    max_anchor_tokens: int = 1024

    # Anchor policy
    anchor_source: str = "first_frame"  # first_frame | semantic_markers | both
    semantic_anchor_classes: list[str] = field(default_factory=lambda: ["SPAWN_PLAYER", "GOAL"])

    # Pruning
    prune_temperature: float = 1.0
    prune_frequency: int = 10
    min_retention_ratio: float = 0.3

    # Layer allocation
    allocation_mode: str = "diversity_weighted"
    allocation_temperature: float = 0.5
    min_per_layer: int = 256
    max_per_layer: int = 1024

    # Telemetry
    telemetry_enabled: bool = True
    telemetry_log_interval: int = 100
```

---

## 6. Telemetry

### 6.1 Metrics Collected

```python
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

    # Per-layer
    per_layer_budget: dict[int, int] = field(default_factory=dict)
    per_layer_diversity: dict[int, float] = field(default_factory=dict)
    per_layer_pruned: dict[int, int] = field(default_factory=dict)

    # Timing
    prune_duration_ms: float = 0.0
    allocation_duration_ms: float = 0.0
```

### 6.2 Storage

Telemetry is appended to episode telemetry:

**File:** `<workcell>/telemetry.jsonl`

```json
{"type": "cache_metrics", "frame": 100, "anchor_tokens": 512, "candidate_tokens": 2048, "retention_ratio": 0.65, "per_layer_diversity": {"0": 0.42, "1": 0.38, ...}}
```

### 6.3 Gate Integration

Add cache health to `fab-playability` gate:

```python
# In playability_gate.py
def _check_cache_health(metrics: CacheMetrics) -> dict:
    return {
        "passed": metrics.retention_ratio >= 0.2 and metrics.candidate_tokens_current <= config.total_budget,
        "retention_ratio": metrics.retention_ratio,
        "memory_bound_respected": metrics.candidate_tokens_current <= config.total_budget,
    }
```

---

## 7. Tests and Gates

### 7.1 Determinism Test

```python
def test_cache_determinism():
    """Same inputs must produce same cache state."""
    cache1 = RollingKVCache(config)
    cache2 = RollingKVCache(config)

    frames = load_test_frames()  # Fixed test data

    for i, frame in enumerate(frames):
        keys, values = encode_frame(frame)
        cache1.append_frame(0, keys, values, is_first=(i == 0))
        cache2.append_frame(0, keys, values, is_first=(i == 0))

    k1, v1 = cache1.get_full_cache(0)
    k2, v2 = cache2.get_full_cache(0)

    assert torch.allclose(k1, k2)
    assert torch.allclose(v1, v2)
```

### 7.2 Memory Bound Test

```python
def test_memory_bound():
    """Cache must never exceed budget."""
    config = CacheConfig(total_budget=1000)
    cache = RollingKVCache(config)

    for i in range(500):  # Many frames
        keys = torch.randn(100, 512)  # 100 tokens per frame
        values = torch.randn(100, 512)
        cache.append_frame(0, keys, values, is_first=(i == 0))

        k, v = cache.get_full_cache(0)
        assert k.shape[0] <= config.total_budget + config.max_anchor_tokens
```

### 7.3 Long-Horizon Stability Test

```python
def test_long_horizon_stability():
    """Predictions must remain stable over 1000+ frames."""
    model = GameWorld(GameWorldConfig())
    cache = RollingKVCache(CacheConfig())

    # Generate long episode
    frames = generate_episode(n_frames=1500)

    # Measure prediction drift
    baseline_prediction = None
    drift_scores = []

    for i, (scene, action) in enumerate(frames):
        prediction = model.predict_with_cache(scene, action, cache)

        if i == 0:
            baseline_prediction = prediction
        else:
            drift = np.mean(np.abs(prediction - baseline_prediction))
            drift_scores.append(drift)

    # Drift should not explode
    assert max(drift_scores[-100:]) < 2.0 * np.mean(drift_scores[:100])
```

---

## 8. Migration Plan

### PR-1: RollingKVCache Foundation (~300 lines)

**Files:**
- `kernel/src/cyntra/playtest/world_model/cache.py` (new)
- `kernel/src/cyntra/playtest/world_model/__init__.py` (export)

**Changes:**
- Implement `RollingKVCache` dataclass with anchor/candidate separation
- Implement `append_frame()` and `get_full_cache()` methods
- Add `CacheConfig` and `CacheMetrics` dataclasses
- Unit tests for append/get operations

### PR-2: Key Similarity Pruner (~200 lines)

**Files:**
- `kernel/src/cyntra/playtest/world_model/pruning.py` (new)

**Changes:**
- Implement `prune_candidate_keys()` with diversity scoring
- Implement `allocate_layer_budgets()` with softmax allocation
- Wire pruning into `RollingKVCache._maybe_prune()`
- Unit tests for pruning correctness

### PR-3: GameWorld Integration (~150 lines)

**Files:**
- `kernel/src/cyntra/playtest/world_model/model.py` (modify)
- `kernel/src/cyntra/fab/playability_gate.py` (modify)

**Changes:**
- Add `RollingKVCache` to `GameWorld.__init__()`
- Modify `_GameWorldModule.forward()` to use cache
- Add `reset_cache()` method for episode boundaries
- Wire telemetry to playability gate

### PR-4: Configuration and Telemetry (~100 lines)

**Files:**
- `kernel/src/cyntra/kernel/config.py` (modify)
- `.cyntra/config.yaml` (schema update)
- `kernel/schemas/cyntra/cache-config.schema.json` (new)

**Changes:**
- Add `streaming_cache` to kernel config
- Add cache metrics to EpisodeTrace
- Add cache health to playability gate checks

### PR-5: Determinism and Integration Tests (~200 lines)

**Files:**
- `kernel/tests/playtest/test_streaming_cache.py` (new)
- `kernel/tests/integration/test_cache_determinism.py` (new)

**Changes:**
- Full determinism test suite
- Memory bound tests
- Long-horizon stability tests
- Integration test with playability gate

---

## 9. Evidence Block

**Implementation Date:** 2026-01-11

### Implemented Components

| Component | Location | Status |
|-----------|----------|--------|
| **RollingKVCache** | `kernel/src/cyntra/playtest/world_model/cache.py` | ✅ Implemented |
| **CacheConfig** | `kernel/src/cyntra/playtest/world_model/cache.py` | ✅ Implemented |
| **CacheMetrics** | `kernel/src/cyntra/playtest/world_model/cache.py` | ✅ Implemented |
| **KeySimilarityPruner** | `kernel/src/cyntra/playtest/world_model/pruning.py` | ✅ Implemented |
| **allocate_layer_budgets** | `kernel/src/cyntra/playtest/world_model/pruning.py` | ✅ Implemented |
| **GameWorld cache integration** | `kernel/src/cyntra/playtest/world_model/model.py` | ✅ Implemented |
| **Unit tests** | `kernel/tests/playtest/test_streaming_cache.py` | ✅ Implemented |

### Key Features Implemented

- **Anchor/Candidate separation**: First frame becomes immutable anchors, subsequent frames are prunable candidates
- **Diversity-based pruning**: Uses negative cosine similarity to mean key vector (`s_div = -cos(mu, k_i)`)
- **Layer-wise budget allocation**: Softmax-weighted distribution based on measured diversity
- **Telemetry**: CacheMetrics tracks tokens, retention ratio, prune timing, per-layer stats
- **Health reporting**: `get_health_report()` for gate integration
- **Determinism**: Same inputs produce same cache state

### GameWorld API

```python
# Enable cache for long-horizon inference
model = GameWorld(config)
model.enable_cache(CacheConfig(total_budget=4096))

# Predict with cache
for frame in episode:
    flow = model.predict_with_cache(scene_points, action_flows)

# Check cache health
health = model.get_cache_health()
# {"passed": True, "within_budget": True, "retention_ratio": 0.65, ...}

# Reset for new episode
model.reset_cache()
```

### Files Modified

- `kernel/src/cyntra/playtest/world_model/cache.py` (new, ~350 lines)
- `kernel/src/cyntra/playtest/world_model/pruning.py` (new, ~200 lines)
- `kernel/src/cyntra/playtest/world_model/model.py` (added cache methods)
- `kernel/src/cyntra/playtest/world_model/__init__.py` (exports)
- `kernel/tests/playtest/test_streaming_cache.py` (new, ~350 lines)

---

## 10. Open Questions

1. **Anchor token count**: Is 1024 anchors sufficient for complex environments?
2. **Semantic anchors**: Should we pin markers in addition to first-frame tokens?
3. **Per-head budgets**: Should allocation be per-layer or per-head?
4. **Warm start**: How to handle episode resets without full cache clear?
5. **Multi-GPU**: How to shard cache for distributed inference?
