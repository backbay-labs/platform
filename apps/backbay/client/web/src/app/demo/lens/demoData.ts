/**
 * Demo Data Generator for Lens Demo Page
 *
 * Generates realistic demo scenarios with different signal profiles
 * for testing and demonstrating the SignalLens component.
 */

import type { GraphSnapshot } from '@/components/three/graph/types';
import type { SignalMap, NodeStatus } from '@/types/primitives';
import { DEFAULT_SIGNALS } from '@/types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type DemoScenario = 'calm' | 'urgent' | 'mixed' | 'failure';

export interface DemoGraph {
  graph: GraphSnapshot;
  signals: Record<string, SignalMap>;
  statuses: Record<string, NodeStatus>;
  description: string;
}

export interface ScenarioInfo {
  id: DemoScenario;
  label: string;
  description: string;
}

// -----------------------------------------------------------------------------
// Base Graph Structure (shared across scenarios)
// -----------------------------------------------------------------------------

const BASE_GRAPH: GraphSnapshot = {
  nodes: [
    // Core infrastructure
    { id: 'kernel', label: 'Kernel', category: 'core', weight: 1 },
    { id: 'scheduler', label: 'Scheduler', category: 'core', weight: 0.8 },
    { id: 'dispatcher', label: 'Dispatcher', category: 'core', weight: 0.7 },
    // Workcells
    { id: 'workcell-1', label: 'Workcell Alpha', category: 'workcell', weight: 0.5 },
    { id: 'workcell-2', label: 'Workcell Beta', category: 'workcell', weight: 0.5 },
    { id: 'workcell-3', label: 'Workcell Gamma', category: 'workcell', weight: 0.5 },
    // Quality gates
    { id: 'gate-pytest', label: 'Gate: pytest', category: 'gate', weight: 0.6 },
    { id: 'gate-mypy', label: 'Gate: mypy', category: 'gate', weight: 0.6 },
    { id: 'gate-ruff', label: 'Gate: ruff', category: 'gate', weight: 0.6 },
    // Fab system
    { id: 'fab-critic', label: 'Fab Critic', category: 'fab', weight: 0.7 },
    { id: 'asset-car', label: 'Asset: Car', category: 'asset', weight: 0.4 },
    { id: 'asset-building', label: 'Asset: Building', category: 'asset', weight: 0.4 },
  ],
  edges: [
    // Core pipeline
    { id: 'e1', source: 'kernel', target: 'scheduler', type: 'requires' },
    { id: 'e2', source: 'scheduler', target: 'dispatcher', type: 'requires' },
    // Dispatcher -> Workcells
    { id: 'e3', source: 'dispatcher', target: 'workcell-1', type: 'default' },
    { id: 'e4', source: 'dispatcher', target: 'workcell-2', type: 'default' },
    { id: 'e5', source: 'dispatcher', target: 'workcell-3', type: 'default' },
    // Workcells -> Gates
    { id: 'e6', source: 'workcell-1', target: 'gate-pytest', type: 'requires' },
    { id: 'e7', source: 'workcell-2', target: 'gate-mypy', type: 'requires' },
    { id: 'e8', source: 'workcell-3', target: 'gate-ruff', type: 'requires' },
    // Gate -> Fab
    { id: 'e9', source: 'gate-pytest', target: 'fab-critic', type: 'relates' },
    // Fab -> Assets
    { id: 'e10', source: 'fab-critic', target: 'asset-car', type: 'default' },
    { id: 'e11', source: 'fab-critic', target: 'asset-building', type: 'default' },
    // Asset relationship
    { id: 'e12', source: 'asset-car', target: 'asset-building', type: 'suggested' },
  ],
};

// -----------------------------------------------------------------------------
// Helper Functions
// -----------------------------------------------------------------------------

/**
 * Create a complete SignalMap with derived risk value
 */
function createSignals(
  urgency: number,
  confidence: number,
  drift: number,
  effort: number,
  focus: number,
  cost: number
): SignalMap {
  return {
    urgency,
    confidence,
    drift,
    effort,
    focus,
    cost,
    risk: urgency * (1 - confidence), // Derived signal
  };
}

/**
 * Create calm signals (low urgency, high confidence)
 */
function calmSignals(): SignalMap {
  return createSignals(
    0.05 + Math.random() * 0.1,  // urgency: 0.05-0.15
    0.9 + Math.random() * 0.08,  // confidence: 0.90-0.98
    0.02 + Math.random() * 0.05, // drift: 0.02-0.07
    0.1 + Math.random() * 0.15,  // effort: 0.10-0.25
    0,                            // focus: 0
    0.05 + Math.random() * 0.1   // cost: 0.05-0.15
  );
}

