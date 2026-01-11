/**
 * StatsWidget - Quick stats overview
 *
 * Shows:
 * - Total issues count
 * - Ready/Running/Done/Failed counts
 * - Workcell utilization
 */

import React from "react";
import type { BeadsIssue, KernelWorkcell } from "@/types";

interface StatsWidgetProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  className?: string;
}

export function StatsWidget({ issues, workcells, className = "" }: StatsWidgetProps) {
  const stats = React.useMemo(() => {
    const byStatus: Record<string, number> = {};
    for (const issue of issues) {
      const status = issue.status ?? "open";
      byStatus[status] = (byStatus[status] ?? 0) + 1;
    }

    const ready = (byStatus["ready"] ?? 0) + (byStatus["open"] ?? 0);
    const running = byStatus["running"] ?? 0;
    const done = byStatus["done"] ?? 0;
    const failed = byStatus["failed"] ?? 0;

    const activeWorkcells = workcells.filter((w) => w.proofStatus === "running").length;
    const idleWorkcells = workcells.length - activeWorkcells;

    return {
      total: issues.length,
      ready,
      running,
      done,
      failed,
      workcells: workcells.length,
      activeWorkcells,
      idleWorkcells,
    };
  }, [issues, workcells]);

  return (
    <div className={`widget stats-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Stats</span>
      </div>
      <div className="widget-content">
        <div className="stats-grid">
          <div className="stat-item">
            <span className="stat-value">{stats.total}</span>
            <span className="stat-label">Total</span>
          </div>
          <div className="stat-item ready">
            <span className="stat-value">{stats.ready}</span>
            <span className="stat-label">Ready</span>
          </div>
          <div className="stat-item running">
            <span className="stat-value">{stats.running}</span>
            <span className="stat-label">Running</span>
          </div>
          <div className="stat-item done">
            <span className="stat-value">{stats.done}</span>
            <span className="stat-label">Done</span>
          </div>
          {stats.failed > 0 && (
            <div className="stat-item failed">
              <span className="stat-value">{stats.failed}</span>
              <span className="stat-label">Failed</span>
            </div>
          )}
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
