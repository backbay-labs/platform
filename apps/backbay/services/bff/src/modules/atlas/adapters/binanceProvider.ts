/**
 * Binance Data Provider
 *
 * Bridges the Binance adapter to the Atlas WebSocket infrastructure.
 * Manages upstream subscriptions based on client demand and broadcasts
 * received data to subscribed clients.
 *
 * Responsibilities:
 * - Start/stop the Binance adapter based on client subscriptions
 * - Forward subscription changes from clients to Binance
 * - Normalize Binance data and broadcast to Atlas clients
 * - Handle adapter lifecycle and reconnection
 */

import { BinanceAdapter } from "./binance";
import type { MarketTick, OrderBookUpdate, Trade } from "./types";
import { broadcastToSubscribers } from "../ws";
import { subscriptionManager } from "../subscriptionManager";
import type { Channel, MarketTick as AtlasMarketTick } from "../types";

// ============================================================================
// Configuration
// ============================================================================

const SUBSCRIPTION_SYNC_INTERVAL_MS = 5_000; // Sync subscriptions every 5s
const STARTUP_DELAY_MS = 1_000; // Wait 1s before connecting on first subscription

// ============================================================================
// Binance Data Provider
// ============================================================================

export class BinanceDataProvider {
  private adapter: BinanceAdapter;
  private syncInterval: ReturnType<typeof setInterval> | null = null;
  private started = false;
  private startupTimeout: ReturnType<typeof setTimeout> | null = null;

  // Track what we've subscribed to on Binance side
  private upstreamTickerSymbols = new Set<string>();
  private upstreamDepthSymbols = new Set<string>();
  private upstreamTradeSymbols = new Set<string>();

  constructor() {
    this.adapter = new BinanceAdapter({
      maxReconnectAttempts: 0, // Infinite reconnection
      reconnectBaseDelay: 1000,
      reconnectMaxDelay: 30000,
    });

    this.setupCallbacks();
  }

  // ============================================================================
  // Lifecycle
  // ============================================================================

  /**
   * Start the provider if there are active subscriptions.
   * Call this when the first client connects.
   */
  async start(): Promise<void> {
    if (this.started) {
      return;
    }

    this.started = true;
    console.log("[BinanceProvider] Starting...");

    // Connect to Binance
    try {
      await this.adapter.connect();
      console.log("[BinanceProvider] Connected to Binance");
    } catch (error) {
      console.error("[BinanceProvider] Failed to connect:", error);
      // Adapter will auto-reconnect
    }

    // Start subscription sync interval
    this.startSyncInterval();
  }

  /**
   * Stop the provider.
   * Call this when no clients are connected.
   */
  async stop(): Promise<void> {
    if (!this.started) {
      return;
    }

    console.log("[BinanceProvider] Stopping...");

    this.stopSyncInterval();
    this.clearStartupTimeout();

    await this.adapter.disconnect();
    this.upstreamTickerSymbols.clear();
    this.upstreamDepthSymbols.clear();
    this.upstreamTradeSymbols.clear();
    this.started = false;
  }

  /**
   * Check if provider is running.
   */
  isRunning(): boolean {
    return this.started;
  }

  // ============================================================================
  // Callback Setup
  // ============================================================================

  private setupCallbacks(): void {
    // Handle ticker updates
    this.adapter.onTicker((tick) => {
      this.handleTickerUpdate(tick);
    });

    // Handle depth updates
    this.adapter.onDepth((book) => {
      this.handleDepthUpdate(book);
    });

    // Handle trade updates
    this.adapter.onTrade((trade) => {
      this.handleTradeUpdate(trade);
    });

    // Handle errors
    this.adapter.onError((error) => {
      console.error("[BinanceProvider] Adapter error:", error.message);
    });

    // Handle state changes
    this.adapter.onStateChange((state) => {
      console.log(`[BinanceProvider] Adapter state: ${state}`);

      if (state === "connected") {
        // Resync subscriptions after reconnection
        this.syncSubscriptions();
      }
    });
  }

  // ============================================================================
  // Data Handlers
  // ============================================================================

  private handleTickerUpdate(tick: MarketTick): void {
    // Convert to Atlas format
    const atlasData: AtlasMarketTick = {
      symbol: tick.symbol,
      price: tick.last,
      bid: tick.bid,
      ask: tick.ask,
      bidSize: tick.bidSize,
      askSize: tick.askSize,
      volume: 0, // Binance ticker doesn't include in this message type
      change: 0,
      changePercent: 0,
      high: 0,
      low: 0,
      open: 0,
      previousClose: 0,
      timestamp: tick.timestamp,
    };

    broadcastToSubscribers("ticker", tick.symbol, {
      type: "ticker",
      data: atlasData,
    });
  }

  private handleDepthUpdate(book: OrderBookUpdate): void {
    // Convert to Atlas format (array tuples)
    const atlasData = {
      symbol: book.symbol,
      bids: book.bids.map((b) => [b.price, b.size] as [number, number]),
      asks: book.asks.map((a) => [a.price, a.size] as [number, number]),
      timestamp: book.timestamp,
    };

    broadcastToSubscribers("depth", book.symbol, {
      type: "depth",
      data: atlasData,
    });
  }

