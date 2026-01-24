# BAIA Phase 1: Living World

> **Epoch Engine completion, UI theming, atmosphere audio**

## Overview

Complete the Epoch Engine system that provides the living global aesthetic. Everyone experiences the same epoch simultaneously.

**Duration:** 4-6 weeks equivalent work
**Working directory:** `.worktrees/baia-phase-1`
**Branch:** `feature/baia-phase1-living-world`

## Prerequisites

- Phase 0 merged (epoch types, state, CSS vars already exist in `src/lib/epoch/`)
- Run tests: `bun test src/lib/epoch --no-watch` (should pass)

## Workstreams (Execute in Parallel with Subagents)

### Workstream 1A: Epoch Evolution Algorithm

**Location:** `apps/backbay/services/bff/src/modules/epoch/`

Create the continuous epoch drift system:

```typescript
// evolution.ts
interface EpochEvolutionConfig {
  driftRate: number;        // How fast parameters change
  influenceWeight: number;  // User behavior influence
  anchorBlend: number;      // Designer keyframe influence
  signalReactivity: number; // External signal sensitivity
}

// Every 5 minutes:
// 1. DRIFT - Apply procedural noise to all parameters
// 2. INFLUENCE - Weight toward what users are creating
// 3. ANCHOR - Blend toward curated epoch keyframes
// 4. REACT - Ingest external signals (lunar, sentiment)
// 5. BLEND - Weighted combination, smooth interpolation
```

Tasks:
1. Create `EpochEvolver` class with evolution algorithm
2. Add Prisma schema for `epoch_snapshots` table
3. Create cron job / interval for evolution tick
4. Add WebSocket broadcast for epoch changes
5. Tests for evolution determinism

### Workstream 1B: Epoch UI Theming

**Location:** `apps/backbay/client/web/src/lib/epoch/`

Extend CSS variable system to full theming:

```typescript
// theme.ts - Extend existing css.ts
interface EpochTheme {
  // Extend existing --epoch-* variables
  typography: {
    fontFamily: string;
    fontWeight: number;
    letterSpacing: string;
  };
  motion: {
    easing: string;
    duration: string;
    intensity: number;
  };
  effects: {
    blur: number;
    glow: number;
    grain: number;
  };
}
```

Tasks:
1. Extend CSS variable generation with typography, motion, effects
2. Create `EpochThemeProvider` React context
3. Add epoch-aware styled components
4. Create theme transition animations (smooth crossfade)
5. Add epoch indicator UI component

### Workstream 1C: Reality Signals

**Location:** `apps/backbay/services/bff/src/modules/epoch/signals/`

Integrate external signals into epoch:

```typescript
// signals/lunar.ts - Lunar phase calculation (already in state.ts, move to BFF)
// signals/time.ts - Time of day influence
// signals/collective.ts - Aggregate user creation patterns
```

Tasks:
1. Move lunar calculation to BFF (server-side)
2. Add time-of-day signal (morning/afternoon/evening/night)
3. Create collective signal aggregator (count creations, dominant traits)
4. Add signal API endpoint: `GET /api/epoch/signals`
5. Tests for signal calculation

### Workstream 1D: Epoch Atmosphere Audio

**Location:** `apps/backbay/client/web/src/lib/epoch/audio/`

Create ambient audio bed that changes with epoch:

```typescript
// atmosphere.ts
interface EpochAtmosphere {
  droneFrequency: number;  // Base frequency from mood.tempo_bpm
  filterCutoff: number;    // From mood.light_dark
  reverbMix: number;       // From mood.energy
  textureUrl?: string;     // Optional streaming texture
}
```

Tasks:
1. Create `EpochAtmosphere` audio synthesis (Web Audio)
2. Add smooth crossfade between atmosphere states
3. Create `useEpochAtmosphere` hook
4. Add volume/mute controls
5. Tests for audio parameter mapping

### Workstream 1E: Time Travel (Read-Only)

**Location:** `apps/backbay/client/web/src/components/apps/Baia/EpochTimeline.tsx`

Allow users to view past epochs:

Tasks:
1. Add `GET /api/epoch/history` endpoint (daily snapshots)
2. Create `EpochTimeline` UI component
3. Add "tune to past epoch" mode (read-only aesthetic)
4. Historical sigils render in their birth epoch
5. Add "return to now" control

## Execution Pattern

Use subagent-driven-development:

```
For each workstream (1A, 1B, 1C, 1D, 1E):
  1. Dispatch implementer subagent
  2. Subagent implements with TDD
  3. Dispatch spec reviewer subagent
  4. Dispatch code quality reviewer subagent
  5. Mark workstream complete

After all workstreams:
  - Run full test suite
  - Use finishing-a-development-branch
```

## Success Criteria

- [ ] Epoch evolves every 5 minutes on server
- [ ] UI themes update automatically via WebSocket
- [ ] Lunar phase affects epoch parameters
- [ ] Atmosphere audio plays and responds to epoch
- [ ] Time travel shows historical epochs
- [ ] All tests pass (target: 50+ new tests)

## Commands

```bash
# Setup worktree
git worktree add .worktrees/baia-phase-1 -b feature/baia-phase1-living-world

# Run tests
cd .worktrees/baia-phase-1/apps/backbay/client/web
bun test src/lib/epoch --no-watch

# BFF tests
cd .worktrees/baia-phase-1/apps/backbay/services/bff
bun test --no-watch
```
