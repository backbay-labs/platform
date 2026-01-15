'use client';

import { useEffect } from 'react';
import { useWindowStore } from '@/state/windowStore';

export function useKeyboardShortcuts() {
  const focusedWindowId = useWindowStore((state) => state.focusedWindowId);
  const closeWindow = useWindowStore((state) => state.closeWindow);
  const minimizeWindow = useWindowStore((state) => state.minimizeWindow);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape - close focused window
      if (e.key === 'Escape' && focusedWindowId) {
        e.preventDefault();
        closeWindow(focusedWindowId);
        return;
      }

      // Cmd/Ctrl + M - minimize focused window
      if ((e.metaKey || e.ctrlKey) && e.key === 'm' && focusedWindowId) {
        e.preventDefault();
        minimizeWindow(focusedWindowId);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusedWindowId, closeWindow, minimizeWindow]);
}
