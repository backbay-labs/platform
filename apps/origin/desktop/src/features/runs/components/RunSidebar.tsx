/**
 * RunSidebar - Run history list with status badges
 */
import React from "react";
import { Badge } from "@/components/ui";
import type { RunInfo } from "@/types";

export type RunStatus = "ready" | "running" | "success" | "failed";

export interface RunStatusInfo {
  label: string;
  status: RunStatus;
}

export function getRunStatus(exitCode: number | null | undefined): RunStatusInfo {
  if (exitCode === null) return { label: "Running", status: "running" };
  if (exitCode === 0) return { label: "Success", status: "success" };
  if (typeof exitCode === "number") return { label: `Exit ${exitCode}`, status: "failed" };
  return { label: "Idle", status: "ready" };
}

export function formatTimestamp(ms: number | null | undefined): string {
  if (ms == null) return "—";
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return "—";
  }
}

interface RunSidebarProps {
  runs: RunInfo[];
  activeRunId: string | null;
  projectRoot: string | null;
  exitCodes: Record<string, number | null | undefined>;
  onSelectRun: (runId: string) => void;
}

export function RunSidebar({
  runs,
  activeRunId,
  projectRoot,
  exitCodes,
  onSelectRun,
}: RunSidebarProps) {
  const runDirHint = projectRoot ? `${projectRoot}/.cyntra/runs` : "—";

  return (
    <aside className="runs-sidebar">
      <div>
        <div className="runs-kicker">Runbook</div>
        <div className="runs-sidebar-title">Run History</div>
        <div className="runs-sidebar-meta">
          {projectRoot ?? "No project selected"}
        </div>
      </div>

      <div className="runs-list" role="listbox" aria-label="Run history">
        {!projectRoot && (
          <div className="runs-list-empty">Select a project first.</div>
        )}
        {projectRoot && runs.length === 0 && (
          <div className="runs-list-empty">
            No runs yet. Output is expected under <code>.cyntra/runs/</code>.
          </div>
        )}
        {runs.map((run) => {
          const status = getRunStatus(exitCodes[run.id]);
          return (
            <button
              key={run.id}
              type="button"
              role="option"
              className="runs-list-item"
              data-active={run.id === activeRunId}
              aria-selected={run.id === activeRunId}
              onClick={() => onSelectRun(run.id)}
            >
              <div className="runs-item-title">{run.id}</div>
              <div className="runs-item-meta">{status.label}</div>
              <div className="runs-item-meta">{formatTimestamp(run.modifiedMs)}</div>
              <Badge status={status.status}>{status.label}</Badge>
            </button>
          );
        })}
      </div>

      <div className="runs-sidebar-footer">
        <div className="runs-footer-title">Run Directory</div>
        <div className="runs-footer-value">{runDirHint}</div>
      </div>
    </aside>
  );
}
