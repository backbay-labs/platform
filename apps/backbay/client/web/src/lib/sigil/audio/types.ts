/**
 * Sigil Audio Synthesis Type Definitions
 * Maps sigil traits to audio parameters for sonification
 */

import type { SymmetryType, SpecialElement, SigilStyle } from '../types';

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

export interface StyleAudioProfile {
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

/**
 * Sigil styles mapped to audio profiles
 * Defines the sonic character of each visual style
 */
export const STYLE_AUDIO_PROFILES: Record<SigilStyle, StyleAudioProfile> = {
  gothic: {
    baseOctave: 1,     // A2 = 110Hz - deep and cathedral-like
    attack: 0.3,
    release: 2.0,
    reverbMix: 0.7,
    detuneRange: 10,
  },
  circuit: {
    baseOctave: 2,     // A3 = 220Hz - bright and digital
    attack: 0.01,
    release: 0.3,
    reverbMix: 0.2,
    detuneRange: 5,
  },
  runic: {
    baseOctave: 0,     // A1 = 55Hz - ancient and primal
    attack: 0.5,
    release: 3.0,
    reverbMix: 0.8,
    detuneRange: 15,
  },
  organic: {
    baseOctave: 1,     // A2 = 110Hz - natural and flowing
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
