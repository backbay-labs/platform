// Atlas Terminal Types

export type PanelType = 'quote' | 'watch' | 'chart' | 'news' | 'depth' | 'matrix';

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
export const PANEL_DEFAULTS: Record<PanelType, { w: number; h: number }> = {
  quote: { w: 320, h: 280 },
  watch: { w: 300, h: 350 },
  chart: { w: 400, h: 300 },
  news: { w: 350, h: 400 },
  depth: { w: 300, h: 350 },
  matrix: { w: 500, h: 350 },
};
