import { db } from "../../core/db";
import { randomUUID } from "crypto";
import type { Workspace as PrismaWorkspace, Collaborator as PrismaCollaborator } from "../../generated/prisma/client";

// Contract types for API responses
export interface Workspace {
  id: string;
  name: string;
  owner_id: string;
  universe_id: string;
  spend_cap_usd: number | null;
  spend_current_usd: number;
  created_at: string;
  updated_at: string;
  collaborators: Collaborator[];
  project_count: number;
}

export interface Collaborator {
  id: string;
  user_id: string;
  role: "owner" | "editor" | "reviewer" | "viewer";
  royalty_split_bps: number;
  created_at: string;
}

export interface CreateWorkspaceInput {
  name: string;
  owner_id: string;
  spend_cap_usd?: number | null;
  collaborators?: Array<{
    user_id: string;
    role: "owner" | "editor" | "reviewer" | "viewer";
    royalty_split_bps?: number;
  }>;
}

export interface UpdateWorkspaceInput {
  name?: string;
  spend_cap_usd?: number | null;
}

function toIso(date: Date): string {
  return date.toISOString();
}

const memoryWorkspaces = new Map<string, Workspace>();
const memoryCollaborators = new Map<string, Collaborator & { workspace_id: string }>();

// Seed data for development (when no database)
const SEED_USER_ID = "user-dev-001";
const SEED_WORKSPACE_ID = "ws-dev-001";

function seedDevData() {
  if (memoryWorkspaces.size > 0) return;

  const now = new Date();
  const ownerCollab: Collaborator = {
    id: "collab-dev-001",
    user_id: SEED_USER_ID,
    role: "owner",
    royalty_split_bps: 10000,
    created_at: toIso(now),
  };

  const workspace: Workspace = {
    id: SEED_WORKSPACE_ID,
    name: "Development Workspace",
    owner_id: SEED_USER_ID,
    universe_id: "universe-dev-001",
    spend_cap_usd: null,
    spend_current_usd: 0,
    created_at: toIso(now),
    updated_at: toIso(now),
    collaborators: [ownerCollab],
    project_count: 4,
  };

  memoryWorkspaces.set(workspace.id, workspace);
  memoryCollaborators.set(ownerCollab.id, { ...ownerCollab, workspace_id: workspace.id });
}

// Export for use in projects repository
export { SEED_WORKSPACE_ID, SEED_USER_ID };

// Initialize seed data on module load (only when no db)
if (!db) {
  seedDevData();
}

