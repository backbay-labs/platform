/**
 * WorkcellSeeAllModal - Full workcell grid modal
 *
 * Shows all workcells when "See All" is clicked in the ModeRail.
 */
import React, { useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import type { WorkcellInfo } from "@/types";

export interface WorkcellSeeAllModalProps {
  isOpen: boolean;
  onClose: () => void;
  workcells: WorkcellInfo[];
  onSelectWorkcell: (workcellId: string) => void;
  onOpenTerminal?: (workcellId: string) => void;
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

const AGENT_META: Record<string, { code: string; name: string; hue: number }> = {
  claude: { code: "CL", name: "Claude", hue: 25 },
  codex: { code: "CX", name: "Codex", hue: 145 },
  opencode: { code: "OC", name: "OpenCode", hue: 220 },
  crush: { code: "CR", name: "Crush", hue: 300 },
  unknown: { code: "??", name: "Unknown", hue: 0 },
};

export function WorkcellSeeAllModal({
  isOpen,
  onClose,
  workcells,
  onSelectWorkcell,
  onOpenTerminal,
}: WorkcellSeeAllModalProps) {
  // Close on escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Close on backdrop click
  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) {
        onClose();
      }
    },
    [onClose]
  );

  if (!isOpen) return null;

  // Group workcells by state
  const running = workcells.filter((w) => w.state === "running");
  const completed = workcells.filter((w) => w.state === "complete" || w.state === "done");
  const failed = workcells.filter((w) => w.state === "failed" || w.state === "error");
  const idle = workcells.filter((w) => w.state === "idle");

  return createPortal(
    <div className="workcell-modal-backdrop" onClick={handleBackdropClick}>
      <div className="workcell-modal">
        <div className="workcell-modal__header">
          <h2 className="workcell-modal__title">All Workcells</h2>
          <span className="workcell-modal__count">{workcells.length} total</span>
          <button
            type="button"
            className="workcell-modal__close"
            onClick={onClose}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <div className="workcell-modal__content">
          {/* Running section */}
          {running.length > 0 && (
            <WorkcellSection
              title="Running"
              workcells={running}
              onSelect={onSelectWorkcell}
              onOpenTerminal={onOpenTerminal}
            />
          )}

          {/* Failed section */}
          {failed.length > 0 && (
            <WorkcellSection
              title="Failed"
              workcells={failed}
              onSelect={onSelectWorkcell}
              onOpenTerminal={onOpenTerminal}
            />
          )}

          {/* Completed section */}
          {completed.length > 0 && (
            <WorkcellSection
              title="Completed"
              workcells={completed}
              onSelect={onSelectWorkcell}
              onOpenTerminal={onOpenTerminal}
            />
          )}

          {/* Idle section */}
          {idle.length > 0 && (
            <WorkcellSection
              title="Idle"
              workcells={idle}
              onSelect={onSelectWorkcell}
              onOpenTerminal={onOpenTerminal}
            />
          )}

          {workcells.length === 0 && (
            <div className="workcell-modal__empty">
              No workcells active
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

interface WorkcellSectionProps {
  title: string;
  workcells: WorkcellInfo[];
  onSelect: (id: string) => void;
  onOpenTerminal?: (id: string) => void;
}

function WorkcellSection({ title, workcells, onSelect, onOpenTerminal }: WorkcellSectionProps) {
  return (
    <div className="workcell-modal__section">
      <h3 className="workcell-modal__section-title">
        {title}
        <span className="workcell-modal__section-count">{workcells.length}</span>
      </h3>
      <div className="workcell-modal__grid">
        {workcells.map((workcell) => (
          <WorkcellCard
            key={workcell.id}
            workcell={workcell}
            onSelect={() => onSelect(workcell.id)}
            onOpenTerminal={onOpenTerminal ? () => onOpenTerminal(workcell.id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}

interface WorkcellCardProps {
  workcell: WorkcellInfo;
  onSelect: () => void;
  onOpenTerminal?: () => void;
}

function WorkcellCard({ workcell, onSelect, onOpenTerminal }: WorkcellCardProps) {
  const agentType = getAgentType(workcell.toolchain);
  const agentMeta = AGENT_META[agentType];
  const isRunning = workcell.state === "running";
  const isComplete = workcell.state === "complete" || workcell.state === "done";
  const isFailed = workcell.state === "failed" || workcell.state === "error";

  const progress = workcell.progress ?? (isComplete ? 100 : isRunning ? 65 : isFailed ? 100 : 0);

  return (
    <div
      className={`workcell-card workcell-card--${workcell.state}`}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      style={{ "--agent-hue": agentMeta.hue } as React.CSSProperties}
    >
      <div className="workcell-card__header">
        <div className={`workcell-card__avatar workcell-card__avatar--${agentType}`}>
          {agentMeta.code}
        </div>
        <div className="workcell-card__info">
          <span className="workcell-card__id">{workcell.id}</span>
          {workcell.issueId && (
            <span className="workcell-card__issue">#{workcell.issueId}</span>
          )}
        </div>
      </div>

      {!workcell.state.includes("idle") && (
        <div className="workcell-card__progress">
          <div
            className={`workcell-card__progress-fill workcell-card__progress-fill--${workcell.state}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      <div className="workcell-card__footer">
        <span className={`workcell-card__state workcell-card__state--${workcell.state}`}>
          {workcell.state}
        </span>
        {onOpenTerminal && (
          <button
            type="button"
            className="workcell-card__action"
            onClick={(e) => {
              e.stopPropagation();
              onOpenTerminal();
            }}
          >
            Terminal
          </button>
        )}
      </div>
    </div>
  );
}

export default WorkcellSeeAllModal;
