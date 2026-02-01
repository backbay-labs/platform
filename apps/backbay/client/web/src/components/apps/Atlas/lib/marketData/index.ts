/**
 * Market Data Module
 *
 * Unified exports for market data providers and utilities.
 */

export { marketApi, type SearchResult, type ApiResponse } from "./api";
export {
  BinanceProvider,
  getBinanceProvider,
  destroyBinanceProvider,
  type BinanceTradeEvent,
  type BinanceKlineEvent,
  type BinanceTickerEvent,
  type BinanceBookTickerEvent,
  type BinanceStreamCallback,
  type BinanceProviderOptions,
} from "./binanceProvider";
