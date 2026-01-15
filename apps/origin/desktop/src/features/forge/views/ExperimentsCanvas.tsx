/**
 * ExperimentsCanvas - View experiments (collections of builds)
 *
 * Shows experiment cards with:
 * - Name and type
 * - Build progress
 * - Best result summary
 * - Parameter space visualization
 */

import { useForge } from "../ForgeContext";
import type { Experiment, ExperimentStatus } from "../types";

// =============================================================================
// EXPERIMENT CARD
// =============================================================================

interface ExperimentCardProps {
  experiment: Experiment;
  selected: boolean;
  onSelect: () => void;
}

function ExperimentCard({ experiment, selected, onSelect }: ExperimentCardProps) {
  const { getBuildsForExperiment } = useForge();
  const statusColor = getStatusColor(experiment.status);
  const isRunning = experiment.status === "running";

  // Calculate progress
  const experimentBuilds = getBuildsForExperiment(experiment.id);
  const complete = experimentBuilds.filter((b) => b.status === "complete").length;
  const total = experimentBuilds.length;
  const progress = total > 0 ? complete / total : 0;

  return (
    <div
      className={`forge-experiment-card ${selected ? "selected" : ""} status-${experiment.status}`}
      onClick={onSelect}
    >
      {/* Header */}
      <div className="experiment-card-header">
        <div className="experiment-card-type">
          <ExperimentIcon />
          <span>{experiment.strategy}</span>
        </div>
        <div
          className={`experiment-card-status ${isRunning ? "pulsing" : ""}`}
          style={{ background: statusColor }}
        />
      </div>

      {/* Content */}
      <div className="experiment-card-content">
        <h4 className="experiment-card-name">{experiment.name}</h4>
        {experiment.description && (
          <p className="experiment-card-desc">{experiment.description}</p>
        )}
      </div>

      {/* Progress */}
      <div className="experiment-card-progress">
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <span className="progress-label">
          {complete} / {total} builds
        </span>
      </div>

      {/* Stats */}
      <div className="experiment-card-stats">
        <div className="stat">
          <span className="stat-value">{experiment.strategy}</span>
          <span className="stat-label">strategy</span>
        </div>
        <div className="stat">
          <span className="stat-value">Gen {experiment.generation}</span>
          <span className="stat-label">
            {experiment.maxGenerations ? `/ ${experiment.maxGenerations}` : ""}
          </span>
        </div>
        {experiment.best && (
          <div className="stat best">
            <span className="stat-value">Best</span>
            <span className="stat-label">found</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="experiment-card-footer">
        <span className="experiment-card-time">
          {formatRelativeTime(experiment.updatedAt)}
        </span>
      </div>
    </div>
  );
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function ExperimentsCanvas() {
  const { filteredExperiments, state, select, toggleInspector } = useForge();
  const selectedId = state.selection?.type === "experiment" ? state.selection.id : null;

  const handleSelect = (experiment: Experiment) => {
    select("experiment", experiment.id);
    toggleInspector(true);
  };

  // Group by status
  const running = filteredExperiments.filter((e) => e.status === "running");
  const completed = filteredExperiments.filter((e) => e.status === "complete");
  const other = filteredExperiments.filter(
    (e) => !["running", "complete"].includes(e.status)
  );

  if (filteredExperiments.length === 0) {
    return (
      <div className="forge-canvas-empty">
        <EmptyIcon />
        <h3>No experiments yet</h3>
        <p>Experiments let you explore parameter spaces across multiple builds</p>
      </div>
    );
  }

  return (
    <div className="forge-experiments-canvas">
      {/* Running experiments */}
      {running.length > 0 && (
        <section className="experiments-section">
          <h3 className="experiments-section-title">
            <span className="section-dot running" />
            Running ({running.length})
          </h3>
          <div className="experiments-grid">
            {running.map((experiment) => (
              <ExperimentCard
                key={experiment.id}
                experiment={experiment}
                selected={experiment.id === selectedId}
                onSelect={() => handleSelect(experiment)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Completed experiments */}
      {completed.length > 0 && (
        <section className="experiments-section">
          <h3 className="experiments-section-title">
            <span className="section-dot completed" />
            Completed ({completed.length})
          </h3>
          <div className="experiments-grid">
            {completed.map((experiment) => (
              <ExperimentCard
                key={experiment.id}
                experiment={experiment}
                selected={experiment.id === selectedId}
                onSelect={() => handleSelect(experiment)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Other experiments */}
      {other.length > 0 && (
        <section className="experiments-section">
          <h3 className="experiments-section-title">
            <span className="section-dot other" />
            Other ({other.length})
          </h3>
          <div className="experiments-grid">
            {other.map((experiment) => (
              <ExperimentCard
                key={experiment.id}
                experiment={experiment}
                selected={experiment.id === selectedId}
                onSelect={() => handleSelect(experiment)}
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

function getStatusColor(status: ExperimentStatus): string {
  switch (status) {
    case "complete":
      return "var(--signal-success)";
    case "running":
      return "var(--signal-active)";
    case "paused":
      return "var(--signal-warning)";
    case "archived":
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

function ExperimentIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M7 14s-1 0-1-1 1-4 5-4 5 3 5 4-1 1-1 1H7zm4-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
      <path fillRule="evenodd" d="M5.216 14A2.238 2.238 0 0 1 5 13c0-1.355.68-2.75 1.936-3.72A6.325 6.325 0 0 0 5 9c-4 0-5 3-5 4s1 1 1 1h4.216z" />
      <path d="M4.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" width="48" height="48" opacity="0.3">
      <circle cx="20" cy="20" r="8" />
      <circle cx="44" cy="20" r="8" />
      <circle cx="32" cy="44" r="8" />
      <path d="M20 28v8h24v-8M32 36v8" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}

export default ExperimentsCanvas;
