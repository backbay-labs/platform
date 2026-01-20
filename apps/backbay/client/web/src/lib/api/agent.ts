/**
 * Agent API client with REST and SSE support for chat.
 */

import { get, post, del, getAuthToken } from './client';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type AgentState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';
export type AgentMood = 'neutral' | 'positive' | 'concerned' | 'alert';
export type MessageRole = 'user' | 'assistant' | 'system';

export interface AgentMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  metadata?: {
    toolCalls?: Array<{
      id: string;
      name: string;
      args: Record<string, unknown>;
      result?: unknown;
    }>;
    thinking?: string;
    tokens?: {
      input: number;
      output: number;
    };
  };
}

export interface AgentSession {
  id: string;
  title?: string;
  agentState: AgentState;
  agentMood: AgentMood;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  metadata?: Record<string, unknown>;
}

export interface CreateSessionInput {
  title?: string;
  metadata?: Record<string, unknown>;
}

export interface SendMessageInput {
  content: string;
}

// -----------------------------------------------------------------------------
// SSE Event Types
// -----------------------------------------------------------------------------

export type AgentEventType =
  | 'session:created'
  | 'session:updated'
  | 'session:deleted'
  | 'message:created'
  | 'message:delta'
  | 'state:changed';

export type AgentEvent =
  | { type: 'session:created'; session: AgentSession }
  | { type: 'session:updated'; session: AgentSession }
  | { type: 'session:deleted'; sessionId: string }
  | { type: 'message:created'; message: AgentMessage }
  | { type: 'message:delta'; sessionId: string; messageId: string; delta: string }
  | { type: 'state:changed'; sessionId: string; state: AgentState; mood: AgentMood };

export type AgentStreamEvent =
  | { type: 'connected'; sessions: AgentSession[] }
  | AgentEvent;

export type SessionStreamEvent =
  | { type: 'connected'; session: AgentSession; messages: AgentMessage[] }
  | AgentEvent;

// -----------------------------------------------------------------------------
// REST API
// -----------------------------------------------------------------------------

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const agentApi = {
  // ---------------------------------------------------------------------------
  // Sessions
  // ---------------------------------------------------------------------------

  /**
   * List all agent sessions.
   */
  async listSessions(): Promise<AgentSession[]> {
    return get<AgentSession[]>('/agent/sessions');
  },

  /**
   * Get a single session by ID.
   */
  async getSession(sessionId: string): Promise<AgentSession> {
    return get<AgentSession>(`/agent/sessions/${sessionId}`);
  },

  /**
   * Create a new agent session.
   */
  async createSession(input?: CreateSessionInput): Promise<AgentSession> {
    return post<AgentSession>('/agent/sessions', input ?? {});
  },

  /**
   * Delete a session.
   */
  async deleteSession(sessionId: string): Promise<void> {
    await del<{ deleted: boolean }>(`/agent/sessions/${sessionId}`);
  },

  // ---------------------------------------------------------------------------
  // Messages
  // ---------------------------------------------------------------------------

  /**
   * Get messages for a session.
   */
  async getMessages(
    sessionId: string,
    params?: { limit?: number; before?: string }
  ): Promise<AgentMessage[]> {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set('limit', String(params.limit));
    if (params?.before) searchParams.set('before', params.before);
    const query = searchParams.toString();
    return get<AgentMessage[]>(
      `/agent/sessions/${sessionId}/messages${query ? `?${query}` : ''}`
    );
  },

  /**
   * Send a message to the agent.
   * This triggers the agent's response (streamed via SSE).
   */
  async sendMessage(sessionId: string, input: SendMessageInput): Promise<AgentMessage> {
    return post<AgentMessage>(`/agent/sessions/${sessionId}/messages`, input);
  },

  // ---------------------------------------------------------------------------
  // Demo
  // ---------------------------------------------------------------------------

  /**
   * Create a demo session with a welcome message.
   */
  async createDemoSession(): Promise<AgentSession> {
    return post<AgentSession>('/agent/demo');
  },

  // ---------------------------------------------------------------------------
  // SSE Subscriptions
  // ---------------------------------------------------------------------------

  /**
   * Subscribe to all agent events (global).
   * Returns a cleanup function to close the connection.
   */
  subscribeToAgentEvents(
    onEvent: (event: AgentStreamEvent) => void,
    onError?: (error: Event) => void
  ): () => void {
    const url = new URL('/api/v1/agent/stream', API_BASE);
    const authToken = getAuthToken();
    if (authToken) {
      url.searchParams.set('access_token', authToken);
    }

    const source = new EventSource(url.toString(), { withCredentials: true });

    // Handle initial connection
    source.addEventListener('connected', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { sessions: AgentSession[] };
        onEvent({ type: 'connected', sessions: data.sessions });
      } catch (err) {
        console.error('Failed to parse connected event:', err);
      }
    });

    // Handle all agent event types
    const eventTypes: AgentEventType[] = [
      'session:created',
      'session:updated',
      'session:deleted',
      'message:created',
      'message:delta',
      'state:changed',
    ];

    eventTypes.forEach((eventType) => {
      source.addEventListener(eventType, (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data) as AgentEvent;
          onEvent(data);
        } catch (err) {
          console.error(`Failed to parse ${eventType} event:`, err);
        }
      });
    });

    source.onerror = (err) => {
      onError?.(err);
    };

    return () => source.close();
  },

  /**
   * Subscribe to a specific session's events (for chat UI).
   * Returns a cleanup function to close the connection.
   */
  subscribeToSession(
    sessionId: string,
    onEvent: (event: SessionStreamEvent) => void,
    onError?: (error: Event) => void
  ): () => void {
    const url = new URL(`/api/v1/agent/sessions/${sessionId}/stream`, API_BASE);
    const authToken = getAuthToken();
    if (authToken) {
      url.searchParams.set('access_token', authToken);
    }

    const source = new EventSource(url.toString(), { withCredentials: true });

    // Handle initial connection with session and messages
    source.addEventListener('connected', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as {
          session: AgentSession;
          messages: AgentMessage[];
        };
        onEvent({ type: 'connected', session: data.session, messages: data.messages });
      } catch (err) {
        console.error('Failed to parse connected event:', err);
      }
    });

    // Handle session-specific events
    const eventTypes: AgentEventType[] = [
      'session:updated',
      'message:created',
      'message:delta',
      'state:changed',
    ];

    eventTypes.forEach((eventType) => {
      source.addEventListener(eventType, (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data) as AgentEvent;
          onEvent(data);
        } catch (err) {
          console.error(`Failed to parse ${eventType} event:`, err);
        }
      });
    });

    source.onerror = (err) => {
      onError?.(err);
    };

    return () => source.close();
  },
};
