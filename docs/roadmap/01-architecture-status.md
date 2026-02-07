# Cyntra Kernel Architecture Status

**Date:** 2026-02-06
**Basis:** Deep code review of `kernel/src/cyntra/` (280,767 lines Python)

---

## Subsystem Status Overview

| Subsystem | Lines | Primary File | Status |
|-----------|------:|--------------|--------|
| Scheduler | 870 | `kernel/src/cyntra/core/scheduler/scheduler.py` | Production-grade |
| Dispatcher | 1,121 | `kernel/src/cyntra/core/dispatcher/dispatcher.py` | Production-grade |
| Runner | 2,927 | `kernel/src/cyntra/core/runner/runner.py` | Production-grade |
| Verifier | 1,991 | `kernel/src/cyntra/core/verifier/verifier.py` | Production-grade |
| Claude Adapter | 984 | `kernel/src/cyntra/core/adapters/claude.py` | Fully functional |
| Codex Adapter | 778 | `kernel/src/cyntra/core/adapters/codex.py` | Fully functional |
| OpenCode Adapter | 535 | `kernel/src/cyntra/core/adapters/opencode.py` | Functional (regex bug) |
| Crush Adapter | 629 | `kernel/src/cyntra/core/adapters/crush.py` | Fully functional |
| State Manager | 1,159 | `kernel/src/cyntra/core/state/manager.py` | Production-grade |
| Workcell Manager | 457 | `kernel/src/cyntra/core/workcell/manager.py` | Production-grade |
| E2B Provider | 606 | `kernel/src/cyntra/core/providers/e2b/provider.py` | Wired, not operational |
| Gate Runner | 483 | `kernel/src/cyntra/core/gates/runner.py` | Production-grade |
| Ralph (circuit breaker) | 3,025 | `kernel/src/cyntra/core/ralph.py` + 4 modules | Production-grade |
| Skills System | 20,513 | `kernel/src/cyntra/domain/skills/` | Infrastructure solid, many stubs |
| Dynamics | 1,932 | `kernel/src/cyntra/cognition/dynamics/` | Code-complete, no data |
| Evolution | 3,848 | `kernel/src/cyntra/cognition/evolve/` | Code-complete, never run |
| Sleeptime | 1,588 | `kernel/src/cyntra/cognition/sleeptime/` | Most production-ready of self-improvement |
| Memory System | 8,829 | `kernel/src/cyntra/cognition/memory/` | Code-complete, no data |
| CLI | 8,181 | `kernel/src/cyntra/infra/cli/main.py` | Functional, monolithic |
| API Server | 254 | `kernel/src/cyntra/infra/api/server.py` | Functional |
| MCP Server | varies | `kernel/src/cyntra/infra/mcp/server.py` | Functional (config path bug) |

**Core loop total:** ~6,909 lines (scheduler + dispatcher + runner + verifier)
**Full kernel total:** ~280,767 lines Python

---

## 1. Core Loop

The core loop is the production-grade backbone. All four components are fully implemented with no stubs.

### 1.1 Scheduler (`core/scheduler/scheduler.py`, 870 lines)

Computes the ready set, critical path, and lane packing for parallel dispatch.

**Key data structures:**
- `SchedulingSignals` (frozen dataclass, line 58): read-only snapshot of runtime signals including `running_task_ids`, `priority_ranks`, `speculate_parallelism`, `trap_state_ids`, `anti_patterns`, and `success_patterns`.
- `PriorityAdjustment` (line 43): tracks base priority, adjusted priority, and a list of `(source, delta)` adjustments from memory/dynamics signals.
- `SchedulePlan`: output of scheduling -- the ordered set of issues to dispatch plus speculate candidates.

