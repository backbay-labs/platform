/**
 * RunHero - Run details header with metrics
 */
import React from "react";
import { Badge } from "@/components/ui";
import type { RunInfo, ServerInfo } from "@/types";
import { getRunStatus, formatTimestamp, type RunStatusInfo } from "./RunSidebar";

interface GateHealth {
  tone: "ok" | "warn" | "pending";
  label: string;
  detail?: string;
}

interface RunHeroProps {
  run: RunInfo;
  artifactCount: number;
  exitCode: number | null | undefined;
  serverInfo: ServerInfo | null;
  gateHealth?: GateHealth | null;
}

export function RunHero({ run, artifactCount, exitCode, serverInfo, gateHealth }: RunHeroProps) {
  const status: RunStatusInfo = getRunStatus(exitCode);
  const lastUpdated = formatTimestamp(run.modifiedMs);
  const gate = gateHealth ?? {
    tone: "pending" as const,
    label: "—",
    detail: undefined,
  };

  return (
    <div className="run-hero">
      <div className="run-hero-top">
        <div>
          <div className="run-hero-kicker">Active run</div>
          <div className="run-hero-title">{run.id}</div>
          <div className="run-hero-path">{run.dir}</div>
        </div>
        <div className="run-hero-actions">
          <Badge status={status.status}>{status.label}</Badge>
          {serverInfo && (
            <a
              className="run-link"
              href={`${serverInfo.base_url}/artifacts/${run.id}/terminal.log`}
              target="_blank"
              rel="noreferrer"
            >
              Open Log
            </a>
          )}
        </div>
      </div>

      <div className="run-hero-metrics">
        <div className="run-metric">
          <div className="run-metric-label">Artifacts</div>
          <div className="run-metric-value">{artifactCount}</div>
        </div>
        <div className="run-metric">
          <div className="run-metric-label">Last updated</div>
          <div className="run-metric-value">{lastUpdated}</div>
        </div>
        <div className="run-metric">
          <div className="run-metric-label">Exit status</div>
          <div className="run-metric-value">{status.label}</div>
        </div>
        <div className="run-metric">
          <div className="run-metric-label">Gate health</div>
          <div className={`run-metric-value run-gate-health run-gate-health--${gate.tone}`}>
            {gate.label}
          </div>
          {gate.detail && <div className="run-metric-sub">{gate.detail}</div>}
        </div>
      </div>
    </div>
  );
}
