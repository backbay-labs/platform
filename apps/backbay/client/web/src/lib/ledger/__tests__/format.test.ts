import { describe, it, expect } from 'vitest';
import {
  formatCompactNumber,
  formatRevenue,
  formatCount,
  formatRotatingMetric,
  getNextMetricType,
  formatTrustStatus,
  getTrustTierColor,
  ROTATING_METRIC_TYPES,
} from '../format';
import type { LedgerMetrics, RotatingMetricType } from '../types';

// =============================================================================
// Test Data
// =============================================================================

const mockMetrics: LedgerMetrics = {
  production: {
    sessionPRD: 1234,
    user24hPRD: 18200,
    net24hPRD: 12400000,
  },
  commerce: {
    liveListings: 4,
    openOrders: 3,
    revenue24h: 0.42,
    revenueCurrency: 'SOL',
  },
  trust: {
    tier: 'SILVER',
    flagCount: 0,
    score: 72,
  },
  lastUpdated: Date.now(),
};

// =============================================================================
// formatCompactNumber Tests
// =============================================================================

describe('formatCompactNumber', () => {
  it('formats millions with M suffix', () => {
    expect(formatCompactNumber(12400000)).toBe('12.4M');
    expect(formatCompactNumber(1000000)).toBe('1M');
    expect(formatCompactNumber(5500000)).toBe('5.5M');
  });

  it('formats thousands with K suffix', () => {
    expect(formatCompactNumber(18200)).toBe('18.2K');
    expect(formatCompactNumber(1000)).toBe('1K');
    expect(formatCompactNumber(999)).toBe('999');
  });

  it('formats small numbers without suffix', () => {
    expect(formatCompactNumber(123)).toBe('123');
    expect(formatCompactNumber(0)).toBe('0');
    expect(formatCompactNumber(999)).toBe('999');
  });

  it('uses deterministic rounding (floor)', () => {
    expect(formatCompactNumber(12499999)).toBe('12.4M');
    expect(formatCompactNumber(18299)).toBe('18.2K');
  });
});

// =============================================================================
// formatRevenue Tests
// =============================================================================

describe('formatRevenue', () => {
  it('formats small values with currency', () => {
    expect(formatRevenue(0.42, 'SOL')).toBe('0.42 SOL');
    expect(formatRevenue(100, 'ETH')).toBe('100.00 ETH');
  });

  it('formats thousands with K suffix', () => {
    expect(formatRevenue(1500, 'SOL')).toBe('1.50K SOL');
  });

  it('formats millions with M suffix', () => {
    expect(formatRevenue(2500000, 'USDC')).toBe('2.50M USDC');
  });

  it('uses SOL as default currency', () => {
    expect(formatRevenue(1.5)).toBe('1.50 SOL');
  });
});

// =============================================================================
// formatCount Tests
// =============================================================================

describe('formatCount', () => {
  it('returns integer as string', () => {
    expect(formatCount(3)).toBe('3');
    expect(formatCount(0)).toBe('0');
    expect(formatCount(100)).toBe('100');
  });

  it('floors decimal values', () => {
    expect(formatCount(3.7)).toBe('3');
    expect(formatCount(3.1)).toBe('3');
  });
});

// =============================================================================
// getNextMetricType Tests
// =============================================================================

describe('getNextMetricType', () => {
  it('cycles through all metric types', () => {
    let current: RotatingMetricType = 'network_output';
    const visited: RotatingMetricType[] = [current];

    for (let i = 0; i < ROTATING_METRIC_TYPES.length; i++) {
      current = getNextMetricType(current);
      if (i < ROTATING_METRIC_TYPES.length - 1) {
        visited.push(current);
      }
    }

    // Should cycle back to start after going through all
    expect(current).toBe('network_output');
    expect(visited).toHaveLength(ROTATING_METRIC_TYPES.length);
  });

  it('returns correct next type for each type', () => {
    expect(getNextMetricType('network_output')).toBe('user_output');
    expect(getNextMetricType('user_output')).toBe('sales');
    expect(getNextMetricType('sales')).toBe('orders');
    expect(getNextMetricType('orders')).toBe('trust');
    expect(getNextMetricType('trust')).toBe('network_output');
  });
});

// =============================================================================
// formatRotatingMetric Tests
// =============================================================================

describe('formatRotatingMetric', () => {
  it('formats network_output correctly', () => {
    const result = formatRotatingMetric('network_output', mockMetrics);
    expect(result.type).toBe('network_output');
    expect(result.label).toBe('OUTPUT');
    expect(result.value).toBe('12.4M PRD/24H');
  });

  it('formats user_output correctly', () => {
    const result = formatRotatingMetric('user_output', mockMetrics);
    expect(result.type).toBe('user_output');
    expect(result.label).toBe('YOU');
    expect(result.value).toBe('18.2K PRD/24H');
  });

  it('formats sales correctly', () => {
    const result = formatRotatingMetric('sales', mockMetrics);
    expect(result.type).toBe('sales');
    expect(result.label).toBe('SALES');
    expect(result.value).toBe('0.42 SOL / 24H');
  });

  it('formats orders correctly', () => {
    const result = formatRotatingMetric('orders', mockMetrics);
    expect(result.type).toBe('orders');
    expect(result.label).toBe('ORDERS');
    expect(result.value).toBe('3 OPEN');
  });

  it('formats trust correctly', () => {
    const result = formatRotatingMetric('trust', mockMetrics);
    expect(result.type).toBe('trust');
    expect(result.label).toBe('TRUST');
    expect(result.value).toBe('SILVER');
  });
});

// =============================================================================
// getTrustTierColor Tests
// =============================================================================

describe('getTrustTierColor', () => {
  it('returns gold for GOLD tier', () => {
    expect(getTrustTierColor('GOLD')).toBe('gold');
  });

  it('returns textBase for SILVER and BRONZE', () => {
    expect(getTrustTierColor('SILVER')).toBe('textBase');
    expect(getTrustTierColor('BRONZE')).toBe('textBase');
  });

  it('returns crimson for LIMITED', () => {
    expect(getTrustTierColor('LIMITED')).toBe('crimson');
  });
});

// =============================================================================
// formatTrustStatus Tests
// =============================================================================

describe('formatTrustStatus', () => {
  it('returns tier only when no flags', () => {
    expect(formatTrustStatus('SILVER', 0)).toBe('SILVER');
    expect(formatTrustStatus('GOLD', 0)).toBe('GOLD');
  });

  it('includes flag count when flags present', () => {
    expect(formatTrustStatus('SILVER', 1)).toBe('SILVER (1 FLAG)');
    expect(formatTrustStatus('LIMITED', 3)).toBe('LIMITED (3 FLAGS)');
  });

  it('uses singular FLAG for 1 flag', () => {
    expect(formatTrustStatus('BRONZE', 1)).toBe('BRONZE (1 FLAG)');
  });

  it('uses plural FLAGS for multiple flags', () => {
    expect(formatTrustStatus('BRONZE', 2)).toBe('BRONZE (2 FLAGS)');
  });
});
