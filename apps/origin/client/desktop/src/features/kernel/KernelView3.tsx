/**
 * KernelView3 - Mission Control Integration
 *
 * Uses the new Mission Control system for kernel visualization.
 * Wraps MissionControl with kernel context and actions.
 * Integrates with session system for persistent state.
 */

import React, { useCallback, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useKernel } from "@/context/KernelContext";
import { useActiveProject } from "@/context/ProjectContext";
import { useKernelSession } from "@/hooks/useKernelSession";
import { MissionControl } from "./mission-control";
import type { LensId, CockpitState } from "./mission-control/types";

// Import styles
import "@/styles/mission-control.css";

/**
 * Kernel Mission Control View
 */
export function KernelView3() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const activeProject = useActiveProject();

  // Session management - handles auto-creation and persistence
  const {
    sessionData,
    updateFilters,
    updateCockpit,
    setLens,
    setSelection,
    recordRunStart,
    recordRunComplete,
    updateChat,
  } = useKernelSession(sessionId);

  const {
    snapshot,
    issues,
    selectedIssueId,
    workcells,
    visibleEvents,
    kernelState,
    selectIssue,
    runOnce,
    runWatch,
    stop,
    runIssueOnce,
    restartIssue,
  } = useKernel();

  // Check if kernel is running
  const isKernelRunning = kernelState === "running";

  // Handle issue selection - persist to session
  const handleSelectIssue = useCallback(
    (issueId: string | null) => {
      selectIssue(issueId);
      setSelection(issueId, null);
    },
    [selectIssue, setSelection]
  );

  // Handle run once - track in session
  const handleRunOnce = useCallback(() => {
    const runId = `run_${Date.now()}`;
    const readyIssues = issues.filter(
      (i) => i.status === "ready" || i.status === "open" || !i.status
    );
    recordRunStart(runId, readyIssues.length, readyIssues.map((i) => i.id));
    runOnce();
  }, [runOnce, issues, recordRunStart]);

  // Handle watch mode
  const handleRunWatch = useCallback(() => {
    const runId = `watch_${Date.now()}`;
    recordRunStart(runId, 0); // Watch mode processes continuously
    runWatch();
  }, [runWatch, recordRunStart]);

  // Handle stop
  const handleStop = useCallback(() => {
    stop();
  }, [stop]);

  // Handle run specific issue
  const handleRunIssue = useCallback(
    (issueId: string) => {
      runIssueOnce(issueId);
    },
    [runIssueOnce]
  );

  // Handle cancel issue (restart sets it back to ready)
  const handleCancelIssue = useCallback(
    (issueId: string) => {
      const issue = issues.find((i) => i.id === issueId);
      if (issue) {
        restartIssue(issue);
      }
    },
    [issues, restartIssue]
  );

  // Handle restart issue (for chat agent)
  const handleRestartIssue = useCallback(
    (issueId: string) => {
      const issue = issues.find((i) => i.id === issueId);
      if (issue) {
        restartIssue(issue);
      }
    },
    [issues, restartIssue]
  );

  // Handle lens change - persist to session
  const handleLensChange = useCallback(
    (lens: LensId) => {
      setLens(lens);
    },
    [setLens]
  );

  // Handle cockpit change - persist to session
  const handleCockpitChange = useCallback(
    (cockpit: Partial<CockpitState>) => {
      // Only persist the session-relevant fields
      if (cockpit.parallelism !== undefined) {
        updateCockpit({ parallelism: cockpit.parallelism });
      }
      if (cockpit.speculateEnabled !== undefined) {
        updateCockpit({ speculateEnabled: cockpit.speculateEnabled });
      }
      if (cockpit.autoRetry !== undefined) {
        updateCockpit({ autoRetry: cockpit.autoRetry });
      }
    },
    [updateCockpit]
  );

  // Handle filter change - persist to session
  const handleFilterChange = useCallback(
    (filter: string | null) => {
      updateFilters({ focusFilter: filter });
    },
    [updateFilters]
  );

  // Disabled state
  const disabled = !activeProject;

  return (
    <MissionControl
      snapshot={snapshot}
      issues={issues}
      workcells={workcells}
      events={visibleEvents}
      selectedIssueId={sessionData.selectedIssueId ?? selectedIssueId}
      onSelectIssue={handleSelectIssue}
      onRunOnce={handleRunOnce}
      onRunWatch={handleRunWatch}
      onStop={handleStop}
      onRunIssue={handleRunIssue}
      onCancelIssue={handleCancelIssue}
      isKernelRunning={isKernelRunning}
      disabled={disabled}
      // Session-persisted state
      initialLens={sessionData.currentLens}
      initialCockpit={sessionData.cockpit}
      onLensChange={handleLensChange}
      onCockpitChange={handleCockpitChange}
      onFilterChange={handleFilterChange}
      // Agent chat
      chatState={sessionData.chat}
      onSaveChatState={updateChat}
      onRestartIssue={handleRestartIssue}
    />
  );
}

export default KernelView3;
