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
// Storage Keys
// -----------------------------------------------------------------------------

const STORAGE_KEYS = {
  SESSION_IDS: 'terminal:sessionIds',
  ACTIVE_SESSION: 'terminal:activeSession',
  COMMAND_HISTORY: 'terminal:commandHistory',
} as const;

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SessionState {
  session: TerminalSession;
  history: string;
  unsubscribe: (() => void) | null;
  isConnected: boolean;
  isRecovering?: boolean;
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

export interface ClipboardFeedback {
  type: 'copy' | 'paste';
  text: string;
  timestamp: number;
}

// -----------------------------------------------------------------------------
// Storage Helpers
// -----------------------------------------------------------------------------

function loadFromStorage<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function saveToStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error('Failed to save to localStorage:', err);
  }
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
  isRecoveringSessions: boolean;
  error: string | null;
  commandHistory: string[];
  clipboardFeedback: ClipboardFeedback | null;

  // Actions
  fetchWorkcells(): Promise<void>;
  createSession(workcellId?: string): Promise<string>;
  killSession(sessionId: string): Promise<void>;
  setActiveSession(sessionId: string | null): void;
  writeToSession(sessionId: string, data: string): Promise<void>;
  resizeSession(sessionId: string, cols: number, rows: number): Promise<void>;

  // Session Recovery
  recoverSessions(): Promise<void>;
  persistSessionIds(): void;

  // Command History
  addToCommandHistory(command: string): void;
  getCommandHistory(): string[];
  clearCommandHistory(): void;

  // Clipboard Feedback
  setClipboardFeedback(feedback: ClipboardFeedback | null): void;
  showCopyFeedback(text: string): void;
  showPasteFeedback(text: string): void;

  // SSE
  connectToSession(sessionId: string): void;
  disconnectFromSession(sessionId: string): void;
  appendHistory(sessionId: string, data: string): void;

  // Hypersend
  getSessionContext(sessionId: string, options?: Partial<HypersendOptions>): HypersendContext | null;
  hypersend(sessionId: string, options: HypersendOptions): void;

  // Internal
  _handleSessionEvent(sessionId: string, event: TerminalStreamEvent): void;
  _showClipboardFeedback(type: 'copy' | 'paste', text: string): void;
}

