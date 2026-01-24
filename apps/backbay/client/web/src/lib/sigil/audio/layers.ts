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
