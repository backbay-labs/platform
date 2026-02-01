/**
 * useSelectionPersistence - Persist UI selection state across sessions
 *
 * Persists:
 * - Active terminal session ID
 * - Selected issue ID
 * - Selected run ID
 * - Dashboard view preferences
 */

import { useEffect, useCallback } from "react";
import { useLocalStorage } from "./useLocalStorage";

// =============================================================================
// Storage Keys
// =============================================================================

const STORAGE_KEYS = {
  ACTIVE_TERMINAL: "cyntra:activeTerminal",
  SELECTED_ISSUE: "cyntra:selectedIssue",
  SELECTED_RUN: "cyntra:selectedRun",
  LAST_DASHBOARD_VIEW: "cyntra:lastDashboardView",
  TERMINAL_HISTORY: "cyntra:terminalHistory",
  KERNEL_FILTERS: "cyntra:kernelFilters",
} as const;

// =============================================================================
// Types
// =============================================================================

export interface TerminalHistoryEntry {
  cwd: string;
  label?: string;
  lastUsed: string;
}

export interface KernelFilterState {
  filter: string;
  onlyReady: boolean;
  onlyActiveIssues: boolean;
  eventsForSelectedIssue: boolean;
}

// =============================================================================
// Hooks
// =============================================================================

/**
 * Persist active terminal session ID
 */
export function useActiveTerminalPersistence(): [string | null, (id: string | null) => void] {
  const [stored, setStored] = useLocalStorage<string | null>(
    STORAGE_KEYS.ACTIVE_TERMINAL,
    null
  );
  return [stored, setStored];
}

/**
 * Persist selected issue ID per project
 */
export function useSelectedIssuePersistence(
  projectRoot: string | null
): [string | null, (id: string | null) => void] {
  const key = projectRoot
    ? `${STORAGE_KEYS.SELECTED_ISSUE}:${projectRoot}`
    : STORAGE_KEYS.SELECTED_ISSUE;

  const [stored, setStored] = useLocalStorage<string | null>(key, null);
  return [stored, setStored];
}

/**
 * Persist selected run ID per project
 */
export function useSelectedRunPersistence(
  projectRoot: string | null
): [string | null, (id: string | null) => void] {
  const key = projectRoot
    ? `${STORAGE_KEYS.SELECTED_RUN}:${projectRoot}`
    : STORAGE_KEYS.SELECTED_RUN;

  const [stored, setStored] = useLocalStorage<string | null>(key, null);
  return [stored, setStored];
}

/**
 * Persist last dashboard view
 */
export function useLastDashboardView(): [string, (view: string) => void] {
  const [stored, setStored] = useLocalStorage<string>(
    STORAGE_KEYS.LAST_DASHBOARD_VIEW,
    "kernel"
  );
  return [stored, setStored];
}

/**
 * Terminal history - recent working directories
 */
export function useTerminalHistory(): {
  history: TerminalHistoryEntry[];
  addEntry: (cwd: string, label?: string) => void;
  clearHistory: () => void;
} {
  const [history, setHistory] = useLocalStorage<TerminalHistoryEntry[]>(
    STORAGE_KEYS.TERMINAL_HISTORY,
    []
  );

  const addEntry = useCallback(
    (cwd: string, label?: string) => {
      // Remove existing entry for same cwd
      const filtered = history.filter((e) => e.cwd !== cwd);
      // Add new entry at front
      const entry: TerminalHistoryEntry = {
        cwd,
        label,
        lastUsed: new Date().toISOString(),
      };
      // Keep max 20 entries
      setHistory([entry, ...filtered].slice(0, 20));
    },
    [history, setHistory]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, [setHistory]);

  return { history, addEntry, clearHistory };
}

/**
 * Kernel filter state persistence
 */
export function useKernelFiltersPersistence(
  projectRoot: string | null
): [KernelFilterState, (state: Partial<KernelFilterState>) => void] {
  const key = projectRoot
    ? `${STORAGE_KEYS.KERNEL_FILTERS}:${projectRoot}`
    : STORAGE_KEYS.KERNEL_FILTERS;

  const defaultState: KernelFilterState = {
    filter: "",
    onlyReady: false,
    onlyActiveIssues: false,
    eventsForSelectedIssue: false,
  };

  const [stored, setStored] = useLocalStorage<KernelFilterState>(key, defaultState);

  const updateFilters = useCallback(
    (update: Partial<KernelFilterState>) => {
      setStored({ ...stored, ...update });
    },
    [stored, setStored]
  );

  return [stored, updateFilters];
}

/**
 * Combined persistence hook for dashboard state
 */
export function useDashboardPersistence(projectRoot: string | null) {
  const [activeTerminal, setActiveTerminal] = useActiveTerminalPersistence();
  const [selectedIssue, setSelectedIssue] = useSelectedIssuePersistence(projectRoot);
  const [selectedRun, setSelectedRun] = useSelectedRunPersistence(projectRoot);
  const [lastView, setLastView] = useLastDashboardView();
  const terminalHistory = useTerminalHistory();
  const [kernelFilters, updateKernelFilters] = useKernelFiltersPersistence(projectRoot);

  return {
    // Terminal
    activeTerminal,
    setActiveTerminal,
    terminalHistory,

    // Issue
    selectedIssue,
    setSelectedIssue,

    // Run
    selectedRun,
    setSelectedRun,

    // View
    lastView,
    setLastView,

    // Kernel filters
    kernelFilters,
    updateKernelFilters,
  };
}

/**
 * Sync external state with persistence
 * Use this to restore state on mount and save on change
 */
export function usePersistenceSync<T>(
  externalValue: T,
  persistedValue: T,
  setPersistedValue: (value: T) => void,
  setExternalValue: (value: T) => void
) {
  // Restore from persistence on mount
  useEffect(() => {
    if (persistedValue !== null && persistedValue !== externalValue) {
      setExternalValue(persistedValue);
    }
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync changes to persistence
  useEffect(() => {
    if (externalValue !== persistedValue) {
      setPersistedValue(externalValue);
    }
  }, [externalValue, persistedValue, setPersistedValue]);
}
