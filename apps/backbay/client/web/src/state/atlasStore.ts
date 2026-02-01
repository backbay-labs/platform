/**
 * Atlas Store - Zustand store for Atlas Production Desk state.
 *
 * Manages:
 * - Market instruments (crypto, equities, forex)
 * - Agent economy instruments (compute, artifacts, signals)
 * - Correlation matrix
 * - Market signals feed
 * - Pipelines and staged orders
 * - Connection status
 */

import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { useShallow } from "zustand/shallow";

// =============================================================================
// Types
// =============================================================================

export type InstrumentClass = "market" | "compute" | "artifact" | "signal";
export type InstrumentSubclass =
  | "crypto"
  | "equity"
  | "forex"
  | "commodity"
  | "etf"
  | "index"
  | "agent"
  | "capacity"
  | "model"
  | "dataset"
  | "stream";

export interface Instrument {
  id: string;
  symbol: string;
  name: string;
  class: InstrumentClass;
  subclass: InstrumentSubclass;
  price: number;
  priceUnit: "USD" | "BTC" | "ETH";
  pricingModel: "spot" | "per-hour" | "per-unit" | "subscription";
  delta1h?: number;
  delta24h?: number;
  delta7d?: number;
  bid?: number;
  ask?: number;
  volume24h?: number;
  high24h?: number;
  low24h?: number;
  marketCap?: number;
  // Agent economy specific
  provider?: string;
  trustTier?: "bronze" | "silver" | "gold";
  verified?: boolean;
  capacity?: number;
  throughput?: number;
  // Metadata
  lastUpdate: number;
  source: string;
}

export interface ChartDataPoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export type MarketSignalType =
  | "price_alert"
  | "correlation_anomaly"
  | "agent_output"
  | "order_trigger"
  | "subscription"
  | "published";

export interface MarketSignal {
  id: string;
  type: MarketSignalType;
  timestamp: number;
  instrument?: string;
  value?: number;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface CorrelationMatrix {
  symbols: string[];
  values: number[][]; // values[i][j] = correlation between symbols[i] and symbols[j]
  lastUpdate: number;
}

export interface CorrelationAnomaly {
  symbolA: string;
  symbolB: string;
  current: number;
  baseline: number;
  delta: number;
  timestamp: number;
}

export interface Pipeline {
  id: string;
  name: string;
  status: "idle" | "running" | "paused" | "error";
  nodes: PipelineNode[];
  edges: PipelineEdge[];
  cost: { compute: number; data: number; total: number };
  metrics: { signalsGenerated: number; ordersStaged: number; runtime: number };
}

// React Flow compatible node structure
export interface PipelineNodeData {
  label: string;
  type: "source" | "agent" | "transform" | "sink";
  config?: Record<string, unknown>;
  status?: "idle" | "running" | "error" | "success";
  [key: string]: unknown;
}

export interface PipelineNode {
  id: string;
  type: "source" | "agent" | "transform" | "sink";
  position: { x: number; y: number };
  data: PipelineNodeData;
}

// React Flow compatible edge structure
export interface PipelineEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  type?: string;
}

export interface StagedOrder {
  id: string;
  type: "market" | "compute" | "signal";
  action: "long" | "short" | "lease" | "publish" | "subscribe";
  instrument: string;
  quantity: number;
  price?: number;
  status: "staged" | "executing" | "filled" | "cancelled";
  createdAt: number;
}

export type AlertSeverity = "info" | "warning" | "critical";
export type AlertStatus = "active" | "triggered" | "snoozed" | "dismissed";

export interface Alert {
  id: string;
  expression: string;
  severity: AlertSeverity;
  status: AlertStatus;
  lastValue?: number;
  lastTriggered?: number;
  snoozeUntil?: number;
  createdAt: number;
}

export interface StagedStrategy {
  id: string;
  name: string;
  marketPositions: MarketPosition[];
  computeOperations: ComputeOperation[];
  signalFlows: SignalFlow[];
  pipelineId?: string;
  mode: "paper" | "live";
  status: "draft" | "deployed" | "paused";
  createdAt: number;
}

export interface MarketPosition {
  id: string;
  side: "long" | "short";
  instrument: string;
  quantity: number;
  price?: number;
  orderType: "market" | "limit";
  status: "staged" | "pending" | "filled" | "cancelled";
}

