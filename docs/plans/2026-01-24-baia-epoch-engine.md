# BAIA Epoch Engine Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create the living global aesthetic system - EpochState types, client-side state management, and CSS variable theming.

**Architecture:** Create epoch module in `lib/epoch/` with state schema and CSS generation. Expose via `useEpoch` hook that provides current epoch and theme CSS variables.

**Tech Stack:** TypeScript, React hooks, CSS custom properties, vitest for testing.

---

## Overview

Phase 0 Epoch Engine (parallel workstream):
1. EpochState types matching design schema
2. Epoch state utilities (get current, snapshots)
3. CSS variable generation from epoch
4. Module barrel exports
5. useEpoch React hook
6. Integration with styled-components theme

## Files to Create (No Overlap with Phase 0 Foundation or Sound)

```
apps/backbay/client/web/src/
├── lib/epoch/
│   ├── types.ts              # EpochState, EpochPalette interfaces
│   ├── state.ts              # getCurrentEpoch, snapshot utilities
│   ├── css.ts                # Epoch → CSS variables
│   ├── index.ts              # Barrel exports
│   └── __tests__/
│       ├── types.test.ts
│       ├── state.test.ts
│       └── css.test.ts
└── hooks/
    ├── useEpoch.ts
    └── __tests__/
        └── useEpoch.test.ts
```

---

## Task 1: EpochState Types

**Files:**
- Create: `apps/backbay/client/web/src/lib/epoch/types.ts`
- Create: `apps/backbay/client/web/src/lib/epoch/__tests__/types.test.ts`

**Step 1: Write the failing test**

```typescript
// __tests__/types.test.ts
import { describe, it, expect } from 'vitest';
import type { EpochState, EpochPalette, EpochMood, GeometryBias } from '../types';
import { createDefaultEpoch, EPOCH_DEFAULTS } from '../types';

describe('Epoch Types', () => {
  describe('EpochState interface', () => {
    it('should accept valid epoch state', () => {
      const epoch: EpochState = {
        epoch_id: 'void-bloom-2026-q1',
        epoch_name: 'VOID BLOOM',
        epoch_day: 47,
        epoch_total_days: 90,
        palette: {
          primary: '#7b2cbf',
          secondary: '#5a189a',
          accent: '#e0aaff',
          void: '#010100',
          glow: '#7b2cbf66',
        },
        geometry_bias: {
          curves_vs_angles: 0.7,
          density: 0.5,
          symmetry_preference: 0.8,
          style_weights: { gothic: 0.4, circuit: 0.2, runic: 0.3, organic: 0.1 },
        },
        mood: {
          light_dark: 0.2,
          energy: 0.4,
          tempo_bpm: 52,
        },
        signals: {
          lunar_phase: 0.75,
          collective_creations_24h: 1234,
          dominant_traits_24h: ['eye', 'spiral'],
          reality_sentiment: 0.6,
        },
        updated_at: Date.now(),
        next_major_shift: Date.now() + 86400000,
      };

      expect(epoch.epoch_id).toBe('void-bloom-2026-q1');
      expect(epoch.palette.primary).toBe('#7b2cbf');
    });
  });

  describe('createDefaultEpoch', () => {
    it('should create valid default epoch', () => {
      const epoch = createDefaultEpoch();
      expect(epoch.epoch_id).toBeDefined();
      expect(epoch.palette).toBeDefined();
      expect(epoch.mood.tempo_bpm).toBeGreaterThan(0);
    });
  });

  describe('EPOCH_DEFAULTS', () => {
    it('should have valid default palette', () => {
      expect(EPOCH_DEFAULTS.palette.primary).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });
});
```

**Step 2: Run test to verify failure**

```bash
cd apps/backbay/client/web && bun test src/lib/epoch/__tests__/types.test.ts
```

**Step 3: Create types.ts**

