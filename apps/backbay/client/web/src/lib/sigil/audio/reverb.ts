/**
 * Layered Reverb System
 * Style-specific reverb spaces with seed-derived impulse responses
 */

import type { SigilStyle } from '../types';
import type { RarityTier } from './types';
import { RARITY_AUDIO_CONFIG } from './types';
import { hashString, seededRandom } from './utils';

// =============================================================================
// Types
// =============================================================================

export interface EarlyReflectionConfig {
  density: number;        // reflections per second
  delayRange: [number, number];  // ms
  decayRate: number;      // 0-1 per reflection
  diffusion: number;      // 0-1
}

export interface LateTailConfig {
  decayTime: number;      // seconds
  damping: number;        // high freq rolloff 0-1
  diffusion: number;      // 0-1
  modulationRate: number; // Hz
  modulationDepth: number; // 0-1
}

export interface ReverbSpace {
  name: string;
  earlyReflections: EarlyReflectionConfig;
  lateTail: LateTailConfig;
  preDelay: number;       // ms
  character: string;
}

export interface ReverbParams {
  style: SigilStyle;
  seed: string;
  rarity: RarityTier;
}

// =============================================================================
// Style Reverb Spaces
// =============================================================================

export const STYLE_REVERB_SPACES: Record<SigilStyle, ReverbSpace> = {
  gothic: {
    name: 'Cathedral',
    earlyReflections: { density: 30, delayRange: [10, 80], decayRate: 0.7, diffusion: 0.8 },
    lateTail: { decayTime: 3.5, damping: 0.6, diffusion: 0.9, modulationRate: 0.5, modulationDepth: 0.1 },
    preDelay: 25,
    character: 'Dark, massive stone',
  },
  circuit: {
    name: 'Server Room',
    earlyReflections: { density: 60, delayRange: [2, 20], decayRate: 0.9, diffusion: 0.3 },
    lateTail: { decayTime: 0.4, damping: 0.9, diffusion: 0.4, modulationRate: 0, modulationDepth: 0 },
    preDelay: 5,
    character: 'Tight, metallic',
  },
  runic: {
    name: 'Cave System',
    earlyReflections: { density: 15, delayRange: [20, 150], decayRate: 0.5, diffusion: 0.95 },
    lateTail: { decayTime: 5.0, damping: 0.4, diffusion: 0.95, modulationRate: 0.2, modulationDepth: 0.15 },
    preDelay: 40,
    character: 'Ancient, endless',
  },
  organic: {
    name: 'Forest Clearing',
    earlyReflections: { density: 25, delayRange: [8, 60], decayRate: 0.6, diffusion: 0.7 },
    lateTail: { decayTime: 1.8, damping: 0.5, diffusion: 0.75, modulationRate: 0.8, modulationDepth: 0.08 },
    preDelay: 15,
    character: 'Warm, natural',
  },
  crystalline: {
    name: 'Ice Cavern',
    earlyReflections: { density: 45, delayRange: [5, 40], decayRate: 0.85, diffusion: 0.5 },
    lateTail: { decayTime: 2.8, damping: 0.3, diffusion: 0.6, modulationRate: 1.2, modulationDepth: 0.12 },
    preDelay: 10,
    character: 'Bright, reflective',
  },
  abyssal: {
    name: 'Oceanic Trench',
    earlyReflections: { density: 5, delayRange: [50, 300], decayRate: 0.3, diffusion: 0.99 },
    lateTail: { decayTime: 8.0, damping: 0.2, diffusion: 0.98, modulationRate: 0.1, modulationDepth: 0.2 },
    preDelay: 80,
    character: 'Bottomless void',
  },
  celestial: {
    name: 'Open Sky',
    earlyReflections: { density: 20, delayRange: [15, 100], decayRate: 0.55, diffusion: 0.85 },
    lateTail: { decayTime: 4.0, damping: 0.35, diffusion: 0.9, modulationRate: 0.4, modulationDepth: 0.1 },
    preDelay: 30,
    character: 'Heavenly, vast',
  },
  spectral: {
    name: 'Empty Hall',
    earlyReflections: { density: 22, delayRange: [12, 90], decayRate: 0.65, diffusion: 0.75 },
    lateTail: { decayTime: 3.0, damping: 0.45, diffusion: 0.8, modulationRate: 0.6, modulationDepth: 0.18 },
    preDelay: 20,
    character: 'Ghostly, decayed',
  },
};

// =============================================================================
// Impulse Response Generation
// =============================================================================

/**
 * Generate a procedural impulse response buffer
 * Uses the seed for deterministic variation
 */