**Capabilities:**
- Ready set computation: filters issues by status, dependency resolution, and running state.
- Critical path: uses `SIZE_TO_HOURS` mapping (`XS:1, S:2, M:4, L:8, XL:16`) for topological sort with weighted longest path.
- Lane packing: packs ready issues into parallel execution lanes up to `max_concurrent_workcells`.
- Priority adjustments: integrates memory signals (anti-patterns, success patterns) and dynamics (trap states) to reorder the ready set.
- Starvation prevention: long-waiting tasks get priority boosts.
- Speculate+vote triggering: high-risk tasks are flagged for parallel multi-toolchain execution.
- Exploration controller integration: `ExplorationController` influences scheduling decisions.

### 1.2 Dispatcher (`core/dispatcher/dispatcher.py`, 1,121 lines)

Spawns workcells, routes tasks to toolchains, and monitors execution.

**Key data structures:**
- `DispatchResult` (line 62): captures success/failure, `PatchProof`, workcell ID, toolchain, duration, and optional speculate tag.
- `SpeculateResult` (line 76): wraps a winner `DispatchResult` and the full list of candidates.

**Capabilities:**
- Workcell creation via `git worktree add` (delegates to `WorkcellManager`).
- Manifest writing: serializes `ToolchainManifest` with `TaskSpec`, `RuntimeConfig`, and `SecurityPolicy` to the workcell.
- Toolchain routing: calls `ordered_toolchain_candidates()` from `core/routing.py` to select adapter based on issue labels (`dk_tool_hint`, `dk_risk`, `dk_size`).
- Adapter invocation: delegates to the selected adapter's `execute_sync()` method.
- Deep-merge of per-toolchain config overrides via `_deep_merge_dicts()`.
- Timeout enforcement and error collection.
- Hook integration: fires `HookTrigger` events at dispatch boundaries via `HookRunner`.
- File locking: uses `FileLock` from state manager for concurrent safety.

### 1.3 Runner (`core/runner/runner.py`, 2,927 lines)

The main orchestration loop that ties everything together.

**Class:** `KernelRunner` (line 79)

**Initialization** (lines 88-178):
- Loads `KernelConfig` from `.cyntra/config.yaml` or accepts it directly.
- Optional `universe_id` for evaluation contexts with `UniverseLoadError` handling.
- Creates all subsystem instances: `StateManager`, `ExplorationController`, `KernelMemoryBridge`, `TransitionDB`, `StrategyIntegration`, `Scheduler`, `SchedulingSignalsBuilder`, `Dispatcher`, `TopologyIntegration`, `Verifier`, `KernelPlannerIntegration`, `WorkcellManager`.
- Optionally initializes `E2BProvider` if `e2b` SDK is available and configured.
- Initializes `RalphIntegration` (circuit breaker, rate limiter, response analyzer, session manager).
- Initializes `SleeptimeOrchestrator` for background consolidation.
- Creates `EventEmitter` for observability.

**Main cycle** (the `run()` / `run_once()` methods):
1. Load Beads state via `StateManager.load_graph()`.
2. Build `SchedulingSignals` via `SchedulingSignalsBuilder`.
3. Call `Scheduler.schedule()` to get `SchedulePlan`.
4. Dispatch tasks in parallel via `asyncio.gather()` (line 591).
5. Verify results via `Verifier`.
6. Write back status updates to Beads.
7. Handle failures: increment attempt count, generate repair hints, optionally escalate.
8. Trigger sleeptime consolidation if thresholds met.

**E2B dispatch path** (lines 593-703):
- Builds `ToolchainManifest` inline with `TaskSpec` and `RuntimeConfig`.
- Creates `ExecutionContext` and calls `e2b_provider.execute()`.
- **Known issue:** Marks completed without running verification gates (line 665). The E2B path skips the `Verifier` entirely -- issues go directly from "running" to "done" on success.

**Speculate+vote path:**
- Dispatches the same issue to multiple toolchains in parallel workcells.
- Collects `DispatchResult` from each candidate.
- Delegates to `Verifier.vote()` for weighted scoring and winner selection.

### 1.4 Verifier (`core/verifier/verifier.py`, 1,991 lines)

Runs quality gates and implements vote selection for speculate mode.

