/**
 * Sample Loader for Trait Textures
 * Manages loading, decoding, and caching of audio samples
 */

import type { SpecialElement, SigilStyle } from '../types';

// =============================================================================
// Types
// =============================================================================

export interface SampleEntry {
  /** URL to fetch the sample from */
  url: string;
  /** Decoded audio buffer (null if not yet loaded) */
  buffer: AudioBuffer | null;
  /** Loading state */
  state: 'pending' | 'loading' | 'loaded' | 'error';
  /** Error message if loading failed */
  error?: string;
  /** Last access timestamp for LRU cache */
  lastAccess: number;
}

export interface SampleCache {
  /** Cached samples by URL */
  entries: Map<string, SampleEntry>;
  /** Maximum cache size in bytes (approximate) */
  maxSize: number;
  /** Current approximate cache size */
  currentSize: number;
}

// =============================================================================
// Sample URL Mapping
// =============================================================================

/**
 * Base path for audio samples
 * In production, this would be a CDN path
 */
const SAMPLE_BASE_PATH = '/audio/textures';

/**
 * Map of element types to sample filenames
 */
const ELEMENT_SAMPLES: Record<SpecialElement, string[]> = {
  eye: ['eye_ambient_01.mp3', 'eye_pulse_01.mp3'],
  spiral: ['spiral_whoosh_01.mp3', 'spiral_spin_01.mp3'],
  star: ['star_twinkle_01.mp3', 'star_shimmer_01.mp3'],
  void: ['void_rumble_01.mp3', 'void_deep_01.mp3'],
  flame: ['flame_crackle_01.mp3', 'flame_flicker_01.mp3'],
  crown: ['crown_chime_01.mp3', 'crown_resonance_01.mp3'],
};

/**
 * Map of style types to ambient texture samples
 */
const STYLE_SAMPLES: Partial<Record<SigilStyle, string[]>> = {
  gothic: ['gothic_cathedral_01.mp3', 'gothic_choir_01.mp3'],
  circuit: ['circuit_beep_01.mp3', 'circuit_hum_01.mp3'],
  runic: ['runic_stone_01.mp3', 'runic_chant_01.mp3'],
  organic: ['organic_breath_01.mp3', 'organic_flow_01.mp3'],
  crystalline: ['crystalline_chime_01.mp3', 'crystalline_ring_01.mp3'],
  abyssal: ['abyssal_depth_01.mp3', 'abyssal_rumble_01.mp3'],
  celestial: ['celestial_choir_01.mp3', 'celestial_shimmer_01.mp3'],
  spectral: ['spectral_whisper_01.mp3', 'spectral_fade_01.mp3'],
};

// =============================================================================
// Generative Texture System
// =============================================================================

export type TextureType = 'noise' | 'drone' | 'bell' | 'pad';
export type NoiseColor = 'white' | 'pink' | 'brown';

export interface TextureConfig {
  type: TextureType;
  filterFreq: number;
  filterQ: number;
  noiseColor: NoiseColor;
  modulationRate: number;
  duration: number;
}

/**
 * Style-specific texture configurations for procedural generation
 */
export const STYLE_TEXTURE_CONFIGS: Record<SigilStyle, TextureConfig> = {
  gothic: {
    type: 'noise',
    filterFreq: 400,
    filterQ: 2,
    noiseColor: 'brown',
    modulationRate: 0.3,
    duration: 2.0,
  },
  circuit: {
    type: 'noise',
    filterFreq: 2000,
    filterQ: 5,
    noiseColor: 'white',
    modulationRate: 8.0,
    duration: 0.5,
  },
  runic: {
    type: 'drone',
    filterFreq: 200,
    filterQ: 1,
    noiseColor: 'brown',
    modulationRate: 0.1,
    duration: 4.0,
  },
  organic: {
    type: 'noise',
    filterFreq: 800,
    filterQ: 1.5,
    noiseColor: 'pink',
    modulationRate: 0.8,
    duration: 1.5,
  },
  crystalline: {
    type: 'bell',
    filterFreq: 4000,
    filterQ: 8,
    noiseColor: 'white',
    modulationRate: 3.0,
    duration: 2.5,
  },
  abyssal: {
    type: 'drone',
    filterFreq: 100,
    filterQ: 0.5,
    noiseColor: 'brown',
    modulationRate: 0.05,
    duration: 6.0,
  },
  celestial: {
    type: 'pad',
    filterFreq: 2000,
    filterQ: 1,
    noiseColor: 'pink',
    modulationRate: 0.4,
    duration: 3.0,
  },
  spectral: {
    type: 'noise',
    filterFreq: 1200,
    filterQ: 3,
    noiseColor: 'pink',
    modulationRate: 0.6,
    duration: 3.5,
  },
};

