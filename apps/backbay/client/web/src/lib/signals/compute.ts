/**
 * Signal Computation Functions
 *
 * Fast, cacheable signal computation for nodes and edges.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import {
  type SignalMap,
  type SignalValue,
  type DriftInputs,
  type Signals,
  DEFAULT_SIGNALS,
  DRIFT_WEIGHTS,
  DEFAULT_STALE_THRESHOLD_MS,
} from '../../types/primitives';

// -----------------------------------------------------------------------------
// Drift Computation
// -----------------------------------------------------------------------------

/**
 * Compute drift signal from plan/run similarity and staleness.
 *
 * Formula (from spec):
 *   plan_delta = 1 - similarity(plan_revision, current_revision)
 *   run_delta = 1 - similarity(last_run_output, current_revision)
 *   staleness = clamp(age_of_last_run / stale_threshold)
 *   drift = clamp(0.6 * plan_delta + 0.3 * run_delta + 0.1 * staleness)
 *
 * If run_delta is not available, re-normalize weights across plan_delta and staleness.
 */
export function computeDrift(inputs: DriftInputs): SignalValue {
  const {
    planSimilarity,
    runSimilarity,
    runAgeMs,
    staleThresholdMs = DEFAULT_STALE_THRESHOLD_MS,
  } = inputs;

  const planDelta = 1 - clamp(planSimilarity);

  if (runSimilarity !== undefined && runAgeMs !== undefined) {
    // Full formula with all three components
    const runDelta = 1 - clamp(runSimilarity);
    const staleness = clamp(runAgeMs / staleThresholdMs);

    const drift =
      DRIFT_WEIGHTS.planDelta * planDelta +
      DRIFT_WEIGHTS.runDelta * runDelta +
      DRIFT_WEIGHTS.staleness * staleness;

    return clamp(drift);
  }

  // No run data: re-normalize weights across plan_delta and staleness
  const totalWeight = DRIFT_WEIGHTS.planDelta + DRIFT_WEIGHTS.staleness;
  const normalizedPlanWeight = DRIFT_WEIGHTS.planDelta / totalWeight;
  const normalizedStalenessWeight = DRIFT_WEIGHTS.staleness / totalWeight;

  const staleness =
    runAgeMs !== undefined ? clamp(runAgeMs / staleThresholdMs) : 0;

  const drift =
    normalizedPlanWeight * planDelta + normalizedStalenessWeight * staleness;

  return clamp(drift);
}

// -----------------------------------------------------------------------------
// Risk Computation (Derived Signal)
// -----------------------------------------------------------------------------

/**
 * Compute risk signal from urgency and confidence.
 *
 * Formula: risk = urgency * (1 - confidence)
 */
export function computeRisk(
  urgency: SignalValue,
  confidence: SignalValue
): SignalValue {
  return clamp(urgency * (1 - clamp(confidence)));
}

// -----------------------------------------------------------------------------
// Complete Signal Map
// -----------------------------------------------------------------------------

/**
 * Compute full signal map including derived signals.
 */
export function computeSignalMap(signals: Signals): SignalMap {
  return {
    ...signals,
    risk: computeRisk(signals.urgency, signals.confidence),
  };
}

/**
 * Create a signal map with defaults for missing values.
 */
export function createSignalMap(partial: Partial<Signals> = {}): SignalMap {
  const signals: Signals = {
    ...DEFAULT_SIGNALS,
    ...partial,
  };
  return computeSignalMap(signals);
}

// -----------------------------------------------------------------------------
// Similarity Functions
// -----------------------------------------------------------------------------

/**
 * Compute normalized token similarity between two strings.
 *
 * Uses a simple word-level Jaccard similarity for deterministic results.
 * Returns 0.0 (completely different) to 1.0 (identical).
 */
export function tokenSimilarity(a: string, b: string): SignalValue {
  if (a === b) return 1;
  if (!a || !b) return 0;

  const tokensA = tokenize(a);
  const tokensB = tokenize(b);

  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  const tokensAArr = Array.from(tokensA);
  const tokensBArr = Array.from(tokensB);
  const intersection = new Set(tokensAArr.filter((t) => tokensB.has(t)));
  const union = new Set(tokensAArr.concat(tokensBArr));

  return intersection.size / union.size;
}

/**
 * Compute character-level edit distance similarity.
 *
 * Uses Levenshtein distance normalized by max length.
 * Returns 0.0 (completely different) to 1.0 (identical).
 */
export function editSimilarity(a: string, b: string): SignalValue {
  if (a === b) return 1;
  if (!a || !b) return 0;

  const distance = levenshteinDistance(a, b);
  const maxLen = Math.max(a.length, b.length);

  return maxLen === 0 ? 1 : 1 - distance / maxLen;
}

/**
 * Combined similarity using both token and edit distance.
 *
 * Weighted average: 70% token similarity, 30% edit similarity.
 * Token similarity captures semantic changes, edit captures fine-grained.
 */
export function combinedSimilarity(a: string, b: string): SignalValue {
  return 0.7 * tokenSimilarity(a, b) + 0.3 * editSimilarity(a, b);
}

// -----------------------------------------------------------------------------
// Focus Decay
// -----------------------------------------------------------------------------

/**
 * Compute decayed focus value.
 *
 * Focus decays exponentially with half-life of 2 seconds.
 */
export function decayFocus(
  currentFocus: SignalValue,
  elapsedMs: number,
  halfLifeMs = 2000
): SignalValue {
  const decayFactor = Math.pow(0.5, elapsedMs / halfLifeMs);
  return clamp(currentFocus * decayFactor);
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Clamp value to 0-1 range */
export function clamp(value: number): SignalValue {
  return Math.max(0, Math.min(1, value));
}

/** Tokenize string into word set (lowercase, alphanumeric only) */
function tokenize(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 0)
  );
}

/** Compute Levenshtein edit distance */
function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;

  // Optimize for empty strings
  if (m === 0) return n;
  if (n === 0) return m;

  // Use single array for space optimization
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost // substitution
      );
    }
    [prev, curr] = [curr, prev];
  }

  return prev[n];
}
