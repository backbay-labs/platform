/**
 * StorageCanvas - View storage locations and capacity
 *
 * Shows storage cards with:
 * - Location name and type
 * - Capacity usage bar
 * - Artifact count
 * - Quick actions (browse, cleanup)
 */

import { useForge } from "../ForgeContext";
import type { Storage } from "../types";

// =============================================================================
// STORAGE CARD
// =============================================================================

interface StorageCardProps {
  storage: Storage;
  selected: boolean;
  onSelect: () => void;
}

function StorageCard({ storage, selected, onSelect }: StorageCardProps) {
  const usagePercent = storage.usage.quota > 0
    ? (storage.usage.used / storage.usage.quota) * 100
    : 0;
  const usageColor =
    usagePercent >= 90
      ? "var(--signal-error)"
      : usagePercent >= 70
        ? "var(--signal-warning)"
        : "var(--signal-success)";

  return (
    <div
      className={`forge-storage-card ${selected ? "selected" : ""}`}
      onClick={onSelect}
    >
      {/* Header */}
      <div className="storage-card-header">
        <div className="storage-card-type">
          <StorageTypeIcon type={storage.type} />
          <span>{storage.type}</span>
        </div>
        <span className={`storage-status ${storage.connected ? "connected" : "disconnected"}`}>
          {storage.connected ? "Connected" : "Disconnected"}
        </span>
      </div>

      {/* Content */}
      <div className="storage-card-content">
        <h4 className="storage-card-name">{storage.name}</h4>
        <p className="storage-card-path">{storage.root}</p>
      </div>

      {/* Usage */}
      <div className="storage-card-usage">
        <div className="usage-bar">
          <div
            className="usage-fill"
            style={{
              width: `${usagePercent}%`,
              background: usageColor,
            }}
          />
        </div>
        <div className="usage-labels">
          <span className="usage-used">{formatBytes(storage.usage.used)}</span>
          <span className="usage-capacity">
            / {formatBytes(storage.usage.quota)}
          </span>
          <span className="usage-percent" style={{ color: usageColor }}>
            {Math.round(usagePercent)}%
          </span>
        </div>
      </div>

      {/* Stats */}
      <div className="storage-card-stats">
        <div className="stat">
          <span className="stat-value">{storage.artifacts.length}</span>
          <span className="stat-label">artifacts</span>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function StorageCanvas() {
  const { filteredStorages, state, select, toggleInspector } = useForge();
  const selectedId = state.selection?.type === "storage" ? state.selection.id : null;

  const handleSelect = (storage: Storage) => {
    select("storage", storage.id);
    toggleInspector(true);
  };

  // Calculate totals
  const totalUsed = filteredStorages.reduce((sum: number, s: Storage) => sum + s.usage.used, 0);
  const totalCapacity = filteredStorages.reduce((sum: number, s: Storage) => sum + s.usage.quota, 0);
  const totalArtifacts = filteredStorages.reduce((sum: number, s: Storage) => sum + s.artifacts.length, 0);
  const overallUsage = totalCapacity > 0 ? (totalUsed / totalCapacity) * 100 : 0;

  if (filteredStorages.length === 0) {
    return (
      <div className="forge-canvas-empty">
        <EmptyIcon />
        <h3>No storage locations</h3>
        <p>Storage locations are configured in your project settings</p>
      </div>
    );
  }

  return (
    <div className="forge-storage-canvas">
      {/* Summary */}
      <div className="storage-summary">
        <div className="summary-card">
          <h4>Total Storage</h4>
          <div className="summary-usage">
            <div className="usage-bar large">
              <div
                className="usage-fill"
                style={{
                  width: `${overallUsage}%`,
                  background:
                    overallUsage >= 90
                      ? "var(--signal-error)"
                      : overallUsage >= 70
                        ? "var(--signal-warning)"
                        : "var(--signal-success)",
                }}
              />
            </div>
            <div className="usage-text">
              <span className="used">{formatBytes(totalUsed)}</span>
              <span className="separator">/</span>
              <span className="capacity">{formatBytes(totalCapacity)}</span>
            </div>
          </div>
        </div>
        <div className="summary-stats">
          <div className="stat">
            <span className="stat-value">{filteredStorages.length}</span>
            <span className="stat-label">locations</span>
          </div>
          <div className="stat">
            <span className="stat-value">{totalArtifacts}</span>
            <span className="stat-label">artifacts</span>
          </div>
        </div>
      </div>

      {/* Storage cards */}
      <div className="storage-grid">
        {filteredStorages.map((storage: Storage) => (
          <StorageCard
            key={storage.id}
            storage={storage}
            selected={storage.id === selectedId}
            onSelect={() => handleSelect(storage)}
          />
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// UTILITIES
// =============================================================================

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

function StorageTypeIcon({ type }: { type: string }) {
  switch (type) {
    case "local":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M3 2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V2zm2-1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H5z" />
          <path d="M5 3h6v2H5V3zm0 4h6v2H5V7z" />
        </svg>
      );
    case "s3":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M8.186 1.113a.5.5 0 0 0-.372 0L1.846 3.5 8 5.961 14.154 3.5 8.186 1.113zM15 4.239l-6.5 2.6v7.922l6.5-2.6V4.24zM7.5 14.762V6.838L1 4.239v7.923l6.5 2.6z" />
        </svg>
      );
    case "git-lfs":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M15.698 7.287 8.712.302a1.03 1.03 0 0 0-1.457 0l-1.45 1.45 1.84 1.84a1.223 1.223 0 0 1 1.55 1.56l1.773 1.774a1.224 1.224 0 0 1 1.267 2.025 1.226 1.226 0 0 1-2.002-1.334L8.58 5.963v4.353a1.226 1.226 0 1 1-1.008-.036V5.887a1.226 1.226 0 0 1-.666-1.608L5.093 2.465l-4.79 4.79a1.03 1.03 0 0 0 0 1.457l6.986 6.986a1.03 1.03 0 0 0 1.457 0l6.953-6.953a1.031 1.031 0 0 0 0-1.457" />
        </svg>
      );
    case "cdn":
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M4.406 3.342A5.53 5.53 0 0 1 8 2c2.69 0 4.923 2 5.166 4.579C14.758 6.804 16 8.137 16 9.773 16 11.569 14.502 13 12.687 13H3.781C1.708 13 0 11.366 0 9.318c0-1.763 1.266-3.223 2.942-3.593.143-.863.698-1.723 1.464-2.383z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
          <path d="M4.5 3h7a.5.5 0 0 1 0 1h-7a.5.5 0 0 1 0-1zM0 1a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V1zm0 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V7zm0 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1v-2z" />
        </svg>
      );
  }
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" width="48" height="48" opacity="0.3">
      <rect x="8" y="8" width="48" height="12" rx="2" />
      <rect x="8" y="26" width="48" height="12" rx="2" />
      <rect x="8" y="44" width="48" height="12" rx="2" />
    </svg>
  );
}

export default StorageCanvas;
