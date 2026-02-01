# Glyph Emotion System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement a psychologically-grounded dimensional emotion system (AVO: Arousal, Valence, Openness) for the Glyph agent character in bb-ui.

**Architecture:** Core emotion controller with three continuous dimensions (0-1), visual mapping functions that transform dimensions to animation parameters, React hooks for component integration, and backward-compatible anchor states mapping to legacy GlyphState.

**Tech Stack:** TypeScript, React 19, React Three Fiber, Vitest for testing

**Spec Reference:** `docs/specs/glyph-emotion-system.md`

---

## Task 1: Core Types and Constants

**Files:**
- Create: `packages/bb-ui/src/emotion/types.ts`
- Create: `packages/bb-ui/src/emotion/constants.ts`
- Create: `packages/bb-ui/src/emotion/__tests__/constants.test.ts`

**Step 1: Write failing test for anchor state validity**

```typescript
// packages/bb-ui/src/emotion/__tests__/constants.test.ts
import { describe, it, expect } from 'vitest';
import { ANCHOR_STATES, isValidAVO } from '../constants';

describe('ANCHOR_STATES', () => {
  it('should have all anchor states with valid AVO coordinates', () => {
    for (const [name, avo] of Object.entries(ANCHOR_STATES)) {
      expect(isValidAVO(avo), `${name} should be valid AVO`).toBe(true);
    }
  });

  it('should have arousal, valence, openness all in 0-1 range', () => {
    for (const [name, avo] of Object.entries(ANCHOR_STATES)) {
      expect(avo.arousal).toBeGreaterThanOrEqual(0);
      expect(avo.arousal).toBeLessThanOrEqual(1);
      expect(avo.valence).toBeGreaterThanOrEqual(0);
      expect(avo.valence).toBeLessThanOrEqual(1);
      expect(avo.openness).toBeGreaterThanOrEqual(0);
      expect(avo.openness).toBeLessThanOrEqual(1);
    }
  });

  it('should include all required anchor states', () => {
    const required = [
      'dormant', 'idle', 'attentive', 'listening', 'thinking',
      'responding', 'satisfied', 'error'
    ];
    for (const state of required) {
      expect(ANCHOR_STATES).toHaveProperty(state);
    }
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/constants.test.ts
```

Expected: FAIL - module not found

**Step 3: Create types.ts**

```typescript
// packages/bb-ui/src/emotion/types.ts

/**
 * Glyph Emotion System Types
 *
 * AVO dimensional model based on Russell's Circumplex Model of Affect
 */

/**
 * The three emotional dimensions (all 0-1 range)
 */
export interface AVODimensions {
  /** Arousal: 0 (dormant) to 1 (intense) - energy/activation level */
  arousal: number;
  /** Valence: 0 (distressed) to 1 (elated) - positivity/confidence */
  valence: number;
  /** Openness: 0 (receptive) to 1 (expressive) - input/output direction */
  openness: number;
}

/** Shorthand alias */
export type AVO = AVODimensions;

/**
 * Named anchor states - recognizable emotional configurations
 */
export type AnchorState =
  // Rest states
  | 'dormant'
  | 'idle'
  // Receptive states
  | 'attentive'
  | 'curious'
  | 'listening'
  // Processing states
  | 'thinking'
  | 'contemplating'
  | 'focused'
  // Expressive states
  | 'responding'
  | 'explaining'
  | 'enthusiastic'
  // Completion states
  | 'satisfied'
  | 'proud'
  // Negative states
  | 'uncertain'
  | 'concerned'
  | 'struggling'
  | 'alarmed'
  | 'error'
  // Recovery states
  | 'recovering'
  | 'relieved';

/**
 * Easing function types for transitions
 */
export type EasingFunction =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'spring';

/**
 * Transition configuration
 */
export interface TransitionOptions {
  /** Duration in milliseconds */
  duration?: number;
  /** Easing function */
  easing?: EasingFunction;
  /** Callback when transition completes */
  onComplete?: () => void;
}

/**
 * Visual state derived from AVO dimensions
 */
export interface VisualState {
  // Temporal (from Arousal)
  breathingRate: number;
  breathingAmplitude: number;
  ringRotationSpeed: number;
  particleVelocity: number;
  particleCount: number;
  glowPulseRate: number;

  // Qualitative (from Valence)
  coreHue: number;
  coreSaturation: number;
  motionNoise: number;
  scaleFactor: number;
  emissiveIntensity: number;

  // Spatial (from Openness)
  particleFlowDirection: number;
  particleSpreadAngle: number;
  breathingPhaseBias: number;
  ringTilt: number;
  auraExpansion: number;

  // Combined
  overallIntensity: number;
}

/**
 * Emotion events that can trigger state changes
 */
export interface EmotionEvent {
  type:
    | 'input_received'
    | 'processing_start'
    | 'processing_complete'
    | 'error_occurred'
    | 'success'
    | 'user_idle'
    | 'interrupt';
  /** Intensity of the event (0-1) */
  intensity?: number;
  /** Additional event data */
  data?: unknown;
}

/**
 * Micro-expression configuration for natural movement
 */
export interface MicroExpressionConfig {
  enabled: boolean;
  arousalNoise: number;
  valenceNoise: number;
  opennessNoise: number;
  frequency: number;
}

/**
 * Legacy GlyphState for backward compatibility
 */
export type LegacyGlyphState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'responding'
  | 'success'
  | 'error'
  | 'sleep';
```

**Step 4: Create constants.ts**

