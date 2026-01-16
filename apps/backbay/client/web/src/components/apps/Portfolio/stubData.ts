import type { Position, ExposureBreakdown, PortfolioSummary } from '@/types/entities';

export const stubPositions: Position[] = [
  {
    id: 'POS-001',
    asset_type: 'asset',
    asset_id: 'AST-001',
    asset_name: 'SKY-CITADEL-001',
    quantity: 1,
    value: 2400,
    pnl_percent: 12,
    pnl_absolute: 288,
  },
  {
    id: 'POS-002',
    asset_type: 'lease',
    asset_id: 'LEA-042',
    asset_name: 'FORGE-LEASE-042',
    quantity: 1,
    value: 180,
    pnl_percent: 3,
    pnl_absolute: 5.4,
  },
  {
    id: 'POS-003',
    asset_type: 'index',
    asset_id: 'IDX-001',
    asset_name: 'IDX-REALM-ALPHA',
    quantity: 10,
    value: 890,
    pnl_percent: -2,
    pnl_absolute: -18,
  },
  {
    id: 'POS-004',
    asset_type: 'node',
    asset_id: 'NOD-007',
    asset_name: 'VERIFIER-NODE-07',
    quantity: 1,
    value: 0,
    pnl_percent: 8,
    pnl_absolute: 0,
  },
  {
    id: 'POS-005',
    asset_type: 'asset',
    asset_id: 'AST-042',
    asset_name: 'FORGE-HAMMER-PRIME',
    quantity: 3,
    value: 720,
    pnl_percent: 15,
    pnl_absolute: 108,
  },
  {
    id: 'POS-006',
    asset_type: 'asset',
    asset_id: 'AST-089',
    asset_name: 'VESSEL-HULL-MK2',
    quantity: 2,
    value: 1200,
    pnl_percent: 6,
    pnl_absolute: 72,
  },
];

export const stubExposureByTheme: ExposureBreakdown[] = [
  { label: 'CITADEL', percent: 42 },
  { label: 'FORGE', percent: 28 },
  { label: 'VESSEL', percent: 15 },
  { label: 'OTHER', percent: 15 },
];

export const stubExposureByTier: ExposureBreakdown[] = [
  { label: 'GOLD', percent: 65 },
  { label: 'SILVER', percent: 22 },
  { label: 'BRONZE', percent: 13 },
];

export const stubExposureByBadge: ExposureBreakdown[] = [
  { label: 'DETERMINISTIC', percent: 52 },
  { label: 'PROCEDURAL', percent: 31 },
  { label: 'GENERATIVE', percent: 17 },
];

export const stubPortfolioSummary: PortfolioSummary = {
  total_value: 12450,
  net_pnl_absolute: 847,
  net_pnl_percent: 7.2,
  alpha: 4.2,
  efficiency: 0.82,
};

export const stubPnLHistory = [
  { week: 'W1', value: 0 },
  { week: 'W2', value: 120 },
  { week: 'W3', value: 280 },
  { week: 'W4', value: 420 },
  { week: 'W5', value: 540 },
  { week: 'W6', value: 680 },
  { week: 'W7', value: 780 },
  { week: 'W8', value: 847 },
];
