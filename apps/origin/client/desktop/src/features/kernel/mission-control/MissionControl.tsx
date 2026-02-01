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
import { ResourceTopology } from "./ResourceTopology";
import { LensTabs } from "./LensSelector";
import {
  RunningJobsWidget,
  StatsWidget,
  EventStreamWidget,
  ActivitySparklineWidget,
  IssueListWidget,
  HsmTransitionsWidget,
} from "./widgets";
import { useMissionControl } from "./useMissionControl";
import type { LensId, CockpitState } from "./types";
import type { KernelChatState, KernelAgentContext, KernelAgentCapsuleData } from "../chat";
import { useDock } from "@/shell/dock";

function normalizeStatus(status: string | null | undefined): string {
  return (status ?? "").trim().toLowerCase();
}

function matchesFocus(issue: BeadsIssue, focus: string | null): boolean {
  if (!focus) return true;
  const status = normalizeStatus(issue.status) || "open";

  switch (focus) {
    case "ready":
      return status === "ready" || status === "open";
    case "running":
      return (
        status === "running" ||
        status === "assigned" ||
        status === "verifying" ||
        status === "reviewing"
      );
    case "attention":
      return status === "failed" || status === "blocked" || status === "error" || status === "escalated";
    default:
      return true;
  }
}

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

  // Session-persisted state
  initialLens?: LensId;
  initialCockpit?: Partial<CockpitState>;
  onLensChange?: (lens: LensId) => void;
  onCockpitChange?: (cockpit: Partial<CockpitState>) => void;
  onFilterChange?: (filter: string | null) => void;

  // Agent chat
  chatState?: KernelChatState;
  onSaveChatState?: (state: KernelChatState) => void;
  onRestartIssue?: (issueId: string) => void;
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
  // Session-persisted state
  initialLens,
  initialCockpit,
  onLensChange,
  onCockpitChange,
  onFilterChange: _onFilterChange,
  // Agent chat
  chatState,
  onSaveChatState,
  onRestartIssue,
}: MissionControlProps) {
  // Dock context for kernel agent capsule
  const { openCapsule, updateCapsule, hasCapsule } = useDock();

  // Mission control state
  const {
    currentLens,
    cockpit,
    selectedIssueId: internalSelectedIssueId,
    selectedWorkcellId: internalSelectedWorkcellId,
    hoveredNodeId,
    inspectorOpen,
    inspectorTab,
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
    initialLens,
    initialCockpit,
    onLensChange,
    onCockpitChange,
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

  const selectedWorkcell = useMemo(() => {
    if (!selectedWorkcellId) return null;
    return workcells.find((w) => w.id === selectedWorkcellId) ?? null;
  }, [workcells, selectedWorkcellId]);

  const selectedIssueIdForVisibility = useMemo(() => {
    return selectedIssueId ?? selectedWorkcell?.issueId ?? null;
  }, [selectedIssueId, selectedWorkcell?.issueId]);

  const visibleIssues = useMemo(() => {
    const filtered = issues.filter((issue) => matchesFocus(issue, cockpit.focusFilter));
    if (!selectedIssueIdForVisibility) return filtered;
    if (filtered.some((i) => i.id === selectedIssueIdForVisibility)) return filtered;
    const selected = issues.find((i) => i.id === selectedIssueIdForVisibility);
    return selected ? [selected, ...filtered] : filtered;
  }, [issues, cockpit.focusFilter, selectedIssueIdForVisibility]);

  const visibleIssueIds = useMemo(() => new Set(visibleIssues.map((i) => i.id)), [visibleIssues]);

  const visibleWorkcells = useMemo(
    () => workcells.filter((w) => visibleIssueIds.has(w.issueId)),
    [workcells, visibleIssueIds]
  );

  const visibleWorkcellIds = useMemo(
    () => new Set(visibleWorkcells.map((w) => w.id)),
    [visibleWorkcells]
  );

  const visibleEvents = useMemo(() => {
    if (!cockpit.focusFilter) return events;
    return events.filter((e) => {
      if (e.issueId && visibleIssueIds.has(e.issueId)) return true;
      if (e.workcellId && visibleWorkcellIds.has(e.workcellId)) return true;
      return false;
    });
  }, [events, cockpit.focusFilter, visibleIssueIds, visibleWorkcellIds]);

  // Active issues/workcells for the sidebar widget
  const activeIssues = useMemo(() => {
    return visibleIssues.filter((i) => matchesFocus(i, "running"));
  }, [visibleIssues]);

  const activeIssueIds = useMemo(() => {
    const ids = new Set(activeIssues.map((i) => i.id));
    for (const wc of visibleWorkcells) {
      const status = normalizeStatus(wc.proofStatus);
      if (status.includes("running") || status.includes("pending") || status.includes("verify")) {
        ids.add(wc.issueId);
      }
    }
    return ids;
  }, [activeIssues, visibleWorkcells]);

  const activeIssuesForWidget = useMemo(
    () => visibleIssues.filter((issue) => activeIssueIds.has(issue.id)),
    [visibleIssues, activeIssueIds]
  );

  const activeWorkcellsForWidget = useMemo(
    () => visibleWorkcells.filter((w) => activeIssueIds.has(w.issueId)),
    [visibleWorkcells, activeIssueIds]
  );

  const inspectorIssue = useMemo(() => {
    const issueId = selectedIssueId ?? selectedWorkcell?.issueId ?? null;
    if (!issueId) return null;
    return issues.find((i) => i.id === issueId) ?? null;
  }, [issues, selectedIssueId, selectedWorkcell?.issueId]);

  // Build context for kernel agent chat
  const agentContext = useMemo(
    (): KernelAgentContext => ({
      issues: visibleIssues.map((i) => ({
        id: i.id,
        title: i.title,
        status: i.status,
        tags: i.tags,
        ready: i.ready,
      })),
      workcells: visibleWorkcells.map((w) => ({
        id: w.id,
        issueId: w.issueId,
        proofStatus: w.proofStatus ?? undefined,
        stage: w.progressStage,
      })),
      events: visibleEvents.slice(-20).map((e) => ({
        type: e.type,
        message: (e as { message?: string }).message,
        issueId: e.issueId ?? undefined,
        timestamp: e.timestamp ?? undefined,
      })),
      cockpit: {
        runMode: effectiveCockpit.runMode,
        isRunning: effectiveCockpit.isRunning,
        parallelism: effectiveCockpit.parallelism,
        speculateEnabled: effectiveCockpit.speculateEnabled,
        autoRetry: effectiveCockpit.autoRetry,
      },
    }),
    [visibleIssues, visibleWorkcells, visibleEvents, effectiveCockpit]
  );

  // Kernel agent capsule ID
  const KERNEL_AGENT_CAPSULE_ID = "kernel-agent-chat";

  // Build capsule data for the kernel agent
  const capsuleData = useMemo((): KernelAgentCapsuleData | null => {
    if (!chatState || !onSaveChatState) return null;
    return {
      chatState,
      context: agentContext,
      callbacks: {
        onRunOnce: onRunOnce ?? (() => {}),
        onRunWatch: onRunWatch ?? (() => {}),
        onStop: onStop ?? (() => {}),
        onRunIssue: onRunIssue ?? (() => {}),
        onRestartIssue: onRestartIssue ?? (() => {}),
        onCancelIssue,
      },
      onSaveChatState,
    };
  }, [
    chatState,
    agentContext,
    onRunOnce,
    onRunWatch,
    onStop,
    onRunIssue,
    onRestartIssue,
    onCancelIssue,
    onSaveChatState,
  ]);

  // Open kernel agent capsule
  const handleOpenKernelAgent = useCallback(() => {
    if (!capsuleData) return;

    // Count ready issues for subtitle
    const readyCount = agentContext.issues.filter(
      (i) => i.status === "ready" || i.status === "open" || !i.status
    ).length;
    const runningCount = agentContext.issues.filter((i) => i.status === "running").length;

    openCapsule({
      id: KERNEL_AGENT_CAPSULE_ID,
      kind: "kernel_agent",
      title: "Kernel Agent",
      subtitle: `${readyCount} ready, ${runningCount} running`,
      sourceData: capsuleData,
    });
  }, [capsuleData, agentContext, openCapsule]);

  // Update capsule data when context changes (if capsule is open)
  React.useEffect(() => {
    if (hasCapsule(KERNEL_AGENT_CAPSULE_ID) && capsuleData) {
      const readyCount = agentContext.issues.filter(
        (i) => i.status === "ready" || i.status === "open" || !i.status
      ).length;
      const runningCount = agentContext.issues.filter((i) => i.status === "running").length;

      updateCapsule(KERNEL_AGENT_CAPSULE_ID, {
        subtitle: `${readyCount} ready, ${runningCount} running`,
        sourceData: capsuleData,
      });
    }
  }, [capsuleData, agentContext, hasCapsule, updateCapsule]);

  // Listen for keyboard shortcut event (Cmd+Shift+A)
  React.useEffect(() => {
    const handler = () => handleOpenKernelAgent();
    window.addEventListener("open-kernel-agent", handler);
    return () => window.removeEventListener("open-kernel-agent", handler);
  }, [handleOpenKernelAgent]);

  // Render topology based on current lens
  const renderTopology = () => {
    switch (currentLens) {
      case "operations":
      case "monitor":
      default:
        return (
          <SwimlaneTopology
            issues={visibleIssues}
            workcells={visibleWorkcells}
            events={visibleEvents}
            lens={currentLens}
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
              issues={visibleIssues}
              workcells={visibleWorkcells}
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
          <ResourceTopology
            issues={issues}
            workcells={workcells}
            selectedWorkcellId={selectedWorkcellId}
            onSelectWorkcell={handleSelectWorkcell}
            onSelectIssue={handleSelectIssue}
          />
        );
    }
  };

  return (
    <div className={`mission-control ${className}`} data-lens={currentLens}>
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
            {/* Shared context */}
            <StatsWidget issues={visibleIssues} workcells={visibleWorkcells} />

            {/* Operations: Backlog-first */}
            {currentLens === "operations" && (
              <IssueListWidget
                issues={visibleIssues}
                selectedIssueId={selectedIssueId}
                onSelectIssue={(id) => handleSelectIssue(id)}
                onRunIssue={onRunIssue}
                defaultFilter="ready"
                className="ops-issue-list"
              />
            )}

            {/* Monitor/Graph/Project: Active-first */}
            {activeIssueIds.size > 0 && currentLens !== "resource" && (
              <RunningJobsWidget
                issues={activeIssuesForWidget}
                workcells={activeWorkcellsForWidget}
                events={visibleEvents}
                onSelectIssue={handleSelectIssue}
                onSelectWorkcell={(workcellId) => handleSelectWorkcell(workcellId)}
                onCancelIssue={onCancelIssue}
              />
            )}

            {/* Activity always */}
            <ActivitySparklineWidget events={visibleEvents} windowMinutes={15} />

            {/* Monitor: live events */}
            {currentLens === "monitor" && (
              <>
                <HsmTransitionsWidget events={visibleEvents} maxEvents={8} onSelectIssue={handleSelectIssue} />
                <EventStreamWidget events={visibleEvents} maxEvents={10} onSelectIssue={handleSelectIssue} />
              </>
            )}

            {/* Kernel Agent button - opens capsule in dock */}
            {capsuleData && (currentLens === "operations" || currentLens === "monitor") && (
              <button
                className="mission-control-agent-btn"
                onClick={handleOpenKernelAgent}
                title="Open Kernel Agent chat (⌘⇧A)"
              >
                <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
                  <path d="M8 1l5.5 3.18v6.36L8 13.72l-5.5-3.18V4.18L8 1z" />
                  <circle cx="8" cy="7.5" r="2" fill="var(--bg-primary)" />
                </svg>
                <span>Kernel Agent</span>
              </button>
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
        {inspectorOpen && (inspectorIssue || selectedWorkcell) && (
          <div className="mission-control-inspector">
            {inspectorContent ?? (
              <>
                {inspectorTab === "workcell" && selectedWorkcell ? (
                  <DefaultWorkcellInspector
                    workcell={selectedWorkcell}
                    issue={inspectorIssue}
                    onClose={() => handleSelectWorkcell(null)}
                  />
                ) : inspectorIssue ? (
                  <DefaultInspector
                    issue={inspectorIssue}
                    workcells={workcells.filter((w) => w.issueId === inspectorIssue.id)}
                    onClose={() => handleSelectIssue(null)}
                    onRunIssue={onRunIssue}
                  />
                ) : null}
              </>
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

// =============================================================================
// Default Workcell Inspector (fallback)
// =============================================================================

function DefaultWorkcellInspector({
  workcell,
  issue,
  onClose,
}: {
  workcell: KernelWorkcell;
  issue: BeadsIssue | null;
  onClose: () => void;
}) {
  const progress = typeof workcell.progress === "number" ? workcell.progress : 0;
  const progressStage = workcell.progressStage?.trim() || "unknown";

  return (
    <div className="inspector-panel">
      <div className="inspector-header">
        <h3 className="inspector-title">Workcell {workcell.id.slice(-8)}</h3>
        <button className="inspector-close" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div className="inspector-content">
        {issue && (
          <div className="inspector-section">
            <label className="inspector-label">Issue</label>
            <div className="inspector-description">
              <strong>{issue.title}</strong>
            </div>
          </div>
        )}

        <div className="inspector-section">
          <label className="inspector-label">Status</label>
          <span className={`inspector-status status-${workcell.proofStatus ?? "idle"}`}>
            {workcell.proofStatus ?? "idle"}
          </span>
        </div>

        <div className="inspector-section">
          <label className="inspector-label">Stage</label>
          <span className="inspector-toolchain">{progressStage}</span>
        </div>

        <div className="inspector-section">
          <label className="inspector-label">Progress</label>
          <div className="inspector-workcell-progress">
            <div
              className="inspector-workcell-progress-fill"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>

        {workcell.toolchain && (
          <div className="inspector-section">
            <label className="inspector-label">Toolchain</label>
            <span className="inspector-toolchain">{workcell.toolchain}</span>
          </div>
        )}

        {workcell.path && (
          <div className="inspector-section">
            <label className="inspector-label">Path</label>
            <code className="inspector-path">{workcell.path}</code>
          </div>
        )}

        {workcell.speculateTag && (
          <div className="inspector-section">
            <label className="inspector-label">Speculate</label>
            <span className="inspector-tag">{workcell.speculateTag}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default MissionControl;
