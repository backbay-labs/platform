/**
 * LensSelector - Topology view switcher
 *
 * Allows switching between different visualization lenses:
 * - Operations (Swimlane)
 * - Monitor (Timeline)
 * - Graph (Network)
 * - Project (Hierarchy)
 * - Resource (Grid)
 *
 * Uses Cyntra sigils for consistent visual language.
 */

import React from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { SigilName } from "@/components/shared/sigils";
import type { LensId, LensConfig } from "./types";

// =============================================================================
// Lens Configurations
// =============================================================================

// Map lenses to Cyntra sigils for visual consistency
const LENS_SIGILS: Record<LensId, SigilName> = {
  operations: "flow",
  monitor: "aperture",
  graph: "neuron",
  project: "cog",
  resource: "hexcore",
};

export const LENS_CONFIGS: LensConfig[] = [
  {
    id: "operations",
    name: "Ops",
    icon: "flow",
    description: "Swimlane view for day-to-day operations",
    topology: "swimlane",
    defaultWidgets: ["runningJobs", "stats"],
    shortcuts: ["1"],
  },
  {
    id: "monitor",
    name: "Monitor",
    icon: "aperture",
    description: "Timeline view for passive monitoring",
    topology: "timeline",
    defaultWidgets: ["activitySparkline", "eventStream"],
    shortcuts: ["2"],
  },
  {
    id: "graph",
    name: "Graph",
    icon: "neuron",
    description: "Network view for exploring relationships",
    topology: "graph",
    defaultWidgets: ["mini-constellation"],
    shortcuts: ["3"],
  },
  {
    id: "project",
    name: "Project",
    icon: "cog",
    description: "Hierarchy view grouped by project/tag",
    topology: "hierarchy",
    defaultWidgets: ["stats", "issueList"],
    shortcuts: ["4"],
  },
  {
    id: "resource",
    name: "Resource",
    icon: "hexcore",
    description: "Grid view for capacity planning",
    topology: "grid",
    defaultWidgets: ["workcell-grid"],
    shortcuts: ["5"],
  },
];

// =============================================================================
// Component
// =============================================================================

interface LensSelectorProps {
  currentLens: LensId;
  onSelectLens: (lens: LensId) => void;
  disabled?: boolean;
  className?: string;
}

export function LensSelector({
  currentLens,
  onSelectLens,
  disabled = false,
  className = "",
}: LensSelectorProps) {
  return (
    <div className={`lens-selector ${className}`}>
      {LENS_CONFIGS.map((lens) => {
        const sigil = LENS_SIGILS[lens.id];
        const isActive = currentLens === lens.id;

        return (
          <button
            key={lens.id}
            className={`lens-btn ${isActive ? "active" : ""}`}
            onClick={() => onSelectLens(lens.id)}
            disabled={disabled}
            title={`${lens.description} (${lens.shortcuts.join(", ")})`}
            aria-current={isActive ? "true" : undefined}
          >
            <span className="lens-btn-icon">
              <SigilIcon name={sigil} size={20} />
            </span>
            <span className="lens-btn-label">{lens.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Horizontal lens tabs (alternative layout)
 */
export function LensTabs({
  currentLens,
  onSelectLens,
  disabled = false,
  className = "",
}: LensSelectorProps) {
  return (
    <div className={`lens-tabs ${className}`}>
      {LENS_CONFIGS.map((lens) => {
        const sigil = LENS_SIGILS[lens.id];
        const isActive = currentLens === lens.id;

        return (
          <button
            key={lens.id}
            className={`lens-tab ${isActive ? "active" : ""}`}
            onClick={() => onSelectLens(lens.id)}
            disabled={disabled}
            title={lens.description}
            aria-current={isActive ? "true" : undefined}
          >
            <span className="lens-tab-icon">
              <SigilIcon name={sigil} size={16} />
            </span>
            <span className="lens-tab-label">{lens.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Get lens config by ID
 */
export function getLensConfig(id: LensId): LensConfig | undefined {
  return LENS_CONFIGS.find((l) => l.id === id);
}

export default LensSelector;
