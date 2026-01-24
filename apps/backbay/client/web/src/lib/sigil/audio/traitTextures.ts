/**
 * Trait Textures Modulation
 * Maps sigil traits to audio modulation parameters for sonic texture
 */

import type { SymmetryType, SpecialElement, RarityTier } from '../types';
import type { OscillatorWaveform } from './types';

// =============================================================================
// Types
// =============================================================================

export interface SymmetryModulation {
  /** Detune amount in cents between harmonics */
  detuneAmount: number;
  /** Stereo spread (0 = mono, 1 = full stereo) */
  panSpread: number;
  /** Weight multiplier for harmonics (higher = richer) */
  harmonicWeight: number;
}

export interface ElementModulation {
  /** LFO rate in Hz */
  lfoRate: number;
  /** LFO depth (0-1) */
  lfoDepth: number;
  /** Filter cutoff modulation amount */
  filterModulation: number;
  /** LFO waveform type */
  waveform: OscillatorWaveform;
}

export interface RarityBoost {
  /** Volume multiplier (1.0 = normal) */
  volumeMultiplier: number;
  /** Shimmer/chorus amount (0-1) */
  shimmerAmount: number;
  /** Additional reverb mix (0-1) */
  reverbBoost: number;
}

export interface TraitModulation {
  symmetry: SymmetryModulation;
  element: ElementModulation | null;
  rarity: RarityBoost;
}

// =============================================================================
// Symmetry Modulation
// =============================================================================

const SYMMETRY_MODULATIONS: Record<SymmetryType, SymmetryModulation> = {
  none: {
    detuneAmount: 5,
    panSpread: 0.1,
    harmonicWeight: 0.5,
  },
  bilateral: {
    detuneAmount: 8,
    panSpread: 0.7, // Wide stereo for mirror image
    harmonicWeight: 0.7,
  },
  radial4: {
    detuneAmount: 10,
    panSpread: 0.4,
    harmonicWeight: 0.8,
  },
  radial6: {
    detuneAmount: 12,
    panSpread: 0.5,
    harmonicWeight: 0.9,
  },
  radial8: {
    detuneAmount: 15,
    panSpread: 0.6,
    harmonicWeight: 1.0,
  },
  perfect: {
    detuneAmount: 3, // Minimal detune for purity
    panSpread: 0.8,
    harmonicWeight: 1.0,
  },
};

/**
 * Get modulation parameters for symmetry type
 */
export function getSymmetryModulation(symmetry: SymmetryType): SymmetryModulation {
  return SYMMETRY_MODULATIONS[symmetry];
}

// =============================================================================
// Element Modulation
// =============================================================================

const ELEMENT_MODULATIONS: Record<SpecialElement, ElementModulation> = {
  eye: {
    lfoRate: 0.5, // Slow, watchful pulse
    lfoDepth: 0.2,
    filterModulation: 200,
    waveform: 'sine',
  },
  spiral: {
    lfoRate: 1.618, // Golden ratio for organic feel
    lfoDepth: 0.4,
    filterModulation: 400,
    waveform: 'triangle',
  },
  star: {
    lfoRate: 4.0, // Fast twinkle
    lfoDepth: 0.6,
    filterModulation: 600,
    waveform: 'sawtooth',
  },
  void: {
    lfoRate: 0.2, // Deep, slow throb
    lfoDepth: 0.8,
    filterModulation: 800,
    waveform: 'square',
  },
  flame: {
    lfoRate: 3.0, // Flickering
    lfoDepth: 0.5,
    filterModulation: 500,
    waveform: 'sawtooth',
  },
  crown: {
    lfoRate: 2.0, // Majestic pulse
    lfoDepth: 0.3,
    filterModulation: 300,
    waveform: 'sine',
  },
};

/**
 * Get modulation parameters for special element
 */
export function getElementModulation(element: SpecialElement | undefined): ElementModulation | null {
  if (!element) return null;
  return ELEMENT_MODULATIONS[element];
}

// =============================================================================
// Rarity Boost
// =============================================================================

const RARITY_BOOSTS: Record<RarityTier, RarityBoost> = {
  common: {
    volumeMultiplier: 1.0,
    shimmerAmount: 0,
    reverbBoost: 0,
  },
  uncommon: {
    volumeMultiplier: 1.1,
    shimmerAmount: 0.1,
    reverbBoost: 0.05,
  },
  rare: {
    volumeMultiplier: 1.2,
    shimmerAmount: 0.25,
    reverbBoost: 0.1,
  },
  legendary: {
    volumeMultiplier: 1.4,
    shimmerAmount: 0.5,
    reverbBoost: 0.2,
  },
  mythic: {
    volumeMultiplier: 1.6,
    shimmerAmount: 0.8,
    reverbBoost: 0.35,
  },
};

/**
 * Get audio boost parameters for rarity tier
 */
export function getRarityBoost(rarity: RarityTier): RarityBoost {
  return RARITY_BOOSTS[rarity];
}

// =============================================================================
// Combined Modulation Builder
// =============================================================================

/**
 * Build complete trait modulation from sigil traits
 */
export function buildTraitModulation(
  symmetry: SymmetryType,
  element: SpecialElement | undefined,
  rarity: RarityTier
): TraitModulation {
  return {
    symmetry: getSymmetryModulation(symmetry),
    element: getElementModulation(element),
    rarity: getRarityBoost(rarity),
  };
}

/**
 * Apply trait modulation to base audio parameters
 *
 * Note: Pan is deterministically derived from panSpread (centered distribution).
 * For stereo variation, use harmonicIndex-based panning in the synthesizer.
 */
export function applyTraitModulation(
  baseGain: number,
  baseDetune: number,
  modulation: TraitModulation
): { gain: number; detune: number; pan: number } {
  const { symmetry, rarity } = modulation;

  // Use deterministic pan: center position (0) for wide spreads,
  // no panning for narrow spreads. Dynamic stereo is handled at playback
  // via harmonic index positioning.
  const pan = 0;

  return {
    gain: baseGain * rarity.volumeMultiplier,
    detune: baseDetune + symmetry.detuneAmount,
    pan,
  };
}
