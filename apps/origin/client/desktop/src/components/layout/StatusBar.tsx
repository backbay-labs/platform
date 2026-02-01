import React from "react";
import type { ServerInfo, KernelSnapshot } from "@/types";
import { IntegrationsStatusIndicator } from "@/features/integrations";
import { SeasonPassIndicator } from "@/features/money-moments/SeasonPassPanel";
import { useDock } from "@/shell/dock";

interface StatusBarProps {
  /** Server connection info */
  serverInfo?: ServerInfo | null;
  /** Kernel snapshot for stats */
  kernelSnapshot?: KernelSnapshot | null;
  /** Kernel state */
  kernelState?: "idle" | "running" | "processing" | "error";
  /** Current generation number */
  generation?: number | null;
  /** Current fitness score */
  fitness?: number | null;
  /** System metrics */
  metrics?: {
    cpu?: number;
    memory?: number;
  };
}

export function StatusBar({
  serverInfo,
  kernelSnapshot,
  kernelState = "idle",
  generation,
  fitness,
  metrics,
}: StatusBarProps) {
  const { openCapsule } = useDock();
  const isConnected = serverInfo !== null;

  const handleOpenSeasonPass = () => {
    openCapsule({
      id: "season-pass",
      kind: "season_pass",
      title: "Season Pass",
      sourceData: { isPremium: false },
    });
  };
  const workcellCount = kernelSnapshot?.workcells?.length ?? 0;
  const activeWorkcells =
    kernelSnapshot?.workcells?.filter(
      (w) => w.proofStatus && !["passed", "failed"].includes(w.proofStatus)
    )?.length ?? 0;
  const issueCount = kernelSnapshot?.issues?.length ?? 0;
  const readyIssueCount =
    kernelSnapshot?.issues?.filter((issue) => issue.ready)?.length ?? 0;

  return (
    <footer className="status-bar">
      {/* Connection status */}
      <div className="status-bar-item">
        <span className={`status-bar-dot ${isConnected ? "" : "disconnected"}`} />
        <span>{isConnected ? "Server online" : "Server offline"}</span>
      </div>

      <span className="status-bar-separator" />

      {/* Kernel state */}
      <div className="status-bar-item">
        <span className={`status-bar-dot status-${kernelState}`} />
        <span>Kernel {kernelState}</span>
      </div>

      <span className="status-bar-separator" />

      {/* Workcell count */}
      {workcellCount > 0 && (
        <>
          <div className="status-bar-item">
            <span>
              Workcells {activeWorkcells}/{workcellCount}
            </span>
          </div>
          <span className="status-bar-separator" />
        </>
      )}

      {/* Issue count */}
      {issueCount > 0 && (
        <>
          <div className="status-bar-item">
            <span>
              Issues {readyIssueCount}/{issueCount} ready
            </span>
          </div>
          <span className="status-bar-separator" />
        </>
      )}

      {/* Generation */}
      {generation !== null && generation !== undefined && (
        <>
          <div className="status-bar-item font-mono">
            <span>gen:{generation}</span>
          </div>
          <span className="status-bar-separator" />
        </>
      )}

      {/* Fitness */}
      {fitness !== null && fitness !== undefined && (
        <>
          <div className="status-bar-item font-mono">
            <span>fit:{fitness.toFixed(2)}</span>
          </div>
          <span className="status-bar-separator" />
        </>
      )}

      {/* System metrics */}
      {metrics?.cpu !== undefined && (
        <div className="status-bar-item">
          <span>CPU: {metrics.cpu}%</span>
        </div>
      )}

      {/* Spacer to push right items */}
      <div style={{ flex: 1 }} />

      {/* Season Pass indicator */}
      <SeasonPassIndicator onClick={handleOpenSeasonPass} />

      <span className="status-bar-separator" />

      {/* Integrations status */}
      <IntegrationsStatusIndicator />

      <span className="status-bar-separator" />

      {/* Server URL (truncated) */}
      {serverInfo?.base_url && (
        <div className="status-bar-item" title={serverInfo.base_url}>
          <span>
            {(() => {
              try {
                return new URL(serverInfo.base_url).host;
              } catch {
                return serverInfo.base_url;
              }
            })()}
          </span>
        </div>
      )}
    </footer>
  );
}

export default StatusBar;
