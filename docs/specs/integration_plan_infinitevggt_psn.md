# Integration Plan: InfiniteVGGT + PSN

**Version:** 1.0.1
**Date:** 2026-01-11
**Status:** DRAFT RFC (Implementation verified)

---

## 1. Overview

This document describes how to integrate InfiniteVGGT streaming cache control and PSN programmatic skill networks into Cyntra's existing Beads → Workcells → Gates → Archive loop.

Both integrations are complementary:
- **InfiniteVGGT** enables long-horizon perception/world modeling with bounded memory
- **PSN** enables structured skill composition with trace-driven repair

When combined, they allow the playtest pipeline to capture rich InvocationTraces that include cache telemetry, enabling skill repair to reason about perception context failures.

---

## 2. Dependency Graph

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 0: REALITY VERIFICATION                     │
│                         (confirm as-is, add instrumentation)                │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 1: SCHEMAS + TRACES                          │
│                                                                              │
│   ┌──────────────────────┐              ┌──────────────────────┐            │
│   │  SkillSpec Schema    │              │  RollingKVCache      │            │
│   │  (psn-spec PR-1)     │              │  (vggt-spec PR-1)    │            │
│   └──────────────────────┘              └──────────────────────┘            │
│              │                                     │                         │
│              ▼                                     ▼                         │
│   ┌──────────────────────┐              ┌──────────────────────┐            │
│   │  InvocationTrace     │              │  KeySimilarityPruner │            │
│   │  (psn-spec PR-2)     │              │  (vggt-spec PR-2)    │            │
│   └──────────────────────┘              └──────────────────────┘            │
│              │                                     │                         │
│              └─────────────────┬───────────────────┘                         │
│                                │                                             │
│                                ▼                                             │
│                   ┌────────────────────────┐                                │
│                   │  Unified Telemetry     │                                │
│                   │  (traces + cache stats)│                                │
│                   └────────────────────────┘                                │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 2: MATURITY + PRUNING                        │
│                                                                              │
│   ┌──────────────────────┐              ┌──────────────────────┐            │
│   │  SkillMaturity       │              │  GameWorld Cache     │            │
│   │  + Routing           │              │  Integration         │            │
│   │  (psn-spec PR-3)     │              │  (vggt-spec PR-3)    │            │
│   └──────────────────────┘              └──────────────────────┘            │
│              │                                     │                         │
│              └─────────────────┬───────────────────┘                         │
│                                │                                             │
│                                ▼                                             │
│                   ┌────────────────────────┐                                │
│                   │  Maturity-Aware        │                                │
│                   │  Cache Budgeting       │                                │
│                   │  (cross-integration)   │                                │
│                   └────────────────────────┘                                │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 3: REPAIR + EVALUATION                       │
│                                                                              │
│   ┌──────────────────────┐              ┌──────────────────────┐            │
│   │  LocalizedRepair     │              │  AdaptiveCacheBudget │            │
│   │  + reflect.py        │              │  + Layer Allocation  │            │
│   │  (psn-spec PR-4)     │              │  (vggt-spec PR-4)    │            │
│   └──────────────────────┘              └──────────────────────┘            │
│              │                                     │                         │
│              ▼                                     ▼                         │
│   ┌──────────────────────┐              ┌──────────────────────┐            │
│   │  RefactorOperator    │              │  Long-Horizon Tests  │            │
│   │  + Rollback Gates    │              │  + Determinism Suite │            │
│   │  (psn-spec PR-5)     │              │  (vggt-spec PR-5)    │            │
│   └──────────────────────┘              └──────────────────────┘            │
│              │                                     │                         │
│              └─────────────────┬───────────────────┘                         │
│                                │                                             │
│                                ▼                                             │
│                   ┌────────────────────────┐                                │
│                   │  Cache-Aware Repair    │                                │
│                   │  (cross-integration)   │                                │
│                   └────────────────────────┘                                │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Phase Plan

### Phase 0: Reality Verification (1 PR, ~150 lines)

**Goal:** Confirm as-is state and add instrumentation for integration work.

**PR-0: Reality Check + Instrumentation**

