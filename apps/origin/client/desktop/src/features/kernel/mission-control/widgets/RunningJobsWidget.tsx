/**
 * RunningJobsWidget - Displays currently running jobs
 *
 * Shows:
 * - Active workcells grouped by issue
 * - Stage + elapsed time
 * - Progress when available (otherwise indeterminate)
 * - Quick actions (cancel)
 */

import React from "react";
import type { BeadsIssue, KernelWorkcell, KernelEvent } from "@/types";

// =============================================================================
// Types
// =============================================================================

interface RunningJobsWidgetProps {
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
  events?: KernelEvent[];
  onSelectIssue?: (issueId: string) => void;
  onSelectWorkcell?: (workcellId: string) => void;
  onCancelIssue?: (issueId: string) => void;
  className?: string;
  maxItems?: number;
}

interface RunningJob {
  issueId: string;
  issue: BeadsIssue | null;
  title: string;
  workcells: KernelWorkcell[];
  primaryWorkcell: KernelWorkcell | null;
  progress: number | null;
  stage: string;
  toolchain: string | null;
  createdAtMs: number | null;
  lastEventAtMs: number | null;
}

// =============================================================================
// Constants
// =============================================================================

const TOOLCHAIN_COLORS: Record<string, string> = {
  claude: "var(--toolchain-claude)",
  codex: "var(--toolchain-codex)",
  opencode: "var(--toolchain-opencode)",
  crush: "var(--toolchain-crush)",
  default: "var(--toolchain-default)",
};

// =============================================================================
// Helpers
// =============================================================================

function getToolchainColor(toolchain: string | null | undefined): string {
  if (!toolchain) return TOOLCHAIN_COLORS.default;
  return TOOLCHAIN_COLORS[toolchain.toLowerCase()] ?? TOOLCHAIN_COLORS.default;
}

function timestampMs(timestamp: KernelEvent["timestamp"]): number | null {
  if (!timestamp) return null;
  const t = new Date(timestamp).getTime();
  return Number.isFinite(t) ? t : null;
}

function isoMs(timestamp: string | null | undefined): number | null {
  if (!timestamp) return null;
  const t = new Date(timestamp).getTime();
  return Number.isFinite(t) ? t : null;
}

function normalizeStatus(status: string | null | undefined): string {
  return (status ?? "").trim().toLowerCase();
}

