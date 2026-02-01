// Portfolio stub data - Robinhood style

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  type: 'asset' | 'token' | 'index' | 'node';
  price: number;
  change24h: number;
  changePercent24h: number;
  quantity: number;
  value: number;
  avgCost: number;
  totalReturn: number;
  totalReturnPercent: number;
  sparkline: number[]; // Last 24 data points
  isVerified: boolean;
}

export interface WatchlistItem {
  id: string;
  symbol: string;
  name: string;
  price: number;
  changePercent24h: number;
  sparkline: number[];
}

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  time: string;
  symbol?: string;
}

export interface PortfolioData {
  totalValue: number;
  totalChange: number;
  totalChangePercent: number;
  buyingPower: number;
  dayChange: number;
  dayChangePercent: number;
  chartData: { time: string; value: number }[];
}

// Generate sparkline data
const generateSparkline = (basePrice: number, volatility: number, trend: number): number[] => {
  const points: number[] = [];
  let price = basePrice * (1 - volatility * 0.5);
  for (let i = 0; i < 24; i++) {
    const change = (Math.random() - 0.5 + trend * 0.1) * volatility * basePrice;
    price = Math.max(price + change, basePrice * 0.7);
    points.push(price);
  }
  // End at the actual price
  points[points.length - 1] = basePrice;
  return points;
};

// Portfolio holdings
export const stubAssets: Asset[] = [
  {
    id: 'AST-001',
    symbol: 'CITADEL',
    name: 'Sky Citadel Prime',
    type: 'asset',
    price: 2847.50,
    change24h: 124.30,
    changePercent24h: 4.57,
    quantity: 1,
    value: 2847.50,
    avgCost: 2400.00,
    totalReturn: 447.50,
    totalReturnPercent: 18.65,
    sparkline: generateSparkline(2847.50, 0.03, 0.5),
    isVerified: true,
  },
  {
    id: 'AST-042',
    symbol: 'FORGE',
    name: 'Forge Hammer Prime',
    type: 'asset',
    price: 892.00,
    change24h: -18.40,
    changePercent24h: -2.02,
    quantity: 3,
    value: 2676.00,
    avgCost: 720.00,
    totalReturn: 516.00,
    totalReturnPercent: 23.89,
    sparkline: generateSparkline(892.00, 0.04, -0.3),
    isVerified: true,
  },
  {
    id: 'TOK-001',
    symbol: 'GLIA',
    name: 'Glia Token',
    type: 'token',
    price: 12.47,
    change24h: 0.89,
    changePercent24h: 7.68,
    quantity: 500,
    value: 6235.00,
    avgCost: 8.50,
    totalReturn: 1985.00,
    totalReturnPercent: 46.71,
    sparkline: generateSparkline(12.47, 0.08, 0.8),
    isVerified: true,
  },
  {
    id: 'IDX-001',
    symbol: 'REALM',
    name: 'Realm Index',
    type: 'index',
    price: 89.00,
    change24h: 2.14,
    changePercent24h: 2.46,
    quantity: 10,
    value: 890.00,
    avgCost: 95.00,
    totalReturn: -60.00,
    totalReturnPercent: -6.32,
    sparkline: generateSparkline(89.00, 0.025, 0.2),
    isVerified: true,
  },
  {
    id: 'NOD-007',
    symbol: 'VNODE',
    name: 'Verifier Node #7',
    type: 'node',
    price: 0,
    change24h: 0,
    changePercent24h: 0,
    quantity: 1,
    value: 0,
    avgCost: 0,
    totalReturn: 847.50, // Staking rewards
    totalReturnPercent: 0,
    sparkline: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    isVerified: true,
  },
  {
    id: 'AST-089',
    symbol: 'VESSEL',
    name: 'Vessel Hull MK2',
    type: 'asset',
    price: 642.00,
    change24h: 28.00,
    changePercent24h: 4.56,
    quantity: 2,
    value: 1284.00,
    avgCost: 600.00,
    totalReturn: 84.00,
    totalReturnPercent: 7.00,
    sparkline: generateSparkline(642.00, 0.035, 0.4),
    isVerified: false,
  },
];

// Watchlist
export const stubWatchlist: WatchlistItem[] = [
  {
    id: 'W-001',
    symbol: 'AEGIS',
    name: 'Aegis Protocol',
    price: 156.80,
    changePercent24h: 12.4,
    sparkline: generateSparkline(156.80, 0.06, 0.9),
  },
  {
    id: 'W-002',
    symbol: 'ORIGIN',
    name: 'Origin Token',
    price: 3.42,
    changePercent24h: -5.2,
    sparkline: generateSparkline(3.42, 0.10, -0.6),
  },
  {
    id: 'W-003',
    symbol: 'SYNTH',
    name: 'Synthwave Index',
    price: 245.00,
    changePercent24h: 1.8,
    sparkline: generateSparkline(245.00, 0.02, 0.2),
  },
];

// News
export const stubNews: NewsItem[] = [
  {
    id: 'N-001',
    title: 'Backbay Imperium Season 3 launches with record player count',
    source: 'Glia News',
    time: '2h ago',
    symbol: 'GLIA',
  },
  {
    id: 'N-002',
    title: 'Sky Citadel assets see 15% surge following marketplace update',
    source: 'Asset Wire',
    time: '4h ago',
    symbol: 'CITADEL',
  },
  {
    id: 'N-003',
    title: 'New verification protocol reduces asset fraud by 89%',
    source: 'Trust Report',
    time: '6h ago',
  },
  {
    id: 'N-004',
    title: 'Forge ecosystem expands with three new verified smithies',
    source: 'Forge Daily',
    time: '8h ago',
    symbol: 'FORGE',
  },
];

