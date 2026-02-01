import { get, post, patch, getAuthToken } from './client';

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
  status: 'online' | 'offline';
  display_name: string | null;
  last_seen_at: string;
}

export type PresenceEvent =
  | { type: 'connected'; project_id: string }
  | { type: 'snapshot'; presence: PresenceEntry[] }
  | { type: 'update'; entry: PresenceEntry };

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function parsePresencePayload<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    console.error('Failed to parse presence payload:', error);
    return null;
  }
}

export const collaborationApi = {
  listComments(
    projectId: string,
    params?: { document_id?: string; resolved?: boolean }
  ): Promise<CommentThread[]> {
    const searchParams = new URLSearchParams();
    if (params?.document_id) searchParams.set('document_id', params.document_id);
    if (params?.resolved !== undefined) searchParams.set('resolved', String(params.resolved));
    const query = searchParams.toString();
    return get<CommentThread[]>(`/projects/${projectId}/comments${query ? `?${query}` : ''}`);
  },

  createComment(
    projectId: string,
    input: { body: string; document_id?: string; anchor?: CommentAnchor }
  ): Promise<CommentThread> {
    return post<CommentThread>(`/projects/${projectId}/comments`, input);
  },

  addReply(commentId: string, input: { body: string }): Promise<CommentThread> {
    return post<CommentThread>(`/comments/${commentId}/replies`, input);
  },

  updateComment(commentId: string, input: { resolved: boolean }): Promise<CommentThread> {
    return patch<CommentThread>(`/comments/${commentId}`, input);
  },

  listPresence(projectId: string): Promise<PresenceEntry[]> {
    return get<PresenceEntry[]>(`/projects/${projectId}/presence`);
  },

  updatePresence(
    projectId: string,
    input: { status: 'online' | 'offline'; display_name?: string }
  ): Promise<PresenceEntry> {
    return post<PresenceEntry>(`/projects/${projectId}/presence`, input);
  },

  subscribeToPresence(
    projectId: string,
    onEvent: (event: PresenceEvent) => void
  ): EventSource {
    const url = new URL(`/api/v1/projects/${projectId}/presence/stream`, API_BASE);
    const authToken = getAuthToken();
    if (authToken) {
      url.searchParams.set('access_token', authToken);
    }
    const source = new EventSource(url.toString(), { withCredentials: true });

    source.addEventListener('connected', (event) => {
      const payload = parsePresencePayload<{ project_id: string }>((event as MessageEvent).data);
      if (payload?.project_id) {
        onEvent({ type: 'connected', project_id: payload.project_id });
      }
    });

    source.addEventListener('snapshot', (event) => {
      const payload = parsePresencePayload<PresenceEntry[]>((event as MessageEvent).data);
      if (payload) {
        onEvent({ type: 'snapshot', presence: payload });
      }
    });

    source.addEventListener('update', (event) => {
      const payload = parsePresencePayload<PresenceEntry>((event as MessageEvent).data);
      if (payload) {
        onEvent({ type: 'update', entry: payload });
      }
    });

    return source;
  },
};
