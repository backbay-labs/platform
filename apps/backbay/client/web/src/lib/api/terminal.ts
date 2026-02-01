/**
 * Terminal API client with REST and SSE support.
 */

import { get, post, del, getAuthToken } from './client';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type SessionStatus = 'active' | 'closed';
export type WorkcellStatus = 'idle' | 'active' | 'locked';

export interface TerminalSession {
  id: string;
  workcellId?: string;
  workcellPath?: string;
  status: SessionStatus;
  cols: number;
  rows: number;
  createdAt: string;
}

export interface Workcell {
  id: string;
  path: string;
  branch?: string;
  status: WorkcellStatus;
}

export interface CreateSessionInput {
  workcellId?: string;
  cols?: number;
  rows?: number;
  shell?: string;
}

export interface ResizeInput {
  cols: number;
  rows: number;
}

export type TerminalEventType = 'output' | 'exit' | 'error';

export interface TerminalEvent {
  type: TerminalEventType;
  sessionId: string;
  data?: string;
  exitCode?: number;
}

export type TerminalStreamEvent =
  | { type: 'connected'; session: TerminalSession }
  | TerminalEvent;

// -----------------------------------------------------------------------------
// REST API
// -----------------------------------------------------------------------------

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8081';

export const terminalApi = {
  /**
   * List available Cyntra workcells.
   */
  async listWorkcells(): Promise<Workcell[]> {
    return get<Workcell[]>('/terminal/workcells');
  },

  /**
   * List active PTY sessions.
   */
  async listSessions(): Promise<TerminalSession[]> {
    return get<TerminalSession[]>('/terminal/sessions');
  },

  /**
   * Get a single session by ID.
   */
  async getSession(id: string): Promise<TerminalSession> {
    return get<TerminalSession>(`/terminal/sessions/${id}`);
  },

  /**
   * Create a new PTY session.
   */
  async createSession(input: CreateSessionInput = {}): Promise<TerminalSession> {
    return post<TerminalSession>('/terminal/sessions', input);
  },

  /**
   * Write input to a session.
   */
  async writeToSession(id: string, data: string): Promise<void> {
    await post<{ written: boolean }>(`/terminal/sessions/${id}/write`, { data });
  },

  /**
   * Resize a session.
   */
  async resizeSession(id: string, input: ResizeInput): Promise<void> {
    await post<{ resized: boolean }>(`/terminal/sessions/${id}/resize`, input);
  },

  /**
   * Kill a session.
   */
  async killSession(id: string): Promise<void> {
    await del<{ killed: boolean }>(`/terminal/sessions/${id}`);
  },

  /**
   * Get session output history.
   */
  async getSessionHistory(id: string): Promise<string> {
    const result = await get<{ history: string }>(`/terminal/sessions/${id}/history`);
    return result.history;
  },

  // ---------------------------------------------------------------------------
  // SSE Subscription
  // ---------------------------------------------------------------------------

  /**
   * Subscribe to terminal session events via SSE.
   * Returns a cleanup function to close the connection.
   */
  subscribeToSession(
    sessionId: string,
    onEvent: (event: TerminalStreamEvent) => void,
    onError?: (error: Event) => void
  ): () => void {
    const url = new URL(`/api/v1/terminal/sessions/${sessionId}/stream`, API_BASE);
    const authToken = getAuthToken();
    if (authToken) {
      url.searchParams.set('access_token', authToken);
    }

    const source = new EventSource(url.toString(), { withCredentials: true });

    // Handle initial connection with session info
    source.addEventListener('connected', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as { session: TerminalSession };
        onEvent({ type: 'connected', session: data.session });
      } catch (err) {
        console.error('Failed to parse connected event:', err);
      }
    });

    // Handle output events
    source.addEventListener('output', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as TerminalEvent;
        onEvent(data);
      } catch (err) {
        console.error('Failed to parse output event:', err);
      }
    });

    // Handle exit events
    source.addEventListener('exit', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as TerminalEvent;
        onEvent(data);
      } catch (err) {
        console.error('Failed to parse exit event:', err);
      }
    });

    // Handle error events
    source.addEventListener('error', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as TerminalEvent;
        onEvent(data);
      } catch {
        // Native error event, not our custom error
        onError?.(event);
      }
    });

    // Handle connection errors
    source.onerror = (err) => {
      onError?.(err);
      // EventSource will auto-retry
    };

    // Return cleanup function
    return () => {
      source.close();
    };
  },
};
