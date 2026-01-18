// Terminal mock data for Atlas Bloomberg-style interface

import type {
  QuoteData,
  WatchlistItem,
  ChartDataPoint,
  NewsItem,
  DepthData,
  MatrixRow,
} from './types';

// ============================================================================
// Quote Data
// ============================================================================

const QUOTE_DATA: Record<string, QuoteData> = {
  CITADEL_WALLS: {
    symbol: 'CITADEL_WALLS',
    name: 'Citadel Walls',
    price: 2400,
    delta: 465,
    deltaPct: 24.0,
    bid: 2385,
    ask: 2415,
    spread: 1.25,
    volume24h: 847,
    high24h: 2450,
    low24h: 2180,
    open24h: 2200,
    prevClose: 1935,
    tier: 'gold',
    verified: true,
    venue: 'CITADEL_EX',
    sparkline: [1800, 1850, 1920, 2100, 2050, 2180, 2250, 2300, 2280, 2350, 2400],
  },
  FORGE_HAMMERS: {
    symbol: 'FORGE_HAMMERS',
    name: 'Forge Hammers',
    price: 890,
    delta: 137,
    deltaPct: 18.2,
    bid: 885,
    ask: 895,
    spread: 1.12,
    volume24h: 423,
    high24h: 920,
    low24h: 780,
    open24h: 800,
    prevClose: 753,
    tier: 'silver',
    verified: true,
    venue: 'FORGE_MKT',
    sparkline: [700, 720, 750, 780, 810, 830, 850, 870, 860, 880, 890],
  },
  VESSEL_HULLS: {
    symbol: 'VESSEL_HULLS',
    name: 'Vessel Hulls',
    price: 1200,
    delta: 128,
    deltaPct: 12.0,
    bid: 1190,
    ask: 1210,
    spread: 1.67,
    volume24h: 312,
    high24h: 1250,
    low24h: 1100,
    open24h: 1150,
    prevClose: 1072,
    tier: 'gold',
    verified: true,
    venue: 'VESSEL_DOCK',
    sparkline: [1050, 1080, 1100, 1120, 1150, 1180, 1160, 1190, 1210, 1195, 1200],
  },
  DUNGEON_GATES: {
    symbol: 'DUNGEON_GATES',
    name: 'Dungeon Gates',
    price: 560,
    delta: 41,
    deltaPct: 8.0,
    bid: 555,
    ask: 565,
    spread: 1.78,
    volume24h: 189,
    high24h: 580,
    low24h: 520,
    open24h: 530,
    prevClose: 519,
    tier: 'bronze',
    verified: false,
    venue: 'DEPTHS_BAZAAR',
    sparkline: [500, 510, 520, 530, 540, 535, 545, 555, 560, 558, 560],
  },
  TOWER_SPIRES: {
    symbol: 'TOWER_SPIRES',
    name: 'Tower Spires',
    price: 1800,
    delta: -56,
    deltaPct: -3.1,
    bid: 1790,
    ask: 1810,
    spread: 1.11,
    volume24h: 234,
    high24h: 1900,
    low24h: 1780,
    open24h: 1880,
    prevClose: 1856,
    tier: 'gold',
    verified: true,
    venue: 'CITADEL_EX',
    sparkline: [1900, 1880, 1850, 1830, 1810, 1820, 1800, 1790, 1810, 1795, 1800],
  },
  GUARD_ARMOR: {
    symbol: 'GUARD_ARMOR',
    name: 'Guard Armor',
    price: 420,
    delta: 24,
    deltaPct: 6.0,
    bid: 415,
    ask: 425,
    spread: 2.38,
    volume24h: 156,
    high24h: 440,
    low24h: 400,
    open24h: 405,
    prevClose: 396,
    tier: 'silver',
    verified: true,
    venue: 'FORGE_MKT',
    sparkline: [380, 390, 400, 405, 410, 415, 420, 418, 422, 419, 420],
  },
  GOTHIC_IDX: {
    symbol: 'GOTHIC_IDX',
    name: 'Gothic Style Index',
    price: 4280,
    delta: 1036,
    deltaPct: 32.0,
    bid: 4260,
    ask: 4300,
    spread: 0.94,
    volume24h: 0,
    high24h: 4350,
    low24h: 3500,
    open24h: 3600,
    prevClose: 3244,
    tier: 'gold',
    verified: true,
    venue: 'INDEX',
    sparkline: [3200, 3400, 3600, 3800, 3900, 4000, 4100, 4150, 4200, 4250, 4280],
  },
  CITADEL_EX: {
    symbol: 'CITADEL_EX',
    name: 'Citadel Exchange',
    price: 124000,
    delta: 12400,
    deltaPct: 11.1,
    bid: 123500,
    ask: 124500,
    spread: 0.81,
    volume24h: 847,
    high24h: 128000,
    low24h: 115000,
    open24h: 118000,
    prevClose: 111600,
    tier: 'gold',
    verified: true,
    venue: 'VENUES',
    sparkline: [110000, 112000, 115000, 118000, 120000, 122000, 121000, 123000, 124000, 123500, 124000],
  },
};