```bash
# Proposed CLI command
cyntra inspect --modules

# Output:
Scheduler: kernel/src/cyntra/kernel/scheduler.py (Scheduler class, line 45)
Dispatcher: kernel/src/cyntra/kernel/dispatcher.py (Dispatcher class, line 82)
Verifier: kernel/src/cyntra/kernel/verifier.py (Verifier class, line 43)
Gates: test, typecheck, lint, fab-realism, fab-godot, fab-playability
Skills: 52 registered (development: 16, dynamics: 6, evolution: 4, fab: 11, search: 5, sleeptime: 10)
Playtest: NitroGen harness at kernel/src/cyntra/fab/playability_gate.py
GameWorld: 6 layers, 8 heads, hidden_dim=512 at kernel/src/cyntra/playtest/world_model/model.py
Memory: SQLite FTS5 at .cyntra/memory/cyntra-mem.db
Dynamics: Transition DB at .cyntra/dynamics/cyntra.db
Evolution: reflect.py is STUB, genome.py is IMPLEMENTED
```

**Files:**
- `kernel/src/cyntra/cli.py` (add `inspect` command)
- `kernel/src/cyntra/kernel/inspector.py` (new)

---

### Phase 1: Schemas + Traces (4 PRs)

**Goal:** Establish data contracts for both integrations.

#### PR-1A: SkillSpec Schema (~200 lines)
- Add `kernel/schemas/cyntra/skill-spec.schema.json`
- Add `kernel/src/cyntra/skills/spec.py`
- Extend one skill YAML as proof of concept

#### PR-1B: InvocationTrace Schema (~250 lines)
- Add `kernel/schemas/cyntra/invocation-trace.schema.json`
- Add `kernel/src/cyntra/skills/trace.py`
- Wire into workcell execution

#### PR-1C: RollingKVCache (~300 lines)
- Add `kernel/src/cyntra/playtest/world_model/cache.py`
- Add `CacheConfig` and `CacheMetrics`
- Unit tests for append/get/reset

#### PR-1D: KeySimilarityPruner (~200 lines)
- Add `kernel/src/cyntra/playtest/world_model/pruning.py`
- Implement diversity-based pruning
- Wire into cache

**Cross-Integration: Unified Telemetry**

After Phase 1, both systems can emit telemetry to the same format:

```json
// telemetry.jsonl entry
{
  "type": "unified_metrics",
  "frame": 150,
  "skill_trace": {
    "skill_id": "fab:playability-gate",
    "duration_ms": 4500
  },
  "cache_metrics": {
    "anchor_tokens": 512,
    "candidate_tokens": 2048,
    "retention_ratio": 0.65,
    "pruned_this_frame": 100
  }
}
```

---

### Phase 2: Maturity + Pruning (3 PRs)

**Goal:** Implement core algorithms for both systems.

#### PR-2A: SkillMaturity Tracking (~200 lines)
- Add `kernel/src/cyntra/skills/maturity.py`
- Add `kernel/src/cyntra/skills/registry.py`
- Update Verifier to update maturity on gate results
- Add maturity-based routing to Dispatcher

#### PR-2B: GameWorld Cache Integration (~150 lines)
- Modify `kernel/src/cyntra/playtest/world_model/model.py`
- Add cache to `_GameWorldModule`
- Wire to playability gate telemetry

#### PR-2C: Config + Telemetry (~100 lines)
- Add streaming_cache to `.cyntra/config.yaml`
- Add cache health to playability gate
- Add skill maturity to status display

**Cross-Integration: Maturity-Aware Cache Budgeting**

Skills with higher maturity get more cache budget when they're the active context:

```python
def get_cache_budget_for_skill(skill_id: str, base_budget: int) -> int:
    """Adjust cache budget based on skill maturity."""
    maturity = skill_registry.get_maturity(skill_id)

    # High-maturity skills can use more cache (more confident predictions)
    if maturity.V > 0.8:
        return int(base_budget * 1.5)
    elif maturity.V > 0.5:
        return base_budget
    else:
        # Low-maturity: use less cache, more pruning
        return int(base_budget * 0.7)
```

---

### Phase 3: Repair + Evaluation (4 PRs)

**Goal:** Complete repair loop and evaluation infrastructure.

