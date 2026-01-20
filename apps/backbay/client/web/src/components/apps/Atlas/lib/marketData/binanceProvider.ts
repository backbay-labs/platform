/**
 * Binance WebSocket Provider
 *
 * Real-time market data from Binance WebSocket streams.
 * Handles connection management, reconnection, and stream subscriptions.
 *
 * Connection Constraints:
 * - Max 24h connection duration (auto-disconnect)
 * - Server sends ping every 20s, must respond within 60s
 * - Max 1024 streams per connection
 * - Max 300 connections per 5 minutes per IP
 * - Max 5 subscribe/unsubscribe messages per second
 */

import type { Instrument, ChartDataPoint } from "@/state/atlasStore";

// =============================================================================
// Types
// =============================================================================

export interface BinanceTradeEvent {
  e: "trade";
  E: number; // Event time
  s: string; // Symbol
  t: number; // Trade ID
  p: string; // Price
  q: string; // Quantity
  T: number; // Trade time
  m: boolean; // Is buyer the market maker?
}

export interface BinanceKlineEvent {
  e: "kline";
  E: number; // Event time
  s: string; // Symbol
  k: {
    t: number; // Kline start time
    T: number; // Kline close time
    s: string; // Symbol
    i: string; // Interval
    o: string; // Open price
    c: string; // Close price
    h: string; // High price
    l: string; // Low price
    v: string; // Base volume
    n: number; // Number of trades
    x: boolean; // Is kline closed?
  };
}

export interface BinanceTickerEvent {
  e: "24hrTicker";
  E: number; // Event time
  s: string; // Symbol
  p: string; // Price change
  P: string; // Price change percent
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
}

export interface BinanceBookTickerEvent {
  u: number; // Order book updateId
  s: string; // Symbol
  b: string; // Best bid price
  B: string; // Best bid quantity
  a: string; // Best ask price
  A: string; // Best ask quantity
}

export type BinanceStreamCallback = (data: unknown) => void;

export interface BinanceProviderOptions {
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: Error) => void;
  onTrade?: (symbol: string, price: number, quantity: number) => void;
  onKline?: (symbol: string, kline: ChartDataPoint, isClosed: boolean) => void;
  onTicker?: (symbol: string, data: Partial<Instrument>) => void;
  onBookTicker?: (symbol: string, bid: number, ask: number) => void;
}

// =============================================================================
// Constants
// =============================================================================

const BINANCE_WS_BASE = "wss://stream.binance.com:9443";
const BINANCE_WS_COMBINED = `${BINANCE_WS_BASE}/stream`;

const RECONNECT_DELAY_INITIAL = 1000;
const RECONNECT_DELAY_MAX = 30000;
const PING_TIMEOUT = 60000;

// =============================================================================
// Provider Class
// =============================================================================

export class BinanceProvider {
  private ws: WebSocket | null = null;
  private options: BinanceProviderOptions;
  private subscriptions: Set<string> = new Set();
  private reconnectDelay = RECONNECT_DELAY_INITIAL;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private pingTimeout: ReturnType<typeof setTimeout> | null = null;
  private messageId = 1;
  private isConnecting = false;
  private shouldReconnect = true;

  constructor(options: BinanceProviderOptions = {}) {
    this.options = options;
  }