/**
 * Create urgent signals (high urgency, lower confidence)
 */
function urgentSignals(): SignalMap {
  return createSignals(
    0.75 + Math.random() * 0.2,  // urgency: 0.75-0.95
    0.4 + Math.random() * 0.2,   // confidence: 0.40-0.60
    0.3 + Math.random() * 0.25,  // drift: 0.30-0.55
    0.6 + Math.random() * 0.3,   // effort: 0.60-0.90
    0,                            // focus: 0
    0.4 + Math.random() * 0.3    // cost: 0.40-0.70
  );
}

/**
 * Create drifted signals (high drift, moderate urgency)
 */
function driftedSignals(): SignalMap {
  return createSignals(
    0.4 + Math.random() * 0.2,   // urgency: 0.40-0.60
    0.5 + Math.random() * 0.2,   // confidence: 0.50-0.70
    0.55 + Math.random() * 0.25, // drift: 0.55-0.80
    0.5 + Math.random() * 0.2,   // effort: 0.50-0.70
    0,                            // focus: 0
    0.3 + Math.random() * 0.2    // cost: 0.30-0.50
  );
}

/**
 * Create moderate signals (middle-of-the-road)
 */
function moderateSignals(): SignalMap {
  return createSignals(
    0.3 + Math.random() * 0.2,   // urgency: 0.30-0.50
    0.65 + Math.random() * 0.15, // confidence: 0.65-0.80
    0.15 + Math.random() * 0.15, // drift: 0.15-0.30
    0.3 + Math.random() * 0.2,   // effort: 0.30-0.50
    0,                            // focus: 0
    0.2 + Math.random() * 0.15   // cost: 0.20-0.35
  );
}

/**
 * Create failed signals (high urgency, low confidence)
 */
function failedSignals(): SignalMap {
  return createSignals(
    0.85 + Math.random() * 0.1,  // urgency: 0.85-0.95
    0.15 + Math.random() * 0.15, // confidence: 0.15-0.30
    0.6 + Math.random() * 0.2,   // drift: 0.60-0.80
    0.8 + Math.random() * 0.15,  // effort: 0.80-0.95
    0,                            // focus: 0
    0.5 + Math.random() * 0.3    // cost: 0.50-0.80
  );
}

// -----------------------------------------------------------------------------
// Scenario Generators
// -----------------------------------------------------------------------------

/**
 * Calm scenario: All nodes stable, low signals
 */
function generateCalmScenario(): DemoGraph {
  const signals: Record<string, SignalMap> = {};
  const statuses: Record<string, NodeStatus> = {};

  for (const node of BASE_GRAPH.nodes) {
    signals[node.id] = calmSignals();
    statuses[node.id] = 'ok';
  }

  return {
    graph: BASE_GRAPH,
    signals,
    statuses,
    description: 'Stable. All nodes within thresholds.',
  };
}

/**
 * Urgent scenario: 2-3 nodes with high urgency, 1 drifted node
 */
function generateUrgentScenario(): DemoGraph {
  const signals: Record<string, SignalMap> = {};
  const statuses: Record<string, NodeStatus> = {};

  // Start with calm base
  for (const node of BASE_GRAPH.nodes) {
    signals[node.id] = calmSignals();
    statuses[node.id] = 'ok';
  }

  // Make workcell-1 urgent
  signals['workcell-1'] = urgentSignals();
  statuses['workcell-1'] = 'running';

  // Make gate-pytest urgent (downstream effect)
  signals['gate-pytest'] = urgentSignals();
  statuses['gate-pytest'] = 'running';

  // Make scheduler moderately urgent
  signals['scheduler'] = createSignals(0.72, 0.55, 0.2, 0.6, 0, 0.35);
  statuses['scheduler'] = 'running';

  // Make fab-critic drifted
  signals['fab-critic'] = driftedSignals();
  statuses['fab-critic'] = 'stale';

  return {
    graph: BASE_GRAPH,
    signals,
    statuses,
    description: 'Attention needed: 3 nodes require review, 1 drifted.',
  };
}

/**
 * Mixed scenario: Realistic mix of states
 */