```typescript
// types.ts
import type { SigilStyle, SpecialElement } from '../sigil/types';

export interface EpochPalette {
  primary: string;
  secondary: string;
  accent: string;
  void: string;
  glow: string;
}

export interface GeometryBias {
  curves_vs_angles: number;  // 0 = angular, 1 = curves
  density: number;           // 0-1
  symmetry_preference: number; // 0-1
  style_weights: Record<SigilStyle, number>;
}

export interface EpochMood {
  light_dark: number;  // 0 = dark, 1 = light
  energy: number;      // 0-1
  tempo_bpm: number;   // 40-120
}

export interface EpochSignals {
  lunar_phase: number;             // 0-1 (0 = new, 0.5 = full)
  collective_creations_24h: number;
  dominant_traits_24h: string[];
  reality_sentiment: number;       // 0-1
}

export interface EpochState {
  epoch_id: string;
  epoch_name: string;
  epoch_day: number;
  epoch_total_days: number;
  palette: EpochPalette;
  geometry_bias: GeometryBias;
  mood: EpochMood;
  signals: EpochSignals;
  updated_at: number;
  next_major_shift: number;
}

export const EPOCH_DEFAULTS: Omit<EpochState, 'epoch_id' | 'updated_at' | 'next_major_shift'> = {
  epoch_name: 'GENESIS',
  epoch_day: 1,
  epoch_total_days: 90,
  palette: {
    primary: '#d4a84b',
    secondary: '#a67c35',
    accent: '#f0d78c',
    void: '#0a0a0a',
    glow: '#d4a84b66',
  },
  geometry_bias: {
    curves_vs_angles: 0.5,
    density: 0.5,
    symmetry_preference: 0.5,
    style_weights: { gothic: 0.25, circuit: 0.25, runic: 0.25, organic: 0.25 },
  },
  mood: {
    light_dark: 0.3,
    energy: 0.5,
    tempo_bpm: 60,
  },
  signals: {
    lunar_phase: 0.5,
    collective_creations_24h: 0,
    dominant_traits_24h: [],
    reality_sentiment: 0.5,
  },
};

export function createDefaultEpoch(): EpochState {
  const now = Date.now();
  return {
    epoch_id: `genesis-${now}`,
    ...EPOCH_DEFAULTS,
    updated_at: now,
    next_major_shift: now + 7 * 24 * 60 * 60 * 1000,
  };
}
```

**Step 4: Run test to verify pass**

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/lib/epoch/
git commit -m "feat(baia-epoch): add EpochState types and defaults"
```

---

## Task 2: Epoch State Utilities

**Files:**
- Create: `apps/backbay/client/web/src/lib/epoch/state.ts`
- Create: `apps/backbay/client/web/src/lib/epoch/__tests__/state.test.ts`

**Step 1: Write failing test**

```typescript
// __tests__/state.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getCurrentEpoch, getEpochSnapshot, hashEpochState } from '../state';

describe('Epoch State Utilities', () => {
  describe('getCurrentEpoch', () => {
    it('should return current epoch state', async () => {
      const epoch = await getCurrentEpoch();
      expect(epoch.epoch_id).toBeDefined();
      expect(epoch.palette).toBeDefined();
    });
  });

  describe('getEpochSnapshot', () => {
    it('should return immutable snapshot', async () => {
      const epoch = await getCurrentEpoch();
      const snapshot = getEpochSnapshot(epoch);
      expect(snapshot.epoch_id).toBe(epoch.epoch_id);
      expect(Object.isFrozen(snapshot)).toBe(true);
    });
  });

  describe('hashEpochState', () => {
    it('should produce deterministic hash', () => {
      const epoch = createDefaultEpoch();
      const hash1 = hashEpochState(epoch);
      const hash2 = hashEpochState(epoch);
      expect(hash1).toBe(hash2);
    });

    it('should return 0x-prefixed hex string', () => {
      const epoch = createDefaultEpoch();
      const hash = hashEpochState(epoch);
      expect(hash).toMatch(/^0x[a-f0-9]{64}$/);
    });
  });
});
```

**Step 3: Create state.ts**

```typescript
// state.ts
import { createDefaultEpoch, type EpochState } from './types';

// In-memory epoch state (would come from BFF/API in production)
let currentEpoch: EpochState = createDefaultEpoch();

export async function getCurrentEpoch(): Promise<EpochState> {
  // TODO: Fetch from BFF WebSocket in production
  return currentEpoch;
}

export function getEpochSnapshot(epoch: EpochState): Readonly<EpochState> {
  return Object.freeze({ ...epoch });
}

export function hashEpochState(epoch: EpochState): `0x${string}` {
  // Canonical fields for hashing
  const canonical = {
    epoch_id: epoch.epoch_id,
    epoch_day: epoch.epoch_day,
    palette: epoch.palette,
    geometry_bias: epoch.geometry_bias,
    mood: epoch.mood,
  };

  const str = JSON.stringify(canonical, Object.keys(canonical).sort());

  // Simple hash for now (would use keccak256 in production)
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  const hex = Math.abs(hash).toString(16).padStart(64, '0');
  return `0x${hex}` as `0x${string}`;
}

