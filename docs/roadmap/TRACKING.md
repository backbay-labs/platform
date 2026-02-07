# Cyntra Kernel - Implementation Tracker

> Last updated: 2026-02-06
> Source: 7-agent deep code review + roadmap documentation

## Status Legend

| Icon | Meaning |
|------|---------|
| :x: | Not started |
| :construction: | In progress |
| :white_check_mark: | Complete |
| :no_entry: | Blocked |

---

## Phase 0: Local Autonomy (Target: Today)

Goal: Get `cyntra run --once` executing real workcells on this machine.

| # | Task | Priority | Effort | Status | Notes |
|---|------|----------|--------|--------|-------|
| 0.1 | Fix `.mcp.json` module path (`cyntra.mcp.server` -> `cyntra.infra.mcp.server`) | P0 | 1 min | :white_check_mark: | BUG-001. Fixed. |
| 0.2 | Fix OpenCode adapter double-escaped regex in `_parse_diff_stats` | P0 | 1 min | :white_check_mark: | BUG-005. Fixed 3 regexes. |
| 0.3 | Verify `uv sync --project kernel` succeeds | P0 | 2 min | :white_check_mark: | 366 packages resolved, 39 installed |
| 0.4 | Verify API keys are set (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) | P0 | 1 min | :white_check_mark: | OPENAI_API_KEY set. ANTHROPIC_API_KEY missing (not blocking - codex is default) |
| 0.5 | Verify at least one CLI tool installed (`claude-code` or `codex`) | P0 | 2 min | :white_check_mark: | Both installed: claude at ~/.local/bin/claude, codex at ~/.bun/bin/codex |
| 0.6 | Validate `.beads/issues.jsonl` has schedulable ready issues | P0 | 5 min | :white_check_mark: | 10 ready issues available |
| 0.7 | Validate `.cyntra/config.yaml` is correct | P0 | 2 min | :white_check_mark: | Valid config, default routing to codex |
| 0.8 | Test `cyntra run --once --dry-run` | P0 | 5 min | :white_check_mark: | Scheduled 3 issues: feat-config-diff-tool, feat-gate-result-caching, lark-mvp |
| 0.9 | Execute `cyntra run --once` for real | P0 | 15 min | :x: | Ready to fire. Awaiting user go-ahead. |

---

## Phase 1: E2B Cloud Sandboxes (Target: This Week)

Goal: Workcells can execute in E2B cloud VMs with full verification.

### 1A: Critical Bug Fixes

| # | Task | Priority | Effort | Status | Depends On | File |
|---|------|----------|--------|--------|------------|------|
| 1.1 | Add `verifier.verify_async()` to `_dispatch_e2b_async` | P1 | 30 min | :white_check_mark: | - | `runner.py:663-860` - verification, gate_failed handler, `_verify_e2b_result`, `_handle_e2b_failure` |
| 1.2 | Fix env var persistence (use `envs` param instead of `export`) | P1 | 30 min | :white_check_mark: | - | `provider.py` - `_run_sandbox_cmd` helper + `_sandbox_envs` dict |
| 1.3 | Fix artifact path mismatch (`/workspace/output` vs `/home/user/workspace`) | P1 | 15 min | :white_check_mark: | - | `provider.py:64` - `WORKSPACE_BASE` constant, 6 refs updated |
| 1.3b | E2B auth injection (CLI OAuth creds into sandbox) | P1 | 2 hrs | :white_check_mark: | - | `provider.py`, `auth.py` (new) |
| 1.4 | Implement code transfer into sandbox | P1 | 2-3 hrs | :x: | - | `runner.py:629`, `provider.py` |
| 1.5 | Implement patch extraction from sandbox | P1 | 1-2 hrs | :x: | 1.4 | `provider.py` |

### 1B: Production Readiness

| # | Task | Priority | Effort | Status | Depends On | File |
|---|------|----------|--------|--------|------------|------|
| 1.6 | Create custom E2B template with toolchains pre-installed | P2 | 2 hrs | :x: | 1.4 | E2B dashboard |
| 1.7 | Handle `CommandExitException` in provider | P2 | 30 min | :x: | - | `provider.py` |
| 1.8 | Implement log streaming (replace placeholder) | P3 | 1 hr | :x: | - | `provider.py:493` |
| 1.9 | Implement artifact download (not just path recording) | P2 | 1 hr | :x: | 1.3 | `provider.py` |

---

## Phase 2: Hardening & Tech Debt (Target: This Week)

Goal: Clean up known issues that affect reliability.

