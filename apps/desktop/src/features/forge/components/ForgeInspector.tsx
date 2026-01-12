/**
 * ForgeInspector - Right panel showing details of selected entity
 *
 * Adapts display based on selection type:
 * - Build: inputs, outputs, logs, metrics
 * - Experiment: builds list, progress, best result
 * - Artifact: preview, metadata, lineage
 * - Deployment: status, endpoint, logs
 * - Storage: contents, usage stats
 */

import type { ReactElement } from "react";
import { useForge } from "../ForgeContext";
import type {
  Build,
  Experiment,
  Artifact,
  Deployment,
  Storage,
  ForgeSelection,
  ProcessStatus,
  ExperimentStatus,
} from "../types";

// =============================================================================
// TYPE GUARDS
// =============================================================================

function isBuildSelection(s: ForgeSelection): s is { type: "build"; id: string } {
  return s.type === "build";
}

function isExperimentSelection(s: ForgeSelection): s is { type: "experiment"; id: string } {
  return s.type === "experiment";
}

function isArtifactSelection(s: ForgeSelection): s is { type: "artifact"; id: string } {
  return s.type === "artifact";
}

function isDeploymentSelection(s: ForgeSelection): s is { type: "deployment"; id: string } {
  return s.type === "deployment";
}

function isStorageSelection(s: ForgeSelection): s is { type: "storage"; id: string } {
  return s.type === "storage";
}

// =============================================================================
// INSPECTOR PANELS
// =============================================================================

interface BuildInspectorProps {
  build: Build;
}

