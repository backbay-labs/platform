/**
 * RunIdentity - Section 1 of RunDetailsPanel
 *
 * Displays run identity and status information:
 * - Command name (large heading)
 * - Status badge (Running/Stopped)
 * - Mode (wasm/local/microvm)
 * - Run ID (truncated)
 * - Uptime
 */

import { useMemo } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { ShellRunStatus } from "@/services/aegisService";

export interface RunIdentityProps {
  run: ShellRunStatus;
}

function formatUptime(startedAt: string, endedAt: string | null): string {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : Date.now();
  const diffMs = end - start;

  const seconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

function truncateId(id: string, length = 8): string {
  if (id.length <= length) return id;
  return `${id.slice(0, length)}...`;
}

export function RunIdentity({ run }: RunIdentityProps) {
  const commandName = useMemo(() => {
    return run.command.split("/").pop()?.split(" ")[0] || run.command;
  }, [run.command]);

  const uptime = useMemo(() => {
    return formatUptime(run.startedAt, run.endedAt);
  }, [run.startedAt, run.endedAt]);

  return (
    <>
      <div className="run-details__section-header">
        <span className="run-details__section-icon">
          <SigilIcon name="prompt" size={12} />
        </span>
        <h4 className="run-details__section-title">Identity</h4>
      </div>

      <div className="run-details__section-content">
        {/* Command name */}
        <div className="run-identity__command">{commandName}</div>

        {/* Status badge */}
        <div className="run-identity__status-row">
          <span className={`run-identity__status ${run.running ? "running" : "stopped"}`}>
            <span className="run-identity__status-dot" />
            {run.running ? "Running" : "Stopped"}
          </span>
        </div>

        {/* Info rows */}
        <div className="run-identity__info">
          <div className="run-identity__row">
            <span className="run-identity__label">Mode</span>
            <span className="run-identity__value run-identity__mode">{run.mode}</span>
          </div>
          <div className="run-identity__row">
            <span className="run-identity__label">Run ID</span>
            <span className="run-identity__value run-identity__id">{truncateId(run.runId)}</span>
          </div>
          <div className="run-identity__row">
            <span className="run-identity__label">Uptime</span>
            <span className="run-identity__value">{uptime}</span>
          </div>
          {run.exitCode !== null && (
            <div className="run-identity__row">
              <span className="run-identity__label">Exit Code</span>
              <span
                className={`run-identity__value ${run.exitCode === 0 ? "run-identity__exit--success" : "run-identity__exit--error"}`}
              >
                {run.exitCode}
              </span>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .run-identity__command {
          font-size: var(--text-lg);
          font-weight: var(--font-semibold);
          color: var(--text-primary);
          margin-bottom: var(--space-3);
          word-break: break-word;
        }

        .run-identity__status-row {
          margin-bottom: var(--space-3);
        }

        .run-identity__status {
          display: inline-flex;
          align-items: center;
          gap: var(--space-2);
          font-size: var(--text-xs);
          font-family: var(--font-mono);
          padding: var(--space-1) var(--space-2);
          border-radius: var(--radius-full);
          font-weight: var(--font-medium);
        }

        .run-identity__status.running {
          background: oklch(72% 0.16 145 / 0.15);
          color: var(--signal-success);
          border: 1px solid oklch(72% 0.16 145 / 0.3);
        }

        .run-identity__status.stopped {
          background: oklch(40% 0 0 / 0.2);
          color: var(--text-tertiary);
          border: 1px solid oklch(40% 0 0 / 0.4);
        }

        .run-identity__status-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: currentColor;
        }

        .run-identity__status.running .run-identity__status-dot {
          animation: pulse 2s ease-in-out infinite;
        }

        .run-identity__info {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }

        .run-identity__row {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .run-identity__label {
          font-size: var(--text-xs);
          color: var(--text-tertiary);
        }

        .run-identity__value {
          font-size: var(--text-xs);
          font-family: var(--font-mono);
          color: var(--text-primary);
        }

        .run-identity__mode {
          padding: 2px var(--space-2);
          background: oklch(65% 0.16 220 / 0.15);
          color: var(--aegis-shield, oklch(65% 0.16 220));
          border-radius: var(--radius-sm);
        }

        .run-identity__id {
          color: var(--text-secondary);
        }

        .run-identity__exit--success {
          color: var(--signal-success);
        }

        .run-identity__exit--error {
          color: var(--signal-error);
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </>
  );
}

export default RunIdentity;
