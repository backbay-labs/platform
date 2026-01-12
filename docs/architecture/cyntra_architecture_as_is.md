# Cyntra Architecture As-Is

**Version:** 1.0.0
**Date:** 2026-01-11
**Status:** INTERNAL RFC

---

## 1. Overview

Cyntra is a monorepo orchestration system that schedules software engineering tasks from a Beads work graph to isolated git worktree sandboxes ("workcells"), routes them to LLM toolchains (Codex, Claude, OpenCode, Crush), verifies outputs through quality gates, and persists results as Patch+Proof artifacts. The system supports both code and 3D asset ("fab") pipelines.

---

## 2. System Diagram

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                           MISSION CONTROL (Desktop App)                        │
│                        apps/desktop/ - React + Tauri + PTY                     │
│    Features: Terminals, Runs, Kernel Monitor, Memory Vault, Stage Viewer      │
└──────────────────────────────────┬────────────────────────────────────────────┘
                                   │ IPC / HTTP
┌──────────────────────────────────▼────────────────────────────────────────────┐
│                              CYNTRA KERNEL                                     │
│   kernel/src/cyntra/kernel/                                                   │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐               │
│  │ Scheduler  │─>│ Dispatcher │─>│  Workcell  │─>│  Verifier  │               │
│  │ ready_set  │  │ route →    │  │ git worktree│  │ gates,vote │               │
│  │ crit_path  │  │ toolchain  │  │ isolation  │  │ select     │               │
│  └────────────┘  └────────────┘  └────────────┘  └────────────┘               │
│         │                │               │               │                     │
│         │                ▼               ▼               ▼                     │
│  ┌──────▼──────────────────────────────────────────────────────────┐          │
│  │              Adapters (kernel/src/cyntra/adapters/)             │          │
│  │   Claude │ Codex │ OpenCode │ Crush │ Blender │ FabWorld       │          │
│  └─────────────────────────────────────────────────────────────────┘          │
│                                                                                │
│  ┌─────────────────┐  ┌──────────────────┐  ┌─────────────────────┐          │
│  │     Memory      │  │    Dynamics      │  │     Evolution       │          │
│  │  SQLite FTS5    │  │  state_t1 hash   │  │  genome mutation    │          │
│  │  sessions/obs   │  │  transition_db   │  │  pareto frontier    │          │
│  │  membox blocks  │  │  potential fit   │  │  reflect (stub)     │          │
│  └─────────────────┘  └──────────────────┘  └─────────────────────┘          │
└──────────────────────────────────────────────────────────────────────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        ▼                          ▼                          ▼
┌───────────────────┐  ┌───────────────────────┐  ┌───────────────────────────┐
│    BEADS GRAPH    │  │     FAB PIPELINE      │  │    PLAYTEST PIPELINE      │
│ .beads/issues.jsonl│ │  Generate → Render →  │  │ Godot → GameVLA Bridge → │
│ deps, status,     │  │  Critics → Verdict    │  │ NitroGen → EpisodeTrace  │
│ dk_* metadata     │  │  → Repair loop        │  │ → GameWorld training     │
└───────────────────┘  └───────────────────────┘  └───────────────────────────┘
                                   │
                    ┌──────────────▼──────────────┐
                    │        RUST AI CRATES       │
                    │ ai-goap │ ai-htn │ ai-bt    │
                    │ ai-nav  │ ai-bevy│ logos-z3 │
                    └─────────────────────────────┘
```

---

## 3. Execution Flow

### 3.1 Issue → Work → Patch Cycle

1. **Beads Load**: `StateManager.load_beads_graph()` reads `.beads/issues.jsonl`
2. **Ready Set**: `Scheduler.schedule()` computes ready issues (deps satisfied, attempts < max)
3. **Routing**: `Dispatcher._route_toolchain()` selects toolchain based on `dk_tool_hint`, tags, and `toolchain_priority`
4. **Workcell Create**: `WorkcellManager.create()` creates git worktree at `.workcells/<workcell_id>/`
5. **Manifest Write**: Dispatcher writes `manifest.json` with issue, gates, toolchain config
6. **Adapter Execute**: `ToolchainAdapter.execute()` runs the LLM agent with timeout
7. **Proof Capture**: Adapter returns `PatchProof` with patch, verification, metadata
8. **Gate Verification**: `Verifier.verify()` runs code gates (pytest, mypy, ruff) and fab gates
9. **Vote Selection**: For speculate mode, `Verifier.vote()` selects best passing candidate
10. **State Update**: `StateManager.update_issue_status()` marks done/escalated
11. **Cleanup**: `WorkcellManager.cleanup()` removes worktree (keeps logs)

### 3.2 Toolchain Routing Logic

**File:** `kernel/src/cyntra/kernel/routing.py`

```
routing_decision:
  1. Check dk_tool_hint on issue → use if set and available
  2. Check tag-based routing rules in config
  3. Check dk_risk + dk_size routing matrix
  4. Fall back to toolchain_priority list
  5. Return first available adapter
