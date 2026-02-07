# Beads Work Graph & Quality Gates Reference

**Date:** 2026-02-06
**Status:** Active
**Author:** 7-Agent Deep Review

---

## Overview

Beads is the kernel's work graph -- a flat-file JSONL store of issues (tasks) and
dependency edges that drives the entire scheduling-dispatch-verify loop. Quality Gates
are the verification layer that decides whether a workcell's patch is accepted or
rejected. Together they form the contract between "what needs doing" and "was it done
correctly."

```
.beads/issues.jsonl    .beads/deps.jsonl
       \                     /
        \                   /
     [ StateManager ]
     (kernel/src/cyntra/core/state/manager.py, 1159 lines)
              |
       BeadsGraph (in-memory)
              |
     +---------+---------+
     |                   |
  Scheduler          Verifier
  (pick ready)       (run gates)
     |                   |
  Dispatcher         GateRunner
  (spawn workcell)   (subprocess)
     |                   |
     +----> Runner <-----+
            (merge or retry)
```

---

## 1. Beads Data Model

### 1.1 Storage Files

| File | Format | Purpose |
|------|--------|---------|
| `.beads/issues.jsonl` | JSONL, one issue per line | Canonical issue store |
| `.beads/deps.jsonl` | JSONL, one edge per line | Dependency graph edges |
| `.cyntra/state/running.json` | JSON (gitignored) | Ephemeral running state |
| `.cyntra/logs/events.jsonl` | JSONL (gitignored) | Event log for observability |

Current state: ~43 lines in issues.jsonl, ~35 active issues (13 done, 13 superseded,
7 ready, 2 open as of last batch run).

### 1.2 Issue Schema

Defined in `kernel/src/cyntra/core/state/models.py:58-98` as a `@dataclass`:

```
Issue
  id: str                          # Unique identifier
  title: str                       # Human-readable title
  status: str                      # Current lifecycle status
  created: datetime                # Creation timestamp (UTC)
  updated: datetime                # Last update timestamp (UTC)
  description: str | None          # Detailed task description
  acceptance_criteria: list[str]   # Criteria for completion
  context_files: list[str]         # Relevant file paths
  tags: list[str]                  # Freeform tags/labels

  # Cyntra extensions (dk_* namespace)
  dk_priority: str       = "P2"       # P0=critical, P1=high, P2=medium, P3=low
  dk_risk: str           = "medium"   # low, medium, high, critical
  dk_size: str           = "M"        # XS, S, M, L, XL
  dk_tool_hint: str|None = None       # Force toolchain: codex, claude, opencode, crush
  dk_speculate: bool     = False      # Enable speculate+vote parallel execution
  dk_max_attempts: int   = 3          # Max retry attempts before escalation
  dk_forbidden_paths: list[str] = []  # Glob patterns for disallowed modifications
  dk_required_reviewers: int = 0      # Human reviewers required (0 = auto-merge)
  dk_parent: str|None    = None       # Parent epic ID
  dk_estimated_tokens: int = 50000    # Token budget estimate
  dk_attempts: int       = 0          # Current attempt count
  dk_starved: bool       = False      # Starvation flag
  dk_apply_patch: bool   = True       # Whether to apply patch on success
  dk_prompt_genome_id: str|None = None # Evolution genome reference
  dk_quality_gates: dict = {}         # Per-issue gate overrides
  dk_sampling: dict      = {}         # Sampling parameters
  dk_lease_hash: str|None = None      # Lease for optimistic concurrency

  ready_since: datetime|None = None   # When issue became ready
  version: int           = 0          # Optimistic locking version counter
```

Serialization: `Issue.from_dict()` (line 100-152) and `Issue.to_dict()` (line 170-199)
handle JSON round-tripping, including fallback aliases (`tags`/`labels`,
`dk_tool_hint`/`tool_hint`, etc.).

### 1.3 Dependency Schema

Defined in `kernel/src/cyntra/core/state/models.py:202-235` as a `@dataclass`:

```
Dep
  from_id: str        # Source issue ID
  to_id: str          # Target issue ID
  dep_type: str       # Dependency type (see below)
  created: datetime   # When the edge was created
```

**Dependency types:**

