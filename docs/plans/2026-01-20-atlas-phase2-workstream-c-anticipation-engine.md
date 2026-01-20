# Atlas Phase 2 - Work Stream C: Anticipation Engine

**Status**: Ready for execution
**Estimated effort**: 4-5 hours
**Dependencies**: Workstream A types (can develop in parallel with type stubs)

## Objective

Build the AnticipationEngine service that suggests intelligent next-steps based on the current context, query, and loaded kernel.

## Tasks

### Task 1: Define Anticipation Types

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/lib/anticipation/types.ts`

**Steps:**
1. Define Anticipation interface
2. Define AnticipationContext interface
3. Define rule types

**Types:**
```typescript
export interface Anticipation {
  id: string;
  label: string;
  description?: string;
  packGlyph?: string;
  packId?: string;
  query: string;           // The query to execute when selected
  relevance: number;       // 0-100 relevance score
  category: 'explore' | 'calculate' | 'visualize' | 'explain' | 'action';
}

export interface AnticipationContext {
  currentQuery: string;
  currentSymbol?: string;
  currentMode?: string;
  recentSymbols: string[];
  recentQueries: string[];
  kernelId: string;
  availablePacks: string[];
  activePanel?: string;
  activePanelData?: Record<string, unknown>;
}

export interface AnticipationRule {
  id: string;
  name: string;
  match: (ctx: AnticipationContext) => boolean;
  generate: (ctx: AnticipationContext) => Anticipation[];
  priority: number;
}
```

**Verification:**
- Types export correctly
- All fields properly typed

### Task 2: Create Rule-Based Engine

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/lib/anticipation/engine.ts`

**Steps:**
1. Implement rule registry
2. Create context builder
3. Implement main generate function

**Implementation:**
```typescript
import type { Anticipation, AnticipationContext, AnticipationRule } from './types';
import { PACK_DEFINITIONS } from '@/types/intelligence';

const MAX_ANTICIPATIONS = 4;

// Rule registry
const rules: AnticipationRule[] = [];

export function registerRule(rule: AnticipationRule): void {
  rules.push(rule);
  rules.sort((a, b) => b.priority - a.priority);
}

export function generateAnticipations(context: AnticipationContext): Anticipation[] {
  const results: Anticipation[] = [];

  for (const rule of rules) {
    if (rule.match(context)) {
      const anticipations = rule.generate(context);
      results.push(...anticipations);
    }
  }

  // Sort by relevance and take top N
  return results
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, MAX_ANTICIPATIONS);
}

// Helper to create anticipation with pack info
export function createAnticipation(
  base: Omit<Anticipation, 'id'>,
  packId?: string
): Anticipation {
  const pack = packId ? PACK_DEFINITIONS[packId] : undefined;

  return {
    ...base,
    id: `ant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    packGlyph: pack?.glyph,
    packId: pack?.id,
  };
}
```

**Verification:**
- Rules can be registered
- Anticipations are generated and sorted
- Max 4 anticipations returned

### Task 3: Implement Core Rules

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/lib/anticipation/rules/index.ts`

**Steps:**
1. Create symbol-context rules
2. Create query-continuation rules
3. Create panel-context rules
4. Create empty-state rules

