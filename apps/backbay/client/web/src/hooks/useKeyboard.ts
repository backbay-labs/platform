'use client';

import { useEffect, useCallback } from 'react';
import { useWindowStore } from '@/state/windowStore';
import { useProcessStore } from '@/state/processStore';
import { useUiStore } from '@/state/uiStore';
import { desktopIcons } from '@/state/processRegistry';

export function useKeyboardShortcuts() {
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);
  const closeWindow = useWindowStore((state) => state.closeWindow);
  const minimizeWindow = useWindowStore((state) => state.minimizeWindow);
  const focusWindow = useWindowStore((state) => state.focusWindow);
  const windows = useWindowStore((state) => state.windows);

  const openProcess = useProcessStore((state) => state.open);

  const contextMenu = useUiStore((state) => state.contextMenu);
  const closeContextMenu = useUiStore((state) => state.closeContextMenu);
  const selectedIconIds = useUiStore((state) => state.selectedIconIds);
  const clearSelection = useUiStore((state) => state.clearSelection);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;

      // Escape - close context menu, clear selection, or close focused window
      if (e.key === 'Escape') {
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
          closeWindow(focusedWindowId);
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

      // Alt + Tab - cycle windows
      if (e.altKey && e.key === 'Tab') {
        e.preventDefault();
        const windowList = Array.from(windows.values())
          .filter((w) => !w.isMinimized)
          .sort((a, b) => b.zIndex - a.zIndex);

        if (windowList.length <= 1) return;

        // Find current index and move to next
        const currentIndex = windowList.findIndex(
          (w) => w.id === focusedWindowId
        );
        const nextIndex = (currentIndex + 1) % windowList.length;
        focusWindow(windowList[nextIndex].id);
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
    closeWindow,
    minimizeWindow,
    focusWindow,
    windows,
    openProcess,
    contextMenu,
    closeContextMenu,
    selectedIconIds,
    clearSelection,
  ]);
}
