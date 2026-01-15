/**
 * DeploymentsCanvas - View live deployments
 *
 * Shows deployment cards with:
 * - Target indicator (gallery, godot, web, export, cdn)
 * - Status (live, deploying, failed)
 * - Deployed artifact info
 * - URL/endpoint
 * - Quick actions (undeploy, redeploy)
 */

import { useForge } from "../ForgeContext";
import type { Deployment, DeployTarget, ProcessStatus } from "../types";

// =============================================================================
// DEPLOYMENT CARD
// =============================================================================

interface DeploymentCardProps {
  deployment: Deployment;
  selected: boolean;
  onSelect: () => void;
}

function DeploymentCard({ deployment, selected, onSelect }: DeploymentCardProps) {
  const { getArtifact } = useForge();
  const firstArtifactRef = deployment.artifacts[0];
  const artifact = firstArtifactRef ? getArtifact(firstArtifactRef.id) : undefined;
  const statusColor = getStatusColor(deployment.status);
  const isLive = deployment.status === "complete";
  const isDeploying = deployment.status === "running";

  return (
    <div
      className={`forge-deployment-card ${selected ? "selected" : ""} status-${deployment.status}`}
      onClick={onSelect}
    >
      {/* Header */}
      <div className="deployment-card-header">
        <div className="deployment-card-target">
          <TargetIcon target={deployment.target} />
          <span>{deployment.target}</span>
        </div>
        <div
          className={`deployment-card-status ${isLive ? "live" : ""} ${isDeploying ? "pulsing" : ""}`}
          style={{ background: statusColor }}
        >
          {isLive && <span className="live-indicator" />}
        </div>
      </div>

      {/* Content */}
      <div className="deployment-card-content">
        <h4 className="deployment-card-name">{deployment.name}</h4>
        {artifact && (
          <div className="deployment-card-artifact">
            <span className="artifact-type">{artifact.contentType}</span>
            <span className="artifact-version">v{artifact.version}</span>
          </div>
        )}
      </div>

      {/* Endpoint */}
      {deployment.endpoint && (
        <div className="deployment-card-url">
          <LinkIcon />
          <a
            href={deployment.endpoint}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            {truncateUrl(deployment.endpoint)}
          </a>
        </div>
      )}

      {/* Footer */}
      <div className="deployment-card-footer">
        <span className="deployment-card-time">
          {deployment.deployedAt ? formatRelativeTime(deployment.deployedAt) : formatRelativeTime(deployment.updatedAt)}
        </span>
        <span className={`deployment-status-label status-${deployment.status}`}>
          {deployment.status === "complete" ? "LIVE" : deployment.status.toUpperCase()}
        </span>
      </div>
    </div>
  );
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function DeploymentsCanvas() {
  const { filteredDeployments, state, select, toggleInspector } = useForge();
  const selectedId = state.selection?.type === "deployment" ? state.selection.id : null;

  const handleSelect = (deployment: Deployment) => {
    select("deployment", deployment.id);
    toggleInspector(true);
  };

  // Group by target
  const byTarget = filteredDeployments.reduce(
    (acc, deployment) => {
      const target = deployment.target;
      if (!acc[target]) acc[target] = [];
      acc[target].push(deployment);
      return acc;
    },
    {} as Record<string, Deployment[]>
  );

  // Count live deployments
  const liveCount = filteredDeployments.filter((d) => d.status === "complete").length;

  if (filteredDeployments.length === 0) {
    return (
      <div className="forge-canvas-empty">
        <EmptyIcon />
        <h3>No deployments yet</h3>
        <p>Deploy artifacts to make them available</p>
      </div>
    );
  }

  return (
    <div className="forge-deployments-canvas">
      {/* Summary bar */}
      <div className="deployments-summary">
        <div className="summary-stat">
          <span className="stat-value">{liveCount}</span>
          <span className="stat-label">live</span>
        </div>
        <div className="summary-stat">
          <span className="stat-value">{filteredDeployments.length}</span>
          <span className="stat-label">total</span>
        </div>
      </div>

      {/* By target */}
      {Object.entries(byTarget).map(([target, deployments]) => (
        <section key={target} className="deployments-section">
          <h3 className="deployments-section-title">
            <TargetIcon target={target as DeployTarget} />
            {target} ({deployments.length})
          </h3>
          <div className="deployments-grid">
            {deployments.map((deployment) => (
              <DeploymentCard
                key={deployment.id}
                deployment={deployment}
                selected={deployment.id === selectedId}
                onSelect={() => handleSelect(deployment)}
              />
            ))}
          </div>
        </section>
      ))}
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

function truncateUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname;
    if (path.length > 30) {
      return parsed.host + "/..." + path.slice(-20);
    }
    return parsed.host + path;
  } catch {
    return url.length > 40 ? url.slice(0, 37) + "..." : url;
  }
}

// =============================================================================
// ICONS
// =============================================================================

function TargetIcon({ target }: { target: DeployTarget }) {
  switch (target) {
    case "gallery":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8zM1.173 8a13.133 13.133 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5c2.12 0 3.879 1.168 5.168 2.457A13.133 13.133 0 0 1 14.828 8c-.058.087-.122.183-.195.288-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5c-2.12 0-3.879-1.168-5.168-2.457A13.134 13.134 0 0 1 1.172 8z" />
          <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" />
        </svg>
      );
    case "godot":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M8 1a2 2 0 0 1 2 2v1h3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3V3a2 2 0 0 1 2-2zm0 1a1 1 0 0 0-1 1v1h2V3a1 1 0 0 0-1-1z" />
        </svg>
      );
    case "web":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm7.5-6.923c-.67.204-1.335.82-1.887 1.855A7.97 7.97 0 0 0 5.145 4H7.5V1.077zM4.09 4a9.267 9.267 0 0 1 .64-1.539 6.7 6.7 0 0 1 .597-.933A7.025 7.025 0 0 0 2.255 4H4.09zm-.582 3.5c.03-.877.138-1.718.312-2.5H1.674a6.958 6.958 0 0 0-.656 2.5h2.49zM4.847 5a12.5 12.5 0 0 0-.338 2.5H7.5V5H4.847zM8.5 5v2.5h2.99a12.495 12.495 0 0 0-.337-2.5H8.5zM4.51 8.5a12.5 12.5 0 0 0 .337 2.5H7.5V8.5H4.51zm3.99 0V11h2.653c.187-.765.306-1.608.338-2.5H8.5zM5.145 12c.138.386.295.744.468 1.068.552 1.035 1.218 1.65 1.887 1.855V12H5.145zm.182 2.472a6.696 6.696 0 0 1-.597-.933A9.268 9.268 0 0 1 4.09 12H2.255a7.024 7.024 0 0 0 3.072 2.472zM3.82 11a13.652 13.652 0 0 1-.312-2.5h-2.49c.062.89.291 1.733.656 2.5H3.82zm6.853 3.472A7.024 7.024 0 0 0 13.745 12H11.91a9.27 9.27 0 0 1-.64 1.539 6.688 6.688 0 0 1-.597.933zM8.5 12v2.923c.67-.204 1.335-.82 1.887-1.855.173-.324.33-.682.468-1.068H8.5zm3.68-1h2.146c.365-.767.594-1.61.656-2.5h-2.49a13.65 13.65 0 0 1-.312 2.5zm2.802-3.5a6.959 6.959 0 0 0-.656-2.5H12.18c.174.782.282 1.623.312 2.5h2.49zM11.27 2.461c.247.464.462.98.64 1.539h1.835a7.024 7.024 0 0 0-3.072-2.472c.218.284.418.598.597.933zM10.855 4a7.966 7.966 0 0 0-.468-1.068C9.835 1.897 9.17 1.282 8.5 1.077V4h2.355z" />
        </svg>
      );
    case "export":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M1 3.5A1.5 1.5 0 0 1 2.5 2h2.764c.958 0 1.76.56 2.311 1.184C7.985 3.648 8.48 4 9 4h4.5A1.5 1.5 0 0 1 15 5.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 12.5v-9z" />
        </svg>
      );
    case "cdn":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M4.406 3.342A5.53 5.53 0 0 1 8 2c2.69 0 4.923 2 5.166 4.579C14.758 6.804 16 8.137 16 9.773 16 11.569 14.502 13 12.687 13H3.781C1.708 13 0 11.366 0 9.318c0-1.763 1.266-3.223 2.942-3.593.143-.863.698-1.723 1.464-2.383z" />
        </svg>
      );
    default:
      return null;
  }
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M4.715 6.542 3.343 7.914a3 3 0 1 0 4.243 4.243l1.828-1.829A3 3 0 0 0 8.586 5.5L8 6.086a1.002 1.002 0 0 0-.154.199 2 2 0 0 1 .861 3.337L6.88 11.45a2 2 0 1 1-2.83-2.83l.793-.792a4.018 4.018 0 0 1-.128-1.287z" />
      <path d="M6.586 4.672A3 3 0 0 0 7.414 9.5l.775-.776a2 2 0 0 1-.896-3.346L9.12 3.55a2 2 0 1 1 2.83 2.83l-.793.792c.112.42.155.855.128 1.287l1.372-1.372a3 3 0 1 0-4.243-4.243L6.586 4.672z" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" width="48" height="48" opacity="0.3">
      <path d="M32 8L8 20v24l24 12 24-12V20L32 8zm0 4l20 10v20L32 52 12 42V22l20-10z" />
      <path d="M24 28l8 4 8-4M32 32v12" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}

export default DeploymentsCanvas;
