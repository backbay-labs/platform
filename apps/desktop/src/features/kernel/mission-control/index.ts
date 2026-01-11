/**
 * Mission Control - Kernel Mission Control system
 *
 * A multi-topology platform for visualizing and controlling the Cyntra kernel:
 * - Lenses: Different ways to view kernel state (swimlane, graph, timeline, etc.)
 * - Cockpit: Direct control surface for steering the swarm
 * - Widgets: Contextual UI components that adapt to state
 */

// Main component
export { MissionControl } from "./MissionControl";

// Topologies
export { SwimlaneTopology } from "./SwimlaneTopology";

// Controls
export { Cockpit, CockpitCompact } from "./Cockpit";
export { LensSelector, LensTabs, LENS_CONFIGS, getLensConfig } from "./LensSelector";

// Widgets
export { RunningJobsWidget } from "./widgets";

// State management
export { useMissionControl } from "./useMissionControl";

// Types
export type {
  // Lens
  LensId,
  LensConfig,
  TopologyType,
  // Cockpit
  CockpitState,
  CockpitActions,
  RunMode,
  Parallelism,
  // Widget
  WidgetId,
  WidgetConfig,
  WidgetInstance,
  WidgetPosition,
  WidgetSize,
  // Swimlane
  SwimlaneLane,
  SwimlaneColumn,
  SwimlaneNode,
  // Adaptation
  AdaptationRule,
  AdaptationContext,
  // State
  MissionControlState,
  MissionControlAction,
} from "./types";
