/**
 * Typed Lanes Layout Algorithm
 *
 * Arranges items in horizontal rows grouped by item type.
 * Each type gets its own lane (row), items spread horizontally within lanes.
 * Best for debugging workflows and scanning items by type.
 */

import type { NexusItemType } from '@/state/nexusStore';
import type { GridPosition, LayoutConfig } from './gridSnap';

export interface TypedLanesConfig extends Partial<LayoutConfig> {
  /** Vertical spacing between lanes */
  laneSpacing: number;
  /** Horizontal spacing between items in a lane */
  itemSpacing: number;
  /** Order of lanes from top to bottom (types not listed go at end) */
  laneOrder: NexusItemType[];
}

export interface TypedLaneItem {
  id: string;
  type: NexusItemType;
}

const DEFAULT_LANE_CONFIG: TypedLanesConfig = {
  spacing: 2.5,
  layerY: 0,
  baseZ: 0,
  centerX: 0,
  centerZ: 0,
  laneSpacing: 3.5,
  itemSpacing: 2.8,
  laneOrder: [
    'agent-task',
    'workcell',
    'terminal',
    'industry',
    'browser-tab',
    'trade',
    'index',
    'app-window',
    'cluster',
  ],
};

/**
 * Group items by their type.
 */
function groupByType(
  items: TypedLaneItem[]
): Map<NexusItemType, TypedLaneItem[]> {
  const groups = new Map<NexusItemType, TypedLaneItem[]>();

  items.forEach((item) => {
    const existing = groups.get(item.type);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(item.type, [item]);
    }
  });

  return groups;
}

/**
 * Sort lanes according to configured order.
 * Types not in the order list are appended at the end alphabetically.
 */
function sortLanes(
  types: NexusItemType[],
  laneOrder: NexusItemType[]
): NexusItemType[] {
  const orderIndex = new Map<NexusItemType, number>();
  laneOrder.forEach((type, index) => {
    orderIndex.set(type, index);
  });

  return [...types].sort((a, b) => {
    const indexA = orderIndex.get(a) ?? 999;
    const indexB = orderIndex.get(b) ?? 999;
    if (indexA !== indexB) return indexA - indexB;
    return a.localeCompare(b);
  });
}

/**
 * Calculate typed-lanes layout positions for items.
 *
 * @param items - Array of items with type data
 * @param layerIndex - Layer index for Y positioning
 * @param config - Layout configuration
 * @returns Map of item ID to grid position
 */
export function calculateTypedLanesLayout(
  items: TypedLaneItem[],
  layerIndex: number = 0,
  config: Partial<TypedLanesConfig> = {}
): Map<string, GridPosition> {
  const mergedConfig = { ...DEFAULT_LANE_CONFIG, ...config };
  const positions = new Map<string, GridPosition>();

  if (items.length === 0) {
    return positions;
  }

  const { laneSpacing, itemSpacing, laneOrder, centerX, centerZ, layerY, baseZ } =
    mergedConfig;

  // Group items by type
  const groups = groupByType(items);

  // Sort lane types according to order
  const types = Array.from(groups.keys());
  const sortedTypes = sortLanes(types, laneOrder ?? []);

  // Calculate total height to center vertically
  const totalLanes = sortedTypes.length;
  const totalHeight = (totalLanes - 1) * (laneSpacing ?? 3.5);
  const startZ = (centerZ ?? 0) - totalHeight / 2;

  // Calculate layer offsets
  const yOffset = (layerY ?? 0) + layerIndex * 4;
  const zBase = (baseZ ?? 0) - layerIndex * 2;

  // Position items in each lane
  sortedTypes.forEach((type, laneIndex) => {
    const laneItems = groups.get(type) ?? [];
    const laneZ = startZ + laneIndex * (laneSpacing ?? 3.5) + zBase;

    // Center items horizontally in the lane
    const totalWidth = (laneItems.length - 1) * (itemSpacing ?? 2.8);
    const startX = (centerX ?? 0) - totalWidth / 2;

    laneItems.forEach((item, itemIndex) => {
      const x = startX + itemIndex * (itemSpacing ?? 2.8);

      positions.set(item.id, {
        x,
        y: yOffset,
        z: laneZ,
        col: itemIndex,
        row: laneIndex,
      });
    });
  });

  return positions;
}

/**
 * Calculate stagger delays for typed-lanes layout.
 * Items in earlier lanes (top) appear first.
 */
export function calculateLanesStaggerDelays(
  items: TypedLaneItem[],
  config: Partial<TypedLanesConfig> = {},
  baseDelay: number = 30
): Map<string, number> {
  const mergedConfig = { ...DEFAULT_LANE_CONFIG, ...config };
  const delays = new Map<string, number>();

  // Group and sort
  const groups = groupByType(items);
  const types = Array.from(groups.keys());
  const sortedTypes = sortLanes(types, mergedConfig.laneOrder ?? []);

  // Assign delays: items in same lane have same delay, +1 row per lane
  sortedTypes.forEach((type, laneIndex) => {
    const laneItems = groups.get(type) ?? [];
    laneItems.forEach((item, itemIndex) => {
      // Stagger within lane too
      delays.set(item.id, (laneIndex * 2 + itemIndex) * baseDelay);
    });
  });

  return delays;
}

/**
 * Get human-readable label for a lane type.
 */
export function getLaneLabel(type: NexusItemType): string {
  const labels: Record<NexusItemType, string> = {
    'agent-task': 'Agents',
    workcell: 'Workcells',
    terminal: 'Terminals',
    industry: 'Industries',
    'browser-tab': 'Browser',
    trade: 'Trades',
    index: 'Indices',
    'app-window': 'Apps',
    cluster: 'Clusters',
  };
  return labels[type] || type;
}
