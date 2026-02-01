/**
 * Atlas WebSocket Types
 *
 * Type definitions for real-time market data communication
 * between Atlas clients and the BFF WebSocket server.
 */

// ============================================================================
// Channel Types
// ============================================================================

/** Available subscription channels for market data */
export type Channel = "ticker" | "depth" | "trades" | "ohlcv";

// ============================================================================
// Market Data Types
// ============================================================================

/** Real-time ticker/quote update */
export interface MarketTick {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  volume: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  open: number;
  previousClose: number;
  timestamp: number;
}

/** Order book depth update */
export interface OrderBookUpdate {
  symbol: string;
  bids: Array<[price: number, quantity: number]>;
  asks: Array<[price: number, quantity: number]>;
  timestamp: number;
}

/** Individual trade execution */
export interface Trade {
  symbol: string;
  id: string;
  price: number;
  quantity: number;
  side: "buy" | "sell";
  timestamp: number;
}

/** OHLCV candle data */
export interface OHLCVCandle {
  symbol: string;
  interval: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  timestamp: number;
  closed: boolean;
}

// ============================================================================
// Client -> Server Messages
// ============================================================================

export interface SubscribeMessage {
  type: "subscribe";
  channel: Channel;
  symbols: string[];
}

export interface UnsubscribeMessage {
  type: "unsubscribe";
  channel: Channel;
  symbols: string[];
}

export interface PingMessage {
  type: "ping";
}

export type ClientMessage = SubscribeMessage | UnsubscribeMessage | PingMessage;

// ============================================================================
// Server -> Client Messages
// ============================================================================

export interface TickerMessage {
  type: "ticker";
  data: MarketTick;
}

export interface DepthMessage {
  type: "depth";
  data: OrderBookUpdate;
}

export interface TradeMessage {
  type: "trade";
  data: Trade;
}

export interface OHLCVMessage {
  type: "ohlcv";
  data: OHLCVCandle;
}

export interface SubscribedMessage {
  type: "subscribed";
  channel: Channel;
  symbols: string[];
}

export interface UnsubscribedMessage {
  type: "unsubscribed";
  channel: Channel;
  symbols: string[];
}

export interface ErrorMessage {
  type: "error";
  message: string;
  code?: string;
}

export interface PongMessage {
  type: "pong";
}

export interface HeartbeatMessage {
  type: "heartbeat";
  timestamp: number;
}

export type ServerMessage =
  | TickerMessage
  | DepthMessage
  | TradeMessage
  | OHLCVMessage
  | SubscribedMessage
  | UnsubscribedMessage
  | ErrorMessage
  | PongMessage
  | HeartbeatMessage;

// ============================================================================
// Connection State
// ============================================================================

/** Client connection metadata */
export interface ClientConnection {
  id: string;
  connectedAt: number;
  lastPongAt: number;
  subscriptions: Map<Channel, Set<string>>; // channel -> symbols
}
