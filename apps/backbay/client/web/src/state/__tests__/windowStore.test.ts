import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useWindowStore } from '../windowStore';
import { useWorkspaceStore } from '../workspaceStore';

// Mock window dimensions for consistent testing
const mockWindowDimensions = () => {
  Object.defineProperty(globalThis, 'innerWidth', { value: 1920, writable: true });
  Object.defineProperty(globalThis, 'innerHeight', { value: 1080, writable: true });
};

describe('windowStore', () => {
  beforeEach(() => {
    // Reset stores to initial state before each test
    useWindowStore.setState({
      windows: new Map(),
      groups: new Map(),
      focusedWindowId: null,
      nextZIndex: 1,
    });
    useWorkspaceStore.setState({
      workspaces: [
        { id: 'ws-1', name: 'Primary', index: 0 },
        { id: 'ws-2', name: 'Secondary', index: 1 },
      ],
      activeWorkspaceId: 'ws-1',
      transition: null,
    });
    mockWindowDimensions();
  });

  // ===========================================================================
  // Window Creation
  // ===========================================================================
  describe('openWindow', () => {
    it('should create a new window with default node sizing', () => {
      const { openWindow, windows, focusedWindowId } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal', {
        width: 720,
        height: 480,
        windowType: 'node',
      });

      const state = useWindowStore.getState();
      expect(state.windows.size).toBe(1);
      expect(state.focusedWindowId).toBe('win-1');

      const window = state.windows.get('win-1');
      expect(window).toBeDefined();
      expect(window?.appId).toBe('terminal');
      expect(window?.title).toBe('Terminal');
      expect(window?.windowType).toBe('node');
      expect(window?.isMinimized).toBe(false);
      expect(window?.isMaximized).toBe(false);
    });

    it('should create cluster windows with near full-screen sizing', () => {
      const { openWindow } = useWindowStore.getState();

      openWindow('cluster-1', 'baia', 'Baia', {
        windowType: 'cluster',
      });

      const state = useWindowStore.getState();
      const window = state.windows.get('cluster-1');

      expect(window?.windowType).toBe('cluster');
      // Cluster should be viewport - 96px padding (48px each side)
      expect(window?.x).toBe(48);
      expect(window?.y).toBe(48);
      expect(window?.width).toBe(1920 - 96);
      expect(window?.height).toBe(1080 - 48 - 96); // minus taskbar
    });

    it('should focus existing window instead of creating duplicate', () => {
      const { openWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');
      openWindow('win-1', 'terminal', 'Terminal'); // Try to open again

      const state = useWindowStore.getState();
      expect(state.windows.size).toBe(2); // Still only 2 windows
      expect(state.focusedWindowId).toBe('win-1'); // Focused existing
    });

    it('should assign new windows to active workspace', () => {
      const { openWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');
      expect(window?.workspaceId).toBe('ws-1');
    });
  });

  // ===========================================================================
  // Window Focus
  // ===========================================================================
  describe('focusWindow', () => {
    it('should update focusedWindowId and increment zIndex', () => {
      const { openWindow, focusWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');

      // win-2 is focused after opening
      expect(useWindowStore.getState().focusedWindowId).toBe('win-2');

      focusWindow('win-1');

      const state = useWindowStore.getState();
      expect(state.focusedWindowId).toBe('win-1');

      const win1 = state.windows.get('win-1');
      const win2 = state.windows.get('win-2');
      expect(win1!.zIndex).toBeGreaterThan(win2!.zIndex);
    });

    it('should restore minimized window when focused', () => {
      const { openWindow, minimizeWindow, focusWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      minimizeWindow('win-1');

      expect(useWindowStore.getState().windows.get('win-1')?.isMinimized).toBe(true);

      focusWindow('win-1');

      expect(useWindowStore.getState().windows.get('win-1')?.isMinimized).toBe(false);
    });
  });

  // ===========================================================================
  // Minimize / Maximize / Restore
  // ===========================================================================
  describe('minimizeWindow', () => {
    it('should minimize a window and focus next topmost', () => {
      const { openWindow, minimizeWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');

      minimizeWindow('win-2');

      const state = useWindowStore.getState();
      expect(state.windows.get('win-2')?.isMinimized).toBe(true);
      expect(state.focusedWindowId).toBe('win-1');
    });

    it('should set focusedWindowId to null when all windows minimized', () => {
      const { openWindow, minimizeWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      minimizeWindow('win-1');

      const state = useWindowStore.getState();
      expect(state.focusedWindowId).toBe(null);
    });
  });

  describe('maximizeWindow', () => {
    it('should maximize window to full screen and store preMaximize', () => {
      const { openWindow, maximizeWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal', {
        x: 100,
        y: 100,
        width: 720,
        height: 480,
      });

      maximizeWindow('win-1');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.isMaximized).toBe(true);
      expect(window?.x).toBe(0);
      expect(window?.y).toBe(0);
      expect(window?.width).toBe(1920);
      expect(window?.height).toBe(1080 - 48); // minus taskbar

      // Pre-maximize position should be stored
      expect(window?.preMaximize).toEqual({
        x: expect.any(Number),
        y: expect.any(Number),
        width: 720,
        height: 480,
      });
    });
  });

  describe('restoreWindow', () => {
    it('should restore maximized window to preMaximize position', () => {
      const { openWindow, maximizeWindow, restoreWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal', {
        width: 720,
        height: 480,
        windowType: 'node',
      });

      const beforeMax = useWindowStore.getState().windows.get('win-1');
      const originalX = beforeMax!.x;
      const originalY = beforeMax!.y;

      maximizeWindow('win-1');
      restoreWindow('win-1');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.isMaximized).toBe(false);
      expect(window?.width).toBe(720);
      expect(window?.height).toBe(480);
      expect(window?.preMaximize).toBeUndefined();
    });

    it('should unminimize a minimized window', () => {
      const { openWindow, minimizeWindow, restoreWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      minimizeWindow('win-1');
      restoreWindow('win-1');

      const state = useWindowStore.getState();
      expect(state.windows.get('win-1')?.isMinimized).toBe(false);
      expect(state.focusedWindowId).toBe('win-1');
    });
  });

  // ===========================================================================
  // Hyprland-style Tiling
  // ===========================================================================
  describe('tileWindow', () => {
    it('should tile window left (50% width)', () => {
      const { openWindow, tileWindowLeft } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      tileWindowLeft('win-1');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.isTiled).toBe('left');
      expect(window?.x).toBe(0);
      expect(window?.y).toBe(0);
      expect(window?.width).toBe(1920 / 2);
      expect(window?.height).toBe(1080 - 48);
      expect(window?.preTile).toBeDefined();
    });

    it('should tile window right (50% width)', () => {
      const { openWindow, tileWindowRight } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      tileWindowRight('win-1');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.isTiled).toBe('right');
      expect(window?.x).toBe(1920 / 2);
      expect(window?.y).toBe(0);
      expect(window?.width).toBe(1920 / 2);
    });

    it('should tile window to quarter positions', () => {
      const { openWindow, tileWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      tileWindow('win-1', 'top-left');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.isTiled).toBe('top-left');
      expect(window?.x).toBe(0);
      expect(window?.y).toBe(0);
      expect(window?.width).toBe(1920 / 2);
      expect(window?.height).toBe((1080 - 48) / 2);
    });
  });

  describe('untileWindow', () => {
    it('should restore window to preTile position', () => {
      const { openWindow, tileWindowLeft, untileWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal', {
        width: 720,
        height: 480,
        windowType: 'node',
      });

      const beforeTile = useWindowStore.getState().windows.get('win-1');
      const originalWidth = beforeTile!.width;
      const originalHeight = beforeTile!.height;

      tileWindowLeft('win-1');
      untileWindow('win-1');

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.isTiled).toBeUndefined();
      expect(window?.width).toBe(originalWidth);
      expect(window?.height).toBe(originalHeight);
      expect(window?.preTile).toBeUndefined();
    });
  });

  // ===========================================================================
  // Window Close
  // ===========================================================================
  describe('closeWindow', () => {
    it('should remove window and focus topmost remaining', () => {
      const { openWindow, closeWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');

      closeWindow('win-2');

      const state = useWindowStore.getState();
      expect(state.windows.size).toBe(1);
      expect(state.windows.has('win-2')).toBe(false);
      expect(state.focusedWindowId).toBe('win-1');
    });

    it('should set focusedWindowId to null when last window closed', () => {
      const { openWindow, closeWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      closeWindow('win-1');

      const state = useWindowStore.getState();
      expect(state.windows.size).toBe(0);
      expect(state.focusedWindowId).toBe(null);
    });
  });

  // ===========================================================================
  // Cycle Focus
  // ===========================================================================
  describe('cycleFocusNext', () => {
    it('should cycle through non-minimized windows', () => {
      const { openWindow, cycleFocusNext } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');
      openWindow('win-3', 'baia', 'Baia');

      // Currently focused on win-3
      expect(useWindowStore.getState().focusedWindowId).toBe('win-3');

      cycleFocusNext();
      // Should cycle based on zIndex
      const state = useWindowStore.getState();
      expect(state.focusedWindowId).not.toBe('win-3');
    });

    it('should skip minimized windows', () => {
      const { openWindow, minimizeWindow, cycleFocusNext, focusWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');
      openWindow('win-3', 'baia', 'Baia');

      minimizeWindow('win-2');
      focusWindow('win-3');

      cycleFocusNext();

      // Should not focus win-2 since it's minimized
      const state = useWindowStore.getState();
      expect(state.focusedWindowId).toBe('win-1');
    });
  });

  // ===========================================================================
  // Tab Grouping
  // ===========================================================================
  describe('createGroup', () => {
    it('should create a tab group from two windows', () => {
      const { openWindow, createGroup } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');

      const groupId = createGroup('win-1', 'win-2');

      expect(groupId).toBeDefined();

      const state = useWindowStore.getState();
      const group = state.groups.get(groupId!);

      expect(group).toBeDefined();
      expect(group?.windowIds).toContain('win-1');
      expect(group?.windowIds).toContain('win-2');
      expect(group?.activeWindowId).toBe('win-1');

      const win1 = state.windows.get('win-1');
      const win2 = state.windows.get('win-2');

      expect(win1?.groupId).toBe(groupId);
      expect(win2?.groupId).toBe(groupId);
      expect(win1?.isGroupActive).toBe(true);
      expect(win2?.isGroupActive).toBe(false);
    });

    it('should not create group with same window', () => {
      const { openWindow, createGroup } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');

      const groupId = createGroup('win-1', 'win-1');

      expect(groupId).toBe(null);
    });
  });

  describe('setActiveTab', () => {
    it('should switch active tab in group', () => {
      const { openWindow, createGroup, setActiveTab } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');

      const groupId = createGroup('win-1', 'win-2')!;

      setActiveTab(groupId, 'win-2');

      const state = useWindowStore.getState();
      const group = state.groups.get(groupId);

      expect(group?.activeWindowId).toBe('win-2');
      expect(state.windows.get('win-1')?.isGroupActive).toBe(false);
      expect(state.windows.get('win-2')?.isGroupActive).toBe(true);
      expect(state.focusedWindowId).toBe('win-2');
    });
  });

  describe('removeFromGroup', () => {
    it('should remove window from group and dissolve if only one remains', () => {
      const { openWindow, createGroup, removeFromGroup } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');

      const groupId = createGroup('win-1', 'win-2')!;

      removeFromGroup('win-1');

      const state = useWindowStore.getState();

      // Group should be dissolved
      expect(state.groups.has(groupId)).toBe(false);

      // Both windows should be ungrouped
      expect(state.windows.get('win-1')?.groupId).toBeUndefined();
      expect(state.windows.get('win-2')?.groupId).toBeUndefined();
    });
  });

  // ===========================================================================
  // Workspace Management
  // ===========================================================================
  describe('moveWindowToWorkspace', () => {
    it('should move window to different workspace', () => {
      const { openWindow, moveWindowToWorkspace } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');

      expect(useWindowStore.getState().windows.get('win-1')?.workspaceId).toBe('ws-1');

      moveWindowToWorkspace('win-1', 'ws-2');

      expect(useWindowStore.getState().windows.get('win-1')?.workspaceId).toBe('ws-2');
    });
  });

  describe('getWindowsByWorkspace', () => {
    it('should return only windows in specified workspace', () => {
      const { openWindow, moveWindowToWorkspace, getWindowsByWorkspace } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      openWindow('win-2', 'musicae', 'Musicae');
      openWindow('win-3', 'baia', 'Baia');

      moveWindowToWorkspace('win-2', 'ws-2');

      const ws1Windows = getWindowsByWorkspace('ws-1');
      const ws2Windows = getWindowsByWorkspace('ws-2');

      expect(ws1Windows.length).toBe(2);
      expect(ws2Windows.length).toBe(1);
      expect(ws2Windows[0].id).toBe('win-2');
    });
  });

  // ===========================================================================
  // Position and Size Updates
  // ===========================================================================
  describe('updateWindowPosition', () => {
    it('should update window position', () => {
      const { openWindow, updateWindowPosition } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      updateWindowPosition('win-1', 200, 300);

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.x).toBe(200);
      expect(window?.y).toBe(300);
    });

    it('should not update position of maximized window', () => {
      const { openWindow, maximizeWindow, updateWindowPosition } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      maximizeWindow('win-1');

      const beforeUpdate = useWindowStore.getState().windows.get('win-1');
      updateWindowPosition('win-1', 200, 300);

      const afterUpdate = useWindowStore.getState().windows.get('win-1');

      expect(afterUpdate?.x).toBe(beforeUpdate?.x);
      expect(afterUpdate?.y).toBe(beforeUpdate?.y);
    });
  });

  describe('updateWindowSize', () => {
    it('should update window size', () => {
      const { openWindow, updateWindowSize } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');
      updateWindowSize('win-1', 800, 600);

      const state = useWindowStore.getState();
      const window = state.windows.get('win-1');

      expect(window?.width).toBe(800);
      expect(window?.height).toBe(600);
    });
  });

  // ===========================================================================
  // Selector Hooks
  // ===========================================================================
  describe('getWindow', () => {
    it('should return window by id', () => {
      const { openWindow, getWindow } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal');

      const window = getWindow('win-1');
      expect(window).toBeDefined();
      expect(window?.id).toBe('win-1');
    });

    it('should return undefined for non-existent window', () => {
      const { getWindow } = useWindowStore.getState();

      const window = getWindow('non-existent');
      expect(window).toBeUndefined();
    });
  });

  describe('getWindowsByApp', () => {
    it('should return all windows for an app', () => {
      const { openWindow, getWindowsByApp } = useWindowStore.getState();

      openWindow('win-1', 'terminal', 'Terminal 1');
      openWindow('win-2', 'terminal', 'Terminal 2');
      openWindow('win-3', 'musicae', 'Musicae');

      const terminalWindows = getWindowsByApp('terminal');
      expect(terminalWindows.length).toBe(2);
      expect(terminalWindows.every((w) => w.appId === 'terminal')).toBe(true);
    });
  });
});
