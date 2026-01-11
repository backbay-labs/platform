/**
 * ActivityFeed - Unified activity stream component
 *
 * Displays recent events from across the application:
 * - Kernel events (issue changes, workcell updates)
 * - Job events (start, complete, fail)
 * - Project events
 *
 * Supports filtering and cross-view navigation.
 */

import React, { useMemo, useCallback } from "react";
import { useActivityFeed, type ActivityEvent, type ActivityType } from "@/context";

// =============================================================================
// Icons
// =============================================================================

const TYPE_ICONS: Record<string, string> = {
  "kernel:issue_created": "📋",
  "kernel:issue_updated": "✏️",
  "kernel:issue_assigned": "👤",
  "kernel:issue_completed": "✓",
  "kernel:issue_failed": "✕",
  "kernel:workcell_created": "⬡",
  "kernel:workcell_completed": "✓",
  "kernel:workcell_failed": "✕",
  "job:started": "▶",
  "job:output": "📝",
  "job:completed": "✓",
  "job:failed": "✕",
  "run:created": "🏃",
  "run:artifact_ready": "📦",
  "terminal:session_started": "📺",
  "terminal:session_ended": "📴",
  "terminal:command_executed": "⌨️",
  "project:added": "📁",
  "project:removed": "🗑️",
  "project:switched": "🔄",
};

const TYPE_COLORS: Record<string, string> = {
  "kernel:issue_created": "var(--color-info)",
  "kernel:issue_updated": "var(--color-info)",
  "kernel:issue_assigned": "var(--color-info)",
  "kernel:issue_completed": "var(--color-success)",
  "kernel:issue_failed": "var(--color-error)",
  "kernel:workcell_created": "var(--color-info)",
  "kernel:workcell_completed": "var(--color-success)",
  "kernel:workcell_failed": "var(--color-error)",
  "job:started": "var(--color-info)",
  "job:output": "var(--color-text-secondary)",
  "job:completed": "var(--color-success)",
  "job:failed": "var(--color-error)",
  "run:created": "var(--color-info)",
  "run:artifact_ready": "var(--color-success)",
  "terminal:session_started": "var(--color-info)",
  "terminal:session_ended": "var(--color-text-secondary)",
  "terminal:command_executed": "var(--color-text-secondary)",
  "project:added": "var(--color-success)",
  "project:removed": "var(--color-warning)",
  "project:switched": "var(--color-info)",
};

// =============================================================================
// Time Formatting
// =============================================================================

function formatRelativeTime(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  if (diffMs < 60000) {
    return "just now";
  }

  if (diffMs < 3600000) {
    const mins = Math.floor(diffMs / 60000);
    return `${mins}m ago`;
  }

  if (diffMs < 86400000) {
    const hours = Math.floor(diffMs / 3600000);
    return `${hours}h ago`;
  }

  const days = Math.floor(diffMs / 86400000);
  return `${days}d ago`;
}

// =============================================================================
// Sub-components
// =============================================================================

interface ActivityItemProps {
  event: ActivityEvent;
  onNavigate?: (event: ActivityEvent) => void;
}

function ActivityItem({ event, onNavigate }: ActivityItemProps) {
  const icon = TYPE_ICONS[event.type] ?? "•";
  const color = TYPE_COLORS[event.type] ?? "var(--color-text-secondary)";

  const handleClick = useCallback(() => {
    if (event.entityId && event.entityType) {
      onNavigate?.(event);
    }
  }, [event, onNavigate]);

  const isClickable = Boolean(event.entityId && event.entityType && onNavigate);

  return (
    <div
      className={`activity-item ${isClickable ? "clickable" : ""}`}
      onClick={isClickable ? handleClick : undefined}
      role={isClickable ? "button" : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={
        isClickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") handleClick();
            }
          : undefined
      }
    >
      <span className="activity-icon" style={{ color }}>
        {icon}
      </span>
      <div className="activity-content">
        <span className="activity-title">{event.title}</span>
        {event.subtitle && <span className="activity-subtitle">{event.subtitle}</span>}
      </div>
      <span className="activity-time">{formatRelativeTime(event.timestamp)}</span>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

interface ActivityFeedProps {
  /** Maximum events to show */
  limit?: number;
  /** Filter by event types */
  typeFilter?: ActivityType[];
  /** Callback when navigating to an event */
  onNavigate?: (event: ActivityEvent) => void;
  /** Show header with unread badge */
  showHeader?: boolean;
  /** Header title */
  title?: string;
  /** Compact mode for embedding */
  compact?: boolean;
  /** Empty state message */
  emptyMessage?: string;
}

export function ActivityFeed({
  limit = 20,
  typeFilter,
  onNavigate,
  showHeader = true,
  title = "Activity",
  compact = false,
  emptyMessage = "No recent activity",
}: ActivityFeedProps) {
  const { events, recentEvents, unreadCount, markAllRead } = useActivityFeed();

  // Apply type filter
  const filteredEvents = useMemo(() => {
    let result = compact ? recentEvents : events;

    if (typeFilter && typeFilter.length > 0) {
      result = result.filter((e) => typeFilter.includes(e.type));
    }

    return result.slice(0, limit);
  }, [events, recentEvents, typeFilter, limit, compact]);

  return (
    <div className={`activity-feed ${compact ? "compact" : ""}`}>
      {showHeader && (
        <div className="activity-header">
          <span className="activity-title-text">{title}</span>
          {unreadCount > 0 && (
            <>
              <span className="activity-unread-badge">{unreadCount}</span>
              <button
                type="button"
                className="activity-mark-read"
                onClick={markAllRead}
                title="Mark all read"
              >
                ✓
              </button>
            </>
          )}
        </div>
      )}

      <div className="activity-list">
        {filteredEvents.length === 0 && (
          <div className="activity-empty">{emptyMessage}</div>
        )}

        {filteredEvents.map((event) => (
          <ActivityItem key={event.id} event={event} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}

/**
 * Compact activity feed for sidebar or dock
 */
export function ActivityFeedCompact({
  onNavigate,
}: {
  onNavigate?: (event: ActivityEvent) => void;
}) {
  return (
    <ActivityFeed
      limit={5}
      showHeader={false}
      compact
      onNavigate={onNavigate}
      emptyMessage="No activity"
    />
  );
}

/**
 * Activity feed filtered to kernel events
 */
export function KernelActivityFeed({
  onNavigate,
}: {
  onNavigate?: (event: ActivityEvent) => void;
}) {
  const kernelTypes: ActivityType[] = [
    "kernel:issue_created",
    "kernel:issue_updated",
    "kernel:issue_assigned",
    "kernel:issue_completed",
    "kernel:issue_failed",
    "kernel:workcell_created",
    "kernel:workcell_completed",
    "kernel:workcell_failed",
  ];

  return (
    <ActivityFeed
      typeFilter={kernelTypes}
      title="Kernel Activity"
      onNavigate={onNavigate}
    />
  );
}

/**
 * Activity feed filtered to job/run events
 */
export function RunActivityFeed({
  onNavigate,
}: {
  onNavigate?: (event: ActivityEvent) => void;
}) {
  const runTypes: ActivityType[] = [
    "job:started",
    "job:completed",
    "job:failed",
    "run:created",
    "run:artifact_ready",
  ];

  return (
    <ActivityFeed
      typeFilter={runTypes}
      title="Run Activity"
      onNavigate={onNavigate}
    />
  );
}
