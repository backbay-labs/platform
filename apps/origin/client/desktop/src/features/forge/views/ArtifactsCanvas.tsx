/**
 * ArtifactsCanvas - Browse versioned outputs
 *
 * Shows artifact cards with:
 * - Thumbnail preview
 * - Name, contentType, version
 * - Format badge
 * - Quality score
 * - Quick actions (download, deploy, view)
 */

import { useForge } from "../ForgeContext";
import type { Artifact, ContentType } from "../types";

// =============================================================================
// ARTIFACT CARD
// =============================================================================

interface ArtifactCardProps {
  artifact: Artifact;
  selected: boolean;
  onSelect: () => void;
}

function ArtifactCard({ artifact, selected, onSelect }: ArtifactCardProps) {
  const qualityScore = artifact.quality?.fitness;
  const qualityColor = qualityScore
    ? qualityScore >= 0.8
      ? "var(--signal-success)"
      : qualityScore >= 0.5
        ? "var(--signal-warning)"
        : "var(--signal-error)"
    : undefined;
  const isHighQuality = qualityScore !== undefined && qualityScore >= 0.8;

  return (
    <div
      className={`forge-artifact-card ${selected ? "selected" : ""} ${isHighQuality ? "high-quality" : ""}`}
      onClick={onSelect}
    >
      {/* Thumbnail */}
      <div className="artifact-card-thumbnail">
        {artifact.thumbnailUrl ? (
          <img src={artifact.thumbnailUrl} alt={artifact.name} />
        ) : (
          <div className="artifact-placeholder">
            <FormatIcon format={artifact.format} />
          </div>
        )}
        <span className="artifact-format-badge">{artifact.format}</span>
      </div>

      {/* Content */}
      <div className="artifact-card-content">
        <h4 className="artifact-card-name">{artifact.name}</h4>
        <div className="artifact-card-meta">
          <span className="artifact-type">{artifact.contentType}</span>
          <span className="artifact-version">v{artifact.version}</span>
        </div>
      </div>

      {/* Footer */}
      <div className="artifact-card-footer">
        <span className="artifact-size">{formatBytes(artifact.size)}</span>
        {qualityScore !== undefined && (
          <span
            className="artifact-quality"
            style={{ color: qualityColor }}
          >
            {Math.round(qualityScore * 100)}%
          </span>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function ArtifactsCanvas() {
  const { filteredArtifacts, state, select, toggleInspector } = useForge();
  const selectedId = state.selection?.type === "artifact" ? state.selection.id : null;

  const handleSelect = (artifact: Artifact) => {
    select("artifact", artifact.id);
    toggleInspector(true);
  };

  if (filteredArtifacts.length === 0) {
    return (
      <div className="forge-canvas-empty">
        <EmptyIcon />
        <h3>No artifacts yet</h3>
        <p>Artifacts are created when builds complete successfully</p>
      </div>
    );
  }

  // Group by contentType
  const byType = filteredArtifacts.reduce(
    (acc, artifact) => {
      const type = artifact.contentType;
      if (!acc[type]) acc[type] = [];
      acc[type].push(artifact);
      return acc;
    },
    {} as Record<ContentType, Artifact[]>
  );

  return (
    <div className="forge-artifacts-canvas">
      {Object.entries(byType).map(([type, artifacts]) => (
        <section key={type} className="artifacts-section">
          <h3 className="artifacts-section-title">
            <TypeIcon type={type} />
            {type} ({artifacts.length})
          </h3>
          <div className="artifacts-grid">
            {artifacts.map((artifact) => (
              <ArtifactCard
                key={artifact.id}
                artifact={artifact}
                selected={artifact.id === selectedId}
                onSelect={() => handleSelect(artifact)}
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

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

// =============================================================================
// ICONS
// =============================================================================

function FormatIcon({ format }: { format: string }) {
  const icon = FORMAT_ICONS[format] || "📄";
  return <span className="format-icon">{icon}</span>;
}

const FORMAT_ICONS: Record<string, string> = {
  glb: "🎮",
  blend: "🎨",
  png: "🖼️",
  json: "📋",
  yaml: "⚙️",
  zip: "📦",
};

function TypeIcon({ type }: { type: string }) {
  return (
    <span className={`type-icon type-${type}`}>
      {type.charAt(0).toUpperCase()}
    </span>
  );
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" width="48" height="48" opacity="0.3">
      <path d="M32 4L4 16v32l28 12 28-12V16L32 4zm0 4l22 9.5v24L32 51 10 41.5v-24L32 8z" />
      <path d="M32 51V27M10 17.5L32 27l22-9.5" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}

export default ArtifactsCanvas;