**Implementation:**
```typescript
import { registerRule, createAnticipation } from '../engine';
import type { AnticipationContext, Anticipation } from '../types';

// =============================================================================
// Empty State Rules
// =============================================================================

registerRule({
  id: 'empty-state',
  name: 'Empty State Suggestions',
  priority: 100,
  match: (ctx) => !ctx.currentQuery && !ctx.currentSymbol,
  generate: () => [
    createAnticipation({
      label: "What's moving today?",
      query: "what's moving today",
      relevance: 90,
      category: 'explore',
    }),
    createAnticipation({
      label: 'Portfolio risk check',
      query: 'portfolio risk summary',
      relevance: 85,
      category: 'calculate',
    }, 'monte-carlo'),
    createAnticipation({
      label: 'BTCUSDT',
      query: 'BTCUSDT',
      relevance: 80,
      category: 'explore',
    }),
    createAnticipation({
      label: 'Market overview',
      query: 'market overview',
      relevance: 75,
      category: 'explore',
    }),
  ],
});

// =============================================================================
// Symbol Context Rules
// =============================================================================

registerRule({
  id: 'symbol-follow-up',
  name: 'Symbol Follow-up Suggestions',
  priority: 80,
  match: (ctx) => !!ctx.currentSymbol,
  generate: (ctx) => {
    const symbol = ctx.currentSymbol!;
    return [
      createAnticipation({
        label: `Options chain ${symbol}`,
        query: `options chain ${symbol}`,
        relevance: 85,
        category: 'explore',
      }),
      createAnticipation({
        label: 'Vol surface',
        query: `show vol surface ${symbol}`,
        relevance: 80,
        category: 'visualize',
      }, 'bs-engine'),
      createAnticipation({
        label: 'Compare to SPY',
        query: `correlation ${symbol} SPY`,
        relevance: 75,
        category: 'calculate',
      }, 'correlation'),
      createAnticipation({
        label: 'Recent news',
        query: `news ${symbol}`,
        relevance: 70,
        category: 'explore',
      }),
    ];
  },
});

// =============================================================================
// Query Continuation Rules
// =============================================================================

registerRule({
  id: 'options-follow-up',
  name: 'Options Query Follow-ups',
  priority: 70,
  match: (ctx) => /option|strike|expir|vol/i.test(ctx.currentQuery),
  generate: (ctx) => {
    const symbol = ctx.currentSymbol || 'AAPL';
    return [
      createAnticipation({
        label: 'Greeks breakdown',
        query: `greeks ${symbol}`,
        relevance: 85,
        category: 'calculate',
      }, 'greeks'),
      createAnticipation({
        label: 'IV vs realized',
        query: `compare implied realized vol ${symbol}`,
        relevance: 80,
        category: 'calculate',
      }, 'stat-arb'),
      createAnticipation({
        label: 'Skew analysis',
        query: `vol skew ${symbol}`,
        relevance: 75,
        category: 'visualize',
      }, 'bs-engine'),
    ];
  },
});

registerRule({
  id: 'calculation-follow-up',
  name: 'Calculation Follow-ups',
  priority: 70,
  match: (ctx) => /BS\(|greeks?|delta|gamma|theta|vega/i.test(ctx.currentQuery),
  generate: (ctx) => [
    createAnticipation({
      label: 'Show the math',
      query: 'explain the calculation',
      relevance: 85,
      category: 'explain',
    }, 'bs-engine'),
    createAnticipation({
      label: 'Sensitivity analysis',
      query: 'sensitivity analysis',
      relevance: 80,
      category: 'visualize',
    }, 'greeks'),
    createAnticipation({
      label: 'Monte Carlo paths',
      query: 'monte carlo simulation',
      relevance: 75,
      category: 'visualize',
    }, 'monte-carlo'),
  ],
});

registerRule({
  id: 'question-follow-up',
  name: 'Question Follow-ups',
  priority: 70,
  match: (ctx) => /\?$|^why|^what|^how|^explain/i.test(ctx.currentQuery),
  generate: () => [
    createAnticipation({
      label: 'Show me an example',
      query: 'show example',
      relevance: 85,
      category: 'visualize',
    }),
    createAnticipation({
      label: 'Go deeper',
      query: 'explain in more detail',
      relevance: 80,
      category: 'explain',
    }),
    createAnticipation({
      label: 'Try it myself',
      query: 'interactive calculator',
      relevance: 75,
      category: 'calculate',
    }),
  ],
});

// =============================================================================
// Panel Context Rules
// =============================================================================

registerRule({
  id: 'quote-panel-context',
  name: 'Quote Panel Suggestions',
  priority: 60,
  match: (ctx) => ctx.activePanel === 'quote',
  generate: (ctx) => {
    const symbol = ctx.activePanelData?.symbol as string || ctx.currentSymbol || 'AAPL';
    return [
      createAnticipation({
        label: 'Full chart',
        query: `chart ${symbol}`,
        relevance: 90,
        category: 'visualize',
      }),
      createAnticipation({
        label: 'Order book',
        query: `depth ${symbol}`,
        relevance: 85,
        category: 'explore',
      }),
      createAnticipation({
        label: 'Add to watchlist',
        query: `watch add ${symbol}`,
        relevance: 80,
        category: 'action',
      }),
    ];
  },
});

registerRule({
  id: 'chart-panel-context',
  name: 'Chart Panel Suggestions',
  priority: 60,
  match: (ctx) => ctx.activePanel === 'chart',
  generate: (ctx) => {
    const symbol = ctx.activePanelData?.symbol as string || ctx.currentSymbol || 'AAPL';
    return [
      createAnticipation({
        label: 'Add indicators',
        query: `indicators ${symbol}`,
        relevance: 85,
        category: 'visualize',
      }),
      createAnticipation({
        label: 'Support/resistance',
        query: `levels ${symbol}`,
        relevance: 80,
        category: 'visualize',
      }, 'momentum'),
      createAnticipation({
        label: 'Set alert',
        query: `alert if ${symbol} crosses`,
        relevance: 75,
        category: 'action',
      }),
    ];
  },
});

// =============================================================================
// Kernel-Specific Rules
// =============================================================================

registerRule({
  id: 'derivatives-kernel',
  name: 'Derivatives Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'derivatives',
  generate: () => [
    createAnticipation({
      label: 'Vol scanner',
      query: 'scan high IV stocks',
      relevance: 70,
      category: 'explore',
    }, 'bs-engine'),
    createAnticipation({
      label: 'Unusual options',
      query: 'unusual options activity',
      relevance: 65,
      category: 'explore',
    }),
  ],
});

registerRule({
  id: 'macro-kernel',
  name: 'Macro Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'macro',
  generate: () => [
    createAnticipation({
      label: 'Yield curve',
      query: 'yield curve',
      relevance: 70,
      category: 'visualize',
    }, 'term-structure'),
    createAnticipation({
      label: 'Cross-asset correlation',
      query: 'correlation matrix major assets',
      relevance: 65,
      category: 'visualize',
    }, 'correlation'),
  ],
});

registerRule({
  id: 'crypto-kernel',
  name: 'Crypto Kernel Suggestions',
  priority: 50,
  match: (ctx) => ctx.kernelId === 'crypto',
  generate: () => [
    createAnticipation({
      label: 'Whale activity',
      query: 'whale watching BTC',
      relevance: 70,
      category: 'explore',
    }, 'on-chain'),
    createAnticipation({
      label: 'DeFi yields',
      query: 'defi yields overview',
      relevance: 65,
      category: 'explore',
    }),
  ],
});

export { generateAnticipations } from '../engine';
```

