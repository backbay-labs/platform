/**
 * Window Store Adapter
 *
 * This module provides backward compatibility with Backbay's existing window
 * store API while delegating to @backbay/bb-ui's hooks internally.
 *
 * The adapter maintains Backbay's API signatures (flat x/y/width/height,
 * focusedWindowId naming, Map-based storage) while using bb-ui's implementation.
 *
 * @backbay/bb-ui uses:
 * - position: { x, y } and size: { width, height }
 * - focusedId, fullscreenId
 * - Arrays for windows/groups
 *
 * Backbay expects:
 * - Flat x, y, width, height on WindowState
 * - focusedWindowId, fullscreenWindowId
 * - Map<WindowId, WindowState> for windows
 * - Additional fields: appId, windowType, workspaceId
 *
 * NOTE: This adapter provides both:
 * - `useWindowStore()` - React hook for use in components
 * - `useWindowStore.getState()` - Direct state access for use outside React (matches Zustand API)
 */

import { create } from 'zustand';
import { useShallow } from 'zustand/shallow';
import type { WindowType } from './processRegistry';
import { useWorkspaceStore } from './workspaceStore';
import {
  useWindowManagerStore as useBBUIWindowManagerStore,
  useWindow as useBBUIWindow,
  useWindowIds as useBBUIWindowIds,
  useIsWindowFocused as useBBUIIsWindowFocused,
  useIsWindowFullscreen as useBBUIIsWindowFullscreen,
  useIsFullscreenActive as useBBUIIsFullscreenActive,
  useWindowGroup as useBBUIWindowGroup,
  type WindowId as BBUIWindowId,
  type WindowState as BBUIWindowState,
  type WindowGroup as BBUIWindowGroup,
  type TilePosition as BBUITilePosition,
} from '@backbay/bb-ui/desktop';

// ═══════════════════════════════════════════════════════════════════════════
// Re-export types with Backbay's naming
// ═══════════════════════════════════════════════════════════════════════════

export type WindowId = BBUIWindowId;
export type TilePosition = BBUITilePosition;

/**
 * Extended WindowState for Backbay that includes app-specific fields.
 * bb-ui's WindowState uses position/size objects; Backbay uses flat x/y/width/height.
 */
export interface WindowState {
  id: WindowId;
  title: string;
  appId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
  isMinimized: boolean;
  isMaximized: boolean;
  isFullscreen: boolean;
  zIndex: number;
  // Hyprland-style window behavior
  windowType: WindowType;
  // Store pre-maximize position for restore
  preMaximize?: { x: number; y: number; width: number; height: number };
  // Store pre-fullscreen position for restore
  preFullscreen?: { x: number; y: number; width: number; height: number };
  // Hyprland-style tile state
  isTiled?: TilePosition;
  // Store pre-tile position for restore
  preTile?: { x: number; y: number; width: number; height: number };
  // Animation state for minimize/restore transitions
  minimizeAnimationState?: 'minimizing' | 'restoring' | null;
  // Tab grouping state
  groupId?: string;
  isGroupActive?: boolean;
  // Virtual workspace assignment
  workspaceId: string;
}

export type { BBUIWindowGroup as WindowGroup };

// ═══════════════════════════════════════════════════════════════════════════
// Extended window state storage for Backbay-specific fields
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Store for Backbay-specific window metadata that bb-ui doesn't track.
 * This includes: appId, windowType, workspaceId
 */
interface BackbayWindowMeta {
  appId: string;
  windowType: WindowType;
  workspaceId: string;
}

const backbayWindowMeta = new Map<WindowId, BackbayWindowMeta>();

// ═══════════════════════════════════════════════════════════════════════════
// Helper to convert bb-ui WindowState to Backbay WindowState
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Convert bb-ui WindowState to Backbay's extended WindowState format.
 *
 * @param bbuiWindow - The bb-ui window state
 * @param fallbackWorkspaceId - Fallback workspace ID (passed to avoid imperative getState() during render)
 *
 * NOTE: isTiled maps to bb-ui's tilePosition - this naming difference is intentional
 * for backward compatibility with existing Backbay code.
 */