#### PR-3A: LocalizedRepair (~300 lines)
- Add `kernel/src/cyntra/skills/repair.py`
- Replace `kernel/src/cyntra/evolve/reflect.py` stub
- Implement fault slice computation
- Wire to kernel failure handling

#### PR-3B: RefactorOperator + Gates (~350 lines)
- Add `kernel/src/cyntra/skills/refactor.py`
- Add `kernel/src/cyntra/gates/skill_gates.py`
- Implement rollback validation

#### PR-3C: AdaptiveCacheBudget (~150 lines)
- Add layer-wise budget allocation
- Add diversity tracking per layer
- Wire to cache config

#### PR-3D: Long-Horizon Test Suite (~200 lines)
- Add `kernel/tests/playtest/test_streaming_cache.py`
- Add `kernel/tests/integration/test_cache_determinism.py`
- Add stability tests for 1000+ frames

**Cross-Integration: Cache-Aware Repair**

When a skill fails, repair can reason about cache state:

```python
def generate_cache_aware_repair(trace: InvocationTrace) -> RepairProposal:
    """Generate repair considering cache context."""
    cache_metrics = trace.post_state.get("cache_metrics", {})

    # Check if failure correlates with cache pressure
    if cache_metrics.get("retention_ratio", 1.0) < 0.3:
        return RepairProposal(
            action="config_adjustment",
            recommendation="Increase cache budget or reduce horizon",
            config_patches=[{
                "path": "streaming_cache.total_budget",
                "old": 4096,
                "new": 8192,
            }],
        )

    # Otherwise, proceed with skill repair
    return generate_skill_repair(trace)
```

---

## 4. Integration into Beads → Workcells → Gates → Archive

### 4.1 Modified Execution Flow

```
Issue from Beads
       │
       ▼
┌─────────────────────────────────────┐
│    Scheduler (unchanged)            │
│    - Ready set computation          │
│    - Critical path                  │
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Dispatcher (modified)            │
│    - Maturity-based skill routing   │◄── PSN
│    - Cache budget per skill         │◄── VGGT × PSN
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Workcell Execution               │
│    ┌─────────────────────────────┐  │
│    │  Skill Invocation           │  │
│    │  - Pre-state capture        │◄─┼── PSN
│    │  - TraceRecorder active     │  │
│    └─────────────────────────────┘  │
│    ┌─────────────────────────────┐  │
│    │  Playtest (if fab)          │  │
│    │  - GameWorld + Cache        │◄─┼── VGGT
│    │  - Cache telemetry          │  │
│    └─────────────────────────────┘  │
│    ┌─────────────────────────────┐  │
│    │  Post-state capture         │◄─┼── PSN
│    │  - InvocationTrace complete │  │
│    └─────────────────────────────┘  │
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Verifier (modified)              │
│    - Gate execution                 │
│    - Skill maturity update          │◄── PSN
│    - Cache health check             │◄── VGGT
└──────────────────────┬──────────────┘
                       │
           ┌───────────┴───────────┐
           │                       │
       (passed)                (failed)
           │                       │
           ▼                       ▼
┌─────────────────┐    ┌─────────────────────┐
│  Archive        │    │  Repair Loop         │
│  - rollout.json │    │  - Fault slice       │◄── PSN
│  - traces       │    │  - Cache-aware fix   │◄── VGGT × PSN
│  - cache stats  │    │  - Rollback validate │◄── PSN
└─────────────────┘    └─────────────────────┘
```

### 4.2 Modified Data Flows

**Rollout Schema Extension:**

```json
{
  "schema_version": "cyntra.rollout.v2",  // Bumped version
  "rollout_id": "ro_wc_abc123",

  // Existing fields...

  // PSN extension
  "skill_traces": [
    {
      "trace_id": "tr_xyz789",
      "skill_id": "fab:playability-gate",
      "maturity_at_invocation": {"V": 0.72, "uncertainty": 0.08},
      "gate_passed": true
    }
  ],

  // VGGT extension
  "cache_summary": {
    "total_frames": 300,
    "final_retention_ratio": 0.68,
    "anchor_tokens": 512,
    "peak_candidate_tokens": 3500,
    "prune_events": 15
  }
}
```

---

