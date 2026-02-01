# Atlas Production Desk - Architecture & Implementation Plan

> **Vision:** A unified trading terminal for the production arbitrage economy - where traditional financial assets and agent-economy assets (compute, artifacts, signals) are first-class instruments traded together.

**Date:** 2026-01-19
**Status:** Research Complete - Ready for Implementation
**Author:** Connor + Claude
**Updated:** 2026-01-19 (Research findings integrated)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [The Production Arbitrage Thesis](#2-the-production-arbitrage-thesis)
3. [System Architecture](#3-system-architecture)
4. [Panel Specifications](#4-panel-specifications)
5. [Data Architecture](#5-data-architecture)
6. [Chart System](#6-chart-system)
7. [Pipeline Engine](#7-pipeline-engine)
8. [Type Definitions](#8-type-definitions)
9. [Implementation Phases](#9-implementation-phases)
10. [Research Findings](#10-research-findings)
11. [Existing Codebase Integration](#11-existing-codebase-integration)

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
| **Charts** | TradingView Lightweight Charts + custom Three.js heatmap |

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
│   ├── LightweightChart.tsx     # NEW - TradingView Lightweight Charts wrapper
│   ├── ChartTheme.ts            # NEW - Backbay theme for LWC
│   ├── CorrelationHeatmap.tsx   # NEW - Three.js custom heatmap
│   ├── HeatmapRenderer.ts       # NEW - WebGL heatmap rendering
│   ├── shaders/
│   │   ├── heatmap.vert.glsl
│   │   ├── heatmap.frag.glsl
│   │   └── glow.frag.glsl
│   └── indicators/
│       ├── SMA.ts
│       ├── EMA.ts
│       ├── Bollinger.ts
│       └── Correlation.ts
│
├── pipeline/
│   ├── PipelineCanvas.tsx       # NEW - React Flow wrapper
│   ├── PipelineControls.tsx     # NEW - Zoom/pan controls
│   ├── nodes/
│   │   ├── SourceNode.tsx       # Data source nodes (custom React Flow node)
│   │   ├── AgentNode.tsx        # Compute agent nodes
│   │   ├── TransformNode.tsx    # Filter/threshold nodes
│   │   └── SinkNode.tsx         # Output nodes
│   ├── edges/
│   │   └── DataEdge.tsx         # Custom edge with data type indicators
│   ├── validation/
│   │   └── portTypes.ts         # Port type compatibility rules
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

## 6. Chart System

### 6.1 Strategy: Lightweight Charts + Custom Three.js

**Decision:** Use TradingView Lightweight Charts for candlestick/line/area charts, custom Three.js only for correlation heatmap.

**Rationale:**
- Lightweight Charts is ~45KB, highly optimized for 10K+ candles
- Already handles crosshair, time axis, zoom/pan, touch gestures
- Plugin system for custom overlays
- Custom WebGL for heatmap is justified - it's a novel visualization

### 6.2 Lightweight Charts Integration

```typescript
import { createChart, CandlestickSeries, LineSeries } from 'lightweight-charts';

// Backbay theme configuration
const BACKBAY_CHART_THEME = {
  layout: {
    background: { color: '#0a0a0f' },
    textColor: '#8a8a9a',
  },
  grid: {
    vertLines: { color: 'rgba(138, 138, 154, 0.1)' },
    horzLines: { color: 'rgba(138, 138, 154, 0.1)' },
  },
  crosshair: {
    mode: 0, // Normal
    vertLine: { color: '#d4a84b', width: 1, style: 2 },
    horzLine: { color: '#d4a84b', width: 1, style: 2 },
  },
  rightPriceScale: {
    borderColor: 'rgba(138, 138, 154, 0.2)',
  },
  timeScale: {
    borderColor: 'rgba(138, 138, 154, 0.2)',
    timeVisible: true,
    secondsVisible: false,
  },
};

const CANDLESTICK_OPTIONS = {
  upColor: '#d4a84b',      // Gold for bull
  downColor: '#ff6b6b',    // Red for bear
  borderVisible: false,
  wickUpColor: '#d4a84b',
  wickDownColor: '#ff6b6b',
};
```

### 6.3 LightweightChart Component

```typescript
interface LightweightChartProps {
  instrument: string;
  data: ChartDataPoint[];
  type: 'candle' | 'line' | 'area';
  indicators?: Indicator[];
  onCrosshairMove?: (point: ChartDataPoint | null) => void;
  onVisibleRangeChange?: (range: TimeRange) => void;
}

// Usage
<LightweightChart
  instrument="BTCUSDT"
  data={candleData}
  type="candle"
  indicators={[{ type: 'sma', period: 20 }, { type: 'bollinger', period: 20 }]}
  onCrosshairMove={(point) => emitHover(point)}
/>
```

### 6.4 Custom Three.js Heatmap (Correlation Matrix)

The correlation heatmap uses custom Three.js for animated cells with glow effects:

```glsl
// heatmap.frag.glsl
uniform float uCorrelation;  // -1 to 1
uniform float uIsAnomaly;
uniform float uTime;

void main() {
  // Map correlation to color: red (-1) → white (0) → green (+1)
  vec3 negColor = vec3(1.0, 0.4, 0.4);  // Red
  vec3 zeroColor = vec3(0.3, 0.3, 0.35); // Gray
  vec3 posColor = vec3(0.4, 0.9, 0.5);  // Green

  float t = (uCorrelation + 1.0) / 2.0; // Normalize to 0-1
  vec3 color = t < 0.5
    ? mix(negColor, zeroColor, t * 2.0)
    : mix(zeroColor, posColor, (t - 0.5) * 2.0);

  // Anomaly pulse
  float pulse = uIsAnomaly * 0.3 * (0.5 + 0.5 * sin(uTime * 4.0));
  color += vec3(1.0, 0.8, 0.2) * pulse;

  gl_FragColor = vec4(color, 1.0);
}
```

### 6.5 Indicators (via Lightweight Charts plugins)

| Indicator | Parameters | Implementation |
|-----------|------------|----------------|
| SMA | period | LineSeries overlay |
| EMA | period | LineSeries overlay |
| Bollinger | period, stdDev | 3x LineSeries (upper, middle, lower) |
| RSI | period | Separate chart pane |
| Volume | — | HistogramSeries |
| Correlation | compareWith, window | Custom LineSeries (-1 to 1 scale) |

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

**BFF Market Data Module** (Yahoo Finance must run server-side due to CORS):
- [ ] `POST /api/v1/market/quote` → yahoo-finance2 quote endpoint
- [ ] `GET /api/v1/market/chart` → yahoo-finance2 chart endpoint
- [ ] `WS /api/v1/market/stream` → Binance WebSocket proxy

**Client-Side:**
- [ ] Binance WebSocket provider with reconnection logic
- [ ] Unified Instrument schema and Zustand store (atlasStore.ts)
- [ ] Basic correlation computer
- [ ] FieldBus integration for cross-panel sync (wire up existing provider)

**Key Files:**
```
apps/backbay/services/bff/src/modules/market/
├── yahoo.ts          # yahoo-finance2 wrapper
├── binanceProxy.ts   # WebSocket proxy for Binance
└── routes.ts         # Market data endpoints

apps/backbay/client/web/src/components/apps/Atlas/
├── store/
│   └── atlasStore.ts # Zustand store
└── lib/marketData/
    ├── binanceProvider.ts
    └── normalizer.ts
```

### Phase 2: Core Panels (Week 2)

- [ ] Instruments Panel (unified watchlist) - merge existing WatchPanel
- [ ] Enhanced Quote Panel - connect to live data
- [ ] Correlation Matrix Panel (heatmap mode) - Three.js custom renderer
- [ ] Signals Panel - merge existing NewsPanel, connect to signal stream
- [ ] Wire FieldBus emitters: burst on trade, hover on instrument

**Preserve existing patterns:**
- Command bar system (useAtlasCommands)
- Panel lifecycle (useAtlasLayout)
- Keyboard shortcuts (useAtlasKeyboard)
- localStorage persistence

### Phase 3: Charts with Lightweight Charts (Week 3)

- [ ] Install `lightweight-charts` package
- [ ] LightweightChart.tsx wrapper component with Backbay theme
- [ ] ChartPanel.tsx - replace SVG with Lightweight Charts
- [ ] Indicator overlays (SMA, Bollinger via LineSeries)
- [ ] Cross-panel hover sync via FieldBus
- [ ] Depth chart using Lightweight Charts histogram

**Note:** Significantly faster than custom WebGL. Focus time on novel features.

### Phase 4: Pipeline System with React Flow (Week 4)

- [ ] Install `@xyflow/react` package
- [ ] PipelineCanvas.tsx - React Flow wrapper with Backbay styling
- [ ] Custom node types: SourceNode, AgentNode, TransformNode, SinkNode
- [ ] Port type validation system (portTypes.ts)
- [ ] Edge connections with data type indicators
- [ ] Pipeline Runner (simulated execution)
- [ ] Pipeline serialization/deserialization

**Port Type System:**
```typescript
const PORT_TYPES = {
  source: { outputs: ['price', 'volume', 'news', 'signal'] },
  agent: { inputs: ['data'], outputs: ['processed', 'signal'] },
  transform: { inputs: ['any'], outputs: ['filtered'] },
  sink: { inputs: ['signal', 'trigger'], outputs: [] },
};
```

### Phase 5: Trading Features (Week 5)

- [ ] Staged Orders Panel
- [ ] Alerts Panel + expression DSL parser
- [ ] Paper trading mode (simulated execution)
- [ ] P&L tracking and display

### Phase 6: Agent Economy Integration (Week 6)

- [ ] Backbay BFF client for compute/artifacts
- [ ] Real agent node execution
- [ ] Signal publication
- [ ] Compute billing display

### Phase 7: Polish (Week 7)

- [ ] Correlation Graph mode (force-directed layout)
- [ ] Performance optimization (virtualization for large watchlists)
- [ ] Mobile responsiveness
- [ ] Extended keyboard shortcuts
- [ ] Error boundaries and loading states

---

## 10. Research Findings

Research completed 2026-01-19. Key findings below.

### 10.1 Binance WebSocket API

**Endpoints:**
- Base: `wss://stream.binance.com:9443` or `:443`
- Data-only: `wss://data-stream.binance.vision` (no user data)

**Key Streams:**

| Stream | Format | Update Speed | Use Case |
|--------|--------|--------------|----------|
| `<symbol>@trade` | Real-time trades | ~1ms | Live price ticks |
| `<symbol>@kline_<interval>` | OHLCV candles | 1-2s | Candlestick charts |
| `<symbol>@ticker` | 24hr stats | 1s | Watchlist data |
| `<symbol>@depth<levels>` | Order book | 100ms-1s | Depth panel |
| `<symbol>@bookTicker` | Best bid/ask | Real-time | Quote panel |

**Kline Intervals:** 1s, 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 6h, 8h, 12h, 1d, 3d, 1w, 1M

**Connection Constraints:**
```typescript
const BINANCE_LIMITS = {
  maxConnectionDuration: 24 * 60 * 60 * 1000, // 24h auto-disconnect
  pingInterval: 20_000,                        // Server sends ping every 20s
  pongTimeout: 60_000,                         // Must respond within 60s
  maxStreamsPerConnection: 1024,
  maxConnectionsPerIP: 300,                    // per 5 minutes
  maxMessagesPerSecond: 5,                     // subscribe/unsubscribe
};
```

**Subscription Pattern:**
```typescript
// Subscribe to multiple streams
ws.send(JSON.stringify({
  method: 'SUBSCRIBE',
  params: ['btcusdt@trade', 'btcusdt@kline_1m', 'ethusdt@ticker'],
  id: 1
}));

// Kline payload structure
interface KlineEvent {
  e: 'kline';
  E: number;        // Event time
  s: string;        // Symbol
  k: {
    t: number;      // Kline start time
    T: number;      // Kline close time
    s: string;      // Symbol
    i: string;      // Interval
    o: string;      // Open price
    c: string;      // Close price
    h: string;      // High price
    l: string;      // Low price
    v: string;      // Base volume
    n: number;      // Number of trades
    x: boolean;     // Is kline closed?
  };
}
```

**Reconnection Strategy:**
```typescript
class BinanceProvider {
  private reconnectDelay = 1000;
  private maxReconnectDelay = 30000;

  private scheduleReconnect() {
    setTimeout(() => this.connect(), this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
  }

  private onOpen() {
    this.reconnectDelay = 1000; // Reset on success
    this.resubscribe();         // Re-subscribe to all streams
  }
}
```

### 10.2 Yahoo Finance (yahoo-finance2)

**Package:** `npm install yahoo-finance2` (v3.11.2)

**Critical:** Cannot run in browser due to CORS. Must proxy through BFF.

**Rate Limits:**
- Unofficial: ~2,000-2,500 requests/hour per IP
- Built-in concurrency limit: 4 parallel requests
- 15-minute delay on free data

**Available Modules:**
- `quote` - Current price, bid/ask, volume, 52-week range
- `quoteSummary` - Full company data (financials, profile, etc.)
- `historical` - Historical OHLCV data
- `chart` - Intraday chart data
- `search` - Symbol lookup

**BFF Integration:**
```typescript
// apps/backbay/services/bff/src/modules/market/yahoo.ts
import YahooFinance from 'yahoo-finance2';

const yf = new YahooFinance();

export async function getQuote(symbol: string): Promise<Instrument> {
  const quote = await yf.quote(symbol);
  return {
    id: `yahoo:${symbol}`,
    symbol,
    name: quote.shortName || quote.longName || symbol,
    class: 'market',
    subclass: quote.quoteType === 'EQUITY' ? 'equity' : 'forex',
    price: quote.regularMarketPrice,
    priceUnit: 'USD',
    delta24h: quote.regularMarketChangePercent,
    bid: quote.bid,
    ask: quote.ask,
    volume24h: quote.regularMarketVolume,
    lastUpdate: Date.now(),
    source: 'yahoo',
  };
}

export async function getChart(symbol: string, period: string): Promise<ChartDataPoint[]> {
  const result = await yf.chart(symbol, { period1: period, interval: '1d' });
  return result.quotes.map(q => ({
    timestamp: q.date.getTime(),
    open: q.open,
    high: q.high,
    low: q.low,
    close: q.close,
    volume: q.volume,
  }));
}
```

### 10.3 TradingView Lightweight Charts

**Package:** `npm install lightweight-charts` (v5.1.0)

**Why chosen over custom WebGL:**
- ~45KB minified (smaller than some static chart images)
- Zero dependencies
- Handles 10K+ candles efficiently
- Built-in crosshair, time axis, price axis, zoom/pan
- Touch gesture support for mobile
- Plugin system for custom overlays
- Apache 2.0 license (requires attribution link)

**13.5k GitHub stars, used by 14.6k projects**

**Integration:**
```typescript
import { createChart, CandlestickSeries } from 'lightweight-charts';

const chart = createChart(container, {
  width: 800,
  height: 400,
  layout: {
    background: { color: '#0a0a0f' },
    textColor: '#d4a84b',
  },
});

const candleSeries = chart.addSeries(CandlestickSeries, {
  upColor: '#d4a84b',
  downColor: '#ff6b6b',
  borderVisible: false,
  wickUpColor: '#d4a84b',
  wickDownColor: '#ff6b6b',
});

candleSeries.setData(ohlcData);

// Real-time updates
candleSeries.update(newCandle);
```

### 10.4 React Flow for Pipeline Composer

**Package:** `npm install @xyflow/react` (latest)

**Why chosen:**
- Most mature React node editor
- Handles drag/drop, connections, zoom/pan, minimap
- Custom node and edge components
- Built-in keyboard shortcuts
- Good TypeScript support

**Integration:**
```typescript
import { ReactFlow, applyNodeChanges, applyEdgeChanges, addEdge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const nodeTypes = {
  source: SourceNode,
  agent: AgentNode,
  transform: TransformNode,
  sink: SinkNode,
};

function PipelineCanvas({ pipeline, onUpdate }) {
  const [nodes, setNodes] = useState(pipeline.nodes);
  const [edges, setEdges] = useState(pipeline.edges);

  const onNodesChange = useCallback(
    (changes) => setNodes(nds => applyNodeChanges(changes, nds)),
    []
  );
  const onEdgesChange = useCallback(
    (changes) => setEdges(eds => applyEdgeChanges(changes, eds)),
    []
  );
  const onConnect = useCallback(
    (params) => {
      // Validate port types before connecting
      if (validateConnection(params, nodes)) {
        setEdges(eds => addEdge(params, eds));
      }
    },
    [nodes]
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      fitView
    />
  );
}
```

---

## 11. Existing Codebase Integration

### 11.1 Current Atlas Structure

The existing Atlas component is a Bloomberg-terminal-style interface with these patterns to preserve:

**Existing Files:**
```
Atlas/
├── Atlas.tsx              # Main container - KEEP
├── AtlasCommandBar.tsx    # Bloomberg-style command input - KEEP
├── AtlasPanel.tsx         # Draggable panel wrapper - KEEP
├── AtlasHelp.tsx          # Help modal - KEEP
├── terminalData.ts        # Mock data (REPLACE with live data)
├── hooks/
│   ├── useAtlasLayout.ts  # Panel state + localStorage - KEEP
│   ├── useAtlasCommands.ts # Command parsing - EXTEND
│   └── useAtlasKeyboard.ts # Shortcuts (F1-F8, Ctrl+1-6) - EXTEND
└── panels/
    ├── QuotePanel.tsx     # ENHANCE - connect to live data
    ├── WatchPanel.tsx     # MERGE into InstrumentsPanel
    ├── ChartPanel.tsx     # REPLACE with Lightweight Charts
    ├── NewsPanel.tsx      # MERGE into SignalsPanel
    ├── DepthPanel.tsx     # ENHANCE - connect to live depth
    └── MatrixPanel.tsx    # REPLACE with CorrelationPanel
```

**Key Patterns to Preserve:**

| Pattern | Location | Notes |
|---------|----------|-------|
| Command parsing | useAtlasCommands.ts | Extend with new commands (PIPELINE, CORRELATE, ALERT) |
| Panel lifecycle | useAtlasLayout.ts | add/remove/focus/z-index works well |
| Keyboard shortcuts | useAtlasKeyboard.ts | F-keys and Ctrl+1-6 for quick panel access |
| localStorage persistence | useAtlasLayout.ts | Layout save/load system |
| Cascading panel positions | useAtlasLayout.ts | New panels offset at (20+n*30, 20+n*30) |

**Commands to Add:**
```typescript
// Extend COMMAND_DEFINITIONS in useAtlasCommands.ts
{ cmd: 'PIPELINE', aliases: ['p', 'pipe'], args: 'optional', desc: 'Open Pipeline Composer' },
{ cmd: 'INSTRUMENTS', aliases: ['i', 'inst'], args: 'none', desc: 'Open Instruments Panel' },
{ cmd: 'CORRELATE', aliases: ['corr'], args: 'optional', desc: 'Open Correlation Matrix' },
{ cmd: 'ALERT', aliases: ['a'], args: 'optional', desc: 'Create or view alerts' },
{ cmd: 'STAGE', aliases: ['s'], args: 'required', desc: 'Stage an order' },
```

### 11.2 Signals System Integration

The existing `src/lib/signals/` provides a sophisticated reactive signal system. We can reuse patterns:

**Existing Signal Types:**

| Signal | Range | Market Data Mapping |
|--------|-------|---------------------|
| `urgency` | 0-1 | Volatility spike (1h vol > threshold) |
| `confidence` | 0-1 | Data freshness (time since last update) |
| `drift` | 0-1 | Price vs moving average divergence |
| `focus` | 0-1 | User attention (hover, selection) |
| `cost` | 0-1 | Position risk / available capital |

**Reusable Components:**
- `useSignalStream()` - SSE + polling fallback pattern
- `useOptimisticSignals()` - Instant UI feedback before server confirms
- Signal → CSS token mapping (hue, opacity, pulse animation)

**Signal Bus Pattern for Market Events:**
```typescript
// Extend existing signal infrastructure
interface MarketSignal extends Signal {
  type: 'price_alert' | 'correlation_anomaly' | 'agent_output' | 'order_trigger';
  instrument: string;
  value: number;
  metadata: Record<string, unknown>;
}
```

### 11.3 FieldBusProvider Integration

**Currently NOT integrated with Atlas** but available in the codebase.

**Available Emitters:**
```typescript
const { emitBurst, emitHover, emitHoverLeave, emitLatch } = useFieldEmitters();
```

**Integration Points for Atlas:**

| Action | Emitter | Effect |
|--------|---------|--------|
| Panel drag start | `emitBurst(x, y, 0.3)` | Subtle pulse at grab point |
| Trade execution | `emitBurst(x, y, 0.8)` | Strong pulse indicating activity |
| Price alert trigger | `emitBurst(x, y, 1.0, 200)` | Large radius pulse |
| Instrument hover | `emitHover(x, y, 'probe')` | Probe effect on 3D background |
| Panel focus | `emitLatch(panelId, x, y, 'toggle')` | Persistent anchor point |

**Implementation:**
```typescript
// In Atlas.tsx or a new useAtlasFieldBus hook
const { emitBurst } = useFieldEmitters();

// On successful trade
const handleTradeExecuted = (trade: Trade) => {
  const panelRect = tradePanel.getBoundingClientRect();
  emitBurst(panelRect.left + panelRect.width / 2, panelRect.top, 0.8);
};

// On price alert
const handlePriceAlert = (alert: Alert) => {
  emitBurst(window.innerWidth / 2, window.innerHeight / 2, 1.0, 300);
};
```

### 11.4 Zustand Store Pattern

Match the existing signals store pattern for atlasStore:

```typescript
// src/components/apps/Atlas/store/atlasStore.ts
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

interface AtlasState {
  // Instruments
  instruments: Map<string, Instrument>;
  watchlist: string[];

  // Correlations
  correlationMatrix: CorrelationMatrix | null;
  anomalies: Anomaly[];

  // Signals feed
  signals: MarketSignal[];
  maxSignals: number;

  // Pipelines
  pipelines: Pipeline[];
  activePipelineId: string | null;

  // Staged orders
  staged: StagedOrder[];

  // Connection status
  binanceConnected: boolean;
  yahooLastUpdate: number | null;

  // Actions
  updateInstrument: (id: string, update: Partial<Instrument>) => void;
  addToWatchlist: (symbol: string) => void;
  removeFromWatchlist: (symbol: string) => void;
  pushSignal: (signal: MarketSignal) => void;
  setCorrelationMatrix: (matrix: CorrelationMatrix) => void;
  // ... etc
}

export const useAtlasStore = create<AtlasState>()(
  subscribeWithSelector((set, get) => ({
    instruments: new Map(),
    watchlist: [],
    correlationMatrix: null,
    anomalies: [],
    signals: [],
    maxSignals: 100,
    pipelines: [],
    activePipelineId: null,
    staged: [],
    binanceConnected: false,
    yahooLastUpdate: null,

    updateInstrument: (id, update) => set((state) => {
      const instruments = new Map(state.instruments);
      const existing = instruments.get(id);
      if (existing) {
        instruments.set(id, { ...existing, ...update, lastUpdate: Date.now() });
      }
      return { instruments };
    }),

    pushSignal: (signal) => set((state) => ({
      signals: [signal, ...state.signals].slice(0, state.maxSignals),
    })),

    // ... other actions
  }))
);
```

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

*Document version: 1.1.0*
*Research complete - Ready for implementation*
*Last updated: 2026-01-19*