```typescript
// packages/bb-ui/src/emotion/constants.ts

import type { AVO, AnchorState, MicroExpressionConfig, LegacyGlyphState } from './types';

/**
 * Validate AVO dimensions are in valid range
 */
export function isValidAVO(avo: AVO): boolean {
  return (
    avo.arousal >= 0 && avo.arousal <= 1 &&
    avo.valence >= 0 && avo.valence <= 1 &&
    avo.openness >= 0 && avo.openness <= 1
  );
}

/**
 * Clamp AVO dimensions to valid range
 */
export function clampAVO(avo: Partial<AVO>): AVO {
  return {
    arousal: Math.max(0, Math.min(1, avo.arousal ?? 0.25)),
    valence: Math.max(0, Math.min(1, avo.valence ?? 0.6)),
    openness: Math.max(0, Math.min(1, avo.openness ?? 0.35)),
  };
}

/**
 * Named anchor states with AVO coordinates
 */
export const ANCHOR_STATES: Record<AnchorState, AVO> = {
  // Rest states
  dormant:       { arousal: 0.05, valence: 0.55, openness: 0.30 },
  idle:          { arousal: 0.25, valence: 0.60, openness: 0.35 },

  // Receptive states
  attentive:     { arousal: 0.40, valence: 0.70, openness: 0.20 },
  curious:       { arousal: 0.50, valence: 0.75, openness: 0.10 },
  listening:     { arousal: 0.45, valence: 0.70, openness: 0.05 },

  // Processing states
  thinking:      { arousal: 0.60, valence: 0.60, openness: 0.40 },
  contemplating: { arousal: 0.55, valence: 0.65, openness: 0.45 },
  focused:       { arousal: 0.70, valence: 0.70, openness: 0.50 },

  // Expressive states
  responding:    { arousal: 0.60, valence: 0.75, openness: 0.80 },
  explaining:    { arousal: 0.55, valence: 0.80, openness: 0.85 },
  enthusiastic:  { arousal: 0.80, valence: 0.90, openness: 0.75 },

  // Completion states
  satisfied:     { arousal: 0.30, valence: 0.90, openness: 0.50 },
  proud:         { arousal: 0.45, valence: 0.95, openness: 0.60 },

  // Negative states
  uncertain:     { arousal: 0.45, valence: 0.40, openness: 0.35 },
  concerned:     { arousal: 0.55, valence: 0.30, openness: 0.30 },
  struggling:    { arousal: 0.70, valence: 0.35, openness: 0.45 },
  alarmed:       { arousal: 0.80, valence: 0.20, openness: 0.40 },
  error:         { arousal: 0.75, valence: 0.10, openness: 0.35 },

  // Recovery states
  recovering:    { arousal: 0.40, valence: 0.45, openness: 0.40 },
  relieved:      { arousal: 0.35, valence: 0.75, openness: 0.45 },
};

/**
 * Map legacy GlyphState to anchor states
 */
export const LEGACY_STATE_MAP: Record<LegacyGlyphState, AnchorState> = {
  idle: 'idle',
  listening: 'listening',
  thinking: 'thinking',
  responding: 'responding',
  success: 'satisfied',
  error: 'error',
  sleep: 'dormant',
};

/**
 * Default micro-expression configuration
 */
export const DEFAULT_MICRO_CONFIG: MicroExpressionConfig = {
  enabled: true,
  arousalNoise: 0.02,
  valenceNoise: 0.015,
  opennessNoise: 0.01,
  frequency: 0.3,
};

/**
 * Default transition durations by type (ms)
 */
export const DEFAULT_TRANSITION_DURATIONS = {
  micro: 150,
  standard: 400,
  mood: 800,
  major: 1200,
} as const;

/**
 * Default AVO state (idle equivalent)
 */
export const DEFAULT_AVO: AVO = ANCHOR_STATES.idle;
```

**Step 5: Run test to verify it passes**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/constants.test.ts
```

Expected: PASS

**Step 6: Commit**

```bash
git add packages/bb-ui/src/emotion/
git commit -m "feat(bb-ui): add emotion system types and constants

- Add AVO dimensional model types (Arousal, Valence, Openness)
- Add 17 named anchor states with coordinates
- Add legacy GlyphState mapping for backward compatibility
- Add validation and clamping utilities"
```

---

## Task 2: Visual Mapping Functions

**Files:**
- Create: `packages/bb-ui/src/emotion/mapping.ts`
- Create: `packages/bb-ui/src/emotion/__tests__/mapping.test.ts`

**Step 1: Write failing test for mapping functions**

```typescript
// packages/bb-ui/src/emotion/__tests__/mapping.test.ts
import { describe, it, expect } from 'vitest';
import { mapArousal, mapValence, mapOpenness, computeVisualState } from '../mapping';
import { ANCHOR_STATES } from '../constants';

describe('mapArousal', () => {
  it('should return slow values at low arousal', () => {
    const result = mapArousal(0);
    expect(result.breathingRate).toBeLessThan(0.5);
    expect(result.ringRotationSpeed).toBeLessThan(0.3);
    expect(result.particleCount).toBeLessThan(30);
  });

  it('should return fast values at high arousal', () => {
    const result = mapArousal(1);
    expect(result.breathingRate).toBeGreaterThan(1.5);
    expect(result.ringRotationSpeed).toBeGreaterThan(1.5);
    expect(result.particleCount).toBeGreaterThan(80);
  });
});

describe('mapValence', () => {
  it('should return cool colors at low valence', () => {
    const result = mapValence(0);
    expect(result.coreHue).toBeGreaterThan(180); // Blue-ish
    expect(result.motionNoise).toBeGreaterThan(0.1);
  });

  it('should return warm colors at high valence', () => {
    const result = mapValence(1);
    expect(result.coreHue).toBeLessThan(60); // Gold-ish
    expect(result.motionNoise).toBeLessThan(0.03);
  });
});

describe('mapOpenness', () => {
  it('should flow inward at low openness', () => {
    const result = mapOpenness(0);
    expect(result.particleFlowDirection).toBeLessThan(0);
    expect(result.particleSpreadAngle).toBeLessThan(50);
  });

  it('should flow outward at high openness', () => {
    const result = mapOpenness(1);
    expect(result.particleFlowDirection).toBeGreaterThan(0);
    expect(result.particleSpreadAngle).toBeGreaterThan(100);
  });
});

