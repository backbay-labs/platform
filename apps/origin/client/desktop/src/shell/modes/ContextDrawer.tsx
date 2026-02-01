/**
 * ContextDrawer - Kernel-session-centric sidebar
 *
 * Shows kernel sessions with sigils. When a session is selected,
 * its cockpit dropdown is revealed inline.
 *
 * New architecture:
 * - No mode header (nexus header removed)
 * - No search input
 * - Kernel sessions list with sigils and names
 * - Selected session expands to show CockpitSwitcher
 * - New button at bottom
 */
import React, { useMemo, useCallback } from "react";
import { KernelSessionRow } from "../components/KernelSessionRow";
import type { Session } from "../sessions/types";
import type { ShellMode } from "./types";
import type { AppId } from "../plugins/types";
import { CockpitSwitcher } from "../cockpits";

export interface ContextDrawerProps {
  /** Current shell mode */
  mode: ShellMode;
  /** Currently active app within the mode */
  activeAppId: AppId;
  /** Callback when an app is selected */
  onSelectApp: (appId: AppId) => void;
  /** Sessions for the active app */
  sessions: Session[];
  /** Currently selected session */
  selectedSessionId: string | null;
  /** Callback when a session is selected */
  onSelectSession: (id: string) => void;
  /** Callback to create a new session */
  onNewSession: () => void;
  /** Callback to toggle session pin */
  onTogglePin?: (id: string) => void;
  /** Whether the drawer is in collapsed state */
  collapsed?: boolean;
  /** Callback when new button is clicked in collapsed state */
  onRequestExpand?: () => void;
}

/**
 * Generate a kernel version display name from session data
 */
function getKernelVersion(session: Session): string {
  // Try to extract version from session data or title
  // In a real implementation, this would come from actual kernel metadata
  const data = session.data as Record<string, unknown> | undefined;
  if (data?.kernelVersion && typeof data.kernelVersion === "string") {
    return `Cyntra ${data.kernelVersion}`;
  }

  // Fallback: generate a version-like display from session
  if (session.title.toLowerCase().includes("kernel")) {
    return "Cyntra v1.10";
  }

  return session.title || "Cyntra Session";
}

export function ContextDrawer({
  mode,
  activeAppId,
  onSelectApp,
  sessions,
  selectedSessionId,
  onSelectSession,
  onNewSession,
  onTogglePin,
  collapsed = false,
  onRequestExpand,
}: ContextDrawerProps) {
  const handleNewClick = useCallback(() => {
    if (collapsed && onRequestExpand) {
      onRequestExpand();
      setTimeout(() => {
        onNewSession();
      }, 200);
    } else {
      onNewSession();
    }
  }, [collapsed, onRequestExpand, onNewSession]);

  // Separate pinned and recent sessions
  const { pinned, recent } = useMemo(() => {
    return {
      pinned: sessions.filter((s) => s.pinned),
      recent: sessions.filter((s) => !s.pinned),
    };
  }, [sessions]);

  return (
    <aside className={`context-drawer${collapsed ? " context-drawer--collapsed" : ""}`}>
      {/* Sessions List */}
      <div className="context-drawer-content">
        {pinned.length > 0 && (
          <div className="kernel-session-section">
            <div className="kernel-session-section-header">
              <span className="label-caps">{collapsed ? "Pin" : "Pinned"}</span>
            </div>
            <div role="list">
              {pinned.map((session) => (
                <KernelSessionRow
                  key={session.id}
                  session={session}
                  kernelVersion={getKernelVersion(session)}
                  selected={selectedSessionId === session.id}
                  onSelect={() => onSelectSession(session.id)}
                  collapsed={collapsed}
                >
                  {/* CockpitSwitcher shown when selected */}
                  <CockpitSwitcher
                    mode={mode}
                    activeAppId={activeAppId}
                    onSelectApp={onSelectApp}
                  />
                </KernelSessionRow>
              ))}
            </div>
          </div>
        )}

        {recent.length > 0 && (
          <div className="kernel-session-section">
            <div className="kernel-session-section-header">
              <span className="label-caps">{collapsed ? "Rec" : "Recent"}</span>
            </div>
            <div role="list">
              {recent.map((session) => (
                <KernelSessionRow
                  key={session.id}
                  session={session}
                  kernelVersion={getKernelVersion(session)}
                  selected={selectedSessionId === session.id}
                  onSelect={() => onSelectSession(session.id)}
                  collapsed={collapsed}
                >
                  {/* CockpitSwitcher shown when selected */}
                  <CockpitSwitcher
                    mode={mode}
                    activeAppId={activeAppId}
                    onSelectApp={onSelectApp}
                  />
                </KernelSessionRow>
              ))}
            </div>
          </div>
        )}

        {sessions.length === 0 && !collapsed && (
          <div className="kernel-session-empty">
            <div className="kernel-session-empty-title">No kernel sessions</div>
            <div className="kernel-session-empty-subtitle">Create your first session</div>
          </div>
        )}
      </div>

      {/* Footer with New Button */}
      <div className="context-drawer-footer">
        <button
          type="button"
          className="context-drawer-new-btn"
          onClick={handleNewClick}
          aria-label="New kernel session"
          data-tooltip={collapsed ? "New Session" : undefined}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M8 3.5V12.5M3.5 8H12.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          {!collapsed && <span>New Session</span>}
        </button>
      </div>
    </aside>
  );
}

export default ContextDrawer;
