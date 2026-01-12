/**
 * BuildsCanvas - Grid/list view of active and recent builds
 *
 * Shows build cards with:
 * - Name and type
 * - Status indicator (animated for running)
 * - Progress bar
 * - Quick actions
 */

import { useForge } from "../ForgeContext";
import type { Build, ProcessStatus } from "../types";

// =============================================================================
// BUILD CARD
// =============================================================================

interface BuildCardProps {
  build: Build;
  selected: boolean;
  onSelect: () => void;
}

function BuildCard({ build, selected, onSelect }: BuildCardProps) {
  const { cancelBuild, retryBuild } = useForge();
  const statusColor = getStatusColor(build.status);
  const isRunning = build.status === "running";
  const canCancel = ["queued", "running"].includes(build.status);
  const canRetry = ["failed", "cancelled"].includes(build.status);

  // Calculate progress from steps if available
  const progress = build.metrics.stepsTotal
    ? (build.metrics.stepsCompleted ?? 0) / build.metrics.stepsTotal
    : 0;

  return (
    <div
      className={`forge-build-card ${selected ? "selected" : ""} status-${build.status}`}
      onClick={onSelect}
    >
      {/* Header */}
      <div className="build-card-header">
        <div className="build-card-type">
          <TypeIcon type={build.type} />
          <span>{build.type}</span>
        </div>
        <div
          className={`build-card-status ${isRunning ? "pulsing" : ""}`}
          style={{ background: statusColor }}
        />
      </div>

      {/* Content */}
      <div className="build-card-content">
        <h4 className="build-card-name">{build.name}</h4>
        {build.experiment && (
          <div className="build-card-experiment">
            Experiment: {build.experiment.id}
          </div>
        )}
      </div>

      {/* Progress */}
      {isRunning && (
        <div className="build-card-progress">
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <span className="progress-label">{Math.round(progress * 100)}%</span>
        </div>
      )}

      {/* Footer */}
      <div className="build-card-footer">
        <span className="build-card-time">{formatRelativeTime(build.updatedAt)}</span>
        <div className="build-card-actions">
          {canCancel && (
            <button
              className="build-action-btn cancel"
              onClick={(e) => {
                e.stopPropagation();
                cancelBuild(build.id);
              }}
              title="Cancel"
            >
              <CancelIcon />
            </button>
          )}
          {canRetry && (
            <button
              className="build-action-btn retry"
              onClick={(e) => {
                e.stopPropagation();
                retryBuild(build.id);
              }}
              title="Retry"
            >
              <RetryIcon />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function BuildsCanvas() {
  const { filteredBuilds, state, select, toggleInspector } = useForge();
  const selectedId = state.selection?.type === "build" ? state.selection.id : null;

  const handleSelect = (build: Build) => {
    select("build", build.id);
    toggleInspector(true);
  };

  // Group builds by status
  const running = filteredBuilds.filter((b) => b.status === "running");
  const queued = filteredBuilds.filter((b) => b.status === "queued");
  const complete = filteredBuilds.filter((b) => b.status === "complete");
  const failed = filteredBuilds.filter((b) => b.status === "failed" || b.status === "cancelled");

  if (filteredBuilds.length === 0) {
    return (
      <div className="forge-canvas-empty">
        <EmptyIcon />
        <h3>No builds yet</h3>
        <p>Create a new build to get started</p>
      </div>
    );
  }

  return (
    <div className="forge-builds-canvas">
      {/* Running builds */}
      {running.length > 0 && (
        <section className="builds-section">
          <h3 className="builds-section-title">
            <span className="section-dot running" />
            Running ({running.length})
          </h3>
          <div className="builds-grid">
            {running.map((build) => (
              <BuildCard
                key={build.id}
                build={build}
                selected={build.id === selectedId}
                onSelect={() => handleSelect(build)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Queued builds */}
      {queued.length > 0 && (
        <section className="builds-section">
          <h3 className="builds-section-title">
            <span className="section-dot pending" />
            Queued ({queued.length})
          </h3>
          <div className="builds-grid">
            {queued.map((build) => (
              <BuildCard
                key={build.id}
                build={build}
                selected={build.id === selectedId}
                onSelect={() => handleSelect(build)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Complete builds */}
      {complete.length > 0 && (
        <section className="builds-section">
          <h3 className="builds-section-title">
            <span className="section-dot completed" />
            Complete ({complete.length})
          </h3>
          <div className="builds-grid">
            {complete.map((build) => (
              <BuildCard
                key={build.id}
                build={build}
                selected={build.id === selectedId}
                onSelect={() => handleSelect(build)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Failed builds */}
      {failed.length > 0 && (
        <section className="builds-section">
          <h3 className="builds-section-title">
            <span className="section-dot failed" />
            Failed ({failed.length})
          </h3>
          <div className="builds-grid">
            {failed.map((build) => (
              <BuildCard
                key={build.id}
                build={build}
                selected={build.id === selectedId}
                onSelect={() => handleSelect(build)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// =============================================================================
// UTILITIES
// =============================================================================

function getStatusColor(status: ProcessStatus): string {
  switch (status) {
    case "complete":
      return "var(--signal-success)";
    case "running":
      return "var(--signal-active)";
    case "queued":
      return "var(--signal-warning)";
    case "failed":
      return "var(--signal-error)";
    case "cancelled":
      return "var(--slate)";
    default:
      return "var(--slate)";
  }
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

// =============================================================================
// ICONS
// =============================================================================

function TypeIcon({ type }: { type: string }) {
  // Simple type indicator
  return (
    <span className={`type-icon type-${type}`}>
      {type.charAt(0).toUpperCase()}
    </span>
  );
}

function CancelIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path fillRule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z" />
      <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" width="48" height="48" opacity="0.3">
      <path d="M32 4L4 18v28l28 14 28-14V18L32 4zm0 4.5L54.5 18 32 27.5 9.5 18 32 8.5zM6 20.5l24 12v24l-24-12v-24zm52 0v24l-24 12v-24l24-12z" />
    </svg>
  );
}

export default BuildsCanvas;
