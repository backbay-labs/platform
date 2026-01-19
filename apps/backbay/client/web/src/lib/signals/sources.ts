/**
 * Signal Source Service
 *
 * Computes signals from BFF data (runs, jobs, events, comments).
 * Provides subscription mechanism for real-time signal updates.
 */

import type { Signals, NodeStatus, SignalValue } from '../../types/primitives';
import type { CreatorRun } from '../api/runs';
import type { Job } from '../../types/entities';
import type { LiveEvent } from '../../types/events';
import type { CommentThread } from '../api/collaboration';
import { combinedSimilarity, clamp } from './compute';
import { DEFAULT_STALE_THRESHOLD_MS } from '../../types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

/** Data inputs for computing node signals */
export interface NodeData {
  runs: CreatorRun[];
  jobs: Job[];
  liveEvents: LiveEvent[];
  comments: CommentThread[];
}

/** Signal source interface for computing and subscribing to signal updates */
export interface SignalSource {
  /** Compute partial signals for a node from its data */
  computeNodeSignals(nodeId: string, data: NodeData): Partial<Signals>;
  /** Subscribe to signal updates for specified nodes */
  subscribe(
    nodeIds: string[],
    onUpdate: (nodeId: string, signals: Partial<Signals>) => void
  ): () => void;
}

/** Extended signals with status for complete node state */
export interface NodeSignalState {
  signals: Partial<Signals>;
  status: NodeStatus;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

/** Default budget threshold for cost signal normalization (USD) */
const DEFAULT_BUDGET_THRESHOLD_USD = 100;

/** Staleness threshold in milliseconds (24 hours) */
const STALE_THRESHOLD_MS = DEFAULT_STALE_THRESHOLD_MS;

// -----------------------------------------------------------------------------
// Signal Computation Functions
// -----------------------------------------------------------------------------

/**
 * Compute urgency signal from high-priority jobs and overdue items.
 *
 * Formula: high_priority_jobs.length * 0.3 + overdue_count * 0.4
 */
function computeUrgency(jobs: Job[], runs: CreatorRun[]): SignalValue {
  const highPriorityJobs = jobs.filter((job) => job.priority === 'high');
  const now = Date.now();

  // Count overdue items (jobs that have been queued/running too long)
  const overdueCount = jobs.filter((job) => {
    if (job.status !== 'queued' && job.status !== 'running') return false;
    const createdAt = Date.parse(job.created_at);
    // Consider a job overdue if it's been pending/running for more than 1 hour
    return !isNaN(createdAt) && now - createdAt > 60 * 60 * 1000;
  }).length;

  // Also check for failed runs that haven't been addressed
  const recentFailedRuns = runs.filter((run) => {
    if (run.status !== 'failed') return false;
    const updatedAt = Date.parse(run.updated_at);
    // Failed runs in the last 24 hours add to urgency
    return !isNaN(updatedAt) && now - updatedAt < STALE_THRESHOLD_MS;
  }).length;

  const urgency =
    highPriorityJobs.length * 0.3 +
    overdueCount * 0.4 +
    recentFailedRuns * 0.2;

  return clamp(urgency);
}

/**
 * Compute confidence signal from run pass rate and gate status.
 *
 * Formula: passed_runs / total_runs, or gate_status === 'pass' ? 1 : 0.3
 */
function computeConfidence(jobs: Job[], runs: CreatorRun[]): SignalValue {
  // If there are jobs with gate status, use that
  const jobsWithGates = jobs.filter((job) => job.gate_status !== undefined);
  if (jobsWithGates.length > 0) {
    const passedGates = jobsWithGates.filter(
      (job) => job.gate_status === 'pass'
    ).length;
    return passedGates / jobsWithGates.length;
  }

  // Otherwise compute from run pass rate
  const completedRuns = runs.filter(
    (run) =>
      run.status === 'completed' || run.status === 'failed'
  );

  if (completedRuns.length === 0) {
    // No completed runs - return neutral confidence
    return 0.5;
  }

  const passedRuns = completedRuns.filter((run) => {
    // A run passes if it completed successfully and verdict passed (if present)
    if (run.status !== 'completed') return false;
    if (run.verdict !== null) {
      return run.verdict.passed;
    }
    // No verdict means it passed (no gate configured)
    return true;
  }).length;

  return passedRuns / completedRuns.length;
}

/**
 * Compute drift signal using text similarity.
 *
 * Uses combinedSimilarity() from compute.ts to compare plan vs current state.
 */
function computeDrift(runs: CreatorRun[]): SignalValue {
  if (runs.length < 2) {
    return 0;
  }

  // Compare the most recent run's prompt/output with the previous
  const sortedRuns = [...runs].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );

  const currentRun = sortedRuns[0];
  const previousRun = sortedRuns[1];

  if (!currentRun.prompt || !previousRun.prompt) {
    return 0;
  }

  // Drift is 1 - similarity (high drift = low similarity)
  const similarity = combinedSimilarity(currentRun.prompt, previousRun.prompt);
  return clamp(1 - similarity);
}

/**
 * Compute effort signal from open jobs and cost estimates.
 *
 * Formula: open_jobs.length / 10 + cost_estimate / 100
 */
function computeEffort(jobs: Job[]): SignalValue {
  const openJobs = jobs.filter(
    (job) => job.status === 'queued' || job.status === 'running'
  );

  const totalCostEstimate = jobs.reduce(
    (sum, job) => sum + (job.cost_estimate ?? 0),
    0
  );

  const effort = openJobs.length / 10 + totalCostEstimate / 100;
  return clamp(effort);
}

