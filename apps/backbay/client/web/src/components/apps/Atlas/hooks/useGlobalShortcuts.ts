'use client';

/**
 * useGlobalShortcuts - Global keyboard shortcuts for Atlas
 *
 * Shortcuts:
 * - F1: Toggle keyboard shortcuts overlay
 * - F2 or Cmd+K: Open command palette
 * - /: Focus command bar
 * - Cmd+B: Toggle sidebar
 * - Cmd+J: Toggle AI strip
 * - Cmd+.: Toggle AI orb
 * - Escape: Close overlays / blur focus
 */

import { useCallback, useEffect } from 'react';

interface GlobalShortcutCallbacks {
  onToggleShortcutsOverlay?: () => void;
  onOpenCommandPalette?: () => void;
  onFocusCommandBar?: () => void;
  onToggleSidebar?: () => void;
  onToggleAIStrip?: () => void;
  onToggleAIOrb?: () => void;
  onEscape?: () => void;
  disabled?: boolean;
}

export function useGlobalShortcuts({
  onToggleShortcutsOverlay,
  onOpenCommandPalette,
  onFocusCommandBar,
  onToggleSidebar,
  onToggleAIStrip,
  onToggleAIOrb,
  onEscape,
  disabled = false,
}: GlobalShortcutCallbacks) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (disabled) return;

    // Don't capture if user is typing in an input (except for F-keys and Escape)
    const target = e.target as HTMLElement;
    const isInput = target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.isContentEditable;

    // F1 - Toggle shortcuts overlay (always works)
    if (e.key === 'F1') {
      e.preventDefault();
      onToggleShortcutsOverlay?.();
      return;
    }

    // F2 or Cmd/Ctrl+K - Open command palette (always works)
    if (e.key === 'F2' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
      e.preventDefault();
      onOpenCommandPalette?.();
      return;
    }

    // Cmd/Ctrl+B - Toggle sidebar (always works)
    if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
      e.preventDefault();
      onToggleSidebar?.();
      return;
    }

    // Cmd/Ctrl+J - Toggle AI strip (always works)
    if ((e.metaKey || e.ctrlKey) && e.key === 'j') {
      e.preventDefault();
      onToggleAIStrip?.();
      return;
    }

    // Cmd/Ctrl+. - Toggle AI orb (always works)
    if ((e.metaKey || e.ctrlKey) && e.key === '.') {
      e.preventDefault();
      onToggleAIOrb?.();
      return;
    }

    // Escape - Close overlays (always works)
    if (e.key === 'Escape') {
      e.preventDefault();
      onEscape?.();
      return;
    }

    // Following shortcuts don't work when typing in inputs
    if (isInput) return;

    // / - Focus command bar
    if (e.key === '/') {
      e.preventDefault();
      onFocusCommandBar?.();
      return;
    }
  }, [disabled, onToggleShortcutsOverlay, onOpenCommandPalette, onFocusCommandBar, onToggleSidebar, onToggleAIStrip, onToggleAIOrb, onEscape]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return {
    shortcuts: [
      { key: 'F1', description: 'Toggle keyboard shortcuts', category: 'Global' },
      { key: 'F2', description: 'Open command palette', category: 'Global' },
      { key: '\u2318K', description: 'Open command palette', category: 'Global' },
      { key: '/', description: 'Focus command bar', category: 'Global' },
      { key: '\u2318B', description: 'Toggle sidebar', category: 'Global' },
      { key: '\u2318J', description: 'Toggle AI strip', category: 'AI' },
      { key: '\u2318.', description: 'Toggle AI orb', category: 'AI' },
      { key: 'Esc', description: 'Close overlay / blur', category: 'Global' },
    ],
  };
}

export default useGlobalShortcuts;
