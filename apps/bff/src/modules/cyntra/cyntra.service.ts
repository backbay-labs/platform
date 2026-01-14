/**
 * Cyntra sync module service.
 * Business logic for sync operations, conflict detection, and project management.
 */
import { cyntraRepository } from "./cyntra.repository";
import { NotFoundError, ForbiddenError, ConflictError } from "../../core/errors";
import { logger } from "../../core/logger";
import { env } from "../../lib/env";
import { canonicalize, sha256 } from "@glia/membrane";
import { randomUUID } from "crypto";
import type {
  ProjectRole,
  ProjectDto,
  CreateProjectInput,
  UpdateProjectInput,
  PushRequest,
  PushResponse,
  PullRequest,
  PullResponse,
  SyncStatusResponse,
  SyncConflict,
  IssueDelta,
  IssueDto,
  WorldDto,
  AssetMetadataDto,
  RunSummary,
  CreateRealmInput,
  RealmDto,
  ActivityDto,
  LedgerEventInput,
  LedgerIngestRequest,
  ReceiptIngestRequest,
  RealmAssetGenerationRequest,
  RealmAssetGenerationResult,
  JsonPatch,
} from "./cyntra.dto";

// ─────────────────────────────────────────────────────────────
// Permission helpers
// ─────────────────────────────────────────────────────────────

const ROLE_HIERARCHY: Record<ProjectRole, number> = {
  viewer: 0,
  editor: 1,
  admin: 2,
  owner: 3,
};

function hasMinRole(userRole: ProjectRole, requiredRole: ProjectRole): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

async function requireProjectAccess(
  projectId: string,
  userId: string,
  minRole: ProjectRole = "viewer"
): Promise<ProjectRole> {
  const role = await cyntraRepository.getUserProjectRole(projectId, userId);
  if (!role) {
    throw new ForbiddenError("You don't have access to this project");
  }
  if (!hasMinRole(role, minRole)) {
    throw new ForbiddenError(`This action requires ${minRole} role or higher`);
  }
  return role;
}

// ─────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────