export function getQuoteData(symbol: string): QuoteData | null {
  return QUOTE_DATA[symbol.toUpperCase()] || null;
}

// ============================================================================
// Watchlist Data
// ============================================================================

export function getDefaultWatchlist(): WatchlistItem[] {
  return [
    { symbol: 'CITADEL_WALLS', name: 'Citadel Walls', price: 2400, delta: 24.0, volume: 847, category: 'asset' },
    { symbol: 'FORGE_HAMMERS', name: 'Forge Hammers', price: 890, delta: 18.2, volume: 423, category: 'asset' },
    { symbol: 'VESSEL_HULLS', name: 'Vessel Hulls', price: 1200, delta: 12.0, volume: 312, category: 'asset' },
    { symbol: 'TOWER_SPIRES', name: 'Tower Spires', price: 1800, delta: -3.1, volume: 234, category: 'asset' },
    { symbol: 'GOTHIC_IDX', name: 'Gothic Index', price: 4280, delta: 32.0, volume: 0, category: 'index' },
    { symbol: 'CITADEL_EX', name: 'Citadel Exchange', price: 124000, delta: 11.1, volume: 847, category: 'venue' },
  ];
}

// ============================================================================
// Chart Data
// ============================================================================

function generateChartData(symbol: string, days: number): ChartDataPoint[] {
  const quote = QUOTE_DATA[symbol.toUpperCase()];
  if (!quote) return [];

  const data: ChartDataPoint[] = [];
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  let price = quote.price * 0.7; // Start lower

  for (let i = days; i >= 0; i--) {
    const timestamp = now - i * dayMs;
    const volatility = 0.03;
    const trend = (days - i) / days * 0.3; // Upward trend
    const random = (Math.random() - 0.5) * 2 * volatility;

    const change = trend / days + random;
    price = price * (1 + change);

    const high = price * (1 + Math.random() * 0.02);
    const low = price * (1 - Math.random() * 0.02);
    const open = price * (1 + (Math.random() - 0.5) * 0.01);
    const volume = Math.floor(100 + Math.random() * 200);

    data.push({
      timestamp,
      open,
      high,
      low,
      close: price,
      volume,
    });
  }

  // Adjust last point to match current price
  if (data.length > 0) {
    data[data.length - 1].close = quote.price;
  }

  return data;
}

export function getChartData(symbol: string, range: string): ChartDataPoint[] {
  const days = {
    '1D': 1,
    '1W': 7,
    '1M': 30,
    '3M': 90,
    '1Y': 365,
  }[range] || 7;

  return generateChartData(symbol, days);
}

// ============================================================================
// News Data
// ============================================================================

