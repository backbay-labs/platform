/**
 * SwimlaneTopology - Status-based column layout
 *
 * Arranges issues and workcells into semantic columns:
 * READY → RUNNING → VERIFYING → DONE/FAILED
 *
 * Each node shows:
 * - Issue/workcell identity
 * - Toolchain color
 * - Progress indicator
 * - Quick actions on hover
 */

import React, { useMemo, useCallback } from "react";
import type { BeadsIssue, KernelWorkcell } from "@/types";
import type { SwimlaneLane, SwimlaneColumn, SwimlaneNode } from "./types";

// =============================================================================
// Types
// =============================================================================

interface SwimlaneTopologyProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  selectedIssueId: string | null;
  selectedWorkcellId: string | null;
  hoveredNodeId: string | null;
  onSelectIssue: (issueId: string | null) => void;
  onSelectWorkcell: (workcellId: string | null) => void;
  onHoverNode: (nodeId: string | null) => void;
  onRunIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => void;
  className?: string;
}

// =============================================================================
// Constants
// =============================================================================

const LANE_CONFIG: Record<SwimlaneLane, { label: string; color: string; statuses: string[] }> = {
  ready: {
    label: "READY",
    color: "var(--signal-info)",
    statuses: ["ready", "open"],
  },
  running: {
    label: "RUNNING",
    color: "var(--signal-warning)",
    statuses: ["running", "assigned"],
  },
  verifying: {
    label: "VERIFYING",
    color: "var(--accent-secondary)",
    statuses: ["verifying", "reviewing"],
  },
  done: {
    label: "DONE",
    color: "var(--signal-success)",
    statuses: ["done", "closed", "merged"],
  },
  failed: {
    label: "FAILED",
    color: "var(--signal-error)",
    statuses: ["failed", "blocked", "error"],
  },
};

const TOOLCHAIN_COLORS: Record<string, string> = {
  claude: "#8b5cf6",
  codex: "#22d3ee",
  opencode: "#f97316",
  crush: "#ef4444",
  default: "#6b7280",
};

// =============================================================================
// Helpers
// =============================================================================

function getIssueLane(issue: BeadsIssue): SwimlaneLane {
  const status = issue.status?.toLowerCase() ?? "open";

  for (const [lane, config] of Object.entries(LANE_CONFIG)) {
    if (config.statuses.includes(status)) {
      return lane as SwimlaneLane;
    }
  }

  // Default to ready for unknown statuses
  return "ready";
}

function getToolchainColor(toolchain: string | null | undefined): string {
  if (!toolchain) return TOOLCHAIN_COLORS.default;
  return TOOLCHAIN_COLORS[toolchain.toLowerCase()] ?? TOOLCHAIN_COLORS.default;
}

function truncateTitle(title: string, maxLength: number = 24): string {
  if (title.length <= maxLength) return title;
  return title.slice(0, maxLength - 1) + "…";
}

// =============================================================================
// Components
// =============================================================================

interface SwimlaneNodeCardProps {
  node: SwimlaneNode;
  isSelected: boolean;
  isHovered: boolean;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
  onRun?: () => void;
  onCancel?: () => void;
}

