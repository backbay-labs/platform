/**
 * Snap Zone Store Adapter
 *
 * This module provides backward compatibility with Backbay's existing snap zone
 * store API while delegating to @backbay/bb-ui's hooks internally.
 *
 * The APIs are nearly identical, so this is mostly a direct delegation.
 *
 * NOTE: This adapter provides both:
 * - `useSnapZoneStore()` - React hook for use in components
 * - `useSnapZoneStore.getState()` - Direct state access for use outside React (matches Zustand API)
 */

import { create } from 'zustand';
import type { TilePosition } from './windowStore';
import {
  useSnapZoneStore as useBBUISnapZoneStore,
  getSnapZoneDimensions as bbuiGetSnapZoneDimensions,
  EDGE_THRESHOLD as BBUI_EDGE_THRESHOLD,
  CORNER_SIZE as BBUI_CORNER_SIZE,
  type SnapZone as BBUISnapZone,
} from '@backbay/bb-ui/desktop';

// ═══════════════════════════════════════════════════════════════════════════
// Re-export constants
// ═══════════════════════════════════════════════════════════════════════════

/** Pixels from edge for left/right/top snap detection */
export const EDGE_THRESHOLD = BBUI_EDGE_THRESHOLD;

/** Corner zone size in pixels */
export const CORNER_SIZE = BBUI_CORNER_SIZE;

// ═══════════════════════════════════════════════════════════════════════════
// Adapter store interface (matches Backbay's original interface)
// ═══════════════════════════════════════════════════════════════════════════

interface SnapZoneStore {
  // Currently active snap zone preview
  activeZone: TilePosition | 'maximize' | null;
  // Window ID being dragged
  draggingWindowId: string | null;

  // Actions
  setActiveZone: (zone: TilePosition | 'maximize' | null) => void;
  setDraggingWindow: (id: string | null) => void;
  detectSnapZone: (cursorX: number, cursorY: number) => TilePosition | 'maximize' | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Create the Zustand store adapter
// This wraps bb-ui's store and provides Backbay's API
// ═══════════════════════════════════════════════════════════════════════════

export const useSnapZoneStore = create<SnapZoneStore>()((set, get) => {
  // Subscribe to bb-ui store changes and sync to our adapter store
  useBBUISnapZoneStore.subscribe((bbuiState) => {
    set({
      activeZone: bbuiState.activeZone as TilePosition | 'maximize' | null,
      draggingWindowId: bbuiState.draggingWindowId,
    });
  });

  // Initialize with current bb-ui state
  const initialBBUIState = useBBUISnapZoneStore.getState();

  return {
    activeZone: initialBBUIState.activeZone as TilePosition | 'maximize' | null,
    draggingWindowId: initialBBUIState.draggingWindowId,

    setActiveZone: (zone) => {
      useBBUISnapZoneStore.getState().setActiveZone(zone as BBUISnapZone | null);
    },

    setDraggingWindow: (id) => {
      useBBUISnapZoneStore.getState().setDraggingWindow(id);
    },

    detectSnapZone: (cursorX, cursorY) => {
      return useBBUISnapZoneStore.getState().detectSnapZone(cursorX, cursorY) as TilePosition | 'maximize' | null;
    },
  };
});

// ═══════════════════════════════════════════════════════════════════════════
// Re-export the higher-level snap zones hook
// ═══════════════════════════════════════════════════════════════════════════

export { useSnapZones } from '@backbay/bb-ui/desktop';

// ═══════════════════════════════════════════════════════════════════════════
// Helper to get snap zone dimensions for preview rendering
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get snap zone dimensions for preview rendering.
 * Direct delegation to bb-ui's implementation.
 */
export function getSnapZoneDimensions(zone: TilePosition | 'maximize'): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return bbuiGetSnapZoneDimensions(zone as BBUISnapZone);
}
