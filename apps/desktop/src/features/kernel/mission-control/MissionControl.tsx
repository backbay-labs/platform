/**
 * MissionControl - Kernel Mission Control View
 *
 * Multi-topology platform for kernel visualization and control:
 * - Swimlane: Status-based columns (Ready → Running → Done/Failed)
 * - Graph: 3D constellation of workcells
 * - Project: Hierarchical tree by file/project
 *
 * Features:
 * - Cockpit: Direct control for swarm operations
 * - Widgets: Contextual UI (stats, events, running jobs)
 * - Inspector: Detail panel for selected items
 */

import React, { useMemo, useCallback, Suspense } from "react";
import type { BeadsIssue, KernelWorkcell, KernelSnapshot, KernelEvent } from "@/types";
import { Cockpit } from "./Cockpit";
import { SwimlaneTopology } from "./SwimlaneTopology";
import { GraphTopology } from "./GraphTopology";
import { ProjectTopology } from "./ProjectTopology";
import { LensTabs } from "./LensSelector";
import {
  RunningJobsWidget,
  StatsWidget,
  EventStreamWidget,
  ActivitySparklineWidget,
} from "./widgets";
import { useMissionControl } from "./useMissionControl";
import type { LensId as _LensId } from "./types";

// =============================================================================
// Types
// =============================================================================

interface MissionControlProps {
  // Data
  snapshot: KernelSnapshot | null;
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  events: KernelEvent[];

  // Selected state (controlled)
  selectedIssueId?: string | null;
  selectedWorkcellId?: string | null;

  // Actions
  onSelectIssue?: (issueId: string | null) => void;
  onSelectWorkcell?: (workcellId: string | null) => void;
  onRunOnce?: () => void;
  onRunWatch?: () => void;
  onStop?: () => void;
  onRunIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => void;

  // Inspector content (slot)
  inspectorContent?: React.ReactNode;

  // State
  isKernelRunning?: boolean;
  disabled?: boolean;
  className?: string;
}

// =============================================================================
// Component
// =============================================================================