| Type | Semantics |
|------|-----------|
| `blocks` | `from` must complete before `to` can start |
| `unblocks` | Inverse of blocks (used for gardener promotion) |
| `discovered` | `from` was discovered while working on `to` |
| `fix-for` | `from` is a fix issue for `to` |
| `speculate` | `from` and `to` are parallel speculative candidates |
| `review-of` | `from` is a review of `to` |

### 1.4 BeadsGraph

Defined in `kernel/src/cyntra/core/state/models.py:238-302`. In-memory representation
of the full work graph:

```python
@dataclass
class BeadsGraph:
    issues: list[Issue]
    deps: list[Dep]
```

Key methods:
- `get_issue(id)` -- Lookup by ID
- `get_deps(id, dep_type?)` -- All edges touching an issue
- `get_blocking_deps(id)` -- Issues that block this one
- `get_blocked_by(id)` -- Issues blocked by this one
- `filter_to_issue(id)` -- Subgraph for a single issue and its neighbors

---

## 2. Status Lifecycle

### 2.1 State Machine

```
open ──> ready ──> running ──> done
                      |
                      ├──> failed ──> ready  (retry, attempts < max)
                      |           \──> escalated  (attempts >= max)
                      |
                      ├──> merge_failed ──> open  (blocked by merge-conflict child)
                      |
                      └──> review_required ──> blocked
```

### 2.2 Transition Details

| Transition | Trigger | Code Location |
|------------|---------|---------------|
| `open` -> `ready` | BeadGardenerSentinel promotes when all blockers are `done` | `bead_gardener.py:229-262` |
| `ready` -> `running` | Ephemeral state tracked in `.cyntra/state/running.json` (gitignored) | `ephemeral.py:1-60` |
| `running` -> `done` | `_handle_success()` merges patch and updates beads | `runner.py:1700-1762` |
| `running` -> `failed` -> `ready` | `_handle_failure()` increments attempts, re-queues | `runner.py:2176-2254` |
| `running` -> `failed` -> `escalated` | Attempts >= `dk_max_attempts`, creates escalation issue | `runner.py:2233-2238` |
| `running` -> `merge_failed` -> `open` | Merge conflict; creates child issue, blocks parent | `runner.py:1764-1816` |
| `running` -> `review_required` | `dk_required_reviewers > 0`, waits for human | `runner.py:1818-1849` |

### 2.3 Ephemeral Running State

The `running` status is **never written to `.beads/issues.jsonl`**. Instead, it is
tracked in `.cyntra/state/running.json` (gitignored) via `EphemeralState`
(`kernel/src/cyntra/core/state/ephemeral.py`). This prevents kernel execution from
dirtying the git working tree.

```python
@dataclass
class RunningIssue:
    issue_id: str
    workcell_id: str
    started_at: datetime
    toolchain: str | None
    speculate_tag: str | None
```

---

## 3. State Management

### 3.1 StateManager (`kernel/src/cyntra/core/state/manager.py`, 1159 lines)

Two modes of operation:
1. **bd CLI** (preferred) -- Uses the external `bd` CLI for reads/writes
2. **Direct file parsing** (fallback) -- Reads `.beads/*.jsonl` files directly

Detection: `shutil.which("bd")` on first access (line 294-298).

### 3.2 File Locking

Cross-process file locking prevents concurrent writes from multiple kernel instances.

- **Implementation:** `FileLock` class (line 46-172) using `fcntl.flock()` on Unix,
  `msvcrt.locking()` on Windows
- **Lock manager:** `LockManager` (line 175-210) provides named locks for different
  resources (`issues`, `deps`, `events`)
- **Lock files:** Stored alongside data files with `.lock` suffix in
  `.cyntra/locks/`
- **Timeout:** Default 30 seconds

### 3.3 Graph Caching

The `BeadsGraph` is cached in memory with TTL-based invalidation for performance in
watch mode (10-40x speedup):

- **Cache TTL:** 5 seconds (`DEFAULT_CACHE_TTL`, line 253)
- **Mtime validation:** Checks file modification time before using cache
- **Cache fields:** `_cached_graph`, `_cache_timestamp`, `_cache_mtime` (line 285-287)

### 3.4 Optimistic Locking

Every `Issue` has a `version: int` field (line 98) that is incremented on each update.
When updating, the StateManager checks that the current version matches the expected
version. If another process modified the issue in the interim, a
`VersionConflictError` is raised (line 19-39).

