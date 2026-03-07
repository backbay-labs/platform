import React from "react";
import { useRenderJob } from "../hooks/useRenderJob";
import { RenderProgress } from "./RenderProgress";
import { buttonAccentStyle, buttonStyle, colors } from "./Layout";

interface RenderButtonProps {
  slug: string;
  file: string;
  compositionType: string;
}

export const RenderButton: React.FC<RenderButtonProps> = ({
  slug,
  file,
  compositionType,
}) => {
  const { progress, status, error, startRender, reset } = useRenderJob();
  const mp4Name = file.replace(/\.json$/, ".mp4");
  const viewUrl = `/api/projects/${encodeURIComponent(slug)}/renders/${encodeURIComponent(mp4Name)}`;

  if (status === "rendering") {
    return (
      <div style={{ width: "100%" }}>
        <RenderProgress progress={progress} status="rendering" />
      </div>
    );
  }

  if (status === "complete") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
        <span style={{ color: colors.success }}>Done</span>
        <a
          href={viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            ...buttonStyle,
            padding: "3px 8px",
            fontSize: 11,
            textDecoration: "none",
            color: colors.accent,
            border: `1px solid ${colors.accent}44`,
          }}
        >
          View
        </a>
        <button
          onClick={() => startRender(slug, file, compositionType)}
          style={{ ...buttonStyle, padding: "3px 8px", fontSize: 11 }}
        >
          Re-render
        </button>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div style={{ fontSize: 12 }}>
        <span style={{ color: colors.danger }}>{error ?? "Render failed"}</span>
        <button
          onClick={reset}
          style={{
            ...buttonAccentStyle,
            padding: "3px 8px",
            fontSize: 11,
            marginLeft: 8,
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => startRender(slug, file, compositionType)}
      style={buttonAccentStyle}
    >
      Render
    </button>
  );
};