export interface ComputeOperation {
  id: string;
  type: "lease";
  agent: string;
  duration: number;
  durationUnit: "hr" | "job";
  cost: number;
  provider?: string;
  status: "staged" | "active" | "completed" | "cancelled";
}

export interface SignalFlow {
  id: string;
  direction: "publish" | "subscribe";
  signal: string;
  rate: number;
  rateUnit: "/sig" | "/hr";
  provider?: string;
  status: "staged" | "active" | "cancelled";
}

// P&L Tracking
export interface PnLSnapshot {
  timestamp: number;
  unrealizedPnL: number;
  realizedPnL: number;
  totalPnL: number;
  marketValue: number;
  computeCost: number;
  signalRevenue: number;
}

export interface StrategyPnL {
  strategyId: string;
  current: PnLSnapshot;
  history: PnLSnapshot[]; // Rolling 24h history
  highWaterMark: number;
  drawdown: number;
  drawdownPercent: number;
}

// =============================================================================
// Store
// =============================================================================

interface AtlasState {
  // -------------------------------------------------------------------------
  // Instruments
  // -------------------------------------------------------------------------
  instruments: Map<string, Instrument>;
  watchlist: string[];

  // -------------------------------------------------------------------------
  // Chart Data Cache
  // -------------------------------------------------------------------------
  chartData: Map<string, ChartDataPoint[]>;
  chartDataLoading: Set<string>;

  // -------------------------------------------------------------------------
  // Correlations
  // -------------------------------------------------------------------------
  correlationMatrix: CorrelationMatrix | null;
  correlationBaseline: CorrelationMatrix | null; // 30-day baseline for anomaly detection
  anomalies: CorrelationAnomaly[];
  priceHistory: Map<string, number[]>; // For computing correlations
  correlationWindowSize: number;
  anomalyThreshold: number; // Delta threshold for anomaly detection (default 0.25)

  // -------------------------------------------------------------------------
  // Signals
  // -------------------------------------------------------------------------
  signals: MarketSignal[];
  maxSignals: number;

  // -------------------------------------------------------------------------
  // Pipelines
  // -------------------------------------------------------------------------
  pipelines: Pipeline[];
  activePipelineId: string | null;

  // -------------------------------------------------------------------------
  // Staged Orders
  // -------------------------------------------------------------------------
  stagedOrders: StagedOrder[];

  // -------------------------------------------------------------------------
  // Staged Strategies (composite positions)
  // -------------------------------------------------------------------------
  strategies: StagedStrategy[];
  activeStrategyId: string | null;

  // -------------------------------------------------------------------------
  // Alerts
  // -------------------------------------------------------------------------
  alerts: Alert[];

  // -------------------------------------------------------------------------
  // P&L Tracking
  // -------------------------------------------------------------------------
  strategyPnL: Map<string, StrategyPnL>;

  // -------------------------------------------------------------------------
  // Connection Status
  // -------------------------------------------------------------------------
  binanceConnected: boolean;
  yahooLastUpdate: number | null;
  error: string | null;

  // -------------------------------------------------------------------------
  // Actions - Instruments
  // -------------------------------------------------------------------------
  setInstrument(instrument: Instrument): void;
  updateInstrument(id: string, update: Partial<Instrument>): void;
  removeInstrument(id: string): void;
  addToWatchlist(symbol: string): void;
  removeFromWatchlist(symbol: string): void;
  getInstrument(id: string): Instrument | undefined;

  // -------------------------------------------------------------------------
  // Actions - Chart Data
  // -------------------------------------------------------------------------
  setChartData(symbol: string, data: ChartDataPoint[]): void;
  appendChartData(symbol: string, point: ChartDataPoint): void;
  setChartDataLoading(symbol: string, loading: boolean): void;

  // -------------------------------------------------------------------------
  // Actions - Signals
  // -------------------------------------------------------------------------
  pushSignal(signal: Omit<MarketSignal, "id">): void;
  clearSignals(): void;