### 3.5 Atomic Writes

All writes use temp-file-then-rename to prevent partial writes:
1. Write to a temporary file in the same directory
2. `os.rename()` to the target path (atomic on POSIX)

### 3.6 Allowed Fields Whitelist

CLI updates are restricted to a whitelist (`ALLOWED_ISSUE_FIELDS`, line 224-237) to
prevent injection:

```python
ALLOWED_ISSUE_FIELDS = frozenset({
    "dk_attempts", "dk_priority", "dk_risk", "dk_size",
    "dk_tool_hint", "dk_complexity", "dk_owner", "dk_tags",
    "description", "title", "assignee", "labels",
})
```

---

## 4. BeadGardener Sentinel

**File:** `kernel/src/cyntra/core/sentinel/bead_gardener.py` (343 lines)

An autonomous background sentinel that maintains bead hygiene. Runs on a configurable
schedule via the sentinel manager.

### 4.1 Configuration (`BeadGardenerConfig`, line 26-41)

| Setting | Default | Purpose |
|---------|---------|---------|
| `stale_days_threshold` | 14 | Days before a bead is considered stale |
| `warn_days_threshold` | 7 | Days before a staleness warning |
| `events_lookback_hours` | 24 | Hours of events to scan |
| `check_orphaned_beads` | true | Detect beads without parent epics |
| `check_stale_beads` | true | Detect beads open too long |
| `check_dependency_graph` | true | Validate graph integrity |
| `check_ready_promotions` | true | Promote `open` -> `ready` when blockers done |
| `check_completed_updates` | true | Annotate recently completed beads |

### 4.2 Checks Performed

1. **Orphaned beads** (line 107-133): Finds issues without `dk_parent` that are not
   tagged as `epic` and are not `done`.

2. **Stale beads** (line 135-169): Finds `open`/`ready` issues where
   `(now - updated).days >= stale_days_threshold`.

3. **Dependency graph validation** (line 171-227):
   - Missing references (dep edges pointing to non-existent issues)
   - Circular dependencies via DFS cycle detection (line 192-213)
   - Self-referencing dependencies

4. **Ready promotions** (line 229-262): For each `open` issue, checks if all
   `blocks`-type dependencies are `done`. If so, promotes to `ready` (unless dry-run).

5. **Completed updates** (line 264-337): Scans `.cyntra/logs/events.jsonl` for recent
   `issue.completed` / `workcell.completed` events and proposes annotation changes.

---

## 5. Quality Gates

### 5.1 Gate Registry

**File:** `kernel/src/cyntra/core/gates/registry.py` (230 lines)

The canonical registry of all known gate types. Each entry is a `GateRegistryEntry`
(line 14-31):

```python
@dataclass(frozen=True)
class GateRegistryEntry:
    name: str
    gate_type: str
    description: str
    owner: str
    blocking_default: bool = True
    source: str | None = None
```

### 5.2 Complete Gate Catalog

#### Code Quality Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `test` | code | kernel | yes | Run project tests |
| `typecheck` | code | kernel | yes | Static type checking (mypy) |
| `lint` | code | kernel | yes | Lint/style checks (ruff) |
| `build` | code | kernel | yes | Build/compile step |
| `backbay-test` | code | backbay | yes | Backbay Imperium tests |
| `backbay-qa` | code | backbay | yes | Backbay Imperium QA + visual checks |

#### Diff-Check Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `max-diff-size` | diff-check | kernel | yes | Block diffs exceeding size thresholds |
| `secret-detection` | diff-check | kernel | yes | Scan changed files for likely secrets |

#### Fab (Asset Pipeline) Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `fab-realism` | fab | fab | yes | Run Fab realism critics (CLIP/torch) |
| `fab-godot` | fab | fab | yes | Validate Godot integration |
| `fab-playability` | fab | fab | yes | Run playability/playtest gate |

#### Policy Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `forbidden_paths` | policy | kernel | yes | Block modifications to forbidden paths |
| `psn-maturity-lockdown` | policy | psn | yes | Block edits to mature skills without override tag |

#### PSN (Prompt Skill Network) Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `psn-skill-tests` | psn | psn | yes | Strict example tests for modified PSN skills |