## 5. Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| **GameWorld not trained** | Cache integration works but predictions are random | High | Start with frozen DINO features; validate cache logic independently of model quality |
| **NitroGen requires GPU** | Can't test playability gate locally | Medium | Mock mode exists; run cache tests with synthetic frames |
| **Skill maturity cold start** | All skills start at V=0.5, no differentiation | Medium | Bootstrap from historical run data; set informative priors |
| **Schema migration** | Existing rollouts incompatible | Low | Version schemas; write migration script for v1 → v2 |
| **Performance regression** | Trace recording adds latency | Medium | Profile trace recording; make it async if needed |
| **Over-pruning** | Cache too aggressive, predictions degrade | Medium | Conservative initial config (min_retention=0.3); add stability gate |

---

## 6. Open Questions

### InfiniteVGGT

1. **Multi-episode caching**: Should anchors persist across episodes or reset each time?
2. **Semantic anchors**: Should game markers (SPAWN, GOAL) be additional anchors beyond first-frame?
3. **Per-head vs per-layer**: Should budget allocation be per attention head or per layer?
4. **Warm start**: How to handle episode boundaries without full cache reset?

### PSN

1. **Predicate language**: How expressive should precondition predicates be? JSONPath? DSL?
2. **State granularity**: Full file contents or just metadata in pre/post snapshots?
3. **Cross-skill blame**: How to attribute failures when multiple skills collaborate?
4. **Refactor approval**: Who approves refactors of high-maturity skills?

### Cross-Integration

1. **Cache-skill correlation**: How to analyze whether cache state predicts skill success?
2. **Unified tuning**: Should maturity and cache budget be jointly optimized?
3. **Failure taxonomy**: How to classify failures as cache-related vs skill-related?

---

## 7. Success Criteria

### Phase 1 Complete
- [ ] SkillSpec schema validated against 5+ existing skills
- [ ] InvocationTrace emitted for all workcell executions
- [ ] RollingKVCache passes unit tests with synthetic data
- [ ] Pruner maintains diversity > 0.3 after 100 frames

### Phase 2 Complete
- [ ] Skill maturity updates correctly on gate pass/fail
- [ ] High-priority issues route to mature skills (V > 0.5)
- [ ] GameWorld uses cache with bounded memory
- [ ] Cache telemetry visible in playability gate output

### Phase 3 Complete
- [ ] reflect.py produces actionable repair proposals
- [ ] Refactor operator passes equivalence gate on test cases
- [ ] Long-horizon test passes (1000 frames, drift < 2x baseline)
- [ ] Cache-aware repair reduces retry count for memory-related failures

---

## 8. Timeline Recommendations

**Not providing time estimates** per project guidelines. Instead, here are ordering constraints:

1. **Phase 0 first**: Blocks all other work (need instrumentation to validate)
2. **PR-1A before PR-1B**: SkillSpec needed for InvocationTrace
3. **PR-1C before PR-1D**: Cache structure needed for pruner
4. **PR-2A before PR-3A**: Maturity tracking needed for repair routing
5. **PR-2B before PR-3C**: Basic cache needed before adaptive budgeting
6. **All Phase 2 before Phase 3**: Core systems needed for advanced features

Cross-integration PRs can be done after their dependencies from both tracks.

---

## 9. Appendix: File Manifest

### New Files (InfiniteVGGT)

```
kernel/src/cyntra/playtest/world_model/cache.py         # RollingKVCache
kernel/src/cyntra/playtest/world_model/pruning.py       # KeySimilarityPruner
kernel/schemas/cyntra/cache-config.schema.json          # Config schema
kernel/tests/playtest/test_streaming_cache.py           # Unit tests
kernel/tests/integration/test_cache_determinism.py      # Integration tests
```

### New Files (PSN)

```
kernel/src/cyntra/skills/spec.py                        # SkillSpec dataclass
kernel/src/cyntra/skills/trace.py                       # InvocationTrace, TraceRecorder
kernel/src/cyntra/skills/maturity.py                    # SkillMaturity
kernel/src/cyntra/skills/registry.py                    # SkillRegistry
kernel/src/cyntra/skills/repair.py                      # RepairOperator
kernel/src/cyntra/skills/refactor.py                    # RefactorOperator
kernel/src/cyntra/gates/skill_gates.py                  # Skill-specific gates
kernel/schemas/cyntra/skill-spec.schema.json            # SkillSpec schema
kernel/schemas/cyntra/invocation-trace.schema.json      # Trace schema
```