**Key data structures:**
- `VerificationResult` (line 52): `all_passed`, `gate_results` dict, `blocking_failures` list, `forbidden_path_violations` list.
- `GateSpec` (line 63): wraps `GateConfig` with parallel/fail-fast/blocking/cache flags and path filters.

**Capabilities:**
- Forbidden path checking: validates diffs against path patterns (exact, prefix with `/`, glob with `*`).
- Diff gates: validates patch size, file count, and forbidden modifications.
- Code gates: runs `pytest`, `mypy`, `ruff` (or custom commands) via `GateRunner`.
- Fab gates: runs `fab-gate` for 3D asset quality (CLIP scores, render checks).
- Gate result normalization via shared `normalize_gate_result()`.
- Rollout writing via `write_rollout()` for audit trail.
- **Vote selection** for speculate+vote: weighted multi-signal scoring across candidates. Considers gate pass/fail, diff quality, code metrics, and optional memory signals.
- Hook integration: fires verification events via `HookRunner`.
- File locking for concurrent verification safety.

---

## 2. Adapters

All four adapters follow the same pattern: invoke an external CLI as a subprocess, parse output, and return a `PatchProof`.

### 2.1 Claude Adapter (`core/adapters/claude.py`, 984 lines)

- Invokes `claude` CLI (Claude Code) as a subprocess.
- Supports MCP tools (`supports_mcp = True`).
- Parses structured output for diff stats and file modifications.
- Handles streaming output.

### 2.2 Codex Adapter (`core/adapters/codex.py`, 778 lines)

- Invokes `codex` CLI as a subprocess.
- Targets GPT-5.2 for complex architecture and deep reasoning tasks.
- Parses structured JSON output.

### 2.3 OpenCode Adapter (`core/adapters/opencode.py`, 535 lines)

- Invokes `opencode run` CLI in headless non-interactive mode.
- Supports `--model provider/model` and `--format json` for structured events.
- **Known bug** (lines 434-436): `_parse_diff_stats()` uses double-escaped regex patterns (`r"(\\d+) files? changed"` instead of `r"(\d+) files? changed"`). The `\\d` matches literal backslash-d, not digits, so the regex never matches git diff output. Diff stats always return `(0, 0, 0)`.

### 2.4 Crush Adapter (`core/adapters/crush.py`, 629 lines)

- Multi-provider fallback adapter with retry logic.
- Invokes multiple CLI tools in sequence until one succeeds.
- Used as the last-resort toolchain.

---

## 3. State Management

### 3.1 State Manager (`core/state/manager.py`, 1,159 lines)

Provides atomic read/write operations for Beads state.

**Dual-mode operation:**
1. **bd CLI** (preferred): uses Beads CLI commands for status updates and issue creation.
2. **Direct file parsing** (fallback): reads `.beads/issues.jsonl` and `.beads/deps.jsonl` directly.

**Concurrency safety:**
- `FileLock` class (line 46): cross-platform file locking using `fcntl.flock()` on Unix.
- Lock files stored alongside data files with `.lock` suffix.
- Configurable timeout (default 30s) with busy-wait loop.
- Thread-level locking via `threading.Lock()` plus process-level locking via `fcntl`.
- Optimistic locking via `version` field on `Issue` objects (`VersionConflictError` on mismatch).

**Ephemeral state:**
- Running state stored in gitignored `.cyntra/state/` via `EphemeralState` class.
- Avoids dirtying the git repo with transient status changes.

**Key operations:**
- `load_graph()`: returns `BeadsGraph` with all issues and dependencies.
- `update_issue_status()`: atomic status transition with version check.
- `create_issue()`: creates new issues (e.g., fix/repair issues).
- `add_dep()`: adds dependency edges.
- `add_event()`: logs events for observability.

### 3.2 Workcell Manager (`core/workcell/manager.py`, 457 lines)

Manages isolated git worktree execution environments.

**Lifecycle:**
1. **Create**: `git worktree add` with unique branch name (`wc-{issue_id}-{timestamp}`). Supports collision avoidance with 6 retries.
2. **Template application**: applies scoped contexts via `TemplateApplicator`. Built-in templates: `full`, `kernel-dev`, `fab-asset`, `fab-playtest`, `app-desktop`, `bench-evolution`.
3. **Execute**: adapter runs inside the worktree directory.
4. **Cleanup**: archives logs to `.cyntra/archives/`, removes worktree via `git worktree remove`.

