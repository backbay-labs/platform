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
  className?: string;
}

type FilterOption = "all" | "ready" | "running" | "done" | "failed";

const STATUS_COLORS: Record<string, string> = {
  ready: "#22c55e",
  open: "#22c55e",
  running: "#f5c542",
  verifying: "#a855f7",
  done: "#6b7280",
  failed: "#ef4444",
  blocked: "#ef4444",
};

function getStatusColor(status: string | undefined): string {
  return STATUS_COLORS[status ?? "open"] ?? STATUS_COLORS.open;
}

function truncateTitle(title: string, maxLength: number = 32): string {
  if (title.length <= maxLength) return title;
  return title.slice(0, maxLength - 1) + "…";
}

export function IssueListWidget({
  issues,
  selectedIssueId,
  onSelectIssue,
  onRunIssue,
  className = "",
}: IssueListWidgetProps) {
  const [filter, setFilter] = useState<FilterOption>("all");

  const filteredIssues = useMemo(() => {
    if (filter === "all") return issues;

    return issues.filter((issue) => {
      const status = issue.status ?? "open";
      switch (filter) {
        case "ready":
          return status === "ready" || status === "open";
        case "running":
          return status === "running" || status === "verifying";
        case "done":
          return status === "done";
        case "failed":
          return status === "failed" || status === "blocked";
        default:
          return true;
      }
    });
  }, [issues, filter]);

  const counts = useMemo(() => {
    const result: Record<FilterOption, number> = {
      all: issues.length,
      ready: 0,
      running: 0,
      done: 0,
      failed: 0,
    };

    for (const issue of issues) {
      const status = issue.status ?? "open";
      if (status === "ready" || status === "open") result.ready++;
      else if (status === "running" || status === "verifying") result.running++;
      else if (status === "done") result.done++;
      else if (status === "failed" || status === "blocked") result.failed++;
    }

    return result;
  }, [issues]);

  return (
    <div className={`widget issue-list-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Issues</span>
        <span className="widget-count">{filteredIssues.length}</span>
      </div>

      {/* Filter tabs */}
      <div className="issue-list-filters">
        {(["all", "ready", "running", "done", "failed"] as FilterOption[]).map((opt) => (
          <button
            key={opt}
            className={`issue-list-filter ${filter === opt ? "active" : ""}`}
            onClick={() => setFilter(opt)}
          >
            {opt} ({counts[opt]})
          </button>
        ))}
      </div>

      {/* Issue list */}
      <div className="widget-content issue-list-content">
        {filteredIssues.length === 0 ? (
          <div className="issue-list-empty">No issues</div>
        ) : (
          filteredIssues.map((issue) => (
            <div
              key={issue.id}
              className={`issue-list-item ${selectedIssueId === issue.id ? "selected" : ""}`}
              onClick={() => onSelectIssue?.(issue.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && onSelectIssue?.(issue.id)}
            >
              <span
                className="issue-list-status"
                style={{ backgroundColor: getStatusColor(issue.status) }}
              />
              <span className="issue-list-title" title={issue.title}>
                {truncateTitle(issue.title)}
              </span>
              {issue.dkToolHint && (
                <span className="issue-list-toolchain">{issue.dkToolHint}</span>
              )}
              {(issue.status === "ready" || issue.status === "open") && onRunIssue && (
                <button
                  className="issue-list-run"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRunIssue(issue.id);
                  }}
                  title="Run"
                >
                  ▸
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default IssueListWidget;
