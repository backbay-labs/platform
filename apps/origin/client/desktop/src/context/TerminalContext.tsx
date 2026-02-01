/**
 * TerminalContext - Global state management for PTY sessions
 *
 * Provides:
 * - PTY session list and active session
 * - Session CRUD operations
 * - PTY event subscription (output, exit)
 *
 * Note: xterm DOM management is handled by the TerminalsView component
 * since it's tightly coupled to the DOM element lifecycle.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { listen } from "@tauri-apps/api/event";
import type { PtySessionInfo } from "@/types";
import {
  createPty as createPtyService,
  listPty as listPtyService,
  killPty as killPtyService,
  writePty as writePtyService,
  resizePty as resizePtyService,
} from "@/services";

// =============================================================================
// Context Types
// =============================================================================

interface TerminalContextValue {
  // State
  sessions: PtySessionInfo[];
  activeSessionId: string | null;
  activeSession: PtySessionInfo | null;
  error: string | null;

  // Session actions
  setActiveSessionId: (id: string | null) => void;
  createSession: (cwd: string | null, cols?: number, rows?: number) => Promise<string | null>;
  killSession: (sessionId: string) => Promise<void>;

  // PTY I/O
  writeToSession: (sessionId: string, data: string) => Promise<void>;
  resizeSession: (sessionId: string, cols: number, rows: number) => Promise<void>;

  // Event callbacks (for xterm integration)
  onPtyOutput: (callback: (sessionId: string, data: string) => void) => () => void;
  onPtyExit: (callback: (sessionId: string, exitCode: number | null) => void) => () => void;

  // Helpers
  clearError: () => void;
  refreshSessions: () => Promise<void>;
}

const TerminalContext = createContext<TerminalContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface TerminalProviderProps {
  children: ReactNode;
}

export function TerminalProvider({ children }: TerminalProviderProps) {
  const [sessions, setSessions] = useState<PtySessionInfo[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Callback refs for external subscribers (xterm)
  const outputCallbacksRef = useRef<Set<(sessionId: string, data: string) => void>>(new Set());
  const exitCallbacksRef = useRef<Set<(sessionId: string, exitCode: number | null) => void>>(
    new Set()
  );

  // Derived state
  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  // Fetch sessions on mount
  useEffect(() => {
    (async () => {
      try {
        const list = await listPtyService();
        setSessions(list);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, []);

  // Subscribe to PTY events
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    (async () => {
      // PTY output events
      const unlistenOutput = await listen<{ session_id: string; data: string }>(
        "pty_output",
        (event) => {
          const { session_id, data } = event.payload;
          // Notify all subscribers
          outputCallbacksRef.current.forEach((cb) => cb(session_id, data));
        }
      );
      unsubs.push(unlistenOutput);

      // PTY exit events
      const unlistenExit = await listen<{
        session_id: string;
        exit_code: number | null;
      }>("pty_exit", (event) => {
        const { session_id, exit_code } = event.payload;

        // Update sessions list
        setSessions((prev) => prev.filter((s) => s.id !== session_id));

        // Clear active session if it exited
        setActiveSessionId((prev) => (prev === session_id ? null : prev));

        // Notify subscribers
        exitCallbacksRef.current.forEach((cb) => cb(session_id, exit_code));
      });
      unsubs.push(unlistenExit);
    })();

    return () => {
      for (const u of unsubs) u();
    };
  }, []);

  // Public API
  const createSession = useCallback(
    async (cwd: string | null, cols = 120, rows = 34): Promise<string | null> => {
      try {
        const id = await createPtyService({ cwd, cols, rows });
        const list = await listPtyService();
        setSessions(list);
        setActiveSessionId(id);
        return id;
      } catch (e) {
        setError(String(e));
        return null;
      }
    },
    []
  );

  const killSession = useCallback(async (sessionId: string) => {
    try {
      await killPtyService(sessionId);
      // Session removal happens via pty_exit event
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const writeToSession = useCallback(async (sessionId: string, data: string) => {
    try {
      await writePtyService({ sessionId, data });
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const resizeSession = useCallback(async (sessionId: string, cols: number, rows: number) => {
    try {
      await resizePtyService({ sessionId, cols, rows });
    } catch {
      // Silently ignore resize errors (common during rapid resizing)
    }
  }, []);

  // Callback registration for xterm integration
  const onPtyOutput = useCallback((callback: (sessionId: string, data: string) => void) => {
    outputCallbacksRef.current.add(callback);
    return () => {
      outputCallbacksRef.current.delete(callback);
    };
  }, []);

  const onPtyExit = useCallback(
    (callback: (sessionId: string, exitCode: number | null) => void) => {
      exitCallbacksRef.current.add(callback);
      return () => {
        exitCallbacksRef.current.delete(callback);
      };
    },
    []
  );

  const refreshSessions = useCallback(async () => {
    try {
      const list = await listPtyService();
      setSessions(list);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value: TerminalContextValue = {
    sessions,
    activeSessionId,
    activeSession,
    error,
    setActiveSessionId,
    createSession,
    killSession,
    writeToSession,
    resizeSession,
    onPtyOutput,
    onPtyExit,
    clearError,
    refreshSessions,
  };

  return <TerminalContext.Provider value={value}>{children}</TerminalContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useTerminal(): TerminalContextValue {
  const context = useContext(TerminalContext);
  if (!context) {
    throw new Error("useTerminal must be used within a TerminalProvider");
  }
  return context;
}

/**
 * Convenience hook for active session
 */
export function useActiveTerminalSession(): PtySessionInfo | null {
  return useTerminal().activeSession;
}

/**
 * Hook to subscribe to PTY output for a specific session
 */
export function usePtyOutput(
  sessionId: string | null,
  callback: (data: string) => void
): void {
  const { onPtyOutput } = useTerminal();

  useEffect(() => {
    if (!sessionId) return;

    return onPtyOutput((sid, data) => {
      if (sid === sessionId) {
        callback(data);
      }
    });
  }, [sessionId, callback, onPtyOutput]);
}
