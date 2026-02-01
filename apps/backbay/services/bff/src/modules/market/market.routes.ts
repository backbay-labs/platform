/**
 * Market Data Routes
 *
 * Provides REST endpoints for market data from Yahoo Finance.
 * These endpoints proxy Yahoo Finance to avoid CORS issues in the browser.
 */

import { Elysia } from "elysia";
import { success } from "../../core/types";
import { QuoteQuerySchema, QuoteBatchQuerySchema, ChartQuerySchema, SearchQuerySchema } from "./market.dto";
import { marketService } from "./market.service";

export const marketRoutes = new Elysia({ name: "market-routes", prefix: "/market" })
  // ============================================================================
  // Quote Endpoints
  // ============================================================================

  .get(
    "/quote",
    async ({ query }) => success(await marketService.getQuote(query.symbol)),
    {
      query: QuoteQuerySchema,
      detail: {
        tags: ["market"],
        summary: "Get quote for a single symbol",
        description:
          "Fetches real-time quote data for a single symbol from Yahoo Finance. " +
          "Supports equities, crypto, forex, ETFs, and indices.",
      },
    }
  )

  .get(
    "/quotes",
    async ({ query }) => {
      const symbols = query.symbols.split(",").map((s) => s.trim());
      return success(await marketService.getQuotes(symbols));
    },
    {
      query: QuoteBatchQuerySchema,
      detail: {
        tags: ["market"],
        summary: "Get quotes for multiple symbols",
        description:
          "Fetches real-time quote data for multiple symbols in a single request. " +
          "Pass symbols as a comma-separated string.",
      },
    }
  )

  // ============================================================================
  // Chart Endpoints
  // ============================================================================

  .get(
    "/chart",
    async ({ query }) =>
      success(
        await marketService.getChart(query.symbol, {
          interval: query.interval,
          period: query.period,
        })
      ),
    {
      query: ChartQuerySchema,
      detail: {
        tags: ["market"],
        summary: "Get historical chart data",
        description:
          "Fetches historical OHLCV data for charting. " +
          "Supports various intervals (1m, 5m, 1h, 1d, etc.) and periods (1d, 1mo, 1y, etc.).",
      },
    }
  )

  // ============================================================================
  // Search Endpoints
  // ============================================================================

  .get(
    "/search",
    async ({ query }) => success(await marketService.search(query.query, query.limit)),
    {
      query: SearchQuerySchema,
      detail: {
        tags: ["market"],
        summary: "Search for symbols",
        description:
          "Search for symbols by name or ticker. " +
          "Returns matching stocks, ETFs, crypto, forex pairs, and indices.",
      },
    }
  );
