/**
 * Binance WebSocket Adapter
 *
 * Connects to Binance spot market real-time data streams.
 * Uses the combined stream endpoint for efficient multi-symbol subscriptions.
 *
 * Binance WebSocket documentation:
 * https://binance-docs.github.io/apidocs/spot/en/#websocket-market-streams
 *
 * Key endpoints:
 * - Combined stream: wss://stream.binance.com:9443/stream?streams=...
 * - Individual: wss://stream.binance.com:9443/ws/<stream>
 *
 * Rate limits:
 * - Max 5 incoming messages per second per connection
 * - Max 1024 streams per connection
 */

import type {
  ExchangeAdapter,
  AdapterConfig,
  ConnectionState,
  MarketTick,
  OrderBookUpdate,
  Trade,
  TickerCallback,
  DepthCallback,
  TradeCallback,
  ErrorCallback,
  StateCallback,
  PriceLevel,
} from "./types";
import { DEFAULT_ADAPTER_CONFIG } from "./types";

// ============================================================================
// Binance Message Types
// ============================================================================

/** Binance 24hr ticker stream message */
interface BinanceTickerMessage {
  e: "24hrTicker";
  E: number; // Event time
  s: string; // Symbol (e.g., "BTCUSDT")
  p: string; // Price change
  P: string; // Price change percent
  w: string; // Weighted average price
  c: string; // Last price
  Q: string; // Last quantity
  b: string; // Best bid price
  B: string; // Best bid quantity
  a: string; // Best ask price
  A: string; // Best ask quantity
  o: string; // Open price
  h: string; // High price
  l: string; // Low price
  v: string; // Total traded base asset volume
  q: string; // Total traded quote asset volume
  O: number; // Statistics open time
  C: number; // Statistics close time
  F: number; // First trade ID
  L: number; // Last trade ID
  n: number; // Total number of trades
}

/** Binance depth stream message (partial book) */
interface BinanceDepthMessage {
  e?: "depthUpdate";
  E?: number; // Event time
  s?: string; // Symbol
  lastUpdateId: number;
  bids: [string, string][]; // [price, quantity][]
  asks: [string, string][]; // [price, quantity][]
}

/** Binance trade stream message */
interface BinanceTradeMessage {
  e: "trade";
  E: number; // Event time
  s: string; // Symbol
  t: number; // Trade ID
  p: string; // Price
  q: string; // Quantity
  b: number; // Buyer order ID
  a: number; // Seller order ID
  T: number; // Trade time
  m: boolean; // Is buyer the market maker
}

/** Combined stream wrapper */
interface BinanceCombinedMessage {
  stream: string;
  data: BinanceTickerMessage | BinanceDepthMessage | BinanceTradeMessage;
}

// ============================================================================
// Stream Type Helpers
// ============================================================================

type StreamType = "ticker" | "depth" | "trade";

function buildStreamName(symbol: string, type: StreamType): string {
  const lowerSymbol = symbol.toLowerCase();
  switch (type) {
    case "ticker":
      return `${lowerSymbol}@ticker`;
    case "depth":
      return `${lowerSymbol}@depth20@100ms`; // Top 20 levels, 100ms updates
    case "trade":
      return `${lowerSymbol}@trade`;
  }
}

function parseStreamName(stream: string): { symbol: string; type: StreamType } | null {
  const parts = stream.split("@");
  if (parts.length < 2) return null;

  const symbol = parts[0].toUpperCase();
  const streamType = parts[1];

  if (streamType === "ticker") {
    return { symbol, type: "ticker" };
  } else if (streamType.startsWith("depth")) {
    return { symbol, type: "depth" };
  } else if (streamType === "trade") {
    return { symbol, type: "trade" };
  }

  return null;
}

// ============================================================================
// Binance Adapter Implementation
// ============================================================================

export class BinanceAdapter implements ExchangeAdapter {
  readonly name = "binance";

  private ws: WebSocket | null = null;
  private config: Required<AdapterConfig>;
  private _state: ConnectionState = "disconnected";
  private reconnectAttempts = 0;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;

  // Subscriptions tracking
  private tickerSubscriptions = new Set<string>();
  private depthSubscriptions = new Set<string>();
  private tradeSubscriptions = new Set<string>();