function BuildInspector({ build }: BuildInspectorProps) {
  const statusColor = getProcessStatusColor(build.status);

  return (
    <div className="forge-inspector-content">
      <header className="inspector-header">
        <h3>{build.name}</h3>
        <span className="inspector-badge" style={{ background: statusColor }}>
          {build.status}
        </span>
      </header>

      <section className="inspector-section">
        <h4>Details</h4>
        <dl className="inspector-details">
          <dt>Type</dt>
          <dd>{build.type}</dd>
          <dt>Created</dt>
          <dd>{formatDate(build.createdAt)}</dd>
          {build.completedAt && (
            <>
              <dt>Completed</dt>
              <dd>{formatDate(build.completedAt)}</dd>
            </>
          )}
          {build.generation !== undefined && (
            <>
              <dt>Generation</dt>
              <dd>#{build.generation}</dd>
            </>
          )}
        </dl>
      </section>

      {build.inputs.prompt && (
        <section className="inspector-section">
          <h4>Prompt</h4>
          <div className="inspector-code">{build.inputs.prompt}</div>
        </section>
      )}

      {build.inputs.parameters && Object.keys(build.inputs.parameters).length > 0 && (
        <section className="inspector-section">
          <h4>Parameters</h4>
          <dl className="inspector-details mono">
            {Object.entries(build.inputs.parameters).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{JSON.stringify(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {build.outputs.length > 0 && (
        <section className="inspector-section">
          <h4>Outputs ({build.outputs.length})</h4>
          <ul className="inspector-list">
            {build.outputs.map((ref) => (
              <li key={ref.id} className="inspector-list-item">
                <span className="item-name">{ref.id}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {build.metrics && (
        <section className="inspector-section">
          <h4>Metrics</h4>
          <dl className="inspector-details">
            <dt>Duration</dt>
            <dd>{formatDuration(build.metrics.duration * 1000)}</dd>
            {build.metrics.cost !== undefined && (
              <>
                <dt>Cost</dt>
                <dd>${build.metrics.cost.toFixed(4)}</dd>
              </>
            )}
            {build.metrics.stepsCompleted !== undefined && build.metrics.stepsTotal !== undefined && (
              <>
                <dt>Progress</dt>
                <dd>{build.metrics.stepsCompleted} / {build.metrics.stepsTotal} steps</dd>
              </>
            )}
          </dl>
        </section>
      )}

      {build.error && (
        <section className="inspector-section">
          <h4>Error</h4>
          <div className="inspector-code" style={{ color: 'var(--signal-error)' }}>
            {build.error}
          </div>
        </section>
      )}

      {build.logs.length > 0 && (
        <section className="inspector-section">
          <h4>Logs</h4>
          <div className="inspector-logs">
            {build.logs.slice(-20).map((log, i) => (
              <div key={i} className={`log-entry log-${log.level}`}>
                <span className="log-time">{formatTime(log.timestamp)}</span>
                <span className="log-message">{log.message}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

interface ExperimentInspectorProps {
  experiment: Experiment;
}

function ExperimentInspector({ experiment }: ExperimentInspectorProps) {
  const { getBuildsForExperiment } = useForge();
  const statusColor = getExperimentStatusColor(experiment.status);
  const experimentBuilds = getBuildsForExperiment(experiment.id);

  const completed = experimentBuilds.filter((b) => b.status === "complete").length;
  const total = experimentBuilds.length;

  return (
    <div className="forge-inspector-content">
      <header className="inspector-header">
        <h3>{experiment.name}</h3>
        <span className="inspector-badge" style={{ background: statusColor }}>
          {experiment.status}
        </span>
      </header>

      <section className="inspector-section">
        <h4>Progress</h4>
        <div className="inspector-progress">
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${(completed / Math.max(total, 1)) * 100}%` }}
            />
          </div>
          <span className="progress-text">
            {completed} / {total} builds
          </span>
        </div>
      </section>

      <section className="inspector-section">
        <h4>Configuration</h4>
        <dl className="inspector-details">
          <dt>Strategy</dt>
          <dd>{experiment.strategy}</dd>
          <dt>Generation</dt>
          <dd>{experiment.generation}{experiment.maxGenerations ? ` / ${experiment.maxGenerations}` : ''}</dd>
        </dl>
      </section>

      {experiment.hypothesis && (
        <section className="inspector-section">
          <h4>Hypothesis</h4>
          <div className="inspector-code">{experiment.hypothesis}</div>
        </section>
      )}

      {experiment.searchSpace.length > 0 && (
        <section className="inspector-section">
          <h4>Search Space</h4>
          <pre className="inspector-code">
            {JSON.stringify(experiment.searchSpace, null, 2)}
          </pre>
        </section>
      )}

      {experiment.best && (
        <section className="inspector-section">
          <h4>Best Build</h4>
          <div className="inspector-highlight">
            {experiment.best.id}
          </div>
        </section>
      )}

      <section className="inspector-section">
        <h4>Builds ({experimentBuilds.length})</h4>
        <ul className="inspector-list">
          {experimentBuilds.slice(0, 10).map((build) => (
            <li key={build.id} className="inspector-list-item">
              <span className="item-name">{build.name}</span>
              <span
                className="item-status"
                style={{ color: getProcessStatusColor(build.status) }}
              >
                {build.status}
              </span>
            </li>
          ))}
          {experimentBuilds.length > 10 && (
            <li className="inspector-list-more">
              +{experimentBuilds.length - 10} more
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}

interface ArtifactInspectorProps {
  artifact: Artifact;
}

function ArtifactInspector({ artifact }: ArtifactInspectorProps) {
  const qualityScore = artifact.quality?.fitness;
  const qualityColor = qualityScore
    ? qualityScore >= 0.8
      ? "var(--signal-success)"
      : qualityScore >= 0.5
        ? "var(--signal-warning)"
        : "var(--signal-error)"
    : undefined;

  return (
    <div className="forge-inspector-content">
      <header className="inspector-header">
        <h3>{artifact.name}</h3>
        <span className="inspector-badge format">{artifact.format}</span>
      </header>

      {artifact.thumbnailUrl && (
        <section className="inspector-preview">
          <img src={artifact.thumbnailUrl} alt={artifact.name} />
        </section>
      )}

      <section className="inspector-section">
        <h4>Details</h4>
        <dl className="inspector-details">
          <dt>Type</dt>
          <dd>{artifact.contentType}</dd>
          <dt>Version</dt>
          <dd>v{artifact.version}</dd>
          <dt>Size</dt>
          <dd>{formatBytes(artifact.size)}</dd>
          <dt>Created</dt>
          <dd>{formatDate(artifact.createdAt)}</dd>
        </dl>
      </section>

      <section className="inspector-section">
        <h4>Lineage</h4>
        <dl className="inspector-details mono">
          <dt>Build</dt>
          <dd>{artifact.build.id}</dd>
          {artifact.parents.length > 0 && (
            <>
              <dt>Parents</dt>
              <dd>{artifact.parents.map(p => p.id).join(', ')}</dd>
            </>
          )}
          <dt>Hash</dt>
          <dd>{artifact.hash.slice(0, 12)}...</dd>
        </dl>
      </section>

      {artifact.quality && (
        <section className="inspector-section">
          <h4>Quality Report</h4>
          <dl className="inspector-details">
            <dt>Fitness</dt>
            <dd style={{ color: qualityColor }}>{(artifact.quality.fitness * 100).toFixed(1)}%</dd>
            <dt>Gate</dt>
            <dd>{artifact.quality.gateVerdict}</dd>
          </dl>
          {Object.keys(artifact.quality.criticScores).length > 0 && (
            <div className="inspector-section" style={{ marginTop: 'var(--space-2)' }}>
              <h4>Critic Scores</h4>
              <dl className="inspector-details">
                {Object.entries(artifact.quality.criticScores).map(([name, score]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{(score * 100).toFixed(1)}%</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
      )}

      <section className="inspector-actions">
        <button className="inspector-action-btn primary">
          <DownloadIcon /> Download
        </button>
        <button className="inspector-action-btn">
          <DeployIcon /> Deploy
        </button>
        <button className="inspector-action-btn">
          <ViewIcon /> View
        </button>
      </section>
    </div>
  );
}

interface DeploymentInspectorProps {
  deployment: Deployment;
}

function DeploymentInspector({ deployment }: DeploymentInspectorProps) {
  const statusColor = getProcessStatusColor(deployment.status);

  return (
    <div className="forge-inspector-content">
      <header className="inspector-header">
        <h3>{deployment.name}</h3>
        <span className="inspector-badge" style={{ background: statusColor }}>
          {deployment.status}
        </span>
      </header>

      <section className="inspector-section">
        <h4>Details</h4>
        <dl className="inspector-details">
          <dt>Target</dt>
          <dd>{deployment.target}</dd>
          <dt>Artifacts</dt>
          <dd>{deployment.artifacts.length}</dd>
          <dt>Created</dt>
          <dd>{formatDate(deployment.createdAt)}</dd>
          {deployment.deployedAt && (
            <>
              <dt>Deployed</dt>
              <dd>{formatDate(deployment.deployedAt)}</dd>
            </>
          )}
        </dl>
      </section>

      {deployment.endpoint && (
        <section className="inspector-section">
          <h4>Endpoint</h4>
          <a
            href={deployment.endpoint}
            target="_blank"
            rel="noopener noreferrer"
            className="inspector-link"
          >
            {deployment.endpoint}
          </a>
        </section>
      )}

      {deployment.error && (
        <section className="inspector-section">
          <h4>Error</h4>
          <div className="inspector-code" style={{ color: 'var(--signal-error)' }}>
            {deployment.error}
          </div>
        </section>
      )}

      <section className="inspector-actions">
        {deployment.status === "complete" && (
          <button className="inspector-action-btn destructive">
            <UndeployIcon /> Take Down
          </button>
        )}
        <button className="inspector-action-btn">
          <RefreshIcon /> Redeploy
        </button>
      </section>
    </div>
  );
}

interface StorageInspectorProps {
  storage: Storage;
}

function StorageInspector({ storage }: StorageInspectorProps) {
  const usagePercent = (storage.usage.used / storage.usage.quota) * 100;

  return (
    <div className="forge-inspector-content">
      <header className="inspector-header">
        <h3>{storage.name}</h3>
        <span className="inspector-badge">{storage.type}</span>
      </header>

      <section className="inspector-section">
        <h4>Usage</h4>
        <div className="inspector-progress">
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${usagePercent}%` }}
            />
          </div>
          <span className="progress-text">
            {formatBytes(storage.usage.used)} / {formatBytes(storage.usage.quota)}
          </span>
        </div>
      </section>

      <section className="inspector-section">
        <h4>Details</h4>
        <dl className="inspector-details">
          <dt>Location</dt>
          <dd className="mono">{storage.root}</dd>
          <dt>Artifacts</dt>
          <dd>{storage.artifacts.length}</dd>
          <dt>Status</dt>
          <dd>{storage.connected ? 'Connected' : 'Disconnected'}</dd>
          {storage.lastSyncAt && (
            <>
              <dt>Last Sync</dt>
              <dd>{formatDate(storage.lastSyncAt)}</dd>
            </>
          )}
        </dl>
      </section>

      <section className="inspector-actions">
        <button className="inspector-action-btn">
          <BrowseIcon /> Browse
        </button>
        <button className="inspector-action-btn destructive">
          <CleanupIcon /> Cleanup
        </button>
      </section>
    </div>
  );
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function ForgeInspector() {
  const { state, toggleInspector, pinInspector, getBuild, getExperiment, getArtifact, getDeployment, getStorage } = useForge();
  const { selection, inspectorPinned } = state;

  if (!selection) {
    return (
      <div className="forge-inspector-panel">
        <header className="inspector-panel-header">
          <h3>Inspector</h3>
          <button
            className="inspector-close"
            onClick={() => toggleInspector(false)}
          >
            <CloseIcon />
          </button>
        </header>
        <div className="inspector-empty">
          Select an item to inspect
        </div>
      </div>
    );
  }

  let content: ReactElement | null = null;

  if (isBuildSelection(selection)) {
    const build = getBuild(selection.id);
    if (build) content = <BuildInspector build={build} />;
  } else if (isExperimentSelection(selection)) {
    const experiment = getExperiment(selection.id);
    if (experiment) content = <ExperimentInspector experiment={experiment} />;
  } else if (isArtifactSelection(selection)) {
    const artifact = getArtifact(selection.id);
    if (artifact) content = <ArtifactInspector artifact={artifact} />;
  } else if (isDeploymentSelection(selection)) {
    const deployment = getDeployment(selection.id);
    if (deployment) content = <DeploymentInspector deployment={deployment} />;
  } else if (isStorageSelection(selection)) {
    const storage = getStorage(selection.id);
    if (storage) content = <StorageInspector storage={storage} />;
  }

  return (
    <div className="forge-inspector-panel">
      <header className="inspector-panel-header">
        <h3>Inspector</h3>
        <div className="inspector-controls">
          <button
            className={`inspector-pin ${inspectorPinned ? "pinned" : ""}`}
            onClick={() => pinInspector(!inspectorPinned)}
            title={inspectorPinned ? "Unpin" : "Pin"}
          >
            <PinIcon />
          </button>
          <button
            className="inspector-close"
            onClick={() => toggleInspector(false)}
          >
            <CloseIcon />
          </button>
        </div>
      </header>
      {content || <div className="inspector-empty">Item not found</div>}
    </div>
  );
}

// =============================================================================
// UTILITIES
// =============================================================================

function getProcessStatusColor(status: ProcessStatus): string {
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

function getExperimentStatusColor(status: ExperimentStatus): string {
  switch (status) {
    case "running":
      return "var(--signal-active)";
    case "paused":
      return "var(--signal-warning)";
    case "complete":
      return "var(--signal-success)";
    case "archived":
      return "var(--slate)";
    default:
      return "var(--slate)";
  }
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

// =============================================================================
// ICONS
// =============================================================================

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a5.927 5.927 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707-.195-.195.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a5.922 5.922 0 0 1 1.013.16l3.134-3.133a2.772 2.772 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z" />
      <path d="M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708l3 3z" />
    </svg>
  );
}

function DeployIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M8.5 1.5A1.5 1.5 0 0 1 10 0h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h6c-.314.418-.5.937-.5 1.5v7.793L4.854 6.646a.5.5 0 1 0-.708.708l3.5 3.5a.5.5 0 0 0 .708 0l3.5-3.5a.5.5 0 0 0-.708-.708L8.5 9.293V1.5z" />
    </svg>
  );
}

function ViewIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8zM1.173 8a13.133 13.133 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5c2.12 0 3.879 1.168 5.168 2.457A13.133 13.133 0 0 1 14.828 8c-.058.087-.122.183-.195.288-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5c-2.12 0-3.879-1.168-5.168-2.457A13.134 13.134 0 0 1 1.172 8z" />
      <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0z" />
    </svg>
  );
}

function UndeployIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M8.5 10.5a.5.5 0 0 1-1 0V3.707L5.354 5.854a.5.5 0 1 1-.708-.708l3-3a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1-.708.708L8.5 3.707v6.793z" />
      <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path fillRule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z" />
      <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z" />
    </svg>
  );
}

function BrowseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M1 3.5A1.5 1.5 0 0 1 2.5 2h2.764c.958 0 1.76.56 2.311 1.184C7.985 3.648 8.48 4 9 4h4.5A1.5 1.5 0 0 1 15 5.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 12.5v-9z" />
    </svg>
  );
}

function CleanupIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z" />
      <path fillRule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z" />
    </svg>
  );
}

export default ForgeInspector;
