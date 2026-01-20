import { create } from 'zustand';
import { useShallow } from 'zustand/shallow';
import type { WindowType } from './processRegistry';
import { useWorkspaceStore } from './workspaceStore';

export type WindowId = string;

// Hyprland-style tile positions
export type TilePosition = 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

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
  isFullscreen: boolean;   // True fullscreen mode (hides taskbar, uses browser Fullscreen API)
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
  groupId?: string;        // ID of group this window belongs to
  isGroupActive?: boolean; // Is this the active tab in its group?
  // Virtual workspace assignment
  workspaceId: string;     // Which workspace this window belongs to
}

// Tab group for holding multiple windows
export interface WindowGroup {
  id: string;
  windowIds: string[];     // Windows in this group (order = tab order)
  activeWindowId: string;  // Currently visible window
}

// Calculate cluster window dimensions (near full-screen with padding)
const CLUSTER_PADDING = 48; // Padding from edges
const TASKBAR_HEIGHT = 48;

function getClusterDimensions() {
  if (typeof globalThis.innerWidth === 'undefined') {
    return { width: 1600, height: 900, x: CLUSTER_PADDING, y: CLUSTER_PADDING };
  }
  const width = globalThis.innerWidth - CLUSTER_PADDING * 2;
  const height = globalThis.innerHeight - TASKBAR_HEIGHT - CLUSTER_PADDING * 2;
  const x = CLUSTER_PADDING;
  const y = CLUSTER_PADDING;
  return { width, height, x, y };
}

