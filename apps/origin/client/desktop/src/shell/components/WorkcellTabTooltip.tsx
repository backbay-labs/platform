/**
 * WorkcellTabTooltip - Quick actions popover for workcell tab hover
 *
 * Shows workcell details and action buttons on hover.
 */
import React, { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { WorkcellInfo } from "@/types";

export interface WorkcellTabTooltipProps {
  workcell: WorkcellInfo;
  anchorRef: RefObject<HTMLElement | null>;
  onViewDetails: () => void;
  onOpenTerminal?: () => void;
  onCancel?: () => void;
  onClose: () => void;
}

export function WorkcellTabTooltip({
  workcell,
  anchorRef,
  onViewDetails,
  onOpenTerminal,
  onCancel,
  onClose,
}: WorkcellTabTooltipProps) {
  const [position, setPosition] = useState({ top: 0, left: 0 });

  // Position tooltip to the right of the anchor
  useEffect(() => {
    if (!anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    setPosition({
      top: rect.top + rect.height / 2,
      left: rect.right + 8,
    });
  }, [anchorRef]);

  const isRunning = workcell.state === "running";
  const isComplete = workcell.state === "complete" || workcell.state === "done";
  const isFailed = workcell.state === "failed" || workcell.state === "error";

  const statusLabel = isRunning
    ? "Running"
    : isComplete
      ? "Complete"
      : isFailed
        ? "Failed"
        : "Idle";

  const statusClass = isRunning
    ? "running"
    : isComplete
      ? "complete"
      : isFailed
        ? "failed"
        : "idle";

  return createPortal(
    <div
      className="workcell-tab-tooltip"
      style={{
        position: "fixed",
        top: position.top,
        left: position.left,
        transform: "translateY(-50%)",
        zIndex: 9999,
      }}
      onMouseLeave={onClose}
    >
      <div className="workcell-tab-tooltip__glass">
        {/* Header */}
        <div className="workcell-tab-tooltip__header">
          <span className="workcell-tab-tooltip__id">{workcell.id}</span>
          <span className={`workcell-tab-tooltip__status workcell-tab-tooltip__status--${statusClass}`}>
            {statusLabel}
          </span>
        </div>

        {/* Info */}
        {workcell.issueId && (
          <div className="workcell-tab-tooltip__info">
            <span className="workcell-tab-tooltip__label">Issue</span>
            <span className="workcell-tab-tooltip__value">#{workcell.issueId}</span>
          </div>
        )}
        {workcell.toolchain && (
          <div className="workcell-tab-tooltip__info">
            <span className="workcell-tab-tooltip__label">Agent</span>
            <span className="workcell-tab-tooltip__value">{workcell.toolchain}</span>
          </div>
        )}

        {/* Divider */}
        <div className="workcell-tab-tooltip__divider" />

        {/* Actions */}
        <div className="workcell-tab-tooltip__actions">
          <button
            type="button"
            className="workcell-tab-tooltip__action"
            onClick={(e) => {
              e.stopPropagation();
              onViewDetails();
            }}
          >
            <span className="workcell-tab-tooltip__action-icon">&#128065;</span>
            View Details
          </button>

          {onOpenTerminal && (
            <button
              type="button"
              className="workcell-tab-tooltip__action"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTerminal();
              }}
            >
              <span className="workcell-tab-tooltip__action-icon">&#9654;</span>
              Open Terminal
            </button>
          )}

          {onCancel && isRunning && (
            <button
              type="button"
              className="workcell-tab-tooltip__action workcell-tab-tooltip__action--danger"
              onClick={(e) => {
                e.stopPropagation();
                onCancel();
              }}
            >
              <span className="workcell-tab-tooltip__action-icon">&#9724;</span>
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default WorkcellTabTooltip;
