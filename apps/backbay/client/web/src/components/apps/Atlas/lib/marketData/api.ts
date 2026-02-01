/**
 * Market Data API Client
 *
 * REST API client for BFF market data endpoints.
 * Handles Yahoo Finance data (must go through BFF due to CORS).
 */

import type { Instrument, ChartDataPoint } from "@/state/atlasStore";

// =============================================================================
// Types
// =============================================================================

export interface SearchResult {
  symbol: string;
  name: string;
  type: string;
  exchange?: string;
}

export interface ApiResponse<T> {
  data: T;
}

// =============================================================================
// Configuration
// =============================================================================

const API_BASE = "/api/v1/market";

// =============================================================================
// API Client
// =============================================================================

class MarketApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE) {
    this.baseUrl = baseUrl;
  }

  /**
   * Get quote for a single symbol (Yahoo Finance)
   */
  async getQuote(symbol: string): Promise<Instrument> {
    const response = await fetch(
      `${this.baseUrl}/quote?symbol=${encodeURIComponent(symbol)}`
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to fetch quote: ${error}`);
    }

    const json: ApiResponse<Instrument> = await response.json();
    return json.data;
  }

  /**
   * Get quotes for multiple symbols (Yahoo Finance)
   */
  async getQuotes(symbols: string[]): Promise<Instrument[]> {
    const response = await fetch(
      `${this.baseUrl}/quotes?symbols=${encodeURIComponent(symbols.join(","))}`
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to fetch quotes: ${error}`);
    }

    const json: ApiResponse<Instrument[]> = await response.json();
    return json.data;
  }

  /**
   * Get historical chart data (Yahoo Finance)
   */
  async getChart(
    symbol: string,
    options: { interval?: string; period?: string } = {}
  ): Promise<ChartDataPoint[]> {
    const params = new URLSearchParams({ symbol });
    if (options.interval) params.set("interval", options.interval);
    if (options.period) params.set("period", options.period);

    const response = await fetch(`${this.baseUrl}/chart?${params}`);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to fetch chart: ${error}`);
    }

    const json: ApiResponse<ChartDataPoint[]> = await response.json();
    return json.data;
  }

  /**
   * Search for symbols (Yahoo Finance)
   */
  async search(query: string, limit: number = 10): Promise<SearchResult[]> {
    const params = new URLSearchParams({
      query,
      limit: limit.toString(),
    });

    const response = await fetch(`${this.baseUrl}/search?${params}`);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to search: ${error}`);
    }

    const json: ApiResponse<SearchResult[]> = await response.json();
    return json.data;
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

export const marketApi = new MarketApiClient();
