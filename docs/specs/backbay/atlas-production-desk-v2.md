# Atlas Production Desk v2 Spec

**Status**: Draft
**Version**: 0.1.0
**Date**: 2026-01-19
**Authors**: Connor, Claude

---

## 1. Executive Summary

Atlas is a **quant trading workstation** that combines real market data, order management, and **agent-driven strategy execution** through the Cyntra kernel. Unlike traditional terminals (Bloomberg, Refinitiv), Atlas treats AI agents as first-class participants in the trading workflow—with verified execution, cryptographic receipts, and human-in-the-loop controls.

**The differentiator**: Every agent action produces a verifiable proof bundle. Strategies can be backtested, paper-traded, and live-traded with the same codebase, and every decision is auditable.

---

## 2. Target Users

| Persona | Needs | Atlas Value |
|---------|-------|-------------|
| **Retail Quant** | Build/test strategies without infrastructure headaches | One-click agent deployment, paper trading, real data |
| **Prop Desk Trader** | Fast execution, risk controls, multi-asset | Low-latency order routing, position limits, cross-asset analytics |
| **Strategy Researcher** | Backtesting, signal exploration, alpha research | Historical data, factor libraries, verified backtest receipts |
| **Fund Manager** | Portfolio oversight, risk monitoring, compliance | Aggregated PnL, exposure reports, audit trail |

---

## 3. Core Capabilities

### 3.1 Market Data (Real-Time + Historical)

**Real-Time Feeds**
- Crypto: Binance, Coinbase, Kraken, Bybit WebSocket streams
- Equities: Polygon.io, Alpaca, IEX Cloud
- Forex: OANDA, FXCM
- Aggregated order books (Level 2 / Level 3 where available)

**Historical Data**
- OHLCV bars: 1m, 5m, 15m, 1h, 4h, 1d
- Tick data for supported exchanges
- Corporate actions, splits, dividends
- On-chain data for crypto (DEX volumes, whale movements)

**Data Model**
```typescript
interface MarketTick {
  symbol: string;
  exchange: string;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  last: number;
  lastSize: number;
  timestamp: number; // microseconds
}

interface OHLCV {
  symbol: string;
  interval: '1m' | '5m' | '15m' | '1h' | '4h' | '1d';
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  timestamp: number;
}

interface OrderBookLevel {
  price: number;
  size: number;
  orders?: number; // number of orders at this level
}

interface OrderBook {
  symbol: string;
  exchange: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  timestamp: number;
}
```

### 3.2 Order Management System (OMS)

**Order Types**
- Market, Limit, Stop, Stop-Limit
- Iceberg / hidden quantity
- Trailing stop
- Bracket orders (entry + stop + target)
- Time-in-force: GTC, IOC, FOK, GTD

**Order Lifecycle**
```
DRAFT → STAGED → SUBMITTED → ACKNOWLEDGED → PARTIAL_FILL → FILLED
                    ↓              ↓
                 REJECTED       CANCELLED
```

**Position Tracking**
```typescript
interface Position {
  symbol: string;
  exchange: string;
  side: 'long' | 'short' | 'flat';
  quantity: number;
  avgEntryPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  realizedPnl: number;
  openTimestamp: number;
}

interface PortfolioSummary {
  totalEquity: number;
  cashBalance: number;
  marginUsed: number;
  marginAvailable: number;
  totalUnrealizedPnl: number;
  totalRealizedPnl: number;
  positions: Position[];
}
```

**Risk Controls**
- Per-symbol position limits
- Portfolio-level exposure limits
- Max drawdown circuit breaker
- Order rate limits
- Fat-finger protection (price deviation checks)

### 3.3 Charting & Analytics

**Chart Types**
- Candlestick, Line, Area, Heikin-Ashi
- Multi-pane with synchronized time axis
- Drawing tools: trendlines, Fibonacci, channels

**Technical Indicators**
- Trend: SMA, EMA, VWAP, Bollinger Bands, Ichimoku
- Momentum: RSI, MACD, Stochastic, CCI
- Volume: OBV, Volume Profile, CVD
- Volatility: ATR, Keltner Channels, Historical Vol

**Quantitative Tools**
- Correlation matrix (rolling window)
- Beta / hedge ratio calculator
- Implied volatility surface (for options)
- Factor exposure analysis
- Regime detection (HMM-based)