function SwimlaneNodeCard({
  node,
  isSelected,
  isHovered,
  onSelect,
  onHover,
  onRun,
  onCancel,
}: SwimlaneNodeCardProps) {
  const toolchainColor = getToolchainColor(node.toolchain);
  const isRunning = node.lane === "running";
  const canRun = node.lane === "ready";
  const canCancel = isRunning;

  return (
    <div
      className={`swimlane-node ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""}`}
      data-lane={node.lane}
      data-type={node.type}
      onClick={onSelect}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onSelect()}
    >
      {/* Toolchain indicator */}
      <div
        className="swimlane-node-indicator"
        style={{ backgroundColor: toolchainColor }}
        title={node.toolchain ?? "No toolchain"}
      />

      {/* Content */}
      <div className="swimlane-node-content">
        <div className="swimlane-node-title" title={node.issue.title}>
          {truncateTitle(node.issue.title)}
        </div>

        {node.workcell && (
          <div className="swimlane-node-meta">
            <span className="swimlane-node-workcell">{node.workcell.id.slice(0, 8)}</span>
          </div>
        )}

        {/* Progress bar for running items */}
        {isRunning && node.progress > 0 && (
          <div className="swimlane-node-progress">
            <div
              className="swimlane-node-progress-fill"
              style={{ width: `${node.progress * 100}%`, backgroundColor: toolchainColor }}
            />
          </div>
        )}
      </div>

      {/* Status icon */}
      <div className="swimlane-node-status">
        {node.lane === "done" && <span className="status-icon done">✓</span>}
        {node.lane === "failed" && <span className="status-icon failed">✗</span>}
        {node.lane === "running" && <span className="status-icon running">◉</span>}
        {node.lane === "verifying" && <span className="status-icon verifying">◐</span>}
        {node.lane === "ready" && <span className="status-icon ready">○</span>}
      </div>

      {/* Hover actions */}
      {isHovered && (
        <div className="swimlane-node-actions">
          {canRun && onRun && (
            <button
              className="swimlane-action-btn run"
              onClick={(e) => {
                e.stopPropagation();
                onRun();
              }}
              title="Run this issue"
            >
              ▶
            </button>
          )}
          {canCancel && onCancel && (
            <button
              className="swimlane-action-btn cancel"
              onClick={(e) => {
                e.stopPropagation();
                onCancel();
              }}
              title="Cancel"
            >
              ⏹
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface SwimlaneColumnProps {
  column: SwimlaneColumn;
  selectedIssueId: string | null;
  hoveredNodeId: string | null;
  onSelectIssue: (issueId: string | null) => void;
  onHoverNode: (nodeId: string | null) => void;
  onRunIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => void;
}

function SwimlaneColumnComponent({
  column,
  selectedIssueId,
  hoveredNodeId,
  onSelectIssue,
  onHoverNode,
  onRunIssue,
  onCancelIssue,
}: SwimlaneColumnProps) {
  const config = LANE_CONFIG[column.id];

  // Create nodes from issues, associating workcells
  const nodes: SwimlaneNode[] = useMemo(() => {
    const workcellsByIssue = new Map<string, KernelWorkcell[]>();
    for (const wc of column.workcells) {
      const existing = workcellsByIssue.get(wc.issueId) ?? [];
      existing.push(wc);
      workcellsByIssue.set(wc.issueId, existing);
    }

    return column.issues.map((issue) => {
      const issueWorkcells = workcellsByIssue.get(issue.id) ?? [];
      const primaryWorkcell = issueWorkcells[0];

      return {
        id: issue.id,
        type: "issue" as const,
        issue,
        workcell: primaryWorkcell,
        lane: column.id,
        toolchain: primaryWorkcell?.toolchain ?? issue.dkToolHint ?? null,
        progress: primaryWorkcell?.progress ?? 0,
      };
    });
  }, [column]);

  return (
    <div className="swimlane-column" data-lane={column.id}>
      <div className="swimlane-column-header">
        <span className="swimlane-column-label" style={{ color: config.color }}>
          {config.label}
        </span>
        <span className="swimlane-column-count">{nodes.length}</span>
      </div>

      <div className="swimlane-column-content">
        {nodes.length === 0 ? (
          <div className="swimlane-column-empty">No issues</div>
        ) : (
          nodes.map((node) => (
            <SwimlaneNodeCard
              key={node.id}
              node={node}
              isSelected={selectedIssueId === node.id}
              isHovered={hoveredNodeId === node.id}
              onSelect={() => onSelectIssue(node.id)}
              onHover={(hovering) => onHoverNode(hovering ? node.id : null)}
              onRun={onRunIssue ? () => onRunIssue(node.id) : undefined}
              onCancel={onCancelIssue ? () => onCancelIssue(node.id) : undefined}
            />
          ))
        )}
      </div>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function SwimlaneTopology({
  issues,
  workcells,
  selectedIssueId,
  selectedWorkcellId,
  hoveredNodeId,
  onSelectIssue,
  onSelectWorkcell,
  onHoverNode,
  onRunIssue,
  onCancelIssue,
  className = "",
}: SwimlaneTopologyProps) {
  // Group issues by lane
  const columns = useMemo<SwimlaneColumn[]>(() => {
    const lanes: SwimlaneLane[] = ["ready", "running", "verifying", "done", "failed"];

    return lanes.map((lane) => {
      const laneIssues = issues.filter((issue) => getIssueLane(issue) === lane);
      const laneWorkcells = workcells.filter((wc) =>
        laneIssues.some((issue) => issue.id === wc.issueId)
      );

      return {
        id: lane,
        label: LANE_CONFIG[lane].label,
        color: LANE_CONFIG[lane].color,
        issues: laneIssues,
        workcells: laneWorkcells,
      };
    });
  }, [issues, workcells]);

  // Stats
  const stats = useMemo(() => {
    return {
      total: issues.length,
      ready: columns.find((c) => c.id === "ready")?.issues.length ?? 0,
      running: columns.find((c) => c.id === "running")?.issues.length ?? 0,
      done: columns.find((c) => c.id === "done")?.issues.length ?? 0,
      failed: columns.find((c) => c.id === "failed")?.issues.length ?? 0,
    };
  }, [issues, columns]);

  const handleBackgroundClick = useCallback(() => {
    onSelectIssue(null);
    onSelectWorkcell(null);
  }, [onSelectIssue, onSelectWorkcell]);

  return (
    <div className={`swimlane-topology ${className}`} onClick={handleBackgroundClick}>
      {/* Stats bar */}
      <div className="swimlane-stats">
        <span className="swimlane-stat">
          <span className="swimlane-stat-value">{stats.total}</span>
          <span className="swimlane-stat-label">Total</span>
        </span>
        <span className="swimlane-stat ready">
          <span className="swimlane-stat-value">{stats.ready}</span>
          <span className="swimlane-stat-label">Ready</span>
        </span>
        <span className="swimlane-stat running">
          <span className="swimlane-stat-value">{stats.running}</span>
          <span className="swimlane-stat-label">Running</span>
        </span>
        <span className="swimlane-stat done">
          <span className="swimlane-stat-value">{stats.done}</span>
          <span className="swimlane-stat-label">Done</span>
        </span>
        {stats.failed > 0 && (
          <span className="swimlane-stat failed">
            <span className="swimlane-stat-value">{stats.failed}</span>
            <span className="swimlane-stat-label">Failed</span>
          </span>
        )}
      </div>

      {/* Columns */}
      <div className="swimlane-columns" onClick={(e) => e.stopPropagation()}>
        {columns.map((column) => (
          <SwimlaneColumnComponent
            key={column.id}
            column={column}
            selectedIssueId={selectedIssueId}
            hoveredNodeId={hoveredNodeId}
            onSelectIssue={onSelectIssue}
            onHoverNode={onHoverNode}
            onRunIssue={onRunIssue}
            onCancelIssue={onCancelIssue}
          />
        ))}
      </div>

      {/* Flow indicators */}
      <div className="swimlane-flow-arrows">
        <span className="flow-arrow">→</span>
        <span className="flow-arrow">→</span>
        <span className="flow-arrow">→</span>
        <span className="flow-arrow">→</span>
      </div>
    </div>
  );
}

export default SwimlaneTopology;