function toBBWindowState(bbuiWindow: BBUIWindowState, fallbackWorkspaceId: string): WindowState {
  const meta = backbayWindowMeta.get(bbuiWindow.id);
  return {
    id: bbuiWindow.id,
    title: bbuiWindow.title,
    appId: meta?.appId ?? 'unknown',
    x: bbuiWindow.position.x,
    y: bbuiWindow.position.y,
    width: bbuiWindow.size.width,
    height: bbuiWindow.size.height,
    minWidth: bbuiWindow.minSize?.width,
    minHeight: bbuiWindow.minSize?.height,
    isMinimized: bbuiWindow.isMinimized,
    isMaximized: bbuiWindow.isMaximized,
    isFullscreen: bbuiWindow.isFullscreen,
    zIndex: bbuiWindow.zIndex,
    windowType: meta?.windowType ?? 'node',
    preMaximize: bbuiWindow.preMaximize,
    preFullscreen: bbuiWindow.preFullscreen,
    // NOTE: isTiled maps to bb-ui's tilePosition for backward compatibility
    isTiled: bbuiWindow.tilePosition,
    preTile: bbuiWindow.preTile,
    groupId: bbuiWindow.groupId,
    isGroupActive: bbuiWindow.isGroupActive,
    workspaceId: meta?.workspaceId ?? fallbackWorkspaceId,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Helper functions
// ═══════════════════════════════════════════════════════════════════════════

function getWindowsMap(): Map<WindowId, WindowState> {
  const bbuiState = useBBUIWindowManagerStore.getState();
  const fallbackWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;
  const windows = new Map<WindowId, WindowState>();
  for (const [id, bbuiWindow] of bbuiState.windows) {
    windows.set(id, toBBWindowState(bbuiWindow, fallbackWorkspaceId));
  }
  return windows;
}

function getGroupsMap(): Map<string, BBUIWindowGroup> {
  const bbuiState = useBBUIWindowManagerStore.getState();
  return bbuiState.groups;
}

// ═══════════════════════════════════════════════════════════════════════════
// Adapter store interface (matches Backbay's original interface)
// ═══════════════════════════════════════════════════════════════════════════

interface WindowStore {
  windows: Map<WindowId, WindowState>;
  groups: Map<string, BBUIWindowGroup>;
  focusedWindowId: WindowId | null;
  fullscreenWindowId: WindowId | null;
  nextZIndex: number;

  // Actions
  openWindow: (
    id: WindowId,
    appId: string,
    title: string,
    options?: Partial<Omit<WindowState, 'id' | 'title' | 'appId'>>
  ) => void;
  closeWindow: (id: WindowId) => void;
  focusWindow: (id: WindowId) => void;
  minimizeWindow: (id: WindowId) => void;
  maximizeWindow: (id: WindowId) => void;
  restoreWindow: (id: WindowId) => void;
  updateWindowPosition: (id: WindowId, x: number, y: number) => void;
  updateWindowSize: (id: WindowId, width: number, height: number) => void;
  tileWindow: (id: WindowId, position: TilePosition) => void;
  tileWindowLeft: (id: WindowId) => void;
  tileWindowRight: (id: WindowId) => void;
  untileWindow: (id: WindowId) => void;
  cycleFocusNext: () => void;
  getWindow: (id: WindowId) => WindowState | undefined;
  getWindowsByApp: (appId: string) => WindowState[];
  moveWindowToWorkspace: (windowId: WindowId, workspaceId: string) => void;
  getWindowsByWorkspace: (workspaceId: string) => WindowState[];
  fullscreenWindow: (id: WindowId) => void;
  exitFullscreen: () => void;
  createGroup: (windowId1: WindowId, windowId2: WindowId) => string | null;
  addToGroup: (groupId: string, windowId: WindowId) => void;
  removeFromGroup: (windowId: WindowId) => void;
  setActiveTab: (groupId: string, windowId: WindowId) => void;
  getGroup: (groupId: string) => BBUIWindowGroup | undefined;
  getWindowGroup: (windowId: WindowId) => BBUIWindowGroup | undefined;
}

// ═══════════════════════════════════════════════════════════════════════════
// Create the Zustand store adapter
// This wraps bb-ui's store and provides Backbay's API
// ═══════════════════════════════════════════════════════════════════════════

// Helper to get current workspace ID safely (for use outside React components)
function getCurrentWorkspaceId(): string {
  return useWorkspaceStore.getState().activeWorkspaceId;
}

// Helper to convert bb-ui state to adapter state format
function convertBBUIState(bbuiState: ReturnType<typeof useBBUIWindowManagerStore.getState>) {
  const fallbackWorkspaceId = getCurrentWorkspaceId();
  const windows = new Map<WindowId, WindowState>();
  for (const [id, bbuiWindow] of bbuiState.windows) {
    windows.set(id, toBBWindowState(bbuiWindow, fallbackWorkspaceId));
  }
  return {
    windows,
    groups: bbuiState.groups,
    focusedWindowId: bbuiState.focusedId,
    fullscreenWindowId: bbuiState.fullscreenId,
    nextZIndex: bbuiState.nextZIndex,
  };
}

// Initialize with current bb-ui state BEFORE creating store (fixes race condition)
const initialBBUIState = useBBUIWindowManagerStore.getState();
const initialAdapterState = convertBBUIState(initialBBUIState);

export const useWindowStore = create<WindowStore>()((set, get) => {
  // Subscribe to bb-ui store changes and sync to our adapter store
  // This subscription is set up once when the store is created
  useBBUIWindowManagerStore.subscribe((bbuiState) => {
    set(convertBBUIState(bbuiState));
  });

  return {
    windows: initialAdapterState.windows,
    groups: initialAdapterState.groups,
    focusedWindowId: initialAdapterState.focusedWindowId,
    fullscreenWindowId: initialAdapterState.fullscreenWindowId,
    nextZIndex: initialAdapterState.nextZIndex,

    openWindow: (id, appId, title, options = {}) => {
      // Store Backbay-specific metadata
      const activeWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;
      backbayWindowMeta.set(id, {
        appId,
        windowType: options.windowType ?? 'node',
        workspaceId: options.workspaceId ?? activeWorkspaceId,
      });

      // Check if window already exists, just focus it
      const bbuiState = useBBUIWindowManagerStore.getState();
      if (bbuiState.windows.has(id)) {
        bbuiState._focus(id);
        return;
      }

      // Calculate position and size based on window type
      const windowType = options.windowType ?? 'node';
      const isCluster = windowType === 'cluster';

      let position: { x: number; y: number } | undefined;
      let size: { width: number; height: number };

      if (isCluster) {
        // Cluster windows get near full-screen centered positioning
        const CLUSTER_PADDING = 48;
        const TASKBAR_HEIGHT = 48;
        const screenWidth = typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;
        const screenHeight = typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight : 1080;
        position = { x: CLUSTER_PADDING, y: CLUSTER_PADDING };
        size = {
          width: screenWidth - CLUSTER_PADDING * 2,
          height: screenHeight - TASKBAR_HEIGHT - CLUSTER_PADDING * 2,
        };
      } else {
        position = options.x !== undefined && options.y !== undefined
          ? { x: options.x, y: options.y }
          : undefined;
        size = {
          width: options.width ?? 640,
          height: options.height ?? 480,
        };
      }

      // Open via bb-ui store directly
      useBBUIWindowManagerStore.setState((state) => {
        const newWindows = new Map(state.windows);

        // Check if already exists
        if (newWindows.has(id)) {
          return state;
        }

        const finalPosition = position ?? {
          x: Math.max(60, ((typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920) - size.width) / 2 + (newWindows.size % 8) * 32),
          y: Math.max(60, ((typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight - 48 : 1032) - size.height) / 2 + (newWindows.size % 8) * 32),
        };

        const newWindow: BBUIWindowState = {
          id,
          title,
          icon: undefined,
          position: finalPosition,
          size,
          minSize: options.minWidth || options.minHeight
            ? { width: options.minWidth ?? 320, height: options.minHeight ?? 240 }
            : { width: 320, height: 240 },
          isMinimized: options.isMinimized ?? false,
          isMaximized: options.isMaximized ?? false,
          isFullscreen: options.isFullscreen ?? false,
          isFocused: true,
          zIndex: state.nextZIndex,
        };

        newWindows.set(id, newWindow);

        // Unfocus previous window
        if (state.focusedId && state.focusedId !== id) {
          const prev = newWindows.get(state.focusedId);
          if (prev) {
            newWindows.set(state.focusedId, { ...prev, isFocused: false });
          }
        }

        return {
          windows: newWindows,
          focusedId: id,
          nextZIndex: state.nextZIndex + 1,
        };
      });
    },

    closeWindow: (id) => {
      backbayWindowMeta.delete(id);
      useBBUIWindowManagerStore.getState()._close(id);
    },

    focusWindow: (id) => {
      useBBUIWindowManagerStore.getState()._focus(id);
    },

    minimizeWindow: (id) => {
      useBBUIWindowManagerStore.getState()._minimize(id);
    },

    maximizeWindow: (id) => {
      useBBUIWindowManagerStore.getState()._maximize(id);
    },

    restoreWindow: (id) => {
      useBBUIWindowManagerStore.getState()._restore(id);
    },

    updateWindowPosition: (id, x, y) => {
      useBBUIWindowManagerStore.getState()._move(id, { x, y });
    },

    updateWindowSize: (id, width, height) => {
      useBBUIWindowManagerStore.getState()._resize(id, { width, height });
    },

    tileWindow: (id, position) => {
      useBBUIWindowManagerStore.getState()._tile(id, position);
    },

    tileWindowLeft: (id) => {
      useBBUIWindowManagerStore.getState()._tile(id, 'left');
    },

    tileWindowRight: (id) => {
      useBBUIWindowManagerStore.getState()._tile(id, 'right');
    },

    untileWindow: (id) => {
      useBBUIWindowManagerStore.getState()._untile(id);
    },

    cycleFocusNext: () => {
      useBBUIWindowManagerStore.getState()._cycleFocusNext();
    },

    getWindow: (id) => {
      const bbuiWindow = useBBUIWindowManagerStore.getState().windows.get(id);
      return bbuiWindow ? toBBWindowState(bbuiWindow, getCurrentWorkspaceId()) : undefined;
    },

    getWindowsByApp: (appId) => {
      const results: WindowState[] = [];
      const windows = getWindowsMap();
      for (const window of windows.values()) {
        if (window.appId === appId) {
          results.push(window);
        }
      }
      return results;
    },

    moveWindowToWorkspace: (windowId, workspaceId) => {
      const meta = backbayWindowMeta.get(windowId);
      if (meta) {
        backbayWindowMeta.set(windowId, { ...meta, workspaceId });
      }
    },

    getWindowsByWorkspace: (workspaceId) => {
      const results: WindowState[] = [];
      const windows = getWindowsMap();
      for (const window of windows.values()) {
        if (window.workspaceId === workspaceId) {
          results.push(window);
        }
      }
      return results;
    },

    fullscreenWindow: (id) => {
      useBBUIWindowManagerStore.getState()._fullscreen(id);
    },

    exitFullscreen: () => {
      useBBUIWindowManagerStore.getState()._exitFullscreen();
    },

    createGroup: (windowId1, windowId2) => {
      return useBBUIWindowManagerStore.getState()._createGroup(windowId1, windowId2);
    },

    addToGroup: (groupId, windowId) => {
      useBBUIWindowManagerStore.getState()._addToGroup(groupId, windowId);
    },

    removeFromGroup: (windowId) => {
      useBBUIWindowManagerStore.getState()._removeFromGroup(windowId);
    },

    setActiveTab: (groupId, windowId) => {
      useBBUIWindowManagerStore.getState()._setActiveTab(groupId, windowId);
    },

    getGroup: (groupId) => {
      return useBBUIWindowManagerStore.getState().groups.get(groupId);
    },

    getWindowGroup: (windowId) => {
      const bbuiState = useBBUIWindowManagerStore.getState();
      const window = bbuiState.windows.get(windowId);
      return window?.groupId ? bbuiState.groups.get(window.groupId) : undefined;
    },
  };
});

// ═══════════════════════════════════════════════════════════════════════════
// Re-export optimized selector hooks with Backbay API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get array of window IDs - only re-renders when IDs change.
 */
export function useWindowIds(): WindowId[] {
  return useBBUIWindowIds();
}

/**
 * Get a single window by ID - only re-renders when that specific window changes.
 */
export function useWindow(id: WindowId): WindowState | undefined {
  const bbuiWindow = useBBUIWindow(id);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  if (!bbuiWindow) return undefined;
  return toBBWindowState(bbuiWindow, activeWorkspaceId);
}

/**
 * Get window position only - for components that only care about position.
 */
export function useWindowPosition(id: WindowId): { x: number; y: number } | undefined {
  const bbuiWindow = useBBUIWindow(id);
  return bbuiWindow ? bbuiWindow.position : undefined;
}

/**
 * Get window dimensions only - for components that only care about size.
 */
export function useWindowDimensions(id: WindowId): { width: number; height: number } | undefined {
  const bbuiWindow = useBBUIWindow(id);
  return bbuiWindow ? bbuiWindow.size : undefined;
}

/**
 * Get window visibility state - minimized status and zIndex.
 */
export function useWindowVisibility(id: WindowId): { isMinimized: boolean; zIndex: number } | undefined {
  const bbuiWindow = useBBUIWindow(id);
  return bbuiWindow ? { isMinimized: bbuiWindow.isMinimized, zIndex: bbuiWindow.zIndex } : undefined;
}

/**
 * Check if a specific window is focused.
 */
export function useIsWindowFocused(id: WindowId): boolean {
  return useBBUIIsWindowFocused(id);
}

/**
 * Check if any window is in fullscreen mode.
 */
export function useIsFullscreenActive(): boolean {
  return useBBUIIsFullscreenActive();
}

/**
 * Get the ID of the fullscreen window (if any).
 */
export function useFullscreenWindowId(): WindowId | null {
  return useBBUIWindowManagerStore((state) => state.fullscreenId);
}

/**
 * Check if a specific window is in fullscreen mode.
 */
export function useIsWindowFullscreen(id: WindowId): boolean {
  return useBBUIIsWindowFullscreen(id);
}

/**
 * Get all window actions in one selector - memoized reference.
 */
export function useWindowActions() {
  return useWindowStore(
    useShallow((state) => ({
      openWindow: state.openWindow,
      closeWindow: state.closeWindow,
      focusWindow: state.focusWindow,
      minimizeWindow: state.minimizeWindow,
      maximizeWindow: state.maximizeWindow,
      restoreWindow: state.restoreWindow,
      updateWindowPosition: state.updateWindowPosition,
      updateWindowSize: state.updateWindowSize,
      tileWindow: state.tileWindow,
      untileWindow: state.untileWindow,
      fullscreenWindow: state.fullscreenWindow,
      exitFullscreen: state.exitFullscreen,
    }))
  );
}

/**
 * Get a window group by ID.
 */
export function useWindowGroup(groupId: string | undefined): BBUIWindowGroup | undefined {
  return useBBUIWindowGroup(groupId);
}

/**
 * Get all group actions in one selector - memoized reference.
 */
export function useGroupActions() {
  return useWindowStore(
    useShallow((state) => ({
      createGroup: state.createGroup,
      addToGroup: state.addToGroup,
      removeFromGroup: state.removeFromGroup,
      setActiveTab: state.setActiveTab,
      getGroup: state.getGroup,
      getWindowGroup: state.getWindowGroup,
    }))
  );
}