export const workspacesRepository = {
  async listWorkspaces(params: {
    owner_id: string;
    limit: number;
    offset: number;
  }): Promise<Workspace[]> {
    if (!db) {
      return Array.from(memoryWorkspaces.values())
        .filter((w) => w.owner_id === params.owner_id)
        .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        .slice(params.offset, params.offset + params.limit);
    }

    const rows = await db.workspace.findMany({
      where: { ownerId: params.owner_id },
      include: {
        collaborators: true,
        _count: { select: { projects: true } },
      },
      orderBy: { updatedAt: "desc" },
      skip: params.offset,
      take: params.limit,
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      owner_id: row.ownerId,
      universe_id: row.universeId,
      spend_cap_usd: row.spendCapUsd,
      spend_current_usd: row.spendCurrentUsd,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      collaborators: row.collaborators.map((c) => ({
        id: c.id,
        user_id: c.userId,
        role: c.role,
        royalty_split_bps: c.royaltySplitBps,
        created_at: toIso(c.createdAt),
      })),
      project_count: row._count.projects,
    }));
  },

  async getWorkspace(id: string): Promise<Workspace | null> {
    if (!db) {
      return memoryWorkspaces.get(id) ?? null;
    }

    const row = await db.workspace.findUnique({
      where: { id },
      include: {
        collaborators: true,
        _count: { select: { projects: true } },
      },
    });

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      owner_id: row.ownerId,
      universe_id: row.universeId,
      spend_cap_usd: row.spendCapUsd,
      spend_current_usd: row.spendCurrentUsd,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      collaborators: row.collaborators.map((c) => ({
        id: c.id,
        user_id: c.userId,
        role: c.role,
        royalty_split_bps: c.royaltySplitBps,
        created_at: toIso(c.createdAt),
      })),
      project_count: row._count.projects,
    };
  },

  async createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
    const id = randomUUID();
    const universeId = `universe-${id}`;
    const now = new Date();

    if (!db) {
      const workspace: Workspace = {
        id,
        name: input.name,
        owner_id: input.owner_id,
        universe_id: universeId,
        spend_cap_usd: input.spend_cap_usd ?? null,
        spend_current_usd: 0,
        created_at: toIso(now),
        updated_at: toIso(now),
        collaborators: [],
        project_count: 0,
      };

      // Add owner as collaborator
      const ownerCollab: Collaborator = {
        id: randomUUID(),
        user_id: input.owner_id,
        role: "owner",
        royalty_split_bps: 10000, // 100%
        created_at: toIso(now),
      };
      workspace.collaborators.push(ownerCollab);
      memoryCollaborators.set(ownerCollab.id, { ...ownerCollab, workspace_id: id });

      // Add additional collaborators
      if (input.collaborators) {
        for (const c of input.collaborators) {
          if (c.user_id === input.owner_id) continue; // Skip owner
          const collab: Collaborator = {
            id: randomUUID(),
            user_id: c.user_id,
            role: c.role,
            royalty_split_bps: c.royalty_split_bps ?? 0,
            created_at: toIso(now),
          };
          workspace.collaborators.push(collab);
          memoryCollaborators.set(collab.id, { ...collab, workspace_id: id });
        }
      }

      memoryWorkspaces.set(id, workspace);
      return workspace;
    }

    const row = await db.workspace.create({
      data: {
        id,
        name: input.name,
        ownerId: input.owner_id,
        universeId,
        spendCapUsd: input.spend_cap_usd ?? null,
        spendCurrentUsd: 0,
        collaborators: {
          create: [
            // Owner always gets full ownership
            { userId: input.owner_id, role: "owner", royaltySplitBps: 10000 },
            // Additional collaborators
            ...(input.collaborators?.filter((c) => c.user_id !== input.owner_id) ?? []).map((c) => ({
              userId: c.user_id,
              role: c.role,
              royaltySplitBps: c.royalty_split_bps ?? 0,
            })),
          ],
        },
      },
      include: {
        collaborators: true,
        _count: { select: { projects: true } },
      },
    });

    return {
      id: row.id,
      name: row.name,
      owner_id: row.ownerId,
      universe_id: row.universeId,
      spend_cap_usd: row.spendCapUsd,
      spend_current_usd: row.spendCurrentUsd,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      collaborators: row.collaborators.map((c) => ({
        id: c.id,
        user_id: c.userId,
        role: c.role,
        royalty_split_bps: c.royaltySplitBps,
        created_at: toIso(c.createdAt),
      })),
      project_count: row._count.projects,
    };
  },

  async updateWorkspace(id: string, input: UpdateWorkspaceInput): Promise<Workspace | null> {
    if (!db) {
      const current = memoryWorkspaces.get(id);
      if (!current) return null;

      const updated: Workspace = {
        ...current,
        name: input.name ?? current.name,
        spend_cap_usd: input.spend_cap_usd !== undefined ? input.spend_cap_usd : current.spend_cap_usd,
        updated_at: toIso(new Date()),
      };
      memoryWorkspaces.set(id, updated);
      return updated;
    }

    const row = await db.workspace.update({
      where: { id },
      data: {
        name: input.name,
        spendCapUsd: input.spend_cap_usd,
      },
      include: {
        collaborators: true,
        _count: { select: { projects: true } },
      },
    });

    return {
      id: row.id,
      name: row.name,
      owner_id: row.ownerId,
      universe_id: row.universeId,
      spend_cap_usd: row.spendCapUsd,
      spend_current_usd: row.spendCurrentUsd,
      created_at: toIso(row.createdAt),
      updated_at: toIso(row.updatedAt),
      collaborators: row.collaborators.map((c) => ({
        id: c.id,
        user_id: c.userId,
        role: c.role,
        royalty_split_bps: c.royaltySplitBps,
        created_at: toIso(c.createdAt),
      })),
      project_count: row._count.projects,
    };
  },

  async deleteWorkspace(id: string): Promise<boolean> {
    if (!db) {
      const existed = memoryWorkspaces.has(id);
      memoryWorkspaces.delete(id);
      // Clean up collaborators
      for (const [cId, c] of memoryCollaborators.entries()) {
        if (c.workspace_id === id) {
          memoryCollaborators.delete(cId);
        }
      }
      return existed;
    }

    try {
      await db.workspace.delete({ where: { id } });
      return true;
    } catch {
      return false;
    }
  },

  async addCollaborator(
    workspaceId: string,
    input: { user_id: string; role: Collaborator["role"]; royalty_split_bps?: number }
  ): Promise<Collaborator | null> {
    if (!db) {
      const workspace = memoryWorkspaces.get(workspaceId);
      if (!workspace) return null;

      // Check if already exists
      const existing = workspace.collaborators.find((c) => c.user_id === input.user_id);
      if (existing) return existing;

      const collab: Collaborator = {
        id: randomUUID(),
        user_id: input.user_id,
        role: input.role,
        royalty_split_bps: input.royalty_split_bps ?? 0,
        created_at: toIso(new Date()),
      };
      workspace.collaborators.push(collab);
      memoryCollaborators.set(collab.id, { ...collab, workspace_id: workspaceId });
      return collab;
    }

    const row = await db.collaborator.create({
      data: {
        workspaceId,
        userId: input.user_id,
        role: input.role,
        royaltySplitBps: input.royalty_split_bps ?? 0,
      },
    });

    return {
      id: row.id,
      user_id: row.userId,
      role: row.role,
      royalty_split_bps: row.royaltySplitBps,
      created_at: toIso(row.createdAt),
    };
  },

  async updateCollaborator(
    workspaceId: string,
    userId: string,
    input: { role?: Collaborator["role"]; royalty_split_bps?: number }
  ): Promise<Collaborator | null> {
    if (!db) {
      const workspace = memoryWorkspaces.get(workspaceId);
      if (!workspace) return null;

      const idx = workspace.collaborators.findIndex((c) => c.user_id === userId);
      if (idx === -1) return null;

      const updated: Collaborator = {
        ...workspace.collaborators[idx],
        role: input.role ?? workspace.collaborators[idx].role,
        royalty_split_bps: input.royalty_split_bps ?? workspace.collaborators[idx].royalty_split_bps,
      };
      workspace.collaborators[idx] = updated;
      return updated;
    }

    const row = await db.collaborator.update({
      where: { workspaceId_userId: { workspaceId, userId } },
      data: {
        role: input.role,
        royaltySplitBps: input.royalty_split_bps,
      },
    });

    return {
      id: row.id,
      user_id: row.userId,
      role: row.role,
      royalty_split_bps: row.royaltySplitBps,
      created_at: toIso(row.createdAt),
    };
  },

  async removeCollaborator(workspaceId: string, userId: string): Promise<boolean> {
    if (!db) {
      const workspace = memoryWorkspaces.get(workspaceId);
      if (!workspace) return false;

      const idx = workspace.collaborators.findIndex((c) => c.user_id === userId);
      if (idx === -1) return false;

      const [removed] = workspace.collaborators.splice(idx, 1);
      memoryCollaborators.delete(removed.id);
      return true;
    }

    try {
      await db.collaborator.delete({
        where: { workspaceId_userId: { workspaceId, userId } },
      });
      return true;
    } catch {
      return false;
    }
  },

  async updateSpend(workspaceId: string, amountUsd: number): Promise<void> {
    if (!db) {
      const workspace = memoryWorkspaces.get(workspaceId);
      if (workspace) {
        workspace.spend_current_usd += amountUsd;
      }
      return;
    }

    await db.workspace.update({
      where: { id: workspaceId },
      data: { spendCurrentUsd: { increment: amountUsd } },
    });
  },

  async hasAccess(workspaceId: string, userId: string, minRole?: Collaborator["role"]): Promise<boolean> {
    if (!db) {
      const workspace = memoryWorkspaces.get(workspaceId);
      if (!workspace) return false;

      // In dev mode (no DB), grant access to any user for the seed workspace
      if (workspaceId === SEED_WORKSPACE_ID) {
        return true;
      }

      const collab = workspace.collaborators.find((c) => c.user_id === userId);
      if (!collab) return false;

      if (!minRole) return true;

      const roleOrder = { owner: 4, editor: 3, reviewer: 2, viewer: 1 };
      return roleOrder[collab.role] >= roleOrder[minRole];
    }

    const collab = await db.collaborator.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });

    if (!collab) return false;
    if (!minRole) return true;

    const roleOrder = { owner: 4, editor: 3, reviewer: 2, viewer: 1 };
    return roleOrder[collab.role] >= roleOrder[minRole];
  },
};
