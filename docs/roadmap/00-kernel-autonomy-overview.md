# Cyntra Kernel Autonomy Roadmap

**Date:** 2026-02-06
**Status:** Active
**Author:** 7-Agent Deep Review

---

## Executive Summary

The Cyntra kernel is a Python orchestrator (~15,000 lines of production-grade code) that
schedules tasks from a work graph (Beads), dispatches them to isolated git worktree
sandboxes (Workcells) running various LLM toolchains, verifies results via quality gates,
and merges passing patches autonomously.

```
               Beads (.beads/issues.jsonl)
                         |
                    [ Scheduler ]
                         |
              risk/size/tag routing
                    /    |    \
            Codex  Claude  OpenCode  Crush
              \      |      /       /
               [ Workcell Pool ]
               (git worktrees)
                     |
              [ Quality Gates ]
              lint / type / test
                     |
               [ Verifier ]
                     |
              merge or repair
```

**Current state:** The core scheduling loop (scheduler, dispatcher, runner, verifier) is
**complete and can run today** with local worktrees. The E2B cloud sandbox integration is
architecturally wired but needs 4 bug fixes. The self-improvement layer (dynamics,
evolution, memory) is code-complete but has never been activated.

---

## System at a Glance

| Subsystem | Status | Lines | Notes |
|---|---|---|---|
| Core loop (scheduler/dispatcher/runner/verifier) | Production-grade | ~6,000 | No stubs, fully functional |
| Toolchain adapters (Claude, Codex, OpenCode, Crush) | Functional | ~2,000 | Subprocess CLI invocation |
| Quality gates | Functional | ~1,500 | 20+ gate types, registry-based |
| Speculate+vote | Implemented | ~800 | Weighted multi-signal scoring |
| Beads pipeline | 85% complete | ~1,200 | Optimistic locking, ephemeral state |
| E2B cloud sandboxes | Wired, 4 bugs | ~700 | See Phase 1 |
| Self-improvement (dynamics/evolution/memory) | Code-complete, never run | ~3,000 | See Phase 2 |
| Skills library | 21 of 52 implemented | ~2,500 | 31 scaffolded stubs |

---

## 4-Phase Roadmap

### Phase 0: Local Autonomy

**Effort:** ~30 minutes
**Prerequisite for:** Everything

The kernel can run autonomously on local worktrees today. Three quick fixes
and some environment setup are all that stand between the current codebase and
a working autonomous loop.

#### Steps

1. **Fix `.mcp.json` module path**

   The MCP server config points to a non-existent module:

   ```
   Current:  cyntra.mcp.server
   Correct:  cyntra.infra.mcp.server
   ```

   File: `/platform/.mcp.json`, line 12.

2. **Install dependencies**

   ```bash
   uv sync --project kernel --extra dev
   ```

3. **Set API keys**

   ```bash
   export ANTHROPIC_API_KEY="sk-ant-..."   # Claude adapter
   export OPENAI_API_KEY="sk-..."          # Codex adapter (optional)
   ```

   At minimum one toolchain API key is required. The routing config in
   `.cyntra/config.yaml` defaults to `codex`; override with
   `dk_tool_hint: claude` on beads or change the default route.

4. **Verify ready beads**

   There are 7+ beads in `ready` status in `.beads/issues.jsonl` right now,
   including smoke tests, feature work, and research tasks.

5. **Run the kernel**

   ```bash
   # Single pass - process one bead
   uv run --project kernel cyntra run --once

   # Continuous watch mode
   uv run --project kernel cyntra run --watch
   ```

#### What happens on `cyntra run --once`

```
1. Scheduler reads .beads/issues.jsonl
2. Filters for status=ready, not blocked
3. Routes bead to toolchain (codex/claude/opencode/crush)
4. Dispatcher creates git worktree (Workcell)
5. Runner invokes toolchain CLI as subprocess
6. Verifier runs quality gates (ruff, mypy, pytest)
7. On PASS: merge patch to main, mark bead done
8. On FAIL: repair loop (retry / next-steps / memory-informed retry)
9. On EXHAUST: escalate, mark bead needs-human
```