// Calculate tile dimensions based on position
function getTileDimensions(position: TilePosition) {
  const screenWidth = typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;
  const screenHeight = typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight - TASKBAR_HEIGHT : 1080 - TASKBAR_HEIGHT;
  const halfWidth = screenWidth / 2;
  const halfHeight = screenHeight / 2;

  switch (position) {
    case 'left':
      return { x: 0, y: 0, width: halfWidth, height: screenHeight };
    case 'right':
      return { x: halfWidth, y: 0, width: halfWidth, height: screenHeight };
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

// Generate unique group ID
let groupIdCounter = 0;
function generateGroupId(): string {
  return `group-${Date.now()}-${++groupIdCounter}`;
}

interface WindowStore {
  windows: Map<WindowId, WindowState>;
  groups: Map<string, WindowGroup>;
  focusedWindowId: WindowId | null;
  fullscreenWindowId: WindowId | null;  // Track which window is in fullscreen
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
  // Hyprland-style tiling
  tileWindow: (id: WindowId, position: TilePosition) => void;
  tileWindowLeft: (id: WindowId) => void;
  tileWindowRight: (id: WindowId) => void;
  untileWindow: (id: WindowId) => void;
  cycleFocusNext: () => void;
  getWindow: (id: WindowId) => WindowState | undefined;
  getWindowsByApp: (appId: string) => WindowState[];
  // Virtual workspace management
  moveWindowToWorkspace: (windowId: WindowId, workspaceId: string) => void;
  getWindowsByWorkspace: (workspaceId: string) => WindowState[];
  // Fullscreen mode (true fullscreen, hides taskbar)
  fullscreenWindow: (id: WindowId) => void;
  exitFullscreen: () => void;

  // Tab grouping actions
  createGroup: (windowId1: WindowId, windowId2: WindowId) => string | null;
  addToGroup: (groupId: string, windowId: WindowId) => void;
  removeFromGroup: (windowId: WindowId) => void;
  setActiveTab: (groupId: string, windowId: WindowId) => void;
  getGroup: (groupId: string) => WindowGroup | undefined;
  getWindowGroup: (windowId: WindowId) => WindowGroup | undefined;
}

export const useWindowStore = create<WindowStore>((set, get) => ({
  windows: new Map(),
  groups: new Map(),
  focusedWindowId: null,
  fullscreenWindowId: null,
  nextZIndex: 1,

  openWindow: (id, appId, title, options = {}) => {
    const { windows, nextZIndex } = get();

    // If window already exists, just focus it
    if (windows.has(id)) {
      get().focusWindow(id);
      return;
    }

    const windowType = options.windowType ?? 'node';
    const isCluster = windowType === 'cluster';

    // Cluster windows get near full-screen centered positioning
    // Node windows get cascading offset positioning
    let x: number, y: number, width: number, height: number;

    if (isCluster) {
      // Clusters ALWAYS open near full-screen, ignoring defaultSize
      const cluster = getClusterDimensions();
      x = cluster.x;
      y = cluster.y;
      width = cluster.width;
      height = cluster.height;
    } else {
      const defaultWidth = options.width ?? 640;
      const defaultHeight = options.height ?? 480;
      const offset = (windows.size % 8) * 32;

      // Center node windows with slight cascade offset
      const centerX = typeof globalThis.innerWidth !== 'undefined'
        ? Math.max(60, (globalThis.innerWidth - defaultWidth) / 2 + offset)
        : 100 + offset;
      const centerY = typeof globalThis.innerHeight !== 'undefined'
        ? Math.max(60, (globalThis.innerHeight - TASKBAR_HEIGHT - defaultHeight) / 2 + offset)
        : 80 + offset;

      x = options.x ?? centerX;
      y = options.y ?? centerY;
      width = defaultWidth;
      height = defaultHeight;
    }

    // Get current active workspace for new window assignment
    const activeWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;

    const newWindow: WindowState = {
      id,
      appId,
      title,
      x,
      y,
      width,
      height,
      minWidth: options.minWidth ?? 320,
      minHeight: options.minHeight ?? 240,
      isMinimized: false,
      isMaximized: false,
      isFullscreen: false,
      zIndex: nextZIndex,
      windowType,
      workspaceId: activeWorkspaceId,
    };

    set((state) => {
      const newWindows = new Map(state.windows);
      newWindows.set(id, newWindow);
      return {
        windows: newWindows,
        focusedWindowId: id,
        nextZIndex: state.nextZIndex + 1,
      };
    });
  },

  closeWindow: (id) => {
    const { windows, groups, fullscreenWindowId } = get();
    const window = windows.get(id);
    const wasFullscreen = fullscreenWindowId === id || window?.isFullscreen;

    if (wasFullscreen) {
      if (typeof document !== 'undefined' && document.exitFullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {
          // Best-effort exit; continue closing regardless.
        });
      }
    }

    // Handle group cleanup when closing a grouped window
    if (window?.groupId) {
      const group = groups.get(window.groupId);
      if (group) {
        if (group.windowIds.length <= 2) {
          // Dissolve group if only 2 windows (closing 1 leaves 1)
          const remainingWindowId = group.windowIds.find(wId => wId !== id);
          if (remainingWindowId) {
            get().removeFromGroup(remainingWindowId);
          }
        } else {
          // Just remove this window from the group
          get().removeFromGroup(id);
        }
      }
    }

    set((state) => {
      const newWindows = new Map(state.windows);
      newWindows.delete(id);

      // If we closed the focused window, focus the topmost remaining window
      let newFocusedId = state.focusedWindowId;
      if (state.focusedWindowId === id) {
        const remaining = Array.from(newWindows.values());
        if (remaining.length > 0) {
          const topmost = remaining.reduce((a, b) =>
            a.zIndex > b.zIndex ? a : b
          );
          newFocusedId = topmost.id;
        } else {
          newFocusedId = null;
        }
      }

      let nextFullscreenId = state.fullscreenWindowId;
      if (wasFullscreen || (nextFullscreenId && !newWindows.has(nextFullscreenId))) {
        nextFullscreenId = null;
      }

      return {
        windows: newWindows,
        focusedWindowId: newFocusedId,
        fullscreenWindowId: nextFullscreenId,
      };
    });
  },

  focusWindow: (id) => {
    const { windows, nextZIndex, focusedWindowId, groups } = get();
    const window = windows.get(id);

    if (!window || id === focusedWindowId) return;

    // Restore if minimized
    if (window.isMinimized) {
      get().restoreWindow(id);
      return;
    }

    // If window is in a group, also set it as the active tab
    if (window.groupId) {
      const group = groups.get(window.groupId);
      if (group && group.activeWindowId !== id) {
        get().setActiveTab(window.groupId, id);
        return; // setActiveTab will handle focus
      }
    }

    set((state) => {
      const newWindows = new Map(state.windows);
      newWindows.set(id, { ...window, zIndex: nextZIndex });
      return {
        windows: newWindows,
        focusedWindowId: id,
        nextZIndex: state.nextZIndex + 1,
      };
    });
  },

  minimizeWindow: (id) => {
    const { windows, groups } = get();
    const window = windows.get(id);
    if (!window) return;

    // If window is in a group, minimize all windows in the group
    if (window.groupId) {
      const group = groups.get(window.groupId);
      if (group) {
        set((state) => {
          const newWindows = new Map(state.windows);
          for (const windowId of group.windowIds) {
            const w = newWindows.get(windowId);
            if (w) {
              newWindows.set(windowId, { ...w, isMinimized: true });
            }
          }

          // Focus next topmost non-minimized window
          const visible = Array.from(newWindows.values()).filter(
            (w) => !w.isMinimized
          );
          const newFocusedId =
            visible.length > 0
              ? visible.reduce((a, b) => (a.zIndex > b.zIndex ? a : b)).id
              : null;

          return { windows: newWindows, focusedWindowId: newFocusedId };
        });
        return;
      }
    }

    set((state) => {
      const w = state.windows.get(id);
      if (!w) return state;

      const newWindows = new Map(state.windows);
      newWindows.set(id, { ...w, isMinimized: true });

      // Focus next topmost non-minimized window
      const visible = Array.from(newWindows.values()).filter(
        (w) => !w.isMinimized
      );
      const newFocusedId =
        visible.length > 0
          ? visible.reduce((a, b) => (a.zIndex > b.zIndex ? a : b)).id
          : null;

      return { windows: newWindows, focusedWindowId: newFocusedId };
    });
  },

  maximizeWindow: (id) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window || window.isMaximized) return state;

      const newWindows = new Map(state.windows);

      // If window is in a group, maximize all windows in the group
      const groupId = window.groupId;
      const group = groupId ? state.groups.get(groupId) : null;
      const windowsToMaximize = group ? group.windowIds : [id];

      for (const windowId of windowsToMaximize) {
        const w = newWindows.get(windowId);
        if (w && !w.isMaximized) {
          newWindows.set(windowId, {
            ...w,
            isMaximized: true,
            preMaximize: {
              x: w.x,
              y: w.y,
              width: w.width,
              height: w.height,
            },
            x: 0,
            y: 0,
            width: typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920,
            height:
              typeof globalThis.innerHeight !== 'undefined'
                ? globalThis.innerHeight - 48
                : 1080 - 48, // minus taskbar
          });
        }
      }

      return { windows: newWindows };
    });
  },

  restoreWindow: (id) => {
    const { windows, groups } = get();
    const window = windows.get(id);
    if (!window) return;

    // If window is in a group, restore all windows in the group
    if (window.groupId) {
      const group = groups.get(window.groupId);
      if (group) {
        set((state) => {
          const newWindows = new Map(state.windows);
          for (const windowId of group.windowIds) {
            const w = newWindows.get(windowId);
            if (w) {
              if (w.isMaximized && w.preMaximize) {
                newWindows.set(windowId, {
                  ...w,
                  isMaximized: false,
                  isMinimized: false,
                  x: w.preMaximize.x,
                  y: w.preMaximize.y,
                  width: w.preMaximize.width,
                  height: w.preMaximize.height,
                  preMaximize: undefined,
                  zIndex: state.nextZIndex,
                });
              } else {
                newWindows.set(windowId, {
                  ...w,
                  isMinimized: false,
                  zIndex: state.nextZIndex,
                });
              }
            }
          }

          return {
            windows: newWindows,
            focusedWindowId: group.activeWindowId,
            nextZIndex: state.nextZIndex + 1,
          };
        });
        return;
      }
    }

    set((state) => {
      const w = state.windows.get(id);
      if (!w) return state;

      const newWindows = new Map(state.windows);

      if (w.isMaximized && w.preMaximize) {
        newWindows.set(id, {
          ...w,
          isMaximized: false,
          isMinimized: false,
          x: w.preMaximize.x,
          y: w.preMaximize.y,
          width: w.preMaximize.width,
          height: w.preMaximize.height,
          preMaximize: undefined,
          zIndex: state.nextZIndex,
        });
      } else {
        newWindows.set(id, {
          ...w,
          isMinimized: false,
          zIndex: state.nextZIndex,
        });
      }

      return {
        windows: newWindows,
        focusedWindowId: id,
        nextZIndex: state.nextZIndex + 1,
      };
    });
  },

  updateWindowPosition: (id, x, y) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window || window.isMaximized) return state;

      const newWindows = new Map(state.windows);

      // If window is in a group, update all windows in the group
      const groupId = window.groupId;
      const group = groupId ? state.groups.get(groupId) : null;

      if (group) {
        for (const windowId of group.windowIds) {
          const w = newWindows.get(windowId);
          if (w) {
            newWindows.set(windowId, { ...w, x, y });
          }
        }
      } else {
        newWindows.set(id, { ...window, x, y });
      }

      return { windows: newWindows };
    });
  },

  updateWindowSize: (id, width, height) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window || window.isMaximized) return state;

      const newWindows = new Map(state.windows);

      // If window is in a group, update all windows in the group
      const groupId = window.groupId;
      const group = groupId ? state.groups.get(groupId) : null;

      if (group) {
        for (const windowId of group.windowIds) {
          const w = newWindows.get(windowId);
          if (w) {
            newWindows.set(windowId, { ...w, width, height });
          }
        }
      } else {
        newWindows.set(id, { ...window, width, height });
      }

      return { windows: newWindows };
    });
  },

  // Hyprland-style tiling implementation
  tileWindow: (id, position) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window) return state;

      const tileDims = getTileDimensions(position);
      const newWindows = new Map(state.windows);

      // If window is in a group, tile all windows in the group
      const groupId = window.groupId;
      const group = groupId ? state.groups.get(groupId) : null;
      const windowsToTile = group ? group.windowIds : [id];

      for (const windowId of windowsToTile) {
        const w = newWindows.get(windowId);
        if (w) {
          // Store pre-tile position only if not already tiled
          const preTile = w.isTiled ? w.preTile : {
            x: w.x,
            y: w.y,
            width: w.width,
            height: w.height,
          };

          newWindows.set(windowId, {
            ...w,
            ...tileDims,
            isTiled: position,
            preTile,
            isMaximized: false,
            preMaximize: undefined,
          });
        }
      }

      return { windows: newWindows };
    });
  },

  tileWindowLeft: (id) => {
    get().tileWindow(id, 'left');
  },

  tileWindowRight: (id) => {
    get().tileWindow(id, 'right');
  },

  untileWindow: (id) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window || !window.isTiled || !window.preTile) return state;

      const newWindows = new Map(state.windows);

      // If window is in a group, untile all windows in the group
      const groupId = window.groupId;
      const group = groupId ? state.groups.get(groupId) : null;
      const windowsToUntile = group ? group.windowIds : [id];

      for (const windowId of windowsToUntile) {
        const w = newWindows.get(windowId);
        if (w && w.isTiled && w.preTile) {
          newWindows.set(windowId, {
            ...w,
            x: w.preTile.x,
            y: w.preTile.y,
            width: w.preTile.width,
            height: w.preTile.height,
            isTiled: undefined,
            preTile: undefined,
          });
        }
      }

      return { windows: newWindows };
    });
  },

  cycleFocusNext: () => {
    const { windows, focusedWindowId } = get();
    const windowList = Array.from(windows.values())
      .filter((w) => !w.isMinimized)
      .sort((a, b) => b.zIndex - a.zIndex);

    if (windowList.length <= 1) return;

    // Find current index and move to next
    const currentIndex = windowList.findIndex((w) => w.id === focusedWindowId);
    const nextIndex = (currentIndex + 1) % windowList.length;
    get().focusWindow(windowList[nextIndex].id);
  },

  getWindow: (id) => get().windows.get(id),

  getWindowsByApp: (appId) =>
    Array.from(get().windows.values()).filter((w) => w.appId === appId),

  // Virtual workspace management
  moveWindowToWorkspace: (windowId, workspaceId) => {
    set((state) => {
      const window = state.windows.get(windowId);
      if (!window || window.workspaceId === workspaceId) return state;

      const newWindows = new Map(state.windows);
      newWindows.set(windowId, { ...window, workspaceId });

      // If moving the focused window to a different workspace,
      // focus the topmost remaining window in the current workspace
      const activeWorkspaceId = useWorkspaceStore.getState().activeWorkspaceId;
      let newFocusedId = state.focusedWindowId;

      if (state.focusedWindowId === windowId && workspaceId !== activeWorkspaceId) {
        const remaining = Array.from(newWindows.values()).filter(
          (w) => w.workspaceId === activeWorkspaceId && !w.isMinimized
        );
        if (remaining.length > 0) {
          newFocusedId = remaining.reduce((a, b) => (a.zIndex > b.zIndex ? a : b)).id;
        } else {
          newFocusedId = null;
        }
      }

      return { windows: newWindows, focusedWindowId: newFocusedId };
    });
  },

  getWindowsByWorkspace: (workspaceId) =>
    Array.from(get().windows.values()).filter((w) => w.workspaceId === workspaceId),

  // ═══════════════════════════════════════════════════════════════════════════
  // Fullscreen Mode Implementation
  // True fullscreen that hides the taskbar and fills the entire viewport
  // ═══════════════════════════════════════════════════════════════════════════

  fullscreenWindow: (id) => {
    const { windows, fullscreenWindowId } = get();
    const window = windows.get(id);
    if (!window) return;

    // Already in fullscreen? Exit first
    if (fullscreenWindowId && fullscreenWindowId !== id) {
      get().exitFullscreen();
    }

    // Already fullscreen for this window
    if (window.isFullscreen) return;

    // Request browser fullscreen
    if (typeof document !== 'undefined' && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {
        // Fullscreen request may fail (user gesture required, etc.)
        // Continue with window-level fullscreen anyway
      });
    }

    const screenWidth = typeof globalThis.innerWidth !== 'undefined' ? globalThis.innerWidth : 1920;
    const screenHeight = typeof globalThis.innerHeight !== 'undefined' ? globalThis.innerHeight : 1080;

    set((state) => {
      const newWindows = new Map(state.windows);
      const w = newWindows.get(id);
      if (!w) return state;

      newWindows.set(id, {
        ...w,
        isFullscreen: true,
        isMaximized: false,
        isTiled: undefined,
        preFullscreen: {
          x: w.x,
          y: w.y,
          width: w.width,
          height: w.height,
        },
        x: 0,
        y: 0,
        width: screenWidth,
        height: screenHeight,
        zIndex: 10000, // Above everything including taskbar
      });

      return {
        windows: newWindows,
        fullscreenWindowId: id,
        focusedWindowId: id,
      };
    });
  },

  exitFullscreen: () => {
    const { windows, fullscreenWindowId } = get();
    if (!fullscreenWindowId) return;

    const window = windows.get(fullscreenWindowId);
    if (!window) return;

    // Exit browser fullscreen
    if (typeof document !== 'undefined' && document.exitFullscreen && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {
        // May fail but we still update our state
      });
    }

    set((state) => {
      const newWindows = new Map(state.windows);
      const w = newWindows.get(fullscreenWindowId);
      if (!w) return state;

      const pre = w.preFullscreen;
      newWindows.set(fullscreenWindowId, {
        ...w,
        isFullscreen: false,
        x: pre?.x ?? 100,
        y: pre?.y ?? 100,
        width: pre?.width ?? 800,
        height: pre?.height ?? 600,
        preFullscreen: undefined,
        zIndex: state.nextZIndex,
      });

      return {
        windows: newWindows,
        fullscreenWindowId: null,
        nextZIndex: state.nextZIndex + 1,
      };
    });
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // Tab Grouping Implementation
  // ═══════════════════════════════════════════════════════════════════════════

  createGroup: (windowId1, windowId2) => {
    const { windows } = get();
    const window1 = windows.get(windowId1);
    const window2 = windows.get(windowId2);

    // Can't group non-existent windows
    if (!window1 || !window2) return null;

    // Can't group with self
    if (windowId1 === windowId2) return null;

    // If window1 is already in a group, add window2 to that group
    if (window1.groupId) {
      get().addToGroup(window1.groupId, windowId2);
      return window1.groupId;
    }

    // If window2 is already in a group, add window1 to that group
    if (window2.groupId) {
      get().addToGroup(window2.groupId, windowId1);
      return window2.groupId;
    }

    // Create new group
    const groupId = generateGroupId();
    const newGroup: WindowGroup = {
      id: groupId,
      windowIds: [windowId1, windowId2],
      activeWindowId: windowId1, // First window becomes active
    };

    set((state) => {
      const newWindows = new Map(state.windows);
      const newGroups = new Map(state.groups);

      // Update both windows with group info
      // Use window2's position/size as the group container
      const containerWindow = state.windows.get(windowId2);
      if (!containerWindow) return state;

      newWindows.set(windowId1, {
        ...window1,
        groupId,
        isGroupActive: true,
        // Match position/size to the target window
        x: containerWindow.x,
        y: containerWindow.y,
        width: containerWindow.width,
        height: containerWindow.height,
      });

      newWindows.set(windowId2, {
        ...window2,
        groupId,
        isGroupActive: false,
      });

      newGroups.set(groupId, newGroup);

      return {
        windows: newWindows,
        groups: newGroups,
        focusedWindowId: windowId1,
        nextZIndex: state.nextZIndex + 1,
      };
    });

    return groupId;
  },

  addToGroup: (groupId, windowId) => {
    const { windows, groups } = get();
    const window = windows.get(windowId);
    const group = groups.get(groupId);

    if (!window || !group) return;

    // Already in this group
    if (window.groupId === groupId) return;

    // If window is in another group, remove it first
    if (window.groupId) {
      get().removeFromGroup(windowId);
    }

    set((state) => {
      const newWindows = new Map(state.windows);
      const newGroups = new Map(state.groups);
      const currentGroup = state.groups.get(groupId);
      if (!currentGroup) return state;

      // Get position/size from an existing group member
      const existingMemberId = currentGroup.windowIds[0];
      const existingMember = state.windows.get(existingMemberId);
      if (!existingMember) return state;

      // Add window to group
      const updatedGroup: WindowGroup = {
        ...currentGroup,
        windowIds: [...currentGroup.windowIds, windowId],
      };

      newWindows.set(windowId, {
        ...window,
        groupId,
        isGroupActive: false,
        // Match position/size to the group
        x: existingMember.x,
        y: existingMember.y,
        width: existingMember.width,
        height: existingMember.height,
      });

      newGroups.set(groupId, updatedGroup);

      return { windows: newWindows, groups: newGroups };
    });
  },

  removeFromGroup: (windowId) => {
    const { windows, groups } = get();
    const window = windows.get(windowId);

    if (!window || !window.groupId) return;

    const group = groups.get(window.groupId);
    if (!group) return;

    set((state) => {
      const newWindows = new Map(state.windows);
      const newGroups = new Map(state.groups);
      const currentGroup = state.groups.get(window.groupId!);
      if (!currentGroup) return state;

      // Remove window from group
      const remainingWindowIds = currentGroup.windowIds.filter(id => id !== windowId);

      // Clear group info from this window
      newWindows.set(windowId, {
        ...window,
        groupId: undefined,
        isGroupActive: undefined,
      });

      if (remainingWindowIds.length === 0) {
        // No windows left, delete the group
        newGroups.delete(window.groupId!);
      } else if (remainingWindowIds.length === 1) {
        // Only one window left, dissolve the group
        const lastWindowId = remainingWindowIds[0];
        const lastWindow = newWindows.get(lastWindowId);
        if (lastWindow) {
          newWindows.set(lastWindowId, {
            ...lastWindow,
            groupId: undefined,
            isGroupActive: undefined,
          });
        }
        newGroups.delete(window.groupId!);
      } else {
        // Update group with remaining windows
        let newActiveId = currentGroup.activeWindowId;
        if (currentGroup.activeWindowId === windowId) {
          // Active window was removed, activate the first remaining window
          newActiveId = remainingWindowIds[0];
          const newActiveWindow = newWindows.get(newActiveId);
          if (newActiveWindow) {
            // Update all windows' active state
            for (const wId of remainingWindowIds) {
              const w = newWindows.get(wId);
              if (w) {
                newWindows.set(wId, {
                  ...w,
                  isGroupActive: wId === newActiveId,
                });
              }
            }
          }
        }

        newGroups.set(window.groupId!, {
          ...currentGroup,
          windowIds: remainingWindowIds,
          activeWindowId: newActiveId,
        });
      }

      return { windows: newWindows, groups: newGroups };
    });
  },

  setActiveTab: (groupId, windowId) => {
    const { windows, groups, nextZIndex } = get();
    const group = groups.get(groupId);
    const window = windows.get(windowId);

    if (!group || !window) return;
    if (!group.windowIds.includes(windowId)) return;
    if (group.activeWindowId === windowId) return;

    set((state) => {
      const newWindows = new Map(state.windows);
      const newGroups = new Map(state.groups);
      const currentGroup = state.groups.get(groupId);
      if (!currentGroup) return state;

      // Update all windows in the group
      for (const wId of currentGroup.windowIds) {
        const w = newWindows.get(wId);
        if (w) {
          newWindows.set(wId, {
            ...w,
            isGroupActive: wId === windowId,
            zIndex: wId === windowId ? nextZIndex : w.zIndex,
          });
        }
      }

      // Update group's active window
      newGroups.set(groupId, {
        ...currentGroup,
        activeWindowId: windowId,
      });

      return {
        windows: newWindows,
        groups: newGroups,
        focusedWindowId: windowId,
        nextZIndex: state.nextZIndex + 1,
      };
    });
  },

  getGroup: (groupId) => get().groups.get(groupId),

  getWindowGroup: (windowId) => {
    const { windows, groups } = get();
    const window = windows.get(windowId);
    if (!window?.groupId) return undefined;
    return groups.get(window.groupId);
  },
}));

