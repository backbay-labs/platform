/**
 * useDashboardShortcuts - Global keyboard shortcuts for dashboard navigation
 *
 * Shortcuts:
 * - 1-4: Navigate to dashboard views (Kernel, Terminals, Runs, Projects)
 * - Cmd/Ctrl+K: Open command palette / search
 * - Cmd/Ctrl+N: New item (context-dependent)
 * - Cmd/Ctrl+R: Refresh current view
 * - Escape: Close modals / clear selection
 *
 * All shortcuts require no active input focus (except Escape).
 */

import { useEffect, useCallback, useRef } from "react";

// =============================================================================
// Types
// =============================================================================

export type DashboardView = "kernel" | "terminals" | "runs" | "projects";

export interface ShortcutHandlers {
  /** Navigate to a dashboard view */
  onNavigate?: (view: DashboardView) => void;
  /** Open command palette / search */
  onSearch?: () => void;
  /** Create new item (context-dependent) */
  onNew?: () => void;
  /** Refresh current view */
  onRefresh?: () => void;
  /** Escape pressed */
  onEscape?: () => void;
  /** Custom shortcuts: key -> handler */
  custom?: Record<string, () => void>;
}

export interface DashboardShortcutsOptions {
  /** Enable shortcuts (default: true) */
  enabled?: boolean;
  /** Enable number key navigation (default: true) */
  enableNumberNav?: boolean;
  /** Prevent default on handled shortcuts (default: true) */
  preventDefault?: boolean;
}

// =============================================================================
// View Mapping
// =============================================================================

const VIEW_KEYS: Record<string, DashboardView> = {
  "1": "kernel",
  "2": "terminals",
  "3": "runs",
  "4": "projects",
};

// =============================================================================
// Hook
// =============================================================================

export function useDashboardShortcuts(
  handlers: ShortcutHandlers,
  options: DashboardShortcutsOptions = {}
): void {
  const { enabled = true, enableNumberNav = true, preventDefault = true } = options;

  // Store handlers in ref to avoid re-registering on every render
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const handlers = handlersRef.current;
      const isMod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      // Check if focus is in an input/textarea
      const target = event.target as HTMLElement;
      const isInputFocused =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;

      // Escape always works
      if (key === "escape") {
        handlers.onEscape?.();
        if (preventDefault) event.preventDefault();
        return;
      }

      // Don't handle other shortcuts if input is focused
      if (isInputFocused) return;

      // Number keys for view navigation (1-4)
      if (enableNumberNav && VIEW_KEYS[event.key] && !isMod) {
        handlers.onNavigate?.(VIEW_KEYS[event.key]);
        if (preventDefault) event.preventDefault();
        return;
      }

      // Cmd/Ctrl+K: Search / command palette
      if (isMod && key === "k") {
        handlers.onSearch?.();
        if (preventDefault) event.preventDefault();
        return;
      }

      // Cmd/Ctrl+N: New item
      if (isMod && key === "n") {
        handlers.onNew?.();
        if (preventDefault) event.preventDefault();
        return;
      }

      // Cmd/Ctrl+R: Refresh (but let browser refresh through with Shift)
      if (isMod && key === "r" && !event.shiftKey) {
        handlers.onRefresh?.();
        if (preventDefault) event.preventDefault();
        return;
      }

      // "/" for search (vim-style)
      if (key === "/" && !isMod) {
        handlers.onSearch?.();
        if (preventDefault) event.preventDefault();
        return;
      }

      // Custom shortcuts
      if (handlers.custom) {
        const customHandler = handlers.custom[key];
        if (customHandler && !isMod) {
          customHandler();
          if (preventDefault) event.preventDefault();
          return;
        }

        // Check for mod+key custom shortcuts
        const modKey = isMod ? `mod+${key}` : null;
        if (modKey && handlers.custom[modKey]) {
          handlers.custom[modKey]();
          if (preventDefault) event.preventDefault();
          return;
        }
      }
    },
    [enableNumberNav, preventDefault]
  );

  useEffect(() => {
    if (!enabled) return;

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, handleKeyDown]);
}

/**
 * Hook for displaying keyboard shortcut hints
 */
export function useShortcutHints(): Record<string, string> {
  const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";

  return {
    kernel: "1",
    terminals: "2",
    runs: "3",
    projects: "4",
    search: `${mod}K or /`,
    new: `${mod}N`,
    refresh: `${mod}R`,
    escape: "Esc",
  };
}
