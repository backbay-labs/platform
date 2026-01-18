import { create } from 'zustand';
import type { TilePosition } from './windowStore';

// Snap zone detection constants
export const EDGE_THRESHOLD = 20; // pixels from edge for left/right/top snap
export const CORNER_SIZE = 60; // corner zone size in pixels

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

export const useSnapZoneStore = create<SnapZoneStore>((set, get) => ({
  activeZone: null,
  draggingWindowId: null,

  setActiveZone: (zone) => set({ activeZone: zone }),

  setDraggingWindow: (id) => set({ draggingWindowId: id, activeZone: id ? get().activeZone : null }),

  detectSnapZone: (cursorX, cursorY) => {
    const screenWidth = typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;
    const screenHeight = typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight : 1080;
    const taskbarHeight = 48;
    const usableHeight = screenHeight - taskbarHeight;

    // Check corners first (they take priority)
    const isNearLeft = cursorX <= CORNER_SIZE;
    const isNearRight = cursorX >= screenWidth - CORNER_SIZE;
    const isNearTop = cursorY <= CORNER_SIZE;
    const isNearBottom = cursorY >= usableHeight - CORNER_SIZE && cursorY < usableHeight;

    // Corner detection (60x60 zones)
    if (isNearLeft && isNearTop) return 'top-left';
    if (isNearRight && isNearTop) return 'top-right';
    if (isNearLeft && isNearBottom) return 'bottom-left';
    if (isNearRight && isNearBottom) return 'bottom-right';

    // Edge detection (20px threshold)
    if (cursorX <= EDGE_THRESHOLD) return 'left';
    if (cursorX >= screenWidth - EDGE_THRESHOLD) return 'right';
    if (cursorY <= EDGE_THRESHOLD) return 'maximize';

    return null;
  },
}));

// Helper to get snap zone dimensions for preview rendering
export function getSnapZoneDimensions(zone: TilePosition | 'maximize'): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const screenWidth = typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;
  const screenHeight = typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight : 1080;
  const taskbarHeight = 48;
  const usableHeight = screenHeight - taskbarHeight;
  const halfWidth = screenWidth / 2;
  const halfHeight = usableHeight / 2;

  switch (zone) {
    case 'maximize':
      return { x: 0, y: 0, width: screenWidth, height: usableHeight };
    case 'left':
      return { x: 0, y: 0, width: halfWidth, height: usableHeight };
    case 'right':
      return { x: halfWidth, y: 0, width: halfWidth, height: usableHeight };
    case 'top-left':
      return { x: 0, y: 0, width: halfWidth, height: halfHeight };
    case 'top-right':
      return { x: halfWidth, y: 0, width: halfWidth, height: halfHeight };
    case 'bottom-left':
      return { x: 0, y: halfHeight, width: halfWidth, height: halfHeight };
    case 'bottom-right':
      return { x: halfWidth, y: halfHeight, width: halfWidth, height: halfHeight };
  }
}
