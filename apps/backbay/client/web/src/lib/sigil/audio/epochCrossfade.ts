/**
 * Epoch-Sigil Crossfade Mixer
 * Blends sigil audio with epoch atmosphere using frequency splitting
 */

import { RarityTier } from './types';

// =============================================================================
// Types
// =============================================================================

export interface FrequencyBand {
  low: number;
  high: number;
}

export interface FrequencySplit {
  sigilBand: FrequencyBand;      // Sigil owns mids
  epochSubBand: FrequencyBand;   // Epoch owns sub
  epochAirBand: FrequencyBand;   // Epoch owns air/highs
}

export interface CrossfadeParams {
  sigilWeight: number;       // 0-1
  epochWeight: number;       // 0-1
  frequencySplit: FrequencySplit;
  sidechainAmount: number;   // How much epoch ducks for sigil
  crossfadeTime: number;     // Seconds for blend transitions
}

// =============================================================================
// Rarity Blend Configuration
// =============================================================================

// Rarity blend ratios (sigil : epoch)
const RARITY_BLEND: Record<RarityTier, { sigil: number; epoch: number }> = {
  common: { sigil: 1.0, epoch: 0 },
  uncommon: { sigil: 0.95, epoch: 0.05 },
  rare: { sigil: 0.85, epoch: 0.15 },
  legendary: { sigil: 0.70, epoch: 0.30 },
  mythic: { sigil: 0.60, epoch: 0.40 },
};

// =============================================================================
// Crossfade Parameter Calculation
// =============================================================================

/**
 * Calculate crossfade parameters based on rarity
 * Higher rarity = more epoch atmosphere blending
 */
export function calculateCrossfadeParams(rarity: RarityTier): CrossfadeParams {
  const blend = RARITY_BLEND[rarity];

  return {
    sigilWeight: blend.sigil,
    epochWeight: blend.epoch,
    frequencySplit: {
      sigilBand: { low: 80, high: 2000 },      // Sigil owns the "body"
      epochSubBand: { low: 20, high: 80 },     // Epoch provides sub foundation
      epochAirBand: { low: 8000, high: 20000 }, // Epoch provides air/shimmer
    },
    sidechainAmount: blend.epoch > 0 ? 0.3 : 0,
    crossfadeTime: 2.0,
  };
}

// =============================================================================
// Epoch-Sigil Mixer
// =============================================================================

export interface EpochSigilMixer {
  sigilInput: GainNode;
  epochInput: GainNode;
  output: GainNode;
  setSigilWeight: (weight: number, transitionTime?: number) => void;
  setEpochWeight: (weight: number, transitionTime?: number) => void;
}

/**
 * Create an epoch-sigil mixer with frequency splitting
 * Sigil owns mids, epoch owns sub and air frequencies
 */
export function createEpochSigilMixer(
  audioContext: AudioContext,
  params: CrossfadeParams
): EpochSigilMixer {
  const sigilInput = audioContext.createGain();
  const epochInput = audioContext.createGain();
  const output = audioContext.createGain();

  sigilInput.gain.value = params.sigilWeight;
  epochInput.gain.value = params.epochWeight;

  // Create frequency split filters for epoch
  const epochLowpass = audioContext.createBiquadFilter();
  epochLowpass.type = 'lowpass';
  epochLowpass.frequency.value = params.frequencySplit.epochSubBand.high;

  const epochHighpass = audioContext.createBiquadFilter();
  epochHighpass.type = 'highpass';
  epochHighpass.frequency.value = params.frequencySplit.epochAirBand.low;

  // Bandpass for sigil (mid frequencies)
  const sigilLowpass = audioContext.createBiquadFilter();
  sigilLowpass.type = 'lowpass';
  sigilLowpass.frequency.value = params.frequencySplit.sigilBand.high;

  const sigilHighpass = audioContext.createBiquadFilter();
  sigilHighpass.type = 'highpass';
  sigilHighpass.frequency.value = params.frequencySplit.sigilBand.low;

  // Route sigil through bandpass
  sigilInput.connect(sigilHighpass);
  sigilHighpass.connect(sigilLowpass);
  sigilLowpass.connect(output);

  // Route epoch through frequency splits
  epochInput.connect(epochLowpass);
  epochLowpass.connect(output);

  epochInput.connect(epochHighpass);
  epochHighpass.connect(output);

  // Also add some epoch mid for blending (reduced)
  const epochMidGain = audioContext.createGain();
  epochMidGain.gain.value = 0.3; // Reduced mid presence
  epochInput.connect(epochMidGain);
  epochMidGain.connect(output);

  return {
    sigilInput,
    epochInput,
    output,

    setSigilWeight(weight: number, transitionTime: number = 2.0): void {
      const now = audioContext.currentTime;
      sigilInput.gain.linearRampToValueAtTime(weight, now + transitionTime);
    },

    setEpochWeight(weight: number, transitionTime: number = 2.0): void {
      const now = audioContext.currentTime;
      epochInput.gain.linearRampToValueAtTime(weight, now + transitionTime);
    },
  };
}
