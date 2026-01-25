/**
 * Stereo Field Manager
 * Handles harmonic pan distribution and layer pan zones
 */

import type { SymmetryType } from '../types';
import type { RarityTier, AudioLayer } from './types';
import { RARITY_AUDIO_CONFIG, SYMMETRY_STABILITY } from './types';

// =============================================================================
// Types
// =============================================================================

export interface PanZone {
  center: number;     // -1 to 1
  width: number;      // max deviation from center
  lfoRate: number;    // Hz for pan movement
  lfoDepth: number;   // max pan swing
}

export interface StereoConfig {
  harmonicPositions: number[];
  layerZones: Record<AudioLayer, PanZone>;
}

// =============================================================================
// Configuration
// =============================================================================

// Base pan positions for harmonics (before symmetry/rarity scaling)
const BASE_HARMONIC_PANS = [
  0,      // fundamental - center
  -0.3,   // 2nd - left
  0.3,    // 3rd - right
  -0.5,   // 4th - wider left
  0.5,    // 5th - wider right
  -0.7,   // 6th - edge left
  0.7,    // 7th - edge right
  -0.8,   // 8th - far left
];

// Layer zone definitions (max width, scaled by rarity)
const LAYER_ZONE_DEFINITIONS: Record<AudioLayer, { center: number; maxWidth: number; lfoRate: number }> = {
  seed_drone: { center: 0, maxWidth: 0.2, lfoRate: 0.05 },
  trait_texture: { center: 0, maxWidth: 0.4, lfoRate: 0.15 },
  shimmer: { center: 0, maxWidth: 0.7, lfoRate: 0.4 },
  lfo_movement: { center: 0, maxWidth: 0.5, lfoRate: 0.2 },
  epoch_atmosphere: { center: 0, maxWidth: 0.9, lfoRate: 0.08 },
};

// =============================================================================
// Harmonic Pan Distribution
// =============================================================================

/**
 * Calculate stereo pan positions for each harmonic
 * Fundamental stays centered, upper harmonics spread outward
 * Width is controlled by rarity and symmetry
 */
export function calculateHarmonicPanPositions(
  harmonicCount: number,
  symmetry: SymmetryType,
  rarity: RarityTier
): number[] {
  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const symmetryStab = SYMMETRY_STABILITY[symmetry] ?? SYMMETRY_STABILITY.bilateral;

  const maxWidth = rarityConfig.stereoWidth;
  const spreadMultiplier = symmetryStab.panSpread;

  const positions: number[] = [];

  for (let i = 0; i < harmonicCount; i++) {
    const basePan = BASE_HARMONIC_PANS[i] ?? (i % 2 === 0 ? -0.8 : 0.8);
    const scaledPan = basePan * maxWidth * spreadMultiplier;
    positions.push(scaledPan);
  }

  return positions;
}

// =============================================================================
// Layer Pan Zones
// =============================================================================

/**
 * Calculate pan zones for each audio layer
 * Zone width is gated by rarity (inactive layers have 0 width)
 */
export function calculateLayerPanZones(rarity: RarityTier): Record<AudioLayer, PanZone> {
  const rarityConfig = RARITY_AUDIO_CONFIG[rarity];
  const maxWidth = rarityConfig.stereoWidth;

  const zones: Record<AudioLayer, PanZone> = {} as Record<AudioLayer, PanZone>;

  for (const [layer, def] of Object.entries(LAYER_ZONE_DEFINITIONS)) {
    const activeForRarity = rarityConfig.layers.includes(layer as AudioLayer);

    zones[layer as AudioLayer] = {
      center: def.center,
      width: activeForRarity ? def.maxWidth * maxWidth : 0,
      lfoRate: def.lfoRate,
      lfoDepth: activeForRarity ? def.maxWidth * maxWidth * 0.3 : 0,
    };
  }

  return zones;
}

// =============================================================================
// Web Audio Node Creation
// =============================================================================

/**
 * Create a stereo panner node
 */
export function createStereoPanner(
  audioContext: AudioContext,
  panValue: number
): StereoPannerNode {
  const panner = audioContext.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, panValue));
  return panner;
}

/**
 * Create an LFO-modulated panner for dynamic stereo movement
 */
export function createPanLfo(
  audioContext: AudioContext,
  panner: StereoPannerNode,
  zone: PanZone
): { lfo: OscillatorNode; gain: GainNode } | null {
  if (zone.lfoDepth === 0) return null;

  const lfo = audioContext.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = zone.lfoRate;

  const lfoGain = audioContext.createGain();
  lfoGain.gain.value = zone.lfoDepth;

  lfo.connect(lfoGain);
  lfoGain.connect(panner.pan);

  return { lfo, gain: lfoGain };
}

// =============================================================================
// Stereo Field Manager
// =============================================================================

export interface StereoFieldManager {
  panners: Map<string, StereoPannerNode>;
  lfos: Map<string, { lfo: OscillatorNode; gain: GainNode }>;
  connect: (id: string, source: AudioNode, destination: AudioNode) => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
  setPan: (id: string, value: number, transitionTime?: number) => void;
}

/**
 * Create a manager for multiple stereo panners with LFO modulation
 */
export function createStereoFieldManager(
  audioContext: AudioContext,
  zones: Record<AudioLayer, PanZone>
): StereoFieldManager {
  const panners = new Map<string, StereoPannerNode>();
  const lfos = new Map<string, { lfo: OscillatorNode; gain: GainNode }>();

  // Create panners and LFOs for each zone
  for (const [layer, zone] of Object.entries(zones)) {
    if (zone.width === 0) continue;

    const panner = createStereoPanner(audioContext, zone.center);
    panners.set(layer, panner);

    const lfoNodes = createPanLfo(audioContext, panner, zone);
    if (lfoNodes) {
      lfos.set(layer, lfoNodes);
    }
  }

  return {
    panners,
    lfos,

    connect(id: string, source: AudioNode, destination: AudioNode): void {
      const panner = panners.get(id);
      if (panner) {
        source.connect(panner);
        panner.connect(destination);
      } else {
        // No panner for this layer, connect directly
        source.connect(destination);
      }
    },

    start(when: number = 0): void {
      lfos.forEach(({ lfo }) => lfo.start(when));
    },

    stop(when: number = 0): void {
      lfos.forEach(({ lfo }) => lfo.stop(when));
    },

    setPan(id: string, value: number, transitionTime: number = 0.1): void {
      const panner = panners.get(id);
      if (panner) {
        const now = audioContext.currentTime;
        panner.pan.linearRampToValueAtTime(
          Math.max(-1, Math.min(1, value)),
          now + transitionTime
        );
      }
    },
  };
}