const NEWS_ITEMS: NewsItem[] = [
  {
    id: 'NEWS-001',
    timestamp: Date.now() - 5 * 60 * 1000,
    type: 'signal',
    symbol: 'CITADEL_WALLS',
    message: 'High demand for defensive structures (+42% searches in 24h)',
    severity: 'info',
  },
  {
    id: 'NEWS-002',
    timestamp: Date.now() - 12 * 60 * 1000,
    type: 'trade',
    symbol: 'FORGE_HAMMERS',
    message: 'Large block trade executed: 50 units @ ◈ 885',
    severity: 'info',
  },
  {
    id: 'NEWS-003',
    timestamp: Date.now() - 25 * 60 * 1000,
    type: 'alert',
    symbol: 'TOWER_SPIRES',
    message: 'Price dropped below 7-day moving average',
    severity: 'warning',
  },
  {
    id: 'NEWS-004',
    timestamp: Date.now() - 45 * 60 * 1000,
    type: 'listing',
    symbol: 'GOTHIC_IDX',
    message: 'New index component added: Cathedral Arches',
    severity: 'info',
  },
  {
    id: 'NEWS-005',
    timestamp: Date.now() - 1.2 * 60 * 60 * 1000,
    type: 'signal',
    message: 'Forge-style assets showing undervaluation signals vs demand',
    severity: 'info',
  },
  {
    id: 'NEWS-006',
    timestamp: Date.now() - 2 * 60 * 60 * 1000,
    type: 'listing',
    message: 'New realm "DEPTHS" seeking founding operators - 3x rewards active',
    severity: 'info',
  },
  {
    id: 'NEWS-007',
    timestamp: Date.now() - 3.5 * 60 * 60 * 1000,
    type: 'trade',
    symbol: 'VESSEL_HULLS',
    message: 'Vessel hull contracts: 3x reward multiplier activated',
    severity: 'info',
  },
  {
    id: 'NEWS-008',
    timestamp: Date.now() - 5 * 60 * 60 * 1000,
    type: 'alert',
    symbol: 'CITADEL_EX',
    message: 'Citadel Exchange volume spike: +85% in last hour',
    severity: 'warning',
  },
  {
    id: 'NEWS-009',
    timestamp: Date.now() - 8 * 60 * 60 * 1000,
    type: 'signal',
    message: 'Gothic style trending in citadel realms - creator opportunity',
    severity: 'info',
  },
  {
    id: 'NEWS-010',
    timestamp: Date.now() - 12 * 60 * 60 * 1000,
    type: 'listing',
    symbol: 'GUARD_ARMOR',
    message: 'New verified listing: Premium Guard Armor set (Gold tier)',
    severity: 'info',
  },
];

export function getNewsItems(): NewsItem[] {
  return NEWS_ITEMS;
}

// ============================================================================
// Depth Data
// ============================================================================

function generateDepthLevels(basePrice: number, side: 'bid' | 'ask', levels: number) {
  const result = [];
  let total = 0;
  const multiplier = side === 'bid' ? -1 : 1;

  for (let i = 0; i < levels; i++) {
    const offset = (i + 1) * basePrice * 0.005 * multiplier;
    const price = Math.round(basePrice + offset);
    const quantity = Math.floor(5 + Math.random() * 20);
    total += quantity;
    result.push({ price, quantity, total });
  }

  return result;
}

