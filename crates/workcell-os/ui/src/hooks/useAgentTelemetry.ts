/**
 * Agent telemetry hook - subscribes to real-time agent activity events.
 *
 * Provides typed access to:
 * - Tool calls (Read, Write, Search, Execute, etc.)
 * - Agent thoughts and reasoning
 * - Status changes (running, thinking, waiting)
 * - Errors (recoverable and fatal)
 *
 * Used by Timeline and Dashboard to display real-time agent activity.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { getIPC } from '../ipc';

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

export type TelemetryEventType =
  | 'tool_call'
  | 'tool_result'
  | 'thought'
  | 'status'
  | 'error';

export interface TelemetryEvent {
  /** Unique event ID */
  id: string;
  /** Event type */
  type: TelemetryEventType;
  /** ISO timestamp */
  timestamp: string;
  /** Tool name (for tool_call/tool_result) */
  tool?: string;
  /** Tool arguments (for tool_call) */
  args?: unknown;
  /** Whether the tool call succeeded (for tool_result) */
  success?: boolean;
  /** Tool output or error message */
  output?: string;
  /** Thought/message content (for thought/error) */
  message?: string;
  /** Confidence level for thought (0-1) */
  confidence?: number;
  /** New status value (for status events) */
  status?: string;
  /** Whether error is recoverable (for error events) */
  recoverable?: boolean;
  /** Duration in ms (for tool_result) */
  duration_ms?: number;
}

export interface AgentTelemetryState {
  /** All events (capped at maxEvents) */
  events: TelemetryEvent[];
  /** Current agent status */
  currentStatus: string;
  /** Tool call events only */
  toolCalls: TelemetryEvent[];
  /** Thought events only */
  thoughts: TelemetryEvent[];
  /** Error events only */
  errors: TelemetryEvent[];
  /** Whether connected to telemetry stream */
  isConnected: boolean;
  /** Last event timestamp */
  lastEventTime: string | null;
}

export interface UseAgentTelemetryReturn extends AgentTelemetryState {
  /** Clear all events */
  clearEvents: () => void;
  /** Get events since a specific timestamp */
  getEventsSince: (timestamp: string) => TelemetryEvent[];
  /** Get count by event type */
  getCountByType: () => Record<TelemetryEventType, number>;
}

// ═══════════════════════════════════════════════════════════════════════════
// Constants
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULT_MAX_EVENTS = 1000;
const MAX_TOOL_CALLS = 100;
const MAX_THOUGHTS = 50;
const MAX_ERRORS = 20;

// ═══════════════════════════════════════════════════════════════════════════
// Hook Implementation
// ═══════════════════════════════════════════════════════════════════════════

export function useAgentTelemetry(maxEvents = DEFAULT_MAX_EVENTS): UseAgentTelemetryReturn {
  const [state, setState] = useState<AgentTelemetryState>({
    events: [],
    currentStatus: 'idle',
    toolCalls: [],
    thoughts: [],
    errors: [],
    isConnected: false,
    lastEventTime: null,
  });

  const ipc = useRef(getIPC());

  // Subscribe to telemetry events
  useEffect(() => {
    const handleTelemetryEvent = (event: TelemetryEvent) => {
      // Ensure event has an ID
      const eventWithId: TelemetryEvent = {
        ...event,
        id: event.id ?? `tel-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      };

      setState((prev) => {
        // Add to main events list (cap at maxEvents)
        const newEvents = [eventWithId, ...prev.events].slice(0, maxEvents);

        // Update status if this is a status event
        const newStatus =
          event.type === 'status' && event.status
            ? event.status
            : prev.currentStatus;

        // Update categorized lists
        const newToolCalls =
          event.type === 'tool_call' || event.type === 'tool_result'
            ? [eventWithId, ...prev.toolCalls].slice(0, MAX_TOOL_CALLS)
            : prev.toolCalls;

        const newThoughts =
          event.type === 'thought'
            ? [eventWithId, ...prev.thoughts].slice(0, MAX_THOUGHTS)
            : prev.thoughts;

        const newErrors =
          event.type === 'error'
            ? [eventWithId, ...prev.errors].slice(0, MAX_ERRORS)
            : prev.errors;

        return {
          ...prev,
          events: newEvents,
          currentStatus: newStatus,
          toolCalls: newToolCalls,
          thoughts: newThoughts,
          errors: newErrors,
          lastEventTime: eventWithId.timestamp,
        };
      });
    };

    // Subscribe to telemetry channel
    ipc.current.on<TelemetryEvent>('agent_telemetry', handleTelemetryEvent);
    setState((prev) => ({ ...prev, isConnected: true }));

    return () => {
      ipc.current.off<TelemetryEvent>('agent_telemetry', handleTelemetryEvent);
      setState((prev) => ({ ...prev, isConnected: false }));
    };
  }, [maxEvents]);

  // Clear all events
  const clearEvents = useCallback(() => {
    setState((prev) => ({
      ...prev,
      events: [],
      toolCalls: [],
      thoughts: [],
      errors: [],
      lastEventTime: null,
    }));
  }, []);

  // Get events since a timestamp
  const getEventsSince = useCallback(
    (timestamp: string) => {
      const sinceTime = new Date(timestamp).getTime();
      return state.events.filter(
        (event) => new Date(event.timestamp).getTime() > sinceTime
      );
    },
    [state.events]
  );

  // Get count by event type
  const getCountByType = useCallback(() => {
    const counts: Record<TelemetryEventType, number> = {
      tool_call: 0,
      tool_result: 0,
      thought: 0,
      status: 0,
      error: 0,
    };

    for (const event of state.events) {
      counts[event.type]++;
    }

    return counts;
  }, [state.events]);

  return {
    ...state,
    clearEvents,
    getEventsSince,
    getCountByType,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Helper Functions
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Format relative time from timestamp.
 */
export function formatRelativeTime(timestamp: string): string {
  const now = Date.now();
  const then = new Date(timestamp).getTime();
  const diffMs = now - then;

  if (diffMs < 0) return 'just now';

  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/**
 * Get color for event type.
 */
export function getTelemetryEventColor(type: TelemetryEventType): string {
  switch (type) {
    case 'tool_call':
      return '#5dade2'; // Blue
    case 'tool_result':
      return '#4cd964'; // Green
    case 'thought':
      return '#9b59b6'; // Purple
    case 'status':
      return '#d4a84b'; // Gold
    case 'error':
      return '#e74c3c'; // Red
    default:
      return '#888'; // Gray
  }
}

/**
 * Get icon name for event type (for use with lucide-react).
 */
export function getTelemetryEventIcon(type: TelemetryEventType): string {
  switch (type) {
    case 'tool_call':
      return 'Terminal';
    case 'tool_result':
      return 'CheckCircle';
    case 'thought':
      return 'Brain';
    case 'status':
      return 'Activity';
    case 'error':
      return 'AlertTriangle';
    default:
      return 'Circle';
  }
}
