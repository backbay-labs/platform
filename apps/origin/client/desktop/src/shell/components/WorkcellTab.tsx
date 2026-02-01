/**
 * WorkcellTab - Compact workcell indicator for ModeRail
 *
 * Shows workcell status with agent avatar, ID, and progress bar.
 * Hover reveals quick actions tooltip.
 */
import React, { useState, useRef, useCallback } from "react";
import type { WorkcellInfo } from "@/types";
import { WorkcellTabTooltip } from "./WorkcellTabTooltip";

export interface WorkcellTabProps {
  workcell: WorkcellInfo;
  onClick: () => void;
  onOpenTerminal?: () => void;
  onCancel?: () => void;
  onHover?: (hovered: boolean) => void;
}

// Agent type from toolchain string
function getAgentType(toolchain: string | null | undefined): string {
  if (!toolchain) return "unknown";
  const tc = toolchain.toLowerCase();
  if (tc.includes("claude")) return "claude";
  if (tc.includes("codex")) return "codex";
  if (tc.includes("opencode")) return "opencode";
  if (tc.includes("crush")) return "crush";
  return "unknown";
}

// Agent display info
const AGENT_META: Record<string, { code: string; hue: number }> = {
  claude: { code: "CL", hue: 25 },
  codex: { code: "CX", hue: 145 },
  opencode: { code: "OC", hue: 220 },
  crush: { code: "CR", hue: 300 },
  unknown: { code: "??", hue: 0 },
};

export function WorkcellTab({
  workcell,
  onClick,
  onOpenTerminal,
  onCancel,
  onHover,
}: WorkcellTabProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const tabRef = useRef<HTMLButtonElement>(null);
  const hoverTimeoutRef = useRef<number | null>(null);

  const isRunning = workcell.state === "running";
  const isComplete = workcell.state === "complete" || workcell.state === "done";
  const isFailed = workcell.state === "failed" || workcell.state === "error";
  const isIdle = workcell.state === "idle";

  const agentType = getAgentType(workcell.toolchain);
  const agentMeta = AGENT_META[agentType] || AGENT_META.unknown;

  // Progress estimation
  const progress = workcell.progress ?? (isComplete ? 100 : isRunning ? 65 : isFailed ? 100 : 0);

  // Shorten workcell ID for display
  const shortId = workcell.id.length > 8 ? workcell.id.slice(-6) : workcell.id;

  const handleMouseEnter = useCallback(() => {
    // Delay tooltip show slightly
    hoverTimeoutRef.current = window.setTimeout(() => {
      setShowTooltip(true);
      onHover?.(true);
    }, 200);
  }, [onHover]);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setShowTooltip(false);
    onHover?.(false);
  }, [onHover]);

  const stateClass = isRunning
    ? "workcell-tab--running"
    : isComplete
      ? "workcell-tab--complete"
      : isFailed
        ? "workcell-tab--failed"
        : "workcell-tab--idle";

  return (
    <div className="workcell-tab-wrapper">
      <button
        ref={tabRef}
        type="button"
        className={`workcell-tab ${stateClass}`}
        onClick={onClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        aria-label={`Workcell ${workcell.id}, ${workcell.state}`}
        style={{
          "--agent-hue": agentMeta.hue,
        } as React.CSSProperties}
      >
        {/* Agent avatar */}
        <div className={`workcell-tab__avatar workcell-tab__avatar--${agentType}`}>
          {agentMeta.code}
        </div>

        {/* Workcell ID */}
        <span className="workcell-tab__id">{shortId}</span>

        {/* Progress bar */}
        {!isIdle && (
          <div className="workcell-tab__progress">
            <div
              className={`workcell-tab__progress-fill workcell-tab__progress-fill--${workcell.state}`}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* State indicator dot */}
        <div className={`workcell-tab__state-dot workcell-tab__state-dot--${workcell.state}`} />
      </button>

      {/* Quick actions tooltip */}
      {showTooltip && tabRef.current && (
        <WorkcellTabTooltip
          workcell={workcell}
          anchorRef={tabRef}
          onViewDetails={onClick}
          onOpenTerminal={onOpenTerminal}
          onCancel={onCancel}
          onClose={() => setShowTooltip(false)}
        />
      )}
    </div>
  );
}

export default WorkcellTab;
