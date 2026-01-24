/**
 * Epoch CSS Variable Generation
 * Converts epoch state into CSS custom properties for theming
 */

import type { EpochState } from './types';
import { interpolateEpochProgress } from './state';

/**
 * Prefix for all epoch CSS variables
 */
export const CSS_VAR_PREFIX = '--epoch';

/**
 * CSS variable mapping type
 */
export type EpochCssVariables = Record<string, string>;

/**
 * Convert epoch state to CSS custom property object
 * All variables are prefixed with --epoch-*
 */
export function epochToCssVariables(epoch: EpochState): EpochCssVariables {
  const { palette, mood, geometry_bias, signals } = epoch;

  // Calculate derived values
  const beatDuration = Math.round(60000 / mood.tempo_bpm);
  const progress = interpolateEpochProgress(epoch);

  return {
    // Palette colors
    [`${CSS_VAR_PREFIX}-primary`]: palette.primary,
    [`${CSS_VAR_PREFIX}-secondary`]: palette.secondary,
    [`${CSS_VAR_PREFIX}-accent`]: palette.accent,
    [`${CSS_VAR_PREFIX}-void`]: palette.void,
    [`${CSS_VAR_PREFIX}-glow`]: palette.glow,

    // Mood / animation timing
    [`${CSS_VAR_PREFIX}-tempo`]: `${mood.tempo_bpm}bpm`,
    [`${CSS_VAR_PREFIX}-beat-duration`]: `${beatDuration}ms`,
    [`${CSS_VAR_PREFIX}-energy`]: String(mood.energy),
    [`${CSS_VAR_PREFIX}-light-dark`]: String(mood.light_dark),

    // Geometry biases (for CSS-based generative effects)
    [`${CSS_VAR_PREFIX}-curves`]: String(geometry_bias.curves_vs_angles),
    [`${CSS_VAR_PREFIX}-density`]: String(geometry_bias.density),
    [`${CSS_VAR_PREFIX}-symmetry`]: String(geometry_bias.symmetry_preference),

    // Style weights
    [`${CSS_VAR_PREFIX}-weight-gothic`]: String(geometry_bias.style_weights.gothic),
    [`${CSS_VAR_PREFIX}-weight-circuit`]: String(geometry_bias.style_weights.circuit),
    [`${CSS_VAR_PREFIX}-weight-runic`]: String(geometry_bias.style_weights.runic),
    [`${CSS_VAR_PREFIX}-weight-organic`]: String(geometry_bias.style_weights.organic),

    // Signals
    [`${CSS_VAR_PREFIX}-lunar`]: String(signals.lunar_phase),
    [`${CSS_VAR_PREFIX}-sentiment`]: String(signals.reality_sentiment),

    // Progress and timing
    [`${CSS_VAR_PREFIX}-progress`]: String(progress),
    [`${CSS_VAR_PREFIX}-day`]: String(epoch.epoch_day),
    [`${CSS_VAR_PREFIX}-total-days`]: String(epoch.epoch_total_days),

    // Epoch identity
    [`${CSS_VAR_PREFIX}-id`]: `"${epoch.epoch_id}"`,
    [`${CSS_VAR_PREFIX}-name`]: `"${epoch.epoch_name}"`,
  };
}

/**
 * Apply epoch theme to an element (defaults to document root)
 * Sets all CSS custom properties on the element's style
 */
export function applyEpochTheme(
  epoch: EpochState,
  element?: HTMLElement
): void {
  const target = element ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;

  const variables = epochToCssVariables(epoch);

  for (const [property, value] of Object.entries(variables)) {
    target.style.setProperty(property, value);
  }
}

/**
 * Remove epoch theme from an element
 */
export function clearEpochTheme(
  element?: HTMLElement
): void {
  const target = element ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;

  const props = [
    'primary', 'secondary', 'accent', 'void', 'glow',
    'tempo', 'beat-duration', 'energy', 'light-dark',
    'curves', 'density', 'symmetry',
    'weight-gothic', 'weight-circuit', 'weight-runic', 'weight-organic',
    'lunar', 'sentiment',
    'progress', 'day', 'total-days',
    'id', 'name',
  ];

  for (const prop of props) {
    target.style.removeProperty(`${CSS_VAR_PREFIX}-${prop}`);
  }
}

/**
 * Generate a CSS gradient string from epoch palette
 */
export function generateEpochGradient(
  epoch: EpochState,
  type: 'radial' | 'linear' = 'radial',
  direction: string = 'ellipse at center'
): string {
  const { palette, mood } = epoch;

  // Adjust gradient based on light_dark mood
  const glowOpacity = Math.round(mood.light_dark * 40 + 20);
  const glowColorWithOpacity = palette.glow.length === 7
    ? `${palette.glow}${glowOpacity.toString(16).padStart(2, '0')}`
    : palette.glow;

  if (type === 'linear') {
    return `linear-gradient(${direction}, ${palette.void} 0%, ${glowColorWithOpacity} 50%, ${palette.primary}22 100%)`;
  }

  // Radial gradient - void at edges, glow toward center
  return `radial-gradient(${direction}, ${glowColorWithOpacity} 0%, ${palette.primary}11 40%, ${palette.void} 100%)`;
}

/**
 * Get CSS animation timing based on epoch tempo
 */
export function getEpochAnimationTiming(epoch: EpochState): {
  beat: number;
  halfBeat: number;
  doubleBeat: number;
  bar: number;
} {
  const beat = 60000 / epoch.mood.tempo_bpm;
  return {
    beat,
    halfBeat: beat / 2,
    doubleBeat: beat * 2,
    bar: beat * 4, // 4/4 time signature
  };
}

/**
 * Create CSS keyframe timing string for epoch-synced animations
 */
export function epochTimingFunction(epoch: EpochState): string {
  const { energy } = epoch.mood;

  // Higher energy = snappier easing
  if (energy > 0.7) {
    return 'cubic-bezier(0.4, 0, 0.2, 1)'; // Snappy
  } else if (energy < 0.3) {
    return 'cubic-bezier(0.25, 0.1, 0.25, 1)'; // Gentle
  }

  return 'cubic-bezier(0.33, 0, 0.67, 1)'; // Balanced
}
