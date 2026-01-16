import type { TrendingItem, VenueInfo, OpportunitySignal } from '@/types/entities';

export const stubTrendingAssets: TrendingItem[] = [
  {
    id: 'TREND-001',
    name: 'Citadel Walls',
    category: 'ASSETS',
    value: 2400,
    delta_percent: 24,
  },
  {
    id: 'TREND-002',
    name: 'Forge Hammers',
    category: 'ASSETS',
    value: 890,
    delta_percent: 18,
  },
  {
    id: 'TREND-003',
    name: 'Vessel Hulls',
    category: 'ASSETS',
    value: 1200,
    delta_percent: 12,
  },
  {
    id: 'TREND-004',
    name: 'Dungeon Gates',
    category: 'ASSETS',
    value: 560,
    delta_percent: 8,
  },
  {
    id: 'TREND-005',
    name: 'Tower Spires',
    category: 'ASSETS',
    value: 1800,
    delta_percent: -3,
  },
  {
    id: 'TREND-006',
    name: 'Guard Armor',
    category: 'ASSETS',
    value: 420,
    delta_percent: 6,
  },
];

export const stubTrendingRealms: TrendingItem[] = [
  {
    id: 'REALM-CIT',
    name: 'Citadel Prime',
    category: 'REALMS',
    value: 24500,
    delta_percent: 12,
  },
  {
    id: 'REALM-FRG',
    name: 'Forge Depths',
    category: 'REALMS',
    value: 8200,
    delta_percent: 8,
  },
  {
    id: 'REALM-VES',
    name: 'Vessel Harbor',
    category: 'REALMS',
    value: 15600,
    delta_percent: -2,
  },
];

export const stubTrendingStyles: TrendingItem[] = [
  {
    id: 'STYLE-001',
    name: 'Gothic',
    category: 'STYLES',
    value: 0,
    delta_percent: 32,
  },
  {
    id: 'STYLE-002',
    name: 'Brutalist',
    category: 'STYLES',
    value: 0,
    delta_percent: 18,
  },
  {
    id: 'STYLE-003',
    name: 'Organic',
    category: 'STYLES',
    value: 0,
    delta_percent: 14,
  },
];

export const stubVenues: VenueInfo[] = [
  {
    id: 'VEN-001',
    name: 'Citadel Exchange',
    volume: 124000,
    listings_count: 847,
  },
  {
    id: 'VEN-002',
    name: 'Forge Market',
    volume: 89000,
    listings_count: 423,
  },
  {
    id: 'VEN-003',
    name: 'Realm Nexus',
    volume: 67000,
    listings_count: 312,
  },
  {
    id: 'VEN-004',
    name: 'Vessel Dock',
    volume: 42000,
    listings_count: 189,
  },
  {
    id: 'VEN-005',
    name: 'Depths Bazaar',
    volume: 28000,
    listings_count: 94,
  },
];

export const stubOpportunities: OpportunitySignal[] = [
  {
    id: 'OPP-001',
    message: 'High demand for defensive structures (+42% searches)',
    type: 'demand',
  },
  {
    id: 'OPP-002',
    message: 'Forge-style assets underpriced vs. demand',
    type: 'price',
  },
  {
    id: 'OPP-003',
    message: 'New realm "DEPTHS" seeking founding operators',
    type: 'new',
  },
  {
    id: 'OPP-004',
    message: 'Vessel hull contracts: 3x reward multiplier active',
    type: 'demand',
  },
  {
    id: 'OPP-005',
    message: 'Gothic style trending in citadel realms',
    type: 'demand',
  },
];

export const indexedCount = 12847;
