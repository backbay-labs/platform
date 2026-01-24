# BAIA Immersive UI Redesign - Parallel Executor

> **Master skill for launching BAIA Immersive UI phases in parallel worktrees**

## Overview

Transform BAIA from a form-based UI into an immersive experience where "the void breathes through every pixel." This executor launches all 4 phases in parallel isolated worktrees.

**Design Document:** `docs/plans/2026-01-24-baia-immersive-ui-redesign.md`

## Phases

| Phase | Skill | Description | Duration |
|-------|-------|-------------|----------|
| A | `/baia-immersive-phase-a` | Ambient Foundation - particles, breathing, glass panels | 2-3 days |
| B | `/baia-immersive-phase-b` | Control Transformation - OrbSelector, EpochSlider, RuneToggle | 3-4 days |
| C | `/baia-immersive-phase-c` | Input & Canvas Polish - WhisperInput, enhanced SigilCanvas | 2-3 days |
| D | `/baia-immersive-phase-d` | Audio-Visual & Polish - audio reactivity, micro-interactions | 2-3 days |

## Phase Dependencies

```
Phase A (Ambient Foundation)
    │
    ├─────────────────┬─────────────────┐
    ▼                 ▼                 ▼
Phase B         Phase C           Phase D
(Controls)      (Input/Canvas)    (Audio-Visual)
    │                 │                 │
    └─────────────────┼─────────────────┘
                      ▼
              Integration & E2E
```

**A must complete before B, C, D** (they depend on glass panel + particles foundation)
**B, C, D can run in parallel** after A completes

## Execution Pattern

```
Main Session (This Skill)
    │
    ├── [Sequential] Worktree: .worktrees/baia-immersive-a
    │       └── Phase A: Ambient Foundation
    │
    └── [After A completes, Parallel]
            ├── Worktree: .worktrees/baia-immersive-b
            │       └── Phase B: Controls
            │
            ├── Worktree: .worktrees/baia-immersive-c
            │       └── Phase C: Input/Canvas
            │
            └── Worktree: .worktrees/baia-immersive-d
                    └── Phase D: Audio-Visual
```

## Usage

```bash
# Execute all phases (A sequential, then B/C/D parallel)
/baia-immersive

# Execute specific phases
/baia-immersive a        # Just ambient foundation
/baia-immersive b c d    # Just control/input/audio phases
/baia-immersive all      # All phases with dependency ordering
```

## Procedure

### Step 1: Setup Feature Branch

```bash
git checkout main
git pull origin main
git checkout -b feature/baia-immersive-ui
```

### Step 2: Execute Phase A (Foundation - Required First)

1. Create worktree for Phase A:
```bash
git worktree add .worktrees/baia-immersive-a feature/baia-immersive-a
```

2. Launch Phase A skill in background:
```
Use Task tool with subagent_type="general-purpose" and run_in_background=true
Prompt: "Execute /baia-immersive-phase-a skill in worktree .worktrees/baia-immersive-a"
```

3. Wait for Phase A completion (check TaskOutput periodically)

### Step 3: Execute Phases B, C, D (Parallel)

After Phase A completes, launch all three in parallel:

```bash
# Create worktrees
git worktree add .worktrees/baia-immersive-b feature/baia-immersive-b
git worktree add .worktrees/baia-immersive-c feature/baia-immersive-c
git worktree add .worktrees/baia-immersive-d feature/baia-immersive-d
```

Launch 3 background agents simultaneously (single message, multiple Task tool calls):
- Phase B: `/baia-immersive-phase-b`
- Phase C: `/baia-immersive-phase-c`
- Phase D: `/baia-immersive-phase-d`

### Step 4: Integration

After all phases complete:

1. Merge feature branches:
```bash
git checkout feature/baia-immersive-ui
git merge feature/baia-immersive-a
git merge feature/baia-immersive-b
git merge feature/baia-immersive-c
git merge feature/baia-immersive-d
```

2. Run E2E validation:
```bash
/baia-immersive-e2e
```

### Step 5: Cleanup

```bash
git worktree remove .worktrees/baia-immersive-a
git worktree remove .worktrees/baia-immersive-b
git worktree remove .worktrees/baia-immersive-c
git worktree remove .worktrees/baia-immersive-d
```

## Success Criteria

- [ ] Phase A: Particles visible, container breathing, glass sidebar
- [ ] Phase B: All controls transformed (orbs, slider, runes)
- [ ] Phase C: WhisperInput floating, SigilCanvas enhanced
- [ ] Phase D: Audio-reactive particles, micro-interactions
- [ ] Integration: All features work together
- [ ] E2E: Full flow (input → generate → activate) works
- [ ] Performance: 60fps sustained

## Output Files

Each phase agent writes to:
- `/private/tmp/claude/-Users-connor-Medica-glia-fab/tasks/[agent-id].output`

Monitor with:
```bash
tail -f /private/tmp/claude/-Users-connor-Medica-glia-fab/tasks/*.output
```
