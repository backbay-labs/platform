# LedgerRelic

A top-right seller ledger widget that displays real-time metrics and trust status for Backbay OS.

## Overview

The LedgerRelic is an always-on widget that shows the seller's key metrics at a glance. It:
- Rotates through "truth metrics" every 30 seconds
- Expands on hover/click to show detailed Production, Commerce, and Trust sections
- Handles new user onboarding with a 3-step "Open Your Stall" ritual
- Shows trust status and Aegis flags when restricted

## Usage

```tsx
import { LedgerRelic } from '@/components/LedgerRelic';

// Basic usage (already integrated in OperatorHeader)
<LedgerRelic />

// With custom rotation interval
<LedgerRelic rotationIntervalMs={20000} /> // 20 seconds
```

## States

### Dormant (New User)
- Shows "LEDGER: UNSEALED"
- Clicking opens the 3-step onboarding ritual:
  1. Name your stall
  2. Choose what you sell (blueprint/service/run/dataset/agent)
  3. Baseline verify (mocked success)
- Completion persists to localStorage and switches to Active state

### Active (Normal)
- Shows rotating metrics: OUTPUT, YOU, SALES, ORDERS, TRUST
- Expands on click to show detailed panel with 3 sections
- Rotation pauses while expanded

### Offline / Reconnecting
- Shows "LEDGER: RECONNECTING" or "OUTPUT UNKNOWN"
- Expansion is disabled

### Restricted / Limited
- Shows "LIMITED" badge in collapsed view
- Shows Aegis flag count in expanded panel
- "Resolve Flags" action button (stub)

## Wiring Real Data

The widget uses a provider pattern that can be swapped at runtime:

```tsx
import { setLedgerProvider, type LedgerProvider } from '@/lib/ledger';

// Create your real provider
class RealLedgerProvider implements LedgerProvider {
  // Implement the interface...
}

// Swap the provider
setLedgerProvider(new RealLedgerProvider());
```

### Provider Interface

```typescript
interface LedgerProvider {
  getMetrics(): LedgerMetrics;
  getState(): LedgerState;
  getConnectionStatus(): ConnectionStatus;
  getStallConfig(): StallConfig | null;

  subscribeMetrics(listener: MetricsListener): () => void;
  subscribeState(listener: StateListener): () => void;
  subscribeConnection(listener: ConnectionListener): () => void;

  setState(state: LedgerState): void;
  saveStallConfig(config: StallConfig): void;

  start(): void;
  stop(): void;
}
```

### LedgerMetrics Structure

```typescript
interface LedgerMetrics {
  production: {
    sessionPRD: number;    // PRD generated this session
    user24hPRD: number;    // Your 24h PRD output
    net24hPRD: number;     // Network 24h PRD output
  };
  commerce: {
    liveListings: number;  // Active listings count
    openOrders: number;    // Open orders count
    revenue24h: number;    // Revenue in last 24h
    revenueCurrency: string; // Currency code (e.g., 'SOL')
  };
  trust: {
    tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'LIMITED';
    flagCount: number;     // Active Aegis flags
    score: number;         // Trust score (0-100)
  };
  lastUpdated: number;     // Timestamp
}
```

## Hooks

### useLedger()
Combined hook for all ledger data.

```tsx
const { metrics, state, connection, actions } = useLedger();
```

### useRotatingMetric(options)
For custom rotating metric display.

```tsx
const { metric, metricType, next, setType } = useRotatingMetric({
  intervalMs: 30000, // default
  paused: false,
});
```

### useLedgerProvider()
Initializes the provider lifecycle. Called once at app root level.

```tsx
function App() {
  useLedgerProvider(); // Start/stop provider on mount/unmount
  return <...>;
}
```

## LocalStorage Keys

- `backbay.ledgerRelic.status`: 'active' | 'dormant' | 'restricted'
- `backbay.ledgerRelic.stallConfig`: JSON-encoded stall configuration

## Testing

```bash
bun run test  # Run all tests
```

Tests cover:
- State rendering (dormant, active, offline, restricted)
- Metric rotation with fake timers
- Expansion/collapse behavior
- Onboarding flow validation
- Accessibility (ARIA, keyboard navigation)

## Follow-ups

- [ ] Wire real metrics from BFF API
- [ ] Connect Aegis integration for trust/flags
- [ ] Add seller console deep-link routing
- [ ] Add "Open Aegis" navigation
- [ ] Add WebSocket subscription for real-time updates
