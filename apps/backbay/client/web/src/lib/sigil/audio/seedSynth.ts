/**
 * Seed Synthesizer Core
 * Converts sigil seeds to audio parameters for sonification
 */

import { createPRNG } from '../prng';
import { seedToNumber } from '../hash';
import type { SigilStyle, SymmetryType, SpecialElement } from '../types';
import type { SeedAudioParams, OscillatorWaveform } from './types';
import {
  SYMMETRY_INTERVALS,
  ELEMENT_TIMBRES,
  STYLE_AUDIO_PROFILES,
} from './types';

// =============================================================================
// Constants
// =============================================================================

/** Base frequency for A1 (lowest octave reference) */
const A1_FREQ = 55;

/** Musical note frequencies within one octave (A to G#) */
const NOTE_RATIOS = [
  1.0,      // A
  1.0595,   // A#
  1.1225,   // B
  1.1892,   // C
  1.2599,   // C#
  1.3348,   // D
  1.4142,   // D#
  1.4983,   // E
  1.5874,   // F
  1.6818,   // F#
  1.7818,   // G
  1.8877,   // G#
];

// =============================================================================
// Core Functions
// =============================================================================

/**
 * Convert seed string to base frequency
 *
 * @param seed - Hex seed string
 * @param octaveOffset - Optional octave offset (0=A1, 1=A2, 2=A3)
 * @returns Frequency in Hz
 */
export function seedToBaseFrequency(seed: string, octaveOffset = 1): number {
  const seedNum = seedToNumber(seed);
  const rng = createPRNG(seedNum);

  // Pick a note within the octave (0-11)
  const noteIndex = Math.floor(rng.next() * 12);
  const noteRatio = NOTE_RATIOS[noteIndex];

  // Calculate base frequency
  const baseFreq = A1_FREQ * noteRatio;

  // Apply octave offset (each octave doubles the frequency)
  return baseFreq * Math.pow(2, octaveOffset);
}

/**
 * Convert seed and traits to complete audio parameters
 *
 * @param seed - Hex seed string
 * @param style - Sigil visual style
 * @param symmetry - Detected symmetry type
 * @param specialElement - Optional special element
 * @returns Complete audio parameter set
 */
export function seedToAudioParams(
  seed: string,
  style: SigilStyle,
  symmetry: SymmetryType,
  specialElement?: SpecialElement
): SeedAudioParams {
  const seedNum = seedToNumber(seed);
  const rng = createPRNG(seedNum + 12345); // Offset to get different sequence

  // Get style profile
  const profile = STYLE_AUDIO_PROFILES[style];

  // Calculate base frequency using style's base octave
  const baseFrequency = seedToBaseFrequency(seed, profile.baseOctave);

  // Get symmetry interval ratio
  const intervalRatio = SYMMETRY_INTERVALS[symmetry];

  // Generate harmonics based on symmetry
  const harmonicCount = getHarmonicCount(symmetry);
  const harmonics = generateHarmonics(baseFrequency, intervalRatio, harmonicCount, rng);

  // Get element-specific timbre or use defaults
  const timbre = specialElement ? ELEMENT_TIMBRES[specialElement] : null;

  // Calculate filter parameters
  const filterCutoff = timbre?.filterFreq ?? 1200 + rng.range(0, 800);
  const filterResonance = timbre?.resonance ?? 0.3 + rng.range(0, 0.4);

  // Build envelope from style profile with slight variations
  const envelope = {
    attack: profile.attack * (0.8 + rng.range(0, 0.4)),
    decay: 0.1 + rng.range(0, 0.2),
    sustain: 0.4 + rng.range(0, 0.3),
    release: profile.release * (0.8 + rng.range(0, 0.4)),
  };

  return {
    baseFrequency,
    harmonics,
    envelope,
    filterCutoff,
    filterResonance,
  };
}

/**
 * Create a synthesizer chain configuration from audio parameters
 * Returns configuration objects rather than actual WebAudio nodes
 *
 * @param params - Audio parameters from seedToAudioParams
 * @returns Synth chain configuration
 */
export function createSynthChain(params: SeedAudioParams): SynthChainConfig {
  // Determine oscillator type based on filter characteristics
  const oscillatorType = determineOscillatorType(params);

  return {
    oscillator: {
      type: oscillatorType,
      frequency: params.baseFrequency,
      detune: 0,
    },
    filter: {
      type: 'lowpass' as const,
      frequency: params.filterCutoff,
      Q: params.filterResonance,
    },
    envelope: {
      attack: params.envelope.attack,
      decay: params.envelope.decay,
      sustain: params.envelope.sustain,
      release: params.envelope.release,
    },
    gain: {
      value: 0.5,
    },
    harmonics: params.harmonics,
  };
}

// =============================================================================
// Types for Synth Chain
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

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Determine number of harmonics based on symmetry
 */
function getHarmonicCount(symmetry: SymmetryType): number {
  const counts: Record<SymmetryType, number> = {
    none: 2,
    bilateral: 3,
    radial4: 4,
    radial6: 5,
    radial8: 6,
    perfect: 6,
  };
  return counts[symmetry];
}

/**
 * Generate harmonic series frequencies
 */
function generateHarmonics(
  baseFreq: number,
  intervalRatio: number,
  count: number,
  rng: ReturnType<typeof createPRNG>
): number[] {
  const harmonics: number[] = [baseFreq];

  for (let i = 1; i < count; i++) {
    // Each harmonic is based on the interval ratio with slight detuning
    const detune = 1 + rng.range(-0.01, 0.01);
    const harmonic = baseFreq * Math.pow(intervalRatio, i) * detune;
    harmonics.push(harmonic);
  }

  return harmonics;
}

/**
 * Determine oscillator type based on audio parameters
 */
function determineOscillatorType(params: SeedAudioParams): OscillatorWaveform {
  const { filterCutoff, filterResonance } = params;

  // High resonance + low cutoff = square/sawtooth
  if (filterResonance > 0.7 && filterCutoff < 1000) {
    return 'square';
  }

  // High cutoff = sawtooth for brightness
  if (filterCutoff > 2500) {
    return 'sawtooth';
  }

  // Medium resonance = triangle
  if (filterResonance > 0.4) {
    return 'triangle';
  }

  // Default to sine for purity
  return 'sine';
}