  // -------------------------------------------------------------------------
  // Actions - Correlations
  // -------------------------------------------------------------------------
  recordPrice(symbol: string, price: number): void;
  computeCorrelationMatrix(symbols: string[]): void;
  setCorrelationMatrix(matrix: CorrelationMatrix): void;
  setCorrelationBaseline(matrix: CorrelationMatrix): void;
  detectAnomalies(): void;
  setAnomalyThreshold(threshold: number): void;
  addAnomaly(anomaly: CorrelationAnomaly): void;
  clearAnomalies(): void;

  // -------------------------------------------------------------------------
  // Actions - Pipelines
  // -------------------------------------------------------------------------
  addPipeline(pipeline: Pipeline): void;
  updatePipeline(id: string, update: Partial<Pipeline>): void;
  removePipeline(id: string): void;
  setActivePipeline(id: string | null): void;

  // -------------------------------------------------------------------------
  // Actions - Staged Orders
  // -------------------------------------------------------------------------
  stageOrder(order: Omit<StagedOrder, "id" | "createdAt" | "status">): void;
  updateStagedOrder(id: string, update: Partial<StagedOrder>): void;
  removeStagedOrder(id: string): void;
  clearStagedOrders(): void;

  // -------------------------------------------------------------------------
  // Actions - Strategies
  // -------------------------------------------------------------------------
  addStrategy(strategy: Omit<StagedStrategy, "id" | "createdAt">): void;
  updateStrategy(id: string, update: Partial<StagedStrategy>): void;
  removeStrategy(id: string): void;
  setActiveStrategy(id: string | null): void;
  addMarketPosition(strategyId: string, position: Omit<MarketPosition, "id" | "status">): void;
  addComputeOperation(strategyId: string, operation: Omit<ComputeOperation, "id" | "status">): void;
  addSignalFlow(strategyId: string, flow: Omit<SignalFlow, "id" | "status">): void;
  removePositionItem(strategyId: string, itemType: "market" | "compute" | "signal", itemId: string): void;

  // -------------------------------------------------------------------------
  // Actions - Alerts
  // -------------------------------------------------------------------------
  addAlert(alert: Omit<Alert, "id" | "createdAt" | "status">): void;
  updateAlert(id: string, update: Partial<Alert>): void;
  removeAlert(id: string): void;
  triggerAlert(id: string, value?: number): void;
  snoozeAlert(id: string, duration: number): void;
  dismissAlert(id: string): void;

  // -------------------------------------------------------------------------
  // Actions - P&L
  // -------------------------------------------------------------------------
  updateStrategyPnL(strategyId: string, snapshot: PnLSnapshot): void;
  computeStrategyPnL(strategyId: string): void;

  // -------------------------------------------------------------------------
  // Actions - Connection
  // -------------------------------------------------------------------------
  setConnectionStatus(source: "binance" | "yahoo", connected: boolean): void;
  setBinanceConnected(connected: boolean): void;
  setYahooLastUpdate(timestamp: number): void;
  setError(error: string | null): void;
}

