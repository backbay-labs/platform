/**
 * Radial Burst Layout Algorithm
 *
 * Positions items radiating from center based on activity level.
 * Most active items are closest to center, less active items further out.
 * Creates activity-centric views that highlight what's happening now.
 */

import type { GridPosition, LayoutConfig } from './gridSnap';

export interface RadialBurstConfig extends Partial<LayoutConfig> {
  /** Minimum radius from center (for highest activity) */
  minRadius: number;
  /** Maximum radius from center (for lowest activity) */
  maxRadius: number;
  /** Angular offset in radians for first item */
  startAngle: number;
  /** Whether to use golden angle for even distribution */
  useGoldenAngle: boolean;
}

export interface RadialItem {
  id: string;
  activityLevel: number; // 0-1
}

const DEFAULT_RADIAL_CONFIG: RadialBurstConfig = {
  spacing: 2.5,
  layerY: 0,
  baseZ: 0,
  centerX: 0,
  centerZ: 0,
  minRadius: 1.5,
  maxRadius: 8,
  startAngle: -Math.PI / 2, // Start from top
  useGoldenAngle: true,
};

// Golden angle in radians (~137.5 degrees)
// Creates optimal distribution without clustering
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Calculate radial burst layout positions for items.
 * Items are sorted by activity level, with most active closest to center.
 *
 * @param items - Array of items with activity data
 * @param layerIndex - Layer index for Y positioning
 * @param config - Layout configuration
 * @returns Map of item ID to grid position
 */
export function calculateRadialBurstLayout(
  items: RadialItem[],
  layerIndex: number = 0,
  config: Partial<RadialBurstConfig> = {}
): Map<string, GridPosition> {
  const mergedConfig = { ...DEFAULT_RADIAL_CONFIG, ...config };
  const positions = new Map<string, GridPosition>();

  if (items.length === 0) {
    return positions;
  }

  const {
    minRadius,
    maxRadius,
    startAngle,
    useGoldenAngle,
    centerX,
    centerZ,
    layerY,
    baseZ,
  } = mergedConfig;

  // Sort items by activity level (highest first)
  const sorted = [...items].sort((a, b) => b.activityLevel - a.activityLevel);

  // Calculate layer offsets
  const yOffset = (layerY ?? 0) + layerIndex * 4;
  const zBase = (baseZ ?? 0) - layerIndex * 2;
  const cx = centerX ?? 0;
  const cz = centerZ ?? 0;

  const count = sorted.length;

  // Single item: center it
  if (count === 1) {
    positions.set(sorted[0].id, {
      x: cx,
      y: yOffset,
      z: cz + zBase,
      col: 0,
      row: 0,
    });
    return positions;
  }

  sorted.forEach((item, index) => {
    // Calculate radius based on rank (index), not raw activity
    // First item (most active) at minRadius, last at maxRadius
    const rankNormalized = index / (count - 1);
    const radius = (minRadius ?? 1.5) + rankNormalized * ((maxRadius ?? 8) - (minRadius ?? 1.5));

    // Calculate angle
    let angle: number;
    if (useGoldenAngle) {
      // Golden angle distribution - visually pleasing spiral
      angle = (startAngle ?? 0) + index * GOLDEN_ANGLE;
    } else {
      // Even angular distribution
      angle = (startAngle ?? 0) + (2 * Math.PI * index) / count;
    }

    // Convert polar to cartesian (x, z plane)
    const x = cx + radius * Math.cos(angle);
    const z = cz + radius * Math.sin(angle) + zBase;

    // Approximate grid coordinates
    const col = Math.round(x - cx);
    const row = Math.round(z - cz - zBase);

    positions.set(item.id, {
      x,
      y: yOffset,
      z,
      col,
      row,
    });
  });

  return positions;
}

/**
 * Calculate stagger delays for radial layout.
 * Most active items (center) appear first, then radiates outward.
 */
export function calculateRadialStaggerDelays(
  items: RadialItem[],
  baseDelay: number = 30
): Map<string, number> {
  const delays = new Map<string, number>();

  // Sort by activity (highest first)
  const sorted = [...items].sort((a, b) => b.activityLevel - a.activityLevel);

  sorted.forEach((item, index) => {
    delays.set(item.id, index * baseDelay);
  });

  return delays;
}

/**
 * Calculate ring membership for items.
 * Useful for rendering ring indicators in the UI.
 */
export function calculateRingMembership(
  items: RadialItem[],
  ringCount: number = 3
): Map<string, number> {
  const rings = new Map<string, number>();

  // Sort by activity
  const sorted = [...items].sort((a, b) => b.activityLevel - a.activityLevel);
  const count = sorted.length;

  sorted.forEach((item, index) => {
    // Assign to rings based on rank
    const ringIndex = Math.min(
      Math.floor((index / count) * ringCount),
      ringCount - 1
    );
    rings.set(item.id, ringIndex);
  });

  return rings;
}

/**
 * Get activity tier label for an item.
 */
export function getActivityTier(activityLevel: number): 'hot' | 'warm' | 'cold' {
  if (activityLevel >= 0.7) return 'hot';
  if (activityLevel >= 0.3) return 'warm';
  return 'cold';
}