### 3.3 Gate Runner (`core/gates/runner.py`, 483 lines)

Executes quality gates and collects results.

**`GateConfig`** (line 42): name, command, blocking flag, timeout (default 300s), retries, parallel flag, fail-fast flag, optional CPU/memory limits.

**`GateResult`** (line 28): name, passed, exit code, duration, output path, failure summary, attempt count, flaky detection flag.

**Capabilities:**
- Runs gate commands as subprocesses in workcell directories.
- Handles timeouts via `asyncio.wait_for()`.
- Retry logic with flaky test detection.
- Parallel gate execution when `parallel=True`.
- Fail-fast mode aborts remaining gates on first blocking failure.

---

## 4. E2B Cloud Sandbox Provider (`core/providers/e2b/provider.py`, 606 lines)

Architecturally wired but not operationally functional.

**What exists:**
- `E2BProvider` class implementing `SandboxProvider` interface.
- Capability declaration: VM isolation, 4GB memory, 1-hour max runtime, network egress, code interpreter.
- Conditional import of `e2b.Sandbox` with `E2B_AVAILABLE` flag.
- Integration in `KernelRunner.__init__()` (line 174): provider is created if `e2b` package is importable and `config.e2b` is set.
- Full dispatch path in `KernelRunner._dispatch_e2b_async()` (runner.py lines 593-703).

**Four blocking bugs:**
1. **Empty sandbox**: no code is transferred into the sandbox. The `execute()` call runs in a bare VM with no repo content.
2. **Ephemeral env vars**: API keys and environment variables from the host are not forwarded to the sandbox.
3. **Artifact path mismatch**: output artifacts are expected at paths that don't exist in the sandbox filesystem.
4. **No verification**: the E2B dispatch path (runner.py line 665) marks issues as "done" on successful exit code without running any quality gates through the `Verifier`.

**Config:** defaults to `workcell_provider: "local"` in `.cyntra/config.yaml`. The E2B path is only entered when explicitly configured.

---

## 5. Ralph Integration (`core/ralph.py`, 827 lines + 4 modules, 3,025 lines total)

Circuit breaker and cost control system for autonomous loop safety.

**Components:**
| Module | Lines | File |
|--------|------:|------|
| Ralph integration | 827 | `core/ralph.py` |
| Circuit breaker | 654 | `core/circuit_breaker.py` |
| Response analyzer | 646 | `core/response_analyzer.py` |
| Session manager | 459 | `core/session_manager.py` |
| Rate limiter | 439 | `core/rate_limiter.py` |

**Capabilities:**
- **Circuit breaker** (`CircuitBreaker`): detects stagnation (repeated failures on the same issue) and trips to `CircuitState.OPEN` to stop wasting compute. Configurable failure threshold, half-open probing, and reset conditions.
- **Response analyzer** (`ResponseAnalyzer`): parses adapter output for completion signals (`CompletionSignal`) and produces `AnalysisResult` to determine if a task is genuinely complete vs. looping.
- **Rate limiter** (`RateLimiter`): enforces API quota limits per toolchain, with configurable windows and backoff.
- **Session manager** (`SessionManager`): tracks execution sessions for context continuity across retries.

**Configuration:** loaded from `.cyntra/config.yaml` under the `ralph` key.

---

## 6. Skills System (`domain/skills/`, ~20,500 lines)

### 6.1 Infrastructure (594 lines)

| File | Lines | Purpose |
|------|------:|---------|
| `registry.py` | 114 | Skill discovery and registration |
| `runner.py` | 221 | Skill execution engine |
| `spec.py` | 259 | Skill specification schema |

The infrastructure is solid: skills are discovered by convention (Python files in subdirectories), registered with metadata, and executed through a uniform runner interface.

### 6.2 Skill Categories and Status