export const useAtlasStore = create<AtlasState>()(
  subscribeWithSelector((set, get) => ({
    // Initial state
    instruments: new Map(),
    watchlist: ["BTCUSDT", "ETHUSDT", "AAPL", "TSLA", "GOOGL"],
    chartData: new Map(),
    chartDataLoading: new Set(),
    correlationMatrix: null,
    correlationBaseline: null,
    anomalies: [],
    priceHistory: new Map(),
    correlationWindowSize: 100,
    anomalyThreshold: 0.25, // 25% change from baseline triggers anomaly
    signals: [],
    maxSignals: 100,
    pipelines: [],
    activePipelineId: null,
    stagedOrders: [],
    strategies: [],
    activeStrategyId: null,
    alerts: [],
    strategyPnL: new Map(),
    binanceConnected: false,
    yahooLastUpdate: null,
    error: null,

    // =========================================================================
    // Instruments
    // =========================================================================

    setInstrument(instrument) {
      set((state) => {
        const instruments = new Map(state.instruments);
        instruments.set(instrument.id, instrument);
        return { instruments };
      });
    },

    updateInstrument(id, update) {
      set((state) => {
        const instruments = new Map(state.instruments);
        const existing = instruments.get(id);

        if (existing) {
          // Update existing instrument
          instruments.set(id, {
            ...existing,
            ...update,
            lastUpdate: Date.now(),
          });
        } else {
          // Create new instrument with defaults (upsert behavior)
          const symbol = (update as { symbol?: string }).symbol || id;
          const source = (update as { source?: string }).source || "unknown";
          const isCrypto = source === "binance" || symbol.endsWith("USDT") || symbol.endsWith("BTC");

          instruments.set(id, {
            id,
            symbol,
            name: (update as { name?: string }).name || symbol,
            class: isCrypto ? "market" : "market",
            subclass: isCrypto ? "crypto" : "equity",
            price: 0,
            priceUnit: "USD",
            pricingModel: "spot",
            lastUpdate: Date.now(),
            source,
            ...update,
          } as Instrument);
        }

        return { instruments };
      });
    },

    removeInstrument(id) {
      set((state) => {
        const instruments = new Map(state.instruments);
        instruments.delete(id);
        return { instruments };
      });
    },

    addToWatchlist(symbol) {
      set((state) => {
        if (state.watchlist.includes(symbol)) return state;
        return { watchlist: [...state.watchlist, symbol] };
      });
    },

    removeFromWatchlist(symbol) {
      set((state) => ({
        watchlist: state.watchlist.filter((s) => s !== symbol),
      }));
    },

    getInstrument(id) {
      return get().instruments.get(id);
    },

    // =========================================================================
    // Chart Data
    // =========================================================================

    setChartData(symbol, data) {
      set((state) => {
        const chartData = new Map(state.chartData);
        chartData.set(symbol, data);
        return { chartData };
      });
    },

    appendChartData(symbol, point) {
      set((state) => {
        const chartData = new Map(state.chartData);
        const existing = chartData.get(symbol) || [];
        // Append and keep last 1000 points
        const updated = [...existing, point].slice(-1000);
        chartData.set(symbol, updated);
        return { chartData };
      });
    },

    setChartDataLoading(symbol, loading) {
      set((state) => {
        const chartDataLoading = new Set(state.chartDataLoading);
        if (loading) {
          chartDataLoading.add(symbol);
        } else {
          chartDataLoading.delete(symbol);
        }
        return { chartDataLoading };
      });
    },

    // =========================================================================
    // Signals
    // =========================================================================

    pushSignal(signal) {
      set((state) => {
        const newSignal: MarketSignal = {
          ...signal,
          id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        };
        const signals = [newSignal, ...state.signals].slice(0, state.maxSignals);
        return { signals };
      });
    },

    clearSignals() {
      set({ signals: [] });
    },

    // =========================================================================
    // Correlations
    // =========================================================================

    recordPrice(symbol, price) {
      set((state) => {
        const priceHistory = new Map(state.priceHistory);
        const history = priceHistory.get(symbol) || [];
        const newHistory = [...history, price].slice(-state.correlationWindowSize);
        priceHistory.set(symbol, newHistory);
        return { priceHistory };
      });
    },

    computeCorrelationMatrix(symbols) {
      const { priceHistory, correlationWindowSize } = get();

      // Need at least 2 data points for correlation
      const validSymbols = symbols.filter((s) => {
        const history = priceHistory.get(s);
        return history && history.length >= 2;
      });

      if (validSymbols.length < 2) return;

      const n = validSymbols.length;
      const values: number[][] = Array(n)
        .fill(null)
        .map(() => Array(n).fill(0));

      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) {
            values[i][j] = 1;
          } else if (j > i) {
            const histA = priceHistory.get(validSymbols[i]) || [];
            const histB = priceHistory.get(validSymbols[j]) || [];
            const corr = computePearsonCorrelation(histA, histB);
            values[i][j] = corr;
            values[j][i] = corr;
          }
        }
      }

      set({
        correlationMatrix: {
          symbols: validSymbols,
          values,
          lastUpdate: Date.now(),
        },
      });
    },

    setCorrelationMatrix(matrix) {
      set({ correlationMatrix: matrix });

      // Auto-detect anomalies after updating matrix
      get().detectAnomalies();

      // If no baseline exists, set current as baseline
      const state = get();
      if (!state.correlationBaseline) {
        set({ correlationBaseline: { ...matrix, lastUpdate: Date.now() } });
      }
    },

    setCorrelationBaseline(matrix) {
      set({ correlationBaseline: matrix });
    },

    detectAnomalies() {
      const { correlationMatrix, correlationBaseline, anomalyThreshold, anomalies } = get();

      if (!correlationMatrix || !correlationBaseline) return;

      const currentSymbols = correlationMatrix.symbols;
      const baselineSymbols = correlationBaseline.symbols;
      const newAnomalies: CorrelationAnomaly[] = [];

      // Compare each pair
      for (let i = 0; i < currentSymbols.length; i++) {
        for (let j = i + 1; j < currentSymbols.length; j++) {
          const symbolA = currentSymbols[i];
          const symbolB = currentSymbols[j];

          // Find matching indices in baseline
          const baseI = baselineSymbols.indexOf(symbolA);
          const baseJ = baselineSymbols.indexOf(symbolB);

          if (baseI === -1 || baseJ === -1) continue;

          const currentCorr = correlationMatrix.values[i][j];
          const baselineCorr = correlationBaseline.values[baseI][baseJ];
          const delta = currentCorr - baselineCorr;

          // Check if delta exceeds threshold
          if (Math.abs(delta) >= anomalyThreshold) {
            // Check if this anomaly already exists (avoid duplicates)
            const existingAnomaly = anomalies.find(
              (a) =>
                (a.symbolA === symbolA && a.symbolB === symbolB) ||
                (a.symbolA === symbolB && a.symbolB === symbolA)
            );

            // Only add if new or if delta has changed significantly
            if (
              !existingAnomaly ||
              Math.abs(existingAnomaly.delta - delta) > 0.1
            ) {
              newAnomalies.push({
                symbolA,
                symbolB,
                current: currentCorr,
                baseline: baselineCorr,
                delta,
                timestamp: Date.now(),
              });
            }
          }
        }
      }

      // Add new anomalies
      if (newAnomalies.length > 0) {
        set((state) => ({
          anomalies: [...newAnomalies, ...state.anomalies]
            .filter(
              // Deduplicate by pair
              (a, idx, arr) =>
                arr.findIndex(
                  (b) =>
                    (b.symbolA === a.symbolA && b.symbolB === a.symbolB) ||
                    (b.symbolA === a.symbolB && b.symbolB === a.symbolA)
                ) === idx
            )
            .slice(0, 20),
        }));
      }
    },

    setAnomalyThreshold(threshold) {
      set({ anomalyThreshold: threshold });
    },

    addAnomaly(anomaly) {
      set((state) => ({
        anomalies: [anomaly, ...state.anomalies].slice(0, 20),
      }));
    },

    clearAnomalies() {
      set({ anomalies: [] });
    },

    // =========================================================================
    // Pipelines
    // =========================================================================

    addPipeline(pipeline) {
      set((state) => ({
        pipelines: [...state.pipelines, pipeline],
      }));
    },

    updatePipeline(id, update) {
      set((state) => ({
        pipelines: state.pipelines.map((p) =>
          p.id === id ? { ...p, ...update } : p
        ),
      }));
    },

    removePipeline(id) {
      set((state) => ({
        pipelines: state.pipelines.filter((p) => p.id !== id),
        activePipelineId:
          state.activePipelineId === id ? null : state.activePipelineId,
      }));
    },

    setActivePipeline(id) {
      set({ activePipelineId: id });
    },

    // =========================================================================
    // Staged Orders
    // =========================================================================

    stageOrder(order) {
      const newOrder: StagedOrder = {
        ...order,
        id: `order-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        status: "staged",
        createdAt: Date.now(),
      };
      set((state) => ({
        stagedOrders: [...state.stagedOrders, newOrder],
      }));
    },

    updateStagedOrder(id, update) {
      set((state) => ({
        stagedOrders: state.stagedOrders.map((o) =>
          o.id === id ? { ...o, ...update } : o
        ),
      }));
    },

    removeStagedOrder(id) {
      set((state) => ({
        stagedOrders: state.stagedOrders.filter((o) => o.id !== id),
      }));
    },

    clearStagedOrders() {
      set({ stagedOrders: [] });
    },

    // =========================================================================
    // Strategies
    // =========================================================================

    addStrategy(strategy) {
      const newStrategy: StagedStrategy = {
        ...strategy,
        id: `strat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
      };
      set((state) => ({
        strategies: [...state.strategies, newStrategy],
        activeStrategyId: state.activeStrategyId ?? newStrategy.id,
      }));
    },

    updateStrategy(id, update) {
      set((state) => ({
        strategies: state.strategies.map((s) =>
          s.id === id ? { ...s, ...update } : s
        ),
      }));
    },

    removeStrategy(id) {
      set((state) => ({
        strategies: state.strategies.filter((s) => s.id !== id),
        activeStrategyId:
          state.activeStrategyId === id ? null : state.activeStrategyId,
      }));
    },

    setActiveStrategy(id) {
      set({ activeStrategyId: id });
    },

    addMarketPosition(strategyId, position) {
      set((state) => ({
        strategies: state.strategies.map((s) =>
          s.id === strategyId
            ? {
                ...s,
                marketPositions: [
                  ...s.marketPositions,
                  {
                    ...position,
                    id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    status: "staged" as const,
                  },
                ],
              }
            : s
        ),
      }));
    },

    addComputeOperation(strategyId, operation) {
      set((state) => ({
        strategies: state.strategies.map((s) =>
          s.id === strategyId
            ? {
                ...s,
                computeOperations: [
                  ...s.computeOperations,
                  {
                    ...operation,
                    id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    status: "staged" as const,
                  },
                ],
              }
            : s
        ),
      }));
    },

    addSignalFlow(strategyId, flow) {
      set((state) => ({
        strategies: state.strategies.map((s) =>
          s.id === strategyId
            ? {
                ...s,
                signalFlows: [
                  ...s.signalFlows,
                  {
                    ...flow,
                    id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    status: "staged" as const,
                  },
                ],
              }
            : s
        ),
      }));
    },

    removePositionItem(strategyId, itemType, itemId) {
      set((state) => ({
        strategies: state.strategies.map((s) => {
          if (s.id !== strategyId) return s;
          switch (itemType) {
            case "market":
              return {
                ...s,
                marketPositions: s.marketPositions.filter((p) => p.id !== itemId),
              };
            case "compute":
              return {
                ...s,
                computeOperations: s.computeOperations.filter((o) => o.id !== itemId),
              };
            case "signal":
              return {
                ...s,
                signalFlows: s.signalFlows.filter((f) => f.id !== itemId),
              };
            default:
              return s;
          }
        }),
      }));
    },

    // =========================================================================
    // Alerts
    // =========================================================================

    addAlert(alert) {
      const newAlert: Alert = {
        ...alert,
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        status: "active",
        createdAt: Date.now(),
      };
      set((state) => ({
        alerts: [...state.alerts, newAlert],
      }));
    },

    updateAlert(id, update) {
      set((state) => ({
        alerts: state.alerts.map((a) =>
          a.id === id ? { ...a, ...update } : a
        ),
      }));
    },

    removeAlert(id) {
      set((state) => ({
        alerts: state.alerts.filter((a) => a.id !== id),
      }));
    },

    triggerAlert(id, value) {
      set((state) => ({
        alerts: state.alerts.map((a) =>
          a.id === id
            ? {
                ...a,
                status: "triggered" as const,
                lastTriggered: Date.now(),
                lastValue: value,
              }
            : a
        ),
      }));
    },

    snoozeAlert(id, duration) {
      set((state) => ({
        alerts: state.alerts.map((a) =>
          a.id === id
            ? {
                ...a,
                status: "snoozed" as const,
                snoozeUntil: Date.now() + duration,
              }
            : a
        ),
      }));
    },

    dismissAlert(id) {
      set((state) => ({
        alerts: state.alerts.map((a) =>
          a.id === id ? { ...a, status: "dismissed" as const } : a
        ),
      }));
    },

    // =========================================================================
    // P&L Tracking
    // =========================================================================

    updateStrategyPnL(strategyId, snapshot) {
      set((state) => {
        const strategyPnL = new Map(state.strategyPnL);
        const existing = strategyPnL.get(strategyId);

        // Calculate high water mark and drawdown
        const highWaterMark = existing
          ? Math.max(existing.highWaterMark, snapshot.totalPnL)
          : Math.max(0, snapshot.totalPnL);
        const drawdown = highWaterMark - snapshot.totalPnL;
        const drawdownPercent = highWaterMark > 0 ? (drawdown / highWaterMark) * 100 : 0;

        // Keep rolling 24h history (1 snapshot per minute = 1440 entries max)
        const history = existing
          ? [...existing.history, snapshot].slice(-1440)
          : [snapshot];

        strategyPnL.set(strategyId, {
          strategyId,
          current: snapshot,
          history,
          highWaterMark,
          drawdown,
          drawdownPercent,
        });

        return { strategyPnL };
      });
    },

    computeStrategyPnL(strategyId) {
      const state = get();
      const strategy = state.strategies.find((s) => s.id === strategyId);
      if (!strategy) return;

      // Calculate market value from positions using current prices
      let marketValue = 0;
      let unrealizedPnL = 0;

      for (const pos of strategy.marketPositions) {
        const instrument = state.instruments.get(`binance:${pos.instrument}`) ||
                           state.instruments.get(`yahoo:${pos.instrument}`) ||
                           state.instruments.get(pos.instrument);

        if (instrument) {
          const currentValue = pos.quantity * instrument.price;
          const entryValue = pos.quantity * (pos.price || instrument.price);
          marketValue += currentValue;

          const positionPnL = pos.side === 'long'
            ? currentValue - entryValue
            : entryValue - currentValue;
          unrealizedPnL += positionPnL;
        }
      }

      // Calculate compute costs (cost is total for duration)
      const computeCost = strategy.computeOperations
        .filter((op) => op.status === 'active' || op.status === 'staged')
        .reduce((sum, op) => sum + op.cost, 0);

      // Calculate signal revenue/cost
      const signalRevenue = strategy.signalFlows
        .filter((f) => f.status === 'active' || f.status === 'staged')
        .reduce((sum, f) => {
          // Simplified: assume 1 hr of activity for rate calculation
          const hourlyRate = f.rateUnit === '/hr' ? f.rate : f.rate * 10; // Assume 10 signals/hr for /sig
          return sum + (f.direction === 'publish' ? hourlyRate : -hourlyRate);
        }, 0);

      // Realized P&L would come from filled orders - for now track as 0
      const realizedPnL = 0;
      const totalPnL = unrealizedPnL + realizedPnL + signalRevenue - computeCost;

      const snapshot: PnLSnapshot = {
        timestamp: Date.now(),
        unrealizedPnL,
        realizedPnL,
        totalPnL,
        marketValue,
        computeCost,
        signalRevenue,
      };

      // Update P&L
      get().updateStrategyPnL(strategyId, snapshot);
    },

    // =========================================================================
    // Connection
    // =========================================================================

    setConnectionStatus(source, connected) {
      if (source === "binance") {
        set({ binanceConnected: connected });
      } else if (source === "yahoo") {
        set({ yahooLastUpdate: connected ? Date.now() : null });
      }
    },

    setBinanceConnected(connected) {
      set({ binanceConnected: connected });
    },

    setYahooLastUpdate(timestamp) {
      set({ yahooLastUpdate: timestamp });
    },

    setError(error) {
      set({ error });
    },
  }))
);

