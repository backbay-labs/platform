/**
 * ArtifactPreview - Preview panel for artifacts
 */
import React from "react";
import type { ArtifactInfo } from "@/types";

interface ArtifactPreviewProps {
  artifact: ArtifactInfo | null;
  artifactUrl: string | null;
  artifactText: string | null;
  isLoading?: boolean;
}

export function ArtifactPreview({
  artifact,
  artifactUrl,
  artifactText,
  isLoading = false,
}: ArtifactPreviewProps) {
  return (
    <div className="run-panel">
      <div className="run-panel-header">
        <div className="run-panel-title">Preview</div>
        {artifact && <div className="run-panel-subtitle">{artifact.kind}</div>}
      </div>

      {!artifact && (
        <div className="runs-empty-text">Select an artifact to preview.</div>
      )}

      {artifact && (
        <div className="run-preview">
          <div className="run-preview-title">{artifact.relPath}</div>
          <div className="run-preview-meta">
            {artifact.kind} · {artifact.sizeBytes.toLocaleString()} bytes
          </div>

          {artifact.kind === "image" && artifactUrl && (
            <img
              src={artifactUrl}
              alt={artifact.relPath}
              className="run-preview-image"
              loading="lazy"
            />
          )}

          {(artifact.kind === "json" ||
            artifact.kind === "text" ||
            artifact.kind === "html") && (
            <pre className="run-preformatted">
              {isLoading ? "Loading..." : (artifactText ?? "No content")}
            </pre>
          )}

          {artifactUrl && (
            <a
              className="run-link"
              href={artifactUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open Artifact
            </a>
          )}
        </div>
      )}
    </div>
  );
}
