'use client';

/**
 * Market Subscription Hook
 *
 * Provides easy-to-use subscription management for market data.
 * Features:
 * - Automatic subscribe on mount
 * - Automatic unsubscribe on unmount
 * - Reference counting for subscription deduplication
 * - Returns current ticker and order book data
 */

import { useEffect, useMemo, useRef, useCallback } from 'react';
import { useAtlasWebSocket } from './useAtlasWebSocket';
import {
  useMarketStore,
  type Channel,
  type MarketTick,
  type OrderBook,
  type Trade,
} from '@/state/marketStore';

// Stable empty array reference to avoid infinite loops with useSyncExternalStore
const EMPTY_TRADES: Trade[] = [];

// =============================================================================
// Types
// =============================================================================

export interface UseMarketSubscriptionOptions {
  /** Symbol to subscribe to (e.g., "BTCUSDT") */
  symbol: string;
  /** Channels to subscribe to (default: ['ticker']) */
  channels?: Channel[];
  /** Whether the subscription is enabled (default: true) */
  enabled?: boolean;
}

export interface UseMarketSubscriptionReturn {
  /** Current ticker data for the symbol */
  ticker: MarketTick | null;
  /** Current order book for the symbol */
  orderBook: OrderBook | null;
  /** Recent trades for the symbol */
  recentTrades: Trade[];
  /** Whether currently subscribed to ticker channel */
  isTickerSubscribed: boolean;
  /** Whether currently subscribed to depth channel */
  isDepthSubscribed: boolean;
  /** WebSocket connection status */
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'error';
}

// =============================================================================
// Hook Implementation
// =============================================================================

export function useMarketSubscription(
  options: UseMarketSubscriptionOptions
): UseMarketSubscriptionReturn {
  const { symbol, channels = ['ticker'], enabled = true } = options;

  // Get WebSocket subscribe/unsubscribe functions
  const { subscribe, unsubscribe, status: connectionStatus } = useAtlasWebSocket();

  // Get market store actions
  const addSubscription = useMarketStore((state) => state.addSubscription);
  const removeSubscription = useMarketStore((state) => state.removeSubscription);
  const getSubscriptionCount = useMarketStore((state) => state.getSubscriptionCount);

  // Get data from store - use stable selectors to avoid infinite loops
  // The selector must return the same reference when the value hasn't changed
  const tickerSelector = useCallback(
    (state: ReturnType<typeof useMarketStore.getState>) => state.tickers.get(symbol),
    [symbol]
  );
  const orderBookSelector = useCallback(
    (state: ReturnType<typeof useMarketStore.getState>) => state.orderBooks.get(symbol),
    [symbol]
  );
  const recentTradesSelector = useCallback(
    (state: ReturnType<typeof useMarketStore.getState>) => state.recentTrades.get(symbol) ?? EMPTY_TRADES,
    [symbol]
  );

  const ticker = useMarketStore(tickerSelector) ?? null;
  const orderBook = useMarketStore(orderBookSelector) ?? null;
  const recentTrades = useMarketStore(recentTradesSelector);

  // Check subscription status
  const isTickerSubscribed = useMarketStore((state) =>
    state.subscriptions.has(`ticker:${symbol}`)
  );
  const isDepthSubscribed = useMarketStore((state) =>
    state.subscriptions.has(`depth:${symbol}`)
  );

  // Track which channels we've subscribed to for cleanup
  const subscribedChannelsRef = useRef<Set<Channel>>(new Set());

  // Memoize channels array to prevent unnecessary re-subscriptions
  const channelsKey = useMemo(() => channels.sort().join(','), [channels]);

  // Handle subscription lifecycle
  useEffect(() => {
    if (!enabled || !symbol) {
      return;
    }

    const channelsToSubscribe = channelsKey.split(',').filter(Boolean) as Channel[];
    const newSubscriptions: Channel[] = [];

    // Subscribe to each channel
    for (const channel of channelsToSubscribe) {
      // Add to local ref count
      addSubscription(channel, symbol);
      subscribedChannelsRef.current.add(channel);

      // Only send WebSocket subscribe if this is the first subscriber
      const refCount = getSubscriptionCount(channel, symbol);
      if (refCount === 1) {
        newSubscriptions.push(channel);
      }
    }

    // Batch WebSocket subscriptions by channel
    const tickerSymbols = newSubscriptions.includes('ticker') ? [symbol] : [];
    const depthSymbols = newSubscriptions.includes('depth') ? [symbol] : [];
    const tradeSymbols = newSubscriptions.includes('trade') ? [symbol] : [];

    if (tickerSymbols.length > 0) subscribe('ticker', tickerSymbols);
    if (depthSymbols.length > 0) subscribe('depth', depthSymbols);
    if (tradeSymbols.length > 0) subscribe('trade', tradeSymbols);

    // Cleanup function
    return () => {
      const channelsToUnsubscribe: Channel[] = [];

      // Decrement ref count for each channel
      for (const channel of subscribedChannelsRef.current) {
        const refCountBefore = getSubscriptionCount(channel, symbol);
        removeSubscription(channel, symbol);

        // Only unsubscribe if this was the last subscriber
        if (refCountBefore === 1) {
          channelsToUnsubscribe.push(channel);
        }
      }

      // Batch WebSocket unsubscriptions by channel
      const tickerUnsub = channelsToUnsubscribe.includes('ticker') ? [symbol] : [];
      const depthUnsub = channelsToUnsubscribe.includes('depth') ? [symbol] : [];
      const tradeUnsub = channelsToUnsubscribe.includes('trade') ? [symbol] : [];

      if (tickerUnsub.length > 0) unsubscribe('ticker', tickerUnsub);
      if (depthUnsub.length > 0) unsubscribe('depth', depthUnsub);
      if (tradeUnsub.length > 0) unsubscribe('trade', tradeUnsub);

      subscribedChannelsRef.current.clear();
    };
  }, [
    enabled,
    symbol,
    channelsKey,
    subscribe,
    unsubscribe,
    addSubscription,
    removeSubscription,
    getSubscriptionCount,
  ]);

  return {
    ticker,
    orderBook,
    recentTrades,
    isTickerSubscribed,
    isDepthSubscribed,
    connectionStatus,
  };
}