// =============================================================================
// Correlation Helper
// =============================================================================

function computePearsonCorrelation(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 2) return 0;

  // Use only the overlapping portion
  const xSlice = x.slice(-n);
  const ySlice = y.slice(-n);

  const meanX = xSlice.reduce((a, b) => a + b, 0) / n;
  const meanY = ySlice.reduce((a, b) => a + b, 0) / n;

  let numerator = 0;
  let denomX = 0;
  let denomY = 0;

  for (let i = 0; i < n; i++) {
    const dx = xSlice[i] - meanX;
    const dy = ySlice[i] - meanY;
    numerator += dx * dy;
    denomX += dx * dx;
    denomY += dy * dy;
  }

  const denom = Math.sqrt(denomX * denomY);
  if (denom === 0) return 0;

  return numerator / denom;
}

// =============================================================================
// Selector Hooks
// =============================================================================

export function useInstruments(): Map<string, Instrument> {
  return useAtlasStore((state) => state.instruments);
}

export function useInstrument(id: string): Instrument | undefined {
  return useAtlasStore((state) => state.instruments.get(id));
}

export function useWatchlist(): string[] {
  return useAtlasStore((state) => state.watchlist);
}

export function useWatchlistInstruments(): Instrument[] {
  return useAtlasStore((state) => {
    const instruments: Instrument[] = [];
    for (const symbol of state.watchlist) {
      // Try different ID formats
      const instrument =
        state.instruments.get(`binance:${symbol}`) ||
        state.instruments.get(`yahoo:${symbol}`) ||
        state.instruments.get(symbol);
      if (instrument) {
        instruments.push(instrument);
      }
    }
    return instruments;
  });
}

