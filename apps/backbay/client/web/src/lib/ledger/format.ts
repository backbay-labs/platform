/**
 * Ledger Relic - Formatting Utilities
 *
 * Stable formatting with k/M abbreviations and deterministic rounding.
 */

import type { LedgerMetrics, RotatingMetric, RotatingMetricType, TrustTier } from './types';

// Re-export the type for consumers
export type { RotatingMetric };

// =============================================================================
// Number Formatting
// =============================================================================

/**
 * Format a number with k/M abbreviations.
 * Uses deterministic rounding to avoid UI jitter.
 */
export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) {
    // Round to 1 decimal place for millions
    const millions = Math.floor((value / 1_000_000) * 10) / 10;
    return `${millions}M`;
  }
  if (value >= 1_000) {
    // Round to 1 decimal place for thousands
    const thousands = Math.floor((value / 1_000) * 10) / 10;
    return `${thousands}K`;
  }
  // Whole numbers for small values
  return Math.floor(value).toString();
}

/**
 * Format a currency/revenue value.
 */
export function formatRevenue(value: number, currency = 'SOL'): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M ${currency}`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(2)}K ${currency}`;
  }
  return `${value.toFixed(2)} ${currency}`;
}

/**
 * Format a count for display.
 */
export function formatCount(value: number): string {
  return Math.floor(value).toString();
}

// =============================================================================
// Rotating Metric Formatting
// =============================================================================

/** All rotating metric types in order */
export const ROTATING_METRIC_TYPES: RotatingMetricType[] = [
  'network_output',
  'user_output',
  'sales',
  'orders',
  'trust',
];

/**
 * Get the next metric type in rotation.
 */
export function getNextMetricType(current: RotatingMetricType): RotatingMetricType {
  const currentIndex = ROTATING_METRIC_TYPES.indexOf(current);
  const nextIndex = (currentIndex + 1) % ROTATING_METRIC_TYPES.length;
  return ROTATING_METRIC_TYPES[nextIndex];
}

/**
 * Format a rotating metric for display.
 */
export function formatRotatingMetric(
  type: RotatingMetricType,
  metrics: LedgerMetrics
): RotatingMetric {
  switch (type) {
    case 'network_output':
      return {
        type,
        label: 'OUTPUT',
        value: `${formatCompactNumber(metrics.production.net24hPRD)} PRD/24H`,
      };
    case 'user_output':
      return {
        type,
        label: 'YOU',
        value: `${formatCompactNumber(metrics.production.user24hPRD)} PRD/24H`,
      };
    case 'sales':
      return {
        type,
        label: 'SALES',
        value: `${formatRevenue(metrics.commerce.revenue24h, metrics.commerce.revenueCurrency)} / 24H`,
      };
    case 'orders':
      return {
        type,
        label: 'ORDERS',
        value: `${formatCount(metrics.commerce.openOrders)} OPEN`,
      };
    case 'trust':
      return {
        type,
        label: 'TRUST',
        value: metrics.trust.tier,
      };
  }
}

// =============================================================================
// Trust Tier Formatting
// =============================================================================

/**
 * Get the display color for a trust tier.
 */
export function getTrustTierColor(tier: TrustTier): 'gold' | 'textBase' | 'crimson' {
  switch (tier) {
    case 'GOLD':
      return 'gold';
    case 'SILVER':
    case 'BRONZE':
      return 'textBase';
    case 'LIMITED':
      return 'crimson';
  }
}

/**
 * Format trust tier with optional flag count.
 */
export function formatTrustStatus(tier: TrustTier, flagCount: number): string {
  if (flagCount > 0) {
    return `${tier} (${flagCount} ${flagCount === 1 ? 'FLAG' : 'FLAGS'})`;
  }
  return tier;
}
