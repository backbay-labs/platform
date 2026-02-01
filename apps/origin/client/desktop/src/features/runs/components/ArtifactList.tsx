/**
 * ArtifactList - List of artifacts for a run
 */
import React from "react";
import { Badge } from "@/components/ui";
import type { ArtifactInfo } from "@/types";

interface ArtifactListProps {
  artifacts: ArtifactInfo[];
  activeArtifactRelPath: string | null;
  onSelectArtifact: (relPath: string) => void;
}

export function ArtifactList({
  artifacts,
  activeArtifactRelPath,
  onSelectArtifact,
}: ArtifactListProps) {
  return (
    <div className="run-panel">
      <div className="run-panel-header">
        <div className="run-panel-title">Artifacts</div>
        <Badge status={artifacts.length > 0 ? "success" : "ready"}>
          {artifacts.length}
        </Badge>
      </div>

      <div className="run-artifact-list" role="listbox" aria-label="Artifacts">
        {artifacts.length === 0 && (
          <div className="runs-list-empty">No artifacts found.</div>
        )}
        {artifacts.map((artifact) => (
          <button
            key={artifact.relPath}
            type="button"
            role="option"
            className="run-artifact-item"
            data-active={artifact.relPath === activeArtifactRelPath}
            aria-selected={artifact.relPath === activeArtifactRelPath}
            onClick={() => onSelectArtifact(artifact.relPath)}
          >
            <div className="run-artifact-title">{artifact.relPath}</div>
            <div className="run-artifact-meta">
              {artifact.kind} · {artifact.sizeBytes.toLocaleString()} bytes
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