const DEPTH_DATA: Record<string, DepthData> = {
  CITADEL_EX: {
    venue: 'CITADEL_EX',
    symbol: 'CITADEL_WALLS',
    bids: generateDepthLevels(2385, 'bid', 10),
    asks: generateDepthLevels(2415, 'ask', 10),
    spread: 30,
    spreadPct: 1.25,
  },
  FORGE_MKT: {
    venue: 'FORGE_MKT',
    symbol: 'FORGE_HAMMERS',
    bids: generateDepthLevels(885, 'bid', 10),
    asks: generateDepthLevels(895, 'ask', 10),
    spread: 10,
    spreadPct: 1.12,
  },
  VESSEL_DOCK: {
    venue: 'VESSEL_DOCK',
    symbol: 'VESSEL_HULLS',
    bids: generateDepthLevels(1190, 'bid', 10),
    asks: generateDepthLevels(1210, 'ask', 10),
    spread: 20,
    spreadPct: 1.67,
  },
  DEPTHS_BAZAAR: {
    venue: 'DEPTHS_BAZAAR',
    symbol: 'DUNGEON_GATES',
    bids: generateDepthLevels(555, 'bid', 8),
    asks: generateDepthLevels(565, 'ask', 8),
    spread: 10,
    spreadPct: 1.78,
  },
  REALM_NEXUS: {
    venue: 'REALM_NEXUS',
    symbol: 'MIXED',
    bids: generateDepthLevels(1000, 'bid', 10),
    asks: generateDepthLevels(1020, 'ask', 10),
    spread: 20,
    spreadPct: 1.96,
  },
};

export function getDepthData(venue: string): DepthData | null {
  return DEPTH_DATA[venue.toUpperCase()] || null;
}

// ============================================================================
// Matrix Data
// ============================================================================

export function getMatrixData(): MatrixRow[] {
  return [
    { symbol: 'CITADEL_WALLS', name: 'Citadel Walls', price: 2400, delta1h: 2.1, delta24h: 24.0, delta7d: 38.5, volume: 847000, marketCap: 24000000 },
    { symbol: 'FORGE_HAMMERS', name: 'Forge Hammers', price: 890, delta1h: 0.8, delta24h: 18.2, delta7d: 25.3, volume: 423000, marketCap: 8900000 },
    { symbol: 'VESSEL_HULLS', name: 'Vessel Hulls', price: 1200, delta1h: 1.2, delta24h: 12.0, delta7d: 18.7, volume: 312000, marketCap: 12000000 },
    { symbol: 'DUNGEON_GATES', name: 'Dungeon Gates', price: 560, delta1h: 0.5, delta24h: 8.0, delta7d: 12.4, volume: 189000, marketCap: 5600000 },
    { symbol: 'TOWER_SPIRES', name: 'Tower Spires', price: 1800, delta1h: -0.3, delta24h: -3.1, delta7d: 5.2, volume: 234000, marketCap: 18000000 },
    { symbol: 'GUARD_ARMOR', name: 'Guard Armor', price: 420, delta1h: 0.4, delta24h: 6.0, delta7d: 9.8, volume: 156000, marketCap: 4200000 },
    { symbol: 'GOTHIC_IDX', name: 'Gothic Index', price: 4280, delta1h: 1.8, delta24h: 32.0, delta7d: 45.2, volume: 0, marketCap: 42800000 },
    { symbol: 'BRUTALIST_IDX', name: 'Brutalist Index', price: 3150, delta1h: 0.9, delta24h: 18.0, delta7d: 22.1, volume: 0, marketCap: 31500000 },
    { symbol: 'ORGANIC_IDX', name: 'Organic Index', price: 2890, delta1h: 0.6, delta24h: 14.0, delta7d: 19.3, volume: 0, marketCap: 28900000 },
    { symbol: 'CITADEL_PRIME', name: 'Citadel Prime', price: 24500, delta1h: 1.5, delta24h: 12.0, delta7d: 28.4, volume: 124000, marketCap: 245000000 },
    { symbol: 'FORGE_DEPTHS', name: 'Forge Depths', price: 8200, delta1h: 0.7, delta24h: 8.0, delta7d: 15.6, volume: 89000, marketCap: 82000000 },
    { symbol: 'VESSEL_HARBOR', name: 'Vessel Harbor', price: 15600, delta1h: -0.2, delta24h: -2.0, delta7d: 8.9, volume: 67000, marketCap: 156000000 },
  ];
}