**Library Choice**: TradingView Lightweight Charts or custom WebGL renderer for performance.

### 3.4 Agent Integration (The Differentiator)

This is where Atlas diverges from traditional terminals.

**Agent Capabilities**
```typescript
interface TradingAgent {
  id: string;
  name: string;
  type: 'signal' | 'execution' | 'risk' | 'portfolio';
  strategy?: string; // reference to strategy definition
  status: 'idle' | 'running' | 'paused' | 'error';
  mode: 'backtest' | 'paper' | 'live';
  permissions: AgentPermissions;
}

interface AgentPermissions {
  canSubmitOrders: boolean;
  canCancelOrders: boolean;
  maxOrderSize: number;
  maxPositionSize: number;
  allowedSymbols: string[] | '*';
  requiresConfirmation: 'none' | 'above_threshold' | 'always';
  confirmationThreshold?: number; // USD notional
}
```

**Agent Actions (via Cyntra Kernel)**
- `signal.generate` - Produce buy/sell/hold signals
- `order.stage` - Create order in STAGED state (requires human confirm)
- `order.submit` - Submit order (if permissions allow)
- `order.cancel` - Cancel open order
- `position.query` - Read current positions
- `market.observe` - Subscribe to market data
- `backtest.run` - Execute strategy on historical data

**Verified Execution**
Every agent action produces a proof bundle:
```typescript
interface AgentActionReceipt {
  actionId: string;
  agentId: string;
  action: string;
  params: Record<string, unknown>;
  result: 'success' | 'rejected' | 'error';
  timestamp: number;

  // Verification
  inputHash: string;    // Hash of market state at decision time
  outputHash: string;   // Hash of action result
  proofBundleCid?: string; // IPFS CID if published
}
```

**Human-in-the-Loop Modes**

| Mode | Agent Can | Human Must |
|------|-----------|------------|
| **Advisory** | Generate signals, stage orders | Approve all executions |
| **Semi-Auto** | Execute below threshold | Approve large orders |
| **Full-Auto** | Execute within limits | Monitor, can pause |

### 3.5 Backtesting & Paper Trading

**Backtest Engine**
- Event-driven simulation with realistic fills
- Slippage models: fixed, percentage, volume-based
- Commission models per exchange
- Survivorship-bias-free data

**Backtest Output**
```typescript
interface BacktestResult {
  strategyId: string;
  startDate: string;
  endDate: string;

  // Performance
  totalReturn: number;
  annualizedReturn: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdown: number;
  maxDrawdownDuration: number; // days
  calmarRatio: number;

  // Trading stats
  totalTrades: number;
  winRate: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number;

  // Risk
  volatility: number;
  beta: number;
  var95: number; // Value at Risk 95%

  // Verification
  receiptHash: string;
  proofBundleCid?: string;
}
```

**Paper Trading**
- Real-time execution against live data
- Simulated fills with realistic latency
- Same agent permissions as live trading
- Transitions to live with config change only

---

## 4. Panel Types

### 4.1 Core Panels

| Panel | Purpose | Data Source |
|-------|---------|-------------|
| **Quote** | Real-time bid/ask/last for single symbol | WebSocket feed |
| **Watchlist** | Multi-symbol monitoring with columns | WebSocket feed |
| **Chart** | OHLCV + indicators + drawings | Historical + real-time |
| **Depth** | Order book visualization | Level 2 feed |
| **Time & Sales** | Trade tape | Tick feed |
| **Positions** | Current holdings with PnL | OMS |
| **Orders** | Open/filled/cancelled orders | OMS |
| **News** | Market news with sentiment | News API |

### 4.2 Agent Panels

| Panel | Purpose |
|-------|---------|
| **Agent Dashboard** | All agents: status, mode, recent actions |
| **Signal Monitor** | Real-time signals from signal agents |
| **Staged Orders** | Orders awaiting human confirmation |
| **Backtest Lab** | Configure and run backtests |
| **Strategy Editor** | Define/edit strategy parameters |
| **Proof Explorer** | Browse execution receipts and proofs |

### 4.3 Analytics Panels

| Panel | Purpose |
|-------|---------|
| **Correlation Matrix** | Rolling correlation heatmap |
| **Factor Exposure** | Portfolio factor loadings |
| **Risk Dashboard** | VaR, Greeks, exposure by sector |
| **Performance** | Equity curve, drawdown, attribution |
| **Scanner** | Screen for symbols matching criteria |

