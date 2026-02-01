'use client';

import { useEffect } from 'react';
import { useWindowStore } from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { useUiStore } from '@/state/uiStore';
import { useDesktopStore } from '@/state/desktopStore';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { desktopIcons } from '@/state/processRegistry';

export function useKeyboardShortcuts() {
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);
  const minimizeWindow = useWindowStore((state) => state.minimizeWindow);
  const maximizeWindow = useWindowStore((state) => state.maximizeWindow);
  const restoreWindow = useWindowStore((state) => state.restoreWindow);
  const focusWindow = useWindowStore((state) => state.focusWindow);
  const windows = useWindowStore((state) => state.windows);
  const tileWindowLeft = useWindowStore((state) => state.tileWindowLeft);
  const tileWindowRight = useWindowStore((state) => state.tileWindowRight);
  const cycleFocusNext = useWindowStore((state) => state.cycleFocusNext);

  const openProcess = useProcessStore((state) => state.open);
  const closeByWindowId = useProcessStore((state) => state.closeByWindowId);

  const contextMenu = useUiStore((state) => state.contextMenu);
  const closeContextMenu = useUiStore((state) => state.closeContextMenu);
  const selectedIconIds = useUiStore((state) => state.selectedIconIds);
  const clearSelection = useUiStore((state) => state.clearSelection);

  // Desktop-level state for overview and show desktop
  const isOverviewMode = useDesktopStore((state) => state.isOverviewMode);
  const exitOverview = useDesktopStore((state) => state.exitOverview);
  const toggleOverview = useDesktopStore((state) => state.toggleOverview);
  const toggleShowDesktop = useDesktopStore((state) => state.toggleShowDesktop);

  // Workspace state
  const switchToIndex = useWorkspaceStore((state) => state.switchToIndex);
  const switchPrevious = useWorkspaceStore((state) => state.switchPrevious);
  const switchNext = useWorkspaceStore((state) => state.switchNext);
  const workspaces = useWorkspaceStore((state) => state.workspaces);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;

      // Escape - exit overview, close context menu, clear selection, or close focused window
      if (e.key === 'Escape') {
        // First priority: exit overview mode
        if (isOverviewMode) {
          e.preventDefault();
          exitOverview();
          return;
        }
        if (contextMenu.open) {
          e.preventDefault();
          closeContextMenu();
          return;
        }
        if (selectedIconIds.size > 0) {
          e.preventDefault();
          clearSelection();
          return;
        }
        if (focusedWindowId) {
          e.preventDefault();
          closeByWindowId(focusedWindowId);
          return;
        }
        return;
      }

      // Enter - open selected icons
      if (e.key === 'Enter' && selectedIconIds.size > 0) {
        e.preventDefault();
        selectedIconIds.forEach((id) => {
          const iconConfig = desktopIcons.find((i) => i.id === id);
          if (iconConfig) {
            const args: Record<string, unknown> = {};
            if (iconConfig.documentId) args.documentId = iconConfig.documentId;
            openProcess(iconConfig.processId, args);
          }
        });
        clearSelection();
        return;
      }

      // Cmd/Ctrl + ` - open Terminal
      if (isMod && e.key === '`') {
        e.preventDefault();
        openProcess('terminal', {});
        return;
      }

      // Cmd/Ctrl + K - open Brief (system info / search)
      if (isMod && e.key === 'k') {
        e.preventDefault();
        openProcess('brief', {});
        return;
      }

      // Cmd/Ctrl + M - minimize focused window
      if (isMod && e.key === 'm' && focusedWindowId) {
        e.preventDefault();
        minimizeWindow(focusedWindowId);
        return;
      }

      // Alt + Tab - cycle windows (legacy)
      if (e.altKey && e.key === 'Tab') {
        e.preventDefault();
        cycleFocusNext();
        return;
      }

      // ===== HYPRLAND-STYLE WINDOW SHORTCUTS =====
      // These use Meta (Super) key for window management

      // Meta + Tab - cycle to next window
      if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'Tab') {
        e.preventDefault();
        cycleFocusNext();
        return;
      }

      // Meta + Q - close focused window
      if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'q' && focusedWindowId) {
        e.preventDefault();
        closeByWindowId(focusedWindowId);
        return;
      }

      // Meta + ArrowLeft - tile window left 50%
      if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'ArrowLeft' && focusedWindowId) {
        e.preventDefault();
        tileWindowLeft(focusedWindowId);
        return;
      }

      // Meta + ArrowRight - tile window right 50%
      if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'ArrowRight' && focusedWindowId) {
        e.preventDefault();
        tileWindowRight(focusedWindowId);
        return;
      }

      // Meta + ArrowUp - maximize window
      if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'ArrowUp' && focusedWindowId) {
        e.preventDefault();
        maximizeWindow(focusedWindowId);
        return;
      }

      // Meta + ArrowDown - restore if maximized, else minimize
      if (e.metaKey && !e.ctrlKey && !e.altKey && e.key === 'ArrowDown' && focusedWindowId) {
        e.preventDefault();
        const focusedWindow = windows.get(focusedWindowId);
        if (focusedWindow?.isMaximized) {
          restoreWindow(focusedWindowId);
        } else {
          minimizeWindow(focusedWindowId);
        }
        return;
      }

      // ===== DESKTOP-LEVEL SHORTCUTS =====

      // F3 or Meta + Shift + O - toggle overview mode (expose)
      if (e.key === 'F3' || (e.metaKey && e.shiftKey && e.key === 'o')) {
        e.preventDefault();
        toggleOverview();
        return;
      }

      // F11 or Meta + D - toggle show desktop
      if (e.key === 'F11' || (e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && e.key === 'd')) {
        e.preventDefault();
        toggleShowDesktop();
        return;
      }

      // ===== VIRTUAL WORKSPACE SHORTCUTS =====

      // Ctrl + 1-9 - switch to workspace by number
      if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const num = parseInt(e.key, 10);
        if (num >= 1 && num <= 9 && num <= workspaces.length) {
          e.preventDefault();
          switchToIndex(num - 1);
          return;
        }
      }

      // Ctrl + Left/Right - switch to previous/next workspace
      if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        switchPrevious();
        return;
      }

      if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        switchNext();
        return;
      }

      // Delete/Backspace - clear selection (when icons are selected)
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIconIds.size > 0) {
        // Only if not focused on an input element
        if (
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'TEXTAREA'
        ) {
          e.preventDefault();
          clearSelection();
          return;
        }
      }

      // Cmd/Ctrl + A - select all icons (when no window is focused)
      if (isMod && e.key === 'a' && !focusedWindowId) {
        e.preventDefault();
        useUiStore.getState().selectIcons(desktopIcons.map((i) => i.id));
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    focusedWindowId,
    closeByWindowId,
    minimizeWindow,
    maximizeWindow,
    restoreWindow,
    focusWindow,
    windows,
    tileWindowLeft,
    tileWindowRight,
    cycleFocusNext,
    openProcess,
    contextMenu,
    closeContextMenu,
    selectedIconIds,
    clearSelection,
    // Desktop-level state
    isOverviewMode,
    exitOverview,
    toggleOverview,
    toggleShowDesktop,
    // Workspace state
    switchToIndex,
    switchPrevious,
    switchNext,
    workspaces,
  ]);
}