**Development skills** (`skills/development/`, 19 files):
Working: `analyze-diff`, `explain-failure`, `check-coverage`, `find-tests`, `gen-fixtures`, `systematic-debugging`, `brainstorm-design`, `subagent-driven-development`, `beads-graph-ops`, `workcell-lifecycle`, `telemetry-parser`, `trajectory-analyzer`.
Scaffolded/partial: `quality-gate-runner`, `schema-roundtrip-test`, `cyntra-schema-validator`, `cyntra-rollout-builder`, `deterministic-test-suite`, `integration-smoke-test`, `visual-qa`, `dynamics-reporter`.

**Dynamics skills** (`skills/dynamics/`, 6 files):
All scaffolded: `cyntra-dynamics-ingest`, `state-hasher-t1`, `transition-probability-estimator`, `detailed-balance-verifier`, `action-metric-calculator`, `potential-fitter`.

**Fab skills** (`skills/fab/`, 11 files):
Mix of implemented and scaffolded: `blender-deterministic-render`, `lookdev-render-harness`, `godot-integration-validator`, `sverchok-scaffold-generator`, `material-library-sampler`, `deterministic-world-builder`, `asset-repair-playbook`, `fab-world-stage-runner`, `asset-proof-packager`, `multi-signal-critic`, `fab-gate-evaluator`.

**Search skills** (`skills/search/`, 5 files):
Implemented: `firecrawl-search`, `firecrawl-scrape`, `firecrawl-extract`, `firecrawl-crawl`, `web-research`.

**Audio skills** (`skills/audio/`, 9 files):
Mix of implemented and scaffolded. Largest files: `audio-scene-builder` (1,156 lines), `voice-generator` (1,121 lines), `music-generator` (991 lines).

---

## 7. Cognition Layer (Self-Improvement)

The entire cognition layer is code-complete but has never been run with real data. Total: ~16,197 lines across four subsystems.

### 7.1 Dynamics (`cognition/dynamics/`, 1,932 lines)

Models the kernel's execution as a discrete dynamical system.

| File | Lines | Purpose |
|------|------:|---------|
| `transition_db.py` | 673 | SQLite-backed transition probability storage |
| `transition_logger.py` | 484 | Records state transitions from kernel events |
| `balance.py` | 348 | Detailed balance verification (Markov chain analysis) |
| `potential.py` | 133 | Potential function fitting |
| `report.py` | 136 | Dynamics summary reports |
| `action.py` | 90 | Action metric calculations |
| `state_t1.py` | 67 | State hashing to ~50 distinct states (T1 abstraction) |

**Status:** All code is importable. `state_t1.py` reduces kernel state to ~50 distinct buckets -- coarse but functional. The `TransitionDB` is SQLite-backed and ready to store data. The transition logger hooks into kernel events. No transitions have ever been recorded because the dynamics ingest pipeline has not been triggered.

### 7.2 Evolution (`cognition/evolve/`, 3,848 lines)

Evolutionary optimization of kernel parameters (prompt templates, routing weights, gate thresholds).

| File | Lines | Purpose |
|------|------:|---------|
| `skill_evolution.py` | 727 | Skill-level evolution with genetic operators |
| `curriculum.py` | 557 | Curriculum learning for progressive difficulty |
| `transfer.py` | 516 | Cross-skill transfer learning |
| `ultrathink_integration.py` | 475 | Deep reasoning integration |
| `loop.py` | 311 | Main evolution loop |
| `trace_informed_mutation.py` | 285 | Mutation guided by execution traces |
| `kernel_eval.py` | 283 | Kernel configuration evaluation |
| `selection.py` | 164 | Selection operators (tournament, Pareto) |
| `mutation.py` | 155 | Mutation operators |
| `evaluation.py` | 140 | Fitness evaluation functions |
| `genome.py` | 68 | Genome representation |
| `pareto.py` | 58 | Pareto front calculations |
| `bench.py` | 42 | Benchmark harness |
| `reflect.py` | 22 | Post-generation reflection |