---

## 5. Command Language

Atlas uses a command bar (like Bloomberg) for power users.

### 5.1 Symbol Navigation
```
AAPL            → Open quote for AAPL
BTCUSDT:BINANCE → Specific exchange
AAPL CHART      → Open chart for AAPL
AAPL DEPTH      → Open depth panel
```

### 5.2 Order Entry
```
BUY 100 AAPL @ 150.00       → Stage limit buy
SELL 50 AAPL MKT            → Stage market sell
BUY 100 AAPL STOP 148.00    → Stage stop order
BRACKET AAPL 100 @ 150 SL 145 TP 160  → Bracket order
```

### 5.3 Agent Control
```
AGENT LIST                  → Show all agents
AGENT START momentum-v1     → Start agent
AGENT PAUSE momentum-v1     → Pause agent
AGENT MODE momentum-v1 PAPER → Switch to paper
BACKTEST momentum-v1 2024-01-01 2024-12-31
```

### 5.4 Analytics
```
CORR AAPL MSFT GOOGL 30D    → 30-day correlation matrix
SCAN RSI < 30 AND VOL > 1M  → Symbol scanner
PERF 2024                   → Year performance report
```

### 5.5 Layout Management
```
LAYOUT SAVE trading-desk    → Save current layout
LAYOUT LOAD trading-desk    → Load saved layout
LAYOUT DEFAULT              → Reset to default
```

---

## 6. Data Architecture

### 6.1 Backend Services (BFF)

```
┌─────────────────────────────────────────────────────────────┐
│                     Atlas Web Client                         │
└───────────────────────────┬─────────────────────────────────┘
                            │ WebSocket + REST
┌───────────────────────────▼─────────────────────────────────┐
│                    Atlas BFF (Bun/Hono)                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐          │
│  │ Market Data │  │    OMS      │  │   Agent     │          │
│  │  Gateway    │  │   Router    │  │  Gateway    │          │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘          │
└─────────┼────────────────┼────────────────┼─────────────────┘
          │                │                │
    ┌─────▼─────┐    ┌─────▼─────┐    ┌─────▼─────┐
    │ Exchanges │    │  Brokers  │    │  Cyntra   │
    │ (WS/REST) │    │ (FIX/API) │    │  Kernel   │
    └───────────┘    └───────────┘    └───────────┘
```

### 6.2 Real-Time Data Flow

```typescript
// Client subscribes
ws.send({ type: 'subscribe', channel: 'ticker', symbol: 'BTCUSDT' });

// Server pushes updates
ws.onmessage = (msg) => {
  // { type: 'ticker', symbol: 'BTCUSDT', bid: 42150.5, ask: 42151.0, ... }
};

// Channels
type Channel =
  | 'ticker'      // Best bid/ask + last
  | 'depth'       // Order book updates
  | 'trades'      // Time & sales
  | 'ohlcv'       // Candle updates
  | 'positions'   // Position changes
  | 'orders'      // Order status updates
  | 'signals'     // Agent signals
  | 'alerts';     // Price/condition alerts
```

### 6.3 State Management (Client)

```typescript
// Zustand stores
interface MarketStore {
  tickers: Map<string, MarketTick>;
  orderBooks: Map<string, OrderBook>;
  subscribe: (symbol: string, channels: Channel[]) => void;
  unsubscribe: (symbol: string) => void;
}

interface OMSStore {
  positions: Position[];
  orders: Order[];
  portfolio: PortfolioSummary;
  stageOrder: (order: OrderDraft) => void;
  submitOrder: (orderId: string) => void;
  cancelOrder: (orderId: string) => void;
}

interface AgentStore {
  agents: TradingAgent[];
  signals: Signal[];
  stagedOrders: StagedOrder[];
  approveOrder: (orderId: string) => void;
  rejectOrder: (orderId: string) => void;
}
```

---

## 7. Exchange & Broker Integration

### 7.1 Phase 1: Crypto (CEX)

| Exchange | Data | Trading | Notes |
|----------|------|---------|-------|
| Binance | WebSocket | REST API | Spot + Futures |
| Coinbase | WebSocket | REST API | Spot only |
| Kraken | WebSocket | REST API | Spot + Futures |
| Bybit | WebSocket | REST API | Derivatives focus |

