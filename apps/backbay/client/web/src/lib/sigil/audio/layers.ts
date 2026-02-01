/**
 * Sound Layer Types and Interfaces
 * Core types for multi-layer audio synthesis in sigil sonification
 */

// =============================================================================
// Sound Layer Types
// =============================================================================

export type SoundLayerType =
  | 'seed_drone'       // Base frequency drone from sigil seed
  | 'trait_texture'    // Sample-based textures from element/style
  | 'epoch_atmosphere' // Ambient bed for epoch context
  | 'ascended_theme';  // Streaming AI-generated themes

export interface SoundLayer {
  /** Unique identifier for this layer */
  id: string;
  /** Type of sound layer */
  type: SoundLayerType;
  /** The audio node chain for this layer */
  audioNode: AudioNode;
  /** Current volume (0-1) */
  volume: number;
  /** Whether layer is actively producing sound */
  active: boolean;
  /** Gain node for volume control */
  gainNode: GainNode;
  /** Optional source node reference for cleanup */
  sourceNode?: AudioScheduledSourceNode | AudioBufferSourceNode | MediaElementAudioSourceNode;
}

// =============================================================================
// Layer Mixer Types
// =============================================================================

export interface LayerMixer {
  /** Map of layer id to sound layer */
  layers: Map<string, SoundLayer>;
  /** Master gain node for final output */
  masterGain: GainNode;
  /** Duration for crossfade transitions (seconds) */
  crossfadeDuration: number;
  /** The audio context for this mixer */
  audioContext: AudioContext;
  /** Analyser node for visualization */
  analyser: AnalyserNode;
}

// =============================================================================
// Crossfade State
// =============================================================================

export interface CrossfadeState {
  /** Layer being faded out */
  fromLayerId: string | null;
  /** Layer being faded in */
  toLayerId: string | null;
  /** Progress of crossfade (0-1) */
  progress: number;
  /** Whether crossfade is in progress */
  isActive: boolean;
}

// =============================================================================
// Layer Configuration
// =============================================================================

export interface LayerConfig {
  /** Initial volume (0-1) */
  initialVolume: number;
  /** Fade in duration (seconds) */
  fadeInDuration: number;
  /** Fade out duration (seconds) */
  fadeOutDuration: number;
  /** Whether to start playing immediately */
  autoStart: boolean;
}

export const DEFAULT_LAYER_CONFIG: LayerConfig = {
  initialVolume: 0.5,
  fadeInDuration: 0.5,
  fadeOutDuration: 0.5,
  autoStart: true,
};

// =============================================================================
// Layer Events
// =============================================================================

export type LayerEventType =
  | 'layer_added'
  | 'layer_removed'
  | 'layer_started'
  | 'layer_stopped'
  | 'crossfade_start'
  | 'crossfade_complete'
  | 'volume_changed';

export interface LayerEvent {
  type: LayerEventType;
  layerId?: string;
  timestamp: number;
  data?: Record<string, unknown>;
}

export type LayerEventCallback = (event: LayerEvent) => void;

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a new SoundLayer object
 */
export function createSoundLayer(
  id: string,
  type: SoundLayerType,
  audioNode: AudioNode,
  gainNode: GainNode,
  volume: number = 0.5
): SoundLayer {
  return {
    id,
    type,
    audioNode,
    volume,
    active: false,
    gainNode,
  };
}

/**
 * Generate a unique layer ID
 */
export function generateLayerId(type: SoundLayerType): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 6);
  return `${type}_${timestamp}_${random}`;
}

// =============================================================================
// Rarity-Based Layer Mixer
// =============================================================================

import type { SigilStyle } from '../types';
import type { RarityTier, AudioLayer } from './types';
import { RARITY_AUDIO_CONFIG } from './types';

export interface RarityLayerMixerConfig {
  rarity: RarityTier;
  style: SigilStyle;
  seed: string;
  element?: string;
  symmetry?: string;
}

// Default layer volumes (relative to master)
const DEFAULT_LAYER_VOLUMES: Record<AudioLayer, number> = {
  seed_drone: 1.0,
  trait_texture: 0.6,
  shimmer: 0.4,
  lfo_movement: 0.5,
  epoch_atmosphere: 0.3,
};

export interface RarityLayerMixer {
  activeLayers: AudioLayer[];
  masterVolume: number;
  layerVolumes: Map<AudioLayer, number>;
  layerMuted: Map<AudioLayer, boolean>;
  getLayerVolume: (layer: AudioLayer) => number;
  setLayerVolume: (layer: AudioLayer, volume: number) => void;
  muteLayer: (layer: AudioLayer, muted: boolean) => void;
  setMasterVolume: (volume: number) => void;
}

