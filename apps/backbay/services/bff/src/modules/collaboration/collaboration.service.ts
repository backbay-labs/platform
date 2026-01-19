import { ForbiddenError, NotFoundError } from "../../core/errors";
import { projectsRepository } from "../projects/projects.repository";
import { workspacesRepository } from "../workspaces/workspaces.repository";
import {
  collaborationRepository,
  type CommentAnchor,
  type CommentThread,
  type PresenceEntry,
} from "./collaboration.repository";

async function ensureProjectAccess(projectId: string, userId: string): Promise<void> {
  const workspaceId = await projectsRepository.getWorkspaceId(projectId);
  if (!workspaceId) {
    throw new NotFoundError("Project", projectId);
  }

  const hasAccess = await workspacesRepository.hasAccess(workspaceId, userId);
  if (!hasAccess) {
    throw new ForbiddenError("You do not have access to this project");
  }
}

export const collaborationService = {
  async listComments(params: {
    project_id: string;
    user_id: string;
    document_id?: string;
    resolved?: boolean;
  }): Promise<CommentThread[]> {
    await ensureProjectAccess(params.project_id, params.user_id);
    return collaborationRepository.listComments({
      project_id: params.project_id,
      document_id: params.document_id,
      resolved: params.resolved,
    });
  },

  async createComment(params: {
    project_id: string;
    user_id: string;
    body: string;
    document_id?: string;
    anchor?: CommentAnchor;
  }): Promise<CommentThread> {
    await ensureProjectAccess(params.project_id, params.user_id);
    return collaborationRepository.createComment({
      project_id: params.project_id,
      document_id: params.document_id,
      anchor: params.anchor,
      user_id: params.user_id,
      body: params.body,
    });
  },

  async addReply(params: {
    comment_id: string;
    user_id: string;
    body: string;
  }): Promise<CommentThread> {
    const thread = await collaborationRepository.getComment(params.comment_id);
    if (!thread) {
      throw new NotFoundError("Comment", params.comment_id);
    }

    await ensureProjectAccess(thread.project_id, params.user_id);
    const updated = await collaborationRepository.addReply(params.comment_id, {
      user_id: params.user_id,
      body: params.body,
    });
    if (!updated) {
      throw new NotFoundError("Comment", params.comment_id);
    }
    return updated;
  },

  async updateComment(params: {
    comment_id: string;
    user_id: string;
    resolved: boolean;
  }): Promise<CommentThread> {
    const thread = await collaborationRepository.getComment(params.comment_id);
    if (!thread) {
      throw new NotFoundError("Comment", params.comment_id);
    }

    await ensureProjectAccess(thread.project_id, params.user_id);
    const updated = await collaborationRepository.updateComment(params.comment_id, {
      resolved: params.resolved,
    });
    if (!updated) {
      throw new NotFoundError("Comment", params.comment_id);
    }
    return updated;
  },

  async listPresence(params: {
    project_id: string;
    user_id: string;
  }): Promise<PresenceEntry[]> {
    await ensureProjectAccess(params.project_id, params.user_id);
    return collaborationRepository.listPresence(params.project_id);
  },

  async updatePresence(params: {
    project_id: string;
    user_id: string;
    status: "online" | "offline";
    display_name?: string;
  }): Promise<PresenceEntry> {
    await ensureProjectAccess(params.project_id, params.user_id);
    const entry = await collaborationRepository.upsertPresence({
      project_id: params.project_id,
      user_id: params.user_id,
      status: params.status,
      display_name: params.display_name,
    });
    collaborationRepository.emitPresenceUpdate(params.project_id, entry);
    return entry;
  },

  async subscribeToPresence(
    project_id: string,
    user_id: string,
    callback: (entry: PresenceEntry) => void
  ): Promise<() => void> {
    await ensureProjectAccess(project_id, user_id);
    return collaborationRepository.subscribeToPresence(project_id, callback);
  },
};
