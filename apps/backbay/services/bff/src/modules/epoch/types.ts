/**
 * Epoch Engine Server-Side Types
 * Shared types for epoch evolution, signals, and persistence
 */

/**
 * Sigil styles for geometry bias weighting
 */
export type SigilStyle = 'gothic' | 'circuit' | 'runic' | 'organic';

/**
 * Special elements that can appear in sigils
 */
export type SpecialElement = 'eye' | 'spiral' | 'flame' | 'crown' | 'void' | 'crystal' | 'serpent' | 'wing';

/**
 * Epoch color palette
 */
export interface EpochPalette {
  primary: string;
  secondary: string;
  accent: string;
  void: string;
  glow: string;
}

/**
 * Geometry generation biases
 */
export interface GeometryBias {
  curves_vs_angles: number;
  density: number;
  symmetry_preference: number;
  style_weights: Record<SigilStyle, number>;
}

/**
 * Epoch mood parameters
 */
export interface EpochMood {
  light_dark: number;
  energy: number;
  tempo_bpm: number;
}

/**
 * Reality signals that modulate the epoch
 */
export interface EpochSignals {
  lunar_phase: number;
  time_of_day: TimeOfDay;
  collective_creations_24h: number;
  dominant_traits_24h: SpecialElement[];
  reality_sentiment: number;
}

/**
 * Time of day categories for signal modulation
 */
export type TimeOfDay = 'dawn' | 'morning' | 'afternoon' | 'evening' | 'night' | 'midnight';

/**
 * Complete epoch state
 */
export interface EpochState {
  epoch_id: string;
  epoch_name: string;
  epoch_day: number;
  epoch_total_days: number;
  palette: EpochPalette;
  geometry_bias: GeometryBias;
  mood: EpochMood;
  signals: EpochSignals;
  updated_at: number;
  next_major_shift: number;
}

/**
 * Epoch evolution configuration
 */
export interface EpochEvolutionConfig {
  /** How fast parameters drift (0-1) */
  driftRate: number;
  /** User behavior influence weight (0-1) */
  influenceWeight: number;
  /** Designer keyframe blend strength (0-1) */
  anchorBlend: number;
  /** External signal sensitivity (0-1) */
  signalReactivity: number;
  /** Evolution tick interval in milliseconds */
  tickIntervalMs: number;
}

/**
 * Epoch snapshot for persistence
 */
export interface EpochSnapshot {
  id: string;
  epoch_id: string;
  state: EpochState;
  signals_raw: EpochSignals;
  created_at: Date;
}

/**
 * Collective signal input from user activity
 */
export interface CollectiveSignalInput {
  creations_count: number;
  dominant_traits: SpecialElement[];
  sentiment_aggregate: number;
}

/**
 * Designer keyframe for anchoring evolution
 */
export interface EpochKeyframe {
  epoch_id: string;
  epoch_name: string;
  palette: EpochPalette;
  geometry_bias: GeometryBias;
  mood: EpochMood;
  start_date: Date;
  end_date: Date;
}

/**
 * Default evolution configuration
 */
export const DEFAULT_EVOLUTION_CONFIG: EpochEvolutionConfig = {
  driftRate: 0.02,
  influenceWeight: 0.15,
  anchorBlend: 0.1,
  signalReactivity: 0.2,
  tickIntervalMs: 5 * 60 * 1000, // 5 minutes
};

/**
 * Default epoch state
 */
export const DEFAULT_EPOCH: Omit<EpochState, 'updated_at' | 'next_major_shift'> = {
  epoch_id: 'genesis-void-2026',
  epoch_name: 'GENESIS VOID',
  epoch_day: 1,
  epoch_total_days: 90,
  palette: {
    primary: '#7b2cbf',
    secondary: '#5a189a',
    accent: '#e0aaff',
    void: '#010100',
    glow: '#7b2cbf66',
  },
  geometry_bias: {
    curves_vs_angles: 0.5,
    density: 0.5,
    symmetry_preference: 0.6,
    style_weights: { gothic: 0.25, circuit: 0.25, runic: 0.25, organic: 0.25 },
  },
  mood: {
    light_dark: 0.3,
    energy: 0.5,
    tempo_bpm: 60,
  },
  signals: {
    lunar_phase: 0.5,
    time_of_day: 'evening',
    collective_creations_24h: 0,
    dominant_traits_24h: [],
    reality_sentiment: 0.5,
  },
};
