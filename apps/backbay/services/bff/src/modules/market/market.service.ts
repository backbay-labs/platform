/**
 * Market Data Service
 *
 * Provides market data from Yahoo Finance for equities, forex, and indices.
 * Yahoo Finance must run server-side due to CORS restrictions.
 *
 * Rate limits: ~2,000-2,500 requests/hour per IP (unofficial)
 * Built-in concurrency: yahoo-finance2 limits to 4 parallel requests
 */

import type { Instrument, ChartDataPoint, SearchResult } from "./market.dto";

// Lazy-load yahoo-finance2 to avoid startup cost if not used
let yahooFinance: any = null;

async function getYahooFinance() {
  if (!yahooFinance) {
    const module = await import("yahoo-finance2");
    yahooFinance = new module.default();
  }
  return yahooFinance;
}

// ============================================================================
// Quote Type Detection
// ============================================================================

type QuoteType = "crypto" | "equity" | "forex" | "commodity" | "etf" | "index";

function detectQuoteType(quote: any): QuoteType {
  const type = quote.quoteType?.toLowerCase() || "";
  const symbol = quote.symbol || "";

  // Crypto pairs typically end with -USD or contain crypto tickers
  if (type === "cryptocurrency" || symbol.endsWith("-USD") || symbol.endsWith("-BTC")) {
    return "crypto";
  }

  // ETFs
  if (type === "etf") {
    return "etf";
  }

  // Indices (^DJI, ^GSPC, etc.)
  if (type === "index" || symbol.startsWith("^")) {
    return "index";
  }

  // Forex pairs (EURUSD=X, etc.)
  if (type === "currency" || symbol.endsWith("=X")) {
    return "forex";
  }

  // Commodities (GC=F for gold futures, etc.)
  if (type === "future" || symbol.endsWith("=F")) {
    return "commodity";
  }

  // Default to equity
  return "equity";
}

// ============================================================================
// Normalizers
// ============================================================================

function normalizeQuoteToInstrument(quote: any): Instrument {
  const subclass = detectQuoteType(quote);

  return {
    id: `yahoo:${quote.symbol}`,
    symbol: quote.symbol,
    name: quote.shortName || quote.longName || quote.symbol,
    class: "market",
    subclass,
    price: quote.regularMarketPrice ?? 0,
    priceUnit: "USD",
    pricingModel: "spot",
    delta1h: undefined, // Yahoo doesn't provide 1h change
    delta24h: quote.regularMarketChangePercent ?? undefined,
    delta7d: undefined, // Would need historical data
    bid: quote.bid ?? undefined,
    ask: quote.ask ?? undefined,
    volume24h: quote.regularMarketVolume ?? undefined,
    high24h: quote.regularMarketDayHigh ?? undefined,
    low24h: quote.regularMarketDayLow ?? undefined,
    marketCap: quote.marketCap ?? undefined,
    lastUpdate: Date.now(),
    source: "yahoo",
  };
}

function normalizeChartQuote(quote: any): ChartDataPoint {
  return {
    timestamp: quote.date?.getTime() ?? 0,
    open: quote.open ?? 0,
    high: quote.high ?? 0,
    low: quote.low ?? 0,
    close: quote.close ?? 0,
    volume: quote.volume ?? undefined,
  };
}

// ============================================================================
// Service Methods
// ============================================================================

export const marketService = {
  /**
   * Get quote for a single symbol
   */
  async getQuote(symbol: string): Promise<Instrument> {
    const yf = await getYahooFinance();

    try {
      const quote = await yf.quote(symbol.toUpperCase());
      return normalizeQuoteToInstrument(quote);
    } catch (error: any) {
      // Handle symbol not found
      if (error.message?.includes("not found") || error.message?.includes("No data")) {
        throw new Error(`Symbol not found: ${symbol}`);
      }
      throw error;
    }
  },

  /**
   * Get quotes for multiple symbols
   */
  async getQuotes(symbols: string[]): Promise<Instrument[]> {
    const yf = await getYahooFinance();

    // yahoo-finance2 quoteCombine batches requests efficiently
    const quotes = await Promise.all(
      symbols.map(async (symbol) => {
        try {
          const quote = await yf.quote(symbol.toUpperCase());
          return normalizeQuoteToInstrument(quote);
        } catch {
          // Return null for failed symbols, filter out later
          return null;
        }
      })
    );

    return quotes.filter((q): q is Instrument => q !== null);
  },

  /**
   * Get historical chart data
   */
  async getChart(
    symbol: string,
    options: { interval?: string; period?: string } = {}
  ): Promise<ChartDataPoint[]> {
    const yf = await getYahooFinance();

    const interval = options.interval || "1d";
    const period = options.period || "3mo";

    try {
      const result = await yf.chart(symbol.toUpperCase(), {
        period1: period,
        interval: interval as any,
      });

      if (!result.quotes || result.quotes.length === 0) {
        return [];
      }

      return result.quotes
        .filter((q: any) => q.open != null && q.close != null)
        .map(normalizeChartQuote);
    } catch (error: any) {
      if (error.message?.includes("not found") || error.message?.includes("No data")) {
        throw new Error(`Chart data not found: ${symbol}`);
      }
      throw error;
    }
  },

  /**
   * Search for symbols
   */
  async search(query: string, limit: number = 10): Promise<SearchResult[]> {
    const yf = await getYahooFinance();

    try {
      const result = await yf.search(query, { quotesCount: limit });

      if (!result.quotes) {
        return [];
      }

      return result.quotes.map((q: any) => ({
        symbol: q.symbol,
        name: q.shortname || q.longname || q.symbol,
        type: q.quoteType || "unknown",
        exchange: q.exchange || undefined,
      }));
    } catch {
      return [];
    }
  },

  /**
   * Get quote summary with extended data (financials, profile, etc.)
   */
  async getQuoteSummary(
    symbol: string,
    modules: string[] = ["price", "summaryDetail"]
  ): Promise<any> {
    const yf = await getYahooFinance();

    try {
      const result = await yf.quoteSummary(symbol.toUpperCase(), {
        modules: modules as any,
      });

      return result;
    } catch (error: any) {
      if (error.message?.includes("not found") || error.message?.includes("No data")) {
        throw new Error(`Quote summary not found: ${symbol}`);
      }
      throw error;
    }
  },
};