  // Callbacks
  private tickerCallbacks: TickerCallback[] = [];
  private depthCallbacks: DepthCallback[] = [];
  private tradeCallbacks: TradeCallback[] = [];
  private errorCallbacks: ErrorCallback[] = [];
  private stateCallbacks: StateCallback[] = [];

  // Message ID for requests
  private messageId = 1;

  constructor(config: AdapterConfig = {}) {
    this.config = { ...DEFAULT_ADAPTER_CONFIG, ...config };
  }

  // ============================================================================
  // State Management
  // ============================================================================

  get state(): ConnectionState {
    return this._state;
  }

  private setState(newState: ConnectionState): void {
    if (this._state !== newState) {
      this._state = newState;
      this.stateCallbacks.forEach((cb) => cb(newState));
    }
  }

  // ============================================================================
  // Connection Management
  // ============================================================================

  async connect(): Promise<void> {
    if (this._state === "connected" || this._state === "connecting") {
      return;
    }

    this.setState("connecting");

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.ws?.close();
        reject(new Error("Connection timeout"));
      }, this.config.connectionTimeout);

      try {
        // Build initial URL with any existing subscriptions
        const url = this.buildWebSocketUrl();
        this.ws = new WebSocket(url);

        this.ws.onopen = () => {
          clearTimeout(timeout);
          this.reconnectAttempts = 0;
          this.setState("connected");
          this.startPingInterval();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onerror = (error) => {
          clearTimeout(timeout);
          const err = new Error("WebSocket error");
          this.emitError(err);
          // Don't reject here - let onclose handle reconnection
        };

        this.ws.onclose = (event) => {
          clearTimeout(timeout);
          this.stopPingInterval();

          if (this._state === "connecting") {
            reject(new Error(`Connection closed: ${event.code}`));
          }

          if (this._state !== "disconnected") {
            this.handleDisconnect();
          }
        };
      } catch (error) {
        clearTimeout(timeout);
        this.setState("disconnected");
        reject(error);
      }
    });
  }

  async disconnect(): Promise<void> {
    this.setState("disconnected");
    this.stopPingInterval();
    this.clearReconnectTimeout();

    if (this.ws) {
      this.ws.onclose = null; // Prevent reconnection
      this.ws.close(1000, "Client disconnect");
      this.ws = null;
    }
  }

  private buildWebSocketUrl(): string {
    const streams = this.getAllStreams();

    if (streams.length === 0) {
      // Connect to a base endpoint; we'll subscribe later
      return "wss://stream.binance.com:9443/ws";
    }

    // Use combined stream for multiple streams
    return `wss://stream.binance.com:9443/stream?streams=${streams.join("/")}`;
  }

  private getAllStreams(): string[] {
    const streams: string[] = [];

    for (const symbol of this.tickerSubscriptions) {
      streams.push(buildStreamName(symbol, "ticker"));
    }
    for (const symbol of this.depthSubscriptions) {
      streams.push(buildStreamName(symbol, "depth"));
    }
    for (const symbol of this.tradeSubscriptions) {
      streams.push(buildStreamName(symbol, "trade"));
    }

    return streams;
  }

  // ============================================================================
  // Reconnection Logic
  // ============================================================================

  private handleDisconnect(): void {
    const { maxReconnectAttempts } = this.config;

    if (maxReconnectAttempts > 0 && this.reconnectAttempts >= maxReconnectAttempts) {
      this.setState("disconnected");
      this.emitError(new Error("Max reconnection attempts reached"));
      return;
    }

    this.setState("reconnecting");
    this.reconnectAttempts++;
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimeout();

    // Exponential backoff with jitter
    const { reconnectBaseDelay, reconnectMaxDelay } = this.config;
    const delay = Math.min(
      reconnectBaseDelay * Math.pow(2, this.reconnectAttempts - 1),
      reconnectMaxDelay
    );
    const jitter = delay * 0.2 * Math.random();
    const actualDelay = delay + jitter;

    console.log(`[BinanceAdapter] Reconnecting in ${Math.round(actualDelay)}ms (attempt ${this.reconnectAttempts})`);

    this.reconnectTimeout = setTimeout(async () => {
      try {
        await this.connect();
        // Resubscribe after reconnection
        this.resubscribeAll();
      } catch (error) {
        // connect() handles reconnection scheduling on failure
      }
    }, actualDelay);
  }

  private clearReconnectTimeout(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }

  // ============================================================================
  // Keep-Alive
  // ============================================================================

  private startPingInterval(): void {
    // Binance doesn't require explicit pings for stream connections,
    // but we send them to detect dead connections
    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        // Send a ping frame
        // Note: Browser WebSocket doesn't expose ping/pong, so we use
        // the Binance subscribe/unsubscribe as a heartbeat alternative
      }
    }, 30000);
  }

  private stopPingInterval(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  // ============================================================================
  // Subscription Management
  // ============================================================================

  subscribeTicker(symbols: string[]): void {
    const newSymbols = symbols.filter((s) => !this.tickerSubscriptions.has(s.toUpperCase()));
    if (newSymbols.length === 0) return;

    newSymbols.forEach((s) => this.tickerSubscriptions.add(s.toUpperCase()));
    this.sendSubscribe(newSymbols.map((s) => buildStreamName(s, "ticker")));
  }

  subscribeDepth(symbols: string[]): void {
    const newSymbols = symbols.filter((s) => !this.depthSubscriptions.has(s.toUpperCase()));
    if (newSymbols.length === 0) return;

    newSymbols.forEach((s) => this.depthSubscriptions.add(s.toUpperCase()));
    this.sendSubscribe(newSymbols.map((s) => buildStreamName(s, "depth")));
  }

  subscribeTrades(symbols: string[]): void {
    const newSymbols = symbols.filter((s) => !this.tradeSubscriptions.has(s.toUpperCase()));
    if (newSymbols.length === 0) return;

    newSymbols.forEach((s) => this.tradeSubscriptions.add(s.toUpperCase()));
    this.sendSubscribe(newSymbols.map((s) => buildStreamName(s, "trade")));
  }

  unsubscribeTicker(symbols: string[]): void {
    const existing = symbols.filter((s) => this.tickerSubscriptions.has(s.toUpperCase()));
    if (existing.length === 0) return;

    existing.forEach((s) => this.tickerSubscriptions.delete(s.toUpperCase()));
    this.sendUnsubscribe(existing.map((s) => buildStreamName(s, "ticker")));
  }

  unsubscribeDepth(symbols: string[]): void {
    const existing = symbols.filter((s) => this.depthSubscriptions.has(s.toUpperCase()));
    if (existing.length === 0) return;

    existing.forEach((s) => this.depthSubscriptions.delete(s.toUpperCase()));
    this.sendUnsubscribe(existing.map((s) => buildStreamName(s, "depth")));
  }

  unsubscribeTrades(symbols: string[]): void {
    const existing = symbols.filter((s) => this.tradeSubscriptions.has(s.toUpperCase()));
    if (existing.length === 0) return;

    existing.forEach((s) => this.tradeSubscriptions.delete(s.toUpperCase()));
    this.sendUnsubscribe(existing.map((s) => buildStreamName(s, "trade")));
  }

  private sendSubscribe(streams: string[]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || streams.length === 0) {
      return;
    }

    const message = {
      method: "SUBSCRIBE",
      params: streams,
      id: this.messageId++,
    };

    this.ws.send(JSON.stringify(message));
  }

  private sendUnsubscribe(streams: string[]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || streams.length === 0) {
      return;
    }

    const message = {
      method: "UNSUBSCRIBE",
      params: streams,
      id: this.messageId++,
    };

    this.ws.send(JSON.stringify(message));
  }

  private resubscribeAll(): void {
    const streams = this.getAllStreams();
    if (streams.length > 0) {
      this.sendSubscribe(streams);
    }
  }

  // ============================================================================
  // Message Handling
  // ============================================================================

  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data);

      // Handle subscription responses
      if (message.result !== undefined && message.id !== undefined) {
        // Subscription/unsubscription response - ignore
        return;
      }

      // Handle combined stream format
      if (message.stream && message.data) {
        const combined = message as BinanceCombinedMessage;
        this.processStreamData(combined.stream, combined.data);
        return;
      }

      // Handle direct stream format (when connected to single stream)
      if (message.e) {
        // We need to infer the symbol from the message
        this.processStreamData("", message);
      }
    } catch (error) {
      this.emitError(new Error(`Failed to parse message: ${data}`));
    }
  }

  private processStreamData(
    stream: string,
    data: BinanceTickerMessage | BinanceDepthMessage | BinanceTradeMessage
  ): void {
    // Determine stream type
    const parsed = stream ? parseStreamName(stream) : null;

    // Handle by event type
    if ("e" in data) {
      switch (data.e) {
        case "24hrTicker":
          this.processTicker(data as BinanceTickerMessage);
          break;
        case "trade":
          this.processTrade(data as BinanceTradeMessage);
          break;
        case "depthUpdate":
          this.processDepth(data as BinanceDepthMessage, (data as BinanceDepthMessage).s || parsed?.symbol || "");
          break;
      }
    } else if ("bids" in data && "asks" in data) {
      // Partial book depth (no event type)
      const symbol = parsed?.symbol || "";
      this.processDepth(data as BinanceDepthMessage, symbol);
    }
  }

  private processTicker(data: BinanceTickerMessage): void {
    const tick: MarketTick = {
      symbol: data.s,
      exchange: "binance",
      bid: parseFloat(data.b),
      ask: parseFloat(data.a),
      bidSize: parseFloat(data.B),
      askSize: parseFloat(data.A),
      last: parseFloat(data.c),
      timestamp: data.E,
    };

    this.tickerCallbacks.forEach((cb) => cb(tick));
  }

  private processDepth(data: BinanceDepthMessage, symbol: string): void {
    const bids: PriceLevel[] = data.bids.map(([price, size]) => ({
      price: parseFloat(price),
      size: parseFloat(size),
    }));

    const asks: PriceLevel[] = data.asks.map(([price, size]) => ({
      price: parseFloat(price),
      size: parseFloat(size),
    }));

    const update: OrderBookUpdate = {
      symbol: symbol.toUpperCase(),
      exchange: "binance",
      bids,
      asks,
      timestamp: data.E || Date.now(),
    };

    this.depthCallbacks.forEach((cb) => cb(update));
  }

  private processTrade(data: BinanceTradeMessage): void {
    const trade: Trade = {
      symbol: data.s,
      exchange: "binance",
      id: data.t.toString(),
      price: parseFloat(data.p),
      size: parseFloat(data.q),
      side: data.m ? "sell" : "buy", // m = buyer is market maker, so seller initiated
      timestamp: data.T,
    };

    this.tradeCallbacks.forEach((cb) => cb(trade));
  }

  // ============================================================================
  // Callback Registration
  // ============================================================================

  onTicker(callback: TickerCallback): void {
    this.tickerCallbacks.push(callback);
  }

  onDepth(callback: DepthCallback): void {
    this.depthCallbacks.push(callback);
  }

  onTrade(callback: TradeCallback): void {
    this.tradeCallbacks.push(callback);
  }

  onError(callback: ErrorCallback): void {
    this.errorCallbacks.push(callback);
  }

  onStateChange(callback: StateCallback): void {
    this.stateCallbacks.push(callback);
  }

  private emitError(error: Error): void {
    console.error(`[BinanceAdapter] Error:`, error.message);
    this.errorCallbacks.forEach((cb) => cb(error));
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /** Get all currently subscribed ticker symbols */
  getTickerSubscriptions(): string[] {
    return Array.from(this.tickerSubscriptions);
  }

  /** Get all currently subscribed depth symbols */
  getDepthSubscriptions(): string[] {
    return Array.from(this.depthSubscriptions);
  }

  /** Get all currently subscribed trade symbols */
  getTradeSubscriptions(): string[] {
    return Array.from(this.tradeSubscriptions);
  }

  /** Check if connected */
  isConnected(): boolean {
    return this._state === "connected" && this.ws?.readyState === WebSocket.OPEN;
  }
}

// ============================================================================
// Singleton Export
// ============================================================================

/** Default Binance adapter instance */
export const binanceAdapter = new BinanceAdapter();