### 7.2 Phase 2: Equities

| Broker/Data | Data | Trading | Notes |
|-------------|------|---------|-------|
| Alpaca | REST + WS | REST API | Commission-free |
| Interactive Brokers | TWS API | TWS API | Full-featured |
| Polygon.io | REST + WS | N/A | Data only |

### 7.3 Phase 3: Multi-Asset

- Forex via OANDA
- Options via IBKR or Tastytrade
- Futures via various FCMs

---

## 8. Security Model

### 8.1 API Key Management

- Keys encrypted at rest (AES-256)
- Keys never sent to client
- Per-key permissions (read-only, trade, withdraw)
- IP allowlisting per key

### 8.2 Agent Permissions

- Agents cannot access raw API keys
- Agents request actions through kernel
- Kernel enforces permissions and limits
- All actions logged with cryptographic receipts

### 8.3 Risk Controls

```typescript
interface RiskLimits {
  // Per-order
  maxOrderNotional: number;
  maxPriceDeviation: number; // from mid

  // Per-symbol
  maxPositionSize: number;
  maxDailyVolume: number;

  // Portfolio
  maxTotalExposure: number;
  maxDrawdown: number; // triggers pause
  maxDailyLoss: number;

  // Rate limits
  maxOrdersPerMinute: number;
  maxCancelsPerMinute: number;
}
```

---

## 9. Implementation Phases

### Phase 0: Foundation (2 weeks)
- [ ] WebSocket infrastructure for real-time data
- [ ] Binance spot data integration
- [ ] Basic Quote, Watchlist, Chart panels with real data
- [ ] Zustand stores for market data

### Phase 1: Order Management (3 weeks)
- [ ] Order model and lifecycle
- [ ] Staged orders with confirmation UI
- [ ] Position tracking with PnL
- [ ] Binance spot order submission
- [ ] Risk limit enforcement

### Phase 2: Agent Integration (3 weeks)
- [ ] Cyntra kernel connection
- [ ] Agent dashboard panel
- [ ] Signal monitor panel
- [ ] Human-in-the-loop confirmation flow
- [ ] Action receipts and proof explorer

### Phase 3: Backtesting (2 weeks)
- [ ] Historical data ingestion
- [ ] Backtest engine with event simulation
- [ ] Backtest lab UI
- [ ] Performance analytics

### Phase 4: Polish & Scale (2 weeks)
- [ ] Additional exchanges (Coinbase, Kraken)
- [ ] Advanced charting (indicators, drawings)
- [ ] Scanner panel
- [ ] Layout persistence and sharing
- [ ] Mobile-responsive adaptations

---

## 10. Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Data latency | < 100ms | Time from exchange to UI |
| Order latency | < 200ms | Time from submit to ack |
| Uptime | 99.9% | During market hours |
| Agent accuracy | > 70% | Backtest vs paper correlation |
| User activation | 50% | Users who place first trade |
| Retention | 40% | Weekly active after 30 days |

---

## 11. Open Questions

1. **Custody**: Do we hold user funds or connect to existing exchange accounts?
2. **Regulatory**: What licenses are needed for different jurisdictions?
3. **Monetization**: Subscription? Per-trade fees? Compute marketplace cut?
4. **Data costs**: How to handle expensive data feeds (Level 2, options)?
5. **Agent marketplace**: Can users publish/sell strategies?

---

## 12. Appendix: Competitive Landscape

| Product | Strengths | Weaknesses | Atlas Advantage |
|---------|-----------|------------|-----------------|
| Bloomberg Terminal | Comprehensive data, industry standard | $24k/year, no agent support | Agent-native, affordable |
| TradingView | Great charts, social | Limited execution, no agents | Integrated OMS + agents |
| QuantConnect | Good backtesting | Complex, no real-time | Unified backtest/live + agents |
| Alpaca | Free trading, API-first | Limited analytics | Full workstation experience |
| 3Commas | Crypto bots | Limited strategies, no verification | Verified execution, flexible agents |

---

## 13. References

- Backbay Platform Architecture: `docs/architecture/backbay-platform-architecture.md`
- Cyntra Kernel: `docs/specs/cyntra_spec.md`
- Run Receipt Spec: `docs/specs/backbay/run-receipt.md`
- bb-ui Components: `docs/plans/2026-01-18-bb-ui-spec.md`
