// Atlas Terminal Types

export type PanelType =
  | 'quote'
  | 'watch'
  | 'chart'
  | 'news'
  | 'depth'
  | 'matrix'
  // Phase 2+ panels
  | 'instruments'
  | 'signals'
  | 'correlation'
  | 'quotelive'
  | 'chartlive'
  | 'pipeline'
  | 'orders'
  | 'alerts';

export interface PanelPosition {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PanelConfig {
  id: string;
  type: PanelType;
  position: PanelPosition;
  props: Record<string, unknown>;
  minimized?: boolean;
}

export interface AtlasLayout {
  id: string;
  name: string;
  panels: PanelConfig[];
}

export interface WatchlistItem {
  symbol: string;
  name: string;
  price: number;
  delta: number;
  volume: number;
  category: 'asset' | 'venue' | 'realm' | 'index';
}

export interface QuoteData {
  symbol: string;
  name: string;
  price: number;
  delta: number;
  deltaPct: number;
  bid: number;
  ask: number;
  spread: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  open24h: number;
  prevClose: number;
  tier: 'bronze' | 'silver' | 'gold';
  verified: boolean;
  venue: string;
  sparkline: number[];
}

export interface ChartDataPoint {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface NewsItem {
  id: string;
  timestamp: number;
  type: 'signal' | 'trade' | 'listing' | 'alert';
  symbol?: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface DepthLevel {
  price: number;
  quantity: number;
  total: number;
}

export interface DepthData {
  venue: string;
  symbol: string;
  bids: DepthLevel[];
  asks: DepthLevel[];
  spread: number;
  spreadPct: number;
}

export interface MatrixRow {
  symbol: string;
  name: string;
  price: number;
  delta1h: number;
  delta24h: number;
  delta7d: number;
  volume: number;
  marketCap: number;
}

export interface AtlasCommand {
  raw: string;
  command: string;
  args: string[];
  timestamp: number;
}

export const PANEL_MIN_SIZE = { w: 250, h: 150 };

// ============================================================================
// Kernel Definitions (Intelligence Layer)
// ============================================================================

export type KernelId = 'derivatives' | 'macro' | 'alpha' | 'crypto';

export interface KernelDefinition {
  id: KernelId;
  name: string;
  description: string;
  glyph: string;
  color: string;
  packs: string[];
}

export const KERNEL_DEFINITIONS: Record<KernelId, KernelDefinition> = {
  derivatives: {
    id: 'derivatives',
    name: 'DERIVATIVES',
    description: 'Options, futures, and volatility strategies',
    glyph: '\u25B3', // Triangle
    color: '#d4a84b',
    packs: ['volatility', 'options-flow', 'term-structure'],
  },
  macro: {
    id: 'macro',
    name: 'MACRO',
    description: 'Global macro, rates, and cross-asset',
    glyph: '\u25C7', // Diamond
    color: '#4b8cd4',
    packs: ['rates', 'fx', 'commodities'],
  },
  alpha: {
    id: 'alpha',
    name: 'ALPHA',
    description: 'Statistical arbitrage and factor models',
    glyph: '\u03B1', // Alpha symbol
    color: '#8cd44b',
    packs: ['stat-arb', 'momentum', 'mean-reversion'],
  },
  crypto: {
    id: 'crypto',
    name: 'CRYPTO',
    description: 'Digital assets and DeFi protocols',
    glyph: '\u25A0', // Square
    color: '#d44b8c',
    packs: ['defi', 'on-chain', 'perps'],
  },
};

// ============================================================================
// Pack Definitions (Intelligence Attribution)
// ============================================================================

export interface PackDefinition {
  id: string;
  name: string;
  shortName: string;
  glyph: string;
  kernelId: KernelId;
}

export const PACK_DEFINITIONS: Record<string, PackDefinition> = {
  // Derivatives packs
  volatility: {
    id: 'volatility',
    name: 'Volatility Surface',
    shortName: 'VOL',
    glyph: '\u223F', // Sine wave
    kernelId: 'derivatives',
  },
  'options-flow': {
    id: 'options-flow',
    name: 'Options Flow',
    shortName: 'OPT',
    glyph: '\u21C4', // Left right arrows
    kernelId: 'derivatives',
  },
  'term-structure': {
    id: 'term-structure',
    name: 'Term Structure',
    shortName: 'TERM',
    glyph: '\u2192', // Right arrow
    kernelId: 'derivatives',
  },
  // Macro packs
  rates: {
    id: 'rates',
    name: 'Interest Rates',
    shortName: 'RATES',
    glyph: '%',
    kernelId: 'macro',
  },
  fx: {
    id: 'fx',
    name: 'Foreign Exchange',
    shortName: 'FX',
    glyph: '\u00A4', // Currency sign
    kernelId: 'macro',
  },
  commodities: {
    id: 'commodities',
    name: 'Commodities',
    shortName: 'CMD',
    glyph: '\u25CF', // Circle
    kernelId: 'macro',
  },
  // Alpha packs
  'stat-arb': {
    id: 'stat-arb',
    name: 'Statistical Arbitrage',
    shortName: 'STAT',
    glyph: '\u03C3', // Sigma
    kernelId: 'alpha',
  },
  momentum: {
    id: 'momentum',
    name: 'Momentum',
    shortName: 'MOM',
    glyph: '\u2191', // Up arrow
    kernelId: 'alpha',
  },
  'mean-reversion': {
    id: 'mean-reversion',
    name: 'Mean Reversion',
    shortName: 'REV',
    glyph: '\u21BA', // Counterclockwise arrow
    kernelId: 'alpha',
  },
  // Crypto packs
  defi: {
    id: 'defi',
    name: 'DeFi Protocols',
    shortName: 'DEFI',
    glyph: '\u039B', // Lambda
    kernelId: 'crypto',
  },
  'on-chain': {
    id: 'on-chain',
    name: 'On-Chain Analytics',
    shortName: 'CHAIN',
    glyph: '\u26D3', // Chain
    kernelId: 'crypto',
  },
  perps: {
    id: 'perps',
    name: 'Perpetuals',
    shortName: 'PERP',
    glyph: '\u221E', // Infinity
    kernelId: 'crypto',
  },
};

// ============================================================================
// Anticipation Types
// ============================================================================

export interface Anticipation {
  id: string;
  label: string;
  query: string;
  packId?: string;
  packGlyph?: string;
  confidence: number;
}
export const PANEL_DEFAULTS: Record<PanelType, { w: number; h: number }> = {
  quote: { w: 320, h: 280 },
  watch: { w: 300, h: 350 },
  chart: { w: 400, h: 300 },
  news: { w: 350, h: 400 },
  depth: { w: 300, h: 350 },
  matrix: { w: 500, h: 350 },
  // Phase 2+ panels
  instruments: { w: 350, h: 400 },
  signals: { w: 320, h: 350 },
  correlation: { w: 450, h: 400 },
  quotelive: { w: 320, h: 280 },
  chartlive: { w: 500, h: 350 },
  pipeline: { w: 700, h: 500 },
  orders: { w: 400, h: 450 },
  alerts: { w: 380, h: 400 },
};