#### Exit criteria

- `cyntra run --once` completes a bead end-to-end
- Quality gates execute and return results
- Patch merges cleanly to main (or repair loop triggers)

---

### Phase 1: E2B Cloud Sandboxes

**Effort:** 2-3 sessions (this week)
**Depends on:** Phase 0
**Independent of:** Phase 2

E2B provides ephemeral cloud VMs for running workcells in isolation. The
integration is architecturally complete but has 4 bugs that prevent it from
working end-to-end.

#### Bug Fixes Required

| # | Bug | Location | Impact |
|---|---|---|---|
| 1 | **Empty sandbox** - no code is transferred into the E2B VM | `providers/e2b/provider.py` | Toolchain runs against empty directory |
| 2 | **Ephemeral env vars** - API keys not forwarded to sandbox | `providers/e2b/provider.py` | Toolchain auth fails inside VM |
| 3 | **Artifact path mismatch** - patch extraction looks in wrong directory | `providers/e2b/provider.py` | Completed patches are lost |
| 4 | **Verification skip** - E2B path bypasses quality gates entirely | `core/runner/runner.py:593-699` | Patches merge without verification |

#### Implementation Plan

1. **Code transfer** - Implement `git archive | tar` or `rsync` to populate
   the sandbox with the repo contents at the correct commit.

2. **Environment forwarding** - Pass `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`,
   and toolchain-specific env vars into the sandbox process environment.

3. **Patch extraction** - After toolchain completes, `git diff` inside the
   sandbox, transfer the patch back to the host, apply to worktree.

4. **Gate verification** - Wire the E2B execution path back into the standard
   `Verifier._run_gates()` pipeline instead of short-circuiting.

5. **Custom E2B template** - Create a template with Python, Node, Rust, and
   all toolchain CLIs pre-installed to reduce cold-start time.

#### Configuration

```yaml
# .cyntra/config.yaml
workcell_provider: "e2b"     # Switch from "local" to "e2b"
e2b:
  template: "cyntra-v1"      # Custom template with toolchains
  timeout: 1800              # 30 minutes per workcell
```

```bash
export E2B_API_KEY="e2b_..."
```

#### Exit criteria

- `cyntra run --once` with `workcell_provider: e2b` completes a bead
- Code is present in sandbox, toolchain runs, patch is extracted
- Quality gates run against the patch before merge

---

### Phase 2: Activate Compounding Loop

**Effort:** Weeks
**Depends on:** Phase 0 (data from completed workcells)
**Independent of:** Phase 1

The self-improvement layer (dynamics, evolution, memory) is code-complete
but has never been activated because it requires historical data from
completed workcell runs. This phase bootstraps that data and brings the
compounding loop online.

```
                    +------------------+
                    |  Workcell Runs   |
                    |  (20-50 needed)  |
                    +--------+---------+
                             |
                    telemetry + outcomes
                             |
              +--------------+---------------+
              |              |               |
     +--------v----+  +-----v------+  +-----v--------+
     |  Dynamics   |  | Evolution  |  |   Memory     |
     | (T1 states, |  | (genome    |  | (patterns,   |
     |  Markov     |  |  mutation, |  |  failures,   |
     |  chains)    |  |  fitness)  |  |  playbooks)  |
     +--------+----+  +-----+------+  +-----+--------+
              |              |               |
              +--------------+---------------+
                             |
                    improved routing,
                    prompts, strategies
                             |
                    +--------v---------+
                    |  Next Workcell   |
                    |  Runs Better     |
                    +------------------+
```

#### Bootstrapping Steps

1. **Seed data (20-50 completions)**

   Run Phase 0 repeatedly to accumulate workcell run telemetry. Each
   completed run produces:
   - Outcome (pass/fail/repair)
   - Duration, token usage, cost
   - Gate results and repair attempts
   - Toolchain and routing decisions