```

### 3.3 Gate Execution

**File:** `kernel/src/cyntra/kernel/verifier.py:57-189`

Gates are loaded from `manifest.json.quality_gates`:
- **Code gates**: `test`, `typecheck`, `lint` → run via `GateRunner`
- **Fab gates**: `fab-realism`, `fab-godot`, `fab-playability` → run via specialized runners

Gate results are stored in `proof.verification.gates` with `passed`, `duration_ms`, `output`.

---

## 4. Repo Map

| Path | Role |
|------|------|
| `kernel/src/cyntra/kernel/scheduler.py` | Pure scheduler core; consumes `SchedulingSignals`, returns `SchedulePlan` |
| `kernel/src/cyntra/kernel/dispatcher.py` | Workcell spawn, manifest write, toolchain routing |
| `kernel/src/cyntra/kernel/verifier.py` | Gate runner, fab gate orchestration, vote selection |
| `kernel/src/cyntra/kernel/runner.py` | Main kernel loop; builds scheduling signals and dispatches `SchedulePlan` |
| `kernel/src/cyntra/adapters/base.py` | `PatchProof` dataclass, `ToolchainAdapter` ABC |
| `kernel/src/cyntra/state/models.py` | `Issue` dataclass with dk_* Cyntra extensions |
| `kernel/src/cyntra/workcell/manager.py` | Git worktree create/cleanup |
| `kernel/src/cyntra/memory/database.py` | SQLite FTS5 for sessions/observations/summaries |
| `kernel/src/cyntra/dynamics/state_t1.py` | T1 state hashing for Markov analysis |
| `kernel/src/cyntra/dynamics/transition_db.py` | Transition logging to SQLite |
| `kernel/src/cyntra/evolve/genome.py` | Prompt genome creation/storage |
| `kernel/src/cyntra/evolve/pareto.py` | Pareto frontier for multi-objective evolution |
| `kernel/src/cyntra/evolve/reflect.py` | **STUB** - returns `{"summary": "not implemented"}` |
| `kernel/src/cyntra/fab/playability_gate.py` | NitroGen VLA playtest harness |
| `kernel/src/cyntra/fab/gamevla_bridge.py` | Godot TCP → NitroGen translation |
| `kernel/src/cyntra/playtest/world_model/model.py` | GameWorld transformer (6 layers, 8 heads) |
| `kernel/src/cyntra/rollouts/builder.py` | Build rollout.json from workcell artifacts |
| `kernel/src/cyntra/skills/` | Skill YAML manifests + Python implementations |
| `crates/cyntra-core/src/kernel/scheduler.rs` | Rust scheduler (parallel implementation) |
| `crates/cyntra-core/src/state/graph.rs` | Rust BeadsGraph loader |
| `crates/ai-goap/src/planner.rs` | A* GOAP planner with bitmask states |
| `crates/ai-htn/src/lib.rs` | HTN planner (compound→primitive decomposition) |

---

## 5. Key Data Formats

### 5.1 Beads Issue Format

**File:** `.beads/issues.jsonl`

```json
{
  "id": "1",
  "title": "Walkable library v0.1",
  "status": "open|ready|running|done|escalated",
  "created": "2025-12-18T20:00:11.922264Z",
  "updated": "2025-12-25T09:44:44.767497Z",
  "description": "...",
  "tags": ["asset:interior", "gate:godot"],
  "dk_priority": "P1",
  "dk_risk": "high",
  "dk_size": "M",
  "dk_tool_hint": "codex",
  "dk_attempts": 3,
  "dk_max_attempts": 3,
  "dk_speculate": false,
  "dk_parent": null
}
```

### 5.2 PatchProof Format

**File:** `<workcell>/proof.json`

```json
{
  "schema_version": "1.0.0",
  "workcell_id": "wc_abc123",
  "issue_id": "1",
  "status": "success|partial|failed|timeout|error",
  "patch": {
    "branch": "wc/1/wc_abc123",
    "base_commit": "abc...",
    "head_commit": "def...",
    "files_modified": ["path/to/file.py"],
    "diff_stats": {"insertions": 10, "deletions": 5}
  },
  "verification": {
    "all_passed": true,
    "blocking_failures": [],
    "gates": {
      "test": {"passed": true, "duration_ms": 1234},
      "lint": {"passed": true, "duration_ms": 567}
    }
  },
  "metadata": {
    "toolchain": "claude",
    "model": "claude-opus-4-5-20251101",
    "duration_ms": 45000,
    "cost_usd": 0.15
  },
  "confidence": 0.85,
  "risk_classification": "low"
}
```

### 5.3 Rollout Format

**File:** `<workcell>/rollout.json`

```json
{
  "schema_version": "cyntra.rollout.v1",
  "rollout_id": "ro_wc_abc123",
  "workcell_id": "wc_abc123",
  "issue_id": "1",
  "job_type": "code|fab-world",
  "policy": {
    "toolchain": "claude",
    "model": "claude-opus-4-5-20251101",
    "prompt_genome_id": "code_default_v1",
    "sampling": {"temperature": 0.7, "top_p": null}
  },
  "trajectory": {
    "tool_summary": {"Read": 15, "Write": 3, "Bash": 8},
    "file_changes": [{"path": "src/foo.py", "kind": "modified"}]
  },
  "outcomes": {
    "verification": {"all_passed": true, "blocking_failures": []}
  },
  "scores": {"risk": "low", "diff_lines": 45}
}
```

### 5.4 EpisodeTrace Format (Playtest)

**File:** `<workcell>/episode.json` (current implementation)

```json
{
  "episode_id": "ep_abc123",
  "world_id": "enchanted_forest",
  "seed": 42,
  "frames_captured": 300,
  "metrics": {
    "stuck_ratio": 0.15,
    "coverage_estimate": 0.65,
    "interaction_rate": 0.08
  },
  "poses_path": "poses.jsonl"
}
```

### 5.5 Skill YAML Format

**File:** `kernel/src/cyntra/skills/development/quality-gate-runner.yaml`

```yaml
name: quality-gate-runner
version: 1.0.0
description: |
  Orchestrate pytest/mypy/ruff/fab gates with consistent reporting format.
