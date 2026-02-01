'use client';

/**
 * useUnifiedQuote Hook
 *
 * Provides unified market data for both crypto and equity symbols.
 * - Crypto symbols (ending in USDT, BTC, ETH, BUSD, USDC) use Binance WebSocket
 * - Equity symbols (AAPL, MSFT, etc.) use REST API via BFF to Yahoo Finance
 * - Falls back to mock data from terminalData if API fails
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTickerSubscription } from './useMarketSubscription';
import { marketApi } from '@/components/apps/Atlas/lib/marketData';
import { getQuoteData } from '@/components/apps/Atlas/terminalData';
import type { MarketTick } from '@/state/marketStore';

// =============================================================================
// Types
// =============================================================================

export interface UnifiedQuoteData {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  changePercent24h: number;
  open24h?: number;
  prevClose?: number;
  timestamp: number;
  /** Data source: 'websocket' for live crypto, 'api' for REST, 'mock' for static data */
  source: 'websocket' | 'api' | 'mock';
}

export interface UseUnifiedQuoteResult {
  /** Current quote data */
  data: UnifiedQuoteData | null;
  /** Whether data is loading */
  isLoading: boolean;
  /** Error message if any */
  error: string | null;
  /** Whether data is live (WebSocket) */
  isLive: boolean;
  /** Data source type */
  source: 'websocket' | 'api' | 'mock' | null;
  /** Manually refresh data (only for API-based quotes) */
  refresh: () => Promise<void>;
}

// =============================================================================
// Helpers
// =============================================================================

const CRYPTO_SUFFIXES = ['USDT', 'BTC', 'ETH', 'BUSD', 'USDC'];

/**
 * Determine if a symbol is crypto (Binance-supported) or equity
 */
export function isCryptoSymbol(symbol: string): boolean {
  const upper = symbol.toUpperCase();
  return CRYPTO_SUFFIXES.some((suffix) => upper.endsWith(suffix));
}

/**
 * Convert MarketTick from WebSocket to UnifiedQuoteData
 */
function tickerToUnified(ticker: MarketTick): UnifiedQuoteData {
  return {
    symbol: ticker.symbol,
    price: ticker.last,
    bid: ticker.bid,
    ask: ticker.ask,
    volume24h: ticker.volume24h,
    high24h: ticker.high24h,
    low24h: ticker.low24h,
    changePercent24h: ticker.changePercent24h,
    timestamp: ticker.timestamp,
    source: 'websocket',
  };
}

// =============================================================================
// Hook Implementation
// =============================================================================

