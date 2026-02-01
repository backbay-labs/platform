/**
 * AG-UI Stream Hook for Desktop
 *
 * Consumes Server-Sent Events from the agent backend and manages
 * workspace state with incremental JSON Patch updates.
 *
 * This mirrors the apps/web implementation but is adapted for
 * the desktop Tauri environment.
 */

import { useState, useEffect, useCallback, useRef } from "react";

// WorkspaceSpec type for agent-composed UI
// Imported as type to avoid runtime dependency issues
export interface WorkspaceSpec {
  id: string;
  name: string;
  description?: string;
  version?: string;
  layout: unknown; // LayoutNode tree
  theme?: Record<string, unknown>;
  bindings?: unknown[];
  state?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

// ============================================================================
// Event Types (matching AG-UI protocol)
// ============================================================================

export type AgUiEventType =
  | "RUN_STARTED"
  | "STEP_STARTED"
  | "TEXT_MESSAGE_CONTENT"
  | "ACTIVITY_SNAPSHOT"
  | "ACTIVITY_DELTA"
  | "STEP_FINISHED"
  | "RUN_FINISHED"
  | "heartbeat";

export interface AgUiBaseEvent {
  type: AgUiEventType;
  runId: string;
  threadId: string;
  ts: string;
}

export interface AgUiRunStartedEvent extends AgUiBaseEvent {
  type: "RUN_STARTED";
}

export interface AgUiRunFinishedEvent extends AgUiBaseEvent {
  type: "RUN_FINISHED";
}

export interface AgUiStepStartedEvent extends AgUiBaseEvent {
  type: "STEP_STARTED";
  stepId: string;
  title?: string;
}

export interface AgUiStepFinishedEvent extends AgUiBaseEvent {
  type: "STEP_FINISHED";
  stepId: string;
}

export interface AgUiTextMessageContentEvent extends AgUiBaseEvent {
  type: "TEXT_MESSAGE_CONTENT";
  messageId: string;
  index: number;
  content: string;
}

export interface AgUiWorkspaceSnapshotEvent extends AgUiBaseEvent {
  type: "ACTIVITY_SNAPSHOT";
  activityType: "GLIA_WORKSPACE";
  content: WorkspaceSpec;
}

export interface JsonPatchOp {
  op: "add" | "remove" | "replace" | "move" | "copy" | "test";
  path: string;
  value?: unknown;
  from?: string;
}

export interface AgUiWorkspaceDeltaEvent extends AgUiBaseEvent {
  type: "ACTIVITY_DELTA";
  activityType: "GLIA_WORKSPACE";
  patch: JsonPatchOp[];
}

export interface AgUiHeartbeatEvent extends AgUiBaseEvent {
  type: "heartbeat";
}

export type AgUiEvent =
  | AgUiRunStartedEvent
  | AgUiRunFinishedEvent
  | AgUiStepStartedEvent
  | AgUiStepFinishedEvent
  | AgUiTextMessageContentEvent
  | AgUiWorkspaceSnapshotEvent
  | AgUiWorkspaceDeltaEvent
  | AgUiHeartbeatEvent;

// ============================================================================
// Stream Status
// ============================================================================

export type StreamStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "error"
  | "closed";

// ============================================================================
// JSON Patch Application (RFC 6902)
// ============================================================================

function applyJsonPatch<T>(target: T, patch: JsonPatchOp[]): T {
  // Deep clone to avoid mutations
  let result = JSON.parse(JSON.stringify(target));

  for (const op of patch) {
    const pathParts = op.path.split("/").filter(Boolean);

    switch (op.op) {
      case "add":
        result = applyAdd(result, pathParts, op.value);
        break;
      case "remove":
        result = applyRemove(result, pathParts);
        break;
      case "replace":
        result = applyReplace(result, pathParts, op.value);
        break;
      // move, copy, test not yet implemented
    }
  }

  return result;
}

function applyAdd(obj: unknown, path: string[], value: unknown): unknown {
  if (path.length === 0) return value;

  const key = path[0];
  const rest = path.slice(1);

  if (Array.isArray(obj)) {
    const arr = [...obj];
    if (key === "-") {
      // Append to array
      if (rest.length === 0) {
        arr.push(value);
      } else {
        arr.push(applyAdd({}, rest, value));
      }
    } else {
      const idx = parseInt(key, 10);
      if (rest.length === 0) {
        arr.splice(idx, 0, value);
      } else {
        arr[idx] = applyAdd(arr[idx], rest, value);
      }
    }
    return arr;
  }

  if (typeof obj === "object" && obj !== null) {
    const record = obj as Record<string, unknown>;
    if (rest.length === 0) {
      return { ...record, [key]: value };
    }
    return { ...record, [key]: applyAdd(record[key] ?? {}, rest, value) };
  }

  return obj;
}

function applyRemove(obj: unknown, path: string[]): unknown {
  if (path.length === 0) return undefined;

  const key = path[0];
  const rest = path.slice(1);

  if (Array.isArray(obj)) {
    const arr = [...obj];
    const idx = parseInt(key, 10);
    if (rest.length === 0) {
      arr.splice(idx, 1);
    } else {
      arr[idx] = applyRemove(arr[idx], rest);
    }
    return arr;
  }

  if (typeof obj === "object" && obj !== null) {
    const record = { ...(obj as Record<string, unknown>) };
    if (rest.length === 0) {
      delete record[key];
    } else {
      record[key] = applyRemove(record[key], rest);
    }
    return record;
  }

  return obj;
}

function applyReplace(obj: unknown, path: string[], value: unknown): unknown {
  if (path.length === 0) return value;

  const key = path[0];
  const rest = path.slice(1);

  if (Array.isArray(obj)) {
    const arr = [...obj];
    const idx = parseInt(key, 10);
    if (rest.length === 0) {
      arr[idx] = value;
    } else {
      arr[idx] = applyReplace(arr[idx], rest, value);
    }
    return arr;
  }

  if (typeof obj === "object" && obj !== null) {
    const record = { ...(obj as Record<string, unknown>) };
    if (rest.length === 0) {
      record[key] = value;
    } else {
      record[key] = applyReplace(record[key], rest, value);
    }
    return record;
  }

  return obj;
}

// ============================================================================
// Hook Options
// ============================================================================

export interface UseAgUiStreamOptions {
  /** Whether to start the stream (default: true when url is provided) */
  enabled?: boolean;
  /** Callback when connection opens */
  onOpen?: () => void;
  /** Callback on error */
  onError?: (error: Event) => void;
  /** Callback when run finishes */
  onFinished?: () => void;
  /** Retry delay in ms (default: 3000) */
  retryDelay?: number;
  /** Max retry attempts (default: 3) */
  maxRetries?: number;
}

// ============================================================================
// Hook Result
// ============================================================================

export interface UseAgUiStreamResult {
  /** Current connection status */
  status: StreamStatus;
  /** All received events */
  events: AgUiEvent[];
  /** Current workspace state (from snapshots + deltas) */
  workspace: WorkspaceSpec | null;
  /** Compiled narrative from text messages */
  narrative: string;
  /** Current step ID (if any) */
  currentStepId: string | null;
  /** Current step title */
  currentStepTitle: string | null;
  /** Whether the run has finished */
  isFinished: boolean;
  /** Error message if status is "error" */
  error: string | null;
  /** Clear all state */
  clear: () => void;
  /** Manually close connection */
  close: () => void;
}

// ============================================================================
// Hook Implementation
// ============================================================================

export function useAgUiStream(
  url: string | null,
  options: UseAgUiStreamOptions = {}
): UseAgUiStreamResult {
  const {
    enabled = true,
    onOpen,
    onError,
    onFinished,
    retryDelay = 3000,
    maxRetries = 3,
  } = options;

  const [status, setStatus] = useState<StreamStatus>("idle");
  const [events, setEvents] = useState<AgUiEvent[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceSpec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);
  const [currentStepTitle, setCurrentStepTitle] = useState<string | null>(null);
  const [isFinished, setIsFinished] = useState(false);

  // Text messages by ID for narrative compilation
  const textMessagesRef = useRef<Map<string, Map<number, string>>>(new Map());
  const [narrative, setNarrative] = useState("");

  const eventSourceRef = useRef<EventSource | null>(null);
  const retryCountRef = useRef(0);
  const retryTimeoutRef = useRef<number | null>(null);

  // Clear all state
  const clear = useCallback(() => {
    setEvents([]);
    setWorkspace(null);
    setError(null);
    setCurrentStepId(null);
    setCurrentStepTitle(null);
    setIsFinished(false);
    textMessagesRef.current.clear();
    setNarrative("");
    retryCountRef.current = 0;
  }, []);

  // Close connection
  const close = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    setStatus("closed");
  }, []);

  // Compile narrative from text messages
  const compileNarrative = useCallback(() => {
    const messages = textMessagesRef.current;
    const parts: string[] = [];

    // Sort messages by ID, then by index
    const sortedIds = Array.from(messages.keys()).sort();
    for (const msgId of sortedIds) {
      const indexMap = messages.get(msgId)!;
      const sortedIndices = Array.from(indexMap.keys()).sort((a, b) => a - b);
      for (const idx of sortedIndices) {
        parts.push(indexMap.get(idx)!);
      }
    }

    setNarrative(parts.join(""));
  }, []);

  // Handle incoming event
  const handleEvent = useCallback(
    (event: AgUiEvent) => {
      setEvents((prev) => [...prev, event]);

      switch (event.type) {
        case "STEP_STARTED":
          setCurrentStepId(event.stepId);
          setCurrentStepTitle(event.title ?? null);
          break;

        case "STEP_FINISHED":
          setCurrentStepId(null);
          setCurrentStepTitle(null);
          break;

        case "TEXT_MESSAGE_CONTENT":
          // Store text by messageId and index
          if (!textMessagesRef.current.has(event.messageId)) {
            textMessagesRef.current.set(event.messageId, new Map());
          }
          textMessagesRef.current.get(event.messageId)!.set(event.index, event.content);
          compileNarrative();
          break;

        case "ACTIVITY_SNAPSHOT":
          if (event.activityType === "GLIA_WORKSPACE") {
            setWorkspace(event.content);
          }
          break;

        case "ACTIVITY_DELTA":
          if (event.activityType === "GLIA_WORKSPACE" && event.patch) {
            setWorkspace((prev: WorkspaceSpec | null) => {
              if (!prev) return prev;
              return applyJsonPatch(prev, event.patch);
            });
          }
          break;

        case "RUN_FINISHED":
          setIsFinished(true);
          onFinished?.();
          break;
      }
    },
    [compileNarrative, onFinished]
  );

  // Connect to SSE stream
  useEffect(() => {
    if (!url || !enabled) {
      setStatus("idle");
      return;
    }

    const connect = () => {
      setStatus("connecting");
      setError(null);

      const es = new EventSource(url, { withCredentials: true });
      eventSourceRef.current = es;

      es.onopen = () => {
        setStatus("connected");
        retryCountRef.current = 0;
        onOpen?.();
      };

      es.onerror = (e) => {
        console.error("[AG-UI] Stream error:", e);
        onError?.(e);

        // Attempt retry
        if (retryCountRef.current < maxRetries && !isFinished) {
          retryCountRef.current++;
          setStatus("connecting");
          retryTimeoutRef.current = window.setTimeout(() => {
            if (eventSourceRef.current) {
              eventSourceRef.current.close();
            }
            connect();
          }, retryDelay);
        } else {
          setStatus("error");
          setError("Connection failed after max retries");
        }
      };

      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data) as AgUiEvent;
          handleEvent(data);
        } catch (err) {
          console.warn("[AG-UI] Failed to parse event:", e.data, err);
        }
      };
    };

    connect();

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [url, enabled, handleEvent, isFinished, maxRetries, onError, onOpen, retryDelay]);

  return {
    status,
    events,
    workspace,
    narrative,
    currentStepId,
    currentStepTitle,
    isFinished,
    error,
    clear,
    close,
  };
}

export default useAgUiStream;
