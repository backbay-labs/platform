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
  // Real-world symbols for demo
  AAPL: {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    price: 198.45,
    delta: 3.21,
    deltaPct: 1.64,
    bid: 198.42,
    ask: 198.48,
    spread: 0.03,
    volume24h: 52847000,
    high24h: 199.12,
    low24h: 195.80,
    open24h: 196.10,
    prevClose: 195.24,
    tier: 'gold',
    verified: true,
    venue: 'NASDAQ',
    sparkline: [192, 194, 193, 195, 196, 197, 196, 198, 199, 198, 198.45],
  },
  MSFT: {
    symbol: 'MSFT',
    name: 'Microsoft Corp.',
    price: 425.80,
    delta: 5.60,
    deltaPct: 1.33,
    bid: 425.75,
    ask: 425.85,
    spread: 0.02,
    volume24h: 18234000,
    high24h: 427.50,
    low24h: 420.10,
    open24h: 421.30,
    prevClose: 420.20,
    tier: 'gold',
    verified: true,
    venue: 'NASDAQ',
    sparkline: [415, 418, 420, 419, 422, 424, 423, 425, 426, 425, 425.80],
  },
  GOOGL: {
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    price: 178.92,
    delta: 2.18,
    deltaPct: 1.23,
    bid: 178.88,
    ask: 178.96,
    spread: 0.04,
    volume24h: 24567000,
    high24h: 180.15,
    low24h: 176.50,
    open24h: 177.00,
    prevClose: 176.74,
    tier: 'gold',
    verified: true,
    venue: 'NASDAQ',
    sparkline: [172, 174, 175, 176, 177, 178, 177, 179, 180, 179, 178.92],
  },
  NVDA: {
    symbol: 'NVDA',
    name: 'NVIDIA Corp.',
    price: 875.50,
    delta: 24.75,
    deltaPct: 2.91,
    bid: 875.40,
    ask: 875.60,
    spread: 0.02,
    volume24h: 42156000,
    high24h: 882.30,
    low24h: 848.20,
    open24h: 852.00,
    prevClose: 850.75,
    tier: 'gold',
    verified: true,
    venue: 'NASDAQ',
    sparkline: [820, 835, 845, 850, 858, 865, 870, 875, 880, 878, 875.50],
  },
  TSLA: {
    symbol: 'TSLA',
    name: 'Tesla Inc.',
    price: 248.30,
    delta: -4.85,
    deltaPct: -1.92,
    bid: 248.25,
    ask: 248.35,
    spread: 0.04,
    volume24h: 78924000,
    high24h: 255.80,
    low24h: 246.10,
    open24h: 254.20,
    prevClose: 253.15,
    tier: 'gold',
    verified: true,
    venue: 'NASDAQ',
    sparkline: [260, 258, 255, 252, 250, 248, 249, 247, 250, 249, 248.30],
  },
  BTCUSDT: {
    symbol: 'BTCUSDT',
    name: 'Bitcoin / USDT',
    price: 104250,
    delta: 2150,
    deltaPct: 2.11,
    bid: 104240,
    ask: 104260,
    spread: 0.02,
    volume24h: 28500000000,
    high24h: 105800,
    low24h: 101500,
    open24h: 102100,
    prevClose: 102100,
    tier: 'gold',
    verified: true,
    venue: 'BINANCE',
    sparkline: [98000, 99500, 100200, 101000, 102500, 103000, 103800, 104500, 105200, 104800, 104250],
  },
  ETHUSDT: {
    symbol: 'ETHUSDT',
    name: 'Ethereum / USDT',
    price: 3420,
    delta: 85,
    deltaPct: 2.55,
    bid: 3418,
    ask: 3422,
    spread: 0.12,
    volume24h: 12800000000,
    high24h: 3480,
    low24h: 3310,
    open24h: 3335,
    prevClose: 3335,
    tier: 'gold',
    verified: true,
    venue: 'BINANCE',
    sparkline: [3200, 3250, 3280, 3310, 3350, 3380, 3400, 3420, 3450, 3430, 3420],
  },
  SOLUSDT: {
    symbol: 'SOLUSDT',
    name: 'Solana / USDT',
    price: 198.50,
    delta: 12.30,
    deltaPct: 6.60,
    bid: 198.40,
    ask: 198.60,
    spread: 0.10,
    volume24h: 3200000000,
    high24h: 205.20,
    low24h: 184.50,
    open24h: 186.20,
    prevClose: 186.20,
    tier: 'silver',
    verified: true,
    venue: 'BINANCE',
    sparkline: [175, 180, 182, 185, 190, 192, 195, 198, 202, 200, 198.50],
  },
  SPY: {
    symbol: 'SPY',
    name: 'S&P 500 ETF',
    price: 598.75,
    delta: 4.20,
    deltaPct: 0.71,
    bid: 598.70,
    ask: 598.80,
    spread: 0.02,
    volume24h: 68450000,
    high24h: 600.15,
    low24h: 594.30,
    open24h: 595.00,
    prevClose: 594.55,
    tier: 'gold',
    verified: true,
    venue: 'NYSE',
    sparkline: [585, 588, 590, 592, 594, 595, 596, 598, 599, 598, 598.75],
  },
  QQQ: {
    symbol: 'QQQ',
    name: 'Nasdaq 100 ETF',
    price: 512.40,
    delta: 6.85,
    deltaPct: 1.35,
    bid: 512.35,
    ask: 512.45,
    spread: 0.02,
    volume24h: 45230000,
    high24h: 515.20,
    low24h: 505.80,
    open24h: 506.50,
    prevClose: 505.55,
    tier: 'gold',
    verified: true,
    venue: 'NASDAQ',
    sparkline: [495, 498, 500, 502, 505, 507, 509, 511, 514, 513, 512.40],
  },
  // Fantasy symbols for game theme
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
    { symbol: 'BTCUSDT', name: 'Bitcoin', price: 104250, delta: 2.11, volume: 28500000, category: 'crypto' },
    { symbol: 'ETHUSDT', name: 'Ethereum', price: 3420, delta: 2.55, volume: 12800000, category: 'crypto' },
    { symbol: 'SOLUSDT', name: 'Solana', price: 198.50, delta: 6.60, volume: 3200000, category: 'crypto' },
    { symbol: 'AAPL', name: 'Apple Inc.', price: 198.45, delta: 1.64, volume: 52847, category: 'stock' },
    { symbol: 'NVDA', name: 'NVIDIA', price: 875.50, delta: 2.91, volume: 42156, category: 'stock' },
    { symbol: 'TSLA', name: 'Tesla', price: 248.30, delta: -1.92, volume: 78924, category: 'stock' },
    { symbol: 'SPY', name: 'S&P 500 ETF', price: 598.75, delta: 0.71, volume: 68450, category: 'index' },
    { symbol: 'QQQ', name: 'Nasdaq 100', price: 512.40, delta: 1.35, volume: 45230, category: 'index' },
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
    // Crypto
    { symbol: 'BTCUSDT', name: 'Bitcoin', price: 104250, delta1h: 0.35, delta24h: 2.11, delta7d: 8.5, volume: 28500000000, marketCap: 2050000000000 },
    { symbol: 'ETHUSDT', name: 'Ethereum', price: 3420, delta1h: 0.28, delta24h: 2.55, delta7d: 6.3, volume: 12800000000, marketCap: 411000000000 },
    { symbol: 'SOLUSDT', name: 'Solana', price: 198.50, delta1h: 0.85, delta24h: 6.60, delta7d: 15.2, volume: 3200000000, marketCap: 89000000000 },
    // Stocks
    { symbol: 'AAPL', name: 'Apple Inc.', price: 198.45, delta1h: 0.12, delta24h: 1.64, delta7d: 3.2, volume: 52847000, marketCap: 3050000000000 },
    { symbol: 'NVDA', name: 'NVIDIA', price: 875.50, delta1h: 0.45, delta24h: 2.91, delta7d: 12.4, volume: 42156000, marketCap: 2160000000000 },
    { symbol: 'MSFT', name: 'Microsoft', price: 425.80, delta1h: 0.18, delta24h: 1.33, delta7d: 2.8, volume: 18234000, marketCap: 3170000000000 },
    { symbol: 'GOOGL', name: 'Alphabet', price: 178.92, delta1h: 0.15, delta24h: 1.23, delta7d: 4.1, volume: 24567000, marketCap: 2210000000000 },
    { symbol: 'TSLA', name: 'Tesla', price: 248.30, delta1h: -0.22, delta24h: -1.92, delta7d: -5.8, volume: 78924000, marketCap: 790000000000 },
    // ETFs
    { symbol: 'SPY', name: 'S&P 500 ETF', price: 598.75, delta1h: 0.08, delta24h: 0.71, delta7d: 1.9, volume: 68450000, marketCap: 548000000000 },
    { symbol: 'QQQ', name: 'Nasdaq 100', price: 512.40, delta1h: 0.14, delta24h: 1.35, delta7d: 3.5, volume: 45230000, marketCap: 278000000000 },
  ];
}
