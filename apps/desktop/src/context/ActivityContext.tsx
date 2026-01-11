/**
 * ActivityContext - Unified activity feed for cross-feature events
 *
 * Aggregates events from:
 * - Kernel: issue state changes, workcell events
 * - Jobs: run start, output, exit
 * - Terminals: session events
 * - Projects: add, remove, switch
 *
 * Powers the activity feed and enables cross-view navigation.
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";

// =============================================================================
// Types
// =============================================================================

export type ActivityType =
  // Kernel events
  | "kernel:issue_created"
  | "kernel:issue_updated"
  | "kernel:issue_assigned"
  | "kernel:issue_completed"
  | "kernel:issue_failed"
  | "kernel:workcell_created"
  | "kernel:workcell_completed"
  | "kernel:workcell_failed"
  // Job events
  | "job:started"
  | "job:output"
  | "job:completed"
  | "job:failed"
  // Run events
  | "run:created"
  | "run:artifact_ready"
  // Terminal events
  | "terminal:session_started"
  | "terminal:session_ended"
  | "terminal:command_executed"
  // Project events
  | "project:added"
  | "project:removed"
  | "project:switched";

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  timestamp: string;
  title: string;
  subtitle?: string;
  /** For navigation: issue ID, run ID, terminal session ID, etc. */
  entityId?: string;
  /** Entity type for navigation routing */
  entityType?: "issue" | "run" | "terminal" | "project" | "workcell";
  /** Additional metadata */
  meta?: Record<string, unknown>;
}

interface ActivityContextValue {
  // State
  events: ActivityEvent[];
  unreadCount: number;

  // Filters
  filter: ActivityType[] | null;
  entityFilter: string | null;

  // Derived
  filteredEvents: ActivityEvent[];
  recentEvents: ActivityEvent[];

  // Actions
  pushEvent: (event: Omit<ActivityEvent, "id" | "timestamp">) => void;
  pushEvents: (events: Array<Omit<ActivityEvent, "id" | "timestamp">>) => void;
  markAllRead: () => void;
  clearEvents: () => void;
  setFilter: (types: ActivityType[] | null) => void;
  setEntityFilter: (entityId: string | null) => void;
}

const ActivityContext = createContext<ActivityContextValue | null>(null);

// =============================================================================
// Helpers
// =============================================================================

let eventIdCounter = 0;

function generateEventId(): string {
  return `activity-${Date.now()}-${++eventIdCounter}`;
}

const MAX_EVENTS = 500;
const RECENT_LIMIT = 10;

// =============================================================================
// Provider
// =============================================================================

interface ActivityProviderProps {
  children: ReactNode;
}

export function ActivityProvider({ children }: ActivityProviderProps) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<string | null>(null);
  const [filter, setFilter] = useState<ActivityType[] | null>(null);
  const [entityFilter, setEntityFilter] = useState<string | null>(null);

  // Unread count
  const unreadCount = useMemo(() => {
    if (!lastReadTimestamp) return events.length;
    return events.filter((e) => e.timestamp > lastReadTimestamp).length;
  }, [events, lastReadTimestamp]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    let result = events;

    if (filter && filter.length > 0) {
      result = result.filter((e) => filter.includes(e.type));
    }

    if (entityFilter) {
      result = result.filter((e) => e.entityId === entityFilter);
    }

    return result;
  }, [events, filter, entityFilter]);

  // Recent events (most recent first)
  const recentEvents = useMemo(() => {
    return [...events].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, RECENT_LIMIT);
  }, [events]);

  // Push a single event
  const pushEvent = useCallback((event: Omit<ActivityEvent, "id" | "timestamp">) => {
    const fullEvent: ActivityEvent = {
      ...event,
      id: generateEventId(),
      timestamp: new Date().toISOString(),
    };

    setEvents((prev) => {
      const next = [fullEvent, ...prev];
      // Trim to max size
      return next.slice(0, MAX_EVENTS);
    });
  }, []);

  // Push multiple events at once
  const pushEvents = useCallback((newEvents: Array<Omit<ActivityEvent, "id" | "timestamp">>) => {
    const timestamp = new Date().toISOString();
    const fullEvents: ActivityEvent[] = newEvents.map((event) => ({
      ...event,
      id: generateEventId(),
      timestamp,
    }));

    setEvents((prev) => {
      const next = [...fullEvents, ...prev];
      return next.slice(0, MAX_EVENTS);
    });
  }, []);

  // Mark all as read
  const markAllRead = useCallback(() => {
    setLastReadTimestamp(new Date().toISOString());
  }, []);

  // Clear all events
  const clearEvents = useCallback(() => {
    setEvents([]);
    setLastReadTimestamp(null);
  }, []);

  const value: ActivityContextValue = {
    events,
    unreadCount,
    filter,
    entityFilter,
    filteredEvents,
    recentEvents,
    pushEvent,
    pushEvents,
    markAllRead,
    clearEvents,
    setFilter,
    setEntityFilter,
  };

  return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>;
}

// =============================================================================
// Hooks
// =============================================================================

export function useActivity(): ActivityContextValue {
  const context = useContext(ActivityContext);
  if (!context) {
    throw new Error("useActivity must be used within an ActivityProvider");
  }
  return context;
}

/**
 * Hook to push events from other contexts
 */
export function useActivityPush() {
  const { pushEvent, pushEvents } = useActivity();
  return { pushEvent, pushEvents };
}

/**
 * Hook for activity feed display
 */
export function useActivityFeed() {
  const { filteredEvents, recentEvents, unreadCount, markAllRead } = useActivity();
  return { events: filteredEvents, recentEvents, unreadCount, markAllRead };
}

/**
 * Hook to filter events by entity (e.g., show all events for a specific issue)
 */
export function useActivityForEntity(entityId: string | null) {
  const { events } = useActivity();
  return useMemo(() => {
    if (!entityId) return [];
    return events.filter((e) => e.entityId === entityId);
  }, [events, entityId]);
}

/**
 * Helper to create issue-related events
 */
export function createIssueEvent(
  type: Extract<
    ActivityType,
    | "kernel:issue_created"
    | "kernel:issue_updated"
    | "kernel:issue_assigned"
    | "kernel:issue_completed"
    | "kernel:issue_failed"
  >,
  issueId: string,
  title: string,
  subtitle?: string
): Omit<ActivityEvent, "id" | "timestamp"> {
  return {
    type,
    title,
    subtitle,
    entityId: issueId,
    entityType: "issue",
  };
}

/**
 * Helper to create job/run events
 */
export function createRunEvent(
  type: Extract<ActivityType, "job:started" | "job:completed" | "job:failed" | "run:created" | "run:artifact_ready">,
  runId: string,
  title: string,
  subtitle?: string
): Omit<ActivityEvent, "id" | "timestamp"> {
  return {
    type,
    title,
    subtitle,
    entityId: runId,
    entityType: "run",
  };
}

/**
 * Helper to create terminal events
 */
export function createTerminalEvent(
  type: Extract<ActivityType, "terminal:session_started" | "terminal:session_ended" | "terminal:command_executed">,
  sessionId: string,
  title: string,
  subtitle?: string
): Omit<ActivityEvent, "id" | "timestamp"> {
  return {
    type,
    title,
    subtitle,
    entityId: sessionId,
    entityType: "terminal",
  };
}