// For testing/development
export function setCurrentEpoch(epoch: EpochState): void {
  currentEpoch = epoch;
}
```

**Step 5: Commit**

```bash
git commit -m "feat(baia-epoch): add epoch state utilities"
```

---

## Task 3: CSS Variable Generation

**Files:**
- Create: `apps/backbay/client/web/src/lib/epoch/css.ts`
- Create: `apps/backbay/client/web/src/lib/epoch/__tests__/css.test.ts`

**Step 1: Write failing test**

```typescript
// __tests__/css.test.ts
import { describe, it, expect } from 'vitest';
import { epochToCssVariables, applyEpochTheme } from '../css';
import { createDefaultEpoch } from '../types';

describe('Epoch CSS Generation', () => {
  describe('epochToCssVariables', () => {
    it('should generate CSS custom properties object', () => {
      const epoch = createDefaultEpoch();
      const vars = epochToCssVariables(epoch);

      expect(vars['--epoch-primary']).toBe(epoch.palette.primary);
      expect(vars['--epoch-secondary']).toBe(epoch.palette.secondary);
      expect(vars['--epoch-void']).toBe(epoch.palette.void);
    });

    it('should include mood variables', () => {
      const epoch = createDefaultEpoch();
      const vars = epochToCssVariables(epoch);

      expect(vars['--epoch-tempo']).toBe(`${epoch.mood.tempo_bpm}bpm`);
      expect(vars['--epoch-energy']).toBeDefined();
    });
  });

  describe('applyEpochTheme', () => {
    it('should set CSS variables on element', () => {
      const epoch = createDefaultEpoch();
      const element = document.createElement('div');

      applyEpochTheme(epoch, element);

      expect(element.style.getPropertyValue('--epoch-primary')).toBe(epoch.palette.primary);
    });
  });
});
```

**Step 3: Create css.ts**

```typescript
// css.ts
import type { EpochState } from './types';

export interface EpochCssVariables {
  '--epoch-primary': string;
  '--epoch-secondary': string;
  '--epoch-accent': string;
  '--epoch-void': string;
  '--epoch-glow': string;
  '--epoch-tempo': string;
  '--epoch-energy': string;
  '--epoch-light-dark': string;
  '--epoch-day': string;
  '--epoch-progress': string;
  [key: string]: string;
}

export function epochToCssVariables(epoch: EpochState): EpochCssVariables {
  return {
    // Palette
    '--epoch-primary': epoch.palette.primary,
    '--epoch-secondary': epoch.palette.secondary,
    '--epoch-accent': epoch.palette.accent,
    '--epoch-void': epoch.palette.void,
    '--epoch-glow': epoch.palette.glow,

    // Mood
    '--epoch-tempo': `${epoch.mood.tempo_bpm}bpm`,
    '--epoch-energy': epoch.mood.energy.toString(),
    '--epoch-light-dark': epoch.mood.light_dark.toString(),

    // Progress
    '--epoch-day': epoch.epoch_day.toString(),
    '--epoch-progress': (epoch.epoch_day / epoch.epoch_total_days).toFixed(3),

    // Geometry bias
    '--epoch-curves': epoch.geometry_bias.curves_vs_angles.toString(),
    '--epoch-density': epoch.geometry_bias.density.toString(),
  };
}

export function applyEpochTheme(epoch: EpochState, element: HTMLElement = document.documentElement): void {
  const vars = epochToCssVariables(epoch);
  Object.entries(vars).forEach(([key, value]) => {
    element.style.setProperty(key, value);
  });
}

export function removeEpochTheme(element: HTMLElement = document.documentElement): void {
  const props = [
    '--epoch-primary', '--epoch-secondary', '--epoch-accent',
    '--epoch-void', '--epoch-glow', '--epoch-tempo', '--epoch-energy',
    '--epoch-light-dark', '--epoch-day', '--epoch-progress',
    '--epoch-curves', '--epoch-density',
  ];
  props.forEach(prop => element.style.removeProperty(prop));
}
```

**Step 5: Commit**

```bash
git commit -m "feat(baia-epoch): add CSS variable generation from epoch"
```

---

## Task 4: Module Index

**File:** `apps/backbay/client/web/src/lib/epoch/index.ts`

```typescript
export * from './types';
export * from './state';
export * from './css';
```

**Commit:**

```bash
git commit -m "feat(baia-epoch): add barrel exports"
```

---

## Task 5: useEpoch Hook

**Files:**
- Create: `apps/backbay/client/web/src/hooks/useEpoch.ts`
- Create: `apps/backbay/client/web/src/hooks/__tests__/useEpoch.test.ts`

**Step 1: Write failing test**

```typescript
// __tests__/useEpoch.test.ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useEpoch } from '../useEpoch';

