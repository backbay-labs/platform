# Atlas Phase 2 - Work Stream B: Query Mode Router

**Status**: Ready for execution
**Estimated effort**: 3-4 hours
**Dependencies**: Workstream A types (can develop in parallel with type stubs)

## Objective

Implement intelligent query classification that routes user input to the appropriate handler mode (data, calculation, tutor, visualization, scenario, action).

## Tasks

### Task 1: Create Query Classifier Service

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/lib/queryClassifier.ts`

**Steps:**
1. Define classification patterns for each query mode
2. Implement entity extraction (symbols, numbers, dates)
3. Create main classify function

**Implementation:**
```typescript
import type { QueryMode, ClassifiedQuery } from '@/types/intelligence';

// Pattern definitions for each mode
const MODE_PATTERNS: Record<QueryMode, RegExp[]> = {
  data: [
    /^[A-Z]{1,5}(USDT?|USD|EUR|GBP)?$/i,  // Ticker symbols
    /^(quote|q)\s+/i,
    /^(watch|w)\s+/i,
    /^(depth|d)\s+/i,
    /^news\s+/i,
  ],
  calculation: [
    /^BS\s*\(/i,                    // Black-Scholes
    /^greeks?\s+/i,
    /^var\s+/i,                     // Value at Risk
    /^(calc|calculate)\s+/i,
    /\b(price|premium|iv|delta|gamma|theta|vega)\b.*=/i,
  ],
  tutor: [
    /^(why|what|how|explain|teach)\s+/i,
    /\?$/,                          // Questions
    /^(show me|help me understand)/i,
    /intuitively/i,
  ],
  visualization: [
    /^(show|plot|chart|graph|visualize)\s+/i,
    /\b(surface|matrix|distribution|paths?)\b/i,
    /^vol\s+surface/i,
    /^monte\s+carlo/i,
  ],
  scenario: [
    /^what\s+if\b/i,
    /^(stress|scenario)\s+test/i,
    /^replay\s+/i,
    /\b(if|when)\s+.*\b(drops?|rises?|spikes?|crashes?)\b/i,
  ],
  action: [
    /^alert\s+(if|when)/i,
    /^(stage|place|submit)\s+order/i,
    /^export\s+/i,
    /^save\s+/i,
    /^(buy|sell)\s+\d+/i,
  ],
};

// Symbol extraction pattern
const SYMBOL_PATTERN = /\b([A-Z]{2,5})(USDT?|USD|EUR|GBP|BTC|ETH)?\b/g;

// Number extraction pattern
const NUMBER_PATTERN = /\b(\d+\.?\d*)\b/g;

export function classifyQuery(input: string): ClassifiedQuery {
  const trimmed = input.trim();
  const upper = trimmed.toUpperCase();

  // Extract entities
  const symbols = extractSymbols(trimmed);
  const numbers = extractNumbers(trimmed);

  // Determine mode
  let mode: QueryMode = 'data'; // Default
  let confidence = 0;

  for (const [m, patterns] of Object.entries(MODE_PATTERNS) as [QueryMode, RegExp[]][]) {
    for (const pattern of patterns) {
      if (pattern.test(trimmed)) {
        // Higher confidence for more specific patterns
        const patternConfidence = pattern.source.length;
        if (patternConfidence > confidence) {
          mode = m;
          confidence = patternConfidence;
        }
      }
    }
  }

  // Special case: bare ticker symbol
  if (/^[A-Z]{2,5}(USDT?)?$/i.test(trimmed)) {
    mode = 'data';
  }

  return {
    raw: trimmed,
    mode,
    intent: extractIntent(trimmed, mode),
    entities: [...symbols, ...numbers.map(String)],
    suggestedPack: suggestPack(mode, trimmed),
  };
}

function extractSymbols(input: string): string[] {
  const matches = input.match(SYMBOL_PATTERN) || [];
  return [...new Set(matches.map(m => m.toUpperCase()))];
}

function extractNumbers(input: string): number[] {
  const matches = input.match(NUMBER_PATTERN) || [];
  return matches.map(Number).filter(n => !isNaN(n));
}

function extractIntent(input: string, mode: QueryMode): string {
  const lower = input.toLowerCase();

  switch (mode) {
    case 'data':
      if (lower.includes('quote')) return 'quote';
      if (lower.includes('depth')) return 'depth';
      if (lower.includes('watch')) return 'watchlist';
      if (lower.includes('news')) return 'news';
      return 'quote';
    case 'calculation':
      if (lower.includes('bs') || lower.includes('black')) return 'options-price';
      if (lower.includes('greek')) return 'greeks';
      if (lower.includes('var')) return 'risk';
      return 'calculate';
    case 'tutor':
      return 'explain';
    case 'visualization':
      if (lower.includes('surface')) return 'vol-surface';
      if (lower.includes('monte')) return 'monte-carlo';
      if (lower.includes('matrix')) return 'correlation-matrix';
      return 'chart';
    case 'scenario':
      if (lower.includes('stress')) return 'stress-test';
      if (lower.includes('replay')) return 'replay';
      return 'what-if';
    case 'action':
      if (lower.includes('alert')) return 'alert';
      if (lower.includes('order') || lower.includes('buy') || lower.includes('sell')) return 'order';
      if (lower.includes('export')) return 'export';
      return 'action';
    default:
      return 'unknown';
  }
}

function suggestPack(mode: QueryMode, input: string): string | undefined {
  const lower = input.toLowerCase();

  // Mode-based suggestions
  switch (mode) {
    case 'calculation':
      if (lower.includes('bs') || lower.includes('option')) return 'bs-engine';
      if (lower.includes('greek')) return 'greeks';
      if (lower.includes('monte') || lower.includes('var')) return 'monte-carlo';
      return 'bs-engine';
    case 'visualization':
      if (lower.includes('surface') || lower.includes('vol')) return 'bs-engine';
      if (lower.includes('correlation') || lower.includes('matrix')) return 'correlation';
      if (lower.includes('monte')) return 'monte-carlo';
      return undefined;
    case 'scenario':
      return 'monte-carlo';
    default:
      return undefined;
  }
}
```

**Verification:**
- Correctly classifies "BTCUSDT" as data mode
- Correctly classifies "why does vol smile exist?" as tutor mode
- Correctly classifies "BS(AAPL, 180, 0.25)" as calculation mode
- Extracts symbols and numbers correctly

### Task 2: Create Mode Handlers

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/lib/modeHandlers.ts`

**Steps:**
1. Define handler interface
2. Create handler for each mode
3. Handlers return panel spawn commands or actions

**Implementation:**
```typescript
import type { ClassifiedQuery, QueryMode } from '@/types/intelligence';

export interface ModeHandlerResult {
  type: 'panel' | 'action' | 'error';
  panelType?: string;
  panelProps?: Record<string, unknown>;
  action?: () => void | Promise<void>;
  message?: string;
}

export type ModeHandler = (query: ClassifiedQuery) => ModeHandlerResult;

const handlers: Record<QueryMode, ModeHandler> = {
  data: (query) => {
    const symbol = query.entities.find(e => /^[A-Z]+$/.test(e));

    switch (query.intent) {
      case 'quote':
        return { type: 'panel', panelType: 'quote', panelProps: { symbol } };
      case 'depth':
        return { type: 'panel', panelType: 'depth', panelProps: { symbol } };
      case 'watchlist':
        return { type: 'panel', panelType: 'watch', panelProps: { addSymbol: symbol } };
      case 'news':
        return { type: 'panel', panelType: 'news', panelProps: { symbol } };
      default:
        return { type: 'panel', panelType: 'quote', panelProps: { symbol } };
    }
  },

  calculation: (query) => {
    const symbol = query.entities.find(e => /^[A-Z]+$/.test(e));
    const numbers = query.entities.filter(e => /^\d/.test(e)).map(Number);

    return {
      type: 'panel',
      panelType: 'calculation',
      panelProps: {
        symbol,
        expression: query.raw,
        values: numbers,
        pack: query.suggestedPack,
      },
    };
  },

  tutor: (query) => {
    return {
      type: 'panel',
      panelType: 'explanation',
      panelProps: {
        question: query.raw,
        pack: query.suggestedPack,
      },
    };
  },

  visualization: (query) => {
    const symbol = query.entities.find(e => /^[A-Z]+$/.test(e));

    switch (query.intent) {
      case 'vol-surface':
        return { type: 'panel', panelType: 'volSurface', panelProps: { symbol } };
      case 'monte-carlo':
        return { type: 'panel', panelType: 'monteCarlo', panelProps: { symbol } };
      case 'correlation-matrix':
        return { type: 'panel', panelType: 'correlationMatrix', panelProps: {} };
      default:
        return { type: 'panel', panelType: 'chart', panelProps: { symbol } };
    }
  },

  scenario: (query) => {
    const symbol = query.entities.find(e => /^[A-Z]+$/.test(e));
    const numbers = query.entities.filter(e => /^\d/.test(e)).map(Number);

    return {
      type: 'panel',
      panelType: 'scenario',
      panelProps: {
        symbol,
        scenario: query.raw,
        values: numbers,
      },
    };
  },

  action: (query) => {
    switch (query.intent) {
      case 'alert':
        return {
          type: 'panel',
          panelType: 'alerts',
          panelProps: { newAlert: query.raw },
        };
      case 'order':
        return {
          type: 'panel',
          panelType: 'stagedOrders',
          panelProps: { newOrder: query.raw },
        };
      case 'export':
        return {
          type: 'action',
          message: 'Export initiated',
          action: async () => {
            // TODO: Implement export
            console.log('Export:', query.raw);
          },
        };
      default:
        return { type: 'error', message: 'Unknown action' };
    }
  },
};

export function handleQuery(query: ClassifiedQuery): ModeHandlerResult {
  const handler = handlers[query.mode];
  return handler(query);
}
```

**Verification:**
- Data mode returns quote panel with symbol
- Calculation mode returns calculation panel
- Tutor mode returns explanation panel
- Action mode handles alerts, orders, exports

### Task 3: Integrate Router with Command Bar

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/hooks/useAtlasCommands.ts`

**Steps:**
1. Import query classifier
2. For unrecognized commands, classify and route
3. Return appropriate panel spawn or action

**Changes:**
```typescript
// Add imports
import { classifyQuery } from '../lib/queryClassifier';
import { handleQuery } from '../lib/modeHandlers';

// In executeCommand function, add fallback to intelligent routing:
// After checking explicit commands, add:
const classified = classifyQuery(trimmedInput);
const result = handleQuery(classified);

if (result.type === 'panel' && result.panelType) {
  // Spawn the appropriate panel
  return {
    success: true,
    panel: {
      type: result.panelType,
      props: result.panelProps,
    },
    classified, // Include classification for attribution
  };
}

if (result.type === 'action' && result.action) {
  await result.action();
  return { success: true, message: result.message };
}

if (result.type === 'error') {
  return { success: false, error: result.message };
}
```

**Verification:**
- Typing "BTCUSDT" opens quote panel
- Typing "why does vol smile exist?" opens explanation panel
- Typing "show vol surface AAPL" opens visualization panel

### Task 4: Add Query Mode Indicator

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/AtlasCommandBar.tsx`

**Steps:**
1. Show detected query mode as user types
2. Display mode indicator badge
3. Show suggested pack glyph

**Changes:**
```typescript
// Add state for live classification
const [liveClassification, setLiveClassification] = useState<ClassifiedQuery | null>(null);

// In input onChange, classify as user types (debounced)
useEffect(() => {
  if (inputValue.length < 2) {
    setLiveClassification(null);
    return;
  }

  const timeout = setTimeout(() => {
    const classified = classifyQuery(inputValue);
    setLiveClassification(classified);
  }, 150);

  return () => clearTimeout(timeout);
}, [inputValue]);

// Render mode badge next to input
{liveClassification && (
  <ModeBadge mode={liveClassification.mode}>
    {liveClassification.suggestedPack && (
      <PackGlyph>{getPackGlyph(liveClassification.suggestedPack)}</PackGlyph>
    )}
    {liveClassification.mode.toUpperCase()}
  </ModeBadge>
)}
```

**Verification:**
- Mode badge appears while typing
- Badge updates as query changes
- Pack glyph shows when relevant

### Task 5: Add Unit Tests

**File to create:** `apps/backbay/client/web/src/components/apps/Atlas/lib/__tests__/queryClassifier.test.ts`

**Tests:**
```typescript
import { classifyQuery } from '../queryClassifier';

describe('queryClassifier', () => {
  describe('data mode', () => {
    it('classifies ticker symbols', () => {
      expect(classifyQuery('BTCUSDT').mode).toBe('data');
      expect(classifyQuery('AAPL').mode).toBe('data');
      expect(classifyQuery('ETH').mode).toBe('data');
    });

    it('classifies quote commands', () => {
      expect(classifyQuery('quote AAPL').mode).toBe('data');
      expect(classifyQuery('Q BTCUSDT').mode).toBe('data');
    });
  });

  describe('calculation mode', () => {
    it('classifies BS formula', () => {
      expect(classifyQuery('BS(AAPL, 180, 0.25, 0.05, 0.3)').mode).toBe('calculation');
    });

    it('classifies greeks command', () => {
      expect(classifyQuery('greeks AAPL 180C 2026-03').mode).toBe('calculation');
    });
  });

  describe('tutor mode', () => {
    it('classifies questions', () => {
      expect(classifyQuery('why does volatility smile exist?').mode).toBe('tutor');
      expect(classifyQuery('what is gamma risk?').mode).toBe('tutor');
      expect(classifyQuery('explain black-scholes intuitively').mode).toBe('tutor');
    });
  });

  describe('visualization mode', () => {
    it('classifies visualization commands', () => {
      expect(classifyQuery('show vol surface AAPL').mode).toBe('visualization');
      expect(classifyQuery('plot correlation matrix').mode).toBe('visualization');
      expect(classifyQuery('monte carlo BTC 1000 paths').mode).toBe('visualization');
    });
  });

  describe('scenario mode', () => {
    it('classifies what-if queries', () => {
      expect(classifyQuery('what if AAPL drops 10%?').mode).toBe('scenario');
      expect(classifyQuery('stress test portfolio vol spike').mode).toBe('scenario');
    });
  });

  describe('action mode', () => {
    it('classifies action commands', () => {
      expect(classifyQuery('alert if AAPL > 200').mode).toBe('action');
      expect(classifyQuery('stage order: buy 10 AAPL').mode).toBe('action');
      expect(classifyQuery('export to CSV').mode).toBe('action');
    });
  });

  describe('entity extraction', () => {
    it('extracts symbols', () => {
      const result = classifyQuery('compare AAPL and MSFT correlation');
      expect(result.entities).toContain('AAPL');
      expect(result.entities).toContain('MSFT');
    });

    it('extracts numbers', () => {
      const result = classifyQuery('BS(AAPL, 180, 0.25)');
      expect(result.entities).toContain('180');
      expect(result.entities).toContain('0.25');
    });
  });
});
```

**Verification:**
- All tests pass
- Edge cases handled

## Success Criteria

- [ ] Query classifier correctly identifies all 6 modes
- [ ] Entity extraction works for symbols and numbers
- [ ] Mode handlers return appropriate panel configurations
- [ ] Command bar integrates with router
- [ ] Mode indicator shows while typing
- [ ] Unit tests pass

## Notes

This workstream can be developed mostly in parallel with Workstream A. It will need the type definitions but can use inline stubs initially.