// =============================================================================
// PERFORMANCE OPTIMIZATIONS: Selector Hooks
// =============================================================================
// These hooks use shallow equality checks to prevent unnecessary re-renders.
// Use these instead of subscribing to the entire windows Map.

/**
 * Get array of window IDs with shallow equality - only re-renders when IDs change
 * OPTIMIZATION: Prevents re-render when window properties change but list stays same
 */
export function useWindowIds(): WindowId[] {
  return useWindowStore(
    useShallow((state) => Array.from(state.windows.keys()))
  );
}

/**
 * Get a single window by ID - only re-renders when that specific window changes
 * OPTIMIZATION: Avoids re-render when other windows change
 */
export function useWindow(id: WindowId): WindowState | undefined {
  return useWindowStore((state) => state.windows.get(id));
}

/**
 * Get window position only - for components that only care about position
 * OPTIMIZATION: Prevents re-render when other window properties change
 */
export function useWindowPosition(id: WindowId): { x: number; y: number } | undefined {
  return useWindowStore(
    useShallow((state) => {
      const w = state.windows.get(id);
      return w ? { x: w.x, y: w.y } : undefined;
    })
  );
}

/**
 * Get window dimensions only - for components that only care about size
 * OPTIMIZATION: Prevents re-render when other window properties change
 */
