import React, { useState, useRef, useEffect, useCallback } from "react";
import type { ClipInfo, AssemblyJob } from "../types";
import { startAssembly, subscribeAssemblyProgress } from "../api";
import { RenderProgress } from "./RenderProgress";
import { colors, buttonAccentStyle } from "./Layout";

interface AssemblyPanelProps {
  slug: string;
  clips: ClipInfo[];
}

export const AssemblyPanel: React.FC<AssemblyPanelProps> = ({
  slug,
  clips,
}) => {
  const [job, setJob] = useState<AssemblyJob | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      unsubRef.current?.();
    };
  }, []);

  const handleAssemble = useCallback(async () => {
    if (clips.length === 0) return;

    unsubRef.current?.();
    unsubRef.current = null;

    // Use the rendered .mp4 filenames corresponding to each clip
    const clipFiles = clips.map((c) => c.file.replace(/\.json$/, ".mp4"));

    try {
      const jobId = await startAssembly(slug, clipFiles);
      setJob({ jobId, progress: 0, status: "assembling" });

      const unsub = subscribeAssemblyProgress(jobId, (data) => {
        setJob(data);
        if (data.status === "complete" || data.status === "error") {
          unsubRef.current?.();
          unsubRef.current = null;
        }
      });

      unsubRef.current = unsub;
    } catch (err) {
      setJob({
        jobId: "",
        progress: 0,
        status: "error",
        error: (err as Error).message,
      });
    }
  }, [slug, clips]);

  return (
    <div
      style={{
        borderTop: `1px solid ${colors.border}`,
        background: colors.surface,
        padding: "10px 16px",
        display: "flex",
        alignItems: "center",
        gap: 12,
      }}
    >
      {/* Clip chips */}
      <div
        style={{
          display: "flex",
          gap: 6,
          flex: 1,
          overflowX: "auto",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontSize: 12,
            color: colors.textMuted,
            whiteSpace: "nowrap",
            marginRight: 4,
          }}
        >
          Clips:
        </span>
        {clips.map((clip, index) => (
          <span
            key={clip.file}
            style={{
              padding: "3px 10px",
              borderRadius: 12,
              background: colors.bg,
              border: `1px solid ${colors.border}`,
              fontSize: 11,
              color: colors.text,
              whiteSpace: "nowrap",
            }}
          >
            {index + 1}. {clip.file.replace(/\.json$/, "")}
          </span>
        ))}
      </div>

      {/* Assembly status / button */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 200 }}>
        {job?.status === "assembling" && (
          <div style={{ width: 180 }}>
            <RenderProgress progress={job.progress} status="assembling" />
          </div>
        )}

        {job?.status === "complete" && (
          <span style={{ fontSize: 12, color: colors.success }}>
            Assembly complete
          </span>
        )}

        {job?.status === "error" && (
          <span style={{ fontSize: 12, color: colors.danger }}>
            {job.error ?? "Assembly failed"}
          </span>
        )}

        <button
          onClick={handleAssemble}
          disabled={clips.length === 0 || job?.status === "assembling"}
          style={{
            ...buttonAccentStyle,
            opacity:
              clips.length === 0 || job?.status === "assembling" ? 0.5 : 1,
            whiteSpace: "nowrap",
          }}
        >
          Assemble All
        </button>
      </div>
    </div>
  );
};
