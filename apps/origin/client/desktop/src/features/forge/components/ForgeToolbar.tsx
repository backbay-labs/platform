/**
 * ForgeToolbar - Top bar with view mode selector and actions
 */

import { useCallback, useState } from "react";
import { useForge } from "../ForgeContext";
import type { ForgeViewMode, ContentType } from "../types";

// =============================================================================
// VIEW MODE TABS
// =============================================================================

const VIEW_MODES: { id: ForgeViewMode; label: string; icon: ReactNode }[] = [
  { id: "builds", label: "Builds", icon: <BuildIcon /> },
  { id: "experiments", label: "Experiments", icon: <ExperimentIcon /> },
  { id: "artifacts", label: "Artifacts", icon: <ArtifactIcon /> },
  { id: "deployments", label: "Deployments", icon: <DeployIcon /> },
  { id: "storage", label: "Storage", icon: <StorageIcon /> },
];

// =============================================================================
// COMPONENT
// =============================================================================

import type { ReactNode } from "react";

export function ForgeToolbar() {
  const { state, setViewMode, createBuild } = useForge();
  const [showNewMenu, setShowNewMenu] = useState(false);

  const handleNewBuild = useCallback(
    (type: ContentType) => {
      createBuild({
        type,
        name: `New ${type}`,
        inputs: {},
      });
      setShowNewMenu(false);
    },
    [createBuild]
  );

  return (
    <header className="forge-toolbar">
      {/* Center: View mode tabs - primary nav */}
      <nav className="forge-view-tabs" role="tablist">
        {VIEW_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            role="tab"
            aria-selected={state.viewMode === mode.id}
            className={`forge-view-tab ${state.viewMode === mode.id ? "active" : ""}`}
            onClick={() => setViewMode(mode.id)}
          >
            <span className="forge-view-tab-icon">{mode.icon}</span>
            <span className="forge-view-tab-label">{mode.label}</span>
          </button>
        ))}
      </nav>

      {/* Right: Actions */}
      <div className="forge-toolbar-right">
        {/* New button with dropdown */}
        <div className="forge-new-dropdown">
          <button
            type="button"
            className="forge-new-btn"
            onClick={() => setShowNewMenu(!showNewMenu)}
          >
            <PlusIcon />
            <span>New Build</span>
          </button>

          {showNewMenu && (
            <div className="forge-new-menu">
              <button onClick={() => handleNewBuild("world")}>World</button>
              <button onClick={() => handleNewBuild("asset")}>Asset</button>
              <button onClick={() => handleNewBuild("character")}>Character</button>
              <button onClick={() => handleNewBuild("config")}>Config</button>
              <button onClick={() => handleNewBuild("texture")}>Texture</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

// =============================================================================
// ICONS
// =============================================================================

function BuildIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M6 0a.5.5 0 0 1 .5.5V3h3V.5a.5.5 0 0 1 1 0V3h1a.5.5 0 0 1 .5.5v3A3.5 3.5 0 0 1 8.5 10c-.002.434-.01.845-.04 1.22-.041.514-.126 1.003-.317 1.424a2.083 2.083 0 0 1-.97 1.028C6.725 13.9 6.169 14 5.5 14c-.998 0-1.61.33-1.974.718A1.922 1.922 0 0 0 3 16H2c0-.616.232-1.367.797-1.968C3.374 13.42 4.261 13 5.5 13c.581 0 .962-.088 1.218-.219.241-.123.4-.3.514-.55.121-.266.193-.621.23-1.09.027-.34.035-.718.037-1.141A3.5 3.5 0 0 1 4 6.5v-3a.5.5 0 0 1 .5-.5h1V.5A.5.5 0 0 1 6 0z" />
    </svg>
  );
}

function ExperimentIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M7 14s-1 0-1-1 1-4 5-4 5 3 5 4-1 1-1 1H7zm4-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
      <path fillRule="evenodd" d="M5.216 14A2.238 2.238 0 0 1 5 13c0-1.355.68-2.75 1.936-3.72A6.325 6.325 0 0 0 5 9c-4 0-5 3-5 4s1 1 1 1h4.216z" />
      <path d="M4.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
    </svg>
  );
}

function ArtifactIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M8.186 1.113a.5.5 0 0 0-.372 0L1.846 3.5 8 5.961 14.154 3.5 8.186 1.113zM15 4.239l-6.5 2.6v7.922l6.5-2.6V4.24zM7.5 14.762V6.838L1 4.239v7.923l6.5 2.6zM7.443.184a1.5 1.5 0 0 1 1.114 0l7.129 2.852A.5.5 0 0 1 16 3.5v8.662a1 1 0 0 1-.629.928l-7.185 2.874a.5.5 0 0 1-.372 0L.63 13.09a1 1 0 0 1-.63-.928V3.5a.5.5 0 0 1 .314-.464L7.443.184z" />
    </svg>
  );
}

function DeployIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M8.5 1.5A1.5 1.5 0 0 1 10 0h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h6c-.314.418-.5.937-.5 1.5v7.793L4.854 6.646a.5.5 0 1 0-.708.708l3.5 3.5a.5.5 0 0 0 .708 0l3.5-3.5a.5.5 0 0 0-.708-.708L8.5 9.293V1.5z" />
    </svg>
  );
}

function StorageIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M4.5 3h7a.5.5 0 0 1 0 1h-7a.5.5 0 0 1 0-1zM0 1a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V1zm0 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V7zm0 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1v-2z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M8 2a.5.5 0 0 1 .5.5v5h5a.5.5 0 0 1 0 1h-5v5a.5.5 0 0 1-1 0v-5h-5a.5.5 0 0 1 0-1h5v-5A.5.5 0 0 1 8 2z" />
    </svg>
  );
}

export default ForgeToolbar;