export function useWindowDimensions(id: WindowId): { width: number; height: number } | undefined {
  return useWindowStore(
    useShallow((state) => {
      const w = state.windows.get(id);
      return w ? { width: w.width, height: w.height } : undefined;
    })
  );
}

/**
 * Get window visibility state - minimized status and zIndex
 * OPTIMIZATION: Only re-renders when visibility-related properties change
 */
export function useWindowVisibility(id: WindowId): { isMinimized: boolean; zIndex: number } | undefined {
  return useWindowStore(
    useShallow((state) => {
      const w = state.windows.get(id);
      return w ? { isMinimized: w.isMinimized, zIndex: w.zIndex } : undefined;
    })
  );
}

/**
 * Check if a specific window is focused
 * OPTIMIZATION: Primitive comparison, only re-renders when focus changes
 */
export function useIsWindowFocused(id: WindowId): boolean {
  return useWindowStore((state) => state.focusedWindowId === id);
}

/**
 * Check if any window is in fullscreen mode
 * OPTIMIZATION: Primitive comparison, only re-renders when fullscreen state changes
 */
export function useIsFullscreenActive(): boolean {
  return useWindowStore((state) => state.fullscreenWindowId !== null);
}

/**
 * Get the ID of the fullscreen window (if any)
 */
export function useFullscreenWindowId(): WindowId | null {
  return useWindowStore((state) => state.fullscreenWindowId);
}

/**
 * Check if a specific window is in fullscreen mode
 */
export function useIsWindowFullscreen(id: WindowId): boolean {
  return useWindowStore((state) => state.fullscreenWindowId === id);
}

/**
 * Get all window actions in one selector - memoized reference
 * OPTIMIZATION: Actions don't change, prevents re-subscription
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
 * Get a window group by ID
 * OPTIMIZATION: Only re-renders when the specific group changes
 */
export function useWindowGroup(groupId: string | undefined): WindowGroup | undefined {
  return useWindowStore((state) => groupId ? state.groups.get(groupId) : undefined);
}

/**
 * Get all group actions in one selector - memoized reference
 * OPTIMIZATION: Actions don't change, prevents re-subscription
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
