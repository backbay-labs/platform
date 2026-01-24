/**
 * Extended Epoch Theme System
 * Typography, motion, and effects theming based on epoch state
 */

import type { EpochState } from './types';

/**
 * Typography settings derived from epoch
 */
export interface EpochTypography {
  /** Font family name */
  fontFamily: string;
  /** Display font for headers */
  displayFont: string;
  /** Base font weight (100-900) */
  fontWeight: number;
  /** Letter spacing in em */
  letterSpacing: string;
  /** Line height multiplier */
  lineHeight: number;
  /** Text rendering hint */
  textRendering: 'auto' | 'optimizeSpeed' | 'optimizeLegibility' | 'geometricPrecision';
}

/**
 * Motion/animation settings derived from epoch
 */
export interface EpochMotion {
  /** Cubic bezier easing function */
  easing: string;
  /** Base duration for transitions */
  duration: string;
  /** Animation intensity multiplier (0-1) */
  intensity: number;
  /** Stagger delay for sequenced animations */
  staggerDelay: string;
  /** Prefer reduced motion */
  reducedMotion: boolean;
}

/**
 * Visual effects settings derived from epoch
 */
export interface EpochEffects {
  /** Blur radius for glass effects */
  blur: number;
  /** Glow spread radius */
  glow: number;
  /** Film grain intensity (0-1) */
  grain: number;
  /** Vignette intensity (0-1) */
  vignette: number;
  /** Scanline opacity (0-1) */
  scanlines: number;
  /** Chromatic aberration intensity (0-1) */
  chromaticAberration: number;
}

/**
 * Complete extended epoch theme
 */
export interface EpochTheme {
  typography: EpochTypography;
  motion: EpochMotion;
  effects: EpochEffects;
}

/**
 * Font families by epoch mood
 */
const MOOD_FONTS: Record<string, { body: string; display: string }> = {
  dark: {
    body: '"JetBrains Mono", "Fira Code", monospace',
    display: '"Orbitron", "Rajdhani", sans-serif',
  },
  light: {
    body: '"Space Grotesk", "DM Sans", sans-serif',
    display: '"Syne", "Unbounded", sans-serif',
  },
  energetic: {
    body: '"Space Mono", "IBM Plex Mono", monospace',
    display: '"Audiowide", "Teko", sans-serif',
  },
  calm: {
    body: '"Inter", "Plus Jakarta Sans", sans-serif',
    display: '"Playfair Display", "Cormorant", serif',
  },
};

/**
 * Derive typography from epoch state
 */
export function deriveTypography(epoch: EpochState): EpochTypography {
  const { light_dark, energy } = epoch.mood;

  // Select fonts based on mood
  let fonts: { body: string; display: string };
  if (light_dark < 0.3) {
    fonts = energy > 0.6 ? MOOD_FONTS.energetic : MOOD_FONTS.dark;
  } else if (light_dark > 0.7) {
    fonts = energy > 0.6 ? MOOD_FONTS.energetic : MOOD_FONTS.light;
  } else {
    fonts = energy < 0.4 ? MOOD_FONTS.calm : MOOD_FONTS.dark;
  }

  // Calculate font weight (higher energy = bolder)
  const fontWeight = Math.round(300 + energy * 400);

  // Letter spacing (darker = tighter)
  const letterSpacing = `${(0.02 - light_dark * 0.03).toFixed(3)}em`;

  // Line height (calmer = more relaxed)
  const lineHeight = 1.4 + (1 - energy) * 0.2;

  return {
    fontFamily: fonts.body,
    displayFont: fonts.display,
    fontWeight,
    letterSpacing,
    lineHeight,
    textRendering: energy > 0.7 ? 'geometricPrecision' : 'optimizeLegibility',
  };
}

/**
 * Derive motion settings from epoch state
 */