describe('useEpoch', () => {
  it('should return current epoch state', async () => {
    const { result } = renderHook(() => useEpoch());

    await waitFor(() => {
      expect(result.current.epoch).not.toBeNull();
    });

    expect(result.current.epoch?.epoch_id).toBeDefined();
  });

  it('should provide loading state', () => {
    const { result } = renderHook(() => useEpoch());
    expect(typeof result.current.isLoading).toBe('boolean');
  });

  it('should provide CSS variables', async () => {
    const { result } = renderHook(() => useEpoch());

    await waitFor(() => {
      expect(result.current.cssVariables).toBeDefined();
    });

    expect(result.current.cssVariables?.['--epoch-primary']).toBeDefined();
  });

  it('should provide epoch hash', async () => {
    const { result } = renderHook(() => useEpoch());

    await waitFor(() => {
      expect(result.current.epochHash).toBeDefined();
    });

    expect(result.current.epochHash).toMatch(/^0x/);
  });
});
```

**Step 3: Create useEpoch.ts**

```typescript
// useEpoch.ts
'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  getCurrentEpoch,
  getEpochSnapshot,
  hashEpochState,
  epochToCssVariables,
  applyEpochTheme,
  type EpochState,
  type EpochCssVariables,
} from '@/lib/epoch';

export interface UseEpochReturn {
  epoch: EpochState | null;
  epochHash: `0x${string}` | null;
  cssVariables: EpochCssVariables | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export interface UseEpochOptions {
  autoApplyTheme?: boolean;
  refreshInterval?: number;
}

export function useEpoch(options: UseEpochOptions = {}): UseEpochReturn {
  const { autoApplyTheme = true, refreshInterval = 5 * 60 * 1000 } = options;

  const [epoch, setEpoch] = useState<EpochState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setIsLoading(true);
      const current = await getCurrentEpoch();
      setEpoch(getEpochSnapshot(current));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch epoch');
    } finally {
      setIsLoading(false);
    }
  };

  // Initial fetch
  useEffect(() => {
    refresh();
  }, []);

  // Periodic refresh
  useEffect(() => {
    if (refreshInterval <= 0) return;
    const interval = setInterval(refresh, refreshInterval);
    return () => clearInterval(interval);
  }, [refreshInterval]);

  // Apply theme
  useEffect(() => {
    if (autoApplyTheme && epoch) {
      applyEpochTheme(epoch);
    }
  }, [autoApplyTheme, epoch]);

  const epochHash = useMemo(() => {
    return epoch ? hashEpochState(epoch) : null;
  }, [epoch]);

  const cssVariables = useMemo(() => {
    return epoch ? epochToCssVariables(epoch) : null;
  }, [epoch]);

  return {
    epoch,
    epochHash,
    cssVariables,
    isLoading,
    error,
    refresh,
  };
}

export default useEpoch;
```

**Step 5: Commit**

```bash
git commit -m "feat(baia-epoch): add useEpoch React hook"
```

---

## Task 6: Export from Hooks

Update `apps/backbay/client/web/src/hooks/index.ts` (create if needed):

```typescript
export { useEpoch, type UseEpochReturn, type UseEpochOptions } from './useEpoch';
```

**Commit:**

```bash
git commit -m "feat(baia-epoch): export useEpoch from hooks barrel"
```

---

## Test Commands

```bash
# All epoch tests
cd apps/backbay/client/web && bun test src/lib/epoch/

# Hook tests
cd apps/backbay/client/web && bun test src/hooks/__tests__/useEpoch.test.ts
```

---

## Integration Example

In Baia or any component:

```tsx
import { useEpoch } from '@/hooks/useEpoch';

function BaiaApp() {
  const { epoch, epochHash, isLoading } = useEpoch({ autoApplyTheme: true });

  if (isLoading) return <Loading />;

  return (
    <div style={{
      background: 'var(--epoch-void)',
      color: 'var(--epoch-primary)',
    }}>
      <h1>{epoch?.epoch_name}</h1>
      <p>Day {epoch?.epoch_day} of {epoch?.epoch_total_days}</p>
    </div>
  );
}
```

---

## Summary

| Task | Files | Description |
|------|-------|-------------|
| 1 | `epoch/types.ts` | EpochState, palette, mood interfaces |
| 2 | `epoch/state.ts` | getCurrentEpoch, snapshot, hash |
| 3 | `epoch/css.ts` | Epoch → CSS variables |
| 4 | `epoch/index.ts` | Barrel exports |
| 5 | `hooks/useEpoch.ts` | React hook for epoch state |
| 6 | `hooks/index.ts` | Export hook |