export async function generateImpulseResponse(
  audioContext: BaseAudioContext,
  params: ReverbParams
): Promise<AudioBuffer> {
  const space = STYLE_REVERB_SPACES[params.style];
  const rarityConfig = RARITY_AUDIO_CONFIG[params.rarity];

  // Seed-derived variations
  const seedHash = hashString(params.seed);
  const random = seededRandom(seedHash);

  const sizeVariation = 0.7 + random() * 0.6;     // 0.7-1.3x
  const decayVariation = 0.8 + random() * 0.4;    // 0.8-1.2x
  const dampingVariation = 0.8 + random() * 0.4;  // variation on damping

  const effectiveDecay = space.lateTail.decayTime * decayVariation * sizeVariation;
  const sampleRate = audioContext.sampleRate;
  const length = Math.ceil(effectiveDecay * sampleRate);

  // Create stereo buffer
  const buffer = audioContext.createBuffer(2, length, sampleRate);
  const leftChannel = buffer.getChannelData(0);
  const rightChannel = buffer.getChannelData(1);

  // Generate early reflections
  const earlyEnd = Math.min(length, Math.ceil(0.08 * sampleRate)); // First 80ms
  const reflectionCount = Math.ceil(space.earlyReflections.density * 0.08);

  for (let r = 0; r < reflectionCount; r++) {
    const delay = space.earlyReflections.delayRange[0] +
      random() * (space.earlyReflections.delayRange[1] - space.earlyReflections.delayRange[0]);
    const sampleIndex = Math.floor((delay / 1000) * sampleRate * sizeVariation);

    if (sampleIndex < earlyEnd) {
      const amplitude = Math.pow(space.earlyReflections.decayRate, r / reflectionCount);
      const pan = (random() - 0.5) * 2 * space.earlyReflections.diffusion;

      leftChannel[sampleIndex] += amplitude * (1 - pan * 0.5);
      rightChannel[sampleIndex] += amplitude * (1 + pan * 0.5);
    }
  }

  // Generate late tail (noise with exponential decay)
  const effectiveDamping = space.lateTail.damping * dampingVariation;

  for (let i = earlyEnd; i < length; i++) {
    const t = i / sampleRate;
    const envelope = Math.exp(-3 * t / effectiveDecay);

    // High-frequency damping (simple low-pass approximation)
    const dampFactor = 1 - effectiveDamping * (i / length);

    const noiseL = (random() * 2 - 1) * envelope * dampFactor;
    const noiseR = (random() * 2 - 1) * envelope * dampFactor;

    // Apply diffusion (decorrelation between channels)
    const diffusion = space.lateTail.diffusion;
    leftChannel[i] = noiseL * diffusion + noiseR * (1 - diffusion);
    rightChannel[i] = noiseR * diffusion + noiseL * (1 - diffusion);
  }

  // Normalize
  let maxSample = 0;
  for (let i = 0; i < length; i++) {
    maxSample = Math.max(maxSample, Math.abs(leftChannel[i]), Math.abs(rightChannel[i]));
  }
  if (maxSample > 0) {
    const normFactor = 0.9 / maxSample;
    for (let i = 0; i < length; i++) {
      leftChannel[i] *= normFactor;
      rightChannel[i] *= normFactor;
    }
  }

  return buffer;
}

// =============================================================================
// Impulse Response Cache
// =============================================================================

const irCache = new Map<string, AudioBuffer>();

/**
 * Get or create a cached impulse response
 */
export async function getOrCreateImpulseResponse(
  audioContext: BaseAudioContext,
  params: ReverbParams
): Promise<AudioBuffer> {
  const cacheKey = `${params.style}-${params.seed}-${params.rarity}`;

  if (irCache.has(cacheKey)) {
    return irCache.get(cacheKey)!;
  }

  const buffer = await generateImpulseResponse(audioContext, params);
  irCache.set(cacheKey, buffer);

  // Limit cache size
  if (irCache.size > 50) {
    const firstKey = irCache.keys().next().value;
    if (firstKey) {
      irCache.delete(firstKey);
    }
  }

  return buffer;
}

/**
 * Clear the IR cache
 */
export function clearIrCache(): void {
  irCache.clear();
}

// =============================================================================
// Layered Reverb
// =============================================================================

export interface LayeredReverb {
  earlyConvolver: ConvolverNode;
  lateConvolver: ConvolverNode;
  earlyGain: GainNode;
  lateGain: GainNode;
  dryGain: GainNode;
  output: GainNode;
  input: GainNode;
}

/**
 * Create a layered reverb with separate early/late processing
 */
export async function createLayeredReverb(
  audioContext: AudioContext,
  params: ReverbParams
): Promise<LayeredReverb> {
  const rarityConfig = RARITY_AUDIO_CONFIG[params.rarity];
  const ir = await getOrCreateImpulseResponse(audioContext, params);

  // Create separate buffers for early and late
  const earlyLength = Math.ceil(0.08 * audioContext.sampleRate);
  const lateLength = Math.max(1, ir.length - earlyLength);

  const earlyBuffer = audioContext.createBuffer(2, earlyLength, audioContext.sampleRate);
  const lateBuffer = audioContext.createBuffer(2, lateLength, audioContext.sampleRate);

  // Split the IR
  for (let ch = 0; ch < 2; ch++) {
    const irData = ir.getChannelData(ch);
    earlyBuffer.getChannelData(ch).set(irData.slice(0, earlyLength));
    lateBuffer.getChannelData(ch).set(irData.slice(earlyLength, earlyLength + lateLength));
  }

  const input = audioContext.createGain();

  const earlyConvolver = audioContext.createConvolver();
  earlyConvolver.buffer = earlyBuffer;

  const lateConvolver = audioContext.createConvolver();
  lateConvolver.buffer = lateBuffer;

  const earlyGain = audioContext.createGain();
  earlyGain.gain.value = rarityConfig.reverbWet.early;

  const lateGain = audioContext.createGain();
  lateGain.gain.value = rarityConfig.reverbWet.tail;

  const dryGain = audioContext.createGain();
  dryGain.gain.value = 1 - (rarityConfig.reverbWet.early + rarityConfig.reverbWet.tail) * 0.7;

  const output = audioContext.createGain();

  // Connect graph
  input.connect(earlyConvolver);
  input.connect(lateConvolver);
  input.connect(dryGain);

  earlyConvolver.connect(earlyGain);
  lateConvolver.connect(lateGain);

  earlyGain.connect(output);
  lateGain.connect(output);
  dryGain.connect(output);

  return {
    earlyConvolver,
    lateConvolver,
    earlyGain,
    lateGain,
    dryGain,
    output,
    input,
  };
}