function generateMixedScenario(): DemoGraph {
  const signals: Record<string, SignalMap> = {};
  const statuses: Record<string, NodeStatus> = {};

  // Core nodes - stable
  signals['kernel'] = calmSignals();
  statuses['kernel'] = 'ok';

  signals['scheduler'] = moderateSignals();
  statuses['scheduler'] = 'running';

  signals['dispatcher'] = calmSignals();
  statuses['dispatcher'] = 'ok';

  // Workcells - varied states
  signals['workcell-1'] = urgentSignals();
  statuses['workcell-1'] = 'running';

  signals['workcell-2'] = calmSignals();
  statuses['workcell-2'] = 'ok';

  signals['workcell-3'] = moderateSignals();
  statuses['workcell-3'] = 'ok';

  // Gates - one stale
  signals['gate-pytest'] = moderateSignals();
  statuses['gate-pytest'] = 'ok';

  signals['gate-mypy'] = calmSignals();
  statuses['gate-mypy'] = 'ok';

  signals['gate-ruff'] = driftedSignals();
  statuses['gate-ruff'] = 'stale';

  // Fab - moderate activity
  signals['fab-critic'] = moderateSignals();
  statuses['fab-critic'] = 'running';

  signals['asset-car'] = moderateSignals();
  statuses['asset-car'] = 'ok';

  signals['asset-building'] = calmSignals();
  statuses['asset-building'] = 'ok';

  return {
    graph: BASE_GRAPH,
    signals,
    statuses,
    description: 'Mixed state: 2 running, 1 stale, 1 needs attention.',
  };
}

/**
 * Failure scenario: 1-2 failed nodes, error handling
 */
function generateFailureScenario(): DemoGraph {
  const signals: Record<string, SignalMap> = {};
  const statuses: Record<string, NodeStatus> = {};

  // Core - kernel ok, scheduler stressed, dispatcher ok
  signals['kernel'] = calmSignals();
  statuses['kernel'] = 'ok';

  signals['scheduler'] = moderateSignals();
  statuses['scheduler'] = 'ok';

  signals['dispatcher'] = calmSignals();
  statuses['dispatcher'] = 'ok';

  // Workcells - one failed
  signals['workcell-1'] = failedSignals();
  statuses['workcell-1'] = 'failed';

  signals['workcell-2'] = calmSignals();
  statuses['workcell-2'] = 'ok';

  signals['workcell-3'] = moderateSignals();
  statuses['workcell-3'] = 'ok';

  // Gates - pytest failed (downstream of failed workcell)
  signals['gate-pytest'] = failedSignals();
  statuses['gate-pytest'] = 'failed';

  signals['gate-mypy'] = calmSignals();
  statuses['gate-mypy'] = 'ok';

  signals['gate-ruff'] = calmSignals();
  statuses['gate-ruff'] = 'ok';

  // Fab - stale due to upstream failure
  signals['fab-critic'] = driftedSignals();
  statuses['fab-critic'] = 'stale';

  signals['asset-car'] = moderateSignals();
  statuses['asset-car'] = 'ok';

  signals['asset-building'] = calmSignals();
  statuses['asset-building'] = 'ok';

  return {
    graph: BASE_GRAPH,
    signals,
    statuses,
    description: 'Failures detected: workcell-1, gate-pytest. Consider rerun.',
  };
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/**
 * Generate a demo graph for the specified scenario
 */
export function generateDemoGraph(scenario: DemoScenario): DemoGraph {
  switch (scenario) {
    case 'calm':
      return generateCalmScenario();
    case 'urgent':
      return generateUrgentScenario();
    case 'mixed':
      return generateMixedScenario();
    case 'failure':
      return generateFailureScenario();
    default: {
      const _exhaustive: never = scenario;
      throw new Error(`Unknown scenario: ${_exhaustive}`);
    }
  }
}

/**
 * Get the list of available scenarios with metadata
 */
export function getScenarioList(): ScenarioInfo[] {
  return [
    {
      id: 'calm',
      label: 'Calm',
      description: 'All nodes stable with low signals. Demonstrates baseline quiet state.',
    },
    {
      id: 'urgent',
      label: 'Urgent',
      description: 'Multiple nodes require attention. High urgency and drift signals.',
    },
    {
      id: 'mixed',
      label: 'Mixed',
      description: 'Realistic mix of running, ok, and stale nodes. Typical workload state.',
    },
    {
      id: 'failure',
      label: 'Failure',
      description: 'Pipeline failures with downstream effects. Shows error propagation.',
    },
  ];
}

/**
 * Get default signals for a node (useful for dynamic nodes)
 */
export function getDefaultSignalMap(): SignalMap {
  return {
    ...DEFAULT_SIGNALS,
    risk: 0, // Derived: urgency * (1 - confidence) = 0 * 0 = 0
  };
}
