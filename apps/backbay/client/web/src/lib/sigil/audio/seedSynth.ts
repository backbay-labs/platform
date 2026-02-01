/**
 * Seed Synthesizer Core
 * Converts sigil seeds to audio parameters for sonification
 */

import { createPRNG } from '../prng';
import { seedToNumber } from '../hash';
import type { SigilStyle, SymmetryType, SpecialElement } from '../types';
import type { SeedAudioParams, OscillatorWaveform, SynthChainConfig } from './types';
import {
  SYMMETRY_INTERVALS,
  ELEMENT_TIMBRES,
  STYLE_AUDIO_PROFILES,
} from './types';

// =============================================================================
// Constants
// =============================================================================

/** Minimum frequency for sigil audio (spec: 30 Hz) */
const MIN_FREQ = 30;

/** Maximum frequency for sigil audio (spec: 200 Hz) */
const MAX_FREQ = 200;

/** Frequency range for mapping */
const FREQ_RANGE = MAX_FREQ - MIN_FREQ;

/** PRNG offset for harmonic sequence generation (avoids correlation with base frequency) */
const PRNG_HARMONIC_OFFSET = 12345;

// =============================================================================
// Core Functions
// =============================================================================

/**
 * Convert seed string to base frequency
 *
 * Maps seed deterministically to the 30-200 Hz range (spec compliant).
 *
 * @param seed - Hex seed string
 * @param _octaveOffset - Deprecated, kept for API compatibility (ignored)
 * @returns Frequency in Hz within 30-200 Hz range
 */
export function seedToBaseFrequency(seed: string, _octaveOffset = 1): number {
  const seedNum = seedToNumber(seed);
  const rng = createPRNG(seedNum);

  // Map PRNG value directly to 30-200 Hz range
  const normalizedValue = rng.next(); // 0-1
  return MIN_FREQ + normalizedValue * FREQ_RANGE;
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
  const rng = createPRNG(seedNum + PRNG_HARMONIC_OFFSET);

  // Get style profile
  const profile = STYLE_AUDIO_PROFILES[style];

  // Calculate base frequency - use style's base frequency as anchor with seed variation
  const baseFrequency = seedToBaseFrequency(seed);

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
    attack: profile.envelope.attack * (0.8 + rng.range(0, 0.4)),
    decay: profile.envelope.decay * (0.8 + rng.range(0, 0.4)),
    sustain: profile.envelope.sustain * (0.8 + rng.range(0, 0.4)),
    release: profile.envelope.release * (0.8 + rng.range(0, 0.4)),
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

// Re-export SynthChainConfig from types for backwards compatibility
export type { SynthChainConfig } from './types';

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
