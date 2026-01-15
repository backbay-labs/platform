/**
 * Cloud Sync Dashboard Types
 */

export type {
  SyncState,
  SyncConflict,
  CloudProjectDto,
  PushResponse,
  PullResponse,
  SyncStatusResponse,
  IssueDelta,
  WorldDelta,
  RunSummary,
  ConflictResolution,
} from '@/types';

export interface SyncHistoryEntry {
  id: string;
  timestamp: string;
  type: 'push' | 'pull' | 'conflict_resolved' | 'link' | 'unlink';
  status: 'success' | 'failed';
  details: {
    changesCount?: number;
    issuesCount?: number;
    worldsCount?: number;
    runsCount?: number;
    conflictsCount?: number;
    projectName?: string;
    errorMessage?: string;
  };
}

export interface StorageUsage {
  bucket: string;
  usedBytes: number;
  totalBytes?: number;
  fileCount: number;
}

export interface SyncDashboardState {
  history: SyncHistoryEntry[];
  storageUsage: StorageUsage[];
  isRefreshing: boolean;
}