#### Provider Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `drill-score` | provider | range | yes | Range/drill scoring gate |
| `workbench-score` | provider | workbench | yes | Workbench scoring gate |

#### Integration Invariant Gates

These gates **cannot be skipped by agents** -- they catch "built but not wired"
failures where code is written but never used.

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `exports-have-importers` | integration | kernel | yes | Verify new exports are imported somewhere |
| `components-are-rendered` | integration | kernel | yes | Verify new React components are rendered |
| `hooks-are-called` | integration | kernel | yes | Verify new React hooks are called |

**Implementation:** `kernel/src/cyntra/core/gates/integration.py` (60+ lines).
Uses AST parsing and grep to verify that newly exported symbols actually have
downstream consumers.

#### Review Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `integration-review` | review | kernel | yes | Integration reviewer agent verification |
| `adversarial-review` | review | kernel | **no** | Adversarial "break it" reviewer agent |

#### Validation Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `preflight` | validation | kernel | yes | Validate spec has outcomes, integrations, acceptance criteria |
| `escape-hatch-detection` | validation | kernel | yes | Detect agent rationalization for skipping work |

#### E2E Gates

| Gate | Type | Owner | Blocking | Description |
|------|------|-------|----------|-------------|
| `canary` | e2e | kernel | yes | Run canary smoke tests with agent-browser |
| `visual-regression` | e2e | kernel | **no** | Visual regression screenshot comparison |

#### Dynamic Fab Gates

The registry extends at runtime by scanning `fab/gates/*.yaml` for additional gate
configs (`_load_fab_gate_entries`, registry.py:202-217).

### 5.3 Pass/Fail Logic

**Blocking by default:** code, diff-check, fab, policy, psn, integration, validation,
e2e

**Non-blocking:** llm-eval, adversarial-review, visual-regression, informational

Individual gates can override blocking behavior via per-issue `dk_quality_gates` config
or manifest-level gate definitions.

**Aggregate rule:** Any single blocking failure = entire patch rejected.

---

## 6. Gate Configuration

### 6.1 Repo-Level Config (`.cyntra/config.yaml:18-24`)

```yaml
quality_gates:
  lint_command: "cd kernel && ruff check src"
  typecheck_command: "cd kernel && mypy src/cyntra"
  test_command: "cd kernel && pytest -q"
  timeout_seconds: 900
```

### 6.2 Manifest-Driven Gates

Workcells can include a `manifest.json` with gate overrides. The verifier loads these
via `_load_gates_from_manifest()` (verifier.py:225-226), which allows per-task gate
customization.

### 6.3 Per-Issue Gate Overrides

The `dk_quality_gates` field on an issue allows overriding gate configuration for that
specific issue:

```json
{
  "dk_quality_gates": {
    "test": {"command": "pytest tests/unit/ -q", "timeout": 120},
    "lint": {"command": "ruff check --select E,W", "retries": 2}
  }
}
```

---

## 7. Gate Execution Engine

### 7.1 GateRunner (`kernel/src/cyntra/core/gates/runner.py`, 483 lines)

#### GateConfig (line 42-53)

```python
@dataclass
class GateConfig:
    name: str
    command: str
    blocking: bool = True
    timeout: int = 300        # seconds
    retries: int = 1
    parallel: bool = False
    fail_fast: bool = False
    cpu_seconds: int | None = None
    memory_mb: int | None = None
```

#### GateResult (line 27-38)

```python
@dataclass
class GateResult:
    name: str
    passed: bool
    exit_code: int
    duration_ms: int
    output_path: str | None = None
    failure_summary: str | None = None
    attempt: int = 1
    flaky_detected: bool = False
```

### 7.2 Execution Modes

**Sequential** (`_run_gates_sequential`, runner.py:277-324):
- Gates run one at a time
- If a gate fails and has `retries > 1`, retries immediately
- If a retry succeeds, `flaky_detected = True`
- Supports `fail_fast` to abort remaining gates

**Parallel** (`_run_gates_parallel`, runner.py:326-424):
- All gates run concurrently via `asyncio.gather()`
- Retries happen sequentially after initial parallel pass (to avoid resource
  contention)
- Exception handling per-gate to prevent one crash from killing all gates

### 7.3 Async Subprocess Execution

