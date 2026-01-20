'use client';

/**
 * usePanelFocus - Panel focus management hook
 *
 * Tracks which panel is focused and provides focus utilities.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

interface PanelFocusState {
  focusedPanelId: string | null;
  setFocusedPanel: (id: string | null) => void;
  isFocused: (id: string) => boolean;
}

// Global focus state (singleton pattern for cross-component access)
let globalFocusedPanelId: string | null = null;
const listeners = new Set<(id: string | null) => void>();

function notifyListeners(id: string | null) {
  globalFocusedPanelId = id;
  listeners.forEach(listener => listener(id));
}

export function usePanelFocus(): PanelFocusState {
  const [focusedPanelId, setFocusedPanelIdState] = useState<string | null>(globalFocusedPanelId);

  useEffect(() => {
    const listener = (id: string | null) => setFocusedPanelIdState(id);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const setFocusedPanel = useCallback((id: string | null) => {
    notifyListeners(id);
  }, []);

  const isFocused = useCallback((id: string) => {
    return focusedPanelId === id;
  }, [focusedPanelId]);

  return { focusedPanelId, setFocusedPanel, isFocused };
}

/**
 * Hook for individual panel focus behavior
 */
export function usePanelFocusable(panelId: string) {
  const { focusedPanelId, setFocusedPanel, isFocused } = usePanelFocus();
  const containerRef = useRef<HTMLDivElement>(null);

  const focus = useCallback(() => {
    setFocusedPanel(panelId);
    containerRef.current?.focus();
  }, [panelId, setFocusedPanel]);

  const blur = useCallback(() => {
    if (focusedPanelId === panelId) {
      setFocusedPanel(null);
    }
  }, [panelId, focusedPanelId, setFocusedPanel]);

  // Handle click to focus
  const handleClick = useCallback(() => {
    focus();
  }, [focus]);

  // Handle blur
  const handleBlur = useCallback((e: React.FocusEvent) => {
    // Only blur if focus is leaving the panel entirely
    if (!containerRef.current?.contains(e.relatedTarget as Node)) {
      blur();
    }
  }, [blur]);

  return {
    containerRef,
    isFocused: isFocused(panelId),
    focus,
    blur,
    handleClick,
    handleBlur,
    focusProps: {
      ref: containerRef,
      tabIndex: 0,
      onClick: handleClick,
      onBlur: handleBlur,
      'data-focused': isFocused(panelId),
      'aria-selected': isFocused(panelId),
    },
  };
}

export default usePanelFocus;
