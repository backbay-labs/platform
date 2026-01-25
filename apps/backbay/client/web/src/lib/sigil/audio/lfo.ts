/**
 * LFO (Low Frequency Oscillator) System
 * Provides adaptive modulation based on sigil traits
 */

import type { SigilStyle, SpecialElement, SymmetryType } from '../types';
import type { RarityTier } from './types';
import {
  STYLE_AUDIO_PROFILES,
  ELEMENT_LFO_MODULATION,
  SYMMETRY_STABILITY,
  RARITY_AUDIO_CONFIG,
} from './types';

// =============================================================================
// Types
// =============================================================================

export type LfoTargetType = 'pitch' | 'filter' | 'pan' | 'amplitude' | 'harmonicMix';

export interface LfoTarget {
  type: LfoTargetType;
  depth: number;
  phaseOffset: number;  // 0-1, for cross-modulation
}

export interface LfoParams {
  rate: number;           // Hz
  waveform: OscillatorType;
  targets: LfoTarget[];
}

export interface LfoInput {
  style: SigilStyle;
  element: SpecialElement | undefined;
  symmetry: SymmetryType;
  rarity: RarityTier;
}

// =============================================================================
// Configuration
// =============================================================================

// Depth ranges per target type
const TARGET_DEPTH_RANGES: Record<LfoTargetType, { min: number; max: number; unit: string }> = {
  pitch: { min: 0, max: 50, unit: 'cents' },
  filter: { min: 0, max: 2000, unit: 'hz' },
  pan: { min: 0, max: 0.5, unit: 'position' },
  amplitude: { min: 0, max: 0.3, unit: 'gain' },
  harmonicMix: { min: 0, max: 0.4, unit: 'mix' },
};

// Which targets are enabled per rarity
const RARITY_LFO_TARGETS: Record<RarityTier, LfoTargetType[]> = {
  common: [],
  uncommon: [],
  rare: ['filter'],
  legendary: ['filter', 'pitch', 'amplitude'],
  mythic: ['filter', 'pitch', 'amplitude', 'pan', 'harmonicMix'],
};

// =============================================================================
// LFO Parameter Calculation
// =============================================================================

/**
 * Calculate LFO parameters based on sigil traits
 * Combines style, element, symmetry, and rarity to determine modulation behavior
 */
export function calculateLfoParams(input: LfoInput): LfoParams {
  const styleProfile = STYLE_AUDIO_PROFILES[input.style];
  const elementMod = input.element ? ELEMENT_LFO_MODULATION[input.element] : null;
  const symmetryStab = SYMMETRY_STABILITY[input.symmetry] ?? SYMMETRY_STABILITY.bilateral;
  const rarityConfig = RARITY_AUDIO_CONFIG[input.rarity];

  // Calculate base rate from style range (use midpoint)
  const { min: rateMin, max: rateMax } = styleProfile.lfoRange;
  let rate = (rateMin + rateMax) / 2;

  // Apply element multiplier
  if (elementMod) {
    rate *= elementMod.rateMultiplier;
  }

  // Determine active targets based on rarity
  const activeTargetTypes = RARITY_LFO_TARGETS[input.rarity];

  // Base depth multiplier per rarity (for targets that are enabled)
  const rarityBaseDepth: Record<RarityTier, number> = {
    common: 0,
    uncommon: 0,
    rare: 0.15,      // Subtle filter modulation
    legendary: 0.3,  // More pronounced
    mythic: 0.5,     // Full modulation
  };

  const targets: LfoTarget[] = activeTargetTypes.map((type, index) => {
    const range = TARGET_DEPTH_RANGES[type];
    // Use rarity base depth, enhanced by lfoDepth if present
    const baseMultiplier = rarityBaseDepth[input.rarity];
    let depth = range.max * (baseMultiplier + rarityConfig.lfoDepth * 0.5);

    // Element affects depth
    if (elementMod) {
      depth *= elementMod.depthMultiplier;
    }

    // Symmetry affects stability (reduces drift/depth)
    depth *= symmetryStab.driftAmount;

    return {
      type,
      depth,
      phaseOffset: index * 0.2, // Stagger phases for organic feel
    };
  });

  // Choose waveform based on style character
  const waveform: OscillatorType =
    input.style === 'circuit' ? 'square' :
    input.style === 'spectral' ? 'triangle' :
    'sine';

  return { rate, waveform, targets };
}

// =============================================================================
// Web Audio Node Creation
// =============================================================================

/**
 * Create an LFO oscillator node
 */
export function createLfoNode(
  audioContext: AudioContext,
  params: LfoParams
): OscillatorNode {
  const lfo = audioContext.createOscillator();
  lfo.type = params.waveform;
  lfo.frequency.value = params.rate;
  return lfo;
}

/**
 * Connect an LFO to a target parameter with appropriate scaling
 */
export function connectLfoToTarget(
  lfo: OscillatorNode,
  target: LfoTarget,
  audioContext: AudioContext,
  destinationParam: AudioParam
): GainNode {
  // Scale LFO output to appropriate range
  const lfoGain = audioContext.createGain();
  lfoGain.gain.value = target.depth;

  lfo.connect(lfoGain);
  lfoGain.connect(destinationParam);

  return lfoGain;
}

// =============================================================================
// LFO Manager Class
// =============================================================================

export interface LfoManager {
  lfo: OscillatorNode;
  gains: Map<LfoTargetType, GainNode>;
  params: LfoParams;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  setRate: (rate: number) => void;
  setDepth: (targetType: LfoTargetType, depth: number) => void;
}

/**
 * Create a managed LFO with multiple targets
 */
export function createLfoManager(
  audioContext: AudioContext,
  input: LfoInput
): LfoManager {
  const params = calculateLfoParams(input);
  const lfo = createLfoNode(audioContext, params);
  const gains = new Map<LfoTargetType, GainNode>();

  // Create gain nodes for each target
  params.targets.forEach(target => {
    const gain = audioContext.createGain();
    gain.gain.value = target.depth;
    lfo.connect(gain);
    gains.set(target.type, gain);
  });

  return {
    lfo,
    gains,
    params,

    start(when: number = 0): void {
      lfo.start(when);
    },

    stop(when: number = 0): void {
      lfo.stop(when);
    },

    setRate(rate: number): void {
      lfo.frequency.value = rate;
    },

    setDepth(targetType: LfoTargetType, depth: number): void {
      const gain = gains.get(targetType);
      if (gain) {
        gain.gain.value = depth;
      }
    },
  };
}
