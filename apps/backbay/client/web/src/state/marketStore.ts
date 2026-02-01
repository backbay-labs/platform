/**
 * Market Store - Zustand store for real-time market data from Atlas WebSocket.
 *
 * Manages:
 * - Tickers by symbol (bid, ask, last price, volume, etc.)
 * - Order books by symbol (bids/asks depth)
 * - Active subscriptions tracking
 * - Subscription reference counting for deduplication
 */

import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { useShallow } from "zustand/shallow";

// =============================================================================
// Types
// =============================================================================

export type Channel = "ticker" | "depth" | "trade" | "kline";

export interface MarketTick {
  symbol: string;
  bid: number;
  bidQty: number;
  ask: number;
  askQty: number;
  last: number;
  lastQty: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  change24h: number;
  changePercent24h: number;
  timestamp: number;
}

export interface OrderBookLevel {
  price: number;
  quantity: number;
}

export interface OrderBook {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  lastUpdateId: number;
  timestamp: number;
}

export interface OrderBookUpdate {
  symbol: string;
  bids?: OrderBookLevel[];
  asks?: OrderBookLevel[];
  lastUpdateId: number;
  timestamp: number;
}

export interface Trade {
  symbol: string;
  id: string;
  price: number;
  quantity: number;
  buyerMaker: boolean;
  timestamp: number;
}

/** Subscription reference count for deduplication */
interface SubscriptionRef {
  channel: Channel;
  symbol: string;
  refCount: number;
}

// =============================================================================
// Store
// =============================================================================

interface MarketState {
  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  tickers: Map<string, MarketTick>;
  orderBooks: Map<string, OrderBook>;
  recentTrades: Map<string, Trade[]>;
  subscriptions: Map<string, SubscriptionRef>; // key: "channel:symbol"

  // -------------------------------------------------------------------------
  // Actions - Ticker Updates
  // -------------------------------------------------------------------------
  updateTicker: (tick: MarketTick) => void;
  updateTickerPartial: (symbol: string, update: Partial<MarketTick>) => void;
  removeTicker: (symbol: string) => void;

  // -------------------------------------------------------------------------
  // Actions - Order Book Updates
  // -------------------------------------------------------------------------
  updateOrderBook: (update: OrderBookUpdate) => void;
  setOrderBook: (book: OrderBook) => void;
  removeOrderBook: (symbol: string) => void;

  // -------------------------------------------------------------------------
  // Actions - Trade Updates
  // -------------------------------------------------------------------------
  addTrade: (trade: Trade) => void;
  clearTrades: (symbol: string) => void;

  // -------------------------------------------------------------------------
  // Actions - Subscription Management
  // -------------------------------------------------------------------------
  addSubscription: (channel: Channel, symbol: string) => void;
  removeSubscription: (channel: Channel, symbol: string) => void;
  getSubscriptionCount: (channel: Channel, symbol: string) => number;
  isSubscribed: (channel: Channel, symbol: string) => boolean;
  getActiveSubscriptions: () => Array<{ channel: Channel; symbol: string }>;

  // -------------------------------------------------------------------------
  // Selectors
  // -------------------------------------------------------------------------
  getTicker: (symbol: string) => MarketTick | undefined;
  getOrderBook: (symbol: string) => OrderBook | undefined;
  getRecentTrades: (symbol: string) => Trade[];

  // -------------------------------------------------------------------------
  // Bulk Operations
  // -------------------------------------------------------------------------
  clearAll: () => void;
}

const MAX_TRADES_PER_SYMBOL = 100;
const MAX_ORDER_BOOK_LEVELS = 20;

