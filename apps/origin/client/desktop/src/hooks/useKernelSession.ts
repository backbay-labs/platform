/**
 * useKernelSession - Hook for kernel session management
 *
 * Provides kernel-specific session state with automatic persistence.
 * Creates sessions on-demand and saves changes with debouncing.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSession, useSessionActions, useSessions } from "@/shell/sessions/useSessions";
import type { Session } from "@/shell/sessions/types";
import {
  type KernelSessionData,
  type KernelSessionFilters,
  type KernelSessionCockpit,
  type KernelSessionRun,
  type LensId,
  DEFAULT_KERNEL_SESSION_DATA,
  isKernelSessionData,
} from "@/features/kernel/mission-control/types";
import type { KernelChatState } from "@/features/kernel/chat/types";

const SAVE_DEBOUNCE_MS = 500;

/**
 * Extract and validate KernelSessionData from a Session
 */
function getSessionData(session: Session | null): KernelSessionData {
  if (!session) return DEFAULT_KERNEL_SESSION_DATA;

  if (isKernelSessionData(session.data)) {
    // Merge with defaults to handle migration of old sessions missing new fields (like chat)
    return {
      ...DEFAULT_KERNEL_SESSION_DATA,
      ...session.data,
      // Deep merge nested objects
      filters: {
        ...DEFAULT_KERNEL_SESSION_DATA.filters,
        ...(session.data.filters || {}),
      },
      cockpit: {
        ...DEFAULT_KERNEL_SESSION_DATA.cockpit,
        ...(session.data.cockpit || {}),
      },
      chat: {
        ...DEFAULT_KERNEL_SESSION_DATA.chat,
        ...(session.data.chat || {}),
      },
    };
  }

  // Migrate old/invalid data to new format
  return DEFAULT_KERNEL_SESSION_DATA;
}

/**
 * Generate a title for a kernel session based on its state
 */
function generateSessionTitle(data: KernelSessionData): string {
  const runCount = data.runs.length;
  if (runCount === 0) {
    return "Kernel Session";
  }

  const lastRun = data.runs[data.runs.length - 1];
  if (lastRun.status === "running") {
    return `Running (${lastRun.issueCount} issues)`;
  }

  return `Kernel Session`;
}

/**
 * Generate a subtitle for display
 */
function generateSessionSubtitle(data: KernelSessionData): string {
  const parts: string[] = [];

  if (data.runs.length > 0) {
    parts.push(`${data.runs.length} run${data.runs.length !== 1 ? "s" : ""}`);
  }

  if (data.totalIssuesProcessed > 0) {
    parts.push(`${data.totalIssuesProcessed} issues processed`);
  }

  if (data.filters.focusFilter) {
    parts.push(`Focus: ${data.filters.focusFilter}`);
  }

  return parts.join(" · ") || "New session";
}

export interface UseKernelSessionResult {
  /** The raw Session object */
  session: Session | null;

  /** Parsed and validated kernel session data */
  sessionData: KernelSessionData;

  /** Session ID (may be null if not yet created) */
  sessionId: string | null;

  /** Whether this is a newly created session */
  isNewSession: boolean;

  /** Update filter state */
  updateFilters: (filters: Partial<KernelSessionFilters>) => void;

  /** Update cockpit state */
  updateCockpit: (cockpit: Partial<KernelSessionCockpit>) => void;

  /** Update current lens */
  setLens: (lens: LensId) => void;

  /** Update selection state */
  setSelection: (issueId: string | null, workcellId?: string | null) => void;

  /** Record a run starting */
  recordRunStart: (runId: string, issueCount: number, issueIds?: string[]) => void;

  /** Record a run completing */
  recordRunComplete: (runId: string, status: "completed" | "failed") => void;

  /** Full data update (for complex changes) */
  updateSessionData: (updates: Partial<KernelSessionData>) => void;

  /** Create a new kernel session and navigate to it */
  createNewSession: (title?: string) => void;

  /** Update chat state */
  updateChat: (chat: KernelChatState) => void;

  /** Clear chat history */
  clearChat: () => void;
}