| # | Task | Priority | Effort | Status | File |
|---|------|----------|--------|--------|------|
| 2.1 | Add `mcp` to optional dependency group | P1 | 5 min | :white_check_mark: | `pyproject.toml:146` |
| 2.2 | Move `e2b` from core deps to optional `[e2b]` extra | P2 | 15 min | :white_check_mark: | `pyproject.toml:44`, `runner.py:49-52` |
| 2.3 | Extract duplicated adapter methods to `AdapterBase` | P2 | 2-3 hrs | :white_check_mark: | 6 methods moved to base.py, ~385 lines removed across 4 adapters |
| 2.4 | Add deps.jsonl pruning to BeadGardener | P3 | 1 hr | :x: | `bead_gardener.py` |
| 2.5 | Add un-escalation flow (timeout-based retry) | P3 | 1-2 hrs | :x: | `runner.py`, `escalation.py` |
| 2.6 | Add orphaned workcell cleanup on kernel start | P3 | 1 hr | :x: | `runner.py` |
| 2.7 | Parse inline `blocked_by` from issues or remove dead field | P3 | 30 min | :white_check_mark: | Clarifying comment added. Only 1 superseded issue has it. deps.jsonl is SoT. |

---

## Phase 3: Activate Self-Improvement Loop (Target: Weeks)

Goal: Sleeptime pipeline runs, knowledge accumulates, prompts evolve.

### 3A: Bootstrap Data Pipeline

| # | Task | Priority | Effort | Status | Depends On |
|---|------|----------|--------|--------|------------|
| 3.1 | Run 20-50 workcell completions to seed `.cyntra/runs/` | P1 | Ongoing | :x: | Phase 0 |
| 3.2 | Verify rollout artifacts written correctly | P1 | 1 hr | :x: | 3.1 |
| 3.3 | Verify sleeptime auto-triggers after 5 completions | P1 | 1 hr | :x: | 3.1 |

### 3B: Implement Critical Sleeptime Skills

| # | Skill | Priority | Effort | Status | File |
|---|-------|----------|--------|--------|------|
| 3.4 | `pattern-distiller` | P1 | 4-6 hrs | :x: | `skills/sleeptime/` |
| 3.5 | `memory-block-writer` | P1 | 3-4 hrs | :x: | `skills/sleeptime/` |
| 3.6 | `memory-consolidator` | P1 | 3-4 hrs | :x: | `skills/sleeptime/` |
| 3.7 | `context-compressor` | P2 | 2-3 hrs | :x: | `skills/sleeptime/` |
| 3.8 | `strategic-forgetter` | P2 | 2-3 hrs | :x: | `skills/sleeptime/` |
| 3.9 | `rollout-reflector` (complete stub) | P2 | 2-3 hrs | :x: | `skills/evolution/` |

### 3C: Evolution & Dynamics

| # | Task | Priority | Effort | Status | Depends On |
|---|------|----------|--------|--------|------------|
| 3.10 | Define 10 standardized benchmark issues | P2 | 2 hrs | :x: | Phase 0 |
| 3.11 | Implement `evaluate_genome()` fitness function | P2 | 3-4 hrs | :x: | 3.10 |
| 3.12 | Run first evolution generation | P2 | 2 hrs | :x: | 3.11 |
| 3.13 | Enrich T1 state features (error types, tool patterns, complexity) | P3 | 4-6 hrs | :x: | 3.1 |
| 3.14 | Add LLM-driven mutation operators | P3 | 4-6 hrs | :x: | 3.12 |

---

## Phase 4: Scale (Target: Later)

| # | Task | Priority | Effort | Status | Notes |
|---|------|----------|--------|--------|-------|
| 4.1 | K8s deployment manifests for kernel | P3 | 4-6 hrs | :x: | Pod + PV for state |
| 4.2 | Self-hosted Modal/GPU pool provider | P3 | Days | :x: | For fab/ML workloads |
| 4.3 | Embedding-based cross-session retrieval | P3 | Days | :x: | Replace frequency counting |
| 4.4 | Multi-kernel coordination (swarm of kernels) | P4 | Weeks | :x: | Future architecture |

---

## Execution Log

| Date | Items Completed | Notes |
|------|-----------------|-------|
| 2026-02-06 | Roadmap docs created (00-07) | 7-agent review + 8-agent doc writing |
| 2026-02-06 | Phase 0 items 0.1-0.8 complete | P0 fixes applied, dry run succeeds, 3 issues scheduled |
| 2026-02-06 | Task 2.1 complete (mcp dep) | Added alongside P0 fixes |
| 2026-02-06 | E2B fixes 1.1-1.3 complete | Verification, env vars, artifact paths all fixed |
| 2026-02-06 | Phase 2 items 2.2, 2.3, 2.7 complete | e2b optional dep, adapter dedup (-385 lines), blocked_by comment |
| 2026-02-06 | All modified files pass syntax check | 7 files verified |
| 2026-02-06 | E2B auth injection implemented + validated | Claude (CLAUDE_CODE_OAUTH_TOKEN) + Codex (auth.json copy) both confirmed working in E2B sandbox |

---

## Quick Reference: What To Work On Next

**Right now:** Phase 0 items 0.1-0.9 (get the kernel running locally)
**This session:** Phase 1A items 1.1-1.3 (quick E2B fixes)
**This week:** Phase 1A items 1.4-1.5 (E2B code transfer + patch extraction)
**Ongoing:** Phase 3A (accumulate data once kernel is running)
