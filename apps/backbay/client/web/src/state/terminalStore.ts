/**
 * Terminal store for managing PTY sessions with xterm.js.
 */

import { create } from 'zustand';
import { useShallow } from 'zustand/shallow';
import {
  terminalApi,
  type TerminalSession,
  type Workcell,
  type TerminalStreamEvent,
} from '@/lib/api/terminal';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SessionState {
  session: TerminalSession;
  history: string;
  unsubscribe: (() => void) | null;
  isConnected: boolean;
}

export interface HypersendOptions {
  destination: 'claude' | 'chatgpt';
  includeHistory?: boolean;
  historyLines?: number;
}

export interface HypersendContext {
  terminalOutput: string;
  workcellId?: string;
  workcellPath?: string;
  formatted: string;
}

// -----------------------------------------------------------------------------
// Store
// -----------------------------------------------------------------------------

interface TerminalStore {
  // State
  workcells: Workcell[];
  sessions: Map<string, SessionState>;
  activeSessionId: string | null;
  isLoadingWorkcells: boolean;
  error: string | null;

  // Actions
  fetchWorkcells(): Promise<void>;
  createSession(workcellId?: string): Promise<string>;
  killSession(sessionId: string): Promise<void>;
  setActiveSession(sessionId: string | null): void;
  writeToSession(sessionId: string, data: string): Promise<void>;
  resizeSession(sessionId: string, cols: number, rows: number): Promise<void>;

  // SSE
  connectToSession(sessionId: string): void;
  disconnectFromSession(sessionId: string): void;
  appendHistory(sessionId: string, data: string): void;

  // Hypersend
  getSessionContext(sessionId: string, options?: Partial<HypersendOptions>): HypersendContext | null;
  hypersend(sessionId: string, options: HypersendOptions): void;

  // Internal
  _handleSessionEvent(sessionId: string, event: TerminalStreamEvent): void;
}

