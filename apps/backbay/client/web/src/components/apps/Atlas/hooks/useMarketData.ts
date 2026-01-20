/**
 * useMarketData Hook
 *
 * Manages market data subscriptions and state synchronization.
 * - Connects to Binance WebSocket for crypto real-time data
 * - Fetches traditional asset data from BFF (Yahoo Finance)
 * - Updates Zustand store with normalized instrument data
 * - Emits FieldBus events for significant price movements
 */

import { useEffect, useRef, useCallback } from "react";
import { useAtlasStore } from "@/state/atlasStore";
import { getBinanceProvider, destroyBinanceProvider } from "../lib/marketData";
import { marketApi } from "../lib/marketData";
import { useFieldEmitters } from "@/providers/FieldBusProvider";

// =============================================================================
// Types
// =============================================================================

interface UseMarketDataOptions {
  /** Enable real-time WebSocket subscriptions */
  realtime?: boolean;
  /** Enable FieldBus visual effects on price changes */
  fieldEffects?: boolean;
  /** Threshold for "significant" price change (percentage) */
  significantChangeThreshold?: number;
  /** Polling interval for traditional assets (ms) */
  pollInterval?: number;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_OPTIONS: Required<UseMarketDataOptions> = {
  realtime: true,
  fieldEffects: true,
  significantChangeThreshold: 1.0, // 1% change triggers effect
  pollInterval: 60000, // 1 minute for Yahoo data
};

// Crypto symbols (Binance)
const CRYPTO_SUFFIXES = ["USDT", "BTC", "ETH", "BUSD", "USDC"];

// =============================================================================
// Helpers
// =============================================================================

function isCryptoSymbol(symbol: string): boolean {
  return CRYPTO_SUFFIXES.some((suffix) => symbol.toUpperCase().endsWith(suffix));
}

function splitWatchlist(symbols: string[]): {
  crypto: string[];
  traditional: string[];
} {
  const crypto: string[] = [];
  const traditional: string[] = [];

  for (const symbol of symbols) {
    if (isCryptoSymbol(symbol)) {
      crypto.push(symbol);
    } else {
      traditional.push(symbol);
    }
  }

  return { crypto, traditional };
}

// =============================================================================
// Hook
// =============================================================================

export function useMarketData(options: UseMarketDataOptions = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Store selectors
  const watchlist = useAtlasStore((s) => s.watchlist);
  const updateInstrument = useAtlasStore((s) => s.updateInstrument);
  const appendChartData = useAtlasStore((s) => s.appendChartData);
  const setConnectionStatus = useAtlasStore((s) => s.setConnectionStatus);

  // FieldBus for visual effects
  const { emitBurst } = useFieldEmitters();

  // Track previous prices for change detection
  const prevPricesRef = useRef<Map<string, number>>(new Map());
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ---------------------------------------------------------------------------
  // Binance WebSocket Setup
  // ---------------------------------------------------------------------------

  const setupBinanceConnection = useCallback(() => {
    if (!opts.realtime) return;

    const { crypto } = splitWatchlist(watchlist);
    if (crypto.length === 0) return;

    const provider = getBinanceProvider({
      onConnect: () => {
        setConnectionStatus("binance", true);
      },
      onDisconnect: () => {
        setConnectionStatus("binance", false);
      },
      onError: (error) => {
        console.error("[MarketData] Binance error:", error);
      },
      onTicker: (symbol, data) => {
        const prevPrice = prevPricesRef.current.get(symbol);
        const newPrice = data.price;

        // Update store
        updateInstrument(symbol, {
          ...data,
          symbol,
          name: symbol, // Crypto uses symbol as name
          class: "market",
          subclass: "crypto",
          source: "binance",
          lastUpdate: Date.now(),
        });

        // Emit FieldBus effect on significant change
        if (opts.fieldEffects && prevPrice && newPrice) {
          const changePercent = Math.abs(
            ((newPrice - prevPrice) / prevPrice) * 100
          );
          if (changePercent >= opts.significantChangeThreshold) {
            // Emit burst at center of screen (will be positioned by FieldBus)
            const amplitude = Math.min(changePercent / 5, 1); // Cap at 1
            emitBurst(window.innerWidth / 2, window.innerHeight / 2, amplitude);
          }
        }

        if (newPrice) {
          prevPricesRef.current.set(symbol, newPrice);
        }
      },
      onKline: (symbol, kline, isClosed) => {
        if (isClosed) {
          appendChartData(symbol, kline);
        }
      },
    });

    provider.connect();
    provider.subscribeTickers(crypto);
    provider.subscribeKlines(crypto, "1m");

    return () => {
      provider.unsubscribeSymbols(crypto);
    };
  }, [
    watchlist,
    opts.realtime,
    opts.fieldEffects,
    opts.significantChangeThreshold,
    updateInstrument,
    appendChartData,
    setConnectionStatus,
    emitBurst,
  ]);

  // ---------------------------------------------------------------------------
  // Traditional Asset Polling (Yahoo Finance via BFF)
  // ---------------------------------------------------------------------------

  const fetchTraditionalAssets = useCallback(async () => {
    const { traditional } = splitWatchlist(watchlist);
    if (traditional.length === 0) return;

    try {
      const quotes = await marketApi.getQuotes(traditional);

      for (const quote of quotes) {
        const prevPrice = prevPricesRef.current.get(quote.symbol);

        updateInstrument(quote.symbol, {
          ...quote,
          source: "yahoo",
          lastUpdate: Date.now(),
        });

        // Emit FieldBus effect on significant change
        if (opts.fieldEffects && prevPrice && quote.price) {
          const changePercent = Math.abs(
            ((quote.price - prevPrice) / prevPrice) * 100
          );
          if (changePercent >= opts.significantChangeThreshold) {
            const amplitude = Math.min(changePercent / 5, 1);
            emitBurst(window.innerWidth / 2, window.innerHeight / 2, amplitude);
          }
        }

        if (quote.price) {
          prevPricesRef.current.set(quote.symbol, quote.price);
        }
      }

      setConnectionStatus("yahoo", true);
    } catch (error) {
      console.error("[MarketData] Yahoo fetch error:", error);
      setConnectionStatus("yahoo", false);
    }
  }, [
    watchlist,
    opts.fieldEffects,
    opts.significantChangeThreshold,
    updateInstrument,
    setConnectionStatus,
    emitBurst,
  ]);

  // ---------------------------------------------------------------------------
  // Effects
  // ---------------------------------------------------------------------------

  // Setup Binance WebSocket
  useEffect(() => {
    const cleanup = setupBinanceConnection();
    return () => {
      cleanup?.();
    };
  }, [setupBinanceConnection]);

  // Setup traditional asset polling
  useEffect(() => {
    // Initial fetch
    fetchTraditionalAssets();

    // Setup polling
    if (opts.pollInterval > 0) {
      pollIntervalRef.current = setInterval(
        fetchTraditionalAssets,
        opts.pollInterval
      );
    }

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [fetchTraditionalAssets, opts.pollInterval]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      destroyBinanceProvider();
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Return API
  // ---------------------------------------------------------------------------

  return {
    /** Manually refresh traditional assets */
    refresh: fetchTraditionalAssets,
    /** Check if a symbol is crypto */
    isCrypto: isCryptoSymbol,
  };
}
