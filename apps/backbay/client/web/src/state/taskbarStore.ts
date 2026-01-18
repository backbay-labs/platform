import { create } from 'zustand';
import type { WindowId } from './windowStore';
import type { AppIconName } from '@/types/iconography';

/**
 * Store for tracking taskbar button positions and hover preview state.
 * Used by Window components to animate minimize/restore to/from the correct taskbar button,
 * and by WindowPreview to show thumbnails on hover.
 */

export interface TaskbarButtonPosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreviewState {
  windowId: WindowId;
  anchorRect: TaskbarButtonPosition;
  icon?: AppIconName;
}

interface TaskbarStore {
  buttonPositions: Map<WindowId, TaskbarButtonPosition>;
  previewState: PreviewState | null;
  _showPreviewTimeout: ReturnType<typeof setTimeout> | null;
  _hidePreviewTimeout: ReturnType<typeof setTimeout> | null;

  // Register/unregister button positions
  registerButtonPosition: (windowId: WindowId, position: TaskbarButtonPosition) => void;
  unregisterButtonPosition: (windowId: WindowId) => void;
  getButtonPosition: (windowId: WindowId) => TaskbarButtonPosition | undefined;
  getButtonCenter: (windowId: WindowId) => { x: number; y: number } | undefined;

  // Preview hover state
  startPreviewHover: (windowId: WindowId, icon?: AppIconName) => void;
  endPreviewHover: () => void;
  cancelHidePreview: () => void;
  hidePreview: () => void;
}

const PREVIEW_SHOW_DELAY = 200; // ms before showing preview
const PREVIEW_HIDE_DELAY = 100; // ms before hiding preview (allows moving to preview)

export const useTaskbarStore = create<TaskbarStore>((set, get) => ({
  buttonPositions: new Map(),
  previewState: null,
  _showPreviewTimeout: null,
  _hidePreviewTimeout: null,

  registerButtonPosition: (windowId, position) => {
    set((state) => {
      const newPositions = new Map(state.buttonPositions);
      newPositions.set(windowId, position);
      return { buttonPositions: newPositions };
    });
  },

  unregisterButtonPosition: (windowId) => {
    set((state) => {
      const newPositions = new Map(state.buttonPositions);
      newPositions.delete(windowId);
      return { buttonPositions: newPositions };
    });
  },

  getButtonPosition: (windowId) => {
    return get().buttonPositions.get(windowId);
  },

  getButtonCenter: (windowId) => {
    const pos = get().buttonPositions.get(windowId);
    if (!pos) return undefined;
    return {
      x: pos.x + pos.width / 2,
      y: pos.y + pos.height / 2,
    };
  },

  startPreviewHover: (windowId, icon) => {
    const state = get();

    // Clear any pending hide timeout
    if (state._hidePreviewTimeout) {
      clearTimeout(state._hidePreviewTimeout);
      set({ _hidePreviewTimeout: null });
    }

    // Clear any pending show timeout
    if (state._showPreviewTimeout) {
      clearTimeout(state._showPreviewTimeout);
    }

    // Start show timeout
    const timeout = setTimeout(() => {
      const currentState = get();
      const anchorRect = currentState.buttonPositions.get(windowId);
      if (anchorRect) {
        set({
          previewState: { windowId, anchorRect, icon },
          _showPreviewTimeout: null,
        });
      }
    }, PREVIEW_SHOW_DELAY);

    set({ _showPreviewTimeout: timeout });
  },

  endPreviewHover: () => {
    const state = get();

    // Clear any pending show timeout
    if (state._showPreviewTimeout) {
      clearTimeout(state._showPreviewTimeout);
      set({ _showPreviewTimeout: null });
    }

    // Start hide timeout (allows user to move mouse to preview)
    if (state._hidePreviewTimeout) {
      clearTimeout(state._hidePreviewTimeout);
    }

    const timeout = setTimeout(() => {
      set({ previewState: null, _hidePreviewTimeout: null });
    }, PREVIEW_HIDE_DELAY);

    set({ _hidePreviewTimeout: timeout });
  },

  cancelHidePreview: () => {
    const state = get();

    // Cancel any pending hide timeout (when user hovers over preview)
    if (state._hidePreviewTimeout) {
      clearTimeout(state._hidePreviewTimeout);
      set({ _hidePreviewTimeout: null });
    }
  },

  hidePreview: () => {
    const state = get();

    // Clear all timeouts
    if (state._showPreviewTimeout) {
      clearTimeout(state._showPreviewTimeout);
    }
    if (state._hidePreviewTimeout) {
      clearTimeout(state._hidePreviewTimeout);
    }

    set({
      previewState: null,
      _showPreviewTimeout: null,
      _hidePreviewTimeout: null,
    });
  },
}));
