'use client';

import { useEffect, useCallback, useRef } from 'react';
import type { PanelType } from '../types';

interface KeyboardHandlers {
  onFocusCommandBar: () => void;
  onHelp: () => void;
  onRefresh: () => void;
  onToggleNews: () => void;
  onCloseActivePanel: () => void;
  onQuickPanel: (type: PanelType) => void;
  onSaveLayout: () => void;
  onCycleFocus: () => void;
  onEscape: () => void;
}

const PANEL_HOTKEYS: Record<string, PanelType> = {
  '1': 'quote',
  '2': 'watch',
  '3': 'chart',
  '4': 'news',
  '5': 'depth',
  '6': 'matrix',
};

export function useAtlasKeyboard(handlers: KeyboardHandlers, enabled: boolean = true) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Skip if typing in an input
    const target = e.target as HTMLElement;
    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

    // F-keys work everywhere
    if (e.key === 'F1') {
      e.preventDefault();
      handlersRef.current.onHelp();
      return;
    }

    if (e.key === 'F2') {
      e.preventDefault();
      handlersRef.current.onFocusCommandBar();
      return;
    }

    if (e.key === 'F5') {
      e.preventDefault();
      handlersRef.current.onRefresh();
      return;
    }

    if (e.key === 'F8') {
      e.preventDefault();
      handlersRef.current.onToggleNews();
      return;
    }

    // Escape works everywhere
    if (e.key === 'Escape') {
      handlersRef.current.onEscape();
      return;
    }

    // Skip other shortcuts if typing in input
    if (isInput) return;

    // Ctrl+S to save layout
    if (e.ctrlKey && e.key === 's') {
      e.preventDefault();
      handlersRef.current.onSaveLayout();
      return;
    }

    // Ctrl+1-6 for quick panel open
    if (e.ctrlKey && PANEL_HOTKEYS[e.key]) {
      e.preventDefault();
      handlersRef.current.onQuickPanel(PANEL_HOTKEYS[e.key]);
      return;
    }

    // Tab to cycle panel focus
    if (e.key === 'Tab' && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      handlersRef.current.onCycleFocus();
      return;
    }

    // Backspace or Delete to close active panel
    if (e.key === 'Backspace' || e.key === 'Delete') {
      handlersRef.current.onCloseActivePanel();
      return;
    }

    // Slash to focus command bar (vim-style)
    if (e.key === '/') {
      e.preventDefault();
      handlersRef.current.onFocusCommandBar();
      return;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, handleKeyDown]);
}

export const KEYBOARD_SHORTCUTS = [
  { key: 'F1', action: 'Help' },
  { key: 'F2', action: 'Focus command bar' },
  { key: 'F5', action: 'Refresh all panels' },
  { key: 'F8', action: 'Toggle news panel' },
  { key: 'Esc', action: 'Close panel / Clear' },
  { key: 'Ctrl+1', action: 'Quick Quote panel' },
  { key: 'Ctrl+2', action: 'Quick Watch panel' },
  { key: 'Ctrl+3', action: 'Quick Chart panel' },
  { key: 'Ctrl+4', action: 'Quick News panel' },
  { key: 'Ctrl+5', action: 'Quick Depth panel' },
  { key: 'Ctrl+6', action: 'Quick Matrix panel' },
  { key: 'Ctrl+S', action: 'Save layout' },
  { key: 'Tab', action: 'Cycle panel focus' },
  { key: '/', action: 'Focus command bar' },
];