export function useKernelSession(sessionId?: string): UseKernelSessionResult {
  const navigate = useNavigate();
  const session = useSession(sessionId ?? null);
  const kernelSessions = useSessions({ appId: "kernel", archived: false });
  const { createSession, updateSession, setActiveSession } = useSessionActions();

  // Track if we created this session
  const createdRef = useRef(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Parse session data
  const sessionData = useMemo(() => getSessionData(session), [session]);

  // Auto-create or redirect to existing session
  useEffect(() => {
    if (sessionId) {
      // We have a session ID, mark it as active
      setActiveSession(sessionId);
      return;
    }

    // No session ID in URL - check for existing sessions
    if (kernelSessions.length > 0 && !createdRef.current) {
      // Redirect to most recent session
      const mostRecent = kernelSessions[0]; // Already sorted by lastOpenedAt
      navigate(`/kernel/${mostRecent.id}`, { replace: true });
      return;
    }

    // No existing sessions and haven't created one yet - create new
    if (!createdRef.current) {
      createdRef.current = true;
      const newSession = createSession("kernel", "Kernel Session", DEFAULT_KERNEL_SESSION_DATA);
      navigate(`/kernel/${newSession.id}`, { replace: true });
    }
  }, [sessionId, kernelSessions, createSession, navigate, setActiveSession]);

  // Debounced save helper
  const saveSessionData = useCallback(
    (newData: KernelSessionData) => {
      if (!sessionId) return;

      // Clear existing timeout
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }

      // Debounce the save
      saveTimeoutRef.current = setTimeout(() => {
        updateSession(sessionId, {
          data: newData,
          title: generateSessionTitle(newData),
          subtitle: generateSessionSubtitle(newData),
        });
      }, SAVE_DEBOUNCE_MS);
    },
    [sessionId, updateSession]
  );

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  // Update filters
  const updateFilters = useCallback(
    (filters: Partial<KernelSessionFilters>) => {
      const newData: KernelSessionData = {
        ...sessionData,
        filters: { ...sessionData.filters, ...filters },
      };
      saveSessionData(newData);
    },
    [sessionData, saveSessionData]
  );

  // Update cockpit
  const updateCockpit = useCallback(
    (cockpit: Partial<KernelSessionCockpit>) => {
      const newData: KernelSessionData = {
        ...sessionData,
        cockpit: { ...sessionData.cockpit, ...cockpit },
      };
      saveSessionData(newData);
    },
    [sessionData, saveSessionData]
  );

  // Set lens
  const setLens = useCallback(
    (lens: LensId) => {
      if (lens === sessionData.currentLens) return;
      const newData: KernelSessionData = {
        ...sessionData,
        currentLens: lens,
      };
      saveSessionData(newData);
    },
    [sessionData, saveSessionData]
  );

  // Set selection
  const setSelection = useCallback(
    (issueId: string | null, workcellId?: string | null) => {
      const newData: KernelSessionData = {
        ...sessionData,
        selectedIssueId: issueId,
        selectedWorkcellId: workcellId ?? sessionData.selectedWorkcellId,
      };
      saveSessionData(newData);
    },
    [sessionData, saveSessionData]
  );

  // Record run start
  const recordRunStart = useCallback(
    (runId: string, issueCount: number, issueIds?: string[]) => {
      const run: KernelSessionRun = {
        runId,
        startedAt: Date.now(),
        status: "running",
        issueCount,
        issueIds,
      };
      const newData: KernelSessionData = {
        ...sessionData,
        runs: [...sessionData.runs, run],
        lastActiveAt: Date.now(),
      };

      // Immediate save for run tracking (no debounce)
      if (sessionId) {
        updateSession(sessionId, {
          data: newData,
          status: "running",
          title: generateSessionTitle(newData),
          subtitle: generateSessionSubtitle(newData),
        });
      }
    },
    [sessionData, sessionId, updateSession]
  );

  // Record run complete
  const recordRunComplete = useCallback(
    (runId: string, status: "completed" | "failed") => {
      const runs = sessionData.runs.map((r) =>
        r.runId === runId ? { ...r, status, completedAt: Date.now() } : r
      );
      const completedRun = runs.find((r) => r.runId === runId);
      const newData: KernelSessionData = {
        ...sessionData,
        runs,
        totalIssuesProcessed:
          sessionData.totalIssuesProcessed + (completedRun?.issueCount ?? 0),
        lastActiveAt: Date.now(),
      };

      // Immediate save (no debounce)
      if (sessionId) {
        updateSession(sessionId, {
          data: newData,
          status: status === "completed" ? "completed" : "error",
          title: generateSessionTitle(newData),
          subtitle: generateSessionSubtitle(newData),
        });
      }
    },
    [sessionData, sessionId, updateSession]
  );

  // Full data update
  const updateSessionData = useCallback(
    (updates: Partial<KernelSessionData>) => {
      const newData: KernelSessionData = { ...sessionData, ...updates };
      saveSessionData(newData);
    },
    [sessionData, saveSessionData]
  );

  // Create new session
  const createNewSession = useCallback(
    (title?: string) => {
      const newSession = createSession(
        "kernel",
        title ?? "Kernel Session",
        DEFAULT_KERNEL_SESSION_DATA
      );
      navigate(`/kernel/${newSession.id}`);
    },
    [createSession, navigate]
  );

  // Update chat state
  const updateChat = useCallback(
    (chat: KernelChatState) => {
      const newData: KernelSessionData = {
        ...sessionData,
        chat,
      };
      saveSessionData(newData);
    },
    [sessionData, saveSessionData]
  );

  // Clear chat history
  const clearChat = useCallback(() => {
    const newData: KernelSessionData = {
      ...sessionData,
      chat: {
        ...sessionData.chat,
        messages: [],
      },
    };
    saveSessionData(newData);
  }, [sessionData, saveSessionData]);

  return {
    session,
    sessionData,
    sessionId: sessionId ?? null,
    isNewSession: createdRef.current,
    updateFilters,
    updateCockpit,
    setLens,
    setSelection,
    recordRunStart,
    recordRunComplete,
    updateSessionData,
    createNewSession,
    updateChat,
    clearChat,
  };
}
