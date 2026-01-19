/**
 * Signal Computation Tests
 *
 * Tests for drift formula, risk computation, and similarity functions.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { describe, it, expect } from 'vitest';
import {
  computeDrift,
  computeRisk,
  computeSignalMap,
  createSignalMap,
  tokenSimilarity,
  editSimilarity,
  combinedSimilarity,
  decayFocus,
  clamp,
} from '../compute';
import { DRIFT_WEIGHTS, DEFAULT_STALE_THRESHOLD_MS } from '@/types/primitives';

describe('clamp', () => {
  it('clamps values below 0 to 0', () => {
    expect(clamp(-0.5)).toBe(0);
    expect(clamp(-100)).toBe(0);
  });

  it('clamps values above 1 to 1', () => {
    expect(clamp(1.5)).toBe(1);
    expect(clamp(100)).toBe(1);
  });

  it('passes through values in range', () => {
    expect(clamp(0)).toBe(0);
    expect(clamp(0.5)).toBe(0.5);
    expect(clamp(1)).toBe(1);
  });
});

describe('computeDrift', () => {
  it('returns 0 when plan and reality are identical', () => {
    const drift = computeDrift({
      planSimilarity: 1,
      runSimilarity: 1,
      runAgeMs: 0,
    });
    expect(drift).toBe(0);
  });

  it('returns high drift when plan and reality diverge', () => {
    const drift = computeDrift({
      planSimilarity: 0,
      runSimilarity: 0,
      runAgeMs: DEFAULT_STALE_THRESHOLD_MS,
    });
    expect(drift).toBeCloseTo(1);
  });

  it('uses correct weights from spec (0.6 plan, 0.3 run, 0.1 staleness)', () => {
    // With full run data
    const drift = computeDrift({
      planSimilarity: 0.5, // plan_delta = 0.5
      runSimilarity: 0.5, // run_delta = 0.5
      runAgeMs: DEFAULT_STALE_THRESHOLD_MS / 2, // staleness = 0.5
    });

    const expected =
      DRIFT_WEIGHTS.planDelta * 0.5 +
      DRIFT_WEIGHTS.runDelta * 0.5 +
      DRIFT_WEIGHTS.staleness * 0.5;

    expect(drift).toBeCloseTo(expected);
  });

  it('re-normalizes weights when run data is missing', () => {
    // Without run data, should use only planDelta and staleness
    const drift = computeDrift({
      planSimilarity: 0.5, // plan_delta = 0.5
      runAgeMs: DEFAULT_STALE_THRESHOLD_MS, // staleness = 1.0
    });

    // Re-normalized weights
    const totalWeight = DRIFT_WEIGHTS.planDelta + DRIFT_WEIGHTS.staleness;
    const normalizedPlanWeight = DRIFT_WEIGHTS.planDelta / totalWeight;
    const normalizedStalenessWeight = DRIFT_WEIGHTS.staleness / totalWeight;

    const expected = normalizedPlanWeight * 0.5 + normalizedStalenessWeight * 1.0;

    expect(drift).toBeCloseTo(expected);
  });

  it('uses planDelta only when no run exists', () => {
    const drift = computeDrift({
      planSimilarity: 0,
    });

    // With no run data and no age, only planDelta matters
    const totalWeight = DRIFT_WEIGHTS.planDelta + DRIFT_WEIGHTS.staleness;
    const normalizedPlanWeight = DRIFT_WEIGHTS.planDelta / totalWeight;

    // plan_delta = 1 - 0 = 1, staleness = 0
    const expected = normalizedPlanWeight * 1;

    expect(drift).toBeCloseTo(expected);
  });

  it('respects custom stale threshold', () => {
    const customThreshold = 12 * 60 * 60 * 1000; // 12 hours

    const drift = computeDrift({
      planSimilarity: 1,
      runSimilarity: 1,
      runAgeMs: customThreshold * 2, // 2x threshold = staleness clamped to 1
      staleThresholdMs: customThreshold,
    });

    // Only staleness contributes (plan and run are identical)
    expect(drift).toBeCloseTo(DRIFT_WEIGHTS.staleness);
  });
});

describe('computeRisk', () => {
  it('returns 0 when urgency is 0', () => {
    expect(computeRisk(0, 0.5)).toBe(0);
    expect(computeRisk(0, 1)).toBe(0);
  });

  it('returns 0 when confidence is 1', () => {
    expect(computeRisk(0.5, 1)).toBe(0);
    expect(computeRisk(1, 1)).toBe(0);
  });

  it('returns urgency when confidence is 0', () => {
    expect(computeRisk(0.5, 0)).toBe(0.5);
    expect(computeRisk(1, 0)).toBe(1);
  });

  it('computes risk = urgency * (1 - confidence)', () => {
    expect(computeRisk(0.8, 0.6)).toBeCloseTo(0.8 * 0.4);
    expect(computeRisk(0.5, 0.5)).toBeCloseTo(0.25);
  });

  it('clamps input values', () => {
    expect(computeRisk(1.5, -0.5)).toBe(1); // 1.5 clamped to 1, -0.5 clamped to 0
  });
});

describe('computeSignalMap', () => {
  it('adds risk as derived signal', () => {
    const result = computeSignalMap({
      urgency: 0.8,
      confidence: 0.5,
      drift: 0,
      effort: 0,
      focus: 0,
      cost: 0,
    });

    expect(result.risk).toBeCloseTo(0.8 * 0.5);
  });
});

describe('createSignalMap', () => {
  it('uses defaults for missing values', () => {
    const result = createSignalMap({});

    expect(result.urgency).toBe(0);
    expect(result.confidence).toBe(1);
    expect(result.drift).toBe(0);
    expect(result.effort).toBe(0);
    expect(result.focus).toBe(0);
    expect(result.cost).toBe(0);
    expect(result.risk).toBe(0); // 0 * (1 - 1) = 0
  });

  it('overrides defaults with provided values', () => {
    const result = createSignalMap({ urgency: 0.7, confidence: 0.3 });

    expect(result.urgency).toBe(0.7);
    expect(result.confidence).toBe(0.3);
    expect(result.risk).toBeCloseTo(0.7 * 0.7);
  });
});

describe('tokenSimilarity', () => {
  it('returns 1 for identical strings', () => {
    expect(tokenSimilarity('hello world', 'hello world')).toBe(1);
  });

  it('returns 0 for completely different strings', () => {
    expect(tokenSimilarity('abc def', 'xyz uvw')).toBe(0);
  });

  it('returns 1 for empty strings', () => {
    expect(tokenSimilarity('', '')).toBe(1);
  });

  it('returns 0 when one string is empty', () => {
    expect(tokenSimilarity('hello', '')).toBe(0);
    expect(tokenSimilarity('', 'hello')).toBe(0);
  });

  it('is case insensitive', () => {
    expect(tokenSimilarity('Hello World', 'hello world')).toBe(1);
  });

  it('computes Jaccard similarity correctly', () => {
    // "hello world" -> {hello, world}
    // "hello there" -> {hello, there}
    // intersection = {hello}, union = {hello, world, there}
    // similarity = 1/3
    expect(tokenSimilarity('hello world', 'hello there')).toBeCloseTo(1 / 3);
  });

  it('ignores punctuation', () => {
    expect(tokenSimilarity('hello, world!', 'hello world')).toBe(1);
  });
});

describe('editSimilarity', () => {
  it('returns 1 for identical strings', () => {
    expect(editSimilarity('hello', 'hello')).toBe(1);
  });

  it('returns 0 for completely different strings of same length', () => {
    // 'abc' vs 'xyz' = 3 edits, max length 3, similarity = 0
    expect(editSimilarity('abc', 'xyz')).toBe(0);
  });

  it('returns 1 for empty strings', () => {
    expect(editSimilarity('', '')).toBe(1);
  });

  it('handles one empty string', () => {
    expect(editSimilarity('hello', '')).toBe(0);
    expect(editSimilarity('', 'hello')).toBe(0);
  });

  it('computes edit distance similarity correctly', () => {
    // 'kitten' -> 'sitting' = 3 edits (k->s, e->i, +g)
    // max length = 7
    // similarity = 1 - 3/7 ≈ 0.571
    expect(editSimilarity('kitten', 'sitting')).toBeCloseTo(1 - 3 / 7);
  });
});

describe('combinedSimilarity', () => {
  it('returns 1 for identical strings', () => {
    expect(combinedSimilarity('hello world', 'hello world')).toBe(1);
  });

  it('weights token similarity at 0.7 and edit at 0.3', () => {
    const text1 = 'hello world';
    const text2 = 'hello there';

    const expected =
      0.7 * tokenSimilarity(text1, text2) + 0.3 * editSimilarity(text1, text2);

    expect(combinedSimilarity(text1, text2)).toBeCloseTo(expected);
  });
});

describe('decayFocus', () => {
  it('returns same value at time 0', () => {
    expect(decayFocus(1, 0)).toBe(1);
    expect(decayFocus(0.5, 0)).toBe(0.5);
  });

  it('decays to half after one half-life', () => {
    const halfLife = 2000;
    expect(decayFocus(1, halfLife, halfLife)).toBeCloseTo(0.5);
  });

  it('decays to quarter after two half-lives', () => {
    const halfLife = 2000;
    expect(decayFocus(1, halfLife * 2, halfLife)).toBeCloseTo(0.25);
  });

  it('approaches 0 over long time', () => {
    expect(decayFocus(1, 20000)).toBeLessThan(0.01);
  });

  it('clamps result to 0-1', () => {
    expect(decayFocus(1.5, 0)).toBe(1); // Clamped input
  });
});
