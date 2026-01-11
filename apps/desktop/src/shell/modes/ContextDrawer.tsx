/**
 * ContextDrawer - Mode-aware sidebar that adapts to current mode
 *
 * Shows:
 * - Mode header with name and description
 * - App tabs for apps in current mode
 * - Sessions for the active app
 */
import React, { useState, useMemo } from "react";
import { SessionRow } from "../components/SessionRow";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { Session } from "../sessions/types";
import type { ShellMode } from "./types";
import { getMode } from "./types";
import { getPlugin } from "../plugins";
import type { AppId } from "../plugins/types";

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
}: ContextDrawerProps) {
  const [search, setSearch] = useState("");

  const modeConfig = getMode(mode);
  const activePlugin = getPlugin(activeAppId);

  // Get plugins for apps in this mode
  const modeApps = useMemo(() => {
    return modeConfig.apps
      .map((appId) => getPlugin(appId))
      .filter((p): p is NonNullable<typeof p> => p != null);
  }, [modeConfig.apps]);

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
    <aside className="context-drawer">
      {/* Mode Header */}
      <div className="context-drawer-header">
        <div className="context-drawer-mode">
          <SigilIcon name={modeConfig.sigil} size={20} className="context-drawer-mode-icon" />
          <div className="context-drawer-mode-info">
            <span className="context-drawer-mode-name">{modeConfig.name}</span>
            <span className="context-drawer-mode-shortcut">{modeConfig.shortcut}</span>
          </div>
        </div>
        <p className="context-drawer-mode-desc">{modeConfig.description}</p>
      </div>

      {/* App Tabs */}
      <div className="context-drawer-tabs" role="tablist" aria-label="Mode apps">
        {modeApps.map((app) => (
          <button
            key={app.id}
            type="button"
            role="tab"
            className={`context-drawer-tab ${activeAppId === app.id ? "context-drawer-tab--active" : ""}`}
            aria-selected={activeAppId === app.id}
            onClick={() => onSelectApp(app.id as AppId)}
          >
            <SigilIcon name={app.sigil} size={16} />
            <span>{app.name}</span>
          </button>
        ))}
      </div>

      {/* Session Search */}
      <div className="context-drawer-search">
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
        <input
          className="context-drawer-search-input"
          placeholder={`Search ${activePlugin?.name ?? "sessions"}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search sessions"
        />
      </div>

      {/* New Session Button */}
      <button
        type="button"
        className="context-drawer-new-btn"
        onClick={onNewSession}
        aria-label="New session"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M8 3.5V12.5M3.5 8H12.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        New {activePlugin?.name ?? "session"}
      </button>

      {/* Sessions List */}
      <div className="context-drawer-content">
        {pinned.length > 0 && (
          <div className="session-section">
            <div className="session-section-header">
              <span className="label-caps">Pinned</span>
            </div>
            <div role="list">
              {pinned.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  selected={selectedSessionId === s.id}
                  onSelect={() => onSelectSession(s.id)}
                  onTogglePin={() => onTogglePin?.(s.id)}
                />
              ))}
            </div>
          </div>
        )}
        {recent.length > 0 && (
          <div className="session-section">
            <div className="session-section-header">
              <span className="label-caps">Recent</span>
            </div>
            <div role="list">
              {recent.map((s) => (
                <SessionRow
                  key={s.id}
                  session={s}
                  selected={selectedSessionId === s.id}
                  onSelect={() => onSelectSession(s.id)}
                  onTogglePin={() => onTogglePin?.(s.id)}
                />
              ))}
            </div>
          </div>
        )}
        {sessions.length === 0 && (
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
