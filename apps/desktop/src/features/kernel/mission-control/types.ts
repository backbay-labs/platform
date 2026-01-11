/**
 * Mission Control Type Definitions
 *
 * Core abstractions for the Kernel Mission Control system:
 * - Lens: Topology + Layout configuration
 * - Cockpit: Swarm control surface
 * - Widget: Composable UI units
 * - Adaptation: Context-aware UI rules
 */

import type { BeadsIssue, KernelWorkcell } from "@/types";

// =============================================================================
// Lens Types (Topology)
// =============================================================================

export type LensId = "operations" | "monitor" | "graph" | "project" | "resource";

export interface LensConfig {
  id: LensId;
  name: string;
  icon: string;
  description: string;
  topology: TopologyType;
  defaultWidgets: WidgetId[];
  shortcuts: string[];
}

export type TopologyType =
  | "swimlane"    // Columns by status
  | "timeline"    // Temporal arrangement
  | "graph"       // Force-directed network
  | "hierarchy"   // Project/tag grouping
  | "grid";       // Utilization grid

// =============================================================================
// Cockpit Types (Control Surface)
// =============================================================================

export type RunMode = "idle" | "once" | "watch";
export type Parallelism = 1 | 2 | 3 | 4 | 5;

export interface CockpitState {
  // Execution controls
  runMode: RunMode;
  isRunning: boolean;

  // Throttle
  parallelism: Parallelism;

  // Quality vs Speed (0 = fast, 1 = thorough)
  qualityBias: number;

  // Focus
  focusFilter: string | null;
  toolchainOverride: string | null;

  // Modes
  speculateEnabled: boolean;
  autoRetry: boolean;
  aggressiveMode: boolean;
}

export interface CockpitActions {
  setRunMode: (mode: RunMode) => void;
  runOnce: () => void;
  runWatch: () => void;
  stop: () => void;
  setParallelism: (p: Parallelism) => void;
  setQualityBias: (bias: number) => void;
  setFocusFilter: (filter: string | null) => void;
  setToolchainOverride: (toolchain: string | null) => void;
  toggleSpeculate: () => void;
  toggleAutoRetry: () => void;
  toggleAggressiveMode: () => void;
}

// =============================================================================
// Widget Types
// =============================================================================

export type WidgetId =
  // Core widgets (implemented)
  | "stats"
  | "runningJobs"
  | "eventStream"
  | "issueList"
  | "activitySparkline"
  // Extended widgets (planned)
  | "workcell-grid"
  | "artifact-browser"
  | "mini-constellation"
  | "progress-ring"
  | "failure-summary"
  | "speculation-grid"
  | "render-queue"
  | "critic-scores"
  | "test-status"
  | "run-suggestions"
  | "quick-actions"
  | "issue-inspector"
  | "workcell-inspector"
  | "output-stream";

export type WidgetPosition =
  | "banner"      // Top alert area
  | "sidebar"     // Left or right dock
  | "main"        // Center canvas overlay
  | "drawer"      // Bottom drawer
  | "inspector"   // Right inspector panel
  | "floating";   // Floating overlay

export type WidgetSize = "small" | "medium" | "large" | "flex";

export interface WidgetConfig {
  id: WidgetId;
  position: WidgetPosition;
  size: WidgetSize;
  priority: number;
  props?: Record<string, unknown>;
}

export interface WidgetInstance extends WidgetConfig {
  instanceId: string;
  visible: boolean;
}

// =============================================================================
// Adaptation Types
// =============================================================================

/**
 * Rule for determining when to show a widget
 */
export interface AdaptationRule {
  id: string;
  condition: (context: AdaptationContext) => boolean;
  widgetId: WidgetId;
  priority: number;
  position: "sidebar" | "banner" | "inspector" | "floating";
}

/**
 * Context passed to adaptation rules for evaluation
 */
export interface AdaptationContext {
  // Current lens
  currentLens: LensId;

  // Issue counts
  issueCount: number;
  readyCount: number;
  runningCount: number;
  failedCount: number;
  doneCount: number;

  // Workcell state
  workcellCount: number;
  activeWorkcellCount: number;
  idleWorkcellCount: number;

  // Activity
  recentEventCount: number;
}

// =============================================================================
// Swimlane Types
// =============================================================================

export type SwimlaneLane = "ready" | "running" | "verifying" | "done" | "failed";

export interface SwimlaneColumn {
  id: SwimlaneLane;
  label: string;
  color: string;
  issues: BeadsIssue[];
  workcells: KernelWorkcell[];
}

export interface SwimlaneNode {
  id: string;
  type: "issue" | "workcell";
  issue: BeadsIssue;
  workcell?: KernelWorkcell;
  lane: SwimlaneLane;
  toolchain: string | null;
  progress: number;
}

// =============================================================================
// Mission Control State
// =============================================================================

export interface MissionControlState {
  // Current lens
  currentLens: LensId;

  // Cockpit
  cockpit: CockpitState;

  // Widgets
  activeWidgets: WidgetInstance[];

  // Selection
  selectedIssueId: string | null;
  selectedWorkcellId: string | null;
  hoveredNodeId: string | null;

  // UI state
  inspectorOpen: boolean;
  inspectorTab: "issue" | "workcell" | "output";
}

export type MissionControlAction =
  | { type: "SET_LENS"; lens: LensId }
  | { type: "SET_COCKPIT"; cockpit: Partial<CockpitState> }
  | { type: "SELECT_ISSUE"; issueId: string | null }
  | { type: "SELECT_WORKCELL"; workcellId: string | null }
  | { type: "HOVER_NODE"; nodeId: string | null }
  | { type: "TOGGLE_INSPECTOR" }
  | { type: "SET_INSPECTOR_TAB"; tab: "issue" | "workcell" | "output" }
  | { type: "ADD_WIDGET"; widget: WidgetConfig }
  | { type: "REMOVE_WIDGET"; widgetId: string }
  | { type: "RESET" };
