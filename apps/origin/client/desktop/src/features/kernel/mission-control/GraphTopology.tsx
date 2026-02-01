/**
 * GraphTopology - 3D constellation graph view
 *
 * Wraps the existing WorkcellConstellationCanvas with Mission Control integration.
 * Shows workcells as nodes in 3D space with force-directed layout.
 */

import React, { Suspense, useCallback, useEffect, useMemo } from "react";
import type { KernelSnapshot, BeadsIssue, KernelWorkcell } from "@/types";
import { useConstellationState } from "@/components/kernel/useConstellationState";
import { WorkcellConstellationCanvas } from "@/components/kernel/WorkcellConstellationCanvas";

interface GraphTopologyProps {
  snapshot: KernelSnapshot | null;
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  selectedIssueId: string | null;
  selectedWorkcellId: string | null;
  onSelectIssue?: (issueId: string | null) => void;
  onSelectWorkcell?: (workcellId: string | null) => void;
  onHoverNode?: (nodeId: string | null) => void;
  className?: string;
}

export function GraphTopology({
  snapshot,
  issues: _issues,
  workcells,
  selectedIssueId,
  selectedWorkcellId,
  onSelectIssue,
  onSelectWorkcell,
  onHoverNode,
  className = "",
}: GraphTopologyProps) {
  // Use constellation state for the 3D graph
  const constellationState = useConstellationState(snapshot);
  const {
    selectWorkcell,
    mode,
    setMode,
    filterToolchain,
    setFilterToolchain,
    escape,
    nodes,
    edges,
  } = constellationState;

  // Sync external selection -> graph selection (for highlight + camera focus).
  const desiredWorkcellId = useMemo(() => {
    if (selectedWorkcellId) return selectedWorkcellId;
    if (selectedIssueId) {
      return workcells.find((w) => w.issueId === selectedIssueId)?.id ?? null;
    }
    return null;
  }, [selectedWorkcellId, selectedIssueId, workcells]);

  useEffect(() => {
    if (constellationState.selectedWorkcellId === desiredWorkcellId) return;
    selectWorkcell(desiredWorkcellId);
  }, [constellationState.selectedWorkcellId, desiredWorkcellId, selectWorkcell]);

  // Handle node selection - map workcell ID to issue ID
  const handleSelectNode = useCallback(
    (nodeId: string | null) => {
      // Keep the constellation internal state in sync so selection highlights and camera focus work.
      selectWorkcell(nodeId);

      if (!nodeId) {
        onSelectWorkcell?.(null);
        onSelectIssue?.(null);
        return;
      }

      // Find the workcell and its issue
      const workcell = workcells.find((w) => w.id === nodeId);
      if (workcell) {
        onSelectWorkcell?.(nodeId);
        if (workcell.issueId) {
          onSelectIssue?.(workcell.issueId);
        }
      }
    },
    [selectWorkcell, workcells, onSelectWorkcell, onSelectIssue]
  );

  // Handle hover
  const handleHoverNode = useCallback(
    (nodeId: string | null) => {
      constellationState.hoverWorkcell(nodeId);
      onHoverNode?.(nodeId);
    },
    [constellationState, onHoverNode]
  );

  // Empty state
  if (!snapshot) {
    return (
      <div className={`graph-topology graph-topology-empty ${className}`}>
        <div className="graph-topology-empty-content">
          <span className="graph-topology-empty-icon">✦</span>
          <span className="graph-topology-empty-text">Waiting for kernel snapshot</span>
          <span className="graph-topology-empty-hint">Connect to a running kernel</span>
        </div>
      </div>
    );
  }

  if (workcells.length === 0) {
    return (
      <div className={`graph-topology graph-topology-empty ${className}`}>
        <div className="graph-topology-empty-content">
          <span className="graph-topology-empty-icon">✦</span>
          <span className="graph-topology-empty-text">No workcells active</span>
          <span className="graph-topology-empty-hint">
            Run issues to see the constellation
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`graph-topology ${className}`}>
      {/* Toolbar */}
      <div className="graph-topology-toolbar">
        <div className="graph-topology-segment">
          <button
            type="button"
            className={`graph-topology-seg-btn ${mode === "browse" ? "active" : ""}`}
            onClick={() => setMode("browse")}
            title="Show all workcells"
          >
            All
          </button>
          <button
            type="button"
            className={`graph-topology-seg-btn ${mode === "watch" ? "active" : ""}`}
            onClick={() => setMode("watch")}
            title="Show running workcells"
          >
            Running
          </button>
          <button
            type="button"
            className={`graph-topology-seg-btn ${mode === "triage" ? "active" : ""}`}
            onClick={() => setMode("triage")}
            title="Show failed workcells"
          >
            Failures
          </button>
        </div>

        <div className="graph-topology-controls">
          <select
            className="graph-topology-select"
            value={filterToolchain ?? "all"}
            onChange={(e) => setFilterToolchain(e.target.value === "all" ? null : e.target.value)}
            title="Filter by toolchain"
          >
            <option value="all">All toolchains</option>
            <option value="claude">Claude</option>
            <option value="codex">Codex</option>
            <option value="opencode">OpenCode</option>
            <option value="crush">Crush</option>
          </select>

          <button
            type="button"
            className="graph-topology-clear"
            onClick={() => {
              escape();
              onSelectWorkcell?.(null);
              onSelectIssue?.(null);
            }}
            title="Clear selection"
          >
            Clear
          </button>
        </div>

        <div className="graph-topology-stats" title="Visible nodes and links">
          <span className="graph-topology-stat">{nodes.length} nodes</span>
          <span className="graph-topology-stat-sep">·</span>
          <span className="graph-topology-stat">{edges.length} links</span>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="graph-topology-loading">
            <span className="graph-topology-loading-text">Loading constellation...</span>
          </div>
        }
      >
        <WorkcellConstellationCanvas
          state={constellationState}
          onSelectNode={handleSelectNode}
          onHoverNode={handleHoverNode}
        />
      </Suspense>

      {/* Legend */}
      <div className="graph-topology-legend">
        <div className="graph-legend-item">
          <span className="graph-legend-dot graph-legend-dot--claude" />
          <span className="graph-legend-label">Claude</span>
        </div>
        <div className="graph-legend-item">
          <span className="graph-legend-dot graph-legend-dot--codex" />
          <span className="graph-legend-label">Codex</span>
        </div>
        <div className="graph-legend-item">
          <span className="graph-legend-dot graph-legend-dot--opencode" />
          <span className="graph-legend-label">OpenCode</span>
        </div>
        <div className="graph-legend-item">
          <span className="graph-legend-dot graph-legend-dot--crush" />
          <span className="graph-legend-label">Crush</span>
        </div>
      </div>

      {/* Link legend */}
      <div className="graph-topology-link-legend">
        <div className="graph-legend-item">
          <span className="graph-legend-line graph-legend-line--same" />
          <span className="graph-legend-label">Same issue</span>
        </div>
        <div className="graph-legend-item">
          <span className="graph-legend-line graph-legend-line--dep" />
          <span className="graph-legend-label">Dependency</span>
        </div>
        <div className="graph-legend-item">
          <span className="graph-legend-line graph-legend-line--spec" />
          <span className="graph-legend-label">Speculate</span>
        </div>
      </div>

      {/* Controls hint */}
      <div className="graph-topology-hint">
        <span>Drag to pan • Scroll to zoom • Right-drag to rotate • Hover to reveal links</span>
      </div>
    </div>
  );
}

export default GraphTopology;