describe('computeVisualState', () => {
  it('should combine all three mappings', () => {
    const result = computeVisualState(ANCHOR_STATES.idle);
    expect(result).toHaveProperty('breathingRate');
    expect(result).toHaveProperty('coreHue');
    expect(result).toHaveProperty('particleFlowDirection');
    expect(result).toHaveProperty('overallIntensity');
  });

  it('should produce distinct states for different anchors', () => {
    const idle = computeVisualState(ANCHOR_STATES.idle);
    const error = computeVisualState(ANCHOR_STATES.error);

    expect(idle.coreHue).not.toEqual(error.coreHue);
    expect(idle.motionNoise).not.toEqual(error.motionNoise);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/mapping.test.ts
```

Expected: FAIL - module not found

**Step 3: Implement mapping.ts**

```typescript
// packages/bb-ui/src/emotion/mapping.ts

import type { AVO, VisualState } from './types';

/**
 * Linear interpolation
 */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Map Arousal (0-1) to temporal visual properties
 */
export function mapArousal(a: number) {
  return {
    breathingRate: 0.3 + Math.pow(a, 1.5) * 1.7,           // 0.3 - 2.0 Hz
    breathingAmplitude: 0.01 + a * 0.05,                    // 1% - 6%
    ringRotationSpeed: 0.1 + Math.pow(a, 1.3) * 1.9,       // 0.1 - 2.0 rad/s
    particleVelocity: 0.02 + a * 0.18,                      // 0.02 - 0.20
    particleCount: Math.floor(20 + a * 80),                 // 20 - 100
    glowPulseRate: 0.2 + Math.pow(a, 1.4) * 1.3,           // 0.2 - 1.5 Hz
  };
}

/**
 * Map Valence (0-1) to qualitative visual properties
 */
export function mapValence(v: number) {
  // Sigmoid for sharper color transition in middle range
  const colorT = 1 / (1 + Math.exp(-8 * (v - 0.4)));

  return {
    coreHue: lerp(220, 35, colorT),                         // Blue(220) → Gold(35)
    coreSaturation: 0.4 + v * 0.45,                         // 40% - 85%
    motionNoise: 0.15 * Math.pow(1 - v, 2),                // High noise when low
    scaleFactor: 0.92 + v * 0.16,                           // 0.92x - 1.08x
    emissiveIntensity: 0.2 + Math.pow(v, 1.5) * 0.7,       // 0.2 - 0.9
  };
}

/**
 * Map Openness (0-1) to spatial visual properties
 */
export function mapOpenness(o: number) {
  return {
    particleFlowDirection: lerp(-1, 1, o),                  // -1 (in) to +1 (out)
    particleSpreadAngle: lerp(30, 120, o),                  // 30° - 120°
    breathingPhaseBias: lerp(-0.3, 0.3, o),                // Inhale vs exhale bias
    ringTilt: lerp(-15, 15, o),                             // -15° to +15°
    auraExpansion: lerp(0.95, 1.1, o),                     // 0.95x - 1.1x
  };
}

/**
 * Compute complete visual state from AVO dimensions
 */
export function computeVisualState(avo: AVO): VisualState {
  const arousalMap = mapArousal(avo.arousal);
  const valenceMap = mapValence(avo.valence);
  const opennessMap = mapOpenness(avo.openness);

  // Cross-dimensional: overall intensity combines A and V
  const overallIntensity = 0.3 + (avo.arousal * 0.4) + (avo.valence * 0.3);

  return {
    ...arousalMap,
    ...valenceMap,
    ...opennessMap,
    overallIntensity,
  };
}

/**
 * Compute Euclidean distance between two AVO states
 */
export function avoDistance(a: AVO, b: AVO): number {
  return Math.sqrt(
    Math.pow(a.arousal - b.arousal, 2) +
    Math.pow(a.valence - b.valence, 2) +
    Math.pow(a.openness - b.openness, 2)
  );
}

/**
 * Blend between two AVO states
 */
export function blendAVO(from: AVO, to: AVO, t: number): AVO {
  return {
    arousal: lerp(from.arousal, to.arousal, t),
    valence: lerp(from.valence, to.valence, t),
    openness: lerp(from.openness, to.openness, t),
  };
}
```

**Step 4: Run test to verify it passes**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/mapping.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add packages/bb-ui/src/emotion/mapping.ts packages/bb-ui/src/emotion/__tests__/mapping.test.ts
git commit -m "feat(bb-ui): add AVO to visual state mapping functions

- mapArousal: temporal properties (speed, particles, pulse)
- mapValence: qualitative properties (color, stability, scale)
- mapOpenness: spatial properties (flow direction, spread)
- computeVisualState: combined mapping
- avoDistance, blendAVO: interpolation utilities"
```

---

## Task 3: Transition and Easing Functions

**Files:**
- Create: `packages/bb-ui/src/emotion/transitions.ts`
- Create: `packages/bb-ui/src/emotion/__tests__/transitions.test.ts`

**Step 1: Write failing test**

```typescript
// packages/bb-ui/src/emotion/__tests__/transitions.test.ts
import { describe, it, expect } from 'vitest';
import { ease, getTransitionDuration } from '../transitions';
import { ANCHOR_STATES } from '../constants';

describe('ease', () => {
  it('should return 0 at t=0 for all functions', () => {
    expect(ease('linear', 0)).toBe(0);
    expect(ease('easeIn', 0)).toBe(0);
    expect(ease('easeOut', 0)).toBe(0);
    expect(ease('easeInOut', 0)).toBe(0);
  });

  it('should return 1 at t=1 for all functions', () => {
    expect(ease('linear', 1)).toBe(1);
    expect(ease('easeIn', 1)).toBe(1);
    expect(ease('easeOut', 1)).toBe(1);
    expect(ease('easeInOut', 1)).toBe(1);
  });

  it('should return 0.5 at t=0.5 for linear', () => {
    expect(ease('linear', 0.5)).toBe(0.5);
  });

  it('easeIn should be slower at start', () => {
    expect(ease('easeIn', 0.5)).toBeLessThan(0.5);
  });

  it('easeOut should be faster at start', () => {
    expect(ease('easeOut', 0.5)).toBeGreaterThan(0.5);
  });
});

describe('getTransitionDuration', () => {
  it('should return shorter duration for small changes', () => {
    const small = getTransitionDuration(ANCHOR_STATES.idle, ANCHOR_STATES.attentive);
    const large = getTransitionDuration(ANCHOR_STATES.idle, ANCHOR_STATES.error);
    expect(small).toBeLessThan(large);
  });

  it('should return urgent duration for sudden negative changes', () => {
    const urgent = getTransitionDuration(ANCHOR_STATES.satisfied, ANCHOR_STATES.error);
    expect(urgent).toBeLessThan(400);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/transitions.test.ts
```

Expected: FAIL

**Step 3: Implement transitions.ts**

```typescript
// packages/bb-ui/src/emotion/transitions.ts

import type { AVO, EasingFunction, TransitionOptions } from './types';
import { avoDistance } from './mapping';

/**
 * Easing functions
 */
const EASING_FUNCTIONS: Record<EasingFunction, (t: number) => number> = {
  linear: (t) => t,
  easeIn: (t) => t * t,
  easeOut: (t) => 1 - Math.pow(1 - t, 2),
  easeInOut: (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  spring: (t) => {
    const c4 = (2 * Math.PI) / 3;
    return t === 0 ? 0 : t === 1 ? 1 :
      Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
};

/**
 * Apply easing function to progress value
 */
export function ease(fn: EasingFunction, t: number): number {
  return EASING_FUNCTIONS[fn](Math.max(0, Math.min(1, t)));
}

/**
 * Calculate appropriate transition duration based on AVO change
 */
export function getTransitionDuration(from: AVO, to: AVO): number {
  const distance = avoDistance(from, to);
  const valenceDrop = from.valence - to.valence;
  const arousalSpike = to.arousal - from.arousal;

  // Urgent: sudden negative change (error state)
  if (valenceDrop > 0.3 && arousalSpike > 0.2) {
    return 200;
  }

  // Recovery: returning to positive
  if (to.valence > from.valence && to.valence > 0.6) {
    return 600 + distance * 400;
  }

  // Default: proportional to distance
  return Math.floor(200 + distance * 800);
}

/**
 * Get recommended easing for a transition
 */
export function getTransitionEasing(from: AVO, to: AVO): EasingFunction {
  const valenceDrop = from.valence - to.valence;
  const arousalSpike = to.arousal - from.arousal;

  // Urgent negative: fast out
  if (valenceDrop > 0.3 && arousalSpike > 0.2) {
    return 'easeOut';
  }

  // Recovery: springy
  if (to.valence > from.valence && to.valence > 0.7) {
    return 'spring';
  }

  // Default
  return 'easeInOut';
}

/**
 * Get complete transition config
 */
export function getTransitionConfig(from: AVO, to: AVO): Required<TransitionOptions> {
  return {
    duration: getTransitionDuration(from, to),
    easing: getTransitionEasing(from, to),
    onComplete: () => {},
  };
}
```

**Step 4: Run test to verify it passes**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/transitions.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add packages/bb-ui/src/emotion/transitions.ts packages/bb-ui/src/emotion/__tests__/transitions.test.ts
git commit -m "feat(bb-ui): add emotion transition and easing functions

- Implement 5 easing functions (linear, easeIn, easeOut, easeInOut, spring)
- Auto-calculate transition duration based on AVO distance
- Detect urgent transitions (sudden negative) for fast response
- Springy easing for recovery states"
```

---

## Task 4: Micro-Expression System

**Files:**
- Create: `packages/bb-ui/src/emotion/micro-expressions.ts`
- Create: `packages/bb-ui/src/emotion/__tests__/micro-expressions.test.ts`

**Step 1: Write failing test**

```typescript
// packages/bb-ui/src/emotion/__tests__/micro-expressions.test.ts
import { describe, it, expect } from 'vitest';
import { applyMicroExpression, createNoiseGenerator } from '../micro-expressions';
import { DEFAULT_MICRO_CONFIG, ANCHOR_STATES } from '../constants';

describe('createNoiseGenerator', () => {
  it('should return values between -1 and 1', () => {
    const noise = createNoiseGenerator(42);
    for (let i = 0; i < 100; i++) {
      const value = noise(i * 0.1);
      expect(value).toBeGreaterThanOrEqual(-1);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('should be deterministic with same seed', () => {
    const noise1 = createNoiseGenerator(42);
    const noise2 = createNoiseGenerator(42);
    expect(noise1(1.5)).toBe(noise2(1.5));
  });
});

describe('applyMicroExpression', () => {
  it('should return original when disabled', () => {
    const base = ANCHOR_STATES.idle;
    const config = { ...DEFAULT_MICRO_CONFIG, enabled: false };
    const result = applyMicroExpression(base, config, 1.0);
    expect(result).toEqual(base);
  });

  it('should add small variations when enabled', () => {
    const base = ANCHOR_STATES.idle;
    const result = applyMicroExpression(base, DEFAULT_MICRO_CONFIG, 1.0);

    // Should be close but not identical
    expect(result.arousal).not.toBe(base.arousal);
    expect(Math.abs(result.arousal - base.arousal)).toBeLessThan(0.05);
  });

  it('should keep values in valid range', () => {
    const extreme = { arousal: 0.99, valence: 0.01, openness: 0.5 };
    const config = { ...DEFAULT_MICRO_CONFIG, arousalNoise: 0.1, valenceNoise: 0.1 };

    for (let t = 0; t < 10; t++) {
      const result = applyMicroExpression(extreme, config, t);
      expect(result.arousal).toBeGreaterThanOrEqual(0);
      expect(result.arousal).toBeLessThanOrEqual(1);
      expect(result.valence).toBeGreaterThanOrEqual(0);
      expect(result.valence).toBeLessThanOrEqual(1);
    }
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/micro-expressions.test.ts
```

Expected: FAIL

**Step 3: Implement micro-expressions.ts**

```typescript
// packages/bb-ui/src/emotion/micro-expressions.ts

import type { AVO, MicroExpressionConfig } from './types';

/**
 * Simple seeded pseudo-random number generator
 */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Create a smooth noise generator (Perlin-like)
 * Returns values between -1 and 1
 */
export function createNoiseGenerator(seed: number = 42) {
  const rand = seededRandom(seed);

  // Pre-generate gradient table
  const gradients: number[] = [];
  for (let i = 0; i < 256; i++) {
    gradients.push(rand() * 2 - 1);
  }

  // Smoothstep interpolation
  const smoothstep = (t: number) => t * t * (3 - 2 * t);

  return (t: number): number => {
    const i0 = Math.floor(t) & 255;
    const i1 = (i0 + 1) & 255;
    const frac = t - Math.floor(t);

    const g0 = gradients[i0];
    const g1 = gradients[i1];

    const d0 = g0 * frac;
    const d1 = g1 * (frac - 1);

    return smoothstep(frac) * (d1 - d0) + d0;
  };
}

// Global noise generators for each dimension (different seeds)
const arousalNoise = createNoiseGenerator(42);
const valenceNoise = createNoiseGenerator(137);
const opennessNoise = createNoiseGenerator(256);

/**
 * Apply micro-expression variations to base AVO state
 */
export function applyMicroExpression(
  base: AVO,
  config: MicroExpressionConfig,
  time: number
): AVO {
  if (!config.enabled) {
    return base;
  }

  const t = time * config.frequency;

  // Apply noise scaled by config
  const noiseA = arousalNoise(t) * config.arousalNoise;
  const noiseV = valenceNoise(t + 100) * config.valenceNoise;
  const noiseO = opennessNoise(t + 200) * config.opennessNoise;

  // Clamp to valid range
  return {
    arousal: Math.max(0, Math.min(1, base.arousal + noiseA)),
    valence: Math.max(0, Math.min(1, base.valence + noiseV)),
    openness: Math.max(0, Math.min(1, base.openness + noiseO)),
  };
}

/**
 * Create a micro-expression animator that tracks time internally
 */
export function createMicroExpressionAnimator(config: MicroExpressionConfig) {
  let time = 0;

  return {
    tick(deltaMs: number) {
      time += deltaMs / 1000;
    },
    apply(base: AVO): AVO {
      return applyMicroExpression(base, config, time);
    },
    reset() {
      time = 0;
    },
  };
}
```

**Step 4: Run test to verify it passes**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/micro-expressions.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add packages/bb-ui/src/emotion/micro-expressions.ts packages/bb-ui/src/emotion/__tests__/micro-expressions.test.ts
git commit -m "feat(bb-ui): add micro-expression system for natural movement

- Smooth Perlin-like noise generator
- Per-dimension noise with configurable amplitude/frequency
- Clamped output to valid AVO range
- Animator helper for frame-based updates"
```

---

## Task 5: Emotion Controller Class

**Files:**
- Create: `packages/bb-ui/src/emotion/controller.ts`
- Create: `packages/bb-ui/src/emotion/__tests__/controller.test.ts`

**Step 1: Write failing test**

```typescript
// packages/bb-ui/src/emotion/__tests__/controller.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EmotionController } from '../controller';
import { ANCHOR_STATES, DEFAULT_AVO } from '../constants';

describe('EmotionController', () => {
  let controller: EmotionController;

  beforeEach(() => {
    controller = new EmotionController();
  });

  afterEach(() => {
    controller.dispose();
  });

  describe('initialization', () => {
    it('should initialize with default AVO', () => {
      expect(controller.getDimensions()).toEqual(DEFAULT_AVO);
    });

    it('should accept initial dimensions', () => {
      const custom = new EmotionController({ initial: { arousal: 0.5, valence: 0.5, openness: 0.5 } });
      expect(custom.getDimensions().arousal).toBe(0.5);
      custom.dispose();
    });

    it('should accept initial anchor state', () => {
      const custom = new EmotionController({ initialAnchor: 'listening' });
      expect(custom.getDimensions()).toEqual(ANCHOR_STATES.listening);
      custom.dispose();
    });
  });

  describe('setDimensions', () => {
    it('should update dimensions immediately', () => {
      controller.setDimensions({ arousal: 0.8 });
      expect(controller.getDimensions().arousal).toBe(0.8);
    });

    it('should clamp out-of-range values', () => {
      controller.setDimensions({ arousal: 1.5, valence: -0.2 });
      const dims = controller.getDimensions();
      expect(dims.arousal).toBe(1);
      expect(dims.valence).toBe(0);
    });

    it('should emit change event', () => {
      const handler = vi.fn();
      controller.on('change', handler);
      controller.setDimensions({ arousal: 0.7 });
      expect(handler).toHaveBeenCalled();
    });
  });

  describe('transitionTo', () => {
    it('should not be transitioning initially', () => {
      expect(controller.isTransitioning()).toBe(false);
    });

    it('should mark as transitioning during transition', () => {
      controller.transitionTo({ arousal: 0.9 }, { duration: 100 });
      expect(controller.isTransitioning()).toBe(true);
    });
  });

  describe('transitionToAnchor', () => {
    it('should transition to anchor state coordinates', () => {
      controller.transitionToAnchor('listening', { duration: 0 });
      // With duration 0, should be immediate
      controller.tick(0);
      expect(controller.getDimensions()).toEqual(ANCHOR_STATES.listening);
    });
  });

  describe('events', () => {
    it('should emit transitionStart on transition', () => {
      const handler = vi.fn();
      controller.on('transitionStart', handler);
      controller.transitionTo({ arousal: 0.9 }, { duration: 100 });
      expect(handler).toHaveBeenCalled();
    });

    it('should unsubscribe correctly', () => {
      const handler = vi.fn();
      const unsub = controller.on('change', handler);
      unsub();
      controller.setDimensions({ arousal: 0.5 });
      expect(handler).not.toHaveBeenCalled();
    });
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/controller.test.ts
```

Expected: FAIL

**Step 3: Implement controller.ts**

```typescript
// packages/bb-ui/src/emotion/controller.ts

import type {
  AVO,
  AnchorState,
  TransitionOptions,
  EasingFunction,
  EmotionEvent,
  MicroExpressionConfig,
  VisualState,
} from './types';
import { ANCHOR_STATES, DEFAULT_AVO, DEFAULT_MICRO_CONFIG, clampAVO } from './constants';
import { blendAVO, computeVisualState } from './mapping';
import { ease, getTransitionConfig } from './transitions';
import { applyMicroExpression } from './micro-expressions';

type EventHandler<T> = (data: T) => void;

interface EmotionControllerEvents {
  change: AVO;
  transitionStart: { from: AVO; to: AVO };
  transitionEnd: AVO;
  anchorReached: AnchorState;
}

interface EmotionControllerOptions {
  initial?: Partial<AVO>;
  initialAnchor?: AnchorState;
  microExpressions?: boolean | MicroExpressionConfig;
}

interface TransitionState {
  from: AVO;
  to: AVO;
  duration: number;
  easing: EasingFunction;
  elapsed: number;
  onComplete?: () => void;
}

export class EmotionController {
  private _dimensions: AVO;
  private _transition: TransitionState | null = null;
  private _microConfig: MicroExpressionConfig;
  private _time: number = 0;
  private _listeners: Map<keyof EmotionControllerEvents, Set<EventHandler<unknown>>> = new Map();
  private _disposed: boolean = false;

  constructor(options: EmotionControllerOptions = {}) {
    // Initialize dimensions
    if (options.initialAnchor) {
      this._dimensions = { ...ANCHOR_STATES[options.initialAnchor] };
    } else if (options.initial) {
      this._dimensions = clampAVO(options.initial);
    } else {
      this._dimensions = { ...DEFAULT_AVO };
    }

    // Initialize micro-expression config
    if (options.microExpressions === false) {
      this._microConfig = { ...DEFAULT_MICRO_CONFIG, enabled: false };
    } else if (typeof options.microExpressions === 'object') {
      this._microConfig = { ...DEFAULT_MICRO_CONFIG, ...options.microExpressions };
    } else {
      this._microConfig = { ...DEFAULT_MICRO_CONFIG };
    }
  }

  /**
   * Get current base dimensions (without micro-expressions)
   */
  getDimensions(): AVO {
    return { ...this._dimensions };
  }

  /**
   * Get current dimensions with micro-expressions applied
   */
  getAnimatedDimensions(): AVO {
    return applyMicroExpression(this._dimensions, this._microConfig, this._time);
  }

  /**
   * Get computed visual state
   */
  getVisualState(): VisualState {
    return computeVisualState(this.getAnimatedDimensions());
  }

  /**
   * Set dimensions immediately (no transition)
   */
  setDimensions(dims: Partial<AVO>): void {
    this._dimensions = clampAVO({ ...this._dimensions, ...dims });
    this._transition = null;
    this._emit('change', this._dimensions);
  }

  /**
   * Transition to target dimensions
   */
  transitionTo(target: Partial<AVO>, options: TransitionOptions = {}): void {
    const from = { ...this._dimensions };
    const to = clampAVO({ ...this._dimensions, ...target });

    const autoConfig = getTransitionConfig(from, to);

    this._transition = {
      from,
      to,
      duration: options.duration ?? autoConfig.duration,
      easing: options.easing ?? autoConfig.easing,
      elapsed: 0,
      onComplete: options.onComplete,
    };

    this._emit('transitionStart', { from, to });
  }

  /**
   * Transition to named anchor state
   */
  transitionToAnchor(anchor: AnchorState, options: TransitionOptions = {}): void {
    this.transitionTo(ANCHOR_STATES[anchor], {
      ...options,
      onComplete: () => {
        this._emit('anchorReached', anchor);
        options.onComplete?.();
      },
    });
  }

  /**
   * Handle emotion event
   */
  handleEvent(event: EmotionEvent): void {
    const intensity = event.intensity ?? 0.5;

    switch (event.type) {
      case 'input_received':
        this.transitionToAnchor('listening');
        break;
      case 'processing_start':
        this.transitionToAnchor('thinking');
        break;
      case 'processing_complete':
        this.transitionToAnchor('responding');
        break;
      case 'error_occurred':
        this.transitionToAnchor(intensity > 0.7 ? 'error' : 'concerned');
        break;
      case 'success':
        this.transitionToAnchor(intensity > 0.7 ? 'proud' : 'satisfied');
        break;
      case 'user_idle':
        this.transitionToAnchor('idle', { duration: 2000 });
        break;
      case 'interrupt':
        this.setDimensions({ arousal: Math.min(this._dimensions.arousal + 0.2, 1) });
        break;
    }
  }

  /**
   * Blend toward target by factor
   */
  blendToward(target: Partial<AVO>, factor: number): void {
    const to = clampAVO({ ...this._dimensions, ...target });
    this._dimensions = blendAVO(this._dimensions, to, factor);
    this._emit('change', this._dimensions);
  }

  /**
   * Check if transitioning
   */
  isTransitioning(): boolean {
    return this._transition !== null;
  }

  /**
   * Cancel current transition
   */
  cancelTransition(): void {
    this._transition = null;
  }

  /**
   * Subscribe to events
   */
  on<K extends keyof EmotionControllerEvents>(
    event: K,
    handler: EventHandler<EmotionControllerEvents[K]>
  ): () => void {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event)!.add(handler as EventHandler<unknown>);

    return () => {
      this._listeners.get(event)?.delete(handler as EventHandler<unknown>);
    };
  }

  /**
   * Update tick - call each frame
   */
  tick(deltaMs: number): void {
    if (this._disposed) return;

    this._time += deltaMs / 1000;

    if (this._transition) {
      this._transition.elapsed += deltaMs;
      const progress = Math.min(this._transition.elapsed / this._transition.duration, 1);
      const easedProgress = ease(this._transition.easing, progress);

      this._dimensions = blendAVO(this._transition.from, this._transition.to, easedProgress);
      this._emit('change', this._dimensions);

      if (progress >= 1) {
        const onComplete = this._transition.onComplete;
        this._transition = null;
        this._emit('transitionEnd', this._dimensions);
        onComplete?.();
      }
    }
  }

  /**
   * Dispose controller
   */
  dispose(): void {
    this._disposed = true;
    this._listeners.clear();
    this._transition = null;
  }

  private _emit<K extends keyof EmotionControllerEvents>(
    event: K,
    data: EmotionControllerEvents[K]
  ): void {
    this._listeners.get(event)?.forEach((handler) => handler(data));
  }
}
```

**Step 4: Run test to verify it passes**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/controller.test.ts
```

Expected: PASS

**Step 5: Commit**

```bash
git add packages/bb-ui/src/emotion/controller.ts packages/bb-ui/src/emotion/__tests__/controller.test.ts
git commit -m "feat(bb-ui): add EmotionController class

- Full lifecycle management (init, tick, dispose)
- Smooth transitions with auto-calculated duration/easing
- Event system (change, transitionStart, transitionEnd, anchorReached)
- Emotion event handling for agent behaviors
- Micro-expression integration"
```

---

## Task 6: React Hook (useEmotion)

**Files:**
- Create: `packages/bb-ui/src/emotion/hooks/useEmotion.ts`
- Create: `packages/bb-ui/src/emotion/hooks/index.ts`
- Create: `packages/bb-ui/src/emotion/__tests__/useEmotion.test.ts`

**Step 1: Write failing test**

```typescript
// packages/bb-ui/src/emotion/__tests__/useEmotion.test.ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useEmotion } from '../hooks/useEmotion';
import { ANCHOR_STATES } from '../constants';

describe('useEmotion', () => {
  it('should initialize with default dimensions', () => {
    const { result } = renderHook(() => useEmotion());
    expect(result.current.dimensions).toBeDefined();
    expect(result.current.dimensions.arousal).toBeGreaterThanOrEqual(0);
  });

  it('should initialize with custom anchor', () => {
    const { result } = renderHook(() => useEmotion({ initialAnchor: 'listening' }));
    expect(result.current.baseDimensions).toEqual(ANCHOR_STATES.listening);
  });

  it('should update dimensions with set()', () => {
    const { result } = renderHook(() => useEmotion());

    act(() => {
      result.current.set({ arousal: 0.9 });
    });

    expect(result.current.dimensions.arousal).toBe(0.9);
  });

  it('should provide visual state', () => {
    const { result } = renderHook(() => useEmotion());
    expect(result.current.visualState).toBeDefined();
    expect(result.current.visualState.breathingRate).toBeGreaterThan(0);
  });

  it('should call onChange when dimensions change', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useEmotion({ onChange }));

    act(() => {
      result.current.set({ arousal: 0.5 });
    });

    expect(onChange).toHaveBeenCalled();
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/useEmotion.test.ts
```

Expected: FAIL

**Step 3: Implement useEmotion.ts**

```typescript
// packages/bb-ui/src/emotion/hooks/useEmotion.ts
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { AVO, AnchorState, TransitionOptions, EmotionEvent, VisualState, MicroExpressionConfig } from '../types';
import { EmotionController } from '../controller';
import { ANCHOR_STATES } from '../constants';

export interface UseEmotionOptions {
  /** Initial dimensions */
  initial?: Partial<AVO>;
  /** Initial anchor state (overrides initial) */
  initialAnchor?: AnchorState;
  /** Enable micro-expressions */
  microExpressions?: boolean | MicroExpressionConfig;
  /** Callback on dimension change */
  onChange?: (dimensions: AVO) => void;
  /** Auto-tick with requestAnimationFrame */
  autoTick?: boolean;
}

export interface UseEmotionResult {
  /** Current dimensions (with micro-expressions if enabled) */
  dimensions: AVO;
  /** Base dimensions (without micro-expressions) */
  baseDimensions: AVO;
  /** Computed visual properties */
  visualState: VisualState;
  /** Set dimensions instantly */
  set: (dimensions: Partial<AVO>) => void;
  /** Transition to dimensions */
  transition: (dimensions: Partial<AVO>, options?: TransitionOptions) => void;
  /** Transition to anchor state */
  goTo: (anchor: AnchorState, options?: TransitionOptions) => void;
  /** Handle emotion event */
  emit: (event: EmotionEvent) => void;
  /** Currently transitioning */
  isTransitioning: boolean;
  /** Manual tick (if autoTick disabled) */
  tick: (deltaMs: number) => void;
}

export function useEmotion(options: UseEmotionOptions = {}): UseEmotionResult {
  const {
    initial,
    initialAnchor,
    microExpressions = true,
    onChange,
    autoTick = true,
  } = options;

  // Create controller ref (stable across renders)
  const controllerRef = useRef<EmotionController | null>(null);

  if (!controllerRef.current) {
    controllerRef.current = new EmotionController({
      initial,
      initialAnchor,
      microExpressions,
    });
  }

  const controller = controllerRef.current;

  // State for React reactivity
  const [dimensions, setDimensions] = useState<AVO>(controller.getAnimatedDimensions());
  const [baseDimensions, setBaseDimensions] = useState<AVO>(controller.getDimensions());
  const [visualState, setVisualState] = useState<VisualState>(controller.getVisualState());
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Subscribe to controller changes
  useEffect(() => {
    const unsub = controller.on('change', (dims) => {
      setBaseDimensions({ ...dims });
      setDimensions(controller.getAnimatedDimensions());
      setVisualState(controller.getVisualState());
      onChange?.(dims);
    });

    const unsubStart = controller.on('transitionStart', () => {
      setIsTransitioning(true);
    });

    const unsubEnd = controller.on('transitionEnd', () => {
      setIsTransitioning(false);
    });

    return () => {
      unsub();
      unsubStart();
      unsubEnd();
    };
  }, [controller, onChange]);

  // Auto-tick with RAF
  useEffect(() => {
    if (!autoTick) return;

    let lastTime = performance.now();
    let rafId: number;

    const tick = (time: number) => {
      const delta = time - lastTime;
      lastTime = time;

      controller.tick(delta);
      setDimensions(controller.getAnimatedDimensions());
      setVisualState(controller.getVisualState());

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [controller, autoTick]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      controller.dispose();
    };
  }, [controller]);

  // Stable callbacks
  const set = useCallback((dims: Partial<AVO>) => {
    controller.setDimensions(dims);
  }, [controller]);

  const transition = useCallback((dims: Partial<AVO>, opts?: TransitionOptions) => {
    controller.transitionTo(dims, opts);
  }, [controller]);

  const goTo = useCallback((anchor: AnchorState, opts?: TransitionOptions) => {
    controller.transitionToAnchor(anchor, opts);
  }, [controller]);

  const emit = useCallback((event: EmotionEvent) => {
    controller.handleEvent(event);
  }, [controller]);

  const tick = useCallback((deltaMs: number) => {
    controller.tick(deltaMs);
  }, [controller]);

  return {
    dimensions,
    baseDimensions,
    visualState,
    set,
    transition,
    goTo,
    emit,
    isTransitioning,
    tick,
  };
}
```

**Step 4: Create hooks/index.ts barrel**

```typescript
// packages/bb-ui/src/emotion/hooks/index.ts
export { useEmotion } from './useEmotion';
export type { UseEmotionOptions, UseEmotionResult } from './useEmotion';
```

**Step 5: Run test to verify it passes**

```bash
cd packages/bb-ui && bun test src/emotion/__tests__/useEmotion.test.ts
```

Expected: PASS

**Step 6: Commit**

```bash
git add packages/bb-ui/src/emotion/hooks/
git commit -m "feat(bb-ui): add useEmotion React hook

- Full reactive state management
- Auto-tick with requestAnimationFrame
- Stable callbacks (set, transition, goTo, emit)
- Visual state computation
- Proper cleanup on unmount"
```

---

## Task 7: Module Index and Exports

**Files:**
- Create: `packages/bb-ui/src/emotion/index.ts`
- Modify: `packages/bb-ui/src/index.ts`
- Modify: `packages/bb-ui/package.json`

**Step 1: Create emotion module index**

```typescript
// packages/bb-ui/src/emotion/index.ts

// Types
export type {
  AVO,
  AVODimensions,
  AnchorState,
  EasingFunction,
  TransitionOptions,
  VisualState,
  EmotionEvent,
  MicroExpressionConfig,
  LegacyGlyphState,
} from './types';

// Constants
export {
  ANCHOR_STATES,
  LEGACY_STATE_MAP,
  DEFAULT_AVO,
  DEFAULT_MICRO_CONFIG,
  DEFAULT_TRANSITION_DURATIONS,
  isValidAVO,
  clampAVO,
} from './constants';

// Mapping
export {
  mapArousal,
  mapValence,
  mapOpenness,
  computeVisualState,
  avoDistance,
  blendAVO,
} from './mapping';

// Transitions
export {
  ease,
  getTransitionDuration,
  getTransitionEasing,
  getTransitionConfig,
} from './transitions';

// Micro-expressions
export {
  createNoiseGenerator,
  applyMicroExpression,
  createMicroExpressionAnimator,
} from './micro-expressions';

// Controller
export { EmotionController } from './controller';

// Hooks
export { useEmotion } from './hooks';
export type { UseEmotionOptions, UseEmotionResult } from './hooks';
```

**Step 2: Update main index.ts to export emotion module**

Add to `packages/bb-ui/src/index.ts`:

```typescript
// Emotion system
export * from './emotion';
```

**Step 3: Update package.json exports**

Add to the "exports" section of `packages/bb-ui/package.json`:

```json
"./emotion": {
  "types": "./dist/emotion/index.d.ts",
  "import": "./dist/emotion/index.js"
}
```

**Step 4: Run typecheck**

```bash
cd packages/bb-ui && bun run typecheck
```

Expected: No errors

**Step 5: Commit**

```bash
git add packages/bb-ui/src/emotion/index.ts packages/bb-ui/src/index.ts packages/bb-ui/package.json
git commit -m "feat(bb-ui): export emotion module

- Add emotion/index.ts barrel export
- Add to main index.ts
- Add package.json export path"
```

---

## Task 8: Integration with GlyphObject

**Files:**
- Modify: `apps/backbay/client/web/src/components/three/glyph/types.ts`
- Modify: `apps/backbay/client/web/src/components/three/glyph/GlyphObject.tsx`
- Create: `apps/backbay/client/web/src/components/three/glyph/useGlyphEmotion.ts`

**Step 1: Update glyph types to support AVO**

```typescript
// apps/backbay/client/web/src/components/three/glyph/types.ts

import type { AVO, AnchorState, VisualState } from '@backbay/bb-ui/emotion';

/** Legacy state for backward compatibility */
export type GlyphState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'responding'
  | 'success'
  | 'error'
  | 'sleep';

export interface GlyphObjectProps {
  /** Legacy state (will be converted to AVO) */
  state?: GlyphState;
  /** Direct AVO dimensions (overrides state) */
  dimensions?: AVO;
  /** Pre-computed visual state (overrides dimensions) */
  visualState?: VisualState;
  /** Scale factor */
  scale?: number;
  /** Position in 3D space */
  position?: [number, number, number];
  /** Visual variant */
  variant?: 'sentinel' | 'console' | 'graph';
  /** Custom model URL */
  modelUrl?: string;
}
```

**Step 2: Create useGlyphEmotion hook**

```typescript
// apps/backbay/client/web/src/components/three/glyph/useGlyphEmotion.ts

import { useMemo } from 'react';
import {
  useEmotion,
  LEGACY_STATE_MAP,
  ANCHOR_STATES,
  computeVisualState,
  type AVO,
  type VisualState,
  type AnchorState,
} from '@backbay/bb-ui/emotion';
import type { GlyphState } from './types';

interface UseGlyphEmotionOptions {
  /** Legacy state */
  state?: GlyphState;
  /** Direct AVO dimensions */
  dimensions?: AVO;
  /** Pre-computed visual state */
  visualState?: VisualState;
}

export function useGlyphEmotion(options: UseGlyphEmotionOptions) {
  const { state, dimensions: directDimensions, visualState: directVisualState } = options;

  // If visual state provided directly, use it
  if (directVisualState) {
    return {
      dimensions: directDimensions ?? ANCHOR_STATES.idle,
      visualState: directVisualState,
    };
  }

  // If dimensions provided directly, compute visual state
  if (directDimensions) {
    return {
      dimensions: directDimensions,
      visualState: computeVisualState(directDimensions),
    };
  }

  // Convert legacy state to anchor, use emotion hook
  const initialAnchor: AnchorState = state ? LEGACY_STATE_MAP[state] : 'idle';

  const emotion = useEmotion({
    initialAnchor,
    microExpressions: true,
  });

  // Transition when legacy state changes
  useMemo(() => {
    if (state) {
      const anchor = LEGACY_STATE_MAP[state];
      emotion.goTo(anchor);
    }
  }, [state]);

  return {
    dimensions: emotion.dimensions,
    visualState: emotion.visualState,
  };
}
```

**Step 3: Update GlyphObject to use emotion system**

Update `apps/backbay/client/web/src/components/three/glyph/GlyphObject.tsx` to apply visual state to materials and animations. Key changes:

1. Import useGlyphEmotion
2. Apply visualState.coreHue to core material
3. Apply visualState.breathingRate to animation speed
4. Apply visualState.ringRotationSpeed to ring rotation
5. Apply visualState.scaleFactor to overall scale

**Step 4: Run the app to verify visually**

```bash
cd apps/backbay/client/web && bun dev
```

Navigate to `/demo/agent` to verify the glyph responds to emotion states.

**Step 5: Commit**

```bash
git add apps/backbay/client/web/src/components/three/glyph/
git commit -m "feat(backbay): integrate emotion system with GlyphObject

- Update types to support AVO dimensions
- Add useGlyphEmotion hook for legacy state conversion
- Apply visual state to materials and animations
- Backward compatible with legacy GlyphState"
```

---

## Task 9: Storybook Stories

**Files:**
- Create: `packages/bb-ui/src/emotion/__stories__/Emotion.stories.tsx`

**Step 1: Create emotion stories**

```typescript
// packages/bb-ui/src/emotion/__stories__/Emotion.stories.tsx

import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { useEmotion, ANCHOR_STATES, type AnchorState } from '../index';

const EmotionDemo = () => {
  const { dimensions, visualState, goTo, isTransitioning } = useEmotion({
    initialAnchor: 'idle',
  });

  const anchors = Object.keys(ANCHOR_STATES) as AnchorState[];

  return (
    <div style={{ padding: 20, fontFamily: 'monospace', background: '#111', color: '#fff', minHeight: '100vh' }}>
      <h2>Glyph Emotion System</h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div>
          <h3>Current Dimensions (AVO)</h3>
          <pre style={{ background: '#222', padding: 10, borderRadius: 4 }}>
            {JSON.stringify(dimensions, null, 2)}
          </pre>

          <h3>Transitioning: {isTransitioning ? 'Yes' : 'No'}</h3>
        </div>

        <div>
          <h3>Visual State</h3>
          <pre style={{ background: '#222', padding: 10, borderRadius: 4, fontSize: 11 }}>
            {JSON.stringify(visualState, null, 2)}
          </pre>
        </div>
      </div>

      <h3>Anchor States</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {anchors.map((anchor) => (
          <button
            key={anchor}
            onClick={() => goTo(anchor)}
            style={{
              padding: '8px 12px',
              background: '#333',
              border: '1px solid #555',
              borderRadius: 4,
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            {anchor}
          </button>
        ))}
      </div>

      {/* Visual preview */}
      <div style={{ marginTop: 20 }}>
        <h3>Visual Preview</h3>
        <div
          style={{
            width: 100,
            height: 100,
            borderRadius: '50%',
            background: `hsl(${visualState.coreHue}, ${visualState.coreSaturation * 100}%, 50%)`,
            transform: `scale(${visualState.scaleFactor})`,
            boxShadow: `0 0 ${visualState.emissiveIntensity * 30}px hsl(${visualState.coreHue}, 80%, 60%)`,
            transition: 'all 0.3s ease',
          }}
        />
      </div>
    </div>
  );
};

const meta: Meta = {
  title: 'Emotion/EmotionSystem',
  component: EmotionDemo,
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
```

**Step 2: Run storybook**

```bash
cd packages/bb-ui && bun run storybook
```

**Step 3: Commit**

```bash
git add packages/bb-ui/src/emotion/__stories__/
git commit -m "docs(bb-ui): add emotion system storybook stories

- Interactive demo of all anchor states
- Live AVO dimension display
- Visual state preview"
```

---

## Task 10: Documentation Update

**Files:**
- Update: `packages/bb-ui/README.md`

**Step 1: Add emotion system section to README**

Add section documenting:
- Overview of AVO model
- Basic usage with useEmotion hook
- Anchor states reference
- Integration with GlyphObject

**Step 2: Commit**

```bash
git add packages/bb-ui/README.md
git commit -m "docs(bb-ui): document emotion system in README"
```

---

## Summary

**Total Tasks:** 10
**Estimated Commits:** 10

**Files Created:**
- `packages/bb-ui/src/emotion/types.ts`
- `packages/bb-ui/src/emotion/constants.ts`
- `packages/bb-ui/src/emotion/mapping.ts`
- `packages/bb-ui/src/emotion/transitions.ts`
- `packages/bb-ui/src/emotion/micro-expressions.ts`
- `packages/bb-ui/src/emotion/controller.ts`
- `packages/bb-ui/src/emotion/hooks/useEmotion.ts`
- `packages/bb-ui/src/emotion/hooks/index.ts`
- `packages/bb-ui/src/emotion/index.ts`
- `packages/bb-ui/src/emotion/__tests__/*.test.ts`
- `packages/bb-ui/src/emotion/__stories__/Emotion.stories.tsx`
- `apps/backbay/client/web/src/components/three/glyph/useGlyphEmotion.ts`

**Files Modified:**
- `packages/bb-ui/src/index.ts`
- `packages/bb-ui/package.json`
- `packages/bb-ui/README.md`
- `apps/backbay/client/web/src/components/three/glyph/types.ts`
- `apps/backbay/client/web/src/components/three/glyph/GlyphObject.tsx`

---

**Plan complete and saved to `docs/plans/2025-01-19-glyph-emotion-system-impl.md`.**

**Two execution options:**

**1. Subagent-Driven (this session)** - I dispatch fresh subagent per task, review between tasks, fast iteration

**2. Parallel Session (separate)** - Open new session with executing-plans, batch execution with checkpoints

**Which approach?**