### Modified Files

```
kernel/src/cyntra/kernel/dispatcher.py                  # Maturity routing
kernel/src/cyntra/kernel/verifier.py                    # Maturity update, cache check
kernel/src/cyntra/kernel/config.py                      # streaming_cache config
kernel/src/cyntra/playtest/world_model/model.py         # Cache integration
kernel/src/cyntra/fab/playability_gate.py               # Cache telemetry
kernel/src/cyntra/evolve/reflect.py                     # Replace stub
kernel/src/cyntra/rollouts/builder.py                   # Add traces, cache summary
.cyntra/config.yaml                                      # New config sections
```

---

## 10. Evidence Block

**Verification Date:** 2026-01-11

### Cross-References

- `docs/specs/infinitevggt_streaming_cache_spec.md` (InfiniteVGGT details)
- `docs/specs/psn_skill_network_spec.md` (PSN details)
- `docs/specs/cyntra-autonomous-playtest-loop.md` (Playtest loop)
- `docs/architecture/cyntra_architecture_as_is.md` (Current state)

### Implementation Status Summary

| Track | Component | Status | Notes |
|-------|-----------|--------|-------|
| **Shared** | EpisodeTrace schema | ✅ Implemented | `kernel/schemas/playtest/episode_trace.schema.json` |
| **Shared** | EpisodeTrace v0 writer | ✅ Implemented | `playability_gate.py:524` |
| **Shared** | GameWorld model | ✅ Implemented | `playtest/world_model/model.py` |
| **Shared** | Membox scaffolding | ✅ Implemented | `memory/membox/` (7 files) |
| **VGGT** | RollingKVCache | ❌ Not implemented | Proposed: `world_model/cache.py` |
| **VGGT** | KeySimilarityPruner | ❌ Not implemented | Proposed: `world_model/pruning.py` |
| **VGGT** | AdaptiveCacheBudget | ❌ Not implemented | Proposed |
| **PSN** | SkillSpec extensions | ❌ Not implemented | No preconditions/postconditions in YAMLs |
| **PSN** | InvocationTrace schema | ❌ Not implemented | Proposed: `schemas/cyntra/` |
| **PSN** | SkillMaturity | ❌ Not implemented | Proposed: `skills/maturity.py` |
| **PSN** | SkillRegistry | ❌ Not implemented | Proposed: `skills/registry.py` |
| **PSN** | LocalizedRepair | ❌ Not implemented | `reflect.py` is stub |
| **PSN** | RefactorOperator | ❌ Not implemented | Proposed: `skills/refactor.py` |

### Existing Code Paths (verified)

| Path | Status | Notes |
|------|--------|-------|
| `kernel/src/cyntra/kernel/runner.py` | ✅ Exists | `_run_cycle()` |
| `kernel/src/cyntra/kernel/dispatcher.py` | ✅ Exists | `dispatch()` |
| `kernel/src/cyntra/kernel/verifier.py` | ✅ Exists | `verify()` |
| `kernel/src/cyntra/fab/playability_gate.py` | ✅ Exists | NitroGen harness + EpisodeTrace v0 |
| `kernel/src/cyntra/playtest/world_model/model.py` | ✅ Exists | GameWorld with PointWorld architecture |
| `kernel/src/cyntra/playtest/world_model/point_flow.py` | ✅ Exists | PointCloud, ActionFlow classes |
| `kernel/src/cyntra/memory/membox/` | ✅ Exists | TopicLoom, TraceWeaver, MemboxStore |
| `kernel/src/cyntra/evolve/reflect.py` | ⚠️ Stub | Returns "reflection not implemented" |

### Phase 0 Status

**Completed:**
- EpisodeTrace v0 emission from playability gate
- Real VLA action execution in FabPlaytest.gd
- GameWorld model structure

**Remaining:**
- `cyntra inspect --modules` command (PR-0)
- Streaming cache infrastructure
- PSN skill extensions
