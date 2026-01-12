/**
 * StatsWidget - Quick stats overview
 *
 * Shows:
 * - Total issues count
 * - Lane breakdown (Ready/Running/Verifying/Attention/Done)
 * - Workcell utilization
 */

import React from "react";
import type { BeadsIssue, KernelWorkcell } from "@/types";

interface StatsWidgetProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  className?: string;
}

type LaneKey = "ready" | "running" | "verifying" | "attention" | "done" | "other";

function normalizeStatus(status: string | null | undefined): string {
  return (status ?? "open").trim().toLowerCase();
}

export function StatsWidget({ issues, workcells, className = "" }: StatsWidgetProps) {
  const stats = React.useMemo(() => {
    const byStatus: Record<string, number> = {};
    for (const issue of issues) {
      const status = normalizeStatus(issue.status);
      byStatus[status] = (byStatus[status] ?? 0) + 1;
    }

    const ready = (byStatus["ready"] ?? 0) + (byStatus["open"] ?? 0);
    const running = (byStatus["running"] ?? 0) + (byStatus["assigned"] ?? 0);
    const verifying = (byStatus["verifying"] ?? 0) + (byStatus["reviewing"] ?? 0);
    const done =
      (byStatus["done"] ?? 0) + (byStatus["closed"] ?? 0) + (byStatus["merged"] ?? 0);
    const attention =
      (byStatus["failed"] ?? 0) +
      (byStatus["blocked"] ?? 0) +
      (byStatus["error"] ?? 0) +
      (byStatus["escalated"] ?? 0);

    const accounted = ready + running + verifying + done + attention;
    const other = Math.max(0, issues.length - accounted);

    const activeWorkcells = workcells.filter((w) => w.proofStatus === "running").length;
    const idleWorkcells = workcells.length - activeWorkcells;

    return {
      total: issues.length,
      ready,
      running,
      verifying,
      attention,
      done,
      other,
      workcells: workcells.length,
      activeWorkcells,
      idleWorkcells,
    };
  }, [issues, workcells]);

  const lanes = React.useMemo(
    () =>
      [
        { key: "ready", label: "Ready", count: stats.ready, color: "var(--lane-ready)" },
        { key: "running", label: "Running", count: stats.running, color: "var(--lane-running)" },
        {
          key: "verifying",
          label: "Verifying",
          count: stats.verifying,
          color: "var(--lane-verifying)",
        },
        {
          key: "attention",
          label: "Attention",
          count: stats.attention,
          color: "var(--lane-failed)",
        },
        { key: "done", label: "Done", count: stats.done, color: "var(--lane-done)" },
        { key: "other", label: "Other", count: stats.other, color: "var(--mc-text-tertiary)" },
      ] satisfies { key: LaneKey; label: string; count: number; color: string }[],
    [stats]
  );

  return (
    <div className={`widget stats-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Stats</span>
        <span className="widget-count">{stats.total}</span>
      </div>
      <div className="widget-content">
        <div className="stats-breakdown">
          {lanes
            .filter((lane) => lane.key !== "other" || lane.count > 0)
            .map((lane) => {
              const pct = stats.total > 0 ? lane.count / stats.total : 0;
              return (
                <div key={lane.key} className={`stats-row stats-row-${lane.key}`}>
                  <span className="stats-row-label">
                    <span className="stats-row-dot" style={{ background: lane.color }} />
                    {lane.label}
                  </span>
                  <span className="stats-row-count">{lane.count}</span>
                  <span className="stats-row-bar" aria-hidden="true">
                    <span
                      className="stats-row-bar-fill"
                      style={{
                        width: `${Math.max(0, Math.min(1, pct)) * 100}%`,
                        background: lane.color,
                      }}
                    />
                  </span>
                </div>
              );
            })}
        </div>

        <div className="stats-divider" />

        <div className="stats-workcells">
          <div className="stats-workcell-header">
            <span>Workcells</span>
            <span>{stats.workcells}</span>
          </div>
          <div className="stats-workcell-bar">
            <div
              className="stats-workcell-active"
              style={{ width: `${(stats.activeWorkcells / Math.max(stats.workcells, 1)) * 100}%` }}
            />
          </div>
          <div className="stats-workcell-labels">
            <span>{stats.activeWorkcells} active</span>
            <span>{stats.idleWorkcells} idle</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StatsWidget;
