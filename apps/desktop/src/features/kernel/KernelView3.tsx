/**
 * KernelView3 - Mission Control Integration
 *
 * Uses the new Mission Control system for kernel visualization.
 * Wraps MissionControl with kernel context and actions.
 */

import React, { useCallback, useMemo } from "react";
import { useKernel } from "@/context/KernelContext";
import { useActiveProject } from "@/context/ProjectContext";
import { MissionControl } from "./mission-control";
import type { BeadsIssue } from "@/types";

// Import styles
import "@/styles/mission-control.css";

/**
 * Kernel Mission Control View
 */
export function KernelView3() {
  const activeProject = useActiveProject();

  const {
    snapshot,
    issues,
    selectedIssueId,
    selectedIssue,
    workcells,
    visibleEvents,
    kernelState,
    selectIssue,
    runOnce,
    runWatch,
    stop,
    runIssueOnce,
    restartIssue,
    refresh,
  } = useKernel();

  // Check if kernel is running
  const isKernelRunning = kernelState === "running" || kernelState === "watching";

  // Handle issue selection
  const handleSelectIssue = useCallback(
    (issueId: string | null) => {
      selectIssue(issueId);
    },
    [selectIssue]
  );

  // Handle run once
  const handleRunOnce = useCallback(() => {
    runOnce();
  }, [runOnce]);

  // Handle watch mode
  const handleRunWatch = useCallback(() => {
    runWatch();
  }, [runWatch]);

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

  // Disabled state
  const disabled = !activeProject;

  return (
    <MissionControl
      snapshot={snapshot}
      issues={issues}
      workcells={workcells}
      events={visibleEvents}
      selectedIssueId={selectedIssueId}
      onSelectIssue={handleSelectIssue}
      onRunOnce={handleRunOnce}
      onRunWatch={handleRunWatch}
      onStop={handleStop}
      onRunIssue={handleRunIssue}
      onCancelIssue={handleCancelIssue}
      isKernelRunning={isKernelRunning}
      disabled={disabled}
    />
  );
}

export default KernelView3;
