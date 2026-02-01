/**
 * Cyntra sync module repository.
 * Database operations for projects, issues, runs, and worlds.
 */
import { db } from "../../core/db";
import { Prisma } from "../../generated/client";
import type {
  ProjectRole,
  IssueDelta,
  RunSummary,
  WorldDelta,
  CreateRealmInput,
  CreateProjectInput,
  UpdateProjectInput,
} from "./cyntra.dto";

// Re-export Decimal for convenience
const { Decimal } = Prisma;

// ─────────────────────────────────────────────────────────────
// Project operations
// ─────────────────────────────────────────────────────────────

export const cyntraRepository = {
  // ─────────────────────────────────────────────────────────────
  // Projects
  // ─────────────────────────────────────────────────────────────

  async findProjectsByUser(userId: string) {
    return db.cyntraProjectMember.findMany({
      where: { userId },
      include: {
        project: {
          include: {
            _count: { select: { members: true } },
          },
        },
      },
      orderBy: { project: { updatedAt: "desc" } },
    });
  },

  async findProjectById(projectId: string) {
    return db.cyntraProject.findUnique({
      where: { id: projectId },
      include: {
        _count: { select: { members: true, issues: true, runs: true, worlds: true } },
      },
    });
  },

  async findProjectBySlug(slug: string) {
    return db.cyntraProject.findUnique({
      where: { slug },
      include: {
        _count: { select: { members: true, issues: true, runs: true, worlds: true } },
      },
    });
  },

  async getUserProjectRole(projectId: string, userId: string): Promise<ProjectRole | null> {
    const member = await db.cyntraProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    return member?.role as ProjectRole | null;
  },

  /**
   * Check if user has required access level to project.
   */
  async checkProjectAccess(
    projectId: string,
    userId: string,
    requiredRole: "viewer" | "editor" | "owner"
  ): Promise<boolean> {
    const role = await this.getUserProjectRole(projectId, userId);
    if (!role) return false;

    const roleHierarchy: Record<string, number> = {
      viewer: 1,
      editor: 2,
      owner: 3,
    };

    return roleHierarchy[role] >= roleHierarchy[requiredRole];
  },

  async createProject(userId: string, input: CreateProjectInput) {
    return db.$transaction(async (tx) => {
      const project = await tx.cyntraProject.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          repoUrl: input.repoUrl,
          defaultBranch: input.defaultBranch ?? "main",
          settings: (input.settings ?? {}) as Prisma.InputJsonValue,
        },
      });

      // Add creator as owner
      await tx.cyntraProjectMember.create({
        data: {
          projectId: project.id,
          userId,
          role: "owner",
        },
      });

      return project;
    });
  },

  async updateProject(projectId: string, input: UpdateProjectInput) {
    return db.cyntraProject.update({
      where: { id: projectId },
      data: {
        name: input.name,
        description: input.description,
        repoUrl: input.repoUrl,
        defaultBranch: input.defaultBranch,
        syncEnabled: input.syncEnabled,
        settings: input.settings as Prisma.InputJsonValue | undefined,
      },
    });
  },

  async archiveProject(projectId: string) {
    return db.cyntraProject.update({
      where: { id: projectId },
      data: {
        isArchived: true,
        archivedAt: new Date(),
      },
    });
  },

  async incrementSyncVersion(projectId: string) {
    return db.cyntraProject.update({
      where: { id: projectId },
      data: {
        syncVersion: { increment: 1 },
        lastSyncedAt: new Date(),
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Issues
  // ─────────────────────────────────────────────────────────────

  async findIssuesByProject(projectId: string, afterVersion?: number) {
    return db.cyntraIssue.findMany({
      where: {
        projectId,
        ...(afterVersion !== undefined && { syncVersion: { gt: afterVersion } }),
      },
      include: {
        dependsOn: { select: { toId: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
  },

  async findIssueById(issueId: string) {
    return db.cyntraIssue.findUnique({
      where: { id: issueId },
      include: {
        dependsOn: { select: { toId: true } },
      },
    });
  },

  async upsertIssue(projectId: string, delta: IssueDelta, newSyncVersion: number) {
    const { id, action, data, localUpdatedAt } = delta;

    if (action === "delete") {
      await db.cyntraIssue.delete({ where: { id } }).catch(() => {
        // Ignore if already deleted
      });
      return null;
    }

    if (action === "create" && data) {
      return db.cyntraIssue.create({
        data: {
          id,
          projectId,
          title: data.title ?? "Untitled",
          status: data.status ?? "open",
          description: data.description,
          tags: data.tags ?? [],
          dkPriority: data.dkPriority,
          dkRisk: data.dkRisk,
          dkSize: data.dkSize,
          dkToolHint: data.dkToolHint,
          dkSpeculate: data.dkSpeculate ?? false,
          dkEstimatedTokens: data.dkEstimatedTokens,
          dkAttempts: data.dkAttempts ?? 0,
          dkMaxAttempts: data.dkMaxAttempts ?? 3,
          ready: data.ready ?? false,
          syncVersion: newSyncVersion,
          localUpdatedAt: new Date(localUpdatedAt),
        },
      });
    }

    if (action === "update" && data) {
      return db.cyntraIssue.update({
        where: { id },
        data: {
          title: data.title,
          status: data.status,
          description: data.description,
          tags: data.tags,
          dkPriority: data.dkPriority,
          dkRisk: data.dkRisk,
          dkSize: data.dkSize,
          dkToolHint: data.dkToolHint,
          dkSpeculate: data.dkSpeculate,
          dkEstimatedTokens: data.dkEstimatedTokens,
          dkAttempts: data.dkAttempts,
          dkMaxAttempts: data.dkMaxAttempts,
          ready: data.ready,
          syncVersion: newSyncVersion,
          localUpdatedAt: new Date(localUpdatedAt),
        },
      });
    }

    return null;
  },

  async syncIssueDependencies(issueId: string, dependsOn: string[]) {
    // Delete existing deps and create new ones
    await db.cyntraIssueDep.deleteMany({ where: { fromId: issueId } });

    if (dependsOn.length > 0) {
      await db.cyntraIssueDep.createMany({
        data: dependsOn.map((toId) => ({
          fromId: issueId,
          toId,
          depType: "blocks",
        })),
        skipDuplicates: true,
      });
    }
  },

  // ─────────────────────────────────────────────────────────────
  // Runs
  // ─────────────────────────────────────────────────────────────

  async findRunsByProject(projectId: string, afterVersion?: number, limit = 100) {
    return db.cyntraRun.findMany({
      where: { projectId },
      orderBy: { startedAt: "desc" },
      take: limit,
    });
  },

  async findRunById(runId: string) {
    return db.cyntraRun.findUnique({
      where: { id: runId },
    });
  },

  async upsertRun(projectId: string, run: RunSummary) {
    const toolchainStatsJson = run.toolchainStats
      ? (run.toolchainStats as Prisma.InputJsonValue)
      : Prisma.JsonNull;

    return db.cyntraRun.upsert({
      where: { id: run.id },
      create: {
        id: run.id,
        projectId,
        issueId: run.issueId,
        command: run.command,
        mode: run.mode,
        startedAt: new Date(run.startedAt),
        completedAt: run.completedAt ? new Date(run.completedAt) : null,
        durationMs: run.durationMs,
        status: run.status,
        exitCode: run.exitCode,
        errorMessage: run.errorMessage,
        issuesProcessed: run.issuesProcessed,
        issuesPassed: run.issuesPassed,
        issuesFailed: run.issuesFailed,
        totalTokens: run.totalTokens,
        totalCostUsd: run.totalCostUsd ? new Decimal(run.totalCostUsd) : null,
        toolchainStats: toolchainStatsJson,
      },
      update: {
        completedAt: run.completedAt ? new Date(run.completedAt) : null,
        durationMs: run.durationMs,
        status: run.status,
        exitCode: run.exitCode,
        errorMessage: run.errorMessage,
        issuesProcessed: run.issuesProcessed,
        issuesPassed: run.issuesPassed,
        issuesFailed: run.issuesFailed,
        totalTokens: run.totalTokens,
        totalCostUsd: run.totalCostUsd ? new Decimal(run.totalCostUsd) : null,
        toolchainStats: toolchainStatsJson,
      },
    });
  },

  async updateRunReceipt(
    runId: string,
    data: {
      receiptId?: string | null;
      receiptHash?: string | null;
      receiptJson?: Prisma.InputJsonValue;
      attestationUid?: string | null;
      ipfsCid?: string | null;
    }
  ) {
    return db.cyntraRun.update({
      where: { id: runId },
      data: {
        receiptId: data.receiptId ?? undefined,
        receiptHash: data.receiptHash ?? undefined,
        receiptJson: data.receiptJson ?? undefined,
        attestationUid: data.attestationUid ?? undefined,
        ipfsCid: data.ipfsCid ?? undefined,
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Realms
  // ─────────────────────────────────────────────────────────────

  async listRealmsByOwner(ownerId: string, projectId?: string | null) {
    return db.cyntraRealm.findMany({
      where: {
        ownerId,
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { updatedAt: "desc" },
    });
  },

  async findRealmById(realmId: string) {
    return db.cyntraRealm.findUnique({
      where: { id: realmId },
    });
  },

  async findRealmBySlug(ownerId: string, slug: string) {
    return db.cyntraRealm.findUnique({
      where: { ownerId_slug: { ownerId, slug } },
    });
  },

  async createRealm(ownerId: string, input: CreateRealmInput) {
    return db.cyntraRealm.create({
      data: {
        ownerId,
        projectId: input.projectId ?? null,
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        config: input.config ? (input.config as Prisma.InputJsonValue) : Prisma.JsonNull,
        isPublic: input.isPublic ?? false,
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Worlds
  // ─────────────────────────────────────────────────────────────

  async findWorldsByProject(projectId: string, includeArchived = false) {
    return db.fabWorld.findMany({
      where: {
        projectId,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      orderBy: { updatedAt: "desc" },
    });
  },

  async findWorldById(worldId: string) {
    return db.fabWorld.findUnique({
      where: { id: worldId },
    });
  },

  async upsertWorld(projectId: string, delta: WorldDelta) {
    const { id, action, data } = delta;

    if (action === "delete" && id) {
      await db.fabWorld.update({
        where: { id },
        data: { isArchived: true, archivedAt: new Date() },
      });
      return null;
    }

    if (action === "create" && data) {
      return db.fabWorld.create({
        data: {
          projectId,
          name: data.name ?? "Untitled World",
          slug: data.slug ?? `world-${Date.now()}`,
          description: data.description,
          config: (data.config ?? {}) as Prisma.InputJsonValue,
          stages: data.stages ?? ["prepare", "generate", "bake", "export"],
          thumbnailUrl: data.thumbnailUrl,
          isPublic: data.isPublic ?? false,
          isTemplate: data.isTemplate ?? false,
        },
      });
    }

    if (action === "update" && id && data) {
      return db.fabWorld.update({
        where: { id },
        data: {
          name: data.name,
          slug: data.slug,
          description: data.description,
          config: data.config as Prisma.InputJsonValue | undefined,
          stages: data.stages,
          thumbnailUrl: data.thumbnailUrl,
          isPublic: data.isPublic,
          isTemplate: data.isTemplate,
        },
      });
    }

    return null;
  },

  // ─────────────────────────────────────────────────────────────
  // Assets
  // ─────────────────────────────────────────────────────────────

  async findPublicAssets(limit = 50, offset = 0) {
    return db.fabAsset.findMany({
      where: { isPublic: true, isArchived: false },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    });
  },

  async findAssetsByWorld(worldId: string) {
    return db.fabAsset.findMany({
      where: { worldId, isArchived: false },
      orderBy: { createdAt: "desc" },
    });
  },

  /**
   * Create or update an asset record.
   */
  async upsertAsset(input: {
    name: string;
    slug: string;
    glbUrl: string;
    worldId?: string;
    category?: string;
    tags?: string[];
    uploaderId: string;
    thumbnailUrl?: string;
    godotPackageUrl?: string;
  }) {
    return db.fabAsset.upsert({
      where: {
        uploaderId_slug: {
          uploaderId: input.uploaderId,
          slug: input.slug,
        },
      },
      create: {
        name: input.name,
        slug: input.slug,
        glbUrl: input.glbUrl,
        uploaderId: input.uploaderId,
        worldId: input.worldId,
        category: input.category ?? "prop",
        tags: input.tags ?? [],
        thumbnailUrl: input.thumbnailUrl,
        godotPackageUrl: input.godotPackageUrl,
        isPublic: false,
        isArchived: false,
      },
      update: {
        name: input.name,
        glbUrl: input.glbUrl,
        worldId: input.worldId,
        category: input.category,
        tags: input.tags,
        thumbnailUrl: input.thumbnailUrl,
        godotPackageUrl: input.godotPackageUrl,
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Activity logging
  // ─────────────────────────────────────────────────────────────

  async logActivity(
    projectId: string,
    userId: string | null,
    action: string,
    entityType: string,
    entityId: string,
    metadata?: unknown,
    createdAt?: Date
  ) {
    return db.cyntraActivity.create({
      data: {
        projectId,
        userId,
        action,
        entityType,
        entityId,
        metadata: metadata ? (metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
        createdAt: createdAt ?? undefined,
      },
    });
  },

  async logActivities(
    entries: Array<{
      projectId: string;
      userId: string | null;
      action: string;
      entityType: string;
      entityId: string;
      metadata?: unknown;
      createdAt?: Date;
    }>
  ) {
    if (entries.length === 0) {
      return { count: 0 };
    }

    return db.cyntraActivity.createMany({
      data: entries.map((entry) => ({
        projectId: entry.projectId,
        userId: entry.userId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata
          ? (entry.metadata as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        createdAt: entry.createdAt ?? undefined,
      })),
    });
  },

  async listActivityByProject(projectId: string, limit = 50) {
    return db.cyntraActivity.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  },
};
