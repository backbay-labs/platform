import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ShellMode } from "../../modes/types";
import type { AppId } from "../../plugins/types";
import { getPlugin } from "../../plugins";
import type { CockpitManifest } from "../types";
import { useModeCockpits } from "../CockpitContext";
import { CockpitManager } from "./CockpitManager";
import { getEnabledAppIds } from "../utils";
import { SigilIcon } from "@/components/shared/SigilIcon";

export interface CockpitSwitcherProps {
  mode: ShellMode;
  activeAppId?: AppId;
  onSelectApp?: (appId: AppId) => void;
}

export function CockpitSwitcher({ mode, activeAppId, onSelectApp }: CockpitSwitcherProps) {
  const {
    cockpits,
    active,
    activeId,
    effective,
    enabledApps,
    homeApp,
    hasPendingChanges,
    selectCockpit,
    discard,
    save,
    create,
    saveAsNew,
  } = useModeCockpits(mode);

  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [saveAsIntent, setSaveAsIntent] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (!isOpen) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current && menuRef.current.contains(target)) return;
      setIsOpen(false);
      setIsCreating(false);
      setSaveAsIntent(false);
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [isOpen]);

  const activeLabel = useMemo(() => {
    if (!active) return "No cockpit";
    return active.name;
  }, [active]);

  const handleSelect = useCallback(
    (cockpit: CockpitManifest) => {
      if (cockpit.id === activeId) {
        setIsOpen(false);
        return;
      }

      if (hasPendingChanges) {
        const ok = window.confirm("Discard unsaved cockpit changes?");
        if (!ok) return;
      }

      selectCockpit(cockpit.id);
      const nextHome =
        cockpit.layout.kind === "stack"
          ? cockpit.layout.homeAppId
          : getEnabledAppIds(cockpit.apps)[0];
      if (nextHome && onSelectApp) {
        onSelectApp(nextHome);
      }
      setIsOpen(false);
      setIsCreating(false);
      setSaveAsIntent(false);
    },
    [activeId, hasPendingChanges, onSelectApp, selectCockpit]
  );

  const beginCreate = useCallback(
    (intent: "new" | "saveAs") => {
      setIsCreating(true);
      setSaveAsIntent(intent === "saveAs");
      const suggested = intent === "saveAs" ? `My ${active?.name ?? "Cockpit"}` : "New Cockpit";
      setNewName(suggested);
    },
    [active?.name]
  );

  const handleSave = useCallback(() => {
    const result = save();
    if (result.ok) {
      setIsOpen(false);
      return;
    }
    if (result.reason === "builtin") {
      beginCreate("saveAs");
    }
  }, [beginCreate, save]);

  const handleCreate = useCallback(() => {
    const trimmed = newName.trim();
    if (!trimmed) return;

    if (saveAsIntent) {
      saveAsNew(trimmed);
    } else {
      create(trimmed);
    }

    setIsCreating(false);
    setSaveAsIntent(false);
    setNewName("");
    setIsOpen(false);
  }, [create, newName, saveAsIntent, saveAsNew]);

  return (
    <div className="cockpit-switcher" ref={menuRef}>
      <button
        type="button"
        className="cockpit-switcher-trigger"
        onClick={() => setIsOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title="Switch cockpit"
      >
        <span className="cockpit-icon">{active?.icon ?? "◇"}</span>
        <span className="cockpit-name">{activeLabel}</span>
        {hasPendingChanges && <span className="cockpit-modified" title="Unsaved changes">●</span>}
        <ChevronIcon />
      </button>

      {isOpen && (
        <div className="cockpit-menu" role="menu">
          {/* Cockpit list */}
          <div className="cockpit-menu-section">
            <div className="cockpit-menu-label">Workspaces</div>
            {cockpits.map((cockpit) => (
              <button
                key={cockpit.id}
                type="button"
                role="menuitem"
                className={`cockpit-menu-item ${cockpit.id === activeId ? "active" : ""}`}
                onClick={() => handleSelect(cockpit)}
              >
                <span className="cockpit-icon">{cockpit.icon || "◇"}</span>
                <span className="cockpit-name">{cockpit.name}</span>
                {cockpit.isBuiltIn && <span className="cockpit-badge">Built-in</span>}
              </button>
            ))}
          </div>

          <div className="cockpit-menu-divider" />

          {/* Apps */}
          <div className="cockpit-menu-section">
            <div className="cockpit-menu-label">Apps</div>
            {enabledApps.length === 0 ? (
              <div className="cockpit-menu-item" style={{ cursor: "default" }}>
                <span style={{ opacity: 0.7 }}>No apps enabled</span>
              </div>
            ) : (
              enabledApps.map((appId) => {
                const plugin = getPlugin(appId);
                const isActive = activeAppId === appId;
                return (
                  <button
                    key={appId}
                    type="button"
                    role="menuitem"
                    className={`cockpit-menu-item ${isActive ? "active" : ""}`}
                    onClick={() => {
                      onSelectApp?.(appId);
                      setIsOpen(false);
                    }}
                    title={plugin?.name ?? appId}
                  >
                    {plugin?.sigil ? (
                      <SigilIcon name={plugin.sigil} size={16} />
                    ) : (
                      <span className="cockpit-icon">◇</span>
                    )}
                    <span className="cockpit-name">{plugin?.name ?? appId}</span>
                    {homeApp === appId && <span className="cockpit-badge">Home</span>}
                  </button>
                );
              })
            )}
          </div>

          <div className="cockpit-menu-divider" />

          {/* Actions */}
          <div className="cockpit-menu-section">
            {hasPendingChanges && (
              <>
                <button type="button" className="cockpit-menu-item" onClick={handleSave}>
                  <SaveIcon />
                  Save Changes
                </button>
                <button
                  type="button"
                  className="cockpit-menu-item"
                  onClick={() => {
                    discard();
                    setIsOpen(false);
                  }}
                >
                  <UndoIcon />
                  Discard Changes
                </button>
                <div className="cockpit-menu-divider" />
              </>
            )}

            {isCreating ? (
              <div className="cockpit-create-form">
                <input
                  type="text"
                  placeholder="Cockpit name..."
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreate();
                    if (e.key === "Escape") {
                      setIsCreating(false);
                      setSaveAsIntent(false);
                    }
                  }}
                  autoFocus
                />
                <button type="button" onClick={handleCreate}>
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setSaveAsIntent(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" className="cockpit-menu-item" onClick={() => beginCreate("new")}>
                <PlusIcon />
                New Cockpit...
              </button>
            )}

            <button
              type="button"
              className="cockpit-menu-item"
              onClick={() => {
                setIsManagerOpen(true);
                setIsOpen(false);
              }}
            >
              <SettingsIcon />
              Manage Cockpits...
            </button>

            <button
              type="button"
              className="cockpit-menu-item"
              onClick={() => {
                if (!effective) return;
                const home = effective.layout.kind === "stack" ? effective.layout.homeAppId : null;
                if (home && onSelectApp) onSelectApp(home);
                setIsOpen(false);
              }}
              disabled={!effective}
            >
              <ChevronIcon />
              Go to Home
            </button>
          </div>
        </div>
      )}

      <CockpitManager
        mode={mode}
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
      />
    </div>
  );
}

// =============================================================================
// Icons (inline SVGs)
// =============================================================================

function ChevronIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
      <path d="M4.646 6.646a.5.5 0 0 1 .708 0L8 9.293l2.646-2.647a.5.5 0 0 1 .708.708l-3 3a.5.5 0 0 1-.708 0l-3-3a.5.5 0 0 1 0-.708z" />
    </svg>
  );
}

function SaveIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M2 1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H9.5a1 1 0 0 0-1 1v7.293l2.646-2.647a.5.5 0 0 1 .708.708l-3.5 3.5a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L7.5 9.293V2a2 2 0 0 1 2-2H14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h2.5a.5.5 0 0 1 0 1H2z" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 3a5 5 0 1 1-4.546 2.914.5.5 0 0 0-.908-.417A6 6 0 1 0 8 2v1z" />
      <path d="M8 4.466V.534a.25.25 0 0 0-.41-.192L5.23 2.308a.25.25 0 0 0 0 .384l2.36 1.966A.25.25 0 0 0 8 4.466z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3h-3a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4z" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z" />
      <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319z" />
    </svg>
  );
}
