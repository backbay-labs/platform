# Atlas Phase 0 - Work Stream C: Client Market Data Stores

**Status**: Ready for execution
**Estimated effort**: 3-4 hours
**Dependencies**: None (can develop against mock WebSocket)

## Objective

Create Zustand stores and WebSocket client infrastructure for the Atlas frontend to consume real-time market data.

## Tasks

### Task 1: Create WebSocket Client Hook

**File to create:** `apps/backbay/client/web/src/hooks/useAtlasWebSocket.ts`

**Steps:**
1. Create a singleton WebSocket connection manager
2. Implement auto-reconnect with exponential backoff
3. Handle connection state (connecting, connected, disconnected, error)
4. Parse incoming messages and route to appropriate handlers

**Implementation:**
```typescript
interface UseAtlasWebSocketReturn {
  status: 'connecting' | 'connected' | 'disconnected' | 'error';
  subscribe: (channel: Channel, symbols: string[]) => void;
  unsubscribe: (channel: Channel, symbols: string[]) => void;
  lastError: string | null;
}

export function useAtlasWebSocket(): UseAtlasWebSocketReturn;
```

**Verification:**
- Hook connects to WebSocket on mount
- Reconnects automatically on disconnect
- Status updates correctly

### Task 2: Create Market Data Store

**File to create:** `apps/backbay/client/web/src/state/marketStore.ts`

**Steps:**
1. Create Zustand store for market data
2. Store tickers by symbol
3. Store order books by symbol
4. Add selectors for efficient component access

**Store shape:**
```typescript
interface MarketStore {
  // State
  tickers: Map<string, MarketTick>;
  orderBooks: Map<string, OrderBook>;
  subscriptions: Set<string>; // "channel:symbol" format

  // Actions
  updateTicker: (tick: MarketTick) => void;
  updateOrderBook: (book: OrderBookUpdate) => void;

  // Selectors (for performance)
  getTicker: (symbol: string) => MarketTick | undefined;
  getOrderBook: (symbol: string) => OrderBook | undefined;
}
```

**Verification:**
- Store updates correctly when receiving mock data
- Selectors return correct data

### Task 3: Wire WebSocket to Store

**File to modify:** `apps/backbay/client/web/src/hooks/useAtlasWebSocket.ts`

**Steps:**
1. Import market store
2. Route incoming ticker messages to `updateTicker`
3. Route incoming depth messages to `updateOrderBook`
4. Ensure updates are batched for performance

**Verification:**
- Receiving WebSocket message updates store
- Components re-render with new data

### Task 4: Create Subscription Management Hook

**File to create:** `apps/backbay/client/web/src/hooks/useMarketSubscription.ts`

**Steps:**
1. Create hook that subscribes to a symbol on mount
2. Unsubscribe on unmount
3. Return current data from store
4. Handle subscription deduplication (multiple components same symbol)

**Implementation:**
```typescript
interface UseMarketSubscriptionOptions {
  symbol: string;
  channels?: Channel[]; // default: ['ticker']
}

interface UseMarketSubscriptionReturn {
  ticker: MarketTick | null;
  orderBook: OrderBook | null;
  isSubscribed: boolean;
}

export function useMarketSubscription(
  options: UseMarketSubscriptionOptions
): UseMarketSubscriptionReturn;
```

**Verification:**
- Component mounting subscribes to symbol
- Component unmounting unsubscribes
- Multiple components same symbol = one subscription
- Data updates trigger re-render

### Task 5: Add Connection Status Provider

**File to create:** `apps/backbay/client/web/src/providers/AtlasDataProvider.tsx`

**Steps:**
1. Create context provider that initializes WebSocket
2. Expose connection status to children
3. Show connection indicator in Atlas UI
4. Handle reconnection UI feedback

**Verification:**
- Provider initializes WebSocket on mount
- Connection status available via context
- Reconnection attempts are visible

## Success Criteria

- [ ] WebSocket client connects and maintains connection
- [ ] Market data store updates in real-time
- [ ] Components can subscribe to symbols easily
- [ ] Connection status is visible to users
- [ ] Clean subscription lifecycle (no leaks)

## Notes

For development/testing, can create a mock WebSocket server that sends fake data. This allows frontend development to proceed independently of BFF work.

**Mock server for testing:**
```typescript
// Simple mock that sends random ticks
const mockTick = () => ({
  type: 'ticker',
  data: {
    symbol: 'BTCUSDT',
    bid: 42000 + Math.random() * 100,
    ask: 42001 + Math.random() * 100,
    // ...
  }
});
```
