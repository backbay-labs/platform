# Atlas Production Desk - Architecture & Implementation Plan

> **Vision:** A unified trading terminal for the production arbitrage economy - where traditional financial assets and agent-economy assets (compute, artifacts, signals) are first-class instruments traded together.

**Date:** 2026-01-19
**Status:** Design Complete - Ready for Implementation
**Author:** Connor + Claude

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [The Production Arbitrage Thesis](#2-the-production-arbitrage-thesis)
3. [System Architecture](#3-system-architecture)
4. [Panel Specifications](#4-panel-specifications)
5. [Data Architecture](#5-data-architecture)
6. [WebGL Chart System](#6-webgl-chart-system)
7. [Pipeline Engine](#7-pipeline-engine)
8. [Type Definitions](#8-type-definitions)
9. [Implementation Phases](#9-implementation-phases)
10. [Research Required](#10-research-required)

---

## 1. Executive Summary

### What We're Building

Atlas evolves from a trading terminal into a **Production Desk** - a cockpit for orchestrating strategies that span:

- **Traditional Markets:** Crypto (BTC, ETH), equities (AAPL, TSLA), forex, commodities
- **Agent Economy:** Compute leases, trained models, datasets, signal streams
- **Hybrid Strategies:** Positions that deploy capital AND agent swarms simultaneously

### Key Innovation

The insight is treating AI agent output as a tradeable asset class. A "position" isn't just "long BTC" - it's:

> "Long ETH + lease sentiment-analysis agents + sell the resulting signal stream + hedge with correlated artifact index"

### Core Panels

| Panel | Purpose |
|-------|---------|
| **Instruments** | Unified watchlist across all asset classes |
| **Correlation Matrix** | Cross-economy correlation heatmap with anomaly detection |
| **Pipeline Composer** | Visual node editor for wiring data → agents → outputs |
| **Staged Orders** | Composite positions spanning both economies |
| **Signals** | Real-time feed of agent outputs and market events |
| **Alerts** | Configurable watchdogs with auto-actions |
| **WebGL Charts** | Custom Three.js charts matching Backbay aesthetic |

### Data Sources

| Source | Assets | Update Frequency |
|--------|--------|------------------|
| Binance WebSocket | Crypto | Real-time (<1s) |
| Yahoo Finance | Equities, Forex | Polling (15s) |
| CoinGecko | Crypto metadata | Polling (30s) |
| Backbay BFF | Compute, Artifacts, Signals | WebSocket + REST |
| Polygon.io (premium) | All US markets | Real-time |

---

## 2. The Production Arbitrage Thesis

### The Shift

Traditional quants arbitrage **price inefficiencies** across markets.

The next generation arbitrages **production inefficiencies** across an emerging economy of AI agent labor.

### The New Economy

The internet is becoming a factory floor of reasoning:

- **Claude, GPT, and successors** are workers producing intellectual output
- **Platforms like Backbay** become exchanges where:
  - Agent capacity is leased (reasoning-hours)
  - Artifacts are sold (trained models, datasets, verified proofs)
  - Signal streams are priced (real-time analysis outputs)
  - Quality tiers matter (gold-verified vs. bronze-raw)

### The Alpha

The quant edge becomes:

1. **See the production landscape** - Which agents produce what, at what cost, at what quality
2. **Spot inefficiencies** - Agent A produces X at cost Y, but market prices X at Z
3. **Compose pipelines** - Chain agents: research → signal → validation → execution
4. **Correlate across economies** - When BTC spikes, does demand for crypto-analysis agents spike?
5. **Deploy capital AND compute** - Unified positions across both economies

---

## 3. System Architecture

### High-Level Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           ATLAS PRODUCTION DESK                         │
│                                                                         │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐       │
│  │ INSTRUMENTS │ │ CORRELATION │ │   PIPELINE  │ │   STAGED    │       │
│  │   PANEL     │ │   MATRIX    │ │  COMPOSER   │ │   ORDERS    │       │
│  └──────┬──────┘ └──────┬──────┘ └──────┬──────┘ └──────┬──────┘       │
│         │               │               │               │               │
│  ┌──────┴───────────────┴───────────────┴───────────────┴──────┐       │
│  │                      ATLAS DATA BUS                          │       │
│  │              (Zustand + FieldBus Integration)                │       │
│  └──────┬───────────────┬───────────────┬───────────────┬──────┘       │
│         │               │               │               │               │
│  ┌──────┴──────┐ ┌──────┴──────┐ ┌──────┴──────┐ ┌──────┴──────┐       │
│  │   SIGNALS   │ │   ALERTS    │ │   CHARTS    │ │    QUOTE    │       │
│  │    PANEL    │ │    PANEL    │ │   (WebGL)   │ │    PANEL    │       │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘       │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
                    ▼               ▼               ▼
        ┌───────────────┐ ┌───────────────┐ ┌───────────────┐
        │  MARKET DATA  │ │ REALM ECONOMY │ │   PIPELINE    │
        │   ADAPTER     │ │    CLIENT     │ │    RUNNER     │
        └───────┬───────┘ └───────┬───────┘ └───────┬───────┘
                │                 │                 │
    ┌───────────┼─────────┐      │       ┌─────────┼─────────┐
    │           │         │      │       │         │         │
    ▼           ▼         ▼      ▼       ▼         ▼         ▼
┌───────┐ ┌─────────┐ ┌──────┐ ┌─────┐ ┌──────┐ ┌───────┐ ┌──────┐
│Binance│ │ Yahoo   │ │Coin  │ │Back │ │Agent │ │Signal │ │Order │
│  WS   │ │ Finance │ │Gecko │ │bay  │ │Lease │ │ Pub   │ │Stage │
│       │ │         │ │      │ │ BFF │ │      │ │       │ │      │
└───────┘ └─────────┘ └──────┘ └─────┘ └──────┘ └───────┘ └──────┘
```

### Component Responsibilities

| Component | Responsibility |
|-----------|----------------|
| **Atlas Data Bus** | Central state store, reactive subscriptions, cross-panel sync |
| **Market Data Adapter** | Normalizes external feeds to unified Instrument schema |
| **Realm Economy Client** | Fetches compute listings, artifacts, signals from Backbay BFF |
| **Pipeline Runner** | Executes composed strategies, bills compute, emits signals |
| **Correlation Computer** | Maintains rolling correlation matrix, detects anomalies |
| **FieldBus Integration** | Cross-panel hover sync, signal propagation |

### Directory Structure

```
src/components/apps/Atlas/
├── Atlas.tsx                    # Main container
├── AtlasCommandBar.tsx          # Command input (existing)
├── AtlasPanel.tsx               # Draggable panel wrapper (existing)
├── types.ts                     # Type definitions
├── index.ts
│
├── panels/
│   ├── InstrumentsPanel.tsx     # NEW - Unified watchlist
│   ├── CorrelationPanel.tsx     # NEW - Matrix + anomalies
│   ├── PipelinePanel.tsx        # NEW - Node composer
│   ├── StagedOrdersPanel.tsx    # NEW - Composite positions
│   ├── SignalsPanel.tsx         # NEW - Real-time signal feed
│   ├── AlertsPanel.tsx          # NEW - Watchdog config
│   ├── QuotePanel.tsx           # EXISTING - enhance
│   ├── ChartPanel.tsx           # EXISTING - replace with WebGL
│   ├── WatchPanel.tsx           # EXISTING - merge into Instruments
│   ├── NewsPanel.tsx            # EXISTING - merge into Signals
│   ├── DepthPanel.tsx           # EXISTING - enhance
│   └── MatrixPanel.tsx          # EXISTING - replace with Correlation
│
├── charts/
│   ├── WebGLChart.tsx           # NEW - Three.js chart container
│   ├── CandlestickRenderer.ts   # NEW - Candle geometry + shaders
│   ├── LineRenderer.ts          # NEW - Line/area charts
│   ├── DepthRenderer.ts         # NEW - Order book visualization
│   ├── HeatmapRenderer.ts       # NEW - Correlation heatmap
│   ├── shaders/
│   │   ├── candle.vert.glsl
│   │   ├── candle.frag.glsl
│   │   ├── glow.frag.glsl
│   │   └── heatmap.frag.glsl
│   └── indicators/
│       ├── SMA.ts
│       ├── EMA.ts
│       ├── Bollinger.ts
│       └── Correlation.ts
│
├── pipeline/
│   ├── PipelineCanvas.tsx       # NEW - Node editor canvas
│   ├── PipelineNode.tsx         # NEW - Individual node component
│   ├── PipelineEdge.tsx         # NEW - Connection line
│   ├── nodes/
│   │   ├── SourceNode.tsx       # Data source nodes
│   │   ├── AgentNode.tsx        # Compute agent nodes
│   │   ├── TransformNode.tsx    # Filter/threshold nodes
│   │   └── SinkNode.tsx         # Output nodes
│   └── runner/
│       ├── PipelineRunner.ts    # Execution engine
│       └── NodeExecutors.ts     # Per-node-type executors
│
├── hooks/
│   ├── useAtlasLayout.ts        # EXISTING - panel management
│   ├── useAtlasCommands.ts      # EXISTING - command parsing
│   ├── useAtlasKeyboard.ts      # EXISTING - shortcuts
│   ├── useMarketData.ts         # NEW - market feed subscription
│   ├── useRealmEconomy.ts       # NEW - agent economy data
│   ├── useCorrelations.ts       # NEW - correlation matrix
│   ├── usePipeline.ts           # NEW - pipeline state
│   └── useSignals.ts            # NEW - signal stream
│
└── lib/
    ├── marketData/
    │   ├── adapter.ts           # Main adapter class
    │   ├── providers/
    │   │   ├── binance.ts       # Binance WebSocket
    │   │   ├── yahoo.ts         # Yahoo Finance polling
    │   │   ├── coingecko.ts     # CoinGecko API
    │   │   └── polygon.ts       # Premium: Polygon.io
    │   └── normalizer.ts        # Schema normalization
    │
    ├── correlations/
    │   ├── computer.ts          # Rolling correlation calc
    │   ├── anomalyDetector.ts   # Threshold-based detection
    │   └── matrix.ts            # Matrix data structure
    │
    ├── alerts/
    │   ├── engine.ts            # Alert evaluation engine
    │   ├── expressions.ts       # DSL parser
    │   └── actions.ts           # Alert action handlers
    │
    └── signals/
        ├── bus.ts               # Signal event bus
        └── types.ts             # Signal schemas
```

---

## 4. Panel Specifications

### 4.1 Instruments Panel

**Purpose:** Unified watchlist where market assets and agent-economy assets appear as one universe.

```
┌─────────────────────────────────────────────────────────────────┐
│ INSTRUMENTS                        [+ ADD] [FILTER ▼] [SORT ▼] │
├─────────────────────────────────────────────────────────────────┤
│ [ALL] [MARKETS ▼] [COMPUTE] [ARTIFACTS] [SIGNALS] [WATCHING]   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  SYM          CLASS      PRICE        Δ24H      VOLUME   TIER  │
│  ─────────────────────────────────────────────────────────────  │
│  BTC          crypto     ◈ 42,847     +2.4%     1.2B     —     │
│  ETH          crypto     ◈ 3,218      +1.8%     847M     —     │
│  AAPL         equity     $ 182.40     -0.3%     52M      —     │
│  EUR/USD      forex      1.0847       +0.1%     —        —     │
│  ─────────────────────────────────────────────────────────────  │
│  AGT-SENT     compute    ◈ 12/hr      +8.2%     142 cap  GOLD  │
│  AGT-VALID    compute    ◈ 8/hr       -2.1%     89 cap   SLVR  │
│  FAB-REND     compute    ◈ 24/job     +0.0%     24 cap   GOLD  │
│  ─────────────────────────────────────────────────────────────  │
│  SIG-ALPHA    signal     ◈ 0.8/sig    +12.4%    847/hr   GOLD  │
│  SIG-MACRO    signal     ◈ 2/hr       +0.0%     —        SLVR  │
│  ─────────────────────────────────────────────────────────────  │
│  MDL-SENT-v3  artifact   ◈ 2,400      —         1 avail  GOLD  │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  47 instruments │ 12 watching │ Last: 00:00:01                  │
└─────────────────────────────────────────────────────────────────┘
```

**Visual Treatment by Class:**

| Class | Color | Icon | Price Format |
|-------|-------|------|--------------|
| Crypto | Gold | ₿ | ◈ 42,000 |
| Equity | Steel | ◇ | $182.40 |
| Forex | Dim | ¤ | 1.0847 |
| Commodity | Amber | ◆ | $2,042/oz |
| Compute | Cyan | ⚙ | ◈ 12/hr |
| Signal | Magenta | ◉ | ◈ 0.8/sig |
| Artifact | Purple | ◈ | ◈ 2,400 |

**Interactions:**

| Action | Result |
|--------|--------|
| Click row | Opens Quote/Detail panel |
| Double-click | Adds to Staged Orders |
| Drag to Pipeline | Creates Source node |
| Right-click | Context menu: Correlate, Watch, Alert |

---

### 4.2 Correlation Matrix Panel

**Purpose:** Visualize relationships across all asset classes, detect anomalies.

```
┌─────────────────────────────────────────────────────────────────┐
│ CORRELATION                       [24H ▼] [HEATMAP] [GRAPH]    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│         BTC    ETH    AAPL   GOLD   AGT-S  SIG-A  FAB-R       │
│  BTC    ·      .82    .34    -.12   .67    .71    .23         │
│  ETH    .82    ·      .28    -.08   .71    .68    .19         │
│  AAPL   .34    .28    ·      .15    .12    .09    .31         │
│  GOLD   -.12   -.08   .15    ·      -.22   -.18   .08         │
│  ─────────────────────────────────────────────────────────────  │
│  AGT-S  .67    .71    .12    -.22   ·      .89    .34         │
│  SIG-A  .71    .68    .09    -.18   .89    ·      .28         │
│  FAB-R  .23    .19    .31    .08    .34    .28    ·           │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│ ANOMALIES (Δ from 30d baseline)                                 │
│ ─────────                                                       │
│ ⚠ BTC↔AGT-SENT: +0.23 (was .44, now .67)    [INVESTIGATE]      │
│ ⚠ GOLD↔SIG-ALPHA: -0.31 (decorrelating)     [CREATE STRATEGY]  │
└─────────────────────────────────────────────────────────────────┘
```

**Three Visualization Modes:**

1. **Heatmap** (default) - Color intensity = correlation strength
2. **Graph** - Force-directed network, distance = inverse correlation
3. **Time Series** - Click cell to see correlation over time

**Color Scale:**

- Strong positive (>0.7): Bright green
- Weak positive (0.3-0.7): Dim green
- Uncorrelated (-0.3 to 0.3): White/gray
- Weak negative (-0.7 to -0.3): Dim red
- Strong negative (<-0.7): Bright red
- Anomaly: Pulsing border

---

### 4.3 Pipeline Composer Panel

**Purpose:** Visual node editor for composing agent-powered strategies.

```
┌─────────────────────────────────────────────────────────────────┐
│ PIPELINE: "ETH Sentiment Arb"                    [RUN] [SAVE]   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   ┌─────────┐                                                   │
│   │◇ ETH    │─────┐                                             │
│   │ PRICE   │     │    ┌───────────┐     ┌───────────┐          │
│   └─────────┘     ├───▶│⚙ SENT    │────▶│△ THRESHOLD│──┐       │
│   ┌─────────┐     │    │  AGENT    │     │  > 0.7    │  │       │
│   │◇ ETH    │─────┘    │           │     └───────────┘  │       │
│   │ NEWS    │          │ ◈12/hr    │                    │       │
│   └─────────┘          │ ●●●○○     │     ┌───────────┐  │       │
│                        └───────────┘  ┌─▶│▽ ALERT   │  │       │
│                                       │  │  PANEL    │  │       │
│   ┌─────────┐     ┌───────────┐      │  └───────────┘  │       │
│   │◇ BTC    │────▶│△ DELTA    │──────┤                  │       │
│   │ PRICE   │     │  vs ETH   │      │  ┌───────────┐  │       │
│   └─────────┘     └───────────┘      └─▶│▽ STAGE    │◀─┘       │
│                                         │  ORDER     │          │
│                                         │ LONG ETH   │          │
│                                         └───────────┘          │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│ COST: ◈12/hr (AGT-SENT)    EST. SIGNALS: ~8/hr    STATUS: IDLE │
└─────────────────────────────────────────────────────────────────┘
```

**Node Types:**

| Type | Icon | Examples | Color |
|------|------|----------|-------|
| Source | ◇ | Price feed, news stream | Gold |
| Agent | ⚙ | Sentiment, validator | Cyan |
| Transform | △ | Filter, threshold, combine | White |
| Sink | ▽ | Alert, order, publish | Green |

**Interactions:**

- Drag from Instruments → creates Source node
- Drag from Compute listings → creates Agent node
- Connect ports by dragging
- Double-click node → edit parameters
- RUN → deploys pipeline, starts billing

---

### 4.4 Staged Orders Panel

**Purpose:** Composite positions spanning both economies.

```
┌─────────────────────────────────────────────────────────────────┐
│ STAGED ORDERS                                                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  STRATEGY: "ETH Sentiment Arb v2"              [EDIT] [CLEAR]   │
│                                                                 │
│  ┌─ MARKET POSITIONS ─────────────────────────────────────────┐ │
│  │  + LONG   ETH      ×0.5        ◈ 1,600      @ market       │ │
│  │  - SHORT  BTC      ×0.02       ◈ 840        @ limit 41,800 │ │
│  │                                SUBTOTAL     ◈ 2,440        │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                 │
│  ┌─ COMPUTE OPERATIONS ───────────────────────────────────────┐ │
│  │  ⚙ LEASE  AGT-SENT     ×4hr    ◈ 48         via FAB-042    │ │
│  │  ⚙ LEASE  AGT-VALID    ×4hr    ◈ 32         via VER-007    │ │
│  │                                SUBTOTAL     ◈ 80/4hr       │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                 │
│  ┌─ SIGNAL FLOW ──────────────────────────────────────────────┐ │
│  │  → PUBLISH  SIG-ETH-SENT       ◈ ~0.5/sig   (projected)    │ │
│  │  ← SUBSCRIBE SIG-MACRO-VOL     ◈ 2/hr       from NODE-019  │ │
│  │                      NET FLOW  ◈ ~-2/hr     (earning)      │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                 │
│  ┌─ PIPELINE ─────────────────────────────────────────────────┐ │
│  │  ▶ DEPLOY  "ETH Sentiment Arb"              attached       │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  CAPITAL: ◈2,440   COMPUTE: ◈80/4hr   NET/4HR: +◈24 (proj)    │
│                                                                 │
│  [SIMULATE]                    [DEPLOY PAPER]    [DEPLOY LIVE] │
└─────────────────────────────────────────────────────────────────┘
```

**Three Deployment Modes:**

1. **Simulate** - Backtest against historical data
2. **Deploy Paper** - Live data, fake execution
3. **Deploy Live** - Real execution + compute billing

---

### 4.5 Signals Panel

**Purpose:** Real-time feed of signals from pipelines, agents, and subscriptions.

```
┌─────────────────────────────────────────────────────────────────┐
│ SIGNALS                           [ALL ▼] [PAUSE] [◈ 12.4 NET] │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  14:23:07  ● AGENT    ETH sentiment spike: 0.847               │
│            │          AGT-SENT → Pipeline "ETH Arb"            │
│            │          [VIEW] [STAGE ORDER]                      │
│                                                                 │
│  14:22:54  ● SOLD     SIG-ETH-SENT consumed ×3                 │
│            │          Revenue: +◈ 1.5                           │
│                                                                 │
│  14:22:31  ● CORR     BTC↔AGT-SENT decorrelating               │
│            │          Was: 0.67 → Now: 0.52                     │
│            │          [INVESTIGATE] [CREATE STRATEGY]           │
│                                                                 │
│  14:22:18  ● TRIGGER  Order staged: LONG ETH ×0.1              │
│            │          [VIEW ORDER] [EXECUTE] [CANCEL]           │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  Signals In: 142    Out: 47    Orders: 12    NET: +◈4.8/hr     │
└─────────────────────────────────────────────────────────────────┘
```

**Signal Types:**

| Type | Color | Source |
|------|-------|--------|
| Price Alert | Yellow | Your alert conditions |
| Correlation | Orange | Matrix anomaly detector |
| Agent Output | Cyan | Your pipeline agents |
| Subscribed | Magenta | External signals |
| Published | Green | Your signals sold |
| Order Trigger | Gold | Pipeline auto-staged |

---

### 4.6 Alerts Panel

**Purpose:** Configurable watchdogs with auto-actions.

```
┌─────────────────────────────────────────────────────────────────┐
│ ALERTS                                    [+ NEW] [ACTIVE: 12] │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  TRIGGERED (3)                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ ⚠ BTC 1hr volatility spike (4.7% > 4%)                     ││
│  │   [DISMISS] [SNOOZE 1H] [OPEN BTC]                         ││
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ ⚠ Pipeline "ETH Arb" runway < 2hr (now: 1.4hr)             ││
│  │   [EXTEND LEASE] [PAUSE PIPELINE] [DISMISS]                ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  WATCHING (9)                                                   │
│  ○ ETH > $3,500                           last: $3,218         │
│  ○ BTC↔ETH < 0.70                         last: 0.82           │
│  ○ AGT-SENT cost > ◈20/hr                 last: ◈12/hr         │
│  ...                                                            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Alert Expression DSL:**

```
// Instruments
ETH.price, BTC.volume_1h, AAPL.delta_24h

// Agent economy
AGT_SENT.cost, AGT_SENT.capacity

// Correlations
CORR(BTC, ETH), CORR(BTC, AGT_SENT)

// Pipeline metrics
PIPELINE("ETH Arb").signals_hr, PIPELINE("ETH Arb").runway

// Portfolio
PORTFOLIO.pnl_24h, PORTFOLIO.drawdown

// Operators
>, <, ==, AND, OR, crosses_above, crosses_below
```

---

## 5. Data Architecture

### 5.1 Unified Instrument Schema

```typescript
interface Instrument {
  id: string;
  symbol: string;
  name: string;

  // Classification
  class: 'market' | 'compute' | 'artifact' | 'signal';
  subclass: 'crypto' | 'equity' | 'forex' | 'commodity' |
            'agent' | 'capacity' | 'model' | 'dataset' | 'stream';

  // Pricing
  price: number;
  priceUnit: '◈' | 'USD' | 'BTC' | 'ETH';
  pricingModel: 'spot' | 'per-hour' | 'per-unit' | 'subscription';

  // Movement
  delta1h: number;
  delta24h: number;
  delta7d: number;

  // Market data (for tradeable assets)
  bid?: number;
  ask?: number;
  volume24h?: number;
  high24h?: number;
  low24h?: number;

  // Agent economy specific
  provider?: string;
  trustTier?: 'bronze' | 'silver' | 'gold';
  verified?: boolean;
  capacity?: number;
  throughput?: number;

  // Correlations (precomputed)
  correlations: Record<string, number>;

  // Metadata
  lastUpdate: number;
  source: string;
}
```

### 5.2 Data Flow

```
EXTERNAL SOURCES                    INTERNAL SOURCES
───────────────                     ────────────────
Binance WS ─────┐                   ┌───── Pipeline Runner
Yahoo Finance ──┤                   │
CoinGecko ──────┼──▶ Market Data ──▶│
Polygon.io ─────┤    Adapter        │
                │                   │
Backbay BFF ────┴──▶ Realm Client ─▶│
                                    │
                                    ▼
                            ┌───────────────┐
                            │  ATLAS STORE  │
                            │               │
                            │ instruments   │
                            │ correlations  │
                            │ signals       │
                            │ alerts        │
                            │ pipelines     │
                            │ staged        │
                            └───────┬───────┘
                                    │
                            FieldBus Integration
                                    │
                                    ▼
                              UI PANELS
```

### 5.3 Market Data Adapter

```typescript
interface MarketDataProvider {
  name: string;
  tier: 'free' | 'premium';
  connect(): Promise<void>;
  disconnect(): void;
  subscribe(symbols: string[], callback: (update: InstrumentUpdate) => void): () => void;
  getQuote(symbol: string): Promise<Instrument>;
  getHistory(symbol: string, interval: string, limit: number): Promise<ChartDataPoint[]>;
}

// Implementations
class BinanceProvider implements MarketDataProvider { }    // Free, real-time crypto
class YahooFinanceProvider implements MarketDataProvider { } // Free, 15min delay equities
class CoinGeckoProvider implements MarketDataProvider { }   // Free, metadata
class PolygonProvider implements MarketDataProvider { }     // Premium, real-time all
```

### 5.4 Correlation Computer

```typescript
class CorrelationComputer {
  private priceHistory: Map<string, number[]>;
  private windowSize: number;

  update(symbol: string, price: number): void;
  compute(symbolA: string, symbolB: string): number;
  computeMatrix(symbols: string[]): CorrelationMatrix;
  detectAnomalies(current: CorrelationMatrix, baseline: CorrelationMatrix, threshold: number): Anomaly[];
}
```

---

## 6. WebGL Chart System

### 6.1 Architecture

```typescript
interface WebGLChartProps {
  instrument: string;
  data: ChartDataPoint[];
  type: 'candle' | 'line' | 'area' | 'depth' | 'heatmap';
  indicators?: Indicator[];
  theme?: ChartTheme;
  onHover?: (point: ChartDataPoint | null) => void;
  onSelect?: (range: [number, number]) => void;
}
```

### 6.2 Visual Style

- **Background:** Deep void (#0a0a0f)
- **Bull candles:** Gold (#d4a84b), hollow
- **Bear candles:** Red (#ff6b6b), filled
- **Glow effects:** Subtle bloom on extremes
- **Grid:** Barely visible, matches panel borders

### 6.3 Shaders

**Candle glow (fragment):**
```glsl
uniform vec3 uBullColor;
uniform vec3 uBearColor;
uniform float uGlowIntensity;
uniform float uTime;

varying float vIsBull;
varying float vIsExtreme;

void main() {
  vec3 baseColor = mix(uBearColor, uBullColor, vIsBull);
  float glow = vIsExtreme * uGlowIntensity * (0.8 + 0.2 * sin(uTime * 2.0));
  vec3 finalColor = baseColor + baseColor * glow;
  gl_FragColor = vec4(finalColor, 1.0);
}
```

### 6.4 Indicators

| Indicator | Parameters | Visual |
|-----------|------------|--------|
| SMA | period | Line overlay |
| EMA | period | Line overlay |
| Bollinger | period, stdDev | Band + center line |
| RSI | period | Separate pane below |
| Volume | — | Bar chart below |
| Correlation | compareWith, window | Line overlay (-1 to 1) |

---

## 7. Pipeline Engine

### 7.1 Pipeline Schema

```typescript
interface Pipeline {
  id: string;
  name: string;
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  status: 'idle' | 'running' | 'paused' | 'error';
  cost: { compute: number; data: number; total: number };
  metrics: { signalsGenerated: number; ordersStaged: number; runtime: number };
}

interface PipelineNode {
  id: string;
  type: 'source' | 'agent' | 'transform' | 'sink';
  config: NodeConfig;
  position: { x: number; y: number };
}

interface PipelineEdge {
  from: string;
  to: string;
  fromPort: string;
  toPort: string;
}
```

### 7.2 Node Types

| Type | Inputs | Outputs | Config |
|------|--------|---------|--------|
| Source | — | DataStream | instrument, feed type |
| Agent | DataStream | ProcessedStream | agentType, provider, params |
| Transform | Stream(s) | Stream | operation, condition |
| Sink | Stream | Action | action type, template |

### 7.3 Execution Model

1. Pipeline validates (no cycles, all ports connected)
2. Topological sort determines execution order
3. Source nodes subscribe to market data
4. Data flows through transform/agent nodes
5. Sinks emit signals, stage orders, or publish
6. Compute costs accumulate based on agent usage

---

## 8. Type Definitions

See `src/components/apps/Atlas/types.ts` for complete definitions:

- `Instrument` - Unified asset schema
- `ChartDataPoint` - OHLCV data
- `Signal` - Signal event
- `Alert` - Alert configuration
- `Pipeline` - Pipeline definition
- `StagedStrategy` - Composite position
- `CorrelationMatrix` - Correlation data structure

---

## 9. Implementation Phases

### Phase 1: Data Foundation (Week 1)

- [ ] Market Data Adapter with Binance WebSocket
- [ ] Yahoo Finance polling for equities
- [ ] Unified Instrument schema and store
- [ ] Basic correlation computer
- [ ] FieldBus integration for cross-panel sync

### Phase 2: Core Panels (Week 2)

- [ ] Instruments Panel (unified watchlist)
- [ ] Enhanced Quote Panel
- [ ] Correlation Matrix Panel (heatmap mode)
- [ ] Signals Panel (basic feed)

### Phase 3: WebGL Charts (Week 3)

- [ ] Three.js chart container
- [ ] Candlestick renderer with shaders
- [ ] Line/area renderer
- [ ] Indicator overlays (SMA, Bollinger)
- [ ] Cross-panel hover sync

### Phase 4: Pipeline System (Week 4)

- [ ] Pipeline Canvas (node editor)
- [ ] Source, Transform, Sink nodes
- [ ] Edge connections
- [ ] Pipeline Runner (simulated)
- [ ] Agent node integration (stub)

### Phase 5: Trading Features (Week 5)

- [ ] Staged Orders Panel
- [ ] Alerts Panel + expression DSL
- [ ] Paper trading mode
- [ ] P&L tracking

### Phase 6: Agent Economy Integration (Week 6)

- [ ] Backbay BFF client for compute/artifacts
- [ ] Real agent node execution
- [ ] Signal publication
- [ ] Compute billing

### Phase 7: Polish (Week 7)

- [ ] Correlation Graph mode
- [ ] Depth chart (WebGL)
- [ ] Performance optimization
- [ ] Mobile responsiveness
- [ ] Keyboard shortcuts

---

## 10. Research Required

Before implementation, research these areas:

### 10.1 Data Source APIs

**Binance WebSocket:**
- Documentation: https://binance-docs.github.io/apidocs/spot/en/#websocket-market-streams
- Rate limits and connection management
- Available streams: trade, kline, depth, ticker

**Yahoo Finance:**
- Unofficial API patterns (no official docs)
- Libraries: `yahoo-finance2` npm package
- Rate limits and reliability

**CoinGecko:**
- Documentation: https://www.coingecko.com/api/documentation
- Free tier limits (10-50 calls/minute)
- Available endpoints: /coins/markets, /simple/price

**Polygon.io (premium):**
- Documentation: https://polygon.io/docs
- Pricing tiers
- WebSocket vs REST tradeoffs

### 10.2 WebGL Charting

**Existing libraries to study:**
- TradingView Lightweight Charts (MIT) - architecture patterns
- uPlot - performance techniques
- Deck.gl - WebGL rendering patterns

**Three.js specifics:**
- InstancedMesh for thousands of candles
- Custom shader materials
- Post-processing (bloom) for glow effects
- Performance on mobile

### 10.3 Node Editor Patterns

**Libraries to evaluate:**
- React Flow - most mature, MIT license
- Rete.js - visual programming focus
- Custom implementation tradeoffs

**UX patterns:**
- Node auto-layout algorithms
- Port type validation
- Undo/redo for graph edits

### 10.4 Backbay BFF Integration

**Questions to answer:**
- Current BFF endpoints for Exchange listings
- WebSocket support for real-time updates
- Authentication for compute leasing
- Signal publication protocol

### 10.5 Signals Architecture

**Review existing code:**
- `src/lib/signals/` - current signal implementation
- FieldBus integration patterns
- Signal schema compatibility

---

## Appendix A: Example Strategies

### Strategy 1: Crypto Sentiment Arbitrage

```
Sources: ETH_PRICE, ETH_NEWS, BTC_PRICE
Agents: AGT-SENT (sentiment analysis)
Logic: When ETH sentiment > 0.7 AND BTC delta < -2%, LONG ETH
Cost: ◈12/hr compute
Expected: ~8 signals/hr
```

### Strategy 2: Cross-Economy Correlation

```
Sources: BTC_PRICE, AGT-SENT_DEMAND
Logic: When CORR(BTC, AGT-SENT) breaks below 0.5, alert
Action: Investigate demand surge, potentially lease compute early
```

### Strategy 3: Signal Arbitrage

```
Sources: SIG-MACRO-VOL (subscribed)
Agents: AGT-VALID (validation)
Logic: Validate external signal, re-publish with verification premium
Revenue: ◈0.5/sig input → ◈1.2/sig output (gold tier)
```

---

*Document version: 1.0.0*
*Ready for implementation*
