/**
 * Sigil Audio Synthesis Type Definitions
 * Maps sigil traits to audio parameters for sonification
 */

import type { SymmetryType, SpecialElement, SigilStyle, RarityTier } from '../types';

// Re-export for convenience
export type { RarityTier };

// =============================================================================
// Oscillator Types
// =============================================================================

export type OscillatorWaveform = 'sine' | 'triangle' | 'sawtooth' | 'square';

// =============================================================================
// Audio Parameter Types
// =============================================================================

export interface AudioEnvelope {
  attack: number;   // seconds
  decay: number;    // seconds
  sustain: number;  // 0-1
  release: number;  // seconds
}

export interface SeedAudioParams {
  baseFrequency: number;
  harmonics: number[];
  envelope: AudioEnvelope;
  filterCutoff: number;
  filterResonance: number;
}

export interface SigilAudioState {
  isPlaying: boolean;
  currentFrequency: number;
  volume: number;
  isMuted: boolean;
}

// =============================================================================
// Element Timbre Configuration
// =============================================================================

export interface ElementTimbre {
  waveform: OscillatorWaveform;
  filterFreq: number;     // Hz
  resonance: number;      // 0-1
  harmonicSpread: number; // multiplier for harmonic series
}

// =============================================================================
// Style Audio Profile
// =============================================================================

export type SpaceType = 'cathedral' | 'room' | 'cave' | 'forest' | 'ice' | 'void' | 'sky' | 'hall';

export interface ReverbConfig {
  wet: number;      // 0-1
  decay: number;    // seconds
  damping: number;  // 0-1
}

export interface StyleAudioProfile {
  baseFrequency: number;  // Hz
  envelope: {
    attack: number;   // seconds
    decay: number;    // seconds
    sustain: number;  // 0-1
    release: number;  // seconds
  };
  reverb: ReverbConfig;
  lfoRange: { min: number; max: number };  // Hz
  spaceType: SpaceType;
  oscillatorType: OscillatorWaveform;
}

// Legacy profile for backward compatibility
export interface LegacyStyleAudioProfile {
  baseOctave: number;     // 0 = 55Hz (A1), 1 = 110Hz (A2), 2 = 220Hz (A3)
  attack: number;         // seconds
  release: number;        // seconds
  reverbMix: number;      // 0-1
  detuneRange: number;    // cents
}

// =============================================================================
// Trait Mappings
// =============================================================================

/**
 * Symmetry types mapped to frequency interval ratios
 * Based on musical intervals (perfect fifth = 1.5, major third = 1.25, etc.)
 */
export const SYMMETRY_INTERVALS: Record<SymmetryType, number> = {
  none: 1.0,           // Unison - raw
  bilateral: 1.25,     // Major third - balanced
  radial4: 1.33,       // Perfect fourth - stable
  radial6: 1.41,       // Tritone - mystical
  radial8: 1.5,        // Perfect fifth - harmonic
  perfect: 1.5,        // Perfect fifth - divine proportion
};

/**
 * Special elements mapped to timbre configurations
 * Each element has a distinct sonic character
 */
export const ELEMENT_TIMBRES: Record<SpecialElement, ElementTimbre> = {
  eye: {
    waveform: 'sine',
    filterFreq: 2000,
    resonance: 0.7,
    harmonicSpread: 1.5,
  },
  spiral: {
    waveform: 'triangle',
    filterFreq: 1500,
    resonance: 0.5,
    harmonicSpread: 1.618, // Golden ratio
  },
  star: {
    waveform: 'sawtooth',
    filterFreq: 3000,
    resonance: 0.4,
    harmonicSpread: 2.0,
  },
  void: {
    waveform: 'square',
    filterFreq: 800,
    resonance: 0.9,
    harmonicSpread: 0.5,
  },
  flame: {
    waveform: 'sawtooth',
    filterFreq: 2500,
    resonance: 0.6,
    harmonicSpread: 1.8,
  },
  crown: {
    waveform: 'sine',
    filterFreq: 4000,
    resonance: 0.3,
    harmonicSpread: 2.5,
  },
};

// =============================================================================
// Element LFO Modulation
// =============================================================================

export interface ElementLfoModulation {
  rateMultiplier: number;   // Multiplier on base LFO rate
  depthMultiplier: number;  // Multiplier on modulation depth
  character: string;        // Descriptive character
}

/**
 * Each special element affects LFO behavior distinctly
 * Flame flickers fast, void pulses deep and slow, spiral follows golden ratio
 */
export const ELEMENT_LFO_MODULATION: Record<SpecialElement, ElementLfoModulation> = {
  eye: { rateMultiplier: 1.0, depthMultiplier: 0.8, character: 'watchful' },
  spiral: { rateMultiplier: 1.618, depthMultiplier: 1.2, character: 'golden' },
  star: { rateMultiplier: 1.5, depthMultiplier: 1.0, character: 'twinkling' },
  void: { rateMultiplier: 0.5, depthMultiplier: 1.5, character: 'deep' },
  flame: { rateMultiplier: 2.0, depthMultiplier: 1.3, character: 'flickering' },
  crown: { rateMultiplier: 0.8, depthMultiplier: 0.6, character: 'regal' },
};