export function useChartData(symbol: string): ChartDataPoint[] | undefined {
  return useAtlasStore((state) => state.chartData.get(symbol));
}

export function useChartDataLoading(symbol: string): boolean {
  return useAtlasStore((state) => state.chartDataLoading.has(symbol));
}

export function useCorrelationMatrix(): CorrelationMatrix | null {
  return useAtlasStore((state) => state.correlationMatrix);
}

export function useAnomalies(): CorrelationAnomaly[] {
  return useAtlasStore((state) => state.anomalies);
}

export function useMarketSignals(): MarketSignal[] {
  return useAtlasStore((state) => state.signals);
}

export function usePipelines(): Pipeline[] {
  return useAtlasStore((state) => state.pipelines);
}

export function useActivePipeline(): Pipeline | null {
  return useAtlasStore((state) => {
    if (!state.activePipelineId) return null;
    return state.pipelines.find((p) => p.id === state.activePipelineId) || null;
  });
}

export function useStagedOrders(): StagedOrder[] {
  return useAtlasStore((state) => state.stagedOrders);
}

export function useStrategies(): StagedStrategy[] {
  return useAtlasStore((state) => state.strategies);
}

export function useActiveStrategy(): StagedStrategy | null {
  return useAtlasStore((state) => {
    if (!state.activeStrategyId) return null;
    return state.strategies.find((s) => s.id === state.activeStrategyId) || null;
  });
}

