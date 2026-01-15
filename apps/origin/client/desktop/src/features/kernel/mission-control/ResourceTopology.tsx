/**
 * ResourceTopology - Workcell utilization grid view
 *
 * Shows workcells as a grid with:
 * - Toolchain color coding
 * - Utilization/progress indicators
 * - Quick status overview
 */

import React, { useMemo } from "react";
import type { BeadsIssue, KernelWorkcell } from "@/types";

interface ResourceTopologyProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  selectedWorkcellId: string | null;
  onSelectWorkcell?: (workcellId: string | null) => void;
  onSelectIssue?: (issueId: string | null) => void;
  className?: string;
}

const TOOLCHAIN_COLORS: Record<string, string> = {
  claude: "#8b5cf6",
  codex: "#22d3ee",
  opencode: "#f97316",
  crush: "#ef4444",
  default: "#6b7280",
};

const STATUS_ICONS: Record<string, string> = {
  running: "◉",
  idle: "○",
  done: "✓",
  failed: "✗",
  verifying: "◐",
};

function getToolchainColor(toolchain: string | null | undefined): string {
  if (!toolchain) return TOOLCHAIN_COLORS.default;
  return TOOLCHAIN_COLORS[toolchain.toLowerCase()] ?? TOOLCHAIN_COLORS.default;
}

interface WorkcellCardProps {
  workcell: KernelWorkcell;
  issue?: BeadsIssue;
  isSelected: boolean;
  onSelect: () => void;
}

function WorkcellCard({ workcell, issue, isSelected, onSelect }: WorkcellCardProps) {
  const toolchainColor = getToolchainColor(workcell.toolchain);
  const status = workcell.proofStatus ?? "idle";
  const progress = workcell.progress ?? 0;
  const isRunning = status === "running";

  return (
    <div
      className={`resource-cell ${isSelected ? "selected" : ""}`}
      data-status={status}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onSelect()}
    >
      {/* Toolchain indicator */}
      <div
        className="resource-cell-toolchain"
        style={{ backgroundColor: toolchainColor }}
        title={workcell.toolchain ?? "No toolchain"}
      />

      {/* Header */}
      <div className="resource-cell-header">
        <span className="resource-cell-id">{workcell.id.slice(0, 8)}</span>
        <span className={`resource-cell-status status-${status}`}>
          {STATUS_ICONS[status] ?? "○"}
        </span>
      </div>

      {/* Issue info */}
      {issue && (
        <div className="resource-cell-issue" title={issue.title}>
          {issue.title.length > 30 ? issue.title.slice(0, 27) + "…" : issue.title}
        </div>
      )}

      {/* Progress bar */}
      {isRunning && (
        <div className="resource-cell-progress">
          <div
            className="resource-cell-progress-fill"
            style={{
              width: `${progress * 100}%`,
              backgroundColor: toolchainColor,
            }}
          />
        </div>
      )}

      {/* Stage indicator */}
      {workcell.progressStage && (
        <div className="resource-cell-stage">{workcell.progressStage}</div>
      )}
    </div>
  );
}

export function ResourceTopology({
  issues,
  workcells,
  selectedWorkcellId,
  onSelectWorkcell,
  onSelectIssue,
  className = "",
}: ResourceTopologyProps) {
  // Group workcells by toolchain
  const groupedWorkcells = useMemo(() => {
    const groups = new Map<string, KernelWorkcell[]>();

    for (const wc of workcells) {
      const toolchain = wc.toolchain?.toLowerCase() ?? "default";
      const existing = groups.get(toolchain) ?? [];
      existing.push(wc);
      groups.set(toolchain, existing);
    }

    return groups;
  }, [workcells]);

  // Create issue lookup
  const issueMap = useMemo(() => {
    const map = new Map<string, BeadsIssue>();
    for (const issue of issues) {
      map.set(issue.id, issue);
    }
    return map;
  }, [issues]);

  // Stats
  const stats = useMemo(() => {
    let running = 0;
    let idle = 0;
    let failed = 0;

    for (const wc of workcells) {
      if (wc.proofStatus === "running") running++;
      else if (wc.proofStatus === "failed") failed++;
      else idle++;
    }

    return { total: workcells.length, running, idle, failed };
  }, [workcells]);

  const handleSelectWorkcell = (workcell: KernelWorkcell) => {
    onSelectWorkcell?.(workcell.id);
    if (workcell.issueId) {
      onSelectIssue?.(workcell.issueId);
    }
  };

  if (workcells.length === 0) {
    return (
      <div className={`resource-topology resource-topology-empty ${className}`}>
        <div className="resource-topology-empty-content">
          <span className="resource-topology-empty-icon">⚡</span>
          <span className="resource-topology-empty-text">No active workcells</span>
          <span className="resource-topology-empty-hint">
            Run issues to spawn workcells
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`resource-topology ${className}`}>
      {/* Stats header */}
      <div className="resource-topology-header">
        <div className="resource-topology-stats">
          <span className="resource-stat">
            <span className="resource-stat-value">{stats.total}</span>
            <span className="resource-stat-label">Total</span>
          </span>
          <span className="resource-stat resource-stat--running">
            <span className="resource-stat-value">{stats.running}</span>
            <span className="resource-stat-label">Running</span>
          </span>
          <span className="resource-stat resource-stat--idle">
            <span className="resource-stat-value">{stats.idle}</span>
            <span className="resource-stat-label">Idle</span>
          </span>
          {stats.failed > 0 && (
            <span className="resource-stat resource-stat--failed">
              <span className="resource-stat-value">{stats.failed}</span>
              <span className="resource-stat-label">Failed</span>
            </span>
          )}
        </div>

        <div className="resource-topology-legend">
          {["claude", "codex", "opencode", "crush"].map((tc) => (
            <div key={tc} className="resource-legend-item">
              <span
                className="resource-legend-dot"
                style={{ backgroundColor: TOOLCHAIN_COLORS[tc] }}
              />
              <span className="resource-legend-label">{tc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Grid by toolchain */}
      <div className="resource-topology-content">
        {Array.from(groupedWorkcells.entries()).map(([toolchain, wcs]) => (
          <div key={toolchain} className="resource-group">
            <div className="resource-group-header">
              <span
                className="resource-group-indicator"
                style={{ backgroundColor: TOOLCHAIN_COLORS[toolchain] ?? TOOLCHAIN_COLORS.default }}
              />
              <span className="resource-group-label">{toolchain}</span>
              <span className="resource-group-count">{wcs.length}</span>
            </div>

            <div className="resource-grid">
              {wcs.map((wc) => (
                <WorkcellCard
                  key={wc.id}
                  workcell={wc}
                  issue={wc.issueId ? issueMap.get(wc.issueId) : undefined}
                  isSelected={selectedWorkcellId === wc.id}
                  onSelect={() => handleSelectWorkcell(wc)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ResourceTopology;
