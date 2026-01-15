/**
 * Sync Store - Cloud sync state management
 *
 * Uses Zustand for managing Cyntra cloud sync state.
 * Tracks sync status, pending changes, and conflicts.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  SyncState,
  SyncConflict,
  IssueDelta,
  WorldDelta,
  RunSummary,
  CloudProjectDto,
} from "@/types";

// =============================================================================
// Types
// =============================================================================

interface SyncStoreState {
  /** Current sync state */
  state: SyncState;
  /** Connected cloud project (null if not linked) */
  cloudProject: CloudProjectDto | null;
  /** Local sync version */
  localVersion: number;
  /** Remote sync version (from last pull) */
  remoteVersion: number;
  /** Last successful sync timestamp */
  lastSyncedAt: string | null;
  /** Pending local changes not yet pushed */
  pendingChanges: {
    issues: IssueDelta[];
    worlds: WorldDelta[];
    runs: RunSummary[];
  };
  /** Unresolved conflicts */
  conflicts: SyncConflict[];
  /** Last error message */
  error: string | null;
  /** Whether sync is enabled for this project */
  syncEnabled: boolean;
}

interface SyncStoreActions {
  // Project linking
  linkProject: (project: CloudProjectDto) => void;
  unlinkProject: () => void;

  // Sync state management
  setSyncState: (state: SyncState) => void;
  setError: (error: string | null) => void;

  // Version tracking
  setVersions: (local: number, remote: number) => void;
  incrementLocalVersion: () => void;

  // Pending changes
  addIssueDelta: (delta: IssueDelta) => void;
  addWorldDelta: (delta: WorldDelta) => void;
  addRunSummary: (run: RunSummary) => void;
  clearPendingChanges: () => void;

  // Conflicts
  setConflicts: (conflicts: SyncConflict[]) => void;
  clearConflicts: () => void;
  resolveConflict: (entityId: string) => void;

  // Sync completed
  syncCompleted: (newVersion: number) => void;

  // Toggle sync
  toggleSync: (enabled: boolean) => void;

  // Reset
  reset: () => void;
}

// =============================================================================
// Initial State
// =============================================================================

const initialState: SyncStoreState = {
  state: "idle",
  cloudProject: null,
  localVersion: 0,
  remoteVersion: 0,
  lastSyncedAt: null,
  pendingChanges: {
    issues: [],
    worlds: [],
    runs: [],
  },
  conflicts: [],
  error: null,
  syncEnabled: false,
};

// =============================================================================
// Store
// =============================================================================