// =============================================================================
// Global Sample Cache
// =============================================================================

const DEFAULT_MAX_CACHE_SIZE = 50 * 1024 * 1024; // 50MB

let globalCache: SampleCache | null = null;

/**
 * Get or create the global sample cache
 */
export function getSampleCache(maxSize: number = DEFAULT_MAX_CACHE_SIZE): SampleCache {
  if (!globalCache) {
    globalCache = {
      entries: new Map(),
      maxSize,
      currentSize: 0,
    };
  }
  return globalCache;
}

/**
 * Clear the global sample cache
 */
export function clearSampleCache(): void {
  if (globalCache) {
    globalCache.entries.clear();
    globalCache.currentSize = 0;
  }
}

// =============================================================================
// Sample Loading
// =============================================================================

/**
 * Load and decode an audio sample
 */
export async function loadSample(
  url: string,
  audioContext: AudioContext,
  cache: SampleCache = getSampleCache()
): Promise<AudioBuffer> {
  // Check cache first
  const cached = cache.entries.get(url);
  if (cached?.state === 'loaded' && cached.buffer) {
    cached.lastAccess = Date.now();
    return cached.buffer;
  }

  // Create pending entry
  const entry: SampleEntry = {
    url,
    buffer: null,
    state: 'loading',
    lastAccess: Date.now(),
  };
  cache.entries.set(url, entry);

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch sample: ${response.status} ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    // Update cache entry
    entry.buffer = audioBuffer;
    entry.state = 'loaded';
    entry.lastAccess = Date.now();

    // Update cache size (approximate)
    const bufferSize = audioBuffer.length * audioBuffer.numberOfChannels * 4;
    cache.currentSize += bufferSize;

    // Evict old entries if over limit
    evictIfNeeded(cache);

    return audioBuffer;
  } catch (error) {
    entry.state = 'error';
    entry.error = error instanceof Error ? error.message : 'Unknown error';
    throw error;
  }
}

/**
 * Preload samples for a given element and style combination
 */
export async function preloadSamplesForTraits(
  element: SpecialElement | undefined,
  style: SigilStyle,
  audioContext: AudioContext,
  cache: SampleCache = getSampleCache()
): Promise<void> {
  const urls: string[] = [];

  // Add element samples
  if (element && ELEMENT_SAMPLES[element]) {
    urls.push(...ELEMENT_SAMPLES[element].map((f) => `${SAMPLE_BASE_PATH}/elements/${f}`));
  }

  // Add style samples
  if (STYLE_SAMPLES[style]) {
    urls.push(...STYLE_SAMPLES[style].map((f) => `${SAMPLE_BASE_PATH}/styles/${f}`));
  }

  // Load all in parallel (ignore errors for preload)
  await Promise.allSettled(urls.map((url) => loadSample(url, audioContext, cache)));
}

// =============================================================================
// Sample URL Helpers
// =============================================================================

/**
 * Get sample URLs for an element
 */
export function getElementSampleUrls(element: SpecialElement): string[] {
  const samples = ELEMENT_SAMPLES[element];
  return samples.map((f) => `${SAMPLE_BASE_PATH}/elements/${f}`);
}

/**
 * Get sample URLs for a style
 */
export function getStyleSampleUrls(style: SigilStyle): string[] {
  const samples = STYLE_SAMPLES[style];
  return samples.map((f) => `${SAMPLE_BASE_PATH}/styles/${f}`);
}

