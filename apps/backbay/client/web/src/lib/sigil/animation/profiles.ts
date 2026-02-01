/**
 * Sigil Animation Style Profiles
 *
 * Mode = what state
 * Profile = what energy
 *
 * Each profile defines how animations feel, not what they show.
 */

import type { StyleProfile, StyleProfileName } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Profile Definitions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * CLOCKWORK
 * "everything is fine"
 *
 * Too precise. Unnervingly perfect timing.
 * The kind of calm that makes you nervous.
 * Metronomic. No jitter. Watching.
 */
const clockwork: StyleProfile = {
  name: 'clockwork',
  duration: 1600,
  easing: 'linear',
  glowIntensity: 0.6,
  sparkDensity: 0.4,
  jitterAmount: 0,
  scanSpeed: 1.0,
};

/**
 * RITUAL
 * "we've been here before"
 *
 * Slow like it knows something.
 * Longer dwells on certain frames.
 * Glow breathes like it's alive.
 * Ancient but it saw your browser history.
 */
const ritual: StyleProfile = {
  name: 'ritual',
  duration: 2800,
  easing: 'ease-in-out',
  glowIntensity: 0.9,
  sparkDensity: 0.3,
  jitterAmount: 1,
  scanSpeed: 0.5,
};

/**
 * COMPUTE
 * "processing your request"
 *
 * Fast. Too fast.
 * Sparks everywhere.
 * Scan never stops.
 * Working on *something*.
 * You didn't ask what.
 */
const compute: StyleProfile = {
  name: 'compute',
  duration: 800,
  easing: 'ease-out',
  glowIntensity: 0.5,
  sparkDensity: 0.9,
  jitterAmount: 2,
  scanSpeed: 2.0,
};

/**
 * STEALTH
 * "i was never here"
 *
 * Barely moving. Is it frozen?
 * No - watch closer.
 * Minimal glow.
 * Plausible deniability.
 * If you saw it animate, no you didn't.
 */
const stealth: StyleProfile = {
  name: 'stealth',
  duration: 3200,
  easing: 'ease-in',
  glowIntensity: 0.2,
  sparkDensity: 0.1,
  jitterAmount: 0,
  scanSpeed: 0.3,
};

// ─────────────────────────────────────────────────────────────────────────────
// Profile Registry
// ─────────────────────────────────────────────────────────────────────────────

export const STYLE_PROFILES: Record<StyleProfileName, StyleProfile> = {
  clockwork,
  ritual,
  compute,
  stealth,
};

export const DEFAULT_PROFILE: StyleProfileName = 'clockwork';

// ─────────────────────────────────────────────────────────────────────────────
// Error Mode Overrides
// ─────────────────────────────────────────────────────────────────────────────

/**
 * ERROR MODE: "caught in 4k"
 *
 * Applied on top of any profile when mode === 'error'.
 * Glitchy, asymmetric, the mask slipped.
 * Jitter says "technical difficulties" but the vibe says "we both know what happened."
 */
export const ERROR_OVERRIDES: Partial<StyleProfile> = {
  jitterAmount: 3,
  easing: 'steps(3, jump-none)',
};

export const ERROR_GLOW_COLOR = 'var(--sigil-error, #dc2f02)';

// ─────────────────────────────────────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────────────────────────────────────

export function getProfile(name: StyleProfileName): StyleProfile {
  return STYLE_PROFILES[name];
}

export function getEffectiveProfile(
  name: StyleProfileName,
  isError: boolean
): StyleProfile {
  const base = STYLE_PROFILES[name];
  if (!isError) return base;

  return {
    ...base,
    ...ERROR_OVERRIDES,
  };
}