  // ===========================================================================
  // Connection Management
  // ===========================================================================

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) {
      return;
    }

    this.isConnecting = true;
    this.shouldReconnect = true;

    try {
      this.ws = new WebSocket(BINANCE_WS_COMBINED);

      this.ws.onopen = () => {
        this.isConnecting = false;
        this.reconnectDelay = RECONNECT_DELAY_INITIAL;
        this.options.onConnect?.();

        // Resubscribe to all streams
        if (this.subscriptions.size > 0) {
          this.sendSubscribe(Array.from(this.subscriptions));
        }

        this.resetPingTimeout();
      };

      this.ws.onclose = () => {
        this.isConnecting = false;
        this.options.onDisconnect?.();
        this.clearPingTimeout();

        if (this.shouldReconnect) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (event) => {
        this.isConnecting = false;
        this.options.onError?.(new Error("WebSocket error"));
      };

      this.ws.onmessage = (event) => {
        this.resetPingTimeout();
        this.handleMessage(event.data);
      };
    } catch (error) {
      this.isConnecting = false;
      this.options.onError?.(
        error instanceof Error ? error : new Error("Connection failed")
      );
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.clearReconnectTimeout();
    this.clearPingTimeout();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  // ===========================================================================
  // Subscription Management
  // ===========================================================================

  subscribe(streams: string[]): void {
    for (const stream of streams) {
      this.subscriptions.add(stream.toLowerCase());
    }

    if (this.isConnected()) {
      this.sendSubscribe(streams);
    }
  }

  unsubscribe(streams: string[]): void {
    for (const stream of streams) {
      this.subscriptions.delete(stream.toLowerCase());
    }

    if (this.isConnected()) {
      this.sendUnsubscribe(streams);
    }
  }

  /**
   * Subscribe to trade stream for a symbol
   * Stream: <symbol>@trade
   */
  subscribeTrades(symbols: string[]): void {
    const streams = symbols.map((s) => `${s.toLowerCase()}@trade`);
    this.subscribe(streams);
  }

  /**
   * Subscribe to kline/candlestick stream
   * Stream: <symbol>@kline_<interval>
   * Intervals: 1s, 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 6h, 8h, 12h, 1d, 3d, 1w, 1M
   */
  subscribeKlines(symbols: string[], interval: string = "1m"): void {
    const streams = symbols.map((s) => `${s.toLowerCase()}@kline_${interval}`);
    this.subscribe(streams);
  }

  /**
   * Subscribe to 24hr ticker stream
   * Stream: <symbol>@ticker
   */
  subscribeTickers(symbols: string[]): void {
    const streams = symbols.map((s) => `${s.toLowerCase()}@ticker`);
    this.subscribe(streams);
  }

  /**
   * Subscribe to book ticker stream (best bid/ask)
   * Stream: <symbol>@bookTicker
   */
  subscribeBookTickers(symbols: string[]): void {
    const streams = symbols.map((s) => `${s.toLowerCase()}@bookTicker`);
    this.subscribe(streams);
  }

  /**
   * Unsubscribe from all streams for given symbols
   */
  unsubscribeSymbols(symbols: string[]): void {
    const lowercaseSymbols = symbols.map((s) => s.toLowerCase());
    const streamsToRemove: string[] = [];

    for (const stream of this.subscriptions) {
      for (const symbol of lowercaseSymbols) {
        if (stream.startsWith(symbol)) {
          streamsToRemove.push(stream);
        }
      }
    }

    if (streamsToRemove.length > 0) {
      this.unsubscribe(streamsToRemove);
    }
  }

  // ===========================================================================
  // Private Methods
  // ===========================================================================

  private sendSubscribe(streams: string[]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const message = {
      method: "SUBSCRIBE",
      params: streams.map((s) => s.toLowerCase()),
      id: this.messageId++,
    };

    this.ws.send(JSON.stringify(message));
  }

  private sendUnsubscribe(streams: string[]): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const message = {
      method: "UNSUBSCRIBE",
      params: streams.map((s) => s.toLowerCase()),
      id: this.messageId++,
    };

    this.ws.send(JSON.stringify(message));
  }

  private handleMessage(data: string): void {
    try {
      const parsed = JSON.parse(data);

      // Handle combined stream format
      if (parsed.stream && parsed.data) {
        this.handleStreamData(parsed.stream, parsed.data);
        return;
      }

      // Handle subscription responses
      if (parsed.result !== undefined && parsed.id !== undefined) {
        // Subscription confirmed
        return;
      }

      // Handle errors
      if (parsed.code && parsed.msg) {
        this.options.onError?.(new Error(`Binance error: ${parsed.msg}`));
        return;
      }
    } catch (error) {
      console.error("Failed to parse Binance message:", error);
    }
  }

  private handleStreamData(stream: string, data: unknown): void {
    const parts = stream.split("@");
    if (parts.length < 2) return;

    const symbol = parts[0].toUpperCase();
    const streamType = parts.slice(1).join("@");

    if (streamType === "trade") {
      const event = data as BinanceTradeEvent;
      this.options.onTrade?.(symbol, parseFloat(event.p), parseFloat(event.q));
    } else if (streamType.startsWith("kline_")) {
      const event = data as BinanceKlineEvent;
      const kline: ChartDataPoint = {
        timestamp: event.k.t,
        open: parseFloat(event.k.o),
        high: parseFloat(event.k.h),
        low: parseFloat(event.k.l),
        close: parseFloat(event.k.c),
        volume: parseFloat(event.k.v),
      };
      this.options.onKline?.(symbol, kline, event.k.x);
    } else if (streamType === "ticker") {
      const event = data as BinanceTickerEvent;
      this.options.onTicker?.(symbol, {
        price: parseFloat(event.c),
        delta24h: parseFloat(event.P),
        bid: parseFloat(event.b),
        ask: parseFloat(event.a),
        volume24h: parseFloat(event.v),
        high24h: parseFloat(event.h),
        low24h: parseFloat(event.l),
      });
    } else if (streamType === "bookTicker") {
      const event = data as BinanceBookTickerEvent;
      this.options.onBookTicker?.(
        symbol,
        parseFloat(event.b),
        parseFloat(event.a)
      );
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimeout();

    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, this.reconnectDelay);

    // Exponential backoff
    this.reconnectDelay = Math.min(
      this.reconnectDelay * 2,
      RECONNECT_DELAY_MAX
    );
  }

  private clearReconnectTimeout(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }

  private resetPingTimeout(): void {
    this.clearPingTimeout();

    this.pingTimeout = setTimeout(() => {
      // Connection seems dead, force reconnect
      console.warn("Binance ping timeout, reconnecting...");
      this.ws?.close();
    }, PING_TIMEOUT);
  }

  private clearPingTimeout(): void {
    if (this.pingTimeout) {
      clearTimeout(this.pingTimeout);
      this.pingTimeout = null;
    }
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let providerInstance: BinanceProvider | null = null;

export function getBinanceProvider(
  options?: BinanceProviderOptions
): BinanceProvider {
  if (!providerInstance) {
    providerInstance = new BinanceProvider(options);
  }
  return providerInstance;
}

export function destroyBinanceProvider(): void {
  if (providerInstance) {
    providerInstance.disconnect();
    providerInstance = null;
  }
}
