import { randomUUID } from "crypto";

export interface CommentAnchor {
  start: number;
  end: number;
  text?: string;
}

export interface CommentMessage {
  id: string;
  body: string;
  user_id: string;
  created_at: string;
}

export interface CommentThread {
  id: string;
  project_id: string;
  document_id: string | null;
  anchor: CommentAnchor | null;
  resolved: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  messages: CommentMessage[];
}

export interface PresenceEntry {
  project_id: string;
  user_id: string;
  status: "online" | "offline";
  display_name: string | null;
  last_seen_at: string;
}

function toIso(date: Date): string {
  return date.toISOString();
}

const memoryComments = new Map<string, CommentThread>();
const memoryPresence = new Map<string, Map<string, PresenceEntry>>();
const presenceSubscribers = new Map<string, Set<(entry: PresenceEntry) => void>>();

export const collaborationRepository = {
  async listComments(params: {
    project_id: string;
    document_id?: string;
    resolved?: boolean;
  }): Promise<CommentThread[]> {
    return Array.from(memoryComments.values())
      .filter((thread) => thread.project_id === params.project_id)
      .filter((thread) => (params.document_id ? thread.document_id === params.document_id : true))
      .filter((thread) => (params.resolved !== undefined ? thread.resolved === params.resolved : true))
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  },

  async getComment(id: string): Promise<CommentThread | null> {
    return memoryComments.get(id) ?? null;
  },

  async createComment(input: {
    project_id: string;
    document_id?: string;
    anchor?: CommentAnchor;
    user_id: string;
    body: string;
  }): Promise<CommentThread> {
    const now = new Date();
    const id = `cmt-${randomUUID().slice(0, 8)}`;
    const message: CommentMessage = {
      id: `msg-${randomUUID().slice(0, 8)}`,
      body: input.body,
      user_id: input.user_id,
      created_at: toIso(now),
    };
    const thread: CommentThread = {
      id,
      project_id: input.project_id,
      document_id: input.document_id ?? null,
      anchor: input.anchor ?? null,
      resolved: false,
      created_by: input.user_id,
      created_at: toIso(now),
      updated_at: toIso(now),
      messages: [message],
    };
    memoryComments.set(id, thread);
    return thread;
  },

  async addReply(id: string, input: { user_id: string; body: string }): Promise<CommentThread | null> {
    const thread = memoryComments.get(id);
    if (!thread) return null;

    const now = new Date();
    const message: CommentMessage = {
      id: `msg-${randomUUID().slice(0, 8)}`,
      body: input.body,
      user_id: input.user_id,
      created_at: toIso(now),
    };
    const updated: CommentThread = {
      ...thread,
      updated_at: toIso(now),
      messages: [...thread.messages, message],
    };
    memoryComments.set(id, updated);
    return updated;
  },

  async updateComment(id: string, input: { resolved?: boolean }): Promise<CommentThread | null> {
    const thread = memoryComments.get(id);
    if (!thread) return null;

    const updated: CommentThread = {
      ...thread,
      resolved: input.resolved ?? thread.resolved,
      updated_at: toIso(new Date()),
    };
    memoryComments.set(id, updated);
    return updated;
  },

  async listPresence(project_id: string): Promise<PresenceEntry[]> {
    const presence = memoryPresence.get(project_id);
    if (!presence) return [];
    return Array.from(presence.values()).sort(
      (a, b) => new Date(b.last_seen_at).getTime() - new Date(a.last_seen_at).getTime()
    );
  },

  async upsertPresence(input: {
    project_id: string;
    user_id: string;
    status: "online" | "offline";
    display_name?: string;
  }): Promise<PresenceEntry> {
    const now = new Date();
    const entry: PresenceEntry = {
      project_id: input.project_id,
      user_id: input.user_id,
      status: input.status,
      display_name: input.display_name ?? null,
      last_seen_at: toIso(now),
    };

    let presence = memoryPresence.get(input.project_id);
    if (!presence) {
      presence = new Map<string, PresenceEntry>();
      memoryPresence.set(input.project_id, presence);
    }
    presence.set(input.user_id, entry);
    return entry;
  },

  subscribeToPresence(
    project_id: string,
    callback: (entry: PresenceEntry) => void
  ): () => void {
    let subscribers = presenceSubscribers.get(project_id);
    if (!subscribers) {
      subscribers = new Set();
      presenceSubscribers.set(project_id, subscribers);
    }
    subscribers.add(callback);

    return () => {
      subscribers?.delete(callback);
      if (subscribers?.size === 0) {
        presenceSubscribers.delete(project_id);
      }
    };
  },

  emitPresenceUpdate(project_id: string, entry: PresenceEntry): void {
    const subscribers = presenceSubscribers.get(project_id);
    if (!subscribers) return;
    for (const callback of subscribers) {
      callback(entry);
    }
  },
};
