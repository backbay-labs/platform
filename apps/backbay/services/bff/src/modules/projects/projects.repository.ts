import { db } from "../../core/db";
import { randomUUID } from "crypto";
import { Prisma } from "../../generated/prisma/client";
import { SEED_WORKSPACE_ID } from "../workspaces/workspaces.repository";

export type AppType = "baia" | "musicae" | "canon" | "forge";

function toNullableJson(
  value: Record<string, unknown> | null | undefined
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

export interface Project {
  id: string;
  workspace_id: string;
  app: AppType;
  name: string;
  world_id: string;
  world_version: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  artifact_count: number;
  run_count: number;
}

export interface CreateProjectInput {
  workspace_id: string;
  app: AppType;
  name: string;
  metadata?: Record<string, unknown>;
}

export interface UpdateProjectInput {
  name?: string;
  metadata?: Record<string, unknown>;
  world_version?: string;
}

function toIso(date: Date): string {
  return date.toISOString();
}

const memoryProjects = new Map<string, Project>();

// Seed projects for development (when no database)
function seedDevProjects() {
  if (memoryProjects.size > 0) return;

  const now = new Date();
  const seedProjects: Project[] = [
    {
      id: "proj-canon-001",
      workspace_id: SEED_WORKSPACE_ID,
      app: "canon",
      name: "The Backbay Chronicles",
      world_id: "world-canon-001",
      world_version: "1.0.0",
      metadata: { genre: "sci-fi", episodes: 12 },
      created_at: toIso(now),
      updated_at: toIso(now),
      artifact_count: 3,
      run_count: 2,
    },
    {
      id: "proj-forge-001",
      workspace_id: SEED_WORKSPACE_ID,
      app: "forge",
      name: "Imperium UI Components",
      world_id: "world-forge-001",
      world_version: "1.0.0",
      metadata: { framework: "react", components: 24 },
      created_at: toIso(now),
      updated_at: toIso(now),
      artifact_count: 8,
      run_count: 5,
    },
    {
      id: "proj-baia-001",
      workspace_id: SEED_WORKSPACE_ID,
      app: "baia",
      name: "Glia Research Assistant",
      world_id: "world-baia-001",
      world_version: "1.0.0",
      metadata: { domain: "research", model: "opus" },
      created_at: toIso(now),
      updated_at: toIso(now),
      artifact_count: 2,
      run_count: 10,
    },
    {
      id: "proj-musicae-001",
      workspace_id: SEED_WORKSPACE_ID,
      app: "musicae",
      name: "Ambient Soundscapes",
      world_id: "world-musicae-001",
      world_version: "1.0.0",
      metadata: { genre: "ambient", tracks: 8 },
      created_at: toIso(now),
      updated_at: toIso(now),
      artifact_count: 8,
      run_count: 8,
    },
  ];

  for (const project of seedProjects) {
    memoryProjects.set(project.id, project);
  }
}

// Initialize seed data on module load (only when no db)
if (!db) {
  seedDevProjects();
}

export const projectsRepository = {
  async listProjects(params: {
    workspace_id: string;
    app?: AppType;
    limit: number;
    offset: number;
  }): Promise<Project[]> {
    if (!db) {
      return Array.from(memoryProjects.values())
        .filter((p) => p.workspace_id === params.workspace_id)
        .filter((p) => (params.app ? p.app === params.app : true))
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(params.offset, params.offset + params.limit);
    }

    const rows = await db.project.findMany({
      where: {
        workspaceId: params.workspace_id,
        ...(params.app ? { app: params.app } : {}),
      },
      include: {
        _count: { select: { artifacts: true, runs: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      workspace_id: row.workspaceId,
      app: row.app,
      name: row.name,
      world_id: row.worldId,
      world_version: row.worldVersion,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      artifact_count: row._count.artifacts,
      run_count: row._count.runs,
    }));
  },

  async getProject(id: string): Promise<Project | null> {
    if (!db) {
      return memoryProjects.get(id) ?? null;
    }

    const row = await db.project.findUnique({
      where: { id },
      include: {
        _count: { select: { artifacts: true, runs: true } },
      },
    });

    if (!row) return null;

    return {
      id: row.id,
      workspace_id: row.workspaceId,
      app: row.app,
      name: row.name,
      world_id: row.worldId,
      world_version: row.worldVersion,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      artifact_count: row._count.artifacts,
      run_count: row._count.runs,
    };
  },

  async createProject(input: CreateProjectInput): Promise<Project> {
    const id = randomUUID();
    const worldId = `world-${input.app}-${id}`;
    const now = new Date();

    if (!db) {
      const project: Project = {
        id,
        workspace_id: input.workspace_id,
        app: input.app,
        name: input.name,
        world_id: worldId,
        world_version: "1.0.0",
        metadata: input.metadata ?? null,
        created_at: toIso(now),
        updated_at: toIso(now),
        artifact_count: 0,
        run_count: 0,
      };
      memoryProjects.set(id, project);
      return project;
    }

    const row = await db.project.create({
      data: {
        id,
        workspaceId: input.workspace_id,
        app: input.app,
        name: input.name,
        worldId,
        worldVersion: "1.0.0",
        metadata: toNullableJson(input.metadata ?? null),
      },
      include: {
        _count: { select: { artifacts: true, runs: true } },
      },
    });

    const count = (row as typeof row & { _count: { artifacts: number; runs: number } })._count;
    return {
      id: row.id,
      workspace_id: row.workspaceId,
      app: row.app,
      name: row.name,
      world_id: row.worldId,
      world_version: row.worldVersion,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      artifact_count: count.artifacts,
      run_count: count.runs,
    };
  },

  async updateProject(id: string, input: UpdateProjectInput): Promise<Project | null> {
    if (!db) {
      const current = memoryProjects.get(id);
      if (!current) return null;

      const updated: Project = {
        ...current,
        name: input.name ?? current.name,
        metadata: input.metadata !== undefined ? input.metadata : current.metadata,
        world_version: input.world_version ?? current.world_version,
        updated_at: toIso(new Date()),
      };
      memoryProjects.set(id, updated);
      return updated;
    }

    const row = await db.project.update({
      where: { id },
      data: {
        name: input.name,
        metadata: toNullableJson(input.metadata),
        worldVersion: input.world_version,
      },
      include: {
        _count: { select: { artifacts: true, runs: true } },
      },
    });

    const count = (row as typeof row & { _count: { artifacts: number; runs: number } })._count;
    return {
      id: row.id,
      workspace_id: row.workspaceId,
      app: row.app,
      name: row.name,
      world_id: row.worldId,
      world_version: row.worldVersion,
      metadata: row.metadata as Record<string, unknown> | null,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      artifact_count: count.artifacts,
      run_count: count.runs,
    };
  },

  async deleteProject(id: string): Promise<boolean> {
    if (!db) {
      const existed = memoryProjects.has(id);
      memoryProjects.delete(id);
      return existed;
    }

    try {
      await db.project.delete({ where: { id } });
      return true;
    } catch {
      return false;
    }
  },

  async getWorkspaceId(projectId: string): Promise<string | null> {
    if (!db) {
      const project = memoryProjects.get(projectId);
      return project?.workspace_id ?? null;
    }

    const row = await db.project.findUnique({
      where: { id: projectId },
      select: { workspaceId: true },
    });

    return row?.workspaceId ?? null;
  },
};
