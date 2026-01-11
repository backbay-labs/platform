/**
 * LensSelector - Topology view switcher
 *
 * Allows switching between different visualization lenses:
 * - Operations (Swimlane)
 * - Monitor (Timeline)
 * - Graph (Network)
 * - Project (Hierarchy)
 * - Resource (Grid)
 */

import React from "react";
import type { LensId, LensConfig } from "./types";

// =============================================================================
// Lens Configurations
// =============================================================================

export const LENS_CONFIGS: LensConfig[] = [
  {
    id: "operations",
    name: "Ops",
    icon: "⚡",
    description: "Swimlane view for day-to-day operations",
    topology: "swimlane",
    defaultWidgets: ["running-jobs", "stats-panel"],
    shortcuts: ["1"],
  },
  {
    id: "monitor",
    name: "Monitor",
    icon: "👁",
    description: "Timeline view for passive monitoring",
    topology: "timeline",
    defaultWidgets: ["activity-sparkline", "event-stream"],
    shortcuts: ["2"],
  },
  {
    id: "graph",
    name: "Graph",
    icon: "🌐",
    description: "Network view for exploring relationships",
    topology: "graph",
    defaultWidgets: ["mini-constellation"],
    shortcuts: ["3"],
  },
  {
    id: "project",
    name: "Project",
    icon: "📁",
    description: "Hierarchy view grouped by project/tag",
    topology: "hierarchy",
    defaultWidgets: ["stats-panel"],
    shortcuts: ["4"],
  },
  {
    id: "resource",
    name: "Resource",
    icon: "📊",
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
      {LENS_CONFIGS.map((lens) => (
        <button
          key={lens.id}
          className={`lens-btn ${currentLens === lens.id ? "active" : ""}`}
          onClick={() => onSelectLens(lens.id)}
          disabled={disabled}
          title={`${lens.description} (${lens.shortcuts.join(", ")})`}
        >
          <span className="lens-btn-icon">{lens.icon}</span>
          <span className="lens-btn-label">{lens.name}</span>
        </button>
      ))}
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
      {LENS_CONFIGS.map((lens) => (
        <button
          key={lens.id}
          className={`lens-tab ${currentLens === lens.id ? "active" : ""}`}
          onClick={() => onSelectLens(lens.id)}
          disabled={disabled}
          title={lens.description}
        >
          <span className="lens-tab-icon">{lens.icon}</span>
          <span className="lens-tab-label">{lens.name}</span>
        </button>
      ))}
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