/**
 * Get a deterministic sample URL based on seed hash
 */
export function getSampleUrlForSeed(
  element: SpecialElement | undefined,
  style: SigilStyle,
  seedHash: number
): string {
  // Prefer element samples if available
  if (element) {
    const elementUrls = getElementSampleUrls(element);
    return elementUrls[seedHash % elementUrls.length];
  }

  // Fall back to style samples
  const styleUrls = getStyleSampleUrls(style);
  return styleUrls[seedHash % styleUrls.length];
}

// =============================================================================
// Cache Management
// =============================================================================

/**
 * Evict least recently used entries if cache is over limit
 */
function evictIfNeeded(cache: SampleCache): void {
  if (cache.currentSize <= cache.maxSize) return;

  // Sort entries by last access (oldest first)
  const sortedEntries = Array.from(cache.entries.entries()).sort(
    ([, a], [, b]) => a.lastAccess - b.lastAccess
  );

  // Evict until under limit
  for (const [url, entry] of sortedEntries) {
    if (cache.currentSize <= cache.maxSize * 0.8) break; // Target 80%

    if (entry.buffer) {
      const bufferSize = entry.buffer.length * entry.buffer.numberOfChannels * 4;
      cache.currentSize -= bufferSize;
    }
    cache.entries.delete(url);
  }
}

/**
 * Get cache statistics
 */
export function getCacheStats(cache: SampleCache = getSampleCache()): {
  entryCount: number;
  loadedCount: number;
  currentSize: number;
  maxSize: number;
  utilizationPercent: number;
} {
  let loadedCount = 0;
  cache.entries.forEach((entry) => {
    if (entry.state === 'loaded') loadedCount++;
  });

  return {
    entryCount: cache.entries.size,
    loadedCount,
    currentSize: cache.currentSize,
    maxSize: cache.maxSize,
    utilizationPercent: (cache.currentSize / cache.maxSize) * 100,
  };
}

// =============================================================================
// Fallback Sample Generation
// =============================================================================

/**
 * Create a synthetic sample buffer when network samples are unavailable
 * Generates a simple tone buffer based on element/style characteristics
 */
export function createFallbackSample(
  audioContext: AudioContext,
  element: SpecialElement | undefined,
  style: SigilStyle,
  durationSeconds: number = 2
): AudioBuffer {
  const sampleRate = audioContext.sampleRate;
  const length = sampleRate * durationSeconds;
  const buffer = audioContext.createBuffer(2, length, sampleRate);

  // Get frequency based on element
  const baseFreq = element ? getElementBaseFrequency(element) : getStyleBaseFrequency(style);

  // Generate stereo content
  for (let channel = 0; channel < 2; channel++) {
    const channelData = buffer.getChannelData(channel);
    const phaseOffset = channel * Math.PI * 0.25; // Slight stereo difference

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      // Layer multiple harmonics
      let sample = 0;
      sample += Math.sin(2 * Math.PI * baseFreq * t + phaseOffset) * 0.5;
      sample += Math.sin(2 * Math.PI * baseFreq * 2 * t + phaseOffset) * 0.25;
      sample += Math.sin(2 * Math.PI * baseFreq * 3 * t + phaseOffset) * 0.125;

      // Apply envelope
      const attack = 0.1;
      const release = 0.5;
      let envelope = 1;
      if (t < attack) {
        envelope = t / attack;
      } else if (t > durationSeconds - release) {
        envelope = (durationSeconds - t) / release;
      }

      channelData[i] = sample * envelope * 0.3;
    }
  }

  return buffer;
}

function getElementBaseFrequency(element: SpecialElement): number {
  const freqs: Record<SpecialElement, number> = {
    eye: 220,    // A3 - contemplative
    spiral: 261, // C4 - flowing
    star: 392,   // G4 - bright
    void: 110,   // A2 - deep
    flame: 330,  // E4 - energetic
    crown: 440,  // A4 - regal
  };
  return freqs[element];
}

