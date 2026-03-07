import React from "react";
import { colors } from "./Layout";

interface RenderProgressProps {
  progress: number;
  status: string;
}

export const RenderProgress: React.FC<RenderProgressProps> = ({
  progress,
  status,
}) => {
  const clampedProgress = Math.min(100, Math.max(0, progress));

  return (
    <div style={{ width: "100%" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 11,
          color: colors.textMuted,
          marginBottom: 4,
        }}
      >
        <span>{status === "complete" ? "Complete" : "Rendering..."}</span>
        <span>{Math.round(clampedProgress)}%</span>
      </div>
      <div
        style={{
          width: "100%",
          height: 6,
          background: colors.bg,
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${clampedProgress}%`,
            height: "100%",
            background:
              status === "error"
                ? colors.danger
                : status === "complete"
                  ? colors.success
                  : colors.accent,
            borderRadius: 3,
            transition: "width 0.3s ease",
          }}
        />
      </div>
    </div>
  );
};