// Generate smooth intraday data with realistic market movements
function generateIntradayData(startValue: number, endValue: number, points: number): { time: string; value: number }[] {
  const data: { time: string; value: number }[] = [];
  const startHour = 9;
  const startMin = 30;
  const totalMinutes = 390; // 9:30 AM to 4:00 PM

  let currentValue = startValue;
  const trend = (endValue - startValue) / points;

  for (let i = 0; i <= points; i++) {
    const minuteOffset = Math.floor((i / points) * totalMinutes);
    const hour = startHour + Math.floor((startMin + minuteOffset) / 60);
    const minute = (startMin + minuteOffset) % 60;
    const time = `${hour}:${minute.toString().padStart(2, '0')}`;

    // Add some realistic noise while trending toward endValue
    const noise = (Math.random() - 0.5) * startValue * 0.003;
    const progress = i / points;
    currentValue = startValue + (endValue - startValue) * progress + noise * (1 - progress);

    // Ensure final point is exact
    if (i === points) currentValue = endValue;

    data.push({ time, value: Math.round(currentValue * 100) / 100 });
  }

  return data;
}

// Portfolio summary
export const stubPortfolio: PortfolioData = {
  totalValue: 13932.50,
  totalChange: 1847.50,
  totalChangePercent: 15.29,
  buyingPower: 2450.00,
  dayChange: 136.93,
  dayChangePercent: 0.99,
  chartData: generateIntradayData(13795.57, 13932.50, 50),
};

// Historical data for different time ranges
export const stubHistoricalData = {
  '1D': stubPortfolio.chartData,
  '1W': [
    { time: 'Mon', value: 13420.00 },
    { time: 'Mon PM', value: 13485.00 },
    { time: 'Tue', value: 13580.00 },
    { time: 'Tue PM', value: 13520.00 },
    { time: 'Wed', value: 13490.00 },
    { time: 'Wed PM', value: 13560.00 },
    { time: 'Thu', value: 13750.00 },
    { time: 'Thu PM', value: 13710.00 },
    { time: 'Fri', value: 13820.00 },
    { time: 'Fri PM', value: 13850.00 },
    { time: 'Sat', value: 13890.00 },
    { time: 'Sat PM', value: 13910.00 },
    { time: 'Sun', value: 13932.50 },
  ],
  '1M': [
    { time: 'Dec 16', value: 12100.00 },
    { time: 'Dec 19', value: 12280.00 },
    { time: 'Dec 22', value: 12180.00 },
    { time: 'Dec 25', value: 12450.00 },
    { time: 'Dec 28', value: 12620.00 },
    { time: 'Dec 31', value: 12540.00 },
    { time: 'Jan 3', value: 12800.00 },
    { time: 'Jan 6', value: 12950.00 },
    { time: 'Jan 9', value: 13180.00 },
    { time: 'Jan 12', value: 13350.00 },
    { time: 'Jan 14', value: 13520.00 },
    { time: 'Jan 16', value: 13932.50 },
  ],
  '3M': [
    { time: 'Oct 16', value: 10500.00 },
    { time: 'Oct 26', value: 10750.00 },
    { time: 'Nov 5', value: 10620.00 },
    { time: 'Nov 15', value: 11200.00 },
    { time: 'Nov 25', value: 11450.00 },
    { time: 'Dec 5', value: 11680.00 },
    { time: 'Dec 15', value: 12100.00 },
    { time: 'Dec 25', value: 12450.00 },
    { time: 'Jan 4', value: 12800.00 },
    { time: 'Jan 14', value: 13520.00 },
    { time: 'Jan 16', value: 13932.50 },
  ],
  '1Y': [
    { time: 'Jan \'25', value: 8000.00 },
    { time: 'Feb', value: 8350.00 },
    { time: 'Mar', value: 8100.00 },
    { time: 'Apr', value: 8750.00 },
    { time: 'May', value: 9200.00 },
    { time: 'Jun', value: 9500.00 },
    { time: 'Jul', value: 9850.00 },
    { time: 'Aug', value: 10200.00 },
    { time: 'Sep', value: 10650.00 },
    { time: 'Oct', value: 11200.00 },
    { time: 'Nov', value: 11800.00 },
    { time: 'Dec', value: 12450.00 },
    { time: 'Jan \'26', value: 13932.50 },
  ],
  'ALL': [
    { time: 'Jan \'24', value: 5000.00 },
    { time: 'Apr \'24', value: 5800.00 },
    { time: 'Jul \'24', value: 6200.00 },
    { time: 'Oct \'24', value: 7100.00 },
    { time: 'Jan \'25', value: 8000.00 },
    { time: 'Apr \'25', value: 8750.00 },
    { time: 'Jul \'25', value: 10200.00 },
    { time: 'Oct \'25', value: 11200.00 },
    { time: 'Jan \'26', value: 13932.50 },
  ],
};

export type TimeRange = keyof typeof stubHistoricalData;