export const useTerminalStore = create<TerminalStore>((set, get) => ({
  // Initial state
  workcells: [],
  sessions: new Map(),
  activeSessionId: null,
  isLoadingWorkcells: false,
  isRecoveringSessions: false,
  error: null,
  commandHistory: loadFromStorage<string[]>(STORAGE_KEYS.COMMAND_HISTORY, []),
  clipboardFeedback: null,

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

      // Persist session IDs
      get().persistSessionIds();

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

      // Persist updated session IDs
      get().persistSessionIds();
      saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, get().activeSessionId);
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to kill session',
      });
    }
  },

  // Set active session
  setActiveSession(sessionId: string | null) {
    set({ activeSessionId: sessionId });
    saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, sessionId);
  },

  // Session Recovery - restore sessions from localStorage
  async recoverSessions() {
    // Guard against re-entry
    if (get().isRecoveringSessions) return;

    const savedIds = loadFromStorage<string[]>(STORAGE_KEYS.SESSION_IDS, []);
    if (savedIds.length === 0) return;

    set({ isRecoveringSessions: true });

    try {
      // Fetch existing sessions from BFF
      const existingSessions = await terminalApi.listSessions();
      const existingIds = new Set(existingSessions.map(s => s.id));

      // Filter saved IDs to only include still-existing sessions
      const validIds = savedIds.filter(id => existingIds.has(id));

      if (validIds.length === 0) {
        saveToStorage(STORAGE_KEYS.SESSION_IDS, []);
        set({ isRecoveringSessions: false });
        return;
      }

      // Restore each valid session
      for (const id of validIds) {
        const session = existingSessions.find(s => s.id === id);
        if (!session || session.status === 'closed') continue;

        // Fetch history for the session
        let history = '';
        try {
          history = await terminalApi.getSessionHistory(id);
        } catch {
          // Session may not have history endpoint, continue anyway
        }

        const sessionState: SessionState = {
          session,
          history,
          unsubscribe: null,
          isConnected: false,
          isRecovering: true,
        };

        set((state) => {
          const newSessions = new Map(state.sessions);
          newSessions.set(id, sessionState);
          return { sessions: newSessions };
        });

        // Reconnect to SSE
        get().connectToSession(id);

        // Clear recovering flag
        set((state) => {
          const newSessions = new Map(state.sessions);
          const existing = newSessions.get(id);
          if (existing) {
            newSessions.set(id, { ...existing, isRecovering: false });
          }
          return { sessions: newSessions };
        });
      }

      // Restore active session
      const savedActiveId = loadFromStorage<string | null>(STORAGE_KEYS.ACTIVE_SESSION, null);
      if (savedActiveId && validIds.includes(savedActiveId)) {
        set({ activeSessionId: savedActiveId });
      } else if (validIds.length > 0) {
        set({ activeSessionId: validIds[0] });
      }

      // Update storage with valid IDs only
      saveToStorage(STORAGE_KEYS.SESSION_IDS, validIds);
    } catch (err) {
      console.error('Failed to recover sessions:', err);
    } finally {
      set({ isRecoveringSessions: false });
    }
  },

  // Persist session IDs to localStorage
  persistSessionIds() {
    const sessionIds = Array.from(get().sessions.keys());
    saveToStorage(STORAGE_KEYS.SESSION_IDS, sessionIds);
  },

  // Command History
  addToCommandHistory(command: string) {
    const trimmed = command.trim();
    if (!trimmed) return;

    set((state) => {
      // Don't add duplicates of the last command
      if (state.commandHistory.length > 0 && state.commandHistory[state.commandHistory.length - 1] === trimmed) {
        return state;
      }

      // Limit to 1000 commands
      const newHistory = [...state.commandHistory, trimmed].slice(-1000);
      saveToStorage(STORAGE_KEYS.COMMAND_HISTORY, newHistory);
      return { commandHistory: newHistory };
    });
  },

  getCommandHistory() {
    return get().commandHistory;
  },

  clearCommandHistory() {
    set({ commandHistory: [] });
    saveToStorage(STORAGE_KEYS.COMMAND_HISTORY, []);
  },

  // Clipboard Feedback
  setClipboardFeedback(feedback: ClipboardFeedback | null) {
    set({ clipboardFeedback: feedback });
  },

  showCopyFeedback(text: string) {
    get()._showClipboardFeedback('copy', text);
  },

  showPasteFeedback(text: string) {
    get()._showClipboardFeedback('paste', text);
  },

  _showClipboardFeedback(type: 'copy' | 'paste', text: string) {
    const feedback: ClipboardFeedback = {
      type,
      text: text.length > 50 ? `${text.slice(0, 50)}...` : text,
      timestamp: Date.now(),
    };
    set({ clipboardFeedback: feedback });

    // Auto-clear after 2 seconds
    setTimeout(() => {
      const current = get().clipboardFeedback;
      if (current && current.timestamp === feedback.timestamp) {
        set({ clipboardFeedback: null });
      }
    }, 2000);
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
      recoverSessions: state.recoverSessions,
      addToCommandHistory: state.addToCommandHistory,
      clearCommandHistory: state.clearCommandHistory,
      showCopyFeedback: state.showCopyFeedback,
      showPasteFeedback: state.showPasteFeedback,
    }))
  );
}

export function useCommandHistory(): string[] {
  return useTerminalStore((state) => state.commandHistory);
}

export function useClipboardFeedback(): ClipboardFeedback | null {
  return useTerminalStore((state) => state.clipboardFeedback);
}

export function useIsRecoveringSessions(): boolean {
  return useTerminalStore((state) => state.isRecoveringSessions);
}
