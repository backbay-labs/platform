/**
 * Exchange Adapter Types
 *
 * Defines the interface contract for all exchange data adapters.
 * Each adapter normalizes exchange-specific data into a common format.
 */

// ============================================================================
// Normalized Data Types
// ============================================================================

/**
 * Normalized ticker/price data
 */
export interface MarketTick {
  symbol: string;
  exchange: string;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  last: number;
  timestamp: number;
}

/**
 * Single price level in an order book
 */
export interface PriceLevel {
  price: number;
  size: number;
}

/**
 * Normalized order book update
 */
export interface OrderBookUpdate {
  symbol: string;
  exchange: string;
  bids: PriceLevel[];
  asks: PriceLevel[];
  timestamp: number;
}

/**
 * Normalized trade
 */
export interface Trade {
  symbol: string;
  exchange: string;
  id: string;
  price: number;
  size: number;
  side: "buy" | "sell";
  timestamp: number;
}

// ============================================================================
// Callback Types
// ============================================================================

export type TickerCallback = (tick: MarketTick) => void;
export type DepthCallback = (book: OrderBookUpdate) => void;
export type TradeCallback = (trade: Trade) => void;
export type ErrorCallback = (error: Error) => void;
export type StateCallback = (state: ConnectionState) => void;

// ============================================================================
// Connection State
// ============================================================================

export type ConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

// ============================================================================
// Adapter Interface
// ============================================================================

/**
 * Exchange adapter interface that all adapters must implement.
 * Provides a unified API for connecting to different exchanges.
 */
export interface ExchangeAdapter {
  /** Adapter name (e.g., 'binance', 'coinbase') */
  readonly name: string;

  /** Current connection state */
  readonly state: ConnectionState;

  /** Connect to the exchange */
  connect(): Promise<void>;

  /** Disconnect from the exchange */
  disconnect(): Promise<void>;

  /** Subscribe to ticker updates for symbols */
  subscribeTicker(symbols: string[]): void;

  /** Subscribe to order book depth updates for symbols */
  subscribeDepth(symbols: string[]): void;

  /** Subscribe to trade updates for symbols */
  subscribeTrades(symbols: string[]): void;

  /** Unsubscribe from ticker updates for symbols */
  unsubscribeTicker(symbols: string[]): void;

  /** Unsubscribe from depth updates for symbols */
  unsubscribeDepth(symbols: string[]): void;

  /** Unsubscribe from trade updates for symbols */
  unsubscribeTrades(symbols: string[]): void;

  /** Register callback for ticker updates */
  onTicker(callback: TickerCallback): void;

  /** Register callback for depth updates */
  onDepth(callback: DepthCallback): void;

  /** Register callback for trade updates */
  onTrade(callback: TradeCallback): void;

  /** Register callback for errors */
  onError(callback: ErrorCallback): void;

  /** Register callback for connection state changes */
  onStateChange(callback: StateCallback): void;
}

// ============================================================================
// Adapter Configuration
// ============================================================================

export interface AdapterConfig {
  /** Maximum reconnection attempts (0 = infinite) */
  maxReconnectAttempts?: number;

  /** Base delay between reconnection attempts in ms */
  reconnectBaseDelay?: number;

  /** Maximum delay between reconnection attempts in ms */
  reconnectMaxDelay?: number;

  /** Timeout for connection establishment in ms */
  connectionTimeout?: number;
}

export const DEFAULT_ADAPTER_CONFIG: Required<AdapterConfig> = {
  maxReconnectAttempts: 0, // Infinite
  reconnectBaseDelay: 1000,
  reconnectMaxDelay: 30000,
  connectionTimeout: 10000,
};