export function useAlerts(): Alert[] {
  return useAtlasStore((state) => state.alerts);
}

export function useActiveAlerts(): Alert[] {
  return useAtlasStore((state) =>
    state.alerts.filter((a) => a.status === "active" || a.status === "triggered")
  );
}

export function useConnectionStatus() {
  return useAtlasStore(
    useShallow((state) => ({
      binanceConnected: state.binanceConnected,
      yahooLastUpdate: state.yahooLastUpdate,
      error: state.error,
    }))
  );
}

export function useStrategyPnL(strategyId: string): StrategyPnL | null {
  return useAtlasStore((state) => state.strategyPnL.get(strategyId) || null);
}

export function useAtlasActions() {
  return useAtlasStore(
    useShallow((state) => ({
      // Instruments
      setInstrument: state.setInstrument,
      updateInstrument: state.updateInstrument,
      addToWatchlist: state.addToWatchlist,
      removeFromWatchlist: state.removeFromWatchlist,
      // Signals
      pushSignal: state.pushSignal,
      // Orders
      stageOrder: state.stageOrder,
      // Correlations
      recordPrice: state.recordPrice,
      computeCorrelationMatrix: state.computeCorrelationMatrix,
      setCorrelationBaseline: state.setCorrelationBaseline,
      detectAnomalies: state.detectAnomalies,
      setAnomalyThreshold: state.setAnomalyThreshold,
      // Chart Data
      setChartData: state.setChartData,
      appendChartData: state.appendChartData,
      setChartDataLoading: state.setChartDataLoading,
      // Strategies
      addStrategy: state.addStrategy,
      updateStrategy: state.updateStrategy,
      removeStrategy: state.removeStrategy,
      setActiveStrategy: state.setActiveStrategy,
      addMarketPosition: state.addMarketPosition,
      addComputeOperation: state.addComputeOperation,
      addSignalFlow: state.addSignalFlow,
      removePositionItem: state.removePositionItem,
      // Alerts
      addAlert: state.addAlert,
      updateAlert: state.updateAlert,
      removeAlert: state.removeAlert,
      triggerAlert: state.triggerAlert,
      snoozeAlert: state.snoozeAlert,
      dismissAlert: state.dismissAlert,
      // P&L
      updateStrategyPnL: state.updateStrategyPnL,
      computeStrategyPnL: state.computeStrategyPnL,
      // Connection
      setConnectionStatus: state.setConnectionStatus,
      setBinanceConnected: state.setBinanceConnected,
      setYahooLastUpdate: state.setYahooLastUpdate,
      setError: state.setError,
    }))
  );
}
