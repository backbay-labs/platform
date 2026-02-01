/**
 * HsmTransitionsWidget - Live HSM transition feed
 */
import React, { useMemo } from "react";
import type { KernelEvent } from "@/types";

interface HsmTransitionsWidgetProps {
  events: KernelEvent[];
  maxEvents?: number;
  onSelectIssue?: (issueId: string) => void;
  className?: string;
}

const HSM_EVENT_TYPE = "hsm.transition";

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

function extractTransition(event: KernelEvent) {
  if (event.type !== HSM_EVENT_TYPE) return null;
  const data = (event.data ?? {}) as Record<string, unknown>;
  const context = (data.context ?? {}) as Record<string, unknown>;
  return {
    taskId: data.task_id as string | undefined,
    fromState: data.from_state as string | undefined,
    toState: data.to_state as string | undefined,
    transition: data.transition as string | undefined,
    phaseIndex: context.current_phase_index as number | undefined,
    cycleCount: context.cycle_count as number | undefined,
    issueId: event.issueId ?? (data.issue_id as string | undefined),
    timestamp: event.timestamp ?? undefined,
  };
}

export function HsmTransitionsWidget({
  events,
  maxEvents = 8,
  onSelectIssue,
  className = "",
}: HsmTransitionsWidgetProps) {
  const transitions = useMemo(() => {
    const filtered = events
      .map(extractTransition)
      .filter((t): t is NonNullable<ReturnType<typeof extractTransition>> => Boolean(t));

    filtered.sort((a, b) => {
      const aTime = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const bTime = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return bTime - aTime;
    });

    return filtered.slice(0, maxEvents);
  }, [events, maxEvents]);

  if (transitions.length === 0) {
    return (
      <div className={`widget hsm-transitions-widget ${className}`}>
        <div className="widget-header">
          <span className="widget-title">HSM</span>
        </div>
        <div className="widget-content hsm-transitions-empty">
          <span className="hsm-transitions-empty-text">No HSM transitions</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`widget hsm-transitions-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">HSM</span>
        <span className="widget-count">{transitions.length}</span>
      </div>
      <div className="widget-content hsm-transitions-list">
        {transitions.map((transition, index) => (
          <div
            key={`${transition.timestamp ?? index}-${index}`}
            className="hsm-transition-item"
            onClick={() => transition.issueId && onSelectIssue?.(transition.issueId)}
            role={transition.issueId ? "button" : undefined}
            tabIndex={transition.issueId ? 0 : undefined}
            onKeyDown={(e) =>
              e.key === "Enter" && transition.issueId && onSelectIssue?.(transition.issueId)
            }
          >
            <div className="hsm-transition-main">
              <span className="hsm-transition-task">
                {transition.taskId ?? "HSM Task"}
              </span>
              <span className="hsm-transition-state">
                {transition.fromState ?? "?"} -> {transition.toState ?? "?"}
              </span>
            </div>
            <div className="hsm-transition-meta">
              <span className="hsm-transition-phase">
                Phase {transition.phaseIndex ?? 0} · Cycle {transition.cycleCount ?? 0}
              </span>
              <span className="hsm-transition-time">
                {formatTimestamp(transition.timestamp)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default HsmTransitionsWidget;