`run_gate_async()` (runner.py:156-246):
- Uses `asyncio.create_subprocess_shell()`
- `asyncio.wait_for()` with configurable timeout
- Captures stdout/stderr to `{logs_dir}/{gate_name}.log`
- Extracts failure summary from output (last 5 error/failure lines)

### 7.4 Resource Limits

`_apply_resource_limits()` (runner.py:460-483) wraps commands with `ulimit` on POSIX:
- `cpu_seconds` -> `ulimit -t {seconds}`
- `memory_mb` -> `ulimit -v {mb * 1024}`

### 7.5 Failure Summary Extraction

`_extract_failure_summary()` (runner.py:426-458) scans stderr then stdout for lines
containing `error`, `failed`, `failure`, or `exception` (case-insensitive). Returns up
to 5 matching lines, or the last 5 lines of combined output as fallback.

---

## 8. Verification Pipeline

### 8.1 Verifier (`kernel/src/cyntra/core/verifier/verifier.py`, 1991 lines)

The `Verifier` class (line 75-98) orchestrates the full verification pipeline for a
workcell's output.

### 8.2 Pipeline Steps

The `_run_verify_async()` method (line 123-500+) executes gates in a strict order:

```
1. Forbidden path check          (immediate fail, line 129-160)
2. Execution status check         (fail if proof.status not success/partial, line 162-187)
3. PSN maturity lockdown          (block mature skill edits, line 191-218)
4. Check for pre-existing pass    (short-circuit, line 220-223)
5. Load manifest-driven gates     (line 225-226)
6. Classify gates                 (diff/fab/llm-eval/code, line 230-246)
7. Run diff gates (fail-fast)     (max-diff-size, secret-detection, line 249-270)
8. Load gate cache                (line 272-278)
9. Check budget deadline          (optional total_budget_ms, line 280-283)
10. Normalize gate specs          (line 291-303)
11. Filter by changed files       (skip gates with no matching paths, line 316-334)
12. Check cache hits              (SHA256-keyed, with TTL, line 336-361)
13. Run sequential code gates     (budget deadline, fail-fast, flaky retry, line 367-443)
14. Run parallel code gates       (asyncio.gather, line 477-499)
15. Run fab gates                 (upstream dependency ordering)
16. Run PSN skill tests           (if applicable)
17. Aggregate results             (any blocking failure = rejected)
18. Persist proof + emit events
```

### 8.3 Gate Classification

Gates are classified by type before execution (verifier.py:234-246):

| Classification | Criteria | Execution |
|----------------|----------|-----------|
| `diff-check` | Type is `diff-check` or name is `max-diff-size`/`secret-detection` | First, fail-fast |
| `fab` | Name starts with `fab-` or type starts with `fab-` | After code gates |
| `llm-eval` | Name starts with `llm-` or type is `llm-eval` | Non-blocking |
| `code` | Everything else | Sequential then parallel |

---

## 9. Gate Caching

### 9.1 Cache Key Construction

**Method:** `_build_gate_cache_key()` (verifier.py:1224-1252)

Cache key is a SHA-256 hash of:

```python
payload = {
    "gate": spec.config.name,
    "gate_type": spec.gate_type,
    "command": spec.config.command,
    "timeout": spec.config.timeout,
    "retries": spec.config.retries,
    "paths": sorted(spec.paths or []),
    "paths_exclude": sorted(spec.paths_exclude or []),
    "gate_files": sorted(gate_files or []),
    "repo_head": repo_head,           # git rev-parse HEAD
    "base_commit": patch.base_commit,
    "head_commit": patch.head_commit,
    "files_modified": sorted(patch.files_modified),
    "diff_stats": patch.diff_stats,
}
key = sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
```

### 9.2 Cache Storage

- **Location:** `.cyntra/cache/gate_cache.json`
- **Format:** `{"entries": {"<sha256>": {"result": {...}, "created_at": "..."}}}`
- **Locking:** File-locked via `FileLock` on `.cyntra/cache/gate_cache.json.lock`
- **Read lock:** Shared (non-exclusive) for reads (line 1276)
- **Write lock:** Exclusive for writes (line 1298)

### 9.3 Cache Policies

