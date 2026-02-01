/**
 * useCyntraSync - Cloud sync hook for Cyntra projects
 *
 * Provides sync operations and state management for
 * syncing local Beads issues with the Cyntra cloud.
 * Uses wallet auth from WalletAuthContext for authentication.
 */

import { useCallback, useEffect, useRef } from "react";
import { useSyncStore, selectHasPendingChanges, selectIsSyncing } from "@/state/syncStore";
import { syncService } from "@/services/syncService";
import { toastSuccess, toastError, toastWarning } from "@/state/toastStore";
import { useWalletAuthOptional } from "@/context/WalletAuthContext";
import type {
  CloudProjectDto,
  PushRequest,
  PullRequest,
  IssueDelta,
  WorldDelta,
  RunSummary,
  SyncConflict,
  ConflictResolution,
} from "@/types";

// =============================================================================
// Types
// =============================================================================

export interface UseCyntraSyncOptions {
  /** Enable auto-sync polling */
  autoSync?: boolean;
  /** Auto-sync interval in ms (default: 30000) */
  syncInterval?: number;
  /** Callback when sync completes */
  onSyncComplete?: (success: boolean) => void;
  /** Callback when conflicts detected */
  onConflicts?: (conflicts: SyncConflict[]) => void;
}

export interface UseCyntraSyncReturn {
  // State
  isLinked: boolean;
  isSyncing: boolean;
  hasPendingChanges: boolean;
  pendingCount: number;
  conflicts: SyncConflict[];
  hasConflicts: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  cloudProject: CloudProjectDto | null;
  syncEnabled: boolean;

  // Wallet auth state
  isWalletConnected: boolean;
  walletAddress: string | null;

  // Operations
  linkProject: (projectId: string) => Promise<void>;
  unlinkProject: () => void;
  push: () => Promise<boolean>;
  pull: () => Promise<boolean>;
  sync: () => Promise<boolean>;
  resolveConflict: (entityId: string, resolution: ConflictResolution) => Promise<void>;
  toggleSync: (enabled: boolean) => void;

  // Queue changes
  queueIssueDelta: (delta: IssueDelta) => void;
  queueWorldDelta: (delta: WorldDelta) => void;
  queueRunSummary: (run: RunSummary) => void;
}

// =============================================================================
// Hook
// =============================================================================

const DEFAULT_SYNC_INTERVAL = 30000; // 30 seconds

