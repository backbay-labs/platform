import { ForbiddenError, NotFoundError } from "../../core/errors";
import { liveService } from "../live/live.service";
import {
  workspacesRepository,
  type Workspace,
  type Collaborator,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
} from "./workspaces.repository";

// Stub data for development
const stubWorkspaces: Workspace[] = [
  {
    id: "ws-demo-001",
    name: "Show S1 Production",
    owner_id: "user-demo",
    universe_id: "universe-ws-demo-001",
    spend_cap_usd: 500,
    spend_current_usd: 127.50,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    collaborators: [
      { id: "collab-1", user_id: "user-demo", role: "owner", royalty_split_bps: 7000, created_at: new Date().toISOString() },
      { id: "collab-2", user_id: "user-artist-01", role: "editor", royalty_split_bps: 2000, created_at: new Date().toISOString() },
      { id: "collab-3", user_id: "user-writer-01", role: "editor", royalty_split_bps: 1000, created_at: new Date().toISOString() },
    ],
    project_count: 3,
  },
  {
    id: "ws-demo-002",
    name: "Brand Kit Alpha",
    owner_id: "user-demo",
    universe_id: "universe-ws-demo-002",
    spend_cap_usd: null,
    spend_current_usd: 45.00,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    collaborators: [
      { id: "collab-4", user_id: "user-demo", role: "owner", royalty_split_bps: 10000, created_at: new Date().toISOString() },
    ],
    project_count: 2,
  },
];

export const workspacesService = {
  async listWorkspaces(params: {
    user_id: string;
    limit?: number;
    offset?: number;
  }): Promise<Workspace[]> {
    const workspaces = await workspacesRepository.listWorkspaces({
      owner_id: params.user_id,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });

    // Return stub data if empty
    if (workspaces.length === 0 && params.user_id === "user-demo") {
      return stubWorkspaces;
    }

    return workspaces;
  },

  async getWorkspace(id: string, userId: string): Promise<Workspace> {
    const workspace = await workspacesRepository.getWorkspace(id);

    if (!workspace) {
      // Check stub data
      const stub = stubWorkspaces.find((w) => w.id === id);
      if (stub) return stub;
      throw new NotFoundError("Workspace", id);
    }

    // Check access
    const hasAccess = await workspacesRepository.hasAccess(id, userId);
    if (!hasAccess) {
      throw new ForbiddenError("You do not have access to this workspace");
    }

    return workspace;
  },

  async createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
    const workspace = await workspacesRepository.createWorkspace(input);

    // Emit event
    await liveService.ingest({
      event_id: `EVT-ws-${workspace.id}`,
      category: "OPS",
      title: `WORKSPACE CREATED: ${workspace.name}`,
      severity: "info",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "workspace", entity_id: workspace.id },
    });

    return workspace;
  },

  async updateWorkspace(id: string, userId: string, input: UpdateWorkspaceInput): Promise<Workspace> {
    // Check editor access
    const hasAccess = await workspacesRepository.hasAccess(id, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this workspace");
    }

    const workspace = await workspacesRepository.updateWorkspace(id, input);
    if (!workspace) {
      throw new NotFoundError("Workspace", id);
    }

    return workspace;
  },

  async deleteWorkspace(id: string, userId: string): Promise<void> {
    // Check owner access
    const hasAccess = await workspacesRepository.hasAccess(id, userId, "owner");
    if (!hasAccess) {
      throw new ForbiddenError("Only the owner can delete a workspace");
    }

    const deleted = await workspacesRepository.deleteWorkspace(id);
    if (!deleted) {
      throw new NotFoundError("Workspace", id);
    }

    // Emit event
    await liveService.ingest({
      event_id: `EVT-ws-del-${id}`,
      category: "OPS",
      title: `WORKSPACE DELETED: ${id}`,
      severity: "warn",
      timestamp: new Date().toISOString(),
      ref: { app: "creator", entity_type: "workspace", entity_id: id },
    });
  },

  async addCollaborator(
    workspaceId: string,
    userId: string,
    input: { user_id: string; role: Collaborator["role"]; royalty_split_bps?: number }
  ): Promise<Collaborator> {
    // Check editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this workspace");
    }

    // Cannot add another owner
    if (input.role === "owner") {
      throw new ForbiddenError("Cannot add additional owners");
    }

    const collaborator = await workspacesRepository.addCollaborator(workspaceId, input);
    if (!collaborator) {
      throw new NotFoundError("Workspace", workspaceId);
    }

    return collaborator;
  },

  async updateCollaborator(
    workspaceId: string,
    userId: string,
    targetUserId: string,
    input: { role?: Collaborator["role"]; royalty_split_bps?: number }
  ): Promise<Collaborator> {
    // Check editor access
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId, "editor");
    if (!hasAccess) {
      throw new ForbiddenError("You do not have editor access to this workspace");
    }

    // Cannot change owner role
    if (input.role === "owner") {
      throw new ForbiddenError("Cannot assign owner role");
    }

    const collaborator = await workspacesRepository.updateCollaborator(workspaceId, targetUserId, input);
    if (!collaborator) {
      throw new NotFoundError("Collaborator", targetUserId);
    }

    return collaborator;
  },

  async removeCollaborator(workspaceId: string, userId: string, targetUserId: string): Promise<void> {
    // Check editor access (or self-removal)
    const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId, "editor");
    const isSelfRemoval = userId === targetUserId;

    if (!hasAccess && !isSelfRemoval) {
      throw new ForbiddenError("You do not have editor access to this workspace");
    }

    // Check if target is owner
    const workspace = await workspacesRepository.getWorkspace(workspaceId);
    if (!workspace) {
      throw new NotFoundError("Workspace", workspaceId);
    }

    const target = workspace.collaborators.find((c) => c.user_id === targetUserId);
    if (target?.role === "owner") {
      throw new ForbiddenError("Cannot remove the workspace owner");
    }

    const removed = await workspacesRepository.removeCollaborator(workspaceId, targetUserId);
    if (!removed) {
      throw new NotFoundError("Collaborator", targetUserId);
    }
  },

  async checkSpendCap(workspaceId: string, amountUsd: number): Promise<boolean> {
    const workspace = await workspacesRepository.getWorkspace(workspaceId);
    if (!workspace) return false;

    if (workspace.spend_cap_usd === null) return true;

    return workspace.spend_current_usd + amountUsd <= workspace.spend_cap_usd;
  },

  async recordSpend(workspaceId: string, amountUsd: number): Promise<void> {
    await workspacesRepository.updateSpend(workspaceId, amountUsd);
  },
};
