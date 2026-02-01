/**
 * Shimmer Effect Generator
 * Creates ethereal, detuned oscillator textures for higher rarity sigils
 */

import type { SigilStyle } from '../types';
import type { RarityTier } from './types';
import { RARITY_AUDIO_CONFIG } from './types';

// =============================================================================
// Types
// =============================================================================

export interface ShimmerParams {
  amount: number;           // 0-1 overall intensity
  oscillatorCount: number;  // how many detuned oscillators
  detuneRange: number;      // cents of detune spread
  frequencyMultiplier: number;  // octave shift (2 = one octave up)
  lfoRate: number;          // shimmer movement rate
  panSpread: number;        // stereo spread of shimmer
}

// =============================================================================
// Style Shimmer Character
// =============================================================================

interface StyleShimmerCharacter {
  frequencyMultiplier: number;
  detuneRange: number;
  lfoRate: number;
}

const STYLE_SHIMMER_CHARACTER: Record<SigilStyle, StyleShimmerCharacter> = {
  gothic: { frequencyMultiplier: 2, detuneRange: 15, lfoRate: 0.3 },
  circuit: { frequencyMultiplier: 4, detuneRange: 5, lfoRate: 2.0 },
  runic: { frequencyMultiplier: 1.5, detuneRange: 20, lfoRate: 0.15 },
  organic: { frequencyMultiplier: 2, detuneRange: 12, lfoRate: 0.6 },
  crystalline: { frequencyMultiplier: 4, detuneRange: 8, lfoRate: 1.5 },
  abyssal: { frequencyMultiplier: 0.5, detuneRange: 25, lfoRate: 0.08 },
  celestial: { frequencyMultiplier: 3, detuneRange: 10, lfoRate: 0.8 },
  spectral: { frequencyMultiplier: 2, detuneRange: 30, lfoRate: 0.5 },
};

// =============================================================================
// Parameter Calculation
// =============================================================================

/**
 * Calculate shimmer parameters based on style and rarity
 */
export function calculateShimmerParams(
  style: SigilStyle,
  rarity: RarityTier
): ShimmerParams {
  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const styleChar = STYLE_SHIMMER_CHARACTER[style];

  const amount = rarityConfig.shimmerAmount;

  if (amount === 0) {
    return {
      amount: 0,
      oscillatorCount: 0,
      detuneRange: 0,
      frequencyMultiplier: 1,
      lfoRate: 0,
      panSpread: 0,
    };
  }

  // Scale oscillator count with amount (2-6 oscillators)
  const oscillatorCount = Math.ceil(2 + amount * 4);

  return {
    amount,
    oscillatorCount,
    detuneRange: styleChar.detuneRange,
    frequencyMultiplier: styleChar.frequencyMultiplier,
    lfoRate: styleChar.lfoRate,
    panSpread: rarityConfig.stereoWidth * 0.8,
  };
}

// =============================================================================
// Shimmer Layer
// =============================================================================

export interface ShimmerLayer {
  oscillators: OscillatorNode[];
  panners: StereoPannerNode[];
  gains: GainNode[];
  masterGain: GainNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
}

/**
 * Create a shimmer layer with multiple detuned oscillators
 */
export function createShimmerLayer(
  audioContext: AudioContext,
  baseFrequency: number,
  params: ShimmerParams
): ShimmerLayer | null {
  if (params.amount === 0 || params.oscillatorCount === 0) {
    return null;
  }

  const oscillators: OscillatorNode[] = [];
  const panners: StereoPannerNode[] = [];
  const gains: GainNode[] = [];

  const masterGain = audioContext.createGain();
  masterGain.gain.value = params.amount * 0.3; // Shimmer is subtle

  const shimmerFreq = baseFrequency * params.frequencyMultiplier;

  for (let i = 0; i < params.oscillatorCount; i++) {
    const osc = audioContext.createOscillator();
    osc.type = 'sine';

    // Spread detune across oscillators
    const t = params.oscillatorCount > 1
      ? i / (params.oscillatorCount - 1)
      : 0.5;
    const detuneOffset = (t - 0.5) * 2 * params.detuneRange;
    osc.frequency.value = shimmerFreq;
    osc.detune.value = detuneOffset;

    const panner = audioContext.createStereoPanner();
    const panPosition = (t - 0.5) * 2 * params.panSpread;
    panner.pan.value = panPosition;

    const gain = audioContext.createGain();
    gain.gain.value = 1 / params.oscillatorCount;

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(masterGain);

    oscillators.push(osc);
    panners.push(panner);
    gains.push(gain);
  }

  // LFO for shimmer movement (amplitude modulation)
  const lfo = audioContext.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = params.lfoRate;

  const lfoGain = audioContext.createGain();
  lfoGain.gain.value = 0.2; // Subtle amplitude modulation

  lfo.connect(lfoGain);

  // Connect LFO to modulate each oscillator's gain slightly
  gains.forEach((gain) => {
    lfoGain.connect(gain.gain);
  });

  return {
    oscillators,
    panners,
    gains,
    masterGain,
    lfo,
    lfoGain,
  };
}

/**
 * Start a shimmer layer
 */
export function startShimmerLayer(layer: ShimmerLayer, when: number = 0): void {
  layer.oscillators.forEach(osc => osc.start(when));
  layer.lfo.start(when);
}

/**
 * Stop a shimmer layer
 */
export function stopShimmerLayer(layer: ShimmerLayer, when: number = 0): void {
  layer.oscillators.forEach(osc => osc.stop(when));
  layer.lfo.stop(when);
}

/**
 * Update shimmer frequency (e.g., when base frequency changes)
 */
export function updateShimmerFrequency(
  layer: ShimmerLayer,
  baseFrequency: number,
  params: ShimmerParams,
  transitionTime: number = 0.1
): void {
  const shimmerFreq = baseFrequency * params.frequencyMultiplier;
  const now = layer.oscillators[0]?.context.currentTime ?? 0;

  layer.oscillators.forEach(osc => {
    osc.frequency.linearRampToValueAtTime(shimmerFreq, now + transitionTime);
  });
}

/**
 * Set shimmer intensity
 */
export function setShimmerIntensity(
  layer: ShimmerLayer,
  intensity: number,
  transitionTime: number = 0.1
): void {
  const now = layer.masterGain.context.currentTime;
  layer.masterGain.gain.linearRampToValueAtTime(
    intensity * 0.3,
    now + transitionTime
  );
}