**Status:** Code-complete, never run. The evolution loop needs benchmark definitions (fitness functions) to evaluate genome candidates. The `benches/` directory contains only a `toy.py` placeholder (43 lines). Without benchmarks, the evolution loop cannot produce meaningful results.

### 7.3 Sleeptime (`cognition/sleeptime/`, 1,588 lines)

Background consolidation during idle periods.

| File | Lines | Purpose |
|------|------:|---------|
| `orchestrator.py` | 890 | Main sleeptime lifecycle management |
| `config.py` | 288 | Configuration and thresholds |
| `context_injector.py` | 200 | Injects consolidated context into future tasks |
| `hooks.py` | 194 | Event hooks for triggering consolidation |

**Status:** The most production-ready of the self-improvement subsystems. The orchestrator tracks completion counts and idle time, triggers consolidation when thresholds are met, and runs a skill pipeline (ingest -> distill -> write). The context injector can feed consolidated patterns back into task manifests. However, it depends on the dynamics and memory subsystems having data, which they currently do not.

### 7.4 Memory System (`cognition/memory/`, 8,829 lines)

Structured memory storage, retrieval, and consolidation.

| File | Lines | Purpose |
|------|------:|---------|
| `store.py` | 1,099 | Main memory store |
| `database.py` | 636 | SQLite-backed persistence |
| `events.py` | 421 | Memory event handling |
| `handlers.py` | 489 | Event-to-memory handlers |
| `linking.py` | 437 | Memory link graph |
| `consolidation.py` | 333 | Memory consolidation pipeline |
| `composer.py` | 335 | Memory composition for context |
| `scoring.py` | 137 | Relevance scoring |
| `surfacing.py` | 292 | Memory surfacing for tasks |
| `observations.py` | 267 | Observation extraction |
| `extraction.py` | 320 | Pattern extraction from traces |
| `vector_ops.py` | 283 | Vector operations for similarity |
| `collective.py` | 305 | Collective memory across agents |
| `models.py` | 326 | Memory data models |
| `sleeptime.py` | 420 | Sleeptime integration |
| `trinkets/` | ~607 | Specialized memory blocks (patterns, playbook, codebase, failures, task context, dynamics) |
| `membox/` | ~1,422 | Advanced memory organization (trace weaver, topic loom, gates, retrieval, membox store) |

**Status:** Code-complete with a sophisticated architecture. The store, database, and linking code are fully implemented. Trinkets provide specialized memory types. The membox subsystem adds advanced organization with trace weaving and topic clustering. No memory has ever been written because no kernel runs have completed the full ingest pipeline.

**Critical missing implementations for the self-improvement loop to close:**
- `pattern-distiller` skill: extracts patterns from execution traces.
- `memory-block-writer` skill: persists distilled patterns to memory.
- `memory-consolidator` skill: merges and prunes memory over time.

---

## 8. Infrastructure

### 8.1 CLI (`infra/cli/main.py`, 8,181 lines)

Single monolithic file implementing the full `cyntra` CLI. Uses Click for command groups.

**Key commands:** `run` (with `--once`, `--watch`), `status`, `workcell ls`, `workcell clean`, `keys generate`, `api`, and many more.

### 8.2 API Server (`infra/api/server.py`, 254 lines)

FastAPI server for external access. Endpoints for status, issue management, and run triggering. Documented at `http://localhost:8080/docs`.

### 8.3 MCP Server (`infra/mcp/server.py`)

MCP tool server for Claude Code integration.

**Known bug:** `.mcp.json` (line 12) specifies module path `cyntra.mcp.server` but the actual module lives at `cyntra.infra.mcp.server`. The `cyntra.mcp` package does not exist. The server will fail to start with `ModuleNotFoundError`.

---

## 9. Data Flow (Complete)

### 9.1 Normal Execution Path

