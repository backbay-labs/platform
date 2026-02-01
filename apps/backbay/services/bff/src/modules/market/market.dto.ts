import { t } from "elysia";

// ============================================================================
// Request Schemas
// ============================================================================

export const QuoteQuerySchema = t.Object({
  symbol: t.String({ minLength: 1, maxLength: 20 }),
});

export const QuoteBatchQuerySchema = t.Object({
  symbols: t.String({ minLength: 1 }), // Comma-separated list
});

export const ChartQuerySchema = t.Object({
  symbol: t.String({ minLength: 1, maxLength: 20 }),
  interval: t.Optional(
    t.Union([
      t.Literal("1m"),
      t.Literal("5m"),
      t.Literal("15m"),
      t.Literal("30m"),
      t.Literal("1h"),
      t.Literal("4h"),
      t.Literal("1d"),
      t.Literal("1w"),
      t.Literal("1M"),
    ])
  ),
  period: t.Optional(
    t.Union([
      t.Literal("1d"),
      t.Literal("5d"),
      t.Literal("1mo"),
      t.Literal("3mo"),
      t.Literal("6mo"),
      t.Literal("1y"),
      t.Literal("2y"),
      t.Literal("5y"),
      t.Literal("max"),
    ])
  ),
});

export const SearchQuerySchema = t.Object({
  query: t.String({ minLength: 1, maxLength: 100 }),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});

// ============================================================================
// Response Types (for documentation)
// ============================================================================

export const InstrumentSchema = t.Object({
  id: t.String(),
  symbol: t.String(),
  name: t.String(),
  class: t.Union([t.Literal("market"), t.Literal("compute"), t.Literal("artifact"), t.Literal("signal")]),
  subclass: t.Union([
    t.Literal("crypto"),
    t.Literal("equity"),
    t.Literal("forex"),
    t.Literal("commodity"),
    t.Literal("etf"),
    t.Literal("index"),
    t.Literal("agent"),
    t.Literal("capacity"),
    t.Literal("model"),
    t.Literal("dataset"),
    t.Literal("stream"),
  ]),
  price: t.Number(),
  priceUnit: t.Union([t.Literal("USD"), t.Literal("BTC"), t.Literal("ETH")]),
  pricingModel: t.Union([t.Literal("spot"), t.Literal("per-hour"), t.Literal("per-unit"), t.Literal("subscription")]),
  delta1h: t.Optional(t.Number()),
  delta24h: t.Optional(t.Number()),
  delta7d: t.Optional(t.Number()),
  bid: t.Optional(t.Number()),
  ask: t.Optional(t.Number()),
  volume24h: t.Optional(t.Number()),
  high24h: t.Optional(t.Number()),
  low24h: t.Optional(t.Number()),
  marketCap: t.Optional(t.Number()),
  lastUpdate: t.Number(),
  source: t.String(),
});

export const ChartDataPointSchema = t.Object({
  timestamp: t.Number(),
  open: t.Number(),
  high: t.Number(),
  low: t.Number(),
  close: t.Number(),
  volume: t.Optional(t.Number()),
});

export const SearchResultSchema = t.Object({
  symbol: t.String(),
  name: t.String(),
  type: t.String(),
  exchange: t.Optional(t.String()),
});

// ============================================================================
// Type exports for service use
// ============================================================================

export type Instrument = typeof InstrumentSchema.static;
export type ChartDataPoint = typeof ChartDataPointSchema.static;
export type SearchResult = typeof SearchResultSchema.static;
