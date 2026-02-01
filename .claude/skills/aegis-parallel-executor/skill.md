# Aegis Net Parallel Executor

> **Master skill for spawning parallel Aegis Net implementation sessions**

Execute Aegis Net verification market phases in parallel workstreams. Each workstream runs in its own git worktree with dedicated subagents.

## Usage

```
/aegis-parallel-executor [phases]
```

Examples:
- `/aegis-parallel-executor all` - Launch all remaining phases
- `/aegis-parallel-executor 1 2` - Launch Phase 1 and 2 only
- `/aegis-parallel-executor 3` - Launch Phase 3 only

## Available Phases

| Phase | Skill | Description | Status |
|-------|-------|-------------|--------|
| 1 | `/aegis-phase1` | Evidence Substrate - Benchmark corpus, verifier harness, reports | 70% done |
| 2 | `/aegis-phase2` | Verification Market - DA layer, task protocol, challenger incentives | Not started |
| 3 | `/aegis-phase3` | Capitalization - Loss curves, underwriting, governance | Not started |

## Execution Strategy

For each phase:
1. Create isolated git worktree: `.worktrees/aegis-phase-N`
2. Create feature branch: `feature/aegis-phase-N-<name>`
3. Dispatch subagent with phase skill
4. Subagent uses subagent-driven-development for rapid parallel execution
5. Each task within phase also uses subagents

## Parallel Execution Pattern

```
Main Session (this skill)
    │
    ├── Worktree: .worktrees/aegis-phase-1 (background agent)
    │       └── Subagent per task (parallel where independent)
    │
    ├── Worktree: .worktrees/aegis-phase-2 (background agent)
    │       └── Subagent per task
    │
    └── Worktree: .worktrees/aegis-phase-3 (background agent)
            └── Subagent per task
```

## Phase Dependencies

```
Phase 1 (Evidence Substrate)
    │
    ├── Must complete before Phase 2:
    │   - Benchmark corpus with 50+ bundles
    │   - Verification harness for 3+ job families
    │   - Published distributions (time-to-verify, cost ratios)
    │
    v
Phase 2 (Verification Market)
    │
    ├── Must complete before Phase 3:
    │   - Challenger participation measured
    │   - Rubber-stamping detection working
    │   - DA failures block settlement
    │   - Dispute rates stable enough to model
    │
    v
Phase 3 (Capitalization)
    └── Exit gate: Allocator can underwrite with measured metrics
```

## Prerequisites

- Phase 1 partial implementation merged (verify-corpus, benchmark corpus)
- Working directory: /Users/connor/Medica/glia-fab/kernel

## Key Source Files

| Component | Path |
|-----------|------|
| Three-Phase Plan | `docs/analysis/aegis-net/three-phase-plan.md` |
| Phase 1 Status | `docs/analysis/aegis-net/phase-1-status.md` |
| Bundle Spec | `docs/specs/backbay/proof-bundle.md` |
| Receipt Spec | `docs/specs/backbay/run-receipt.md` |
| Verifier | `kernel/src/cyntra/trust/primitives/verifier.py` |
| CLI | `kernel/src/cyntra/infra/cli/main.py` |

## Process

1. Parse requested phases from args
2. For each phase, in parallel:
   - Create worktree if not exists
   - Dispatch background agent with phase skill
3. Report launched agents and output file paths
4. Periodically check agent status with TaskOutput

## Important

- Phase 1 and 2 have hard dependencies; Phase 3 requires Phase 2 exit gate
- Each phase creates its own feature branch
- Use `TaskOutput` to monitor background agents
- Run `mise run test` in each worktree to verify changes