/**
 * Create a rarity-based layer mixer
 * Layers are gated by rarity tier
 */
export function createRarityLayerMixer(
  config: RarityLayerMixerConfig
): RarityLayerMixer {
  const rarityConfig = RARITY_AUDIO_CONFIG[config.rarity];
  const activeLayers = [...rarityConfig.layers];

  const layerVolumes = new Map<AudioLayer, number>();
  const layerMuted = new Map<AudioLayer, boolean>();

  // Initialize volumes for active layers
  activeLayers.forEach(layer => {
    layerVolumes.set(layer, DEFAULT_LAYER_VOLUMES[layer]);
    layerMuted.set(layer, false);
  });

  let masterVolume = rarityConfig.volumeMultiplier;

  return {
    activeLayers,
    masterVolume,
    layerVolumes,
    layerMuted,

    getLayerVolume(layer: AudioLayer): number {
      if (layerMuted.get(layer)) {
        return 0;
      }
      return layerVolumes.get(layer) ?? 0;
    },

    setLayerVolume(layer: AudioLayer, volume: number): void {
      const clampedVolume = Math.max(0, Math.min(1, volume));
      layerVolumes.set(layer, clampedVolume);
    },

    muteLayer(layer: AudioLayer, muted: boolean): void {
      layerMuted.set(layer, muted);
    },

    setMasterVolume(volume: number): void {
      masterVolume = Math.max(0, Math.min(2, volume));
    },
  };
}

// =============================================================================
// Full Synthesizer (Audio Context Integration)
// =============================================================================

export interface FullSynthesizerConfig extends RarityLayerMixerConfig {
  baseFrequency: number;
}

export interface FullSynthesizer {
  mixer: RarityLayerMixer;
  masterGain: GainNode | null;
  layerGains: Map<AudioLayer, GainNode>;
  oscillators: OscillatorNode[];
  isPlaying: boolean;
  connect: (destination: AudioNode) => void;
  disconnect: () => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  setLayerVolume: (layer: AudioLayer, volume: number) => void;
}

/**
 * Create a full synthesizer with audio nodes
 * Requires an AudioContext to be passed
 */
export function createFullSynthesizer(
  audioContext: AudioContext,
  config: FullSynthesizerConfig
): FullSynthesizer {
  const mixer = createRarityLayerMixer(config);
  const layerGains = new Map<AudioLayer, GainNode>();
  const oscillators: OscillatorNode[] = [];

  // Create master gain
  const masterGain = audioContext.createGain();
  masterGain.gain.value = mixer.masterVolume;

  // Create gain nodes for each active layer
  mixer.activeLayers.forEach(layer => {
    const gain = audioContext.createGain();
    gain.gain.value = mixer.getLayerVolume(layer);
    gain.connect(masterGain);
    layerGains.set(layer, gain);
  });

  // Create seed drone oscillators
  const droneGain = layerGains.get('seed_drone');
  if (droneGain) {
    const rarityConfig = RARITY_AUDIO_CONFIG[config.rarity];
    const harmonicCount = Math.floor(
      (rarityConfig.harmonicCount.min + rarityConfig.harmonicCount.max) / 2
    );

    for (let i = 0; i < harmonicCount; i++) {
      const osc = audioContext.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'sine';
      osc.frequency.value = config.baseFrequency * (i + 1);

      const harmGain = audioContext.createGain();
      harmGain.gain.value = 1 / (i + 1); // Harmonic series falloff

      osc.connect(harmGain);
      harmGain.connect(droneGain);
      oscillators.push(osc);
    }
  }

  let isPlaying = false;

  return {
    mixer,
    masterGain,
    layerGains,
    oscillators,
    isPlaying,

    connect(destination: AudioNode): void {
      masterGain.connect(destination);
    },

    disconnect(): void {
      masterGain.disconnect();
      layerGains.forEach(gain => gain.disconnect());
    },

    start(when: number = 0): void {
      if (!isPlaying) {
        oscillators.forEach(osc => osc.start(when));
        isPlaying = true;
      }
    },

    stop(when: number = 0): void {
      if (isPlaying) {
        oscillators.forEach(osc => osc.stop(when));
        isPlaying = false;
      }
    },

    setLayerVolume(layer: AudioLayer, volume: number): void {
      mixer.setLayerVolume(layer, volume);
      const gain = layerGains.get(layer);
      if (gain) {
        gain.gain.value = mixer.getLayerVolume(layer);
      }
    },
  };
}
