/**
 * Taskbar Store Adapter
 *
 * This module provides backward compatibility with Backbay's existing taskbar
 * store API while delegating to @backbay/bb-ui's hooks internally.
 *
 * The adapter maintains Backbay's API signatures while using bb-ui's implementation.
 *
 * Key differences:
 * - Backbay uses `PreviewState`, bb-ui uses `TaskbarPreviewState`
 * - Backbay's icon type is `AppIconName` from local types, bb-ui uses `string`
 *
 * NOTE: This adapter provides both:
 * - `useTaskbarStore()` - React hook for use in components
 * - `useTaskbarStore.getState()` - Direct state access for use outside React (matches Zustand API)
 */

import { create } from 'zustand';
import type { WindowId } from './windowStore';
import type { AppIconName } from '@/types/iconography';
import {
  useTaskbarStore as useBBUITaskbarStore,
  type TaskbarButtonPosition as BBUITaskbarButtonPosition,
  type TaskbarPreviewState as BBUITaskbarPreviewState,
} from '@backbay/bb-ui/desktop';

// ═══════════════════════════════════════════════════════════════════════════
// Re-export types with Backbay's naming
// ═══════════════════════════════════════════════════════════════════════════

export type TaskbarButtonPosition = BBUITaskbarButtonPosition;

/**
 * Preview state for Backbay - uses AppIconName for icon type.
 * bb-ui uses string for the icon.
 */
export interface PreviewState {
  windowId: WindowId;
  anchorRect: TaskbarButtonPosition;
  icon?: AppIconName;
}

// ═══════════════════════════════════════════════════════════════════════════
// Helper to convert bb-ui preview state to Backbay format
// ═══════════════════════════════════════════════════════════════════════════

function toBBPreviewState(bbuiPreview: BBUITaskbarPreviewState | null): PreviewState | null {
  if (!bbuiPreview) return null;
  return {
    windowId: bbuiPreview.windowId,
    anchorRect: bbuiPreview.anchorRect,
    icon: bbuiPreview.icon as AppIconName | undefined,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Adapter store interface (matches Backbay's original interface)
// ═══════════════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════════════
// Create the Zustand store adapter
// This wraps bb-ui's store and provides Backbay's API
// ═══════════════════════════════════════════════════════════════════════════

export const useTaskbarStore = create<TaskbarStore>()((set, get) => {
  // Subscribe to bb-ui store changes and sync to our adapter store
  useBBUITaskbarStore.subscribe((bbuiState) => {
    set({
      buttonPositions: bbuiState.buttonPositions,
      previewState: toBBPreviewState(bbuiState.previewState),
      _showPreviewTimeout: bbuiState._showPreviewTimeout,
      _hidePreviewTimeout: bbuiState._hidePreviewTimeout,
    });
  });

  // Initialize with current bb-ui state
  const initialBBUIState = useBBUITaskbarStore.getState();

  return {
    buttonPositions: initialBBUIState.buttonPositions,
    previewState: toBBPreviewState(initialBBUIState.previewState),
    _showPreviewTimeout: initialBBUIState._showPreviewTimeout,
    _hidePreviewTimeout: initialBBUIState._hidePreviewTimeout,

    registerButtonPosition: (windowId, position) => {
      useBBUITaskbarStore.getState().registerButtonPosition(windowId, position);
    },

    unregisterButtonPosition: (windowId) => {
      useBBUITaskbarStore.getState().unregisterButtonPosition(windowId);
    },

    getButtonPosition: (windowId) => {
      return useBBUITaskbarStore.getState().getButtonPosition(windowId);
    },

    getButtonCenter: (windowId) => {
      return useBBUITaskbarStore.getState().getButtonCenter(windowId);
    },

    startPreviewHover: (windowId, icon) => {
      // Cast AppIconName to string for bb-ui compatibility
      useBBUITaskbarStore.getState().startPreviewHover(windowId, icon as string | undefined);
    },

    endPreviewHover: () => {
      useBBUITaskbarStore.getState().endPreviewHover();
    },

    cancelHidePreview: () => {
      useBBUITaskbarStore.getState().cancelHidePreview();
    },

    hidePreview: () => {
      useBBUITaskbarStore.getState().hidePreview();
    },
  };
});

// ═══════════════════════════════════════════════════════════════════════════
// Re-export the higher-level taskbar hook for advanced usage
// ═══════════════════════════════════════════════════════════════════════════

export { useTaskbar } from '@backbay/bb-ui/desktop';
