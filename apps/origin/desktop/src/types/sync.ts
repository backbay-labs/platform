/**
 * Cyntra cloud sync types
 * Mirrors BFF cyntra module DTOs for type-safe sync operations
 */

// ─────────────────────────────────────────────────────────────
// Enums and constants
// ─────────────────────────────────────────────────────────────

export type ProjectRole = "owner" | "admin" | "editor" | "viewer";
export type IssueStatus = "open" | "in_progress" | "done" | "blocked" | "cancelled";
export type RunStatus = "running" | "success" | "failed" | "cancelled";
export type ConflictResolution = "local-wins" | "remote-wins" | "merge" | "manual";

// ─────────────────────────────────────────────────────────────
// Issue types
// ─────────────────────────────────────────────────────────────

export interface IssueDelta {
  id: string;
  action: "create" | "update" | "delete";
  data?: {
    title?: string;
    status?: IssueStatus;
    description?: string | null;
    tags?: string[];
    dkPriority?: string | null;
    dkRisk?: string | null;
    dkSize?: string | null;
    dkToolHint?: string | null;
    dkSpeculate?: boolean;
    dkEstimatedTokens?: number | null;
    dkAttempts?: number;
    dkMaxAttempts?: number;
    ready?: boolean;
    dependsOn?: string[];
  };
  localUpdatedAt: string;
  localSyncVersion: number;
}

export interface IssueDto {
  id: string;
  projectId: string;
  title: string;
  status: IssueStatus;
  description: string | null;
  tags: string[];
  dkPriority: string | null;
  dkRisk: string | null;
  dkSize: string | null;
  dkToolHint: string | null;
  dkSpeculate: boolean;
  dkEstimatedTokens: number | null;
  dkAttempts: number;
  dkMaxAttempts: number;
  ready: boolean;
  syncVersion: number;
  localUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dependsOn: string[];
}

// ─────────────────────────────────────────────────────────────
// Run types
// ─────────────────────────────────────────────────────────────

export interface RunSummary {
  id: string;
  issueId?: string;
  command: string;
  mode: string;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  status: RunStatus;
  exitCode?: number;
  errorMessage?: string;
  issuesProcessed: number;
  issuesPassed: number;
  issuesFailed: number;
  totalTokens: number;
  totalCostUsd?: string;
  toolchainStats?: Record<string, { tokens: number; cost: number }>;
}

// ─────────────────────────────────────────────────────────────
// World types
// ─────────────────────────────────────────────────────────────

export interface WorldDelta {
  id?: string;
  action: "create" | "update" | "delete";
  data?: {
    name?: string;
    slug?: string;
    description?: string | null;
    config?: unknown;
    stages?: string[];
    thumbnailUrl?: string | null;
    isPublic?: boolean;
    isTemplate?: boolean;
  };
  localUpdatedAt: string;
}

export interface WorldDto {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  description: string | null;
  config: unknown;
  stages: string[];
  thumbnailUrl: string | null;
  totalBuilds: number;
  successfulBuilds: number;
  lastBuildAt: string | null;
  isPublic: boolean;
  isTemplate: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

// ─────────────────────────────────────────────────────────────
// Asset types
// ─────────────────────────────────────────────────────────────

export interface AssetMetadataDto {
  id: string;
  worldId: string | null;
  name: string;
  slug: string;
  description: string | null;
  tags: string[];
  category: string;
  glbUrl: string;
  thumbnailUrl: string | null;
  polyCount: number | null;
  textureResolution: string | null;
  hasAnimations: boolean;
  hasRigging: boolean;
  qualityScore: number | null;
  godotCompatible: boolean;
  godotPackageUrl: string | null;
  isPublic: boolean;
  license: string;
  downloadCount: number;
  createdAt: string;
  updatedAt: string;
}

// ─────────────────────────────────────────────────────────────
// Conflict types
// ─────────────────────────────────────────────────────────────

export interface JsonPatch {
  op: "add" | "remove" | "replace";
  path: string;
  value?: unknown;
}

export interface SyncConflict {
  entityType: "issue" | "world" | "asset";
  entityId: string;
  localVersion: number;
  remoteVersion: number;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  localChanges: JsonPatch[];
  remoteChanges: JsonPatch[];
}

// ─────────────────────────────────────────────────────────────
// Push/Pull request/response types
// ─────────────────────────────────────────────────────────────

export interface PushRequest {
  projectId: string;
  changes: {
    issues?: IssueDelta[];
    worlds?: WorldDelta[];
    runs?: RunSummary[];
  };
  localSyncVersion: number;
}

export interface PushResponse {
  accepted: boolean;
  conflicts?: SyncConflict[];
  newSyncVersion: number;
  appliedChanges: {
    issues: number;
    worlds: number;
    runs: number;
  };
}

export interface PullRequest {
  projectId: string;
  lastSyncVersion: number;
  entityTypes?: ("issues" | "worlds" | "assets" | "runs")[];
}

export interface PullResponse {
  changes: {
    issues: IssueDto[];
    worlds: WorldDto[];
    assets: AssetMetadataDto[];
    runs: RunSummary[];
  };
  currentSyncVersion: number;
  hasMore: boolean;
  nextCursor?: string;
}

export interface SyncStatusResponse {
  projectId: string;
  lastSyncedAt: string | null;
  localVersion: number;
  remoteVersion: number;
  pendingChanges: number;
  conflicts: number;
}

// ─────────────────────────────────────────────────────────────
// Project types
// ─────────────────────────────────────────────────────────────

export interface CloudProjectDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  repoUrl: string | null;
  defaultBranch: string;
  syncEnabled: boolean;
  syncVersion: number;
  lastSyncedAt: string | null;
  settings: unknown;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  role: ProjectRole;
}

export interface CreateProjectInput {
  name: string;
  slug: string;
  description?: string;
  repoUrl?: string;
  defaultBranch?: string;
  settings?: unknown;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  repoUrl?: string;
  defaultBranch?: string;
  syncEnabled?: boolean;
  settings?: unknown;
}

export interface ResolveConflictInput {
  projectId: string;
  conflicts: Array<{
    entityType: "issue" | "world" | "asset";
    entityId: string;
    resolution: ConflictResolution;
    mergedData?: unknown;
  }>;
}

// ─────────────────────────────────────────────────────────────
// Sync state types (for local state management)
// ─────────────────────────────────────────────────────────────

export type SyncState = "idle" | "syncing" | "error" | "offline";

export interface SyncStoreState {
  /** Current sync state */
  state: SyncState;
  /** Connected cloud project ID (null if not linked) */
  cloudProjectId: string | null;
  /** Local sync version */
  localVersion: number;
  /** Remote sync version */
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
}
