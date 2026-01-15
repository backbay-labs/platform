import { create } from 'zustand';

export type WindowId = string;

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
  zIndex: number;
  // Store pre-maximize position for restore
  preMaximize?: { x: number; y: number; width: number; height: number };
}

interface WindowStore {
  windows: Map<WindowId, WindowState>;
  focusedWindowId: WindowId | null;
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
  getWindow: (id: WindowId) => WindowState | undefined;
  getWindowsByApp: (appId: string) => WindowState[];
}

export const useWindowStore = create<WindowStore>((set, get) => ({
  windows: new Map(),
  focusedWindowId: null,
  nextZIndex: 1,

  openWindow: (id, appId, title, options = {}) => {
    const { windows, nextZIndex } = get();

    // If window already exists, just focus it
    if (windows.has(id)) {
      get().focusWindow(id);
      return;
    }

    const defaultWidth = 640;
    const defaultHeight = 480;
    const offset = (windows.size % 10) * 30;

    const newWindow: WindowState = {
      id,
      appId,
      title,
      x: options.x ?? 100 + offset,
      y: options.y ?? 80 + offset,
      width: options.width ?? defaultWidth,
      height: options.height ?? defaultHeight,
      minWidth: options.minWidth ?? 320,
      minHeight: options.minHeight ?? 240,
      isMinimized: false,
      isMaximized: false,
      zIndex: nextZIndex,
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

      return { windows: newWindows, focusedWindowId: newFocusedId };
    });
  },

  focusWindow: (id) => {
    const { windows, nextZIndex, focusedWindowId } = get();
    const window = windows.get(id);

    if (!window || id === focusedWindowId) return;

    // Restore if minimized
    if (window.isMinimized) {
      get().restoreWindow(id);
      return;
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
    set((state) => {
      const window = state.windows.get(id);
      if (!window) return state;

      const newWindows = new Map(state.windows);
      newWindows.set(id, { ...window, isMinimized: true });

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
      newWindows.set(id, {
        ...window,
        isMaximized: true,
        preMaximize: {
          x: window.x,
          y: window.y,
          width: window.width,
          height: window.height,
        },
        x: 0,
        y: 0,
        width: typeof window !== 'undefined' ? globalThis.innerWidth : 1920,
        height:
          typeof window !== 'undefined'
            ? globalThis.innerHeight - 48
            : 1080 - 48, // minus taskbar
      });

      return { windows: newWindows };
    });
  },

  restoreWindow: (id) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window) return state;

      const newWindows = new Map(state.windows);

      if (window.isMaximized && window.preMaximize) {
        newWindows.set(id, {
          ...window,
          isMaximized: false,
          isMinimized: false,
          x: window.preMaximize.x,
          y: window.preMaximize.y,
          width: window.preMaximize.width,
          height: window.preMaximize.height,
          preMaximize: undefined,
          zIndex: state.nextZIndex,
        });
      } else {
        newWindows.set(id, {
          ...window,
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
      newWindows.set(id, { ...window, x, y });
      return { windows: newWindows };
    });
  },

  updateWindowSize: (id, width, height) => {
    set((state) => {
      const window = state.windows.get(id);
      if (!window || window.isMaximized) return state;

      const newWindows = new Map(state.windows);
      newWindows.set(id, { ...window, width, height });
      return { windows: newWindows };
    });
  },

  getWindow: (id) => get().windows.get(id),

  getWindowsByApp: (appId) =>
    Array.from(get().windows.values()).filter((w) => w.appId === appId),
}));