function getStyleBaseFrequency(style: SigilStyle): number {
  const freqs: Record<SigilStyle, number> = {
    gothic: 146,   // D3 - somber
    circuit: 349,  // F4 - electronic
    runic: 98,     // G2 - ancient
    organic: 196,  // G3 - natural
    crystalline: 523, // C5 - bright
    abyssal: 55,   // A1 - deep
    celestial: 392, // G4 - ethereal
    spectral: 220, // A3 - ghostly
  };
  return freqs[style];
}

// =============================================================================
// Advanced Generative Textures
// =============================================================================

/**
 * Generate colored noise
 */
function generateNoise(
  length: number,
  color: NoiseColor
): Float32Array {
  const data = new Float32Array(length);

  if (color === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  } else if (color === 'pink') {
    // Simple pink noise approximation (Paul Kellet's method)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else { // brown
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (last + (0.02 * white)) / 1.02;
      last = data[i];
      data[i] *= 3.5; // Compensate for volume loss
    }
  }

  return data;
}

/**
 * Generate a procedural texture buffer for a given style
 * Used as fallback when samples are unavailable
 */
export async function generateFallbackTexture(
  audioContext: BaseAudioContext,
  style: SigilStyle
): Promise<AudioBuffer> {
  const config = STYLE_TEXTURE_CONFIGS[style];
  const sampleRate = audioContext.sampleRate;
  const length = Math.ceil(config.duration * sampleRate);

  const buffer = audioContext.createBuffer(2, length, sampleRate);
  const leftChannel = buffer.getChannelData(0);
  const rightChannel = buffer.getChannelData(1);

  // Generate base noise
  const noise = generateNoise(length, config.noiseColor);

  // Apply envelope and filtering (simple approximation)
  const filterCoeff = Math.exp(-2 * Math.PI * config.filterFreq / sampleRate);
  let filteredL = 0;
  let filteredR = 0;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;

    // Envelope (fade in/out)
    let envelope = 1;
    if (t < 0.1) envelope = t / 0.1;
    if (t > config.duration - 0.2) envelope = (config.duration - t) / 0.2;

    // Modulation
    const mod = 1 + 0.3 * Math.sin(2 * Math.PI * config.modulationRate * t);

    // Simple low-pass filter
    const input = noise[i] * envelope * mod;
    filteredL = filteredL + (1 - filterCoeff) * (input - filteredL);
    filteredR = filteredR + (1 - filterCoeff) * (input * 0.9 + noise[(i + 100) % length] * 0.1 - filteredR);

    leftChannel[i] = filteredL;
    rightChannel[i] = filteredR;
  }

  // Normalize
  let max = 0;
  for (let i = 0; i < length; i++) {
    max = Math.max(max, Math.abs(leftChannel[i]), Math.abs(rightChannel[i]));
  }
  if (max > 0) {
    const norm = 0.8 / max;
    for (let i = 0; i < length; i++) {
      leftChannel[i] *= norm;
      rightChannel[i] *= norm;
    }
  }

  return buffer;
}

// =============================================================================
// Texture Cache
// =============================================================================

const textureCache = new Map<string, AudioBuffer>();

/**
 * Get or generate a texture, with optional sample URL fallback
 */
export async function getOrGenerateTexture(
  audioContext: BaseAudioContext,
  style: SigilStyle,
  sampleUrl?: string
): Promise<AudioBuffer> {
  const cacheKey = sampleUrl ?? `generated-${style}`;

  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  let buffer: AudioBuffer;

  if (sampleUrl) {
    try {
      const response = await fetch(sampleUrl);
      const arrayBuffer = await response.arrayBuffer();
      buffer = await audioContext.decodeAudioData(arrayBuffer);
    } catch {
      // Fallback to generated
      buffer = await generateFallbackTexture(audioContext, style);
    }
  } else {
    buffer = await generateFallbackTexture(audioContext, style);
  }

  textureCache.set(cacheKey, buffer);

  // Limit cache size
  if (textureCache.size > 20) {
    const firstKey = textureCache.keys().next().value;
    if (firstKey) {
      textureCache.delete(firstKey);
    }
  }

  return buffer;
}

/**
 * Clear the texture cache
 */
export function clearTextureCache(): void {
  textureCache.clear();
}
