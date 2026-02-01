# Atlas Phase 0 - Work Stream B: Binance Data Adapter

**Status**: Ready for execution
**Estimated effort**: 4-6 hours
**Dependencies**: Work Stream A (WebSocket infra) for integration, but can develop in parallel

## Objective

Create a Binance WebSocket adapter that connects to Binance's real-time data streams and normalizes the data for Atlas consumption.

## Tasks

### Task 1: Create Binance Adapter Module

**Files to create:**
- `apps/backbay/services/bff/src/modules/atlas/adapters/binance.ts` - Main adapter
- `apps/backbay/services/bff/src/modules/atlas/adapters/types.ts` - Adapter interface

**Steps:**
1. Define adapter interface that all exchange adapters implement
2. Create Binance adapter class
3. Handle WebSocket connection to Binance

**Adapter Interface:**
```typescript
interface ExchangeAdapter {
  name: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  subscribeTicker(symbols: string[]): void;
  subscribeDepth(symbols: string[]): void;
  subscribeTrades(symbols: string[]): void;
  onTicker(callback: (tick: MarketTick) => void): void;
  onDepth(callback: (book: OrderBookUpdate) => void): void;
  onTrade(callback: (trade: Trade) => void): void;
}
```

**Verification:**
- TypeScript compiles without errors

### Task 2: Implement Binance Ticker Stream

**File:** `apps/backbay/services/bff/src/modules/atlas/adapters/binance.ts`

**Binance endpoint:** `wss://stream.binance.com:9443/ws/<symbol>@ticker`

**Steps:**
1. Connect to Binance combined stream endpoint
2. Subscribe to ticker updates for requested symbols
3. Parse Binance ticker format into normalized MarketTick
4. Handle reconnection on disconnect

**Binance ticker format:**
```json
{
  "e": "24hrTicker",
  "s": "BTCUSDT",
  "c": "42150.50",
  "b": "42150.00",
  "a": "42151.00",
  "B": "1.5",
  "A": "2.0"
}
```

**Normalized format:**
```typescript
interface MarketTick {
  symbol: string;
  exchange: 'binance';
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  last: number;
  timestamp: number;
}
```

**Verification:**
- Adapter connects to Binance successfully
- Ticker data is received and normalized
- Reconnects automatically on disconnect

### Task 3: Implement Binance Depth Stream

**Binance endpoint:** `wss://stream.binance.com:9443/ws/<symbol>@depth20@100ms`

**Steps:**
1. Subscribe to depth updates (top 20 levels, 100ms updates)
2. Parse Binance depth format into normalized OrderBook
3. Handle snapshot vs incremental updates

**Normalized format:**
```typescript
interface OrderBookUpdate {
  symbol: string;
  exchange: 'binance';
  bids: Array<{ price: number; size: number }>;
  asks: Array<{ price: number; size: number }>;
  timestamp: number;
}
```

**Verification:**
- Depth data received for subscribed symbols
- Bid/ask levels are correctly parsed

### Task 4: Implement Connection Management

**Steps:**
1. Use Binance combined stream for efficiency (`/stream?streams=...`)
2. Handle subscription changes (add/remove symbols dynamically)
3. Implement exponential backoff on reconnect
4. Add connection state tracking

**Combined stream URL:**
```
wss://stream.binance.com:9443/stream?streams=btcusdt@ticker/ethusdt@ticker
```

**Verification:**
- Can subscribe to multiple symbols efficiently
- Adding new symbol doesn't disconnect existing streams
- Reconnection works with backoff

### Task 5: Wire Adapter to Atlas WebSocket

**File to modify:** `apps/backbay/services/bff/src/modules/atlas/ws.ts`

**Steps:**
1. Instantiate Binance adapter on server start
2. When client subscribes, forward to Binance adapter
3. When Binance sends data, broadcast to subscribed clients
4. Handle adapter errors gracefully

**Verification:**
- Client subscribes to BTCUSDT, receives real ticker updates
- Multiple clients subscribing to same symbol share one Binance subscription
- Data flows: Binance → BFF → Client

## Success Criteria

- [ ] Binance adapter connects and maintains connection
- [ ] Ticker data streams to subscribed clients
- [ ] Depth data streams to subscribed clients
- [ ] Automatic reconnection on disconnect
- [ ] Multiple symbols supported efficiently

## Notes

For initial implementation, focus on spot market data. Futures can be added later with a separate adapter instance pointing to `fstream.binance.com`.

**Rate limits to be aware of:**
- Max 5 incoming messages per second per connection
- Max 1024 streams per connection
