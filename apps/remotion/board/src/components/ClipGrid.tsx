import React from "react";
import type { ClipInfo } from "../types";
import { ClipCard } from "./ClipCard";

interface ClipGridProps {
  clips: ClipInfo[];
  slug: string;
  onEdit: (clip: ClipInfo) => void;
  onDiff: (clip: ClipInfo) => void;
}

export const ClipGrid: React.FC<ClipGridProps> = ({
  clips,
  slug,
  onEdit,
  onDiff,
}) => {
  if (clips.length === 0) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 200,
          color: "#8a8a8f",
          fontSize: 14,
        }}
      >
        No clips found in this project.
      </div>
    );
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 16,
        padding: 16,
      }}
    >
      {clips.map((clip) => (
        <ClipCard
          key={clip.file}
          clip={clip}
          slug={slug}
          onEdit={onEdit}
          onDiff={onDiff}
        />
      ))}
    </div>
  );
};