// =============================================================================
// Symmetry Stability
// =============================================================================

export interface SymmetryStability {
  detuneRange: number;      // cents - higher symmetry = less detune
  driftAmount: number;      // 0-1 - higher symmetry = less drift
  panSpread: number;        // multiplier on base spread - higher symmetry = narrower
}

/**
 * Symmetry affects stability and coherence of the audio
 * More symmetric sigils have tighter, more stable sound
 */
export const SYMMETRY_STABILITY: Record<SymmetryType, SymmetryStability> = {
  none: { detuneRange: 20, driftAmount: 1.0, panSpread: 1.2 },
  bilateral: { detuneRange: 12, driftAmount: 0.7, panSpread: 1.0 },
  radial4: { detuneRange: 8, driftAmount: 0.5, panSpread: 0.8 },
  radial6: { detuneRange: 5, driftAmount: 0.3, panSpread: 0.6 },
  radial8: { detuneRange: 3, driftAmount: 0.15, panSpread: 0.4 },
  perfect: { detuneRange: 1, driftAmount: 0, panSpread: 0.2 },
};

/**
 * Sigil styles mapped to audio profiles
 * Defines the sonic character of each visual style
 */
export const STYLE_AUDIO_PROFILES: Record<SigilStyle, StyleAudioProfile> = {
  gothic: {
    baseFrequency: 110,
    envelope: { attack: 0.3, decay: 0.4, sustain: 0.7, release: 2.0 },
    reverb: { wet: 0.7, decay: 3.5, damping: 0.6 },
    lfoRange: { min: 0.3, max: 1.0 },
    spaceType: 'cathedral',
    oscillatorType: 'sawtooth',
  },
  circuit: {
    baseFrequency: 220,
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.3 },
    reverb: { wet: 0.2, decay: 0.4, damping: 0.9 },
    lfoRange: { min: 2.0, max: 4.0 },
    spaceType: 'room',
    oscillatorType: 'square',
  },
  runic: {
    baseFrequency: 55,
    envelope: { attack: 0.5, decay: 0.6, sustain: 0.6, release: 3.0 },
    reverb: { wet: 0.8, decay: 5.0, damping: 0.4 },
    lfoRange: { min: 0.2, max: 0.6 },
    spaceType: 'cave',
    oscillatorType: 'sine',
  },
  organic: {
    baseFrequency: 110,
    envelope: { attack: 0.2, decay: 0.3, sustain: 0.75, release: 1.5 },
    reverb: { wet: 0.5, decay: 1.8, damping: 0.5 },
    lfoRange: { min: 0.8, max: 1.5 },
    spaceType: 'forest',
    oscillatorType: 'triangle',
  },
  crystalline: {
    baseFrequency: 440,
    envelope: { attack: 0.02, decay: 0.3, sustain: 0.4, release: 2.5 },
    reverb: { wet: 0.6, decay: 2.8, damping: 0.3 },
    lfoRange: { min: 1.5, max: 3.0 },
    spaceType: 'ice',
    oscillatorType: 'sine',
  },
  abyssal: {
    baseFrequency: 32,
    envelope: { attack: 0.8, decay: 1.0, sustain: 0.5, release: 4.0 },
    reverb: { wet: 0.95, decay: 8.0, damping: 0.2 },
    lfoRange: { min: 0.1, max: 0.4 },
    spaceType: 'void',
    oscillatorType: 'sine',
  },
  celestial: {
    baseFrequency: 330,
    envelope: { attack: 0.4, decay: 0.5, sustain: 0.65, release: 2.5 },
    reverb: { wet: 0.85, decay: 4.0, damping: 0.35 },
    lfoRange: { min: 0.5, max: 1.2 },
    spaceType: 'sky',
    oscillatorType: 'sine',
  },
  spectral: {
    baseFrequency: 165,
    envelope: { attack: 0.3, decay: 0.4, sustain: 0.5, release: 3.5 },
    reverb: { wet: 0.75, decay: 3.0, damping: 0.45 },
    lfoRange: { min: 0.6, max: 2.0 },
    spaceType: 'hall',
    oscillatorType: 'triangle',
  },
};

/**
 * Legacy profiles for backward compatibility
 */
