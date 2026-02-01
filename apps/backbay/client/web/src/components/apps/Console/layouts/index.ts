/**
 * Layout System Index
 *
 * Unified interface for all layout algorithms.
 * Provides a consistent API for switching between layouts with smooth transitions.
 */

import type { NexusItem, NexusConnection, LayoutMode, NexusItemType } from '@/state/nexusStore';

// Re-export all layout modules
export * from './gridSnap';
export * from './forceDirected';
export * from './typedLanes';
export * from './radialBurst';

// Import layout functions
import {
  calculateSprawlPositions,
  calculateStaggerDelays as calculateGridStaggerDelays,
  type GridPosition,
  type LayoutConfig,
} from './gridSnap';
import {
  calculateForceDirectedLayout,
  calculateForceStaggerDelays,
  type ForceDirectedConfig,
} from './forceDirected';
import {
  calculateTypedLanesLayout,
  calculateLanesStaggerDelays,
  type TypedLanesConfig,
} from './typedLanes';
import {
  calculateRadialBurstLayout,
  calculateRadialStaggerDelays,
  type RadialBurstConfig,
} from './radialBurst';

// -----------------------------------------------------------------------------
// Unified Layout Interface
// -----------------------------------------------------------------------------

export interface LayoutItem {
  id: string;
  type: NexusItemType;
  activityLevel: number;
  connections?: NexusConnection[];
}

export type UnifiedLayoutConfig = Partial<LayoutConfig> &
  Partial<ForceDirectedConfig> &
  Partial<TypedLanesConfig> &
  Partial<RadialBurstConfig>;

export interface LayoutResult {
  positions: Map<string, GridPosition>;
  staggerDelays: Map<string, number>;
}

/**
 * Calculate layout positions for items using the specified layout mode.
 *
 * @param items - Items to lay out (must include type, activityLevel, connections)
 * @param layoutMode - Which layout algorithm to use
 * @param layerIndex - Layer index for stacked sprawls
 * @param config - Optional configuration overrides
 * @returns Positions and stagger delays for all items
 */
export function calculateLayout(
  items: LayoutItem[],
  layoutMode: LayoutMode,
  layerIndex: number = 0,
  config: UnifiedLayoutConfig = {}
): LayoutResult {
  const itemIds = items.map((i) => i.id);

  switch (layoutMode) {
    case 'grid-snap': {
      const positions = calculateSprawlPositions(itemIds, layerIndex, config);
      const staggerDelays = calculateGridStaggerDelays(positions);
      return { positions, staggerDelays };
    }

    case 'force-directed': {
      const forceItems = items.map((item) => ({
        id: item.id,
        connections: item.connections,
      }));
      const positions = calculateForceDirectedLayout(forceItems, layerIndex, config);
      const staggerDelays = calculateForceStaggerDelays(forceItems);
      return { positions, staggerDelays };
    }

    case 'typed-lanes': {
      const typedItems = items.map((item) => ({
        id: item.id,
        type: item.type,
      }));
      const positions = calculateTypedLanesLayout(typedItems, layerIndex, config);
      const staggerDelays = calculateLanesStaggerDelays(typedItems, config);
      return { positions, staggerDelays };
    }

    case 'radial': {
      const radialItems = items.map((item) => ({
        id: item.id,
        activityLevel: item.activityLevel,
      }));
      const positions = calculateRadialBurstLayout(radialItems, layerIndex, config);
      const staggerDelays = calculateRadialStaggerDelays(radialItems);
      return { positions, staggerDelays };
    }

    default: {
      // Fallback to grid-snap
      const positions = calculateSprawlPositions(itemIds, layerIndex, config);
      const staggerDelays = calculateGridStaggerDelays(positions);
      return { positions, staggerDelays };
    }
  }
}

/**
 * Convert store NexusItem to LayoutItem format.
 */
export function toLayoutItem(item: NexusItem): LayoutItem {
  return {
    id: item.id,
    type: item.type,
    activityLevel: item.activityLevel,
    connections: item.connections,
  };
}

/**
 * Convert array of store NexusItems to LayoutItem array.
 */
export function toLayoutItems(items: NexusItem[]): LayoutItem[] {
  return items.map(toLayoutItem);
}

// -----------------------------------------------------------------------------
// Layout Metadata
// -----------------------------------------------------------------------------

export interface LayoutMeta {
  id: LayoutMode;
  name: string;
  description: string;
  shortcut: string;
  icon: string;
}

export const LAYOUT_METADATA: Record<LayoutMode, LayoutMeta> = {
  'grid-snap': {
    id: 'grid-snap',
    name: 'Grid Snap',
    description: 'Items snap to hex grid intersections',
    shortcut: 'G',
    icon: '\u2B21', // Hexagon
  },
  'force-directed': {
    id: 'force-directed',
    name: 'Force Directed',
    description: 'Connection-based organic clustering',
    shortcut: 'F',
    icon: '\u2B50', // Star (connections)
  },
  'typed-lanes': {
    id: 'typed-lanes',
    name: 'Typed Lanes',
    description: 'Horizontal rows by item type',
    shortcut: 'L',
    icon: '\u2261', // Hamburger/lines
  },
  radial: {
    id: 'radial',
    name: 'Radial Burst',
    description: 'Activity-centric radial layout',
    shortcut: 'R',
    icon: '\u25CE', // Bullseye
  },
};

export const ALL_LAYOUT_MODES: LayoutMode[] = [
  'grid-snap',
  'force-directed',
  'typed-lanes',
  'radial',
];

/**
 * Get the next layout mode in the cycle.
 */
export function getNextLayoutMode(current: LayoutMode): LayoutMode {
  const index = ALL_LAYOUT_MODES.indexOf(current);
  const nextIndex = (index + 1) % ALL_LAYOUT_MODES.length;
  return ALL_LAYOUT_MODES[nextIndex];
}

/**
 * Get layout mode from keyboard shortcut.
 */
export function getLayoutModeFromShortcut(key: string): LayoutMode | null {
  const upperKey = key.toUpperCase();
  for (const mode of ALL_LAYOUT_MODES) {
    if (LAYOUT_METADATA[mode].shortcut === upperKey) {
      return mode;
    }
  }
  return null;
}
