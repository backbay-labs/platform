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

  const lanes = React.useMemo(() => [
    { key: "ready", label: "Ready", count: stats.ready, color: "var(--signal-cyan)" },
    { key: "running", label: "Running", count: stats.running, color: "var(--signal-amber)" },
    { key: "verifying", label: "Verifying", count: stats.verifying, color: "var(--signal-violet)" },
    { key: "attention", label: "Attention", count: stats.attention, color: "var(--signal-rose)" },
  ] satisfies { key: string; label: string; count: number; color: string }[], [stats]);

  const maxCount = Math.max(...lanes.map(l => l.count), 1);

  return (
    <div className={`widget stats-widget-v2 ${className}`}>
      <div className="widget-header">
        <span className="widget-header-icon" />
        <span className="widget-title">STATS</span>
        <span className="widget-count">{stats.total}</span>
      </div>
      <div className="widget-content">
        <div className="stats-gauges">
          {lanes.map((lane) => (
            <div key={lane.key} className="stats-gauge-row">
              <span className="stats-gauge-dot" style={{ background: lane.color }} />
              <span className="stats-gauge-label">{lane.label}</span>
              <span className="stats-gauge-count">{lane.count}</span>
              <div className="stats-gauge-bar">
                <div
                  className="stats-gauge-fill"
                  style={{
                    width: `${(lane.count / maxCount) * 100}%`,
                    background: lane.color
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="stats-divider" />

        <div className="stats-workcells-section">
          <div className="stats-workcells-header">
            <span>Workcells</span>
            <span>{stats.activeWorkcells}/{stats.workcells} active</span>
          </div>
          <div className="stats-workcells-bar">
            <div
              className="stats-workcells-fill"
              style={{ width: `${(stats.activeWorkcells / Math.max(stats.workcells, 1)) * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default StatsWidget;
