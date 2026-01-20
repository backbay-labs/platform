# Atlas Phase 2 - Work Stream A: Type System & Kernel Context

**Status**: Ready for execution
**Estimated effort**: 3-4 hours
**Dependencies**: None (foundational)

## Objective

Define the TypeScript type system for Kernels and Packs, and create the React context for kernel state management.

## Tasks

### Task 1: Define Core Intelligence Types

**File to create:** `apps/backbay/client/web/src/types/intelligence.ts`

**Steps:**
1. Define Pack interface with glyph, name, capabilities
2. Define Kernel interface with name, packs, description
3. Define preset kernels (DERIVATIVES, MACRO, ALPHA, CRYPTO)
4. Export query mode types

**Types to define:**
```typescript
// Pack: individual analytical capability
export interface Pack {
  id: string;
  glyph: string;       // Ω, Σ, ∆, ∫, ψ, ρ, τ, ξ, μ, φ
  name: string;        // "Black-Scholes Engine"
  shortName: string;   // "BS-Engine"
  capabilities: string[];
}

// Kernel: bundle of packs
export interface Kernel {
  id: string;
  name: string;        // "DERIVATIVES"
  description: string;
  packs: Pack[];
  defaultPack?: string;
}

// Query modes
export type QueryMode =
  | 'data'       // Ticker symbols, quotes
  | 'calculation' // Formulas, pricing
  | 'tutor'      // Educational explanations
  | 'visualization' // Charts, surfaces
  | 'scenario'   // What-if analysis
  | 'action';    // Alerts, orders

// Query with classification
export interface ClassifiedQuery {
  raw: string;
  mode: QueryMode;
  intent: string;
  entities: string[];  // Extracted symbols, values
  suggestedPack?: string;
}
```

**Verification:**
- TypeScript compiles without errors
- Types are exported correctly

### Task 2: Define Preset Packs

**File:** `apps/backbay/client/web/src/types/intelligence.ts` (continue)

**Steps:**
1. Create PACK_DEFINITIONS constant with all 10 packs
2. Include glyph, name, capabilities for each

**Packs to define:**
```typescript
export const PACK_DEFINITIONS: Record<string, Pack> = {
  'bs-engine': {
    id: 'bs-engine',
    glyph: 'Ω',
    name: 'Black-Scholes Engine',
    shortName: 'BS-Engine',
    capabilities: ['options-pricing', 'implied-vol', 'put-call-parity'],
  },
  'stat-arb': {
    id: 'stat-arb',
    glyph: 'Σ',
    name: 'Statistical Arbitrage',
    shortName: 'StatArb',
    capabilities: ['correlation', 'cointegration', 'mean-reversion'],
  },
  'greeks': {
    id: 'greeks',
    glyph: '∆',
    name: 'Greeks Calculator',
    shortName: 'Greeks',
    capabilities: ['delta', 'gamma', 'theta', 'vega', 'rho', 'charm', 'vanna', 'volga'],
  },
  'monte-carlo': {
    id: 'monte-carlo',
    glyph: '∫',
    name: 'Monte Carlo',
    shortName: 'MC',
    capabilities: ['path-simulation', 'var', 'cvar', 'scenario-analysis'],
  },
  'sentiment': {
    id: 'sentiment',
    glyph: 'ψ',
    name: 'Sentiment Oracle',
    shortName: 'Sentiment',
    capabilities: ['news-nlp', 'social-analysis', 'earnings-calls'],
  },
  'correlation': {
    id: 'correlation',
    glyph: 'ρ',
    name: 'Correlation Matrix',
    shortName: 'Corr',
    capabilities: ['cross-asset', 'regime-analysis', 'factor-exposure'],
  },
  'term-structure': {
    id: 'term-structure',
    glyph: 'τ',
    name: 'Term Structure',
    shortName: 'Term',
    capabilities: ['yield-curves', 'forward-rates', 'carry-analysis'],
  },
  'regime': {
    id: 'regime',
    glyph: 'ξ',
    name: 'Regime Detection',
    shortName: 'Regime',
    capabilities: ['hmm', 'vol-regimes', 'market-state'],
  },
  'momentum': {
    id: 'momentum',
    glyph: 'μ',
    name: 'Momentum',
    shortName: 'Mom',
    capabilities: ['trend-following', 'breakout', 'rsi', 'macd'],
  },
  'on-chain': {
    id: 'on-chain',
    glyph: 'φ',
    name: 'On-Chain Analytics',
    shortName: 'OnChain',
    capabilities: ['whale-watching', 'flow-analysis', 'blockchain'],
  },
};
```

**Verification:**
- All 10 packs defined with unique glyphs
- Capabilities are descriptive arrays

### Task 3: Define Preset Kernels

**File:** `apps/backbay/client/web/src/types/intelligence.ts` (continue)

**Steps:**
1. Create KERNEL_DEFINITIONS constant
2. Each kernel references its included packs