2. **Implement critical sleeptime skills (3 of 15)**

   The following skills are scaffolded but contain stub implementations.
   They are the minimum viable set for the compounding loop:

   | Skill | Purpose | Priority |
   |---|---|---|
   | `pattern-distiller` | Extract recurring success/failure patterns from run history | Critical |
   | `memory-block-writer` | Persist distilled patterns to kernel memory DB | Critical |
   | `memory-consolidator` | Merge, deduplicate, and prune memory blocks | Critical |

   The remaining 12 sleeptime skills (context-compressor, history-ingester,
   etc.) can be implemented incrementally as the data grows.

3. **Create evolution benchmarks**

   The evolution subsystem requires a fitness function to evaluate genome
   candidates. Create 10 standardized test issues spanning:
   - Trivial (docs-only, typo fix)
   - Simple (add a test, fix a lint warning)
   - Medium (implement a function, fix a bug)
   - Hard (refactor a module, fix a concurrency issue)

   Fitness = weighted score of (pass_rate, speed, cost, gate_score).

4. **Enrich T1 state features**

   The current T1 state abstraction is too coarse (~50 distinct states).
   Enrich with:
   - File-type distribution of the bead (py/ts/rs/md)
   - Historical pass rate for similar beads
   - Toolchain affinity scores
   - Time-of-day and queue-depth features

#### Exit criteria

- Memory DB has 100+ pattern blocks from real runs
- Evolution loop has evaluated at least 3 genome generations
- Routing accuracy improves measurably vs Phase 0 baseline

---

### Phase 3: Scale and Optimize

**Effort:** Ongoing
**Depends on:** Phase 2 (accumulated data and patterns)

This phase transitions from "it works" to "it works well at scale" with
infrastructure hardening, smarter mutation, and richer state modeling.

#### Infrastructure

- **K8s / Modal GPU pool** - Self-hosted option for compute-heavy workcells
  (Blender renders, ML model evaluation, large test suites)
- **Horizontal scaling** - Multiple kernel instances with distributed locking
  on beads state (optimistic locking already implemented)
- **Cost dashboards** - Ralph circuit breaker already tracks spend; add
  Grafana/Prometheus export for real-time monitoring

#### Intelligence

- **LLM-driven mutation operators** - Replace random genome mutation with
  LLM-guided prompt/strategy mutation informed by failure patterns
- **Embedding-based cross-session retrieval** - Use vector embeddings to
  find relevant memory blocks from past sessions, not just keyword matching
- **Richer Markov state space** - Expand T1 from ~50 to ~500 states with
  learned feature discretization from run telemetry

#### Robustness

- **Flaky gate detection** - Track gate result variance; auto-quarantine
  gates with >10% flake rate (infrastructure exists in `gates/flaky.py`)
- **Multi-repo support** - Extend workcell creation beyond single-repo to
  handle cross-repo beads (clusters, standalone repos)
- **Canary deployments** - Route 10% of beads through new genome candidates
  before promoting to default

#### Exit criteria

- Kernel sustains 10+ concurrent workcells across E2B and local providers
- Routing accuracy >80% (correct toolchain on first attempt)
- Mean time-to-merge for trivial beads <5 minutes

---

## Dependency Graph

```
Phase 0: Local Autonomy
  |
  +---> Phase 1: E2B Cloud Sandboxes (independent track)
  |
  +---> Phase 2: Activate Compounding Loop
            |
            +---> Phase 3: Scale & Optimize
```

Phase 0 is the prerequisite for everything. Phases 1 and 2 are **independent
tracks** that can proceed in parallel. Phase 3 depends on Phase 2 having
accumulated sufficient data for the optimization feedback loop.

---

## Environment Variables