category: development
priority: critical
phase: 1-2

inputs:
  - name: workcell_path
    type: string
    required: true
  - name: gates
    type: object
    required: true
  - name: fail_fast
    type: boolean
    default: false

outputs:
  - name: all_passed
    type: boolean
  - name: results
    type: object
  - name: blocking_failures
    type: array

implementation:
  type: python
  path: quality-gate-runner.py
```

---

## 6. What is NOT Implemented

| Component | Status | Location |
|-----------|--------|----------|
| `evolve/reflect.py` | **STUB** - returns `{"summary": "not implemented"}` | `kernel/src/cyntra/evolve/reflect.py:10-22` |
| Skill preconditions/postconditions | **NOT FOUND** - skills have inputs/outputs but no formal pre/post | `kernel/src/cyntra/skills/` |
| Skill call graph edges | **NOT FOUND** - skills are flat, no `calls` field | YAML manifests |
| Skill maturity tracking | **NOT FOUND** - no maturity, pass/fail stats per skill | - |
| GameWorld KV cache management | **NOT FOUND** - unbounded context in transformer | `kernel/src/cyntra/playtest/world_model/model.py:298` |
| InvocationTrace schema | **NOT FOUND** - rollouts capture trajectory but not per-skill traces | `kernel/src/cyntra/rollouts/` |
| Refactor operator | **NOT FOUND** - no skill refactoring with rollback validation | - |
| Attention-based pruning | **NOT FOUND** - no cache pruning in GameWorld | - |
| Vector embeddings for memory | **NOT FOUND** - only FTS5 text search, no pgvector/Qdrant | `kernel/src/cyntra/memory/database.py` |
| GOAP/HTN integration with kernel | **EXISTS BUT DISCONNECTED** - crates exist but not wired to kernel | `crates/ai-goap/`, `crates/ai-htn/` |

---

## 7. Evidence Block

```
Files inspected:
- kernel/src/cyntra/kernel/__init__.py:1-19
- kernel/src/cyntra/kernel/runner.py:1-1340
- kernel/src/cyntra/kernel/dispatcher.py:1-968
- kernel/src/cyntra/kernel/verifier.py:1-200
- kernel/src/cyntra/adapters/base.py:1-100
- kernel/src/cyntra/state/models.py:1-100
- kernel/src/cyntra/rollouts/builder.py:1-245
- kernel/src/cyntra/evolve/reflect.py:1-23 (confirms stub)
- kernel/src/cyntra/playtest/world_model/model.py:1-300
- kernel/src/cyntra/memory/database.py:1-140
- kernel/src/cyntra/skills/development/quality-gate-runner.yaml
- .beads/issues.jsonl (sample entries)
- crates/ai-goap/src/planner.rs
- crates/ai-htn/src/lib.rs
```
