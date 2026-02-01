/**
 * KernelSessionRow - Kernel session item with sigil and inline cockpit dropdown
 *
 * When selected, expands to show the CockpitSwitcher inline below the session info.
 * Implements option 2 design: clicking selects AND reveals the cockpit dropdown.
 */
import React from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { Session } from "../sessions/types";

export interface KernelSessionRowProps {
  session: Session;
  /** Display name for the kernel version (e.g., "Cyntra v1.10") */
  kernelVersion?: string;
  selected?: boolean;
  collapsed?: boolean;
  onSelect?: () => void;
  /** Optional children to render when selected (e.g., CockpitSwitcher) */
  children?: React.ReactNode;
}

export function KernelSessionRow({
  session,
  kernelVersion,
  selected,
  collapsed,
  onSelect,
  children,
}: KernelSessionRowProps) {
  const statusClass = {
    idle: "kernel-session-status--idle",
    running: "kernel-session-status--running",
    error: "kernel-session-status--error",
    completed: "kernel-session-status--completed",
  }[session.status];

  // Generate a display name - use kernelVersion prop or derive from session title
  const displayName = kernelVersion || session.title || "Kernel Session";

  return (
    <div
      className={`kernel-session-row ${selected ? "kernel-session-row--selected" : ""}`}
      role="listitem"
      data-tooltip={collapsed ? displayName : undefined}
    >
      {/* Main clickable row */}
      <button
        type="button"
        className="kernel-session-row-main"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        title={displayName}
      >
        {/* Sigil */}
        <div className="kernel-session-sigil">
          <SigilIcon name="hexcore" size={collapsed ? 18 : 22} />
        </div>

        {/* Session info */}
        {!collapsed && (
          <div className="kernel-session-info">
            <div className="kernel-session-name">{displayName}</div>
            {session.subtitle && (
              <div className="kernel-session-subtitle">{session.subtitle}</div>
            )}
          </div>
        )}

        {/* Status indicator */}
        <div className={`kernel-session-status ${statusClass}`} aria-hidden="true">
          <div className="kernel-session-status-dot" />
        </div>
      </button>

      {/* Expanded content (CockpitSwitcher) - only shown when selected */}
      {selected && !collapsed && children && (
        <div className="kernel-session-expanded">
          {children}
        </div>
      )}
    </div>
  );
}

export default KernelSessionRow;