export function useCyntraSync(options: UseCyntraSyncOptions = {}): UseCyntraSyncReturn {
  const {
    autoSync = false,
    syncInterval = DEFAULT_SYNC_INTERVAL,
    onSyncComplete,
    onConflicts,
  } = options;

  // Store state
  const store = useSyncStore();
  const hasPendingChanges = useSyncStore(selectHasPendingChanges);
  const isSyncing = useSyncStore(selectIsSyncing);

  // Wallet auth state (optional - gracefully handle if outside provider)
  const walletAuth = useWalletAuthOptional();

  // Refs for callbacks
  const onSyncCompleteRef = useRef(onSyncComplete);
  const onConflictsRef = useRef(onConflicts);
  onSyncCompleteRef.current = onSyncComplete;
  onConflictsRef.current = onConflicts;

  // ─────────────────────────────────────────────────────────────
  // Link/Unlink project
  // ─────────────────────────────────────────────────────────────

  const linkProject = useCallback(async (projectId: string) => {
    try {
      store.setSyncState("syncing");
      const project = await syncService.getProject(projectId);
      store.linkProject(project);
      toastSuccess(`Linked to ${project.name}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to link project";
      store.setError(message);
      toastError(message, "Link Failed");
      throw err;
    }
  }, [store]);

  const unlinkProject = useCallback(() => {
    store.unlinkProject();
    toastSuccess("Project unlinked");
  }, [store]);

  // ─────────────────────────────────────────────────────────────
  // Push operation
  // ─────────────────────────────────────────────────────────────

  const push = useCallback(async (): Promise<boolean> => {
    const { cloudProject, pendingChanges, localVersion } = store;

    if (!cloudProject) {
      toastWarning("No project linked");
      return false;
    }

    if (
      pendingChanges.issues.length === 0 &&
      pendingChanges.worlds.length === 0 &&
      pendingChanges.runs.length === 0
    ) {
      return true; // Nothing to push
    }

    try {
      store.setSyncState("syncing");

      const request: PushRequest = {
        projectId: cloudProject.id,
        changes: {
          issues: pendingChanges.issues,
          worlds: pendingChanges.worlds,
          runs: pendingChanges.runs,
        },
        localSyncVersion: localVersion,
      };

      const response = await syncService.push(request);

      if (!response.accepted && response.conflicts && response.conflicts.length > 0) {
        store.setConflicts(response.conflicts);
        store.setSyncState("idle");
        onConflictsRef.current?.(response.conflicts);
        toastWarning(`${response.conflicts.length} conflicts detected`);
        return false;
      }

      store.syncCompleted(response.newSyncVersion);
      const total =
        response.appliedChanges.issues +
        response.appliedChanges.worlds +
        response.appliedChanges.runs;
      toastSuccess(`Pushed ${total} changes`);
      onSyncCompleteRef.current?.(true);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Push failed";
      store.setError(message);
      toastError(message, "Push Failed");
      onSyncCompleteRef.current?.(false);
      return false;
    }
  }, [store]);

  // ─────────────────────────────────────────────────────────────
  // Pull operation
  // ─────────────────────────────────────────────────────────────

  const pull = useCallback(async (): Promise<boolean> => {
    const { cloudProject, localVersion } = store;

    if (!cloudProject) {
      toastWarning("No project linked");
      return false;
    }

    try {
      store.setSyncState("syncing");

      const request: PullRequest = {
        projectId: cloudProject.id,
        lastSyncVersion: localVersion,
      };

      const response = await syncService.pull(request);

      // Update versions
      store.setVersions(response.currentSyncVersion, response.currentSyncVersion);
      store.setSyncState("idle");

      const total =
        response.changes.issues.length +
        response.changes.worlds.length +
        response.changes.assets.length +
        response.changes.runs.length;

      if (total > 0) {
        toastSuccess(`Pulled ${total} changes`);
      }

      onSyncCompleteRef.current?.(true);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Pull failed";
      store.setError(message);
      toastError(message, "Pull Failed");
      onSyncCompleteRef.current?.(false);
      return false;
    }
  }, [store]);

  // ─────────────────────────────────────────────────────────────
  // Full sync (pull then push)
  // ─────────────────────────────────────────────────────────────

  const sync = useCallback(async (): Promise<boolean> => {
    // Pull first to get latest remote state
    const pullSuccess = await pull();
    if (!pullSuccess) return false;

    // Then push local changes
    return push();
  }, [pull, push]);

  // ─────────────────────────────────────────────────────────────
  // Conflict resolution
  // ─────────────────────────────────────────────────────────────

  const resolveConflict = useCallback(
    async (entityId: string, resolution: ConflictResolution) => {
      const { cloudProject, conflicts } = store;

      if (!cloudProject) return;

      const conflict = conflicts.find((c) => c.entityId === entityId);
      if (!conflict) return;

      try {
        await syncService.resolveConflicts({
          projectId: cloudProject.id,
          conflicts: [
            {
              entityType: conflict.entityType,
              entityId: conflict.entityId,
              resolution,
            },
          ],
        });

        store.resolveConflict(entityId);
        toastSuccess("Conflict resolved");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Resolution failed";
        toastError(message);
      }
    },
    [store]
  );

  // ─────────────────────────────────────────────────────────────
  // Queue changes
  // ─────────────────────────────────────────────────────────────

  const queueIssueDelta = useCallback(
    (delta: IssueDelta) => {
      store.addIssueDelta(delta);
    },
    [store]
  );

  const queueWorldDelta = useCallback(
    (delta: WorldDelta) => {
      store.addWorldDelta(delta);
    },
    [store]
  );

  const queueRunSummary = useCallback(
    (run: RunSummary) => {
      store.addRunSummary(run);
    },
    [store]
  );

  // ─────────────────────────────────────────────────────────────
  // Toggle sync
  // ─────────────────────────────────────────────────────────────

  const toggleSync = useCallback(
    (enabled: boolean) => {
      store.toggleSync(enabled);
    },
    [store]
  );

  // ─────────────────────────────────────────────────────────────
  // Auto-sync effect
  // ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!autoSync || !store.syncEnabled || !store.cloudProject) {
      return;
    }

    const interval = setInterval(() => {
      if (!isSyncing && (hasPendingChanges || store.localVersion !== store.remoteVersion)) {
        sync().catch(console.error);
      }
    }, syncInterval);

    return () => clearInterval(interval);
  }, [
    autoSync,
    syncInterval,
    store.syncEnabled,
    store.cloudProject,
    store.localVersion,
    store.remoteVersion,
    isSyncing,
    hasPendingChanges,
    sync,
  ]);

  // ─────────────────────────────────────────────────────────────
  // Return
  // ─────────────────────────────────────────────────────────────

  return {
    // State
    isLinked: store.cloudProject !== null,
    isSyncing,
    hasPendingChanges,
    pendingCount:
      store.pendingChanges.issues.length +
      store.pendingChanges.worlds.length +
      store.pendingChanges.runs.length,
    conflicts: store.conflicts,
    hasConflicts: store.conflicts.length > 0,
    lastSyncedAt: store.lastSyncedAt,
    error: store.error,
    cloudProject: store.cloudProject,
    syncEnabled: store.syncEnabled,

    // Wallet auth state
    isWalletConnected: walletAuth?.isConnected ?? false,
    walletAddress: walletAuth?.address ?? null,

    // Operations
    linkProject,
    unlinkProject,
    push,
    pull,
    sync,
    resolveConflict,
    toggleSync,

    // Queue changes
    queueIssueDelta,
    queueWorldDelta,
    queueRunSummary,
  };
}