```
.beads/issues.jsonl
    |
    v
[1] StateManager.load_graph()
    - Reads issues.jsonl + deps.jsonl
    - Builds BeadsGraph (issues + dependency edges)
    - Reads ephemeral state from .cyntra/state/
    |
    v
[2] Scheduler.schedule(graph, signals)
    - Filters to ready set (status=ready, deps satisfied, not running)
    - Computes critical path via topological sort + SIZE_TO_HOURS weighting
    - Applies priority adjustments from memory/dynamics signals
    - Packs into parallel lanes (up to max_concurrent_workcells)
    - Flags high-risk issues for speculate+vote
    - Returns SchedulePlan
    |
    v
[3] Dispatcher.dispatch(plan)
    - For each issue in plan:
      a. WorkcellManager.create() -> git worktree add
      b. Write ToolchainManifest (TaskSpec + RuntimeConfig + SecurityPolicy)
      c. Route to adapter via ordered_toolchain_candidates()
         - Checks dk_tool_hint label first
         - Falls back to risk/size-based routing
      d. Adapter.execute_sync(workcell_path, manifest)
    - Returns list[DispatchResult]
    |
    v
[4] Adapter execution (subprocess)
    - Invokes CLI: claude/codex/opencode/crush
    - Runs inside git worktree directory
    - Agent reads manifest, modifies code, commits
    - Adapter parses output -> PatchProof (diff stats, files modified, exit code)
    |
    v
[5] Verifier.verify(workcell_path, proof)
    a. Forbidden path check: validates diff against path patterns
    b. Diff gates: patch size limits, file count limits
    c. Code gates: pytest, mypy, ruff (via GateRunner)
    d. Fab gates: fab-gate with YAML config (for asset tasks)
    e. Returns VerificationResult
    |
    v
[6] Success path (VerificationResult.all_passed == True):
    - git merge --no-ff from workcell branch to main
    - StateManager.update_issue_status(id, "done")
    - WorkcellManager.cleanup() -> archive logs, remove worktree
    - Ralph.after_execution(success=True)
    - EventEmitter.emit("issue.completed")
    |
    v
[7] Failure path (VerificationResult.all_passed == False):
    - Increment issue attempt count
    - Generate repair hints from gate failure output
    - Attach next-steps to issue metadata
    - If attempts < max_retries:
        - StateManager.update_issue_status(id, "ready")  # retry
        - Memory-informed retry: surfaced relevant past failures
    - If attempts >= max_retries:
        - Escalate: add "needs-human" tag
        - Optionally create child fix issue
    - WorkcellManager.cleanup()
    - Ralph.after_execution(success=False)
```

### 9.2 Speculate+Vote Path

```
[Scheduler flags issue for speculation]
    |
    v
[Dispatcher creates N workcells for the same issue]
    - Each workcell gets a different toolchain (e.g., claude, codex, opencode)
    - All run in parallel via asyncio.gather()
    |
    v
[Each adapter runs independently]
    - Returns DispatchResult with PatchProof
    |
    v
[Verifier.vote(candidates)]
    - Runs verification gates on each candidate
    - Scores using weighted multi-signal:
        - Gate pass/fail (heaviest weight)
        - Diff quality (smaller patches preferred)
        - Code metrics (test coverage delta)
        - Memory signals (pattern match to past successes)
    - Selects winner with highest composite score
    - Returns SpeculateResult with winner + all candidates
    |
    v
[Winner merged, losers discarded]
    - Winner workcell merged via git merge --no-ff
    - All workcells cleaned up
```

---

## 10. Key Design Decisions

### Subprocess CLI invocation (not direct API calls)
Adapters invoke `claude`, `codex`, `opencode`, and `crush` as subprocess commands rather than calling provider APIs directly. This means:
- The kernel has zero direct dependency on any LLM SDK.
- Any CLI-compatible tool can be added as an adapter.
- Adapter code focuses on process management and output parsing.
- Downside: relies on CLI availability and correct PATH setup.

### Git worktrees for isolation (not containers)
Workcells use `git worktree add` rather than Docker containers or VMs. This provides:
- Sub-second creation time (vs. seconds for containers).
- Full access to the repo's git history and branches.
- Native filesystem performance (no bind-mount overhead).
- Template-based scoping for context control.
- Cleanup via `git worktree remove` + archive.
- Downside: no process isolation -- a rogue agent can read/write anywhere on disk.

