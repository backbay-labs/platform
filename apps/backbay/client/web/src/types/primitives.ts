/**
 * Lens + Console Primitives
 *
 * Core signal/action vocabulary for progressive-disclosure UI.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

// -----------------------------------------------------------------------------
// Signals (0.0 - 1.0 numeric range)
// -----------------------------------------------------------------------------

/** Signal values are normalized 0.0 to 1.0 */
export type SignalValue = number;

/** Core signal set for nodes and edges */
export interface Signals {
  /** How time-sensitive (due dates, SLAs, overdue) */
  urgency: SignalValue;
  /** How reliable (confirmations, low churn, verified runs) */
  confidence: SignalValue;
  /** How far plan and reality diverge */
  drift: SignalValue;
  /** How much work remains (open subtasks, estimates) */
  effort: SignalValue;
  /** User attention (hover, select, dwell) - decays quickly */
  focus: SignalValue;
  /** Resource pressure (run cost, latency, usage) */
  cost: SignalValue;
}

/** Derived signals computed from base signals */
export interface DerivedSignals {
  /** Risk = urgency * (1 - confidence) */
  risk: SignalValue;
}

/** Complete signal map for a node or edge */
export type SignalMap = Signals & DerivedSignals;

/** Default signal values (calm state) */
export const DEFAULT_SIGNALS: Signals = {
  urgency: 0,
  confidence: 1,
  drift: 0,
  effort: 0,
  focus: 0,
  cost: 0,
};

// -----------------------------------------------------------------------------
// Status (Discrete state, not a signal)
// -----------------------------------------------------------------------------

/** Discrete status states for nodes */
export type NodeStatus = 'ok' | 'running' | 'failed' | 'stale';

/** Status should override signal-driven visuals when it implies failure or active work */
export interface StatusInfo {
  status: NodeStatus;
  /** Optional message explaining the status */
  message?: string;
  /** Timestamp of last status change */
  since?: number;
}

// -----------------------------------------------------------------------------
// Drift Model
// -----------------------------------------------------------------------------

/** Inputs for drift computation */
export interface DriftInputs {
  /** Similarity between plan revision and current (0-1, 1 = identical) */
  planSimilarity: SignalValue;
  /** Similarity between last run output and current (0-1, optional) */
  runSimilarity?: SignalValue;
  /** Age of last run in milliseconds */
  runAgeMs?: number;
  /** Threshold for staleness in milliseconds (default 24h) */
  staleThresholdMs?: number;
}

/** Drift computation weights (must sum to 1.0) */
export const DRIFT_WEIGHTS = {
  planDelta: 0.6,
  runDelta: 0.3,
  staleness: 0.1,
} as const;

/** Default stale threshold: 24 hours */
export const DEFAULT_STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000;

// -----------------------------------------------------------------------------
// Actions
// -----------------------------------------------------------------------------

/** Available actions in the UI */
export type ActionType =
  | 'focus'
  | 'pin'
  | 'link'
  | 'split'
  | 'resolve'
  | 'defer'
  | 'rerun'
  | 'annotate';

/** Action metadata */
export interface Action {
  type: ActionType;
  /** Target node or edge ID */
  targetId: string;
  /** Secondary target for link actions */
  targetId2?: string;
  /** Timestamp of action */
  timestamp: number;
  /** User who performed the action */
  userId?: string;
}

/** Default keyboard shortcuts */
export const ACTION_SHORTCUTS: Record<ActionType, string> = {
  focus: 'click',
  pin: 'p',
  link: 'l',
  split: 's',
  resolve: 'r',
  defer: 'd',
  rerun: 'Enter',
  annotate: 'c',
};

// -----------------------------------------------------------------------------
// Disclosure Layers
// -----------------------------------------------------------------------------

/** Progressive disclosure levels */
export type DisclosureLayer = 'L0' | 'L1' | 'L2' | 'L3';

/** Disclosure layer configuration */
export interface DisclosureConfig {
  /** L1 hover dwell time in ms (default 700ms) */
  hoverDwellMs: number;
  /** Max nodes to highlight at L0 */
  maxGlanceNodes: number;
  /** Max hops to show at L2 focus */
  focusHops: number;
  /** Max actionable items in console */
  maxConsoleActions: number;
}

/** Default disclosure configuration */
export const DEFAULT_DISCLOSURE_CONFIG: DisclosureConfig = {
  hoverDwellMs: 700,
  maxGlanceNodes: 5,
  focusHops: 2,
  maxConsoleActions: 3,
};

// -----------------------------------------------------------------------------
// Console States
// -----------------------------------------------------------------------------

/** Console display modes */
export type ConsoleState = 'passive' | 'assist' | 'command';

/** Console message */
export interface ConsoleMessage {
  state: ConsoleState;
  /** Primary message (1 sentence) */
  summary: string;
  /** Suggested action (for assist state) */
  suggestion?: {
    action: ActionType;
    targetId: string;
    reason: string;
  };
  /** Action to confirm (for command state) */
  pendingAction?: Action;
}

// -----------------------------------------------------------------------------
// Lens Plugin Contract
// -----------------------------------------------------------------------------

/** Inputs provided to lens plugins */
export interface LensPluginInput {
  /** Graph snapshot (nodes, edges, positions) */
  graph: {
    nodes: Array<{
      id: string;
      label: string;
      x: number;
      y: number;
      z: number;
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
    }>;
  };
  /** Signal map per node */
  nodeSignals: Record<string, SignalMap>;
  /** Signal map per edge */
  edgeSignals: Record<string, Partial<SignalMap>>;
  /** Current focus state */
  focusState: {
    selectedNodeId?: string;
    hoveredNodeId?: string;
    activeClusterId?: string;
  };
}

/** Overlay output from lens plugin */
export interface LensOverlay {
  nodeId: string;
  color?: string;
  opacity?: number;
  label?: string;
  annotation?: string;
}

/** Suggestion output from lens plugin */
export interface LensSuggestion {
  nodeId: string;
  /** One-line "why" string */
  reason: string;
}

/** Soft action proposal from lens plugin */
export interface LensSoftAction {
  type: 'proposeLink' | 'proposeSplit';
  targetId: string;
  targetId2?: string;
  reason: string;
}

/** Output from lens plugins */
export interface LensPluginOutput {
  overlays: LensOverlay[];
  suggestions: LensSuggestion[];
  softActions?: LensSoftAction[];
}

/** Lens plugin definition */
export interface LensPlugin {
  id: string;
  name: string;
  description: string;
  source: string;
}

// -----------------------------------------------------------------------------
// Entity Types (from spec 4.1)
// -----------------------------------------------------------------------------

/** Revision snapshot of a node or document */
export interface Revision {
  id: string;
  nodeId: string;
  content: string;
  timestamp: number;
}

/** Run execution record */
export interface RunRecord {
  id: string;
  nodeId: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed';
  output?: string;
  startedAt: number;
  completedAt?: number;
  cost?: number;
}

/** Comment annotation */
export interface Comment {
  id: string;
  nodeId: string;
  content: string;
  userId: string;
  timestamp: number;
  /** Document range if anchored to text */
  range?: { start: number; end: number };
}
