/**
 * useShellShortcuts - Global keyboard shortcuts for shell navigation
 *
 * Mode shortcuts (when new mode rail enabled):
 * - Cmd+Shift+1: Dashboard mode
 * - Cmd+Shift+2: Workshop mode
 * - Cmd+Shift+3: Library mode
 * - Cmd+Shift+4: Syndicate mode
 *
 * Agent shortcuts:
 * - Cmd+Shift+A: Open Kernel Agent chat capsule
 */
import { useEffect, useCallback } from "react";
import type { ShellMode } from "../modes/types";

// Dashboard view mapping for quick number key navigation
const DASHBOARD_VIEW_KEYS: Record<string, string> = {
  "1": "kernel",
  "2": "terminals",
  "3": "runs",
  "4": "projects",
};

export interface ShellShortcutHandlers {
  onNewSession?: () => void;
  onOpenPalette?: () => void;
  onFocusNavigator?: (seed?: string) => void;
  onSelectSessionByIndex?: (index: number) => void;
  onNextApp?: () => void;
  onPrevApp?: () => void;
  /** Navigate directly to an app/view by ID */
  onSelectApp?: (appId: string) => void;
  /** Mode switching (new mode rail) */
  onSwitchMode?: (mode: ShellMode) => void;
  /** Open kernel agent chat capsule */
  onOpenKernelAgent?: () => void;
}

export function useShellShortcuts(handlers: ShellShortcutHandlers) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Don't capture if typing in input
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
        return;
      }

      const isMeta = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      // Cmd+N: New session
      if (isMeta && key === "n") {
        e.preventDefault();
        handlers.onNewSession?.();
        return;
      }

      // Cmd+Shift+K: Open command palette directly
      if (isMeta && e.shiftKey && key === "k") {
        e.preventDefault();
        handlers.onOpenPalette?.();
        return;
      }

      // Cmd+Shift+A: Open kernel agent chat
      if (isMeta && e.shiftKey && key === "a") {
        e.preventDefault();
        handlers.onOpenKernelAgent?.();
        return;
      }

      // Cmd+K or "/": Focus navigator (fallback to command palette)
      if ((isMeta && key === "k") || (!isMeta && key === "/")) {
        e.preventDefault();
        if (handlers.onFocusNavigator) {
          handlers.onFocusNavigator(key === "/" ? "/" : undefined);
        } else {
          handlers.onOpenPalette?.();
        }
        return;
      }

      // Number keys 1-4 (without modifier): Dashboard view quick nav
      if (!isMeta && !e.shiftKey && DASHBOARD_VIEW_KEYS[key] && handlers.onSelectApp) {
        e.preventDefault();
        handlers.onSelectApp(DASHBOARD_VIEW_KEYS[key]);
        return;
      }

      // Cmd+1-9: Select session by index
      if (isMeta && key >= "1" && key <= "9") {
        e.preventDefault();
        const index = parseInt(key, 10) - 1;
        handlers.onSelectSessionByIndex?.(index);
        return;
      }

      // Cmd+[: Previous app
      if (isMeta && key === "[") {
        e.preventDefault();
        handlers.onPrevApp?.();
        return;
      }

      // Cmd+]: Next app
      if (isMeta && key === "]") {
        e.preventDefault();
        handlers.onNextApp?.();
        return;
      }

      // Mode switching with Cmd+Shift+1/2/3/4
      if (isMeta && e.shiftKey && handlers.onSwitchMode) {
        const modeMap: Record<string, ShellMode> = {
          "1": "dashboard",
          "!": "dashboard", // Shift+1 = ! on US keyboards
          "2": "workshop",
          "@": "workshop", // Shift+2 = @ on US keyboards
          "3": "library",
          "#": "library", // Shift+3 = # on US keyboards
          "4": "syndicate",
          "$": "syndicate", // Shift+4 = $ on US keyboards
        };
        const mode = modeMap[e.key];
        if (mode) {
          e.preventDefault();
          handlers.onSwitchMode(mode);
          return;
        }
      }
    },
    [handlers]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);
}