### Ephemeral running state
Transient state (which issues are currently running, workcell assignments) is stored in `.cyntra/state/` which is gitignored. This avoids:
- Dirtying the git repo with status changes during execution.
- Merge conflicts from concurrent kernel instances.
- Bloating commit history with ephemeral metadata.

### Optimistic locking
Issues carry a `version` field. State updates check the version before writing and raise `VersionConflictError` on mismatch. This prevents lost-update problems when multiple kernel instances or concurrent dispatch cycles modify the same issue.

### fcntl.flock() for process-level safety
File-level locking via `fcntl.flock()` (Unix) provides cross-process safety for concurrent writes to Beads state files. Combined with `threading.Lock()` for in-process thread safety.

### Ralph circuit breaker for cost control
The Ralph integration prevents runaway compute costs by:
- Tripping the circuit breaker after N consecutive failures on the same issue.
- Rate-limiting API calls per toolchain.
- Analyzing responses for stagnation signals (looping, no progress).
- Managing sessions for context continuity across retries.

---

## 11. Known Bugs and Technical Debt

| ID | Severity | Component | Description | Location |
|----|----------|-----------|-------------|----------|
| B1 | Medium | MCP Config | `.mcp.json` specifies `cyntra.mcp.server` but module is at `cyntra.infra.mcp.server` | `.mcp.json:12` |
| B2 | Low | OpenCode Adapter | Double-escaped regex in `_parse_diff_stats()`: `\\d` matches literal backslash-d, not digits | `adapters/opencode.py:434-436` |
| B3 | High | E2B Provider | Empty sandbox -- no code transferred into VM | `providers/e2b/provider.py` |
| B4 | High | E2B Provider | Verification skipped entirely on E2B path | `runner.py:665` |
| B5 | High | E2B Provider | Environment variables not forwarded to sandbox | `providers/e2b/provider.py` |
| B6 | Medium | E2B Provider | Artifact path mismatch between host and sandbox | `providers/e2b/provider.py` |
| B7 | Low | Dynamics | State T1 abstraction too coarse (~50 distinct states) | `dynamics/state_t1.py` |
| B8 | N/A | CLI | Monolithic 8,181-line file, should be split into subcommand modules | `infra/cli/main.py` |
| B9 | N/A | Skills | ~31 of 74 skill files are scaffolded stubs | `domain/skills/` |
| B10 | N/A | Cognition | All four subsystems code-complete but zero runtime data | `cognition/` |

---

## 12. File Index

Complete listing of primary source files reviewed:

```
kernel/src/cyntra/
  core/
    scheduler/scheduler.py          870 lines   Production
    dispatcher/dispatcher.py      1,121 lines   Production
    runner/runner.py              2,927 lines   Production
    verifier/verifier.py         1,991 lines   Production
    adapters/
      claude.py                     984 lines   Functional
      codex.py                      778 lines   Functional
      opencode.py                   535 lines   Functional (bug)
      crush.py                      629 lines   Functional
    state/manager.py              1,159 lines   Production
    workcell/manager.py             457 lines   Production
    gates/runner.py                 483 lines   Production
    providers/e2b/provider.py       606 lines   Wired only
    ralph.py                        827 lines   Production
    circuit_breaker.py              654 lines   Production
    rate_limiter.py                 439 lines   Production
    response_analyzer.py            646 lines   Production
    session_manager.py              459 lines   Production
  cognition/
    dynamics/                     1,932 lines   Code-complete, no data
    evolve/                       3,848 lines   Code-complete, never run
    sleeptime/                    1,588 lines   Near-production
    memory/                       8,829 lines   Code-complete, no data
  domain/
    skills/                      20,513 lines   Partial (infrastructure solid)
  infra/
    cli/main.py                   8,181 lines   Functional
    api/server.py                   254 lines   Functional
    mcp/server.py                 varies        Functional (config bug)
```
