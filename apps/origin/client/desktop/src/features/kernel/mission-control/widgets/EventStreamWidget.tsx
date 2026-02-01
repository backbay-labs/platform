/**
 * EventStreamWidget - Live event feed from kernel
 *
 * Shows:
 * - Recent events in chronological order
 * - Event types with icons
 * - Timestamps
 * - Click to select related issue
 */

import React, { useMemo } from "react";
import type { KernelEvent } from "@/types";

interface EventStreamWidgetProps {
  events: KernelEvent[];
  maxEvents?: number;
  onSelectIssue?: (issueId: string) => void;
  className?: string;
}

// Event type icons and colors
const EVENT_CONFIG: Record<string, { icon: string; color: string }> = {
  dispatch: { icon: "▸", color: "var(--signal-info)" },
  start: { icon: "●", color: "var(--signal-success)" },
  progress: { icon: "◐", color: "var(--signal-warning)" },
  complete: { icon: "✓", color: "var(--signal-success)" },
  fail: { icon: "✗", color: "var(--signal-error)" },
  verify: { icon: "◈", color: "var(--signal-info)" },
  retry: { icon: "↻", color: "var(--accent-primary)" },
  "hsm.transition": { icon: "⇄", color: "var(--accent-primary)" },
  default: { icon: "○", color: "var(--text-tertiary)" },
};

function getEventConfig(eventType: string) {
  return EVENT_CONFIG[eventType] ?? EVENT_CONFIG.default;
}

function timestampMs(timestamp: KernelEvent["timestamp"]): number {
  if (!timestamp) return 0;
  const t = new Date(timestamp).getTime();
  return Number.isFinite(t) ? t : 0;
}

function formatTimestamp(timestamp: string | Date | null | undefined): string {
  if (!timestamp) return "--:--:--";
  const date = typeof timestamp === "string" ? new Date(timestamp) : timestamp;
  if (Number.isNaN(date.getTime())) return "--:--:--";
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function truncateMessage(message: string, maxLength: number = 48): string {
  if (message.length <= maxLength) return message;
  return message.slice(0, maxLength - 1) + "…";
}

export function EventStreamWidget({
  events,
  maxEvents = 10,
  onSelectIssue,
  className = "",
}: EventStreamWidgetProps) {
  const displayEvents = useMemo(() => {
    const sorted = [...events].sort((a, b) => timestampMs(b.timestamp) - timestampMs(a.timestamp));
    return sorted.slice(0, maxEvents);
  }, [events, maxEvents]);

  if (displayEvents.length === 0) {
    return (
      <div className={`widget event-stream-widget ${className}`}>
        <div className="widget-header">
          <span className="widget-title">Events</span>
        </div>
        <div className="widget-content event-stream-empty">
          <span className="event-stream-empty-text">No recent events</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`widget event-stream-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Events</span>
        <span className="widget-count">{events.length}</span>
      </div>
      <div className="widget-content event-stream-list">
        {displayEvents.map((event, index) => {
          const config = getEventConfig(event.type);
          const eventData = event.data as Record<string, unknown> | undefined;
          const issueId = event.issueId ?? (eventData?.issueId as string | undefined);
          const message = (eventData?.message as string | undefined) ?? event.type;

          return (
            <div
              key={`${event.timestamp ?? index}-${index}`}
              className="event-stream-item"
              onClick={() => issueId && onSelectIssue?.(issueId)}
              role={issueId ? "button" : undefined}
              tabIndex={issueId ? 0 : undefined}
              onKeyDown={(e) => e.key === "Enter" && issueId && onSelectIssue?.(issueId)}
            >
              <span
                className="event-stream-icon"
                style={{ color: config.color }}
              >
                {config.icon}
              </span>
              <span className="event-stream-message">
                {truncateMessage(message)}
              </span>
              <span className="event-stream-time">
                {formatTimestamp(event.timestamp)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default EventStreamWidget;