// =============================================================================
// Convenience Hooks
// =============================================================================

/**
 * Subscribe to ticker data only
 */
export function useTickerSubscription(
  symbol: string,
  enabled = true
): { ticker: MarketTick | null; isSubscribed: boolean } {
  const { ticker, isTickerSubscribed } = useMarketSubscription({
    symbol,
    channels: ['ticker'],
    enabled,
  });

  return { ticker, isSubscribed: isTickerSubscribed };
}

/**
 * Subscribe to order book (depth) data
 */
export function useOrderBookSubscription(
  symbol: string,
  enabled = true
): { orderBook: OrderBook | null; isSubscribed: boolean } {
  const { orderBook, isDepthSubscribed } = useMarketSubscription({
    symbol,
    channels: ['depth'],
    enabled,
  });

  return { orderBook, isSubscribed: isDepthSubscribed };
}

/**
 * Subscribe to ticker and order book data
 */
export function useFullMarketSubscription(
  symbol: string,
  enabled = true
): UseMarketSubscriptionReturn {
  return useMarketSubscription({
    symbol,
    channels: ['ticker', 'depth'],
    enabled,
  });
}

/**
 * Subscribe to multiple symbols at once (ticker channel only)
 * Useful for watchlists
 */
export function useMultiTickerSubscription(
  symbols: string[],
  enabled = true
): Map<string, MarketTick | null> {
  const { subscribe, unsubscribe } = useAtlasWebSocket();
  const addSubscription = useMarketStore((state) => state.addSubscription);
  const removeSubscription = useMarketStore((state) => state.removeSubscription);
  const getSubscriptionCount = useMarketStore((state) => state.getSubscriptionCount);
  const tickers = useMarketStore((state) => state.tickers);

  // Track subscribed symbols
  const subscribedSymbolsRef = useRef<Set<string>>(new Set());

  // Memoize symbols key
  const symbolsKey = useMemo(() => [...symbols].sort().join(','), [symbols]);

  useEffect(() => {
    if (!enabled || symbols.length === 0) {
      return;
    }

    const symbolsToAdd = symbolsKey.split(',').filter(Boolean);
    const newSubscriptions: string[] = [];

    // Add subscriptions
    for (const symbol of symbolsToAdd) {
      addSubscription('ticker', symbol);
      subscribedSymbolsRef.current.add(symbol);

      const refCount = getSubscriptionCount('ticker', symbol);
      if (refCount === 1) {
        newSubscriptions.push(symbol);
      }
    }

    // Subscribe to all new symbols at once
    if (newSubscriptions.length > 0) {
      subscribe('ticker', newSubscriptions);
    }

    // Cleanup
    return () => {
      const symbolsToUnsubscribe: string[] = [];

      for (const symbol of subscribedSymbolsRef.current) {
        const refCountBefore = getSubscriptionCount('ticker', symbol);
        removeSubscription('ticker', symbol);

        if (refCountBefore === 1) {
          symbolsToUnsubscribe.push(symbol);
        }
      }

      if (symbolsToUnsubscribe.length > 0) {
        unsubscribe('ticker', symbolsToUnsubscribe);
      }

      subscribedSymbolsRef.current.clear();
    };
  }, [
    enabled,
    symbolsKey,
    subscribe,
    unsubscribe,
    addSubscription,
    removeSubscription,
    getSubscriptionCount,
  ]);

  // Build result map
  return useMemo(() => {
    const result = new Map<string, MarketTick | null>();
    for (const symbol of symbols) {
      result.set(symbol, tickers.get(symbol) ?? null);
    }
    return result;
  }, [symbols, tickers]);
}