- Only **passing** gates are cached (line 427)
- Flaky-detected results are **not** cached (line 427)
- Per-gate TTL support via `cache_ttl_seconds` on `GateSpec` (line 346-350)
- Expired entries are evicted on access
- `_is_cache_entry_fresh()` (verifier.py:1308-1320) compares `created_at` timestamp
  against TTL

---

## 10. Speculate+Vote Algorithm

### 10.1 Overview

When `dk_speculate: true`, the kernel dispatches the same task to multiple toolchains
in parallel. After all candidates complete, the verifier scores and selects a winner.

**Config** (`.cyntra/config.yaml:26-29`):
```yaml
speculation:
  enabled: true
  default_parallelism: 2
  vote_threshold: 0.7
```

### 10.2 Candidate Selection

**Method:** `select_winner()` (verifier.py:~1886-1941)

1. For each candidate, check `verification.all_passed` -- auto-reject failures (score 0)
2. Score valid candidates via `_score_candidate()`
3. Select the highest-scoring candidate
4. Check against threshold: `vote_threshold * 100 = 70 points`
5. If winner >= threshold, return it; otherwise return `None` (all candidates rejected)

### 10.3 Scoring Dimensions

**Method:** `_score_candidate()` (verifier.py:1943-1986)

| Dimension | Points | Logic |
|-----------|--------|-------|
| Verification pass | 40 | Must pass gates (already checked, always awarded) |
| Confidence | 0-20 | `candidate.confidence * 20` |
| Diff size (smaller better) | 0-15 | `(1 - this_lines / max_lines) * 15` |
| Risk classification | 0-15 | low=15, medium=10, high=5, critical=0 |
| Speed (faster better) | 0-10 | `(1 - this_duration / max_duration) * 10` |

**Total possible:** 100 points
**Minimum to win:** 70 points (configurable via `vote_threshold`)

### 10.4 Diff Size Calculation

```python
this_lines = diff_stats.insertions + diff_stats.deletions
max_lines = max(same calculation for all candidates) or 1
diff_score = (1 - this_lines / max_lines) * 15
```

Smaller diffs are preferred -- they indicate more surgical, targeted changes.

---

## 11. Repair Loop

When a workcell fails verification, the kernel has multiple repair strategies that
activate in sequence.

### 11.1 Attempt-Based Retry

**Code:** `_handle_failure()` (runner.py:2176-2254)

1. Increment `dk_attempts` via `state_manager.increment_attempts()`
2. If `current_attempts < dk_max_attempts`: set status back to `ready` for re-scheduling
3. If `current_attempts >= dk_max_attempts`: set status to `escalated`, create
   escalation issue via `_create_escalation_issue()` (runner.py:2505+)

### 11.2 Fab Repair Hints

**Code:** `_maybe_update_issue_with_repair_hints()` (runner.py:2326+)

For asset pipeline (fab) issues, failed gates may produce `next_actions` in their
output. These are extracted and written back into the issue description so the next
attempt has concrete guidance.

### 11.3 Next-Steps System

**Code:** `_maybe_update_issue_with_next_steps()` (runner.py:2395+)

Merges multiple sources of diagnostic information:
- Gate failure summaries
- Debug-specialist heuristics
- Previous attempt context

Writes enriched context back to the issue for the next attempt.

### 11.4 Gate-Level Retry with Flaky Detection

**Code:** GateRunner sequential execution (runner.py:298-323)

If a gate fails and `retries > 1`:
1. Retry immediately (up to `retries` attempts)
2. If a retry passes, mark `flaky_detected = True`
3. Flaky tests are tracked in `.cyntra/state/flaky.json` via
   `record_flaky_test()` (`gates/flaky.py:72-90`)
4. Known flaky tests can be ignored via `ignore_flaky_test()`

### 11.5 Memory-Informed Retry

The `KernelMemoryBridge` (imported in runner.py:33) provides context from previous
runs to inform retry strategies. Failed patterns are stored and used to avoid repeating
the same mistakes.

### 11.6 Ralph Circuit Breaker

**Code:** `RalphIntegration` (runner.py:206-207)

Ralph prevents burning tokens on repeated failures:

- `ralph.before_dispatch()` (runner.py:742) -- Check rate limits and circuit breaker
  before dispatching. Returns `allow`, `wait_seconds`, `should_exit`.