export function deriveMotion(epoch: EpochState): EpochMotion {
  const { energy, tempo_bpm } = epoch.mood;

  // Easing based on energy
  let easing: string;
  if (energy > 0.7) {
    easing = 'cubic-bezier(0.4, 0, 0.2, 1)'; // Snappy
  } else if (energy < 0.3) {
    easing = 'cubic-bezier(0.25, 0.1, 0.25, 1)'; // Gentle
  } else {
    easing = 'cubic-bezier(0.33, 0, 0.67, 1)'; // Balanced
  }

  // Duration from tempo (faster tempo = shorter duration)
  const baseDuration = Math.round(60000 / tempo_bpm);
  const duration = `${baseDuration}ms`;

  // Stagger delay from tempo
  const staggerDelay = `${Math.round(baseDuration / 4)}ms`;

  return {
    easing,
    duration,
    intensity: energy,
    staggerDelay,
    reducedMotion: false,
  };
}

/**
 * Derive visual effects from epoch state
 */
export function deriveEffects(epoch: EpochState): EpochEffects {
  const { light_dark, energy } = epoch.mood;
  const { lunar_phase } = epoch.signals;

  // Blur increases with darkness and mysticism
  const blur = Math.round(8 + (1 - light_dark) * 8 + lunar_phase * 4);

  // Glow increases near full moon
  const fullMoonProximity = 1 - Math.abs(lunar_phase - 0.5) * 2;
  const glow = Math.round(4 + fullMoonProximity * 12);

  // Grain increases with darkness
  const grain = (1 - light_dark) * 0.15;

  // Vignette increases with darkness
  const vignette = (1 - light_dark) * 0.3;

  // Scanlines for high-tech aesthetic (circuit style)
  const circuitWeight = epoch.geometry_bias.style_weights.circuit;
  const scanlines = circuitWeight * 0.2;

  // Chromatic aberration for energy
  const chromaticAberration = energy * 0.05;

  return {
    blur,
    glow,
    grain,
    vignette,
    scanlines,
    chromaticAberration,
  };
}

/**
 * Generate complete epoch theme
 */
export function generateEpochTheme(epoch: EpochState): EpochTheme {
  return {
    typography: deriveTypography(epoch),
    motion: deriveMotion(epoch),
    effects: deriveEffects(epoch),
  };
}

/**
 * Generate extended CSS variables from epoch theme
 */
export function epochThemeToCssVariables(theme: EpochTheme): Record<string, string> {
  return {
    // Typography
    '--epoch-font-family': theme.typography.fontFamily,
    '--epoch-font-display': theme.typography.displayFont,
    '--epoch-font-weight': String(theme.typography.fontWeight),
    '--epoch-letter-spacing': theme.typography.letterSpacing,
    '--epoch-line-height': String(theme.typography.lineHeight),

    // Motion
    '--epoch-easing': theme.motion.easing,
    '--epoch-duration': theme.motion.duration,
    '--epoch-intensity': String(theme.motion.intensity),
    '--epoch-stagger-delay': theme.motion.staggerDelay,

    // Effects
    '--epoch-blur': `${theme.effects.blur}px`,
    '--epoch-glow-radius': `${theme.effects.glow}px`,
    '--epoch-grain': String(theme.effects.grain),
    '--epoch-vignette': String(theme.effects.vignette),
    '--epoch-scanlines': String(theme.effects.scanlines),
    '--epoch-chromatic': String(theme.effects.chromaticAberration),
  };
}

/**
 * Apply extended theme to element
 */
export function applyEpochExtendedTheme(
  epoch: EpochState,
  element?: HTMLElement
): void {
  const target = element ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;

  const theme = generateEpochTheme(epoch);
  const variables = epochThemeToCssVariables(theme);

  for (const [property, value] of Object.entries(variables)) {
    target.style.setProperty(property, value);
  }
}

/**
 * Clear extended theme from element
 */
export function clearEpochExtendedTheme(element?: HTMLElement): void {
  const target = element ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (!target) return;

  const props = [
    '--epoch-font-family', '--epoch-font-display', '--epoch-font-weight',
    '--epoch-letter-spacing', '--epoch-line-height',
    '--epoch-easing', '--epoch-duration', '--epoch-intensity', '--epoch-stagger-delay',
    '--epoch-blur', '--epoch-glow-radius', '--epoch-grain', '--epoch-vignette',
    '--epoch-scanlines', '--epoch-chromatic',
  ];

  for (const prop of props) {
    target.style.removeProperty(prop);
  }
}
