/**
 * RunningJobsWidget - Displays currently running jobs
 *
 * Shows:
 * - Active issue/workcell pairs
 * - Progress indicators
 * - ETA estimates
 * - Quick actions (cancel, view)
 */

import React from "react";
import type { BeadsIssue, KernelWorkcell } from "@/types";

// =============================================================================
// Types
// =============================================================================

interface RunningJobsWidgetProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  onSelectIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => void;
  className?: string;
}

interface RunningJob {
  issue: BeadsIssue;
  workcell: KernelWorkcell | null;
  progress: number;
  toolchain: string | null;
}

// =============================================================================
// Constants
// =============================================================================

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

function getToolchainColor(toolchain: string | null | undefined): string {
  if (!toolchain) return TOOLCHAIN_COLORS.default;
  return TOOLCHAIN_COLORS[toolchain.toLowerCase()] ?? TOOLCHAIN_COLORS.default;
}

function formatEta(progress: number): string {
  if (progress <= 0) return "calculating...";
  if (progress >= 1) return "finishing...";

  // Simple estimate based on progress
  const remainingRatio = (1 - progress) / progress;
  const seconds = Math.round(remainingRatio * 60); // Assume 1 minute average

  if (seconds < 60) return `~${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return `~${minutes}m`;
}

function truncateTitle(title: string, maxLength: number = 40): string {
  if (title.length <= maxLength) return title;
  return title.slice(0, maxLength - 1) + "…";
}

// =============================================================================
// Component
// =============================================================================

export function RunningJobsWidget({
  issues,
  workcells,
  onSelectIssue,
  onCancelIssue,
  className = "",
}: RunningJobsWidgetProps) {
  // Build running jobs list
  const runningJobs: RunningJob[] = issues.map((issue) => {
    const workcell = workcells.find((w) => w.issueId === issue.id) ?? null;
    return {
      issue,
      workcell,
      progress: workcell?.progress ?? 0,
      toolchain: workcell?.toolchain ?? issue.dkToolHint ?? null,
    };
  });

  if (runningJobs.length === 0) {
    return null;
  }

  return (
    <div className={`widget running-jobs-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Running ({runningJobs.length})</span>
      </div>
      <div className="widget-content running-jobs-list">
        {runningJobs.map((job) => (
          <RunningJobItem
            key={job.issue.id}
            job={job}
            onSelect={() => onSelectIssue?.(job.issue.id)}
            onCancel={() => onCancelIssue?.(job.issue.id)}
          />
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// Job Item
// =============================================================================

interface RunningJobItemProps {
  job: RunningJob;
  onSelect?: () => void;
  onCancel?: () => void;
}

function RunningJobItem({ job, onSelect, onCancel }: RunningJobItemProps) {
  const toolchainColor = getToolchainColor(job.toolchain);
  const progressPercent = Math.round(job.progress * 100);

  return (
    <div
      className="running-job-item"
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onSelect?.()}
    >
      {/* Status indicator */}
      <div
        className="running-job-indicator"
        style={{ backgroundColor: toolchainColor }}
      />

      {/* Info */}
      <div className="running-job-info">
        <div className="running-job-title" title={job.issue.title}>
          {truncateTitle(job.issue.title)}
        </div>
        <div className="running-job-meta">
          {job.toolchain && <span className="running-job-toolchain">{job.toolchain}</span>}
          {job.workcell && (
            <span className="running-job-workcell">{job.workcell.id.slice(0, 8)}</span>
          )}
        </div>
      </div>

      {/* Progress */}
      <div className="running-job-progress">
        <div className="running-job-progress-bar">
          <div
            className="running-job-progress-fill"
            style={{
              width: `${progressPercent}%`,
              backgroundColor: toolchainColor,
            }}
          />
        </div>
        <div className="running-job-progress-text">
          <span className="running-job-percent">{progressPercent}%</span>
          <span className="running-job-eta">{formatEta(job.progress)}</span>
        </div>
      </div>

      {/* Cancel button */}
      {onCancel && (
        <button
          className="running-job-cancel"
          onClick={(e) => {
            e.stopPropagation();
            onCancel();
          }}
          title="Cancel"
        >
          ×
        </button>
      )}
    </div>
  );
}

export default RunningJobsWidget;