- `ralph.after_execution()` (runner.py:683) -- Record execution result
- `ralph.on_failure()` (runner.py:1164) -- Record failure for circuit breaker
- `ralph.on_success()` (runner.py:873) -- Record success
- `ralph.on_interrupt()` (runner.py:354) -- Handle keyboard interrupt

If Ralph's circuit breaker trips, the kernel either waits (rate limit) or exits
entirely (budget exhausted).

### 11.7 Debug-Specialist Hooks

On gate failure, the verifier can trigger debug-specialist hooks via `HookRunner`
(verifier.py:37, 87). These hooks provide additional diagnostic context for the
repair loop.

---

## 12. Merge and Post-Verification

### 12.1 Success Path

**Code:** `_handle_success()` (runner.py:1700-1762)

1. Check if review required (`dk_required_reviewers > 0`)
2. If yes: transition to `review_required`, preserve workcell branch
3. If no: apply patch via `dispatcher.apply_patch()`
4. If merge succeeds: update status to `done`, log events, cleanup workcell
5. If merge fails: fall through to merge failure handling

### 12.2 Merge Failure Handling

**Code:** `_handle_merge_failure()` (runner.py:1764-1816)

1. Record `merge.failed` event
2. Call `_ensure_merge_conflict_issue()` to create a child merge-conflict issue
3. Set original issue back to `open`
4. Add `blocks` dependency from child conflict issue to parent
5. If child creation fails, set parent to `blocked` with `merge-conflict` tag

### 12.3 Review Required

**Code:** `_handle_review_required()` (runner.py:1822-1849)

When `dk_required_reviewers > 0`:
1. Record `review.required` event with branch info
2. Keep workcell alive (do not cleanup)
3. Set status to `review_required`
4. Human must approve before merge proceeds

---

## 13. File Reference

| Component | File | Lines |
|-----------|------|-------|
| Issue/Dep models | `kernel/src/cyntra/core/state/models.py` | ~303 |
| StateManager | `kernel/src/cyntra/core/state/manager.py` | 1159 |
| Ephemeral state | `kernel/src/cyntra/core/state/ephemeral.py` | ~120 |
| BeadGardener sentinel | `kernel/src/cyntra/core/sentinel/bead_gardener.py` | 343 |
| Gate registry | `kernel/src/cyntra/core/gates/registry.py` | 230 |
| GateRunner | `kernel/src/cyntra/core/gates/runner.py` | 483 |
| Integration gates | `kernel/src/cyntra/core/gates/integration.py` | ~200 |
| Flaky test tracker | `kernel/src/cyntra/core/gates/flaky.py` | 119 |
| Canary gate | `kernel/src/cyntra/core/gates/canary.py` | -- |
| Preflight gate | `kernel/src/cyntra/core/gates/preflight.py` | -- |
| Verifier | `kernel/src/cyntra/core/verifier/verifier.py` | 1991 |
| Runner (main loop) | `kernel/src/cyntra/core/runner/runner.py` | 2927 |
| Config | `.cyntra/config.yaml` | 47 |

---

## 14. Data Flow Summary

```
[Human / Batch Script]
        |
        v
  .beads/issues.jsonl   <--- canonical state (committed)
        |
        v
  [ StateManager ]
  (read + cache + lock)
        |
        v
  [ Scheduler ]
  pick ready issues
        |
        v
  [ Ralph Circuit Breaker ]
  rate limit / budget check
        |
        v
  [ Dispatcher ]
  spawn workcell
        |
        v
  [ Workcell ]
  toolchain execution
        |
        v
  [ Verifier ]
  forbidden paths -> execution check -> PSN lockdown
  -> diff gates (fail-fast) -> cache check
  -> sequential code gates -> parallel code gates
  -> fab gates -> PSN skill tests
        |
        v
  [ Score / Vote ]  (if dk_speculate)
  40 verify + 20 confidence + 15 diff + 15 risk + 10 speed
        |
        v
  pass >= 70?
   /        \
  yes        no
   |          |
  merge     retry / escalate
   |          |
  done      _handle_failure()
             attempts < max? -> ready (retry)
             attempts >= max? -> escalated
```

---

*Last updated: 2026-02-06. Source of truth: kernel source code at the paths listed above.*
