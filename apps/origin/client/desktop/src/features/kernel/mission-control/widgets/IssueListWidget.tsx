/**
 * IssueListWidget - Compact issue list with filtering
 *
 * Shows:
 * - All issues in a compact list
 * - Status indicators
 * - Filter by status
 * - Click to select
 */

import React, { useState, useMemo } from "react";
import type { BeadsIssue } from "@/types";

interface IssueListWidgetProps {
  issues: BeadsIssue[];
  selectedIssueId: string | null;
  onSelectIssue?: (issueId: string) => void;
  onRunIssue?: (issueId: string) => void;
  title?: string;
  defaultFilter?: FilterOption;
  className?: string;
}

type FilterOption = "all" | "ready" | "active" | "done" | "attention";

const FILTER_LABELS: Record<FilterOption, string> = {
  all: "All",
  ready: "Ready",
  active: "Active",
  done: "Done",
  attention: "Attention",
};

const STATUS_COLORS: Record<string, string> = {
  ready: "#22c55e",
  open: "#22c55e",
  assigned: "#f5c542",
  running: "#f5c542",
  verifying: "#a855f7",
  reviewing: "#a855f7",
  done: "#6b7280",
  closed: "#6b7280",
  merged: "#6b7280",
  failed: "#ef4444",
  blocked: "#ef4444",
  error: "#ef4444",
  escalated: "#ef4444",
};

function getStatusColor(status: string | undefined): string {
  return STATUS_COLORS[normalizeStatus(status)] ?? STATUS_COLORS.open;
}

function truncateTitle(title: string, maxLength: number = 32): string {
  if (title.length <= maxLength) return title;
  return title.slice(0, maxLength - 1) + "…";
}

function normalizeStatus(status: string | null | undefined): string {
  return (status ?? "open").trim().toLowerCase();
}

function getToolchainColor(toolchain: string | undefined): string {
  const colors: Record<string, string> = {
    claude: "var(--toolchain-claude)",
    codex: "var(--toolchain-codex)",
    opencode: "var(--toolchain-opencode)",
    crush: "var(--toolchain-crush)",
  };
  return colors[toolchain?.toLowerCase() ?? ""] ?? "var(--toolchain-default)";
}

function priorityRank(priority: string | null | undefined): number {
  const p = (priority ?? "").trim().toLowerCase();
  if (p === "critical") return 0;
  if (p === "high") return 1;
  if (p === "normal" || p === "medium") return 2;
  if (p === "low") return 3;
  return 4;
}

function laneRank(status: string): number {
  if (status === "failed" || status === "blocked" || status === "error" || status === "escalated") {
    return 0;
  }
  if (status === "ready" || status === "open") return 1;
  if (status === "running" || status === "assigned") return 2;
  if (status === "verifying" || status === "reviewing") return 3;
  if (status === "done" || status === "closed" || status === "merged") return 4;
  return 5;
}

function isoMs(timestamp: string | null | undefined): number {
  if (!timestamp) return 0;
  const t = new Date(timestamp).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function IssueListWidget({
  issues,
  selectedIssueId,
  onSelectIssue,
  onRunIssue: _onRunIssue,
  title = "Backlog",
  defaultFilter = "all",
  className = "",
}: IssueListWidgetProps) {
  const [filter, setFilter] = useState<FilterOption>(defaultFilter);

  const filteredIssues = useMemo(() => {
    const subset =
      filter === "all"
        ? issues
        : issues.filter((issue) => {
            const status = normalizeStatus(issue.status);
            switch (filter) {
              case "ready":
                return status === "ready" || status === "open";
              case "active":
                return (
                  status === "running" ||
                  status === "assigned" ||
                  status === "verifying" ||
                  status === "reviewing"
                );
              case "done":
                return status === "done" || status === "closed" || status === "merged";
              case "attention":
                return (
                  status === "failed" ||
                  status === "blocked" ||
                  status === "error" ||
                  status === "escalated"
                );
              default:
                return true;
            }
          });

    const sorted = [...subset].sort((a, b) => {
      const aStatus = normalizeStatus(a.status);
      const bStatus = normalizeStatus(b.status);
      const lane = laneRank(aStatus) - laneRank(bStatus);
      if (lane !== 0) return lane;

      const prio = priorityRank(a.dkPriority) - priorityRank(b.dkPriority);
      if (prio !== 0) return prio;

      const aUpdated = isoMs(a.updated) || isoMs(a.created);
      const bUpdated = isoMs(b.updated) || isoMs(b.created);
      return bUpdated - aUpdated;
    });

    return sorted;
  }, [issues, filter]);

  const counts = useMemo(() => {
    const result: Record<FilterOption, number> = {
      all: issues.length,
      ready: 0,
      active: 0,
      done: 0,
      attention: 0,
    };

    for (const issue of issues) {
      const status = normalizeStatus(issue.status);
      if (status === "ready" || status === "open") result.ready++;
      else if (
        status === "running" ||
        status === "assigned" ||
        status === "verifying" ||
        status === "reviewing"
      )
        result.active++;
      else if (status === "done" || status === "closed" || status === "merged") result.done++;
      else if (
        status === "failed" ||
        status === "blocked" ||
        status === "error" ||
        status === "escalated"
      )
        result.attention++;
    }

    return result;
  }, [issues]);

  return (
    <div className={`widget issue-list-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">{title}</span>
        <span className="widget-count">{filteredIssues.length}</span>
      </div>

      {/* Filter chips - compact single row */}
      <div className="backlog-filters">
        {(["all", "ready", "active", "done", "attention"] as FilterOption[]).map((opt) => (
          <button
            key={opt}
            className={`backlog-filter-chip ${filter === opt ? "active" : ""}`}
            onClick={() => setFilter(opt)}
          >
            {FILTER_LABELS[opt]}
            <span className="backlog-filter-count">{counts[opt]}</span>
          </button>
        ))}
      </div>

      {/* Issue list */}
      <div className="backlog-list">
        {filteredIssues.length === 0 ? (
          <div className="backlog-empty">No issues</div>
        ) : (
          <>
            {filteredIssues.slice(0, 20).map((issue) => (
              <div
                key={issue.id}
                className={`backlog-item ${selectedIssueId === issue.id ? "selected" : ""}`}
                onClick={() => onSelectIssue?.(issue.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && onSelectIssue?.(issue.id)}
              >
                <span
                  className="backlog-item-bar"
                  style={{ background: getToolchainColor(issue.dkToolHint) }}
                />
                <span
                  className="backlog-item-dot"
                  style={{ background: getStatusColor(issue.status) }}
                />
                <span className="backlog-item-title" title={issue.title}>
                  {truncateTitle(issue.title, 28)}
                </span>
                {issue.dkToolHint && (
                  <span className="backlog-item-toolchain">{issue.dkToolHint}</span>
                )}
              </div>
            ))}
            {filteredIssues.length > 20 && (
              <div className="backlog-more">↓ {filteredIssues.length - 20} more</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default IssueListWidget;