  private handleTradeUpdate(trade: Trade): void {
    // Convert to Atlas format
    const atlasData = {
      symbol: trade.symbol,
      id: trade.id,
      price: trade.price,
      quantity: trade.size,
      side: trade.side,
      timestamp: trade.timestamp,
    };

    broadcastToSubscribers("trades", trade.symbol, {
      type: "trade",
      data: atlasData,
    });
  }

  // ============================================================================
  // Subscription Synchronization
  // ============================================================================

  /**
   * Sync upstream subscriptions with what clients want.
   * This ensures we're subscribed to exactly what clients need.
   */
  private syncSubscriptions(): void {
    if (!this.adapter.isConnected()) {
      return;
    }

    // Get what clients want
    const wantedTicker = new Set(subscriptionManager.getActiveSymbols("ticker"));
    const wantedDepth = new Set(subscriptionManager.getActiveSymbols("depth"));
    const wantedTrades = new Set(subscriptionManager.getActiveSymbols("trades"));

    // Sync ticker subscriptions
    this.syncChannel("ticker", wantedTicker, this.upstreamTickerSymbols, (syms) => {
      this.adapter.subscribeTicker(syms);
    }, (syms) => {
      this.adapter.unsubscribeTicker(syms);
    });

    // Sync depth subscriptions
    this.syncChannel("depth", wantedDepth, this.upstreamDepthSymbols, (syms) => {
      this.adapter.subscribeDepth(syms);
    }, (syms) => {
      this.adapter.unsubscribeDepth(syms);
    });

    // Sync trade subscriptions
    this.syncChannel("trades", wantedTrades, this.upstreamTradeSymbols, (syms) => {
      this.adapter.subscribeTrades(syms);
    }, (syms) => {
      this.adapter.unsubscribeTrades(syms);
    });
  }

  private syncChannel(
    channel: string,
    wanted: Set<string>,
    current: Set<string>,
    subscribe: (symbols: string[]) => void,
    unsubscribe: (symbols: string[]) => void
  ): void {
    // Find new symbols to subscribe
    const toSubscribe: string[] = [];
    for (const symbol of wanted) {
      if (!current.has(symbol)) {
        toSubscribe.push(symbol);
      }
    }

    // Find symbols to unsubscribe
    const toUnsubscribe: string[] = [];
    for (const symbol of current) {
      if (!wanted.has(symbol)) {
        toUnsubscribe.push(symbol);
      }
    }

    // Execute subscription changes
    if (toSubscribe.length > 0) {
      console.log(`[BinanceProvider] Subscribing to ${channel}: ${toSubscribe.join(", ")}`);
      subscribe(toSubscribe);
      toSubscribe.forEach((s) => current.add(s));
    }

    if (toUnsubscribe.length > 0) {
      console.log(`[BinanceProvider] Unsubscribing from ${channel}: ${toUnsubscribe.join(", ")}`);
      unsubscribe(toUnsubscribe);
      toUnsubscribe.forEach((s) => current.delete(s));
    }
  }

  private startSyncInterval(): void {
    if (this.syncInterval) {
      return;
    }

    // Run initial sync
    this.syncSubscriptions();

    // Then sync periodically to catch any drift
    this.syncInterval = setInterval(() => {
      this.syncSubscriptions();
    }, SUBSCRIPTION_SYNC_INTERVAL_MS);
  }

  private stopSyncInterval(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  private clearStartupTimeout(): void {
    if (this.startupTimeout) {
      clearTimeout(this.startupTimeout);
      this.startupTimeout = null;
    }
  }

  // ============================================================================
  // Public API
  // ============================================================================

  /**
   * Request to subscribe to symbols.
   * This schedules a startup if not already running.
   */
  requestSubscription(channel: Channel, symbols: string[]): void {
    if (!this.started) {
      // Schedule delayed startup to batch initial subscriptions
      if (!this.startupTimeout) {
        this.startupTimeout = setTimeout(() => {
          this.start();
        }, STARTUP_DELAY_MS);
      }
      return;
    }

    // If already running, sync immediately
    this.syncSubscriptions();
  }

  /**
   * Get current provider status.
   */
  getStatus(): {
    running: boolean;
    connected: boolean;
    adapterState: string;
    upstreamSubscriptions: {
      ticker: string[];
      depth: string[];
      trades: string[];
    };
  } {
    return {
      running: this.started,
      connected: this.adapter.isConnected(),
      adapterState: this.adapter.state,
      upstreamSubscriptions: {
        ticker: Array.from(this.upstreamTickerSymbols),
        depth: Array.from(this.upstreamDepthSymbols),
        trades: Array.from(this.upstreamTradeSymbols),
      },
    };
  }
}

// ============================================================================
// Singleton Export
// ============================================================================

/** Default Binance data provider instance */
export const binanceProvider = new BinanceDataProvider();