**Verification:**
- Empty state shows default suggestions
- Symbol context shows follow-up queries
- Kernel-specific suggestions appear

### Task 4: Create Anticipation Hook

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/hooks/useAnticipations.ts`

**Steps:**
1. Create hook that generates anticipations from context
2. Debounce updates for performance
3. Track recent queries and symbols

**Implementation:**
```typescript
'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { generateAnticipations } from '../lib/anticipation/rules';
import type { Anticipation, AnticipationContext } from '../lib/anticipation/types';
import { useKernelStore } from '@/state/kernelStore';

interface UseAnticipationsOptions {
  currentQuery: string;
  currentSymbol?: string;
  currentMode?: string;
  activePanel?: string;
  activePanelData?: Record<string, unknown>;
}

interface UseAnticipationsReturn {
  anticipations: Anticipation[];
  selectAnticipation: (anticipation: Anticipation) => string;
  isLoading: boolean;
}

const MAX_RECENT_ITEMS = 10;
const DEBOUNCE_MS = 150;

export function useAnticipations(options: UseAnticipationsOptions): UseAnticipationsReturn {
  const {
    currentQuery,
    currentSymbol,
    currentMode,
    activePanel,
    activePanelData,
  } = options;

  const [anticipations, setAnticipations] = useState<Anticipation[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Track recent queries and symbols
  const recentQueriesRef = useRef<string[]>([]);
  const recentSymbolsRef = useRef<string[]>([]);

  // Get kernel state
  const kernelId = useKernelStore(s => s.currentKernelId);
  const getAvailablePacks = useKernelStore(s => s.getAvailablePacks);

  // Update recent items when query changes
  useEffect(() => {
    if (currentQuery && currentQuery.length > 2) {
      recentQueriesRef.current = [
        currentQuery,
        ...recentQueriesRef.current.filter(q => q !== currentQuery),
      ].slice(0, MAX_RECENT_ITEMS);
    }

    if (currentSymbol) {
      recentSymbolsRef.current = [
        currentSymbol,
        ...recentSymbolsRef.current.filter(s => s !== currentSymbol),
      ].slice(0, MAX_RECENT_ITEMS);
    }
  }, [currentQuery, currentSymbol]);

  // Build context
  const context = useMemo<AnticipationContext>(() => ({
    currentQuery: currentQuery || '',
    currentSymbol,
    currentMode,
    recentQueries: recentQueriesRef.current,
    recentSymbols: recentSymbolsRef.current,
    kernelId,
    availablePacks: getAvailablePacks().map(p => p.id),
    activePanel,
    activePanelData,
  }), [currentQuery, currentSymbol, currentMode, kernelId, getAvailablePacks, activePanel, activePanelData]);

  // Debounced generation
  useEffect(() => {
    setIsLoading(true);

    const timeout = setTimeout(() => {
      const results = generateAnticipations(context);
      setAnticipations(results);
      setIsLoading(false);
    }, DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [context]);

  // Select handler
  const selectAnticipation = useCallback((anticipation: Anticipation): string => {
    return anticipation.query;
  }, []);

  return {
    anticipations,
    selectAnticipation,
    isLoading,
  };
}
```

**Verification:**
- Hook returns up to 4 anticipations
- Debouncing works correctly
- Context updates trigger regeneration

### Task 5: Create Anticipation Bar Component

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/AnticipationBar.tsx`

**Steps:**
1. Display anticipations as clickable chips
2. Show pack glyph when present
3. Keyboard navigation (1-4 keys)

**Implementation:**
```typescript
'use client';

import { useCallback, useEffect } from 'react';
import styled from 'styled-components';
import type { Anticipation } from './lib/anticipation/types';

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  overflow-x: auto;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const Prefix = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
`;

const Chip = styled.button<{ $hasGlyph: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.1s ease;
  white-space: nowrap;
  flex-shrink: 0;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Glyph = styled.span`
  font-size: 12px;
  color: ${({ theme }) => theme.colors.gold};
`;

const Shortcut = styled.span`
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  opacity: 0.6;
`;

interface AnticipationBarProps {
  anticipations: Anticipation[];
  onSelect: (anticipation: Anticipation) => void;
  isLoading?: boolean;
}

export function AnticipationBar({ anticipations, onSelect, isLoading }: AnticipationBarProps) {
  // Keyboard shortcuts (1-4)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle if not in input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 4 && anticipations[num - 1]) {
        e.preventDefault();
        onSelect(anticipations[num - 1]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [anticipations, onSelect]);

  if (anticipations.length === 0 && !isLoading) {
    return null;
  }

  return (
    <Container>
      <Prefix>↳</Prefix>
      {anticipations.map((ant, index) => (
        <Chip
          key={ant.id}
          $hasGlyph={!!ant.packGlyph}
          onClick={() => onSelect(ant)}
          title={ant.description || ant.query}
        >
          {ant.packGlyph && <Glyph>{ant.packGlyph}</Glyph>}
          {ant.label}
          <Shortcut>{index + 1}</Shortcut>
        </Chip>
      ))}
    </Container>
  );
}
```

**Verification:**
- Anticipations display as chips
- Pack glyphs show when present
- Number keys 1-4 select anticipations
- Click selects anticipation

### Task 6: Integrate with Atlas

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Steps:**
1. Add useAnticipations hook
2. Render AnticipationBar below command bar
3. Wire selection to command execution

**Changes:**
```typescript
// Import
import { useAnticipations } from './hooks/useAnticipations';
import { AnticipationBar } from './AnticipationBar';

// In Atlas component
const { anticipations, selectAnticipation } = useAnticipations({
  currentQuery: commandInput,
  currentSymbol: focusedSymbol,
  activePanel: focusedPanel?.type,
  activePanelData: focusedPanel?.props,
});

const handleSelectAnticipation = useCallback((anticipation: Anticipation) => {
  const query = selectAnticipation(anticipation);
  executeCommand(query);
}, [selectAnticipation, executeCommand]);

// In render, after command bar:
<AnticipationBar
  anticipations={anticipations}
  onSelect={handleSelectAnticipation}
/>
```

**Verification:**
- Anticipation bar appears below command bar
- Selecting anticipation executes query
- Anticipations update as context changes

## Success Criteria

- [ ] Anticipation types defined
- [ ] Rule-based engine generates relevant suggestions
- [ ] At least 10 rules covering common contexts
- [ ] Hook provides anticipations with debouncing
- [ ] UI component displays anticipations with glyphs
- [ ] Keyboard shortcuts (1-4) work
- [ ] Integration with Atlas command flow works

## Notes

The anticipation engine is rule-based for determinism and speed. Future enhancement could add ML-based ranking or personalization based on user history.
