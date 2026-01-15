/**
 * useCrossViewLinks - Cross-view navigation and data linking
 *
 * Provides:
 * - Issue → Run linking (find runs that processed an issue)
 * - Run → Issue linking (find issues processed by a run)
 * - Run → Terminal linking (open terminal for a run)
 * - Navigation actions for cross-view jumps
 */

import { useCallback, useMemo } from "react";
import { useProject } from "@/context/ProjectContext";
import { useKernel } from "@/context/KernelContext";
import type { RunInfo, RunDetails, BeadsIssue } from "@/types";

// =============================================================================
// Types
// =============================================================================

export interface RunWithDetails extends RunInfo {
  details?: RunDetails | null;
}

export interface LinkedRun {
  run: RunInfo;
  matchedIssueId: string;
}

export interface LinkedIssue {
  issue: BeadsIssue;
  runId: string;
}

export interface CrossViewLinkHandlers {
  /** Navigate to runs view with issue filter */
  onViewIssueRuns?: (issueId: string) => void;
  /** Navigate to kernel view and select issue */
  onViewRunIssue?: (issueId: string) => void;
  /** Open terminal for a run */
  onOpenRunTerminal?: (runId: string) => void;
  /** Navigate to runs view and select run */
  onViewRun?: (runId: string) => void;
}

// =============================================================================
// Run Details Cache
// =============================================================================

// Simple in-memory cache for run details
const runDetailsCache = new Map<string, RunDetails>();

export function getCachedRunDetails(runId: string): RunDetails | null {
  return runDetailsCache.get(runId) ?? null;
}

export function setCachedRunDetails(runId: string, details: RunDetails): void {
  runDetailsCache.set(runId, details);
  // Limit cache size
  if (runDetailsCache.size > 100) {
    const firstKey = runDetailsCache.keys().next().value;
    if (firstKey) runDetailsCache.delete(firstKey);
  }
}

// =============================================================================
// Hooks
// =============================================================================

/**
 * Get runs that processed a specific issue
 */
export function useRunsForIssue(issueId: string | null): RunInfo[] {
  const { runs } = useProject();

  return useMemo(() => {
    if (!issueId) return [];

    // Filter runs where we have cached details showing they processed this issue
    return runs.filter((run) => {
      const details = getCachedRunDetails(run.id);
      return details?.issuesProcessed?.includes(issueId) ?? false;
    });
  }, [runs, issueId]);
}

/**
 * Get issues processed by a specific run
 */
export function useIssuesForRun(runId: string | null): BeadsIssue[] {
  const { issues } = useKernel();

  return useMemo(() => {
    if (!runId) return [];

    const details = getCachedRunDetails(runId);
    if (!details?.issuesProcessed) return [];

    const processedIds = new Set(details.issuesProcessed);
    return issues.filter((issue) => processedIds.has(issue.id));
  }, [issues, runId]);
}

/**
 * Main hook for cross-view navigation
 */
export function useCrossViewLinks(handlers: CrossViewLinkHandlers = {}) {
  const { runs } = useProject();
  const { issues, selectIssue } = useKernel();

  // Find runs for an issue
  const getRunsForIssue = useCallback(
    (issueId: string): RunInfo[] => {
      return runs.filter((run) => {
        const details = getCachedRunDetails(run.id);
        return details?.issuesProcessed?.includes(issueId) ?? false;
      });
    },
    [runs]
  );

  // Find issues for a run
  const getIssuesForRun = useCallback(
    (runId: string): BeadsIssue[] => {
      const details = getCachedRunDetails(runId);
      if (!details?.issuesProcessed) return [];

      const processedIds = new Set(details.issuesProcessed);
      return issues.filter((issue) => processedIds.has(issue.id));
    },
    [issues]
  );

  // Navigate to runs for an issue
  const viewIssueRuns = useCallback(
    (issueId: string) => {
      handlers.onViewIssueRuns?.(issueId);
    },
    [handlers]
  );

  // Navigate to issue from run
  const viewRunIssue = useCallback(
    (issueId: string) => {
      selectIssue(issueId);
      handlers.onViewRunIssue?.(issueId);
    },
    [selectIssue, handlers]
  );

  // Open terminal for run
  const openRunTerminal = useCallback(
    (runId: string) => {
      handlers.onOpenRunTerminal?.(runId);
    },
    [handlers]
  );

  // Navigate to run
  const viewRun = useCallback(
    (runId: string) => {
      handlers.onViewRun?.(runId);
    },
    [handlers]
  );

  return {
    getRunsForIssue,
    getIssuesForRun,
    viewIssueRuns,
    viewRunIssue,
    openRunTerminal,
    viewRun,
  };
}

/**
 * Chip component data for displaying linked runs count
 */
export function useIssueRunsCount(issueId: string | null): number {
  const runs = useRunsForIssue(issueId);
  return runs.length;
}

/**
 * Chip component data for displaying linked issues count
 */
export function useRunIssuesCount(runId: string | null): number {
  const issues = useIssuesForRun(runId);
  return issues.length;
}