export function useUnifiedQuote(symbol: string | undefined): UseUnifiedQuoteResult {
  const normalizedSymbol = symbol?.toUpperCase() ?? '';
  const isCrypto = useMemo(() => isCryptoSymbol(normalizedSymbol), [normalizedSymbol]);

  // State for API/mock data
  const [apiData, setApiData] = useState<UnifiedQuoteData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // WebSocket subscription (only enabled for crypto symbols)
  const { ticker, isSubscribed } = useTickerSubscription(
    isCrypto ? normalizedSymbol : '',
    isCrypto && !!normalizedSymbol
  );

  // Ref to track if component is mounted
  const isMountedRef = useRef(true);

  // Fetch equity data via REST API or fall back to mock
  const fetchEquityData = useCallback(async () => {
    if (!normalizedSymbol || isCrypto) return;

    setIsLoading(true);
    setError(null);

    try {
      // Try REST API first (Yahoo Finance via BFF)
      const quote = await marketApi.getQuote(normalizedSymbol);

      if (isMountedRef.current) {
        // Handle both naming conventions: delta24h (Instrument) and changePercent
        const changePercent = (quote as any).delta24h ?? (quote as any).changePercent ?? 0;
        const openPrice = (quote as any).open24h ?? (quote as any).regularMarketOpen;
        const prevClosePrice = (quote as any).prevClose ?? (quote as any).regularMarketPreviousClose;

        setApiData({
          symbol: quote.symbol,
          price: quote.price ?? 0,
          bid: quote.bid ?? quote.price ?? 0,
          ask: quote.ask ?? quote.price ?? 0,
          volume24h: quote.volume24h ?? 0,
          high24h: quote.high24h ?? 0,
          low24h: quote.low24h ?? 0,
          changePercent24h: changePercent,
          open24h: openPrice,
          prevClose: prevClosePrice,
          timestamp: Date.now(),
          source: 'api',
        });
        setIsLoading(false);
      }
    } catch (apiError) {
      console.warn(`[useUnifiedQuote] API fetch failed for ${normalizedSymbol}, trying mock data:`, apiError);

      // Fall back to mock data
      const mockData = getQuoteData(normalizedSymbol);

      if (isMountedRef.current) {
        if (mockData) {
          setApiData({
            symbol: mockData.symbol,
            price: mockData.price,
            bid: mockData.bid,
            ask: mockData.ask,
            volume24h: mockData.volume24h,
            high24h: mockData.high24h,
            low24h: mockData.low24h,
            changePercent24h: mockData.deltaPct,
            open24h: mockData.open24h,
            prevClose: mockData.prevClose,
            timestamp: Date.now(),
            source: 'mock',
          });
          setError(null);
        } else {
          setError(`Symbol not found: ${normalizedSymbol}`);
          setApiData(null);
        }
        setIsLoading(false);
      }
    }
  }, [normalizedSymbol, isCrypto]);

  // For crypto: try mock data as fallback when WebSocket hasn't connected yet
  const cryptoMockFallback = useMemo(() => {
    if (!isCrypto || ticker) return null;
    const mockData = getQuoteData(normalizedSymbol);
    if (!mockData) return null;

    return {
      symbol: mockData.symbol,
      price: mockData.price,
      bid: mockData.bid,
      ask: mockData.ask,
      volume24h: mockData.volume24h,
      high24h: mockData.high24h,
      low24h: mockData.low24h,
      changePercent24h: mockData.deltaPct,
      open24h: mockData.open24h,
      prevClose: mockData.prevClose,
      timestamp: Date.now(),
      source: 'mock' as const,
    };
  }, [isCrypto, normalizedSymbol, ticker]);

  // Effect: Fetch equity data on mount and when symbol changes
  useEffect(() => {
    isMountedRef.current = true;

    if (!isCrypto && normalizedSymbol) {
      fetchEquityData();
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [normalizedSymbol, isCrypto, fetchEquityData]);

  // Determine final data and source
  const result = useMemo((): UseUnifiedQuoteResult => {
    // No symbol provided
    if (!normalizedSymbol) {
      return {
        data: null,
        isLoading: false,
        error: null,
        isLive: false,
        source: null,
        refresh: async () => {},
      };
    }

    // Crypto symbol
    if (isCrypto) {
      if (ticker) {
        return {
          data: tickerToUnified(ticker),
          isLoading: false,
          error: null,
          isLive: true,
          source: 'websocket',
          refresh: async () => {}, // WebSocket auto-updates
        };
      }

      // WebSocket connecting - use mock as temporary fallback
      if (isSubscribed && !ticker) {
        return {
          data: cryptoMockFallback,
          isLoading: true,
          error: null,
          isLive: false,
          source: cryptoMockFallback ? 'mock' : null,
          refresh: async () => {},
        };
      }

      // No subscription and no ticker - probably just mounted
      return {
        data: cryptoMockFallback,
        isLoading: isSubscribed,
        error: null,
        isLive: false,
        source: cryptoMockFallback ? 'mock' : null,
        refresh: async () => {},
      };
    }

    // Equity symbol
    return {
      data: apiData,
      isLoading,
      error,
      isLive: false,
      source: apiData?.source ?? null,
      refresh: fetchEquityData,
    };
  }, [
    normalizedSymbol,
    isCrypto,
    ticker,
    isSubscribed,
    cryptoMockFallback,
    apiData,
    isLoading,
    error,
    fetchEquityData,
  ]);

  return result;
}
