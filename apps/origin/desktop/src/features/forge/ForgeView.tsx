/**
 * ForgeView - Unified creation studio
 *
 * Single view with multiple perspectives on the same primitives:
 * - Builds: Active processes creating things
 * - Experiments: Collections of builds exploring parameter spaces
 * - Artifacts: Versioned outputs with lineage
 * - Deployments: Artifacts made available somewhere
 * - Storage: Where artifacts live
 */

import { useCallback, useMemo } from "react";
import { useForge, ForgeProvider } from "./ForgeContext";
import { ForgeToolbar } from "./components/ForgeToolbar";
import { ForgeFilters } from "./components/ForgeFilters";
import { ForgeInspector } from "./components/ForgeInspector";
import { BuildsCanvas } from "./views/BuildsCanvas";
import { ExperimentsCanvas } from "./views/ExperimentsCanvas";
import { ArtifactsCanvas } from "./views/ArtifactsCanvas";
import { DeploymentsCanvas } from "./views/DeploymentsCanvas";
import { StorageCanvas } from "./views/StorageCanvas";
import type { ForgeViewMode } from "./types";

// =============================================================================
// MAIN CANVAS ROUTER
// =============================================================================

function ForgeCanvas() {
  const { state } = useForge();

  switch (state.viewMode) {
    case "builds":
      return <BuildsCanvas />;
    case "experiments":
      return <ExperimentsCanvas />;
    case "artifacts":
      return <ArtifactsCanvas />;
    case "deployments":
      return <DeploymentsCanvas />;
    case "storage":
      return <StorageCanvas />;
    default:
      return <ArtifactsCanvas />;
  }
}

// =============================================================================
// FORGE LAYOUT
// =============================================================================

function ForgeLayout() {
  const { state, toggleInspector } = useForge();
  const { inspectorOpen, inspectorPinned } = state;

  // Close inspector on escape (unless pinned)
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape" && inspectorOpen && !inspectorPinned) {
        toggleInspector(false);
      }
    },
    [inspectorOpen, inspectorPinned, toggleInspector]
  );

  return (
    <div className="forge-view" onKeyDown={handleKeyDown} tabIndex={-1}>
      {/* Toolbar */}
      <ForgeToolbar />

      {/* Main content area */}
      <div className="forge-main">
        {/* Left: Filters */}
        <aside className="forge-filters">
          <ForgeFilters />
        </aside>

        {/* Center: Canvas */}
        <main className="forge-canvas">
          <ForgeCanvas />
        </main>

        {/* Right: Inspector (conditional) */}
        {inspectorOpen && (
          <aside className="forge-inspector">
            <ForgeInspector />
          </aside>
        )}
      </div>

      {/* Status bar */}
      <footer className="forge-status">
        <ForgeStatusBar />
      </footer>

      <ForgeDeployPicker />
    </div>
  );
}

// =============================================================================
// STATUS BAR
// =============================================================================

function ForgeStatusBar() {
  const { activeBuilds, activeExperiments, liveDeployments, totalStorageUsed } = useForge();

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <div className="forge-status-content">
      <div className="forge-status-item">
        <span className="forge-status-indicator active" />
        <span>{activeBuilds.length} builds</span>
      </div>
      <div className="forge-status-item">
        <span className="forge-status-indicator running" />
        <span>{activeExperiments.length} experiments</span>
      </div>
      <div className="forge-status-item">
        <span className="forge-status-indicator live" />
        <span>{liveDeployments.length} live</span>
      </div>
      <div className="forge-status-item">
        <span className="forge-status-icon">
          <StorageIcon />
        </span>
        <span>{formatBytes(totalStorageUsed)}</span>
      </div>
    </div>
  );
}

function StorageIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M3 2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V2zm2-1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H5z" />
      <path d="M5 3h6v2H5V3zm0 4h6v2H5V7z" />
    </svg>
  );
}

// =============================================================================
// DEPLOY PICKER
// =============================================================================

function ForgeDeployPicker() {
  const { state, closeDeployPicker, deployFromArtifact } = useForge();
  const { deployPickerOpen, deployPickerRequest } = state;

  const artifacts = useMemo(() => {
    return Object.values(state.artifacts).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [state.artifacts]);

  if (!deployPickerOpen) return null;

  const detailLine = [
    deployPickerRequest?.blueprint ? `Blueprint: ${deployPickerRequest.blueprint}` : null,
    deployPickerRequest?.name ? `Name: ${deployPickerRequest.name}` : null,
    `Target: ${deployPickerRequest?.target ?? "gallery"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="forge-deploy-picker">
      <div className="forge-deploy-picker-card">
        <div className="forge-deploy-picker-header">
          <div>
            <h3>Deploy Artifact</h3>
            <p>{detailLine || "Select an artifact to deploy."}</p>
          </div>
          <button type="button" className="forge-deploy-picker-close" onClick={closeDeployPicker}>
            ✕
          </button>
        </div>

        <div className="forge-deploy-picker-list">
          {artifacts.length === 0 ? (
            <div className="forge-deploy-picker-empty">
              No artifacts available. Run a build to generate outputs.
            </div>
          ) : (
            artifacts.map((artifact) => (
              <button
                key={artifact.id}
                type="button"
                className="forge-deploy-picker-item"
                onClick={() => deployFromArtifact(artifact)}
              >
                <div className="forge-deploy-picker-main">
                  <span className="forge-deploy-picker-name">{artifact.name}</span>
                  <span className="forge-deploy-picker-meta">
                    {artifact.contentType} · {artifact.format} · v{artifact.version}
                  </span>
                </div>
                <div className="forge-deploy-picker-meta-right">
                  <span className="forge-deploy-picker-size">{formatBytes(artifact.size)}</span>
                  {artifact.quality?.fitness !== undefined && (
                    <span className="forge-deploy-picker-score">
                      {Math.round(artifact.quality.fitness * 100)}%
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="forge-deploy-picker-actions">
          <button type="button" onClick={closeDeployPicker}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

// =============================================================================
// EXPORTED VIEW
// =============================================================================

interface ForgeViewProps {
  activeProject?: { root: string } | null;
  sessionId?: string;
}

export function ForgeView({ activeProject, sessionId }: ForgeViewProps) {
  // TODO: Use activeProject to scope data loading

  return (
    <ForgeProvider sessionId={sessionId}>
      <ForgeLayout />
    </ForgeProvider>
  );
}

export default ForgeView;