export const LEGACY_STYLE_AUDIO_PROFILES: Record<string, LegacyStyleAudioProfile> = {
  gothic: {
    baseOctave: 1,
    attack: 0.3,
    release: 2.0,
    reverbMix: 0.7,
    detuneRange: 10,
  },
  circuit: {
    baseOctave: 2,
    attack: 0.01,
    release: 0.3,
    reverbMix: 0.2,
    detuneRange: 5,
  },
  runic: {
    baseOctave: 0,
    attack: 0.5,
    release: 3.0,
    reverbMix: 0.8,
    detuneRange: 15,
  },
  organic: {
    baseOctave: 1,
    attack: 0.2,
    release: 1.5,
    reverbMix: 0.5,
    detuneRange: 20,
  },
};

// =============================================================================
// Rarity Audio Boost
// =============================================================================

export interface RarityAudioBoost {
  volumeMultiplier: number;
  harmonicCount: number;
  shimmerAmount: number;
}

export const RARITY_AUDIO_BOOSTS: Record<string, RarityAudioBoost> = {
  common: {
    volumeMultiplier: 1.0,
    harmonicCount: 2,
    shimmerAmount: 0,
  },
  uncommon: {
    volumeMultiplier: 1.1,
    harmonicCount: 3,
    shimmerAmount: 0.1,
  },
  rare: {
    volumeMultiplier: 1.2,
    harmonicCount: 4,
    shimmerAmount: 0.2,
  },
  legendary: {
    volumeMultiplier: 1.3,
    harmonicCount: 5,
    shimmerAmount: 0.4,
  },
  mythic: {
    volumeMultiplier: 1.5,
    harmonicCount: 6,
    shimmerAmount: 0.6,
  },
};

// =============================================================================
// Audio Layer System - Progressive Rarity Unlocks
// =============================================================================

export type AudioLayer =
  | 'seed_drone'
  | 'trait_texture'
  | 'shimmer'
  | 'lfo_movement'
  | 'epoch_atmosphere';

export interface RarityAudioConfig {
  volumeMultiplier: number;
  layers: AudioLayer[];
  harmonicCount: { min: number; max: number };
  stereoWidth: number;
  reverbWet: { early: number; tail: number };
  shimmerAmount: number;
  chorusDetune: number;  // cents
  lfoDepth: number;
}

/**
 * Progressive layer unlock system based on rarity
 * Common: seed_drone only (mono)
 * Uncommon: + trait_texture (slight stereo)
 * Rare: + shimmer (wider stereo, early reverb)
 * Legendary: + lfo_movement (full stereo, modulation)
 * Mythic: + epoch_atmosphere (full soundscape, epoch integration)
 */
export const RARITY_AUDIO_CONFIG: Record<RarityTier, RarityAudioConfig> = {
  common: {
    volumeMultiplier: 1.0,
    layers: ['seed_drone'],
    harmonicCount: { min: 2, max: 3 },
    stereoWidth: 0,
    reverbWet: { early: 0, tail: 0 },
    shimmerAmount: 0,
    chorusDetune: 0,
    lfoDepth: 0,
  },
  uncommon: {
    volumeMultiplier: 1.1,
    layers: ['seed_drone', 'trait_texture'],
    harmonicCount: { min: 3, max: 4 },
    stereoWidth: 0.15,
    reverbWet: { early: 0.1, tail: 0.05 },
    shimmerAmount: 0,
    chorusDetune: 0,
    lfoDepth: 0,
  },
  rare: {
    volumeMultiplier: 1.2,
    layers: ['seed_drone', 'trait_texture', 'shimmer'],
    harmonicCount: { min: 4, max: 5 },
    stereoWidth: 0.3,
    reverbWet: { early: 0.15, tail: 0.15 },
    shimmerAmount: 0.25,
    chorusDetune: 0,
    lfoDepth: 0,
  },
  legendary: {
    volumeMultiplier: 1.4,
    layers: ['seed_drone', 'trait_texture', 'shimmer', 'lfo_movement'],
    harmonicCount: { min: 5, max: 6 },
    stereoWidth: 0.5,
    reverbWet: { early: 0.2, tail: 0.25 },
    shimmerAmount: 0.5,
    chorusDetune: 8,
    lfoDepth: 0.3,
  },
  mythic: {
    volumeMultiplier: 1.6,
    layers: ['seed_drone', 'trait_texture', 'shimmer', 'lfo_movement', 'epoch_atmosphere'],
    harmonicCount: { min: 6, max: 8 },
    stereoWidth: 1.0,
    reverbWet: { early: 0.25, tail: 0.35 },
    shimmerAmount: 0.8,
    chorusDetune: 15,
    lfoDepth: 0.5,
  },
};

// =============================================================================
// Synth Chain Configuration
// =============================================================================

export interface SynthChainConfig {
  oscillator: {
    type: OscillatorWaveform;
    frequency: number;
    detune: number;
  };
  filter: {
    type: 'lowpass' | 'highpass' | 'bandpass';
    frequency: number;
    Q: number;
  };
  envelope: {
    attack: number;
    decay: number;
    sustain: number;
    release: number;
  };
  gain: {
    value: number;
  };
  harmonics: number[];
}
