import { describe, it, expect, beforeEach } from 'vitest';
import { useSnapZoneStore, getSnapZoneDimensions, EDGE_THRESHOLD, CORNER_SIZE } from '../snapZoneStore';

// Mock window dimensions for consistent testing
const SCREEN_WIDTH = 1920;
const SCREEN_HEIGHT = 1080;
const TASKBAR_HEIGHT = 48;
const USABLE_HEIGHT = SCREEN_HEIGHT - TASKBAR_HEIGHT;

const mockWindowDimensions = () => {
  Object.defineProperty(globalThis, 'innerWidth', { value: SCREEN_WIDTH, writable: true });
  Object.defineProperty(globalThis, 'innerHeight', { value: SCREEN_HEIGHT, writable: true });
};

describe('snapZoneStore', () => {
  beforeEach(() => {
    // Reset store to initial state
    useSnapZoneStore.setState({
      activeZone: null,
      draggingWindowId: null,
    });
    mockWindowDimensions();
  });

  // ===========================================================================
  // Edge Detection - Left Edge
  // ===========================================================================
  describe('detectSnapZone - left edge', () => {
    it('should detect left snap zone when cursor is within threshold of left edge', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      // At the very left edge (outside corners)
      expect(detectSnapZone(0, 500)).toBe('left');
      expect(detectSnapZone(5, 500)).toBe('left');
      expect(detectSnapZone(EDGE_THRESHOLD - 1, 500)).toBe('left');
    });

    it('should not detect left zone when cursor is beyond threshold', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(EDGE_THRESHOLD + 1, 500)).toBe(null);
      expect(detectSnapZone(100, 500)).toBe(null);
    });
  });

  // ===========================================================================
  // Edge Detection - Right Edge
  // ===========================================================================
  describe('detectSnapZone - right edge', () => {
    it('should detect right snap zone when cursor is within threshold of right edge', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      // At the very right edge (outside corners)
      expect(detectSnapZone(SCREEN_WIDTH - 1, 500)).toBe('right');
      expect(detectSnapZone(SCREEN_WIDTH - 5, 500)).toBe('right');
      expect(detectSnapZone(SCREEN_WIDTH - EDGE_THRESHOLD + 1, 500)).toBe('right');
    });

    it('should not detect right zone when cursor is before threshold', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(SCREEN_WIDTH - EDGE_THRESHOLD - 10, 500)).toBe(null);
      expect(detectSnapZone(SCREEN_WIDTH - 100, 500)).toBe(null);
    });
  });

  // ===========================================================================
  // Edge Detection - Top Edge (Maximize)
  // ===========================================================================
  describe('detectSnapZone - top edge (maximize)', () => {
    it('should detect maximize zone when cursor is within threshold of top edge', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      // At the very top (outside corners)
      expect(detectSnapZone(500, 0)).toBe('maximize');
      expect(detectSnapZone(500, 5)).toBe('maximize');
      expect(detectSnapZone(500, EDGE_THRESHOLD - 1)).toBe('maximize');
    });

    it('should not detect maximize zone when cursor is below threshold', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(500, EDGE_THRESHOLD + 1)).toBe(null);
      expect(detectSnapZone(500, 100)).toBe(null);
    });
  });

  // ===========================================================================
  // Corner Detection - Takes Priority Over Edges
  // ===========================================================================
  describe('detectSnapZone - corners (priority over edges)', () => {
    it('should detect top-left corner', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(0, 0)).toBe('top-left');
      expect(detectSnapZone(10, 10)).toBe('top-left');
      expect(detectSnapZone(CORNER_SIZE - 1, CORNER_SIZE - 1)).toBe('top-left');
    });

    it('should detect top-right corner', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(SCREEN_WIDTH - 1, 0)).toBe('top-right');
      expect(detectSnapZone(SCREEN_WIDTH - 10, 10)).toBe('top-right');
      expect(detectSnapZone(SCREEN_WIDTH - CORNER_SIZE + 1, CORNER_SIZE - 1)).toBe('top-right');
    });

    it('should detect bottom-left corner', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      // Bottom is at usableHeight - CORNER_SIZE to usableHeight
      expect(detectSnapZone(0, USABLE_HEIGHT - 1)).toBe('bottom-left');
      expect(detectSnapZone(10, USABLE_HEIGHT - 10)).toBe('bottom-left');
      expect(detectSnapZone(CORNER_SIZE - 1, USABLE_HEIGHT - CORNER_SIZE + 1)).toBe('bottom-left');
    });

    it('should detect bottom-right corner', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(SCREEN_WIDTH - 1, USABLE_HEIGHT - 1)).toBe('bottom-right');
      expect(detectSnapZone(SCREEN_WIDTH - 10, USABLE_HEIGHT - 10)).toBe('bottom-right');
    });

    it('should prioritize corners over edges', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      // Top-left corner should take priority over both left edge and maximize
      expect(detectSnapZone(5, 5)).toBe('top-left');

      // Top-right corner should take priority over both right edge and maximize
      expect(detectSnapZone(SCREEN_WIDTH - 5, 5)).toBe('top-right');
    });
  });

  // ===========================================================================
  // No Zone Detection
  // ===========================================================================
  describe('detectSnapZone - no zone', () => {
    it('should return null when cursor is in center of screen', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      expect(detectSnapZone(SCREEN_WIDTH / 2, USABLE_HEIGHT / 2)).toBe(null);
      expect(detectSnapZone(500, 500)).toBe(null);
    });

    it('should return null below taskbar area', () => {
      const { detectSnapZone } = useSnapZoneStore.getState();

      // Cursor in taskbar area should not trigger snap
      expect(detectSnapZone(100, SCREEN_HEIGHT - 10)).toBe(null);
    });
  });

  // ===========================================================================
  // State Management
  // ===========================================================================
  describe('state management', () => {
    it('should set active zone', () => {
      const { setActiveZone } = useSnapZoneStore.getState();

      setActiveZone('left');
      expect(useSnapZoneStore.getState().activeZone).toBe('left');

      setActiveZone('maximize');
      expect(useSnapZoneStore.getState().activeZone).toBe('maximize');

      setActiveZone(null);
      expect(useSnapZoneStore.getState().activeZone).toBe(null);
    });

    it('should set dragging window and preserve active zone', () => {
      const { setDraggingWindow, setActiveZone } = useSnapZoneStore.getState();

      setActiveZone('left');
      setDraggingWindow('win-1');

      const state = useSnapZoneStore.getState();
      expect(state.draggingWindowId).toBe('win-1');
      expect(state.activeZone).toBe('left'); // Preserved
    });

    it('should clear active zone when dragging window is cleared', () => {
      const { setDraggingWindow, setActiveZone } = useSnapZoneStore.getState();

      setDraggingWindow('win-1');
      setActiveZone('right');

      setDraggingWindow(null);

      const state = useSnapZoneStore.getState();
      expect(state.draggingWindowId).toBe(null);
      expect(state.activeZone).toBe(null); // Cleared
    });
  });

  // ===========================================================================
  // getSnapZoneDimensions Helper
  // ===========================================================================
  describe('getSnapZoneDimensions', () => {
    it('should return full screen dimensions for maximize', () => {
      const dims = getSnapZoneDimensions('maximize');

      expect(dims.x).toBe(0);
      expect(dims.y).toBe(0);
      expect(dims.width).toBe(SCREEN_WIDTH);
      expect(dims.height).toBe(USABLE_HEIGHT);
    });

    it('should return left half for left tile', () => {
      const dims = getSnapZoneDimensions('left');

      expect(dims.x).toBe(0);
      expect(dims.y).toBe(0);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT);
    });

    it('should return right half for right tile', () => {
      const dims = getSnapZoneDimensions('right');

      expect(dims.x).toBe(SCREEN_WIDTH / 2);
      expect(dims.y).toBe(0);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT);
    });

    it('should return top-left quarter for top-left tile', () => {
      const dims = getSnapZoneDimensions('top-left');

      expect(dims.x).toBe(0);
      expect(dims.y).toBe(0);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT / 2);
    });

    it('should return top-right quarter for top-right tile', () => {
      const dims = getSnapZoneDimensions('top-right');

      expect(dims.x).toBe(SCREEN_WIDTH / 2);
      expect(dims.y).toBe(0);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT / 2);
    });

    it('should return bottom-left quarter for bottom-left tile', () => {
      const dims = getSnapZoneDimensions('bottom-left');

      expect(dims.x).toBe(0);
      expect(dims.y).toBe(USABLE_HEIGHT / 2);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT / 2);
    });

    it('should return bottom-right quarter for bottom-right tile', () => {
      const dims = getSnapZoneDimensions('bottom-right');

      expect(dims.x).toBe(SCREEN_WIDTH / 2);
      expect(dims.y).toBe(USABLE_HEIGHT / 2);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT / 2);
    });
  });

  // ===========================================================================
  // Integration: Snap Zone Detection During Window Drag
  // ===========================================================================
  describe('snap zone workflow integration', () => {
    it('should simulate complete snap-to-left workflow', () => {
      const { detectSnapZone, setActiveZone, setDraggingWindow } = useSnapZoneStore.getState();

      // 1. Start dragging window
      setDraggingWindow('win-1');
      expect(useSnapZoneStore.getState().draggingWindowId).toBe('win-1');

      // 2. Drag cursor to left edge
      const zone = detectSnapZone(5, 500);
      expect(zone).toBe('left');
      setActiveZone(zone);
      expect(useSnapZoneStore.getState().activeZone).toBe('left');

      // 3. At this point, SnapZonePreview would render with left dimensions
      const dims = getSnapZoneDimensions('left');
      expect(dims.width).toBe(SCREEN_WIDTH / 2);

      // 4. Release drag (window would be tiled by Window component)
      setDraggingWindow(null);
      expect(useSnapZoneStore.getState().draggingWindowId).toBe(null);
      expect(useSnapZoneStore.getState().activeZone).toBe(null);
    });

    it('should simulate complete maximize workflow', () => {
      const { detectSnapZone, setActiveZone, setDraggingWindow } = useSnapZoneStore.getState();

      // 1. Start dragging
      setDraggingWindow('win-1');

      // 2. Drag to top edge (avoiding corners)
      const zone = detectSnapZone(SCREEN_WIDTH / 2, 5);
      expect(zone).toBe('maximize');
      setActiveZone(zone);

      // 3. Preview dimensions should be full screen
      const dims = getSnapZoneDimensions('maximize');
      expect(dims.width).toBe(SCREEN_WIDTH);
      expect(dims.height).toBe(USABLE_HEIGHT);

      // 4. Release
      setDraggingWindow(null);
    });

    it('should simulate corner snap workflow', () => {
      const { detectSnapZone, setActiveZone, setDraggingWindow } = useSnapZoneStore.getState();

      // 1. Start dragging
      setDraggingWindow('win-1');

      // 2. Drag to bottom-right corner
      const zone = detectSnapZone(SCREEN_WIDTH - 10, USABLE_HEIGHT - 10);
      expect(zone).toBe('bottom-right');
      setActiveZone(zone);

      // 3. Preview dimensions should be quarter screen
      const dims = getSnapZoneDimensions('bottom-right');
      expect(dims.x).toBe(SCREEN_WIDTH / 2);
      expect(dims.y).toBe(USABLE_HEIGHT / 2);
      expect(dims.width).toBe(SCREEN_WIDTH / 2);
      expect(dims.height).toBe(USABLE_HEIGHT / 2);
    });

    it('should cancel snap when dragged away from edge', () => {
      const { detectSnapZone, setActiveZone, setDraggingWindow } = useSnapZoneStore.getState();

      setDraggingWindow('win-1');

      // Drag to left edge
      let zone = detectSnapZone(5, 500);
      setActiveZone(zone);
      expect(useSnapZoneStore.getState().activeZone).toBe('left');

      // Drag away from edge
      zone = detectSnapZone(500, 500);
      setActiveZone(zone);
      expect(useSnapZoneStore.getState().activeZone).toBe(null);
    });
  });
});