| Variable | Required By | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | Phase 0+ | Claude adapter authentication |
| `OPENAI_API_KEY` | Phase 0+ | Codex / OpenCode adapter authentication |
| `E2B_API_KEY` | Phase 1+ | E2B cloud sandbox provisioning |
| `CYNTRA_CONFIG` | Optional | Override config path (default: `.cyntra/config.yaml`) |

---

## Key File Locations

| Path | Description |
|---|---|
| `.cyntra/config.yaml` | Kernel configuration (routing, gates, speculation) |
| `.beads/issues.jsonl` | Work graph - single source of truth for all tasks |
| `.mcp.json` | MCP server configuration (has known module path bug) |
| `kernel/src/cyntra/core/` | Core loop: scheduler, dispatcher, runner, verifier |
| `kernel/src/cyntra/core/adapters/` | Toolchain adapters (claude, codex, opencode, crush) |
| `kernel/src/cyntra/core/gates/` | Quality gate implementations and registry |
| `kernel/src/cyntra/core/providers/e2b/` | E2B cloud sandbox provider |
| `kernel/src/cyntra/core/state/` | Beads state management with optimistic locking |
| `kernel/src/cyntra/domain/skills/` | Skill library (52 defined, 21 implemented) |
| `kernel/src/cyntra/domain/skills/sleeptime/` | Self-improvement skills (need implementation) |
| `kernel/src/cyntra/infra/mcp/server.py` | MCP server (correct module path) |
| `.cyntra/runs/` | Run output archives |

---

## Companion Documents

| Document | Description |
|---|---|
| [01-architecture-status.md](01-architecture-status.md) | Current state of all kernel subsystems |
| [02-workcells-and-adapters.md](02-workcells-and-adapters.md) | Workcell lifecycle and toolchain adapter reference |
| [03-e2b-cloud-sandboxes.md](03-e2b-cloud-sandboxes.md) | E2B integration plan and bug details |
| [04-beads-and-quality-gates.md](04-beads-and-quality-gates.md) | Work graph and verification pipeline |
| [05-self-improvement-loop.md](05-self-improvement-loop.md) | Dynamics, evolution, and memory systems |
| [06-operational-runbook.md](06-operational-runbook.md) | How to run the kernel day-to-day |
| [07-known-bugs-and-tech-debt.md](07-known-bugs-and-tech-debt.md) | All identified issues and technical debt |

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Toolchain API rate limits during burst | Medium | Medium | Ralph circuit breaker already implemented; tune thresholds |
| Merge conflicts from concurrent workcells | High | Low | Optimistic locking + retry; max 3 concurrent workcells |
| E2B cold start latency | Medium | Low | Custom template pre-installs toolchains; reduce to <30s |
| Self-improvement loop diverges | Low | High | Evolution benchmarks provide fitness floor; manual review gate |
| Cost runaway from long-running workcells | Medium | Medium | Ralph spend limits + per-workcell timeout (default 30 min) |

---

## Glossary

| Term | Definition |
|---|---|
| **Bead** | A unit of work in the work graph (`.beads/issues.jsonl`). Has status, labels, routing hints. |
| **Workcell** | An isolated git worktree where a toolchain executes a bead. Cleaned up after completion. |
| **Gate** | A quality check (lint, typecheck, test, etc.) that must pass before a patch is accepted. |
| **Toolchain** | An LLM-powered code agent (Claude, Codex, OpenCode, Crush) invoked as a subprocess CLI. |
| **Speculate+Vote** | High-risk beads run on multiple toolchains in parallel; best passing result wins. |
| **Ralph** | Circuit breaker for cost control. Tracks API spend and halts execution if limits are exceeded. |
| **Dynamics** | Markov chain model of kernel state transitions, used for routing optimization. |
| **Evolution** | Genetic algorithm that mutates kernel strategies (prompts, routing weights, gate configs). |
| **Sleeptime** | Background skills that run between workcell executions to distill patterns and update memory. |
| **T1 State** | Discretized feature vector representing the current kernel + bead context for the Markov model. |