function formatAge(ms: number | null): string {
  if (ms === null) return "—";
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h`;
}

function truncateTitle(title: string, maxLength: number = 40): string {
  if (title.length <= maxLength) return title;
  return title.slice(0, maxLength - 1) + "…";
}

function formatStage(stage: string): string {
  const s = stage.trim();
  if (!s) return "running";
  if (s.length <= 14) return s;
  return s.slice(0, 13) + "…";
}

// =============================================================================
// Component
// =============================================================================

export function RunningJobsWidget({
  issues,
  workcells,
  events = [],
  onSelectIssue,
  onSelectWorkcell,
  onCancelIssue,
  className = "",
  maxItems = 6,
}: RunningJobsWidgetProps) {
  const issueById = React.useMemo(() => {
    const map = new Map<string, BeadsIssue>();
    for (const issue of issues) map.set(issue.id, issue);
    return map;
  }, [issues]);

  const lastEventByWorkcellId = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const event of events) {
      const wcId = event.workcellId ?? null;
      const t = timestampMs(event.timestamp);
      if (!wcId || t === null) continue;
      const prev = map.get(wcId);
      if (prev === undefined || t > prev) map.set(wcId, t);
    }
    return map;
  }, [events]);

  const jobs: RunningJob[] = React.useMemo(() => {
    const byIssue = new Map<string, KernelWorkcell[]>();
    for (const wc of workcells) {
      if (!byIssue.has(wc.issueId)) byIssue.set(wc.issueId, []);
      byIssue.get(wc.issueId)!.push(wc);
    }

    // Preserve issues that are active but haven't spawned a workcell yet.
    for (const issue of issues) {
      if (!byIssue.has(issue.id)) byIssue.set(issue.id, []);
    }

    const now = Date.now();
    const result: RunningJob[] = [];

    for (const [issueId, wcs] of byIssue.entries()) {
      const issue = issueById.get(issueId) ?? null;
      const primaryWorkcell = wcs[0] ?? null;

      const progressValues = wcs
        .map((w) => (typeof w.progress === "number" ? w.progress : 0))
        .filter((p) => p > 0.001);
      const progress =
        progressValues.length > 0
          ? progressValues.reduce((a, b) => a + b, 0) / progressValues.length
          : null;

      const issueStatus = normalizeStatus(issue?.status);
      const stage =
        primaryWorkcell?.progressStage?.trim() ||
        primaryWorkcell?.proofStatus?.trim() ||
        (issueStatus === "assigned" ? "queued" : issueStatus || "queued");

      const createdAtWorkcellMs = Math.min(
        ...wcs.map((w) => isoMs(w.created) ?? Number.POSITIVE_INFINITY)
      );
      const createdAtWorkcell = Number.isFinite(createdAtWorkcellMs) ? createdAtWorkcellMs : null;
      const createdAtIssue = isoMs(issue?.updated) ?? isoMs(issue?.created);
      const createdAt = createdAtWorkcell ?? createdAtIssue ?? null;

      let lastEventAt: number | null = null;
      for (const wc of wcs) {
        const t = lastEventByWorkcellId.get(wc.id);
        if (t !== undefined && (lastEventAt === null || t > lastEventAt)) {
          lastEventAt = t;
        }
      }

      const toolchain = primaryWorkcell?.toolchain ?? issue?.dkToolHint ?? null;

      result.push({
        issueId,
        issue,
        title: issue?.title ?? issueId,
        workcells: wcs,
        primaryWorkcell,
        progress,
        stage,
        toolchain,
        createdAtMs: createdAt === null ? null : now - createdAt,
        lastEventAtMs: lastEventAt === null ? null : now - lastEventAt,
      });
    }

    result.sort((a, b) => {
      const aAge = a.lastEventAtMs ?? a.createdAtMs ?? Number.POSITIVE_INFINITY;
      const bAge = b.lastEventAtMs ?? b.createdAtMs ?? Number.POSITIVE_INFINITY;
      return aAge - bAge;
    });

    return result;
  }, [issueById, workcells, lastEventByWorkcellId]);

  if (jobs.length === 0) {
    return null;
  }

  const visibleJobs = jobs.slice(0, maxItems);
  const hiddenCount = Math.max(0, jobs.length - visibleJobs.length);

  return (
    <div className={`widget running-jobs-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Active</span>
        <span className="widget-count">{jobs.length}</span>
      </div>
      <div className="widget-content running-jobs-list">
        {visibleJobs.map((job) => (
          <RunningJobItem
            key={`${job.issueId}-${job.primaryWorkcell?.id ?? "issue"}`}
            job={job}
            onSelect={() => {
              const wcId = job.primaryWorkcell?.id ?? null;
              if (wcId) {
                onSelectWorkcell?.(wcId);
              } else {
                onSelectIssue?.(job.issueId);
              }
            }}
            onCancel={() => onCancelIssue?.(job.issueId)}
          />
        ))}
        {hiddenCount > 0 && (
          <div className="running-jobs-more">+{hiddenCount} more</div>
        )}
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
  const progressPercent = job.progress === null ? null : Math.round(job.progress * 100);
  const stage = formatStage(job.stage);
  const ageLabel = job.lastEventAtMs !== null ? formatAge(job.lastEventAtMs) : formatAge(job.createdAtMs);
  const ageText = job.lastEventAtMs !== null ? `last ${ageLabel}` : `since ${ageLabel}`;
  const showIndeterminate = progressPercent === null && job.primaryWorkcell !== null;
  const fillWidth = progressPercent === null ? (showIndeterminate ? 35 : 0) : progressPercent;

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
        style={{ backgroundColor: toolchainColor, color: toolchainColor }}
      />

      {/* Info */}
      <div className="running-job-info">
        <div className="running-job-title" title={job.title}>
          {truncateTitle(job.title)}
        </div>
        <div className="running-job-meta">
          {job.toolchain && <span className="running-job-toolchain">{job.toolchain}</span>}
          <span className="running-job-stage">{stage}</span>
          {job.workcells.length > 1 && (
            <span className="running-job-workcell-count">×{job.workcells.length}</span>
          )}
        </div>
      </div>

      {/* Progress */}
      <div className="running-job-progress">
        <div className="running-job-progress-bar">
          <div
            className={`running-job-progress-fill ${showIndeterminate ? "indeterminate" : ""}`}
            style={{
              width: `${fillWidth}%`,
              backgroundColor: toolchainColor,
            }}
          />
        </div>
        <div className="running-job-progress-text">
          <span className="running-job-percent">{progressPercent === null ? "—" : `${progressPercent}%`}</span>
          <span className="running-job-eta">{ageText}</span>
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