export const useMarketStore = create<MarketState>()(
  subscribeWithSelector((set, get) => ({
    // Initial state
    tickers: new Map(),
    orderBooks: new Map(),
    recentTrades: new Map(),
    subscriptions: new Map(),

    // =========================================================================
    // Ticker Updates
    // =========================================================================

    updateTicker(tick) {
      set((state) => {
        const tickers = new Map(state.tickers);
        tickers.set(tick.symbol, tick);
        return { tickers };
      });
    },

    updateTickerPartial(symbol, update) {
      set((state) => {
        const tickers = new Map(state.tickers);
        const existing = tickers.get(symbol);

        if (existing) {
          tickers.set(symbol, {
            ...existing,
            ...update,
            timestamp: update.timestamp ?? Date.now(),
          });
        } else {
          // Create minimal ticker if it doesn't exist
          tickers.set(symbol, {
            symbol,
            bid: 0,
            bidQty: 0,
            ask: 0,
            askQty: 0,
            last: 0,
            lastQty: 0,
            volume24h: 0,
            high24h: 0,
            low24h: 0,
            change24h: 0,
            changePercent24h: 0,
            timestamp: Date.now(),
            ...update,
          });
        }

        return { tickers };
      });
    },

    removeTicker(symbol) {
      set((state) => {
        const tickers = new Map(state.tickers);
        tickers.delete(symbol);
        return { tickers };
      });
    },

    // =========================================================================
    // Order Book Updates
    // =========================================================================

    updateOrderBook(update) {
      set((state) => {
        const orderBooks = new Map(state.orderBooks);
        const existing = orderBooks.get(update.symbol);

        if (existing) {
          // Merge updates with existing book
          const newBook: OrderBook = {
            ...existing,
            lastUpdateId: update.lastUpdateId,
            timestamp: update.timestamp,
          };

          // Update bids if provided
          if (update.bids) {
            const bidMap = new Map(existing.bids.map((b) => [b.price, b.quantity]));
            for (const bid of update.bids) {
              if (bid.quantity === 0) {
                bidMap.delete(bid.price);
              } else {
                bidMap.set(bid.price, bid.quantity);
              }
            }
            // Sort bids descending by price, take top N
            newBook.bids = Array.from(bidMap.entries())
              .map(([price, quantity]) => ({ price, quantity }))
              .sort((a, b) => b.price - a.price)
              .slice(0, MAX_ORDER_BOOK_LEVELS);
          }

          // Update asks if provided
          if (update.asks) {
            const askMap = new Map(existing.asks.map((a) => [a.price, a.quantity]));
            for (const ask of update.asks) {
              if (ask.quantity === 0) {
                askMap.delete(ask.price);
              } else {
                askMap.set(ask.price, ask.quantity);
              }
            }
            // Sort asks ascending by price, take top N
            newBook.asks = Array.from(askMap.entries())
              .map(([price, quantity]) => ({ price, quantity }))
              .sort((a, b) => a.price - b.price)
              .slice(0, MAX_ORDER_BOOK_LEVELS);
          }

          orderBooks.set(update.symbol, newBook);
        } else {
          // Create new book from update
          orderBooks.set(update.symbol, {
            symbol: update.symbol,
            bids: (update.bids || []).slice(0, MAX_ORDER_BOOK_LEVELS),
            asks: (update.asks || []).slice(0, MAX_ORDER_BOOK_LEVELS),
            lastUpdateId: update.lastUpdateId,
            timestamp: update.timestamp,
          });
        }

        return { orderBooks };
      });
    },

    setOrderBook(book) {
      set((state) => {
        const orderBooks = new Map(state.orderBooks);
        orderBooks.set(book.symbol, {
          ...book,
          bids: book.bids.slice(0, MAX_ORDER_BOOK_LEVELS),
          asks: book.asks.slice(0, MAX_ORDER_BOOK_LEVELS),
        });
        return { orderBooks };
      });
    },

    removeOrderBook(symbol) {
      set((state) => {
        const orderBooks = new Map(state.orderBooks);
        orderBooks.delete(symbol);
        return { orderBooks };
      });
    },

    // =========================================================================
    // Trade Updates
    // =========================================================================

    addTrade(trade) {
      set((state) => {
        const recentTrades = new Map(state.recentTrades);
        const existing = recentTrades.get(trade.symbol) || [];
        const updated = [trade, ...existing].slice(0, MAX_TRADES_PER_SYMBOL);
        recentTrades.set(trade.symbol, updated);
        return { recentTrades };
      });
    },

    clearTrades(symbol) {
      set((state) => {
        const recentTrades = new Map(state.recentTrades);
        recentTrades.delete(symbol);
        return { recentTrades };
      });
    },

    // =========================================================================
    // Subscription Management
    // =========================================================================

    addSubscription(channel, symbol) {
      set((state) => {
        const subscriptions = new Map(state.subscriptions);
        const key = `${channel}:${symbol}`;
        const existing = subscriptions.get(key);

        if (existing) {
          subscriptions.set(key, {
            ...existing,
            refCount: existing.refCount + 1,
          });
        } else {
          subscriptions.set(key, {
            channel,
            symbol,
            refCount: 1,
          });
        }

        return { subscriptions };
      });
    },

    removeSubscription(channel, symbol) {
      set((state) => {
        const subscriptions = new Map(state.subscriptions);
        const key = `${channel}:${symbol}`;
        const existing = subscriptions.get(key);

        if (existing) {
          if (existing.refCount <= 1) {
            subscriptions.delete(key);
          } else {
            subscriptions.set(key, {
              ...existing,
              refCount: existing.refCount - 1,
            });
          }
        }

        return { subscriptions };
      });
    },

    getSubscriptionCount(channel, symbol) {
      const key = `${channel}:${symbol}`;
      return get().subscriptions.get(key)?.refCount ?? 0;
    },

    isSubscribed(channel, symbol) {
      const key = `${channel}:${symbol}`;
      return get().subscriptions.has(key);
    },

    getActiveSubscriptions() {
      const subs: Array<{ channel: Channel; symbol: string }> = [];
      for (const [, ref] of get().subscriptions) {
        subs.push({ channel: ref.channel, symbol: ref.symbol });
      }
      return subs;
    },

    // =========================================================================
    // Selectors
    // =========================================================================

    getTicker(symbol) {
      return get().tickers.get(symbol);
    },

    getOrderBook(symbol) {
      return get().orderBooks.get(symbol);
    },

    getRecentTrades(symbol) {
      return get().recentTrades.get(symbol) || [];
    },

    // =========================================================================
    // Bulk Operations
    // =========================================================================

    clearAll() {
      set({
        tickers: new Map(),
        orderBooks: new Map(),
        recentTrades: new Map(),
        subscriptions: new Map(),
      });
    },
  }))
);

// =============================================================================
// Selector Hooks
// =============================================================================

export function useTicker(symbol: string): MarketTick | undefined {
  return useMarketStore((state) => state.tickers.get(symbol));
}

export function useTickers(): Map<string, MarketTick> {
  return useMarketStore((state) => state.tickers);
}

export function useOrderBook(symbol: string): OrderBook | undefined {
  return useMarketStore((state) => state.orderBooks.get(symbol));
}

export function useRecentTrades(symbol: string): Trade[] {
  return useMarketStore((state) => state.recentTrades.get(symbol) || []);
}

export function useMarketActions() {
  return useMarketStore(
    useShallow((state) => ({
      updateTicker: state.updateTicker,
      updateTickerPartial: state.updateTickerPartial,
      updateOrderBook: state.updateOrderBook,
      setOrderBook: state.setOrderBook,
      addTrade: state.addTrade,
      addSubscription: state.addSubscription,
      removeSubscription: state.removeSubscription,
      clearAll: state.clearAll,
    }))
  );
}

export function useSubscriptionStatus(channel: Channel, symbol: string): boolean {
  const key = `${channel}:${symbol}`;
  return useMarketStore((state) => state.subscriptions.has(key));
}
