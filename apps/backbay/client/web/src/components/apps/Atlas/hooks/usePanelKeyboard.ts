'use client';

/**
 * usePanelKeyboard - Panel-level keyboard shortcuts
 *
 * Shortcuts:
 * - R: Refresh panel data
 * - E: Expand/restore panel
 * - X: Export panel data
 * - ?: Show help overlay
 */

import { useCallback, useEffect } from 'react';

interface PanelKeyboardOptions {
  panelId: string;
  isFocused: boolean;
  onRefresh?: () => void;
  onExpand?: () => void;
  onExport?: () => void;
  onHelp?: () => void;
  disabled?: boolean;
}

export function usePanelKeyboard({
  panelId,
  isFocused,
  onRefresh,
  onExpand,
  onExport,
  onHelp,
  disabled = false,
}: PanelKeyboardOptions) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (disabled || !isFocused) return;

    // Don't capture if user is typing in an input
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
      return;
    }

    switch (e.key.toLowerCase()) {
      case 'r':
        e.preventDefault();
        onRefresh?.();
        break;
      case 'e':
        e.preventDefault();
        onExpand?.();
        break;
      case 'x':
        e.preventDefault();
        onExport?.();
        break;
      case '?':
        e.preventDefault();
        onHelp?.();
        break;
    }
  }, [isFocused, disabled, onRefresh, onExpand, onExport, onHelp]);

  useEffect(() => {
    if (!isFocused) return;

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocused, handleKeyDown]);

  return {
    shortcuts: [
      { key: 'R', description: 'Refresh data', enabled: !!onRefresh },
      { key: 'E', description: 'Expand/restore', enabled: !!onExpand },
      { key: 'X', description: 'Export data', enabled: !!onExport },
      { key: '?', description: 'Show help', enabled: !!onHelp },
    ].filter(s => s.enabled),
  };
}

export default usePanelKeyboard;
