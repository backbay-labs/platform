/**
 * Sigil Transition Configurations
 *
 * Defines how mode transitions animate between frame packs.
 *
 * Transition types:
 * - cut: Instant swap at frame boundary
 * - crossfade: Both frame packs render, opacity lerp
 * - glitch: 3-frame stutter with jitter, then swap ("caught in 4k")
 */

import type { SigilMode, TransitionType, TransitionConfig } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Transition Definitions
// ─────────────────────────────────────────────────────────────────────────────

type TransitionKey = `${SigilMode}→${SigilMode}` | `*→${SigilMode}`;

const TRANSITION_MAP: Partial<Record<TransitionKey, TransitionConfig>> = {
  // Normal flow - crossfades
  'idle→routing': { type: 'crossfade', duration: 200 },
  'routing→dispatch': { type: 'crossfade', duration: 150 },
  'routing→idle': { type: 'crossfade', duration: 300 },

  // Dispatch splits - cut for instant parallel feel
  'dispatch→speculate': { type: 'cut', duration: 0 },
  'dispatch→voting': { type: 'crossfade', duration: 200 }, // single-agent path

  // Convergence - slower crossfade
  'speculate→voting': { type: 'crossfade', duration: 300 },

  // Gating - cut for sharp checkpoint feel
  'voting→gating': { type: 'cut', duration: 0 },

  // Success - satisfying slow fade
  'gating→idle': { type: 'crossfade', duration: 400 },

  // Error transitions - glitch effect
  '*→error': { type: 'glitch', duration: 100 },
  'gating→error': { type: 'glitch', duration: 100 },

  // Recovery - slow deliberate fade
  'error→idle': { type: 'crossfade', duration: 500 },

  // Abort/cancel - medium fade back
  'dispatch→idle': { type: 'crossfade', duration: 300 },
  'speculate→idle': { type: 'crossfade', duration: 300 },
  'voting→idle': { type: 'crossfade', duration: 300 },
};

// Default for undefined transitions
const DEFAULT_TRANSITION: TransitionConfig = {
  type: 'crossfade',
  duration: 200,
};

// ─────────────────────────────────────────────────────────────────────────────
// Lookup
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get the transition config for a mode change.
 */
export function getTransitionConfig(
  from: SigilMode,
  to: SigilMode
): TransitionConfig {
  // Check specific transition
  const specificKey: TransitionKey = `${from}→${to}`;
  if (TRANSITION_MAP[specificKey]) {
    return TRANSITION_MAP[specificKey];
  }

  // Check wildcard (for error)
  const wildcardKey: TransitionKey = `*→${to}`;
  if (TRANSITION_MAP[wildcardKey]) {
    return TRANSITION_MAP[wildcardKey];
  }

  return DEFAULT_TRANSITION;
}

// ─────────────────────────────────────────────────────────────────────────────
// Transition State
// ─────────────────────────────────────────────────────────────────────────────

export interface TransitionState {
  active: boolean;
  type: TransitionType;
  progress: number; // 0-1
  fromMode: SigilMode | null;
  toMode: SigilMode | null;
  startTime: number;
  duration: number;
}

export function createTransitionState(): TransitionState {
  return {
    active: false,
    type: 'cut',
    progress: 1,
    fromMode: null,
    toMode: null,
    startTime: 0,
    duration: 0,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Glitch Effect Parameters
// ─────────────────────────────────────────────────────────────────────────────

export interface GlitchParams {
  /** Number of stutter frames */
  stutterFrames: number;
  /** Jitter displacement in px */
  jitterAmount: number;
  /** Opacity flicker range */
  flickerRange: [number, number];
}

export const GLITCH_PARAMS: GlitchParams = {
  stutterFrames: 3,
  jitterAmount: 4,
  flickerRange: [0.3, 1.0],
};

/**
 * Generate glitch jitter values for a frame.
 * Uses simple deterministic pattern for reproducibility.
 */
export function getGlitchJitter(frameIndex: number): { x: number; y: number } {
  const patterns = [
    { x: -3, y: 2 },
    { x: 4, y: -1 },
    { x: -2, y: -3 },
    { x: 1, y: 4 },
    { x: -4, y: 0 },
    { x: 3, y: -2 },
  ];
  return patterns[frameIndex % patterns.length];
}

/**
 * Generate glitch opacity for a frame.
 */
export function getGlitchOpacity(frameIndex: number): number {
  const pattern = [1.0, 0.4, 0.9, 0.3, 0.8, 0.5];
  return pattern[frameIndex % pattern.length];
}

// ─────────────────────────────────────────────────────────────────────────────
// Easing Functions
// ─────────────────────────────────────────────────────────────────────────────

export type EasingFunction = (t: number) => number;

export const EASINGS: Record<string, EasingFunction> = {
  linear: (t) => t,
  easeIn: (t) => t * t,
  easeOut: (t) => t * (2 - t),
  easeInOut: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  // Glitch: steps for stutter effect
  glitchStep: (t) => Math.floor(t * GLITCH_PARAMS.stutterFrames) / GLITCH_PARAMS.stutterFrames,
};

/**
 * Get easing function for a transition type.
 */
export function getTransitionEasing(type: TransitionType): EasingFunction {
  switch (type) {
    case 'cut':
      return EASINGS.linear;
    case 'crossfade':
      return EASINGS.easeInOut;
    case 'glitch':
      return EASINGS.glitchStep;
    default:
      return EASINGS.linear;
  }
}
