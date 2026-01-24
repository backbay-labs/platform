# BAIA Parallel Executor

> **Master skill for spawning parallel BAIA implementation sessions**

Execute BAIA Living Sigil Network phases in parallel workstreams. Each workstream runs in its own git worktree with dedicated subagents.

## Usage

```
/baia-parallel-executor [phases]
```

Examples:
- `/baia-parallel-executor all` - Launch all remaining phases
- `/baia-parallel-executor 1 2` - Launch Phase 1 and 2 only
- `/baia-parallel-executor 3` - Launch Phase 3 only

## Available Phases

| Phase | Skill | Description |
|-------|-------|-------------|
| 1 | `/baia-phase1-epoch` | Living World - Epoch Engine, UI theming, atmosphere |
| 2 | `/baia-phase2-resonance` | Resonance - Registry, sync, forking, rituals |
| 3 | `/baia-phase3-manifest` | Manifestation - 3D mesh, sound layers, crystallization |
| 4 | `/baia-phase4-game` | Game Integration - Asset pipeline, abilities, familiars |

## Execution Strategy

For each phase:
1. Create isolated git worktree: `.worktrees/baia-phase-N`
2. Create feature branch: `feature/baia-phase-N-<name>`
3. Dispatch subagent with phase skill
4. Subagent uses subagent-driven-development for rapid parallel execution
5. Each task within phase also uses subagents

## Parallel Execution Pattern

```
Main Session (this skill)
    │
    ├── Worktree: .worktrees/baia-phase-1 (background agent)
    │       └── Subagent per task (parallel where independent)
    │
    ├── Worktree: .worktrees/baia-phase-2 (background agent)
    │       └── Subagent per task
    │
    ├── Worktree: .worktrees/baia-phase-3 (background agent)
    │       └── Subagent per task
    │
    └── Worktree: .worktrees/baia-phase-4 (background agent)
            └── Subagent per task
```

## Prerequisites

- Phase 0 merged to main (provenance, sound foundation, epoch types)
- Working directory: /Users/connor/Medica/glia-fab

## Process

1. Parse requested phases from args
2. For each phase, in parallel:
   - Create worktree if not exists
   - Dispatch background agent with phase skill
3. Report launched agents and output file paths
4. Periodically check agent status with TaskOutput

## Important

- All phases can run in parallel - they work on different subsystems
- Each phase creates its own feature branch
- Final integration happens after all phases complete
- Use `TaskOutput` to monitor background agents