export const cyntraService = {
  // ─────────────────────────────────────────────────────────────
  // Projects
  // ─────────────────────────────────────────────────────────────

  async listProjects(userId: string): Promise<ProjectDto[]> {
    const memberships = await cyntraRepository.findProjectsByUser(userId);

    return memberships.map((m) => ({
      id: m.project.id,
      name: m.project.name,
      slug: m.project.slug,
      description: m.project.description,
      repoUrl: m.project.repoUrl,
      defaultBranch: m.project.defaultBranch,
      syncEnabled: m.project.syncEnabled,
      syncVersion: m.project.syncVersion,
      lastSyncedAt: m.project.lastSyncedAt?.toISOString() ?? null,
      settings: m.project.settings,
      isArchived: m.project.isArchived,
      createdAt: m.project.createdAt.toISOString(),
      updatedAt: m.project.updatedAt.toISOString(),
      memberCount: m.project._count.members,
      role: m.role as ProjectRole,
    }));
  },

  async getProject(projectId: string, userId: string): Promise<ProjectDto> {
    const role = await requireProjectAccess(projectId, userId);
    const project = await cyntraRepository.findProjectById(projectId);

    if (!project) {
      throw new NotFoundError("Project", projectId);
    }

    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      repoUrl: project.repoUrl,
      defaultBranch: project.defaultBranch,
      syncEnabled: project.syncEnabled,
      syncVersion: project.syncVersion,
      lastSyncedAt: project.lastSyncedAt?.toISOString() ?? null,
      settings: project.settings,
      isArchived: project.isArchived,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
      memberCount: project._count.members,
      role,
    };
  },

  async createProject(userId: string, input: CreateProjectInput): Promise<ProjectDto> {
    // Check for slug uniqueness
    const existing = await cyntraRepository.findProjectBySlug(input.slug);
    if (existing) {
      throw new ConflictError(`Project with slug '${input.slug}' already exists`);
    }

    const project = await cyntraRepository.createProject(userId, input);

    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      repoUrl: project.repoUrl,
      defaultBranch: project.defaultBranch,
      syncEnabled: project.syncEnabled,
      syncVersion: project.syncVersion,
      lastSyncedAt: project.lastSyncedAt?.toISOString() ?? null,
      settings: project.settings,
      isArchived: project.isArchived,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
      memberCount: 1,
      role: "owner",
    };
  },

  async updateProject(
    projectId: string,
    userId: string,
    input: UpdateProjectInput
  ): Promise<ProjectDto> {
    const role = await requireProjectAccess(projectId, userId, "admin");
    const project = await cyntraRepository.updateProject(projectId, input);

    return {
      id: project.id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      repoUrl: project.repoUrl,
      defaultBranch: project.defaultBranch,
      syncEnabled: project.syncEnabled,
      syncVersion: project.syncVersion,
      lastSyncedAt: project.lastSyncedAt?.toISOString() ?? null,
      settings: project.settings,
      isArchived: project.isArchived,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
      memberCount: 0, // Will be filled by caller if needed
      role,
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Sync Status
  // ─────────────────────────────────────────────────────────────

  async getSyncStatus(projectId: string, userId: string): Promise<SyncStatusResponse> {
    await requireProjectAccess(projectId, userId);
    const project = await cyntraRepository.findProjectById(projectId);

    if (!project) {
      throw new NotFoundError("Project", projectId);
    }

    return {
      projectId,
      lastSyncedAt: project.lastSyncedAt?.toISOString() ?? null,
      localVersion: 0, // Client will provide this
      remoteVersion: project.syncVersion,
      pendingChanges: 0, // Client will calculate this
      conflicts: 0, // Detected during push
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Push (Local → Cloud)
  // ─────────────────────────────────────────────────────────────

  async push(userId: string, request: PushRequest): Promise<PushResponse> {
    const { projectId, changes, localSyncVersion } = request;

    // Verify access
    await requireProjectAccess(projectId, userId, "editor");

    // Get current project state
    const project = await cyntraRepository.findProjectById(projectId);
    if (!project) {
      throw new NotFoundError("Project", projectId);
    }

    // Check for version conflict
    if (localSyncVersion < project.syncVersion) {
      // Client is behind - need to pull first
      const conflicts = await this.detectConflicts(projectId, changes);
      if (conflicts.length > 0) {
        return {
          accepted: false,
          conflicts,
          newSyncVersion: project.syncVersion,
          appliedChanges: { issues: 0, worlds: 0, runs: 0 },
        };
      }
    }

    // Apply changes
    const appliedChanges = { issues: 0, worlds: 0, runs: 0 };

    // Apply issue changes
    if (changes.issues && changes.issues.length > 0) {
      for (const delta of changes.issues) {
        const result = await cyntraRepository.upsertIssue(
          projectId,
          delta,
          project.syncVersion + 1
        );
        if (result && delta.data?.dependsOn) {
          await cyntraRepository.syncIssueDependencies(delta.id, delta.data.dependsOn);
        }
        appliedChanges.issues++;

        // Log activity
        await cyntraRepository.logActivity(
          projectId,
          userId,
          `issue.${delta.action}`,
          "issue",
          delta.id,
          { title: delta.data?.title }
        );
      }
    }

    // Apply world changes
    if (changes.worlds && changes.worlds.length > 0) {
      for (const delta of changes.worlds) {
        await cyntraRepository.upsertWorld(projectId, delta);
        appliedChanges.worlds++;

        // Log activity
        await cyntraRepository.logActivity(
          projectId,
          userId,
          `world.${delta.action}`,
          "world",
          delta.id ?? "new",
          { name: delta.data?.name }
        );
      }
    }

    // Apply run summaries (append-only)
    if (changes.runs && changes.runs.length > 0) {
      for (const run of changes.runs) {
        await cyntraRepository.upsertRun(projectId, run);
        appliedChanges.runs++;
      }
    }

    // Increment sync version
    const updatedProject = await cyntraRepository.incrementSyncVersion(projectId);

    return {
      accepted: true,
      newSyncVersion: updatedProject.syncVersion,
      appliedChanges,
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Pull (Cloud → Local)
  // ─────────────────────────────────────────────────────────────

  async pull(userId: string, request: PullRequest): Promise<PullResponse> {
    const { projectId, lastSyncVersion, entityTypes } = request;

    // Verify access
    await requireProjectAccess(projectId, userId);

    const project = await cyntraRepository.findProjectById(projectId);
    if (!project) {
      throw new NotFoundError("Project", projectId);
    }

    const changes: PullResponse["changes"] = {
      issues: [],
      worlds: [],
      assets: [],
      runs: [],
    };

    const typesToFetch = entityTypes ?? ["issues", "worlds", "assets", "runs"];

    // Fetch issues changed since lastSyncVersion
    if (typesToFetch.includes("issues")) {
      const issues = await cyntraRepository.findIssuesByProject(projectId, lastSyncVersion);
      changes.issues = issues.map((issue) => this.mapIssueToDto(issue));
    }

    // Fetch worlds
    if (typesToFetch.includes("worlds")) {
      const worlds = await cyntraRepository.findWorldsByProject(projectId);
      changes.worlds = worlds.map((world) => this.mapWorldToDto(world));
    }

    // Fetch public assets for this project's worlds
    if (typesToFetch.includes("assets")) {
      const assets = await cyntraRepository.findPublicAssets(50, 0);
      changes.assets = assets.map((asset) => this.mapAssetToDto(asset));
    }

    // Fetch recent runs
    if (typesToFetch.includes("runs")) {
      const runs = await cyntraRepository.findRunsByProject(projectId, lastSyncVersion, 50);
      changes.runs = runs.map((run) => this.mapRunToDto(run));
    }

    return {
      changes,
      currentSyncVersion: project.syncVersion,
      hasMore: false, // Pagination not implemented yet
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Realms
  // ─────────────────────────────────────────────────────────────

  async listRealms(
    userId: string,
    projectId?: string | null
  ): Promise<RealmDto[]> {
    if (projectId) {
      await requireProjectAccess(projectId, userId);
    }

    const realms = await cyntraRepository.listRealmsByOwner(userId, projectId ?? undefined);
    return realms.map((realm) => this.mapRealmToDto(realm));
  },

  async getRealm(realmId: string, userId: string): Promise<RealmDto> {
    const realm = await cyntraRepository.findRealmById(realmId);
    if (!realm) {
      throw new NotFoundError("Realm", realmId);
    }

    if (realm.ownerId !== userId && !realm.isPublic) {
      throw new ForbiddenError("You don't have access to this realm");
    }

    return this.mapRealmToDto(realm);
  },

  async createRealm(userId: string, input: CreateRealmInput): Promise<RealmDto> {
    if (input.projectId) {
      await requireProjectAccess(input.projectId, userId, "viewer");
    }

    const existing = await cyntraRepository.findRealmBySlug(userId, input.slug);
    if (existing) {
      throw new ConflictError(`Realm with slug '${input.slug}' already exists`);
    }

    const realm = await cyntraRepository.createRealm(userId, input);
    return this.mapRealmToDto(realm);
  },

  // ─────────────────────────────────────────────────────────────
  // Activity + Ledger ingestion
  // ─────────────────────────────────────────────────────────────

  async listActivity(
    userId: string,
    projectId: string,
    limit = 50
  ): Promise<ActivityDto[]> {
    await requireProjectAccess(projectId, userId);
    const activities = await cyntraRepository.listActivityByProject(projectId, limit);
    return activities.map((activity) => this.mapActivityToDto(activity));
  },

  async ingestLedgerEvents(
    userId: string,
    request: LedgerIngestRequest
  ): Promise<{ ingested: number }> {
    await requireProjectAccess(request.projectId, userId, "editor");

    const entries = request.events
      .map((event) => this.mapLedgerEventToActivity(request.projectId, event))
      .filter(
        (
          entry
        ): entry is {
          projectId: string;
          userId: string | null;
          action: string;
          entityType: string;
          entityId: string;
          metadata: Record<string, unknown>;
          createdAt?: Date;
        } => entry !== null
      );

    await cyntraRepository.logActivities(entries);
    return { ingested: entries.length };
  },

  // ─────────────────────────────────────────────────────────────
  // Receipt ingestion
  // ─────────────────────────────────────────────────────────────

  async ingestReceipt(
    userId: string,
    request: ReceiptIngestRequest
  ): Promise<{ receiptId: string; receiptHash: string; attestationValid?: boolean }> {
    await requireProjectAccess(request.projectId, userId, "editor");

    const run = await cyntraRepository.findRunById(request.runId);
    if (!run) {
      throw new NotFoundError("Run", request.runId);
    }
    if (run.projectId !== request.projectId) {
      throw new ForbiddenError("Run does not belong to this project");
    }

    const receipt = request.receipt;
    if (!receipt || typeof receipt !== "object") {
      throw new ConflictError("Invalid receipt payload");
    }

    const receiptRunId = (receipt as { run?: { id?: string } }).run?.id;
    if (receiptRunId && receiptRunId !== request.runId) {
      throw new ConflictError("Receipt run ID does not match request run ID");
    }

    const receiptId =
      (receipt as { receipt_id?: string }).receipt_id ||
      receiptRunId ||
      request.runId;
    const receiptHash = await sha256(canonicalize(receipt));

    let attestationValid: boolean | undefined;
    if (request.attestationUid) {
      try {
        const response = await fetch(
          `${env.MEMBRANE_URL}/verify/${request.attestationUid}`
        );
        if (response.ok) {
          const result = (await response.json()) as { valid?: boolean };
          attestationValid = result.valid ?? false;
        } else {
          attestationValid = false;
        }
      } catch (error) {
        attestationValid = false;
        logger.warn("Receipt attestation verify failed", {
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    await cyntraRepository.updateRunReceipt(request.runId, {
      receiptId,
      receiptHash,
      receiptJson: receipt,
      attestationUid: request.attestationUid ?? null,
      ipfsCid: request.ipfsCid ?? null,
    });

    await cyntraRepository.logActivity(
      request.projectId,
      userId,
      "receipt.ingested",
      "run",
      request.runId,
      {
        receiptId,
        receiptHash,
        attestationUid: request.attestationUid ?? null,
        ipfsCid: request.ipfsCid ?? null,
        attestationValid,
      }
    );

    return { receiptId, receiptHash, attestationValid };
  },

  // ─────────────────────────────────────────────────────────────
  // Realm asset generation (stub)
  // ─────────────────────────────────────────────────────────────

  async generateRealmAsset(
    _userId: string,
    _request: RealmAssetGenerationRequest
  ): Promise<RealmAssetGenerationResult> {
    return {
      requestId: randomUUID(),
      success: false,
      error: "Realm asset generator not configured",
    };
  },

  async getRealmAssetStatus(requestId: string): Promise<{
    status: "pending" | "in_progress" | "completed" | "failed";
    result?: RealmAssetGenerationResult;
    position?: number;
  }> {
    return {
      status: "failed",
      result: {
        requestId,
        success: false,
        error: "Realm asset generator not configured",
      },
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Conflict Detection
  // ─────────────────────────────────────────────────────────────

  async detectConflicts(
    projectId: string,
    changes: PushRequest["changes"]
  ): Promise<SyncConflict[]> {
    const conflicts: SyncConflict[] = [];

    // Check issue conflicts
    if (changes.issues) {
      for (const delta of changes.issues) {
        if (delta.action === "create") continue; // No conflict for creates

        const remoteIssue = await cyntraRepository.findIssueById(delta.id);
        if (!remoteIssue) continue; // Deleted remotely

        // Check if remote was updated after local
        const localUpdated = new Date(delta.localUpdatedAt);
        const remoteUpdated = remoteIssue.updatedAt;

        if (remoteUpdated > localUpdated && remoteIssue.syncVersion > delta.localSyncVersion) {
          // Potential conflict - compute changes
          const conflict = this.computeIssueConflict(delta, remoteIssue);
          if (conflict) {
            conflicts.push(conflict);
          }
        }
      }
    }

    return conflicts;
  },

  computeIssueConflict(
    localDelta: IssueDelta,
    remoteIssue: {
      id: string;
      syncVersion: number;
      updatedAt: Date;
      title: string;
      status: string;
      description: string | null;
      tags: string[];
      ready: boolean;
    }
  ): SyncConflict | null {
    const localChanges: JsonPatch[] = [];
    const remoteChanges: JsonPatch[] = [];

    // Compare fields
    if (localDelta.data?.title !== undefined && localDelta.data.title !== remoteIssue.title) {
      localChanges.push({ op: "replace", path: "/title", value: localDelta.data.title });
      remoteChanges.push({ op: "replace", path: "/title", value: remoteIssue.title });
    }

    if (localDelta.data?.status !== undefined && localDelta.data.status !== remoteIssue.status) {
      localChanges.push({ op: "replace", path: "/status", value: localDelta.data.status });
      remoteChanges.push({ op: "replace", path: "/status", value: remoteIssue.status });
    }

    // Only return conflict if there are actual conflicting changes
    if (localChanges.length > 0 || remoteChanges.length > 0) {
      return {
        entityType: "issue",
        entityId: localDelta.id,
        localVersion: localDelta.localSyncVersion,
        remoteVersion: remoteIssue.syncVersion,
        localUpdatedAt: localDelta.localUpdatedAt,
        remoteUpdatedAt: remoteIssue.updatedAt.toISOString(),
        localChanges,
        remoteChanges,
      };
    }

    return null;
  },

  // ─────────────────────────────────────────────────────────────
  // DTO Mappers
  // ─────────────────────────────────────────────────────────────

  mapRealmToDto(realm: {
    id: string;
    ownerId: string;
    projectId: string | null;
    name: string;
    slug: string;
    description: string | null;
    config: unknown;
    isPublic: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): RealmDto {
    return {
      id: realm.id,
      ownerId: realm.ownerId,
      projectId: realm.projectId ?? null,
      name: realm.name,
      slug: realm.slug,
      description: realm.description,
      config: realm.config,
      isPublic: realm.isPublic,
      createdAt: realm.createdAt.toISOString(),
      updatedAt: realm.updatedAt.toISOString(),
    };
  },

  mapActivityToDto(activity: {
    id: string;
    projectId: string;
    userId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata: unknown;
    createdAt: Date;
  }): ActivityDto {
    return {
      id: activity.id,
      projectId: activity.projectId,
      userId: activity.userId ?? null,
      action: activity.action,
      entityType: activity.entityType,
      entityId: activity.entityId,
      metadata: activity.metadata,
      createdAt: activity.createdAt.toISOString(),
    };
  },

  mapLedgerEventToActivity(
    projectId: string,
    event: LedgerEventInput
  ): {
    projectId: string;
    userId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
    createdAt?: Date;
  } | null {
    if (!event?.type) {
      return null;
    }

    const data =
      event.data && typeof event.data === "object" ? event.data : ({} as Record<string, unknown>);
    const baseEntityId = event.run_id || event.event_id;

    const gateId =
      (data as { gate_id?: string }).gate_id ||
      (data as { gateId?: string }).gateId ||
      (data as { gate?: string }).gate;
    const leaseId =
      (data as { lease_id?: string }).lease_id ||
      (data as { leaseId?: string }).leaseId;
    const artifactId =
      (data as { artifact_id?: string }).artifact_id ||
      (data as { asset_id?: string }).asset_id ||
      (data as { assetId?: string }).assetId ||
      (data as { path?: string }).path;

    let action = `ledger.${event.type}`;
    let entityType = event.run_id ? "run" : "system";
    let entityId = baseEntityId;

    switch (event.type) {
      case "run_started":
        action = "run.started";
        entityType = "run";
        entityId = event.run_id;
        break;
      case "run_completed":
        action = "run.completed";
        entityType = "run";
        entityId = event.run_id;
        break;
      case "gate_passed":
        action = "gate.passed";
        entityType = "gate";
        entityId = gateId || baseEntityId;
        break;
      case "gate_failed":
        action = "gate.failed";
        entityType = "gate";
        entityId = gateId || baseEntityId;
        break;
      case "verdict":
        action = "verdict";
        entityType = "run";
        entityId = event.run_id;
        break;
      case "patch_applied":
        action = "patch.applied";
        entityType = "run";
        entityId = event.run_id;
        break;
      case "lease_created":
        action = "lease.created";
        entityType = "lease";
        entityId = leaseId || baseEntityId;
        break;
      case "lease_anchored":
        action = "lease.anchored";
        entityType = "lease";
        entityId = leaseId || baseEntityId;
        break;
      case "policy_violation":
        action = "policy.violation";
        entityType = "policy";
        entityId = baseEntityId;
        break;
      case "shield_alert":
        action = "shield.alert";
        entityType = "shield";
        entityId = baseEntityId;
        break;
      case "shield_action":
        action = "shield.action";
        entityType = "shield";
        entityId = baseEntityId;
        break;
      case "artifact_written":
        action = "artifact.written";
        entityType = "artifact";
        entityId = artifactId || baseEntityId;
        break;
      default:
        break;
    }

    const createdAt = new Date(event.timestamp);

    return {
      projectId,
      userId: null,
      action,
      entityType,
      entityId,
      metadata: {
        eventId: event.event_id,
        eventType: event.type,
        runId: event.run_id,
        stepId: event.step_id,
        provider: event.provider,
        source: event.source,
        traceId: event.trace_id,
        spanId: event.span_id,
        parentSpanId: event.parent_span_id,
        data,
      },
      createdAt: Number.isNaN(createdAt.getTime()) ? undefined : createdAt,
    };
  },

  mapIssueToDto(issue: {
    id: string;
    projectId: string;
    title: string;
    status: string;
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
    localUpdatedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    dependsOn?: { toId: string }[];
  }): IssueDto {
    return {
      id: issue.id,
      projectId: issue.projectId,
      title: issue.title,
      status: issue.status as IssueDto["status"],
      description: issue.description,
      tags: issue.tags,
      dkPriority: issue.dkPriority,
      dkRisk: issue.dkRisk,
      dkSize: issue.dkSize,
      dkToolHint: issue.dkToolHint,
      dkSpeculate: issue.dkSpeculate,
      dkEstimatedTokens: issue.dkEstimatedTokens,
      dkAttempts: issue.dkAttempts,
      dkMaxAttempts: issue.dkMaxAttempts,
      ready: issue.ready,
      syncVersion: issue.syncVersion,
      localUpdatedAt: issue.localUpdatedAt?.toISOString() ?? null,
      createdAt: issue.createdAt.toISOString(),
      updatedAt: issue.updatedAt.toISOString(),
      dependsOn: issue.dependsOn?.map((d) => d.toId) ?? [],
    };
  },

  mapWorldToDto(world: {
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
    lastBuildAt: Date | null;
    isPublic: boolean;
    isTemplate: boolean;
    isArchived: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): WorldDto {
    return {
      id: world.id,
      projectId: world.projectId,
      name: world.name,
      slug: world.slug,
      description: world.description,
      config: world.config,
      stages: world.stages,
      thumbnailUrl: world.thumbnailUrl,
      totalBuilds: world.totalBuilds,
      successfulBuilds: world.successfulBuilds,
      lastBuildAt: world.lastBuildAt?.toISOString() ?? null,
      isPublic: world.isPublic,
      isTemplate: world.isTemplate,
      isArchived: world.isArchived,
      createdAt: world.createdAt.toISOString(),
      updatedAt: world.updatedAt.toISOString(),
    };
  },

  mapAssetToDto(asset: {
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
    createdAt: Date;
    updatedAt: Date;
  }): AssetMetadataDto {
    return {
      id: asset.id,
      worldId: asset.worldId,
      name: asset.name,
      slug: asset.slug,
      description: asset.description,
      tags: asset.tags,
      category: asset.category,
      glbUrl: asset.glbUrl,
      thumbnailUrl: asset.thumbnailUrl,
      polyCount: asset.polyCount,
      textureResolution: asset.textureResolution,
      hasAnimations: asset.hasAnimations,
      hasRigging: asset.hasRigging,
      qualityScore: asset.qualityScore,
      godotCompatible: asset.godotCompatible,
      godotPackageUrl: asset.godotPackageUrl,
      isPublic: asset.isPublic,
      license: asset.license,
      downloadCount: asset.downloadCount,
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString(),
    };
  },

  mapRunToDto(run: {
    id: string;
    issueId: string | null;
    command: string;
    mode: string;
    startedAt: Date;
    completedAt: Date | null;
    durationMs: number | null;
    status: string;
    exitCode: number | null;
    errorMessage: string | null;
    issuesProcessed: number;
    issuesPassed: number;
    issuesFailed: number;
    totalTokens: number;
    totalCostUsd: { toString(): string } | null;
    toolchainStats: unknown;
  }): RunSummary {
    return {
      id: run.id,
      issueId: run.issueId ?? undefined,
      command: run.command,
      mode: run.mode,
      startedAt: run.startedAt.toISOString(),
      completedAt: run.completedAt?.toISOString(),
      durationMs: run.durationMs ?? undefined,
      status: run.status as RunSummary["status"],
      exitCode: run.exitCode ?? undefined,
      errorMessage: run.errorMessage ?? undefined,
      issuesProcessed: run.issuesProcessed,
      issuesPassed: run.issuesPassed,
      issuesFailed: run.issuesFailed,
      totalTokens: run.totalTokens,
      totalCostUsd: run.totalCostUsd?.toString(),
      toolchainStats: run.toolchainStats as RunSummary["toolchainStats"],
    };
  },
};