export const useTerminalStore = create<TerminalStore>((set, get) => ({
  // Initial state
  workcells: [],
  sessions: new Map(),
  activeSessionId: null,
  isLoadingWorkcells: false,
  error: null,

  // Fetch available workcells
  async fetchWorkcells() {
    set({ isLoadingWorkcells: true, error: null });
    try {
      const workcells = await terminalApi.listWorkcells();
      set({ workcells, isLoadingWorkcells: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to fetch workcells',
        isLoadingWorkcells: false,
      });
    }
  },

  // Create a new session
  async createSession(workcellId?: string): Promise<string> {
    try {
      const session = await terminalApi.createSession({
        workcellId,
        cols: 80,
        rows: 24,
      });

      const sessionState: SessionState = {
        session,
        history: '',
        unsubscribe: null,
        isConnected: false,
      };

      set((state) => {
        const newSessions = new Map(state.sessions);
        newSessions.set(session.id, sessionState);
        return {
          sessions: newSessions,
          activeSessionId: session.id,
          error: null,
        };
      });

      // Auto-connect to the session
      get().connectToSession(session.id);

      return session.id;
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to create session',
      });
      throw err;
    }
  },

  // Kill a session
  async killSession(sessionId: string) {
    try {
      // Disconnect first
      get().disconnectFromSession(sessionId);

      await terminalApi.killSession(sessionId);

      set((state) => {
        const newSessions = new Map(state.sessions);
        newSessions.delete(sessionId);

        // Update active session if needed
        let newActiveId = state.activeSessionId;
        if (state.activeSessionId === sessionId) {
          const remaining = Array.from(newSessions.keys());
          newActiveId = remaining.length > 0 ? remaining[0] : null;
        }

        return {
          sessions: newSessions,
          activeSessionId: newActiveId,
          error: null,
        };
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to kill session',
      });
    }
  },

  // Set active session
  setActiveSession(sessionId: string | null) {
    set({ activeSessionId: sessionId });
  },

  // Write to session
  async writeToSession(sessionId: string, data: string) {
    try {
      await terminalApi.writeToSession(sessionId, data);
    } catch (err) {
      console.error('Failed to write to session:', err);
    }
  },

  // Resize session
  async resizeSession(sessionId: string, cols: number, rows: number) {
    try {
      await terminalApi.resizeSession(sessionId, { cols, rows });

      set((state) => {
        const sessionState = state.sessions.get(sessionId);
        if (!sessionState) return state;

        const newSessions = new Map(state.sessions);
        newSessions.set(sessionId, {
          ...sessionState,
          session: {
            ...sessionState.session,
            cols,
            rows,
          },
        });

        return { sessions: newSessions };
      });
    } catch (err) {
      console.error('Failed to resize session:', err);
    }
  },

  // Connect to session SSE
  connectToSession(sessionId: string) {
    const state = get();
    const sessionState = state.sessions.get(sessionId);
    if (!sessionState || sessionState.isConnected) return;

    const unsubscribe = terminalApi.subscribeToSession(
      sessionId,
      (event) => get()._handleSessionEvent(sessionId, event),
      (error) => console.error('SSE error:', error)
    );

    set((state) => {
      const newSessions = new Map(state.sessions);
      const existing = newSessions.get(sessionId);
      if (existing) {
        newSessions.set(sessionId, {
          ...existing,
          unsubscribe,
          isConnected: true,
        });
      }
      return { sessions: newSessions };
    });
  },

  // Disconnect from session SSE
  disconnectFromSession(sessionId: string) {
    const state = get();
    const sessionState = state.sessions.get(sessionId);
    if (!sessionState?.unsubscribe) return;

    sessionState.unsubscribe();

    set((state) => {
      const newSessions = new Map(state.sessions);
      const existing = newSessions.get(sessionId);
      if (existing) {
        newSessions.set(sessionId, {
          ...existing,
          unsubscribe: null,
          isConnected: false,
        });
      }
      return { sessions: newSessions };
    });
  },

  // Append to session history
  appendHistory(sessionId: string, data: string) {
    set((state) => {
      const sessionState = state.sessions.get(sessionId);
      if (!sessionState) return state;

      const newSessions = new Map(state.sessions);
      // Limit history to 100KB
      let newHistory = sessionState.history + data;
      if (newHistory.length > 100000) {
        newHistory = newHistory.slice(-100000);
      }

      newSessions.set(sessionId, {
        ...sessionState,
        history: newHistory,
      });

      return { sessions: newSessions };
    });
  },

  // Handle SSE events
  _handleSessionEvent(sessionId: string, event: TerminalStreamEvent) {
    if (event.type === 'connected') {
      // Session connected
      return;
    }

    if (event.type === 'output' && event.data) {
      get().appendHistory(sessionId, event.data);
    }

    if (event.type === 'exit') {
      set((state) => {
        const sessionState = state.sessions.get(sessionId);
        if (!sessionState) return state;

        const newSessions = new Map(state.sessions);
        newSessions.set(sessionId, {
          ...sessionState,
          session: {
            ...sessionState.session,
            status: 'closed',
          },
          isConnected: false,
        });

        return { sessions: newSessions };
      });
    }
  },

  // Get session context for Hypersend
  getSessionContext(sessionId: string, options?: Partial<HypersendOptions>): HypersendContext | null {
    const sessionState = get().sessions.get(sessionId);
    if (!sessionState) return null;

    const { session, history } = sessionState;
    const includeHistory = options?.includeHistory ?? true;
    const historyLines = options?.historyLines ?? 100;

    // Get recent terminal output
    let terminalOutput = '';
    if (includeHistory && history) {
      const lines = history.split('\n');
      terminalOutput = lines.slice(-historyLines).join('\n').trim();
    }

    // Format the context as markdown
    let formatted = '## Terminal Context\n\n';

    if (session.workcellId) {
      formatted += `**Workcell:** ${session.workcellId}\n`;
    }
    if (session.workcellPath) {
      formatted += `**Path:** \`${session.workcellPath}\`\n`;
    }

    if (terminalOutput) {
      formatted += '\n### Terminal Output\n\n```\n';
      formatted += terminalOutput;
      formatted += '\n```\n';
    }

    return {
      terminalOutput,
      workcellId: session.workcellId,
      workcellPath: session.workcellPath,
      formatted,
    };
  },

  // Hypersend: copy context and open destination
  hypersend(sessionId: string, options: HypersendOptions) {
    const context = get().getSessionContext(sessionId, options);
    if (!context) return;

    // Copy to clipboard
    navigator.clipboard.writeText(context.formatted).catch((err) => {
      console.error('Failed to copy to clipboard:', err);
    });

    // Open destination
    const urls: Record<string, string> = {
      claude: 'https://claude.ai/new',
      chatgpt: 'https://chatgpt.com',
    };

    const url = urls[options.destination];
    if (url) {
      window.open(url, '_blank');
    }
  },
}));

// -----------------------------------------------------------------------------
// Selector Hooks
// -----------------------------------------------------------------------------

export function useActiveSession(): SessionState | null {
  return useTerminalStore((state) => {
    if (!state.activeSessionId) return null;
    return state.sessions.get(state.activeSessionId) ?? null;
  });
}

export function useSession(sessionId: string): SessionState | undefined {
  return useTerminalStore((state) => state.sessions.get(sessionId));
}

export function useSessionIds(): string[] {
  return useTerminalStore(
    useShallow((state) => Array.from(state.sessions.keys()))
  );
}

export function useWorkcells(): Workcell[] {
  return useTerminalStore((state) => state.workcells);
}

export function useTerminalActions() {
  return useTerminalStore(
    useShallow((state) => ({
      fetchWorkcells: state.fetchWorkcells,
      createSession: state.createSession,
      killSession: state.killSession,
      setActiveSession: state.setActiveSession,
      writeToSession: state.writeToSession,
      resizeSession: state.resizeSession,
      hypersend: state.hypersend,
    }))
  );
}
