# Atlas Phase 0 - Work Stream D: Panel Integration with Real Data

**Status**: Ready for execution
**Estimated effort**: 4-5 hours
**Dependencies**: Work Stream C (client stores) should be partially complete

## Objective

Update existing Atlas panels to consume real market data from the WebSocket feed instead of mock data.

## Tasks

### Task 1: Update QuotePanel for Real Data

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/panels/QuotePanel.tsx`

**Steps:**
1. Replace mock data hook with `useMarketSubscription`
2. Display real bid/ask/last prices
3. Add price change indicators (green/red flash on change)
4. Handle loading state when data not yet received
5. Handle error state when symbol not found

**New implementation:**
```typescript
export function QuotePanel({ symbol }: { symbol?: string }) {
  const { ticker, isSubscribed } = useMarketSubscription({
    symbol: symbol || 'BTCUSDT',
    channels: ['ticker'],
  });

  if (!isSubscribed) return <LoadingState />;
  if (!ticker) return <NoDataState symbol={symbol} />;

  return (
    <QuoteDisplay
      symbol={ticker.symbol}
      bid={ticker.bid}
      ask={ticker.ask}
      last={ticker.last}
      // ...
    />
  );
}
```

**Verification:**
- Quote panel shows real Binance prices
- Prices update in real-time
- Price changes flash green/red

### Task 2: Update WatchPanel for Real Data

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/panels/WatchPanel.tsx`

**Steps:**
1. Subscribe to multiple symbols from watchlist
2. Display real prices in table rows
3. Add sparkline or mini price change indicator
4. Sort by various columns (price, change, volume)

**New implementation:**
```typescript
const DEFAULT_WATCHLIST = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];

export function WatchPanel({ onSelectSymbol }: WatchPanelProps) {
  const symbols = useWatchlistStore((s) => s.symbols);

  return (
    <WatchTable>
      {(symbols || DEFAULT_WATCHLIST).map((symbol) => (
        <WatchRow
          key={symbol}
          symbol={symbol}
          onClick={() => onSelectSymbol?.(symbol)}
        />
      ))}
    </WatchTable>
  );
}

function WatchRow({ symbol, onClick }: { symbol: string; onClick: () => void }) {
  const { ticker } = useMarketSubscription({ symbol });
  // Render row with real data
}
```

**Verification:**
- Watchlist shows real prices for all symbols
- Clicking row opens quote panel for that symbol
- All rows update independently

### Task 3: Update DepthPanel for Real Data

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/panels/DepthPanel.tsx`

**Steps:**
1. Subscribe to depth channel for symbol
2. Render order book visualization (bids left, asks right)
3. Show cumulative depth bars
4. Update smoothly on new data (avoid flicker)

**New implementation:**
```typescript
export function DepthPanel({ symbol }: { symbol?: string }) {
  const { orderBook } = useMarketSubscription({
    symbol: symbol || 'BTCUSDT',
    channels: ['depth'],
  });

  if (!orderBook) return <LoadingState />;

  return (
    <DepthVisualization
      bids={orderBook.bids}
      asks={orderBook.asks}
      midPrice={(orderBook.bids[0]?.price + orderBook.asks[0]?.price) / 2}
    />
  );
}
```

**Verification:**
- Depth panel shows real order book
- Updates smoothly without flicker
- Bid/ask spread is accurate

### Task 4: Update ChartPanel for Real Data

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/panels/ChartPanel.tsx`

**Steps:**
1. Fetch historical OHLCV data on mount (REST endpoint)
2. Subscribe to real-time updates
3. Update current candle in real-time
4. Use Lightweight Charts library for rendering

**New implementation:**
```typescript
export function ChartPanel({ symbol }: { symbol?: string }) {
  const [historicalData, setHistoricalData] = useState<OHLCV[]>([]);
  const { ticker } = useMarketSubscription({
    symbol: symbol || 'BTCUSDT',
    channels: ['ticker'],
  });

  // Fetch historical data
  useEffect(() => {
    fetchHistoricalOHLCV(symbol, '1h', 100).then(setHistoricalData);
  }, [symbol]);

  // Update current candle with ticker
  const chartData = useMemo(() => {
    if (!ticker || historicalData.length === 0) return historicalData;
    return updateCurrentCandle(historicalData, ticker);
  }, [historicalData, ticker]);

  return <LightweightChart data={chartData} />;
}
```

**Verification:**
- Chart shows historical candles
- Current candle updates in real-time
- Chart is interactive (zoom, pan)

### Task 5: Add Connection Status to Atlas Header

**File to modify:** `apps/backbay/client/web/src/components/apps/Atlas/Atlas.tsx`

**Steps:**
1. Import connection status from AtlasDataProvider
2. Update StatusDot to reflect real connection state
3. Show "LIVE" when connected, "CONNECTING" or "OFFLINE" otherwise
4. Add tooltip with connection details

**Verification:**
- Status shows "LIVE" when WebSocket connected
- Status updates when connection drops
- Reconnection attempts are visible

### Task 6: Create Historical Data Endpoint

**File to create:** `apps/backbay/services/bff/src/modules/atlas/historical.ts`

**Steps:**
1. Create REST endpoint `/api/atlas/ohlcv/:symbol`
2. Proxy to Binance klines API
3. Normalize response format
4. Add caching (1 minute for recent data)

**Endpoint:**
```
GET /api/atlas/ohlcv/BTCUSDT?interval=1h&limit=100
```

**Response:**
```json
{
  "symbol": "BTCUSDT",
  "interval": "1h",
  "data": [
    { "time": 1705600000, "open": 42000, "high": 42500, "low": 41800, "close": 42300, "volume": 1234.5 },
    // ...
  ]
}
```

**Verification:**
- Endpoint returns historical data
- Data format matches Lightweight Charts expectations
- Caching works correctly

## Success Criteria

- [ ] Quote panel shows real-time prices
- [ ] Watch panel shows multiple real-time symbols
- [ ] Depth panel shows real order book
- [ ] Chart panel shows historical + real-time data
- [ ] Connection status is accurate
- [ ] All panels handle loading/error states gracefully

## Notes

**Performance considerations:**
- Use React.memo on row components
- Throttle updates to 60fps max
- Batch state updates where possible

**Fallback for development:**
If Binance data isn't available (rate limits, network), panels should fall back to mock data gracefully.