export function MissionControl({
  snapshot,
  issues,
  workcells,
  events,
  selectedIssueId: controlledSelectedIssueId,
  selectedWorkcellId: controlledSelectedWorkcellId,
  onSelectIssue,
  onSelectWorkcell,
  onRunOnce,
  onRunWatch,
  onStop,
  onRunIssue,
  onCancelIssue,
  inspectorContent,
  isKernelRunning = false,
  disabled = false,
  className = "",
}: MissionControlProps) {
  // Mission control state
  const {
    currentLens,
    cockpit,
    selectedIssueId: internalSelectedIssueId,
    selectedWorkcellId: internalSelectedWorkcellId,
    hoveredNodeId,
    inspectorOpen,
    setLens,
    cockpitActions,
    selectIssue: internalSelectIssue,
    selectWorkcell: internalSelectWorkcell,
    hoverNode,
    toggleInspector: _toggleInspector,
  } = useMissionControl({
    onRunOnce,
    onRunWatch,
    onStop,
    onRunIssue,
  });

  // Use controlled or internal selection
  const selectedIssueId = controlledSelectedIssueId ?? internalSelectedIssueId;
  const selectedWorkcellId = controlledSelectedWorkcellId ?? internalSelectedWorkcellId;

  const handleSelectIssue = useCallback(
    (issueId: string | null) => {
      internalSelectIssue(issueId);
      onSelectIssue?.(issueId);
    },
    [internalSelectIssue, onSelectIssue]
  );

  const handleSelectWorkcell = useCallback(
    (workcellId: string | null) => {
      internalSelectWorkcell(workcellId);
      onSelectWorkcell?.(workcellId);
    },
    [internalSelectWorkcell, onSelectWorkcell]
  );

  // Sync cockpit running state with kernel
  const effectiveCockpit = useMemo(
    () => ({
      ...cockpit,
      isRunning: isKernelRunning || cockpit.isRunning,
    }),
    [cockpit, isKernelRunning]
  );

  // Get running issues for widget
  const runningIssues = useMemo(() => {
    return issues.filter((i) => i.status === "running" || i.status === "assigned");
  }, [issues]);

  const runningWorkcells = useMemo(() => {
    return workcells.filter((w) => w.proofStatus === "running");
  }, [workcells]);

  // Get selected issue for inspector
  const selectedIssue = useMemo(() => {
    if (!selectedIssueId) return null;
    return issues.find((i) => i.id === selectedIssueId) ?? null;
  }, [issues, selectedIssueId]);

  // Render topology based on current lens
  const renderTopology = () => {
    switch (currentLens) {
      case "operations":
      case "monitor":
      default:
        return (
          <SwimlaneTopology
            issues={issues}
            workcells={workcells}
            selectedIssueId={selectedIssueId}
            selectedWorkcellId={selectedWorkcellId}
            hoveredNodeId={hoveredNodeId}
            onSelectIssue={handleSelectIssue}
            onSelectWorkcell={handleSelectWorkcell}
            onHoverNode={hoverNode}
            onRunIssue={onRunIssue}
            onCancelIssue={onCancelIssue}
          />
        );

      case "graph":
        return (
          <Suspense
            fallback={
              <div className="topology-loading">
                <span>Loading constellation...</span>
              </div>
            }
          >
            <GraphTopology
              snapshot={snapshot}
              issues={issues}
              workcells={workcells}
              selectedIssueId={selectedIssueId}
              selectedWorkcellId={selectedWorkcellId}
              onSelectIssue={handleSelectIssue}
              onSelectWorkcell={handleSelectWorkcell}
              onHoverNode={hoverNode}
            />
          </Suspense>
        );

      case "project":
        return (
          <ProjectTopology
            issues={issues}
            workcells={workcells}
            selectedIssueId={selectedIssueId}
            onSelectIssue={handleSelectIssue}
            onRunIssue={onRunIssue}
          />
        );

      case "resource":
        return (
          <div className="topology-placeholder">
            <span className="topology-placeholder-icon">⚡</span>
            <span className="topology-placeholder-text">Resource topology coming soon</span>
            <span className="topology-placeholder-hint">
              Will show workcell utilization and toolchain distribution
            </span>
          </div>
        );
    }
  };

  return (
    <div className={`mission-control ${className}`}>
      {/* Header with Cockpit + Lens Tabs */}
      <div className="mission-control-header">
        <div className="mission-control-header-top">
          <Cockpit state={effectiveCockpit} actions={cockpitActions} disabled={disabled} />
        </div>
        <div className="mission-control-header-tabs">
          <LensTabs currentLens={currentLens} onSelectLens={setLens} />
        </div>
      </div>

      {/* Body - no sidebar, just main content */}
      <div className="mission-control-body">
        {/* Main Canvas */}
        <div className="mission-control-main">
          {/* Widget Panel (left side) */}
          <div className="mission-control-widgets">
            {/* Stats Widget - always visible */}
            <StatsWidget issues={issues} workcells={workcells} />

            {/* Running Jobs Widget (when jobs are active) */}
            {runningIssues.length > 0 && (
              <RunningJobsWidget
                issues={runningIssues}
                workcells={runningWorkcells}
                onSelectIssue={handleSelectIssue}
                onCancelIssue={onCancelIssue}
              />
            )}

            {/* Activity Sparkline */}
            <ActivitySparklineWidget events={events} windowMinutes={15} />

            {/* Event Stream (monitor lens) */}
            {currentLens === "monitor" && (
              <EventStreamWidget
                events={events}
                maxEvents={8}
                onSelectIssue={handleSelectIssue}
              />
            )}
          </div>

          {/* Topology Canvas */}
          <div
            className={`mission-control-canvas ${currentLens === "graph" ? "mission-control-canvas--graph" : ""}`}
          >
            {renderTopology()}
          </div>
        </div>

        {/* Inspector Panel */}
        {inspectorOpen && selectedIssue && (
          <div className="mission-control-inspector">
            {inspectorContent ?? (
              <DefaultInspector
                issue={selectedIssue}
                workcells={workcells.filter((w) => w.issueId === selectedIssue.id)}
                onClose={() => handleSelectIssue(null)}
                onRunIssue={onRunIssue}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// Default Inspector (fallback)
// =============================================================================

interface DefaultInspectorProps {
  issue: BeadsIssue;
  workcells: KernelWorkcell[];
  onClose: () => void;
  onRunIssue?: (issueId: string) => void;
}

function DefaultInspector({ issue, workcells, onClose, onRunIssue }: DefaultInspectorProps) {
  const canRun = issue.status === "ready" || issue.status === "open";

  return (
    <div className="inspector-panel">
      <div className="inspector-header">
        <h3 className="inspector-title">{issue.title}</h3>
        <button className="inspector-close" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div className="inspector-content">
        {/* Status */}
        <div className="inspector-section">
          <label className="inspector-label">Status</label>
          <span className={`inspector-status status-${issue.status}`}>{issue.status}</span>
        </div>

        {/* Description */}
        {issue.description && (
          <div className="inspector-section">
            <label className="inspector-label">Description</label>
            <p className="inspector-description">{issue.description}</p>
          </div>
        )}

        {/* Toolchain */}
        {issue.dkToolHint && (
          <div className="inspector-section">
            <label className="inspector-label">Toolchain</label>
            <span className="inspector-toolchain">{issue.dkToolHint}</span>
          </div>
        )}

        {/* Tags */}
        {issue.tags && issue.tags.length > 0 && (
          <div className="inspector-section">
            <label className="inspector-label">Tags</label>
            <div className="inspector-tags">
              {issue.tags.map((tag) => (
                <span key={tag} className="inspector-tag">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Workcells */}
        {workcells.length > 0 && (
          <div className="inspector-section">
            <label className="inspector-label">Workcells ({workcells.length})</label>
            <div className="inspector-workcells">
              {workcells.map((wc) => (
                <div key={wc.id} className="inspector-workcell">
                  <span className="inspector-workcell-id">{wc.id.slice(0, 12)}</span>
                  <span className={`inspector-workcell-status status-${wc.proofStatus}`}>
                    {wc.proofStatus ?? "idle"}
                  </span>
                  {wc.progress > 0 && (
                    <div className="inspector-workcell-progress">
                      <div
                        className="inspector-workcell-progress-fill"
                        style={{ width: `${wc.progress * 100}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="inspector-actions">
          {canRun && onRunIssue && (
            <button
              className="inspector-action-btn primary"
              onClick={() => onRunIssue(issue.id)}
            >
              Run Issue
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default MissionControl;
