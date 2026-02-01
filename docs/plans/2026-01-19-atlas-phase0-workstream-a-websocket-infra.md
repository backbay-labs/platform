# Atlas Phase 0 - Work Stream A: BFF WebSocket Infrastructure

**Status**: Ready for execution
**Estimated effort**: 4-6 hours
**Dependencies**: None (foundational)

## Objective

Set up WebSocket server infrastructure in the BFF to handle real-time market data subscriptions from the Atlas client.

## Tasks

### Task 1: Create WebSocket Module Structure

**Files to create:**
- `apps/backbay/services/bff/src/modules/atlas/index.ts` - Module entry
- `apps/backbay/services/bff/src/modules/atlas/ws.ts` - WebSocket handler
- `apps/backbay/services/bff/src/modules/atlas/types.ts` - Shared types

**Steps:**
1. Create the `atlas` module directory
2. Define WebSocket message types for market data
3. Set up Hono WebSocket upgrade handler

**Types to define:**
```typescript
// Client -> Server
type ClientMessage =
  | { type: 'subscribe'; channel: Channel; symbols: string[] }
  | { type: 'unsubscribe'; channel: Channel; symbols: string[] }
  | { type: 'ping' };

// Server -> Client
type ServerMessage =
  | { type: 'ticker'; data: MarketTick }
  | { type: 'depth'; data: OrderBookUpdate }
  | { type: 'trade'; data: Trade }
  | { type: 'subscribed'; channel: Channel; symbols: string[] }
  | { type: 'error'; message: string }
  | { type: 'pong' };

type Channel = 'ticker' | 'depth' | 'trades' | 'ohlcv';
```

**Verification:**
- TypeScript compiles without errors
- Module exports are correct

### Task 2: Implement Subscription Manager

**File:** `apps/backbay/services/bff/src/modules/atlas/subscriptionManager.ts`

**Steps:**
1. Create a class to track active subscriptions per client
2. Implement subscribe/unsubscribe methods
3. Handle client disconnect cleanup
4. Add symbol → clients mapping for efficient broadcast

**Implementation:**
```typescript
class SubscriptionManager {
  private clientSubscriptions: Map<string, Set<string>>; // clientId -> symbols
  private symbolClients: Map<string, Set<string>>; // symbol -> clientIds

  subscribe(clientId: string, symbols: string[]): void;
  unsubscribe(clientId: string, symbols: string[]): void;
  getClientsForSymbol(symbol: string): Set<string>;
  removeClient(clientId: string): void;
}
```

**Verification:**
- Unit test: subscribe adds to both maps
- Unit test: unsubscribe removes correctly
- Unit test: removeClient cleans up all subscriptions

### Task 3: Wire WebSocket Route

**File to modify:** `apps/backbay/services/bff/src/app/routes.ts`

**Steps:**
1. Import atlas module
2. Add WebSocket upgrade route at `/ws/atlas`
3. Handle connection lifecycle (open, message, close, error)

**Verification:**
- Can connect to `ws://localhost:3001/ws/atlas` with wscat
- Sending `{"type":"ping"}` returns `{"type":"pong"}`
- Connection closes cleanly

### Task 4: Add Heartbeat and Connection Health

**File:** `apps/backbay/services/bff/src/modules/atlas/ws.ts`

**Steps:**
1. Implement server-side ping every 30 seconds
2. Track last pong time per client
3. Close stale connections (no pong for 60s)
4. Log connection metrics

**Verification:**
- Idle connection stays alive with heartbeat
- Connection without pong response is terminated after timeout

## Success Criteria

- [ ] WebSocket server accepts connections at `/ws/atlas`
- [ ] Clients can subscribe/unsubscribe to symbols
- [ ] Subscription state is properly tracked
- [ ] Heartbeat keeps connections alive
- [ ] Clean disconnect handling

## Notes

This work stream provides the infrastructure. Work Stream B (Binance adapter) will plug into this to actually send market data.
