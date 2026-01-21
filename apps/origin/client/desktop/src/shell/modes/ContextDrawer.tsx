/**
 * ContextDrawer - Mode-aware sidebar that adapts to current mode
 *
 * Shows:
 * - Mode header with name and description
 * - App tabs for apps in current mode
 * - Sessions for the active app
 */
import React, { useState, useMemo, useCallback, useRef } from "react";
import { SessionRow } from "../components/SessionRow";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { Session } from "../sessions/types";
import type { ShellMode } from "./types";
import { getMode } from "./types";
import { getPlugin } from "../plugins";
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
  /** Callback when search or new button is clicked in collapsed state */
  onRequestExpand?: () => void;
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
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const modeConfig = getMode(mode);
  const activePlugin = getPlugin(activeAppId);

  const handleSearchClick = useCallback(() => {
    if (collapsed && onRequestExpand) {
      onRequestExpand();
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 200);
    }
  }, [collapsed, onRequestExpand]);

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

  // Filter sessions by search
  const { pinned, recent } = useMemo(() => {
    const filtered = sessions.filter(
      (s) => !search || s.title.toLowerCase().includes(search.toLowerCase())
    );
    return {
      pinned: filtered.filter((s) => s.pinned),
      recent: filtered.filter((s) => !s.pinned),
    };
  }, [sessions, search]);

  return (
    <aside className={`context-drawer${collapsed ? " context-drawer--collapsed" : ""}`}>
      {/* Mode Header */}
      <div
        className="context-drawer-header"
        data-tooltip={collapsed ? modeConfig.name : undefined}
      >
        <div className="context-drawer-mode">
          <SigilIcon name={modeConfig.sigil} size={20} className="context-drawer-mode-icon" />
          <div className="context-drawer-mode-info">
            <span className="context-drawer-mode-name">{modeConfig.name}</span>
            {!collapsed && (
              <span className="context-drawer-mode-shortcut">{modeConfig.shortcut}</span>
            )}
          </div>
        </div>
        {!collapsed && <p className="context-drawer-mode-desc">{modeConfig.description}</p>}
        <CockpitSwitcher mode={mode} activeAppId={activeAppId} onSelectApp={onSelectApp} />
      </div>

      {/* Session Search */}
      <div
        className="context-drawer-search"
        onClick={collapsed ? handleSearchClick : undefined}
        data-tooltip={collapsed ? "Search" : undefined}
      >
        <svg
          className="context-drawer-search-icon"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          aria-hidden="true"
        >
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.5" fill="none" />
          <path d="M9 9L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        {!collapsed && (
          <input
            ref={searchInputRef}
            className="context-drawer-search-input"
            placeholder={`Search ${activePlugin?.name ?? "sessions"}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search sessions"
          />
        )}
      </div>

      {/* New Session Button */}
      <button
        type="button"
        className="context-drawer-new-btn"
        onClick={handleNewClick}
        aria-label="New session"
        data-tooltip={collapsed ? `New ${activePlugin?.name ?? "session"}` : undefined}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 3.5V12.5M3.5 8H12.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        {!collapsed && <span>New {activePlugin?.name ?? "session"}</span>}
      </button>

      {/* Sessions List */}
      <div className="context-drawer-content">
        {pinned.length > 0 && (
          <div className="session-section">
            <div className="session-section-header">
              <span className="label-caps">{collapsed ? "Pin" : "Pinned"}</span>
            </div>
            <div role="list">
              {pinned.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  selected={selectedSessionId === s.id}
                  onSelect={() => onSelectSession(s.id)}
                  onTogglePin={() => onTogglePin?.(s.id)}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        )}
        {recent.length > 0 && (
          <div className="session-section">
            <div className="session-section-header">
              <span className="label-caps">{collapsed ? "Rec" : "Recent"}</span>
            </div>
            <div role="list">
              {recent.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  selected={selectedSessionId === s.id}
                  onSelect={() => onSelectSession(s.id)}
                  onTogglePin={() => onTogglePin?.(s.id)}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        )}
        {sessions.length === 0 && !collapsed && (
          <div className="session-empty">
            <div className="session-empty-title">No sessions</div>
            <div className="session-empty-subtitle">Create your first {activePlugin?.name ?? "session"}</div>
          </div>
        )}
      </div>
    </aside>
  );
}

export default ContextDrawer;