**Kernels to define:**
```typescript
export const KERNEL_DEFINITIONS: Record<string, Kernel> = {
  derivatives: {
    id: 'derivatives',
    name: 'DERIVATIVES',
    description: 'Options trading, volatility analysis',
    packs: [
      PACK_DEFINITIONS['bs-engine'],
      PACK_DEFINITIONS['greeks'],
      PACK_DEFINITIONS['monte-carlo'],
      PACK_DEFINITIONS['stat-arb'],
    ],
    defaultPack: 'bs-engine',
  },
  macro: {
    id: 'macro',
    name: 'MACRO',
    description: 'Cross-asset, rates, macro analysis',
    packs: [
      PACK_DEFINITIONS['correlation'],
      PACK_DEFINITIONS['term-structure'],
      PACK_DEFINITIONS['regime'],
    ],
    defaultPack: 'correlation',
  },
  alpha: {
    id: 'alpha',
    name: 'ALPHA',
    description: 'Signal generation, alpha research',
    packs: [
      PACK_DEFINITIONS['stat-arb'],
      PACK_DEFINITIONS['sentiment'],
      PACK_DEFINITIONS['momentum'],
      PACK_DEFINITIONS['greeks'],
    ],
    defaultPack: 'stat-arb',
  },
  crypto: {
    id: 'crypto',
    name: 'CRYPTO',
    description: 'Digital assets analysis',
    packs: [
      PACK_DEFINITIONS['bs-engine'],
      PACK_DEFINITIONS['monte-carlo'],
      PACK_DEFINITIONS['sentiment'],
      PACK_DEFINITIONS['on-chain'],
    ],
    defaultPack: 'on-chain',
  },
};

export const DEFAULT_KERNEL = 'derivatives';
```

**Verification:**
- All 4 kernels defined
- Each references valid packs
- Default kernel specified

### Task 4: Create Kernel Store

**File to create:** `apps/backbay/client/web/src/state/kernelStore.ts`

**Steps:**
1. Create Zustand store for kernel state
2. Include current kernel, available kernels
3. Add actions for switching kernels
4. Persist to localStorage

**Implementation:**
```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { KERNEL_DEFINITIONS, DEFAULT_KERNEL, type Kernel, type Pack } from '@/types/intelligence';

interface KernelState {
  currentKernelId: string;

  // Computed
  getCurrentKernel: () => Kernel;
  getAvailablePacks: () => Pack[];
  getPackByGlyph: (glyph: string) => Pack | undefined;

  // Actions
  setKernel: (kernelId: string) => void;
  resetKernel: () => void;
}

export const useKernelStore = create<KernelState>()(
  persist(
    (set, get) => ({
      currentKernelId: DEFAULT_KERNEL,

      getCurrentKernel() {
        return KERNEL_DEFINITIONS[get().currentKernelId] ?? KERNEL_DEFINITIONS[DEFAULT_KERNEL];
      },

      getAvailablePacks() {
        return get().getCurrentKernel().packs;
      },

      getPackByGlyph(glyph: string) {
        return get().getAvailablePacks().find(p => p.glyph === glyph);
      },

      setKernel(kernelId: string) {
        if (KERNEL_DEFINITIONS[kernelId]) {
          set({ currentKernelId: kernelId });
        }
      },

      resetKernel() {
        set({ currentKernelId: DEFAULT_KERNEL });
      },
    }),
    {
      name: 'atlas-kernel',
    }
  )
);
```

**Verification:**
- Store compiles correctly
- Persistence to localStorage works
- Kernel switching updates state

### Task 5: Create KernelContext Provider

**File to create:** `apps/backbay/client/web/src/providers/KernelProvider.tsx`

**Steps:**
1. Create React context for kernel state
2. Expose current kernel, packs, switch function
3. Provide convenient hooks

**Implementation:**
```typescript
'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useKernelStore } from '@/state/kernelStore';
import type { Kernel, Pack } from '@/types/intelligence';

interface KernelContextValue {
  kernel: Kernel;
  packs: Pack[];
  kernelId: string;
  setKernel: (id: string) => void;
  getPackByGlyph: (glyph: string) => Pack | undefined;
}

const KernelContext = createContext<KernelContextValue | null>(null);

export function KernelProvider({ children }: { children: ReactNode }) {
  const currentKernelId = useKernelStore(s => s.currentKernelId);
  const getCurrentKernel = useKernelStore(s => s.getCurrentKernel);
  const getAvailablePacks = useKernelStore(s => s.getAvailablePacks);
  const getPackByGlyph = useKernelStore(s => s.getPackByGlyph);
  const setKernel = useKernelStore(s => s.setKernel);

  const value: KernelContextValue = {
    kernel: getCurrentKernel(),
    packs: getAvailablePacks(),
    kernelId: currentKernelId,
    setKernel,
    getPackByGlyph,
  };

  return (
    <KernelContext.Provider value={value}>
      {children}
    </KernelContext.Provider>
  );
}

export function useKernel(): KernelContextValue {
  const ctx = useContext(KernelContext);
  if (!ctx) {
    throw new Error('useKernel must be used within KernelProvider');
  }
  return ctx;
}

export function useCurrentKernel(): Kernel {
  return useKernel().kernel;
}

export function useAvailablePacks(): Pack[] {
  return useKernel().packs;
}
```

**Verification:**
- Context provides kernel state
- Hooks work correctly
- Can switch kernels via context

## Success Criteria

- [ ] All intelligence types defined and exported
- [ ] All 10 packs defined with unique glyphs
- [ ] All 4 kernels defined with correct pack assignments
- [ ] Kernel store persists to localStorage
- [ ] KernelContext provides state to components
- [ ] TypeScript compiles without errors

## Notes

This workstream provides the foundational type system. Workstreams B (Query Router) and C (Anticipation Engine) will consume these types.
