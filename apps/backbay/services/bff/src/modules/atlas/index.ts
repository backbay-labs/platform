/**
 * Atlas Module
 *
 * Real-time market data WebSocket infrastructure for the Atlas Production Desk.
 * Provides subscription management and broadcasting capabilities for market data.
 *
 * Includes exchange adapters:
 * - Binance: Real-time spot market data (ticker, depth, trades)
 */

export { atlasWsRoutes } from "./ws";
export {
  sendToClient,
  broadcastToSubscribers,
  broadcastToAll,
  getSubscriptionManager,
  getConnectionStats,
} from "./ws";
export { subscriptionManager, SubscriptionManager } from "./subscriptionManager";
export * from "./types";

// Exchange adapters
export {
  BinanceAdapter,
  binanceAdapter,
  BinanceDataProvider,
  binanceProvider,
} from "./adapters";
export type {
  ExchangeAdapter,
  AdapterConfig,
  ConnectionState as AdapterConnectionState,
  MarketTick as AdapterMarketTick,
  OrderBookUpdate as AdapterOrderBookUpdate,
  Trade as AdapterTrade,
  PriceLevel,
} from "./adapters";
