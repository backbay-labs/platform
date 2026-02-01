/**
 * Epoch Engine Type Definitions
 * Types for BAIA's living epoch system that modulates global aesthetics
 */

import type { SigilStyle, SpecialElement } from '../sigil/types';

/**
 * Epoch color palette - defines the visual theme for current epoch
 */
export interface EpochPalette {
  /** Primary accent color (hex 6-digit) */
  primary: string;
  /** Secondary accent color (hex 6-digit) */
  secondary: string;
  /** Highlight/accent color (hex 6-digit) */
  accent: string;
  /** Deep void/background color (hex 6-digit) */
  void: string;
  /** Glow color with alpha (hex 8-digit) */
  glow: string;
}

/**
 * Geometry generation biases for current epoch
 */
export interface GeometryBias {
  /** 0 = angular, 1 = curved */
  curves_vs_angles: number;
  /** 0 = sparse, 1 = dense */
  density: number;
  /** 0 = asymmetric, 1 = highly symmetric */
  symmetry_preference: number;
  /** Weight distribution across sigil styles (must sum to 1) */
  style_weights: Record<SigilStyle, number>;
}

/**
 * Epoch mood parameters for audio/animation
 */
export interface EpochMood {
  /** 0 = dark/heavy, 1 = light/ethereal */
  light_dark: number;
  /** 0 = calm, 1 = energetic */
  energy: number;
  /** Base tempo for animations and audio (beats per minute) */
  tempo_bpm: number;
}

/**
 * Real-time signals that modulate the epoch
 */
export interface EpochSignals {
  /** Current lunar phase 0-1 */
  lunar_phase: number;
  /** Count of sigils created in last 24h */
  collective_creations_24h: number;
  /** Most common traits in recent creations */
  dominant_traits_24h: SpecialElement[];
  /** Aggregate sentiment from reality feeds */
  reality_sentiment: number;
}

/**
 * Complete epoch state - the living heartbeat of BAIA
 */
export interface EpochState {
  /** Unique identifier for this epoch */
  epoch_id: string;
  /** Human-readable epoch name */
  epoch_name: string;
  /** Current day within the epoch (1-based) */
  epoch_day: number;
  /** Total days in this epoch */
  epoch_total_days: number;
  /** Visual color palette */
  palette: EpochPalette;
  /** Geometry generation biases */
  geometry_bias: GeometryBias;
  /** Mood and tempo parameters */
  mood: EpochMood;
  /** Real-time modulation signals */
  signals: EpochSignals;
  /** Last update timestamp (ms) */
  updated_at: number;
  /** Next major aesthetic shift timestamp (ms) */
  next_major_shift: number;
}

/**
 * Epoch transition event for animations/sound
 */
export interface EpochTransition {
  from_epoch_id: string;
  to_epoch_id: string;
  transition_start: number;
  transition_duration_ms: number;
  easing: 'linear' | 'ease-in-out' | 'ease-in' | 'ease-out';
}

/**
 * Default epoch constants
 */
export const EPOCH_DEFAULTS = {
  palette: {
    primary: '#7b2cbf',
    secondary: '#5a189a',
    accent: '#e0aaff',
    void: '#010100',
    glow: '#7b2cbf66',
  } as EpochPalette,
  geometry_bias: {
    curves_vs_angles: 0.5,
    density: 0.5,
    symmetry_preference: 0.6,
    style_weights: {
      gothic: 0.25,
      circuit: 0.25,
      runic: 0.25,
      organic: 0.25,
    },
  } as GeometryBias,
  mood: {
    light_dark: 0.3,
    energy: 0.5,
    tempo_bpm: 60,
  } as EpochMood,
  signals: {
    lunar_phase: 0.5,
    collective_creations_24h: 0,
    dominant_traits_24h: [] as SpecialElement[],
    reality_sentiment: 0.5,
  } as EpochSignals,
} as const;

/**
 * Create a default epoch state for initialization
 */
export function createDefaultEpoch(): EpochState {
  const now = Date.now();
  return {
    epoch_id: 'genesis-void-2026',
    epoch_name: 'GENESIS VOID',
    epoch_day: 1,
    epoch_total_days: 90,
    palette: { ...EPOCH_DEFAULTS.palette },
    geometry_bias: {
      ...EPOCH_DEFAULTS.geometry_bias,
      style_weights: { ...EPOCH_DEFAULTS.geometry_bias.style_weights },
    },
    mood: { ...EPOCH_DEFAULTS.mood },
    signals: {
      ...EPOCH_DEFAULTS.signals,
      dominant_traits_24h: [...EPOCH_DEFAULTS.signals.dominant_traits_24h],
    },
    updated_at: now,
    next_major_shift: now + 7 * 24 * 60 * 60 * 1000, // 7 days
  };
}