/**
 * Compute cost signal from total spend relative to budget.
 *
 * Formula: total_cost_usd / budget_threshold
 */
function computeCost(
  runs: CreatorRun[],
  budgetThreshold: number = DEFAULT_BUDGET_THRESHOLD_USD
): SignalValue {
  const totalCost = runs.reduce((sum, run) => sum + (run.cost_usd ?? 0), 0);
  return clamp(totalCost / budgetThreshold);
}

/**
 * Compute status from run/job states.
 *
 * Returns: 'running' if active, 'failed' if recent failure, 'stale' if no activity
 */
function computeStatus(runs: CreatorRun[], jobs: Job[]): NodeStatus {
  const now = Date.now();

  // Check for running state first
  const hasRunningJobs = jobs.some((job) => job.status === 'running');
  const hasRunningRuns = runs.some((run) => run.status === 'running');

  if (hasRunningJobs || hasRunningRuns) {
    return 'running';
  }

  // Check for recent failures
  const hasRecentFailure = runs.some((run) => {
    if (run.status !== 'failed') return false;
    const updatedAt = Date.parse(run.updated_at);
    return !isNaN(updatedAt) && now - updatedAt < STALE_THRESHOLD_MS;
  });

  const hasFailedJobs = jobs.some(
    (job) => job.status === 'blocked' || job.status === 'quarantine'
  );

  if (hasRecentFailure || hasFailedJobs) {
    return 'failed';
  }

  // Check for staleness (no activity in 24 hours)
  const mostRecentActivity = Math.max(
    ...runs.map((run) => Date.parse(run.updated_at) || 0),
    ...jobs.map((job) => Date.parse(job.created_at) || 0),
    0
  );

  if (mostRecentActivity > 0 && now - mostRecentActivity > STALE_THRESHOLD_MS) {
    return 'stale';
  }

  return 'ok';
}

// -----------------------------------------------------------------------------
// Signal Source Implementation
// -----------------------------------------------------------------------------

/**
 * Create a signal source service.
 *
 * @param budgetThreshold - USD threshold for cost signal normalization
 */
export function createSignalSource(
  budgetThreshold: number = DEFAULT_BUDGET_THRESHOLD_USD
): SignalSource {
  // Store active subscriptions
  const subscriptions = new Map<
    string,
    Set<(nodeId: string, signals: Partial<Signals>) => void>
  >();

  return {
    computeNodeSignals(nodeId: string, data: NodeData): Partial<Signals> {
      const { runs, jobs } = data;

      return {
        urgency: computeUrgency(jobs, runs),
        confidence: computeConfidence(jobs, runs),
        drift: computeDrift(runs),
        effort: computeEffort(jobs),
        cost: computeCost(runs, budgetThreshold),
        // Focus is computed separately from user interaction, not from data
      };
    },

    subscribe(
      nodeIds: string[],
      onUpdate: (nodeId: string, signals: Partial<Signals>) => void
    ): () => void {
      // Register callback for each node
      for (const nodeId of nodeIds) {
        if (!subscriptions.has(nodeId)) {
          subscriptions.set(nodeId, new Set());
        }
        subscriptions.get(nodeId)!.add(onUpdate);
      }

      // Return unsubscribe function
      return () => {
        for (const nodeId of nodeIds) {
          const callbacks = subscriptions.get(nodeId);
          if (callbacks) {
            callbacks.delete(onUpdate);
            if (callbacks.size === 0) {
              subscriptions.delete(nodeId);
            }
          }
        }
      };
    },
  };
}

/**
 * Compute complete node signal state including status.
 */
export function computeNodeSignalState(
  nodeId: string,
  data: NodeData,
  source: SignalSource
): NodeSignalState {
  const signals = source.computeNodeSignals(nodeId, data);
  const status = computeStatus(data.runs, data.jobs);

  return { signals, status };
}

// -----------------------------------------------------------------------------
// Utility Functions
// -----------------------------------------------------------------------------

/**
 * Aggregate signals from multiple data sources.
 * Uses weighted average for numeric signals.
 */
export function aggregateSignals(
  signalsList: Partial<Signals>[]
): Partial<Signals> {
  if (signalsList.length === 0) {
    return {};
  }

  if (signalsList.length === 1) {
    return signalsList[0];
  }

  const keys: (keyof Signals)[] = [
    'urgency',
    'confidence',
    'drift',
    'effort',
    'focus',
    'cost',
  ];

  const aggregated: Partial<Signals> = {};

  for (const key of keys) {
    const values = signalsList
      .map((s) => s[key])
      .filter((v): v is number => v !== undefined);

    if (values.length > 0) {
      aggregated[key] = values.reduce((a, b) => a + b, 0) / values.length;
    }
  }

  return aggregated;
}

/**
 * Filter signals by threshold.
 * Returns only signals that exceed the given threshold.
 */
export function filterSignalsByThreshold(
  signals: Partial<Signals>,
  threshold: number
): Partial<Signals> {
  const filtered: Partial<Signals> = {};

  for (const [key, value] of Object.entries(signals)) {
    if (value !== undefined && value >= threshold) {
      filtered[key as keyof Signals] = value;
    }
  }

  return filtered;
}

// -----------------------------------------------------------------------------
// Exports
// -----------------------------------------------------------------------------

export {
  computeUrgency,
  computeConfidence,
  computeDrift,
  computeEffort,
  computeCost,
  computeStatus,
  DEFAULT_BUDGET_THRESHOLD_USD,
};
