/**
 * Cyntra sync module DTOs.
 * Type definitions and Elysia validation schemas for sync API.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Enums and constants
// ─────────────────────────────────────────────────────────────

export type ProjectRole = "owner" | "admin" | "editor" | "viewer";
export type IssueStatus = "open" | "in_progress" | "done" | "blocked" | "cancelled";
export type RunStatus = "running" | "success" | "failed" | "cancelled";
export type ConflictResolution = "local-wins" | "remote-wins" | "merge" | "manual";

// ─────────────────────────────────────────────────────────────
// Issue types (mirrors BeadsIssue)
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
  localUpdatedAt: string; // ISO date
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
// Realm types
// ─────────────────────────────────────────────────────────────

export interface RealmDto {
  id: string;
  ownerId: string;
  projectId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  config?: unknown;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRealmInput {
  projectId?: string | null;
  name: string;
  slug: string;
  description?: string | null;
  config?: unknown;
  isPublic?: boolean;
}

// ─────────────────────────────────────────────────────────────
// Activity types
// ─────────────────────────────────────────────────────────────

export interface ActivityDto {
  id: string;
  projectId: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: unknown;
  createdAt: string;
}

export interface LedgerEventInput {
  event_id: string;
  type: string;
  timestamp: string;
  run_id: string;
  step_id?: string | null;
  data?: Record<string, unknown>;
  provider?: string | null;
  source?: string | null;
  trace_id?: string | null;
  span_id?: string | null;
  parent_span_id?: string | null;
}

export interface LedgerIngestRequest {
  projectId: string;
  events: LedgerEventInput[];
}

// ─────────────────────────────────────────────────────────────
// Receipt ingestion types
// ─────────────────────────────────────────────────────────────

export interface ReceiptIngestRequest {
  projectId: string;
  runId: string;
  receipt: Record<string, unknown>;
  attestationUid?: string | null;
  ipfsCid?: string | null;
}

// ─────────────────────────────────────────────────────────────
// Realm asset generation types
// ─────────────────────────────────────────────────────────────

export interface RealmAssetGenerationRequest {
  type: "structure" | "companion" | "terrain";
  prompt: string;
  style: string;
  complexity: number;
  colorHue: number;
  polyBudget?: number;
}

export interface RealmAssetGenerationResult {
  requestId: string;
  success: boolean;
  assetUrl?: string;
  thumbnailUrl?: string;
  metadata?: Record<string, unknown>;
  error?: string;
}

// ─────────────────────────────────────────────────────────────
// World types
// ─────────────────────────────────────────────────────────────

export interface WorldDelta {
  id?: string; // Provided for updates, omitted for creates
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

export interface ProjectDto {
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

// ─────────────────────────────────────────────────────────────
// Elysia validation schemas
// ─────────────────────────────────────────────────────────────

export const ProjectRoleSchema = t.Union([
  t.Literal("owner"),
  t.Literal("admin"),
  t.Literal("editor"),
  t.Literal("viewer"),
]);

export const IssueStatusSchema = t.Union([
  t.Literal("open"),
  t.Literal("in_progress"),
  t.Literal("done"),
  t.Literal("blocked"),
  t.Literal("cancelled"),
]);

export const IssueDeltaSchema = t.Object({
  id: t.String(),
  action: t.Union([t.Literal("create"), t.Literal("update"), t.Literal("delete")]),
  data: t.Optional(t.Object({
    title: t.Optional(t.String({ maxLength: 500 })),
    status: t.Optional(IssueStatusSchema),
    description: t.Optional(t.Nullable(t.String())),
    tags: t.Optional(t.Array(t.String())),
    dkPriority: t.Optional(t.Nullable(t.String())),
    dkRisk: t.Optional(t.Nullable(t.String())),
    dkSize: t.Optional(t.Nullable(t.String())),
    dkToolHint: t.Optional(t.Nullable(t.String())),
    dkSpeculate: t.Optional(t.Boolean()),
    dkEstimatedTokens: t.Optional(t.Nullable(t.Number())),
    dkAttempts: t.Optional(t.Number()),
    dkMaxAttempts: t.Optional(t.Number()),
    ready: t.Optional(t.Boolean()),
    dependsOn: t.Optional(t.Array(t.String())),
  })),
  localUpdatedAt: t.String(),
  localSyncVersion: t.Number(),
});

export const WorldDeltaSchema = t.Object({
  id: t.Optional(t.String()),
  action: t.Union([t.Literal("create"), t.Literal("update"), t.Literal("delete")]),
  data: t.Optional(t.Object({
    name: t.Optional(t.String({ maxLength: 200 })),
    slug: t.Optional(t.String({ maxLength: 100 })),
    description: t.Optional(t.Nullable(t.String())),
    config: t.Optional(t.Unknown()),
    stages: t.Optional(t.Array(t.String())),
    thumbnailUrl: t.Optional(t.Nullable(t.String())),
    isPublic: t.Optional(t.Boolean()),
    isTemplate: t.Optional(t.Boolean()),
  })),
  localUpdatedAt: t.String(),
});

export const RunSummarySchema = t.Object({
  id: t.String(),
  issueId: t.Optional(t.String()),
  command: t.String(),
  mode: t.String(),
  startedAt: t.String(),
  completedAt: t.Optional(t.String()),
  durationMs: t.Optional(t.Number()),
  status: t.Union([
    t.Literal("running"),
    t.Literal("success"),
    t.Literal("failed"),
    t.Literal("cancelled"),
  ]),
  exitCode: t.Optional(t.Number()),
  errorMessage: t.Optional(t.String()),
  issuesProcessed: t.Number(),
  issuesPassed: t.Number(),
  issuesFailed: t.Number(),
  totalTokens: t.Number(),
  totalCostUsd: t.Optional(t.String()),
  toolchainStats: t.Optional(t.Record(t.String(), t.Object({
    tokens: t.Number(),
    cost: t.Number(),
  }))),
});

export const PushRequestSchema = t.Object({
  projectId: t.String(),
  changes: t.Object({
    issues: t.Optional(t.Array(IssueDeltaSchema)),
    worlds: t.Optional(t.Array(WorldDeltaSchema)),
    runs: t.Optional(t.Array(RunSummarySchema)),
  }),
  localSyncVersion: t.Number(),
});

export const PullRequestSchema = t.Object({
  projectId: t.String(),
  lastSyncVersion: t.Number(),
  entityTypes: t.Optional(t.Array(t.Union([
    t.Literal("issues"),
    t.Literal("worlds"),
    t.Literal("assets"),
    t.Literal("runs"),
  ]))),
});

export const ProjectIdParamSchema = t.Object({
  projectId: t.String(),
});

export const CreateProjectSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 200 }),
  slug: t.String({ minLength: 1, maxLength: 100, pattern: "^[a-z0-9-]+$" }),
  description: t.Optional(t.String({ maxLength: 1000 })),
  repoUrl: t.Optional(t.String()),
  defaultBranch: t.Optional(t.String()),
  settings: t.Optional(t.Unknown()),
});

export const UpdateProjectSchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 200 })),
  description: t.Optional(t.String({ maxLength: 1000 })),
  repoUrl: t.Optional(t.String()),
  defaultBranch: t.Optional(t.String()),
  syncEnabled: t.Optional(t.Boolean()),
  settings: t.Optional(t.Unknown()),
});

export const ResolveConflictSchema = t.Object({
  projectId: t.String(),
  conflicts: t.Array(t.Object({
    entityType: t.Union([t.Literal("issue"), t.Literal("world"), t.Literal("asset")]),
    entityId: t.String(),
    resolution: t.Union([
      t.Literal("local-wins"),
      t.Literal("remote-wins"),
      t.Literal("merge"),
    ]),
    mergedData: t.Optional(t.Unknown()),
  })),
});

export const RealmIdParamSchema = t.Object({
  realmId: t.String(),
});

export const RealmListQuerySchema = t.Object({
  projectId: t.Optional(t.String()),
});

export const RequestIdParamSchema = t.Object({
  requestId: t.String(),
});

export const RealmAssetCacheParamSchema = t.Object({
  type: t.Union([t.Literal("structure"), t.Literal("companion"), t.Literal("terrain")]),
  id: t.String(),
});

export const CreateRealmSchema = t.Object({
  projectId: t.Optional(t.Nullable(t.String())),
  name: t.String({ minLength: 1, maxLength: 200 }),
  slug: t.String({ minLength: 1, maxLength: 100, pattern: "^[a-z0-9-]+$" }),
  description: t.Optional(t.Nullable(t.String({ maxLength: 1000 }))),
  config: t.Optional(t.Unknown()),
  isPublic: t.Optional(t.Boolean()),
});

export const ActivityQuerySchema = t.Object({
  limit: t.Optional(
    t.Union([
      t.Number({ minimum: 1, maximum: 200 }),
      t.String({ pattern: "^[0-9]+$" }),
    ])
  ),
});

export const LedgerEventSchema = t.Object({
  event_id: t.String(),
  type: t.String(),
  timestamp: t.String(),
  run_id: t.String(),
  step_id: t.Optional(t.Nullable(t.String())),
  data: t.Optional(t.Record(t.String(), t.Unknown())),
  provider: t.Optional(t.Nullable(t.String())),
  source: t.Optional(t.Nullable(t.String())),
  trace_id: t.Optional(t.Nullable(t.String())),
  span_id: t.Optional(t.Nullable(t.String())),
  parent_span_id: t.Optional(t.Nullable(t.String())),
});

export const LedgerIngestSchema = t.Object({
  projectId: t.String(),
  events: t.Array(LedgerEventSchema),
});

export const ReceiptIngestSchema = t.Object({
  projectId: t.String(),
  runId: t.String(),
  receipt: t.Record(t.String(), t.Unknown()),
  attestationUid: t.Optional(t.Nullable(t.String())),
  ipfsCid: t.Optional(t.Nullable(t.String())),
});

export const RealmAssetGenerationSchema = t.Object({
  type: t.Union([t.Literal("structure"), t.Literal("companion"), t.Literal("terrain")]),
  prompt: t.String({ minLength: 1, maxLength: 2000 }),
  style: t.String({ minLength: 1, maxLength: 100 }),
  complexity: t.Number({ minimum: 0, maximum: 1 }),
  colorHue: t.Number({ minimum: 0, maximum: 360 }),
  polyBudget: t.Optional(t.Number({ minimum: 0 })),
});
