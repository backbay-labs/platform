import React from "react";
import { colors, selectStyle } from "./Layout";

interface ProjectSelectorProps {
  projects: string[];
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}

export const ProjectSelector: React.FC<ProjectSelectorProps> = ({
  projects,
  selectedSlug,
  onSelect,
}) => {
  return (
    <select
      value={selectedSlug ?? ""}
      onChange={(e) => onSelect(e.target.value)}
      style={{
        ...selectStyle,
        width: 240,
        borderColor: colors.accent,
        fontSize: 14,
      }}
    >
      <option value="" disabled>
        Select a project...
      </option>
      {projects.map((slug) => (
        <option key={slug} value={slug}>
          {slug}
        </option>
      ))}
    </select>
  );
};