export const useSyncStore = create<SyncStoreState & SyncStoreActions>()(
  persist(
    (set, _get) => ({
      ...initialState,

      // ─────────────────────────────────────────────────────────
      // Project linking
      // ─────────────────────────────────────────────────────────

      linkProject: (project) => {
        set({
          cloudProject: project,
          localVersion: project.syncVersion,
          remoteVersion: project.syncVersion,
          lastSyncedAt: project.lastSyncedAt,
          syncEnabled: project.syncEnabled,
          state: "idle",
          error: null,
        });
      },

      unlinkProject: () => {
        set({
          ...initialState,
        });
      },

      // ─────────────────────────────────────────────────────────
      // Sync state management
      // ─────────────────────────────────────────────────────────

      setSyncState: (state) => {
        set({ state });
      },

      setError: (error) => {
        set({ error, state: error ? "error" : "idle" });
      },

      // ─────────────────────────────────────────────────────────
      // Version tracking
      // ─────────────────────────────────────────────────────────

      setVersions: (local, remote) => {
        set({ localVersion: local, remoteVersion: remote });
      },

      incrementLocalVersion: () => {
        set((state) => ({ localVersion: state.localVersion + 1 }));
      },

      // ─────────────────────────────────────────────────────────
      // Pending changes
      // ─────────────────────────────────────────────────────────

      addIssueDelta: (delta) => {
        set((state) => {
          // Replace existing delta for same issue, or add new
          const existingIndex = state.pendingChanges.issues.findIndex(
            (d) => d.id === delta.id
          );
          const issues =
            existingIndex >= 0
              ? [
                  ...state.pendingChanges.issues.slice(0, existingIndex),
                  delta,
                  ...state.pendingChanges.issues.slice(existingIndex + 1),
                ]
              : [...state.pendingChanges.issues, delta];

          return {
            pendingChanges: { ...state.pendingChanges, issues },
          };
        });
      },

      addWorldDelta: (delta) => {
        set((state) => {
          const existingIndex = state.pendingChanges.worlds.findIndex(
            (d) => d.id === delta.id
          );
          const worlds =
            existingIndex >= 0
              ? [
                  ...state.pendingChanges.worlds.slice(0, existingIndex),
                  delta,
                  ...state.pendingChanges.worlds.slice(existingIndex + 1),
                ]
              : [...state.pendingChanges.worlds, delta];

          return {
            pendingChanges: { ...state.pendingChanges, worlds },
          };
        });
      },

      addRunSummary: (run) => {
        set((state) => {
          const existingIndex = state.pendingChanges.runs.findIndex(
            (r) => r.id === run.id
          );
          const runs =
            existingIndex >= 0
              ? [
                  ...state.pendingChanges.runs.slice(0, existingIndex),
                  run,
                  ...state.pendingChanges.runs.slice(existingIndex + 1),
                ]
              : [...state.pendingChanges.runs, run];

          return {
            pendingChanges: { ...state.pendingChanges, runs },
          };
        });
      },

      clearPendingChanges: () => {
        set({
          pendingChanges: { issues: [], worlds: [], runs: [] },
        });
      },

      // ─────────────────────────────────────────────────────────
      // Conflicts
      // ─────────────────────────────────────────────────────────

      setConflicts: (conflicts) => {
        set({ conflicts });
      },

      clearConflicts: () => {
        set({ conflicts: [] });
      },

      resolveConflict: (entityId) => {
        set((state) => ({
          conflicts: state.conflicts.filter((c) => c.entityId !== entityId),
        }));
      },

      // ─────────────────────────────────────────────────────────
      // Sync completed
      // ─────────────────────────────────────────────────────────

      syncCompleted: (newVersion) => {
        set({
          localVersion: newVersion,
          remoteVersion: newVersion,
          lastSyncedAt: new Date().toISOString(),
          state: "idle",
          error: null,
          pendingChanges: { issues: [], worlds: [], runs: [] },
        });
      },

      // ─────────────────────────────────────────────────────────
      // Toggle sync
      // ─────────────────────────────────────────────────────────

      toggleSync: (enabled) => {
        set({ syncEnabled: enabled });
      },

      // ─────────────────────────────────────────────────────────
      // Reset
      // ─────────────────────────────────────────────────────────

      reset: () => {
        set(initialState);
      },
    }),
    {
      name: "cyntra-sync-store",
      partialize: (state) => ({
        // Only persist essential sync metadata, not pending changes
        cloudProject: state.cloudProject,
        localVersion: state.localVersion,
        remoteVersion: state.remoteVersion,
        lastSyncedAt: state.lastSyncedAt,
        syncEnabled: state.syncEnabled,
      }),
    }
  )
);

// =============================================================================
// Selectors
// =============================================================================

export const selectIsLinked = (state: SyncStoreState) => state.cloudProject !== null;
export const selectHasPendingChanges = (state: SyncStoreState) =>
  state.pendingChanges.issues.length > 0 ||
  state.pendingChanges.worlds.length > 0 ||
  state.pendingChanges.runs.length > 0;
export const selectPendingCount = (state: SyncStoreState) =>
  state.pendingChanges.issues.length +
  state.pendingChanges.worlds.length +
  state.pendingChanges.runs.length;
export const selectHasConflicts = (state: SyncStoreState) => state.conflicts.length > 0;
export const selectIsSyncing = (state: SyncStoreState) => state.state === "syncing";
export const selectNeedsSync = (state: SyncStoreState) =>
  state.localVersion !== state.remoteVersion || selectHasPendingChanges(state);
