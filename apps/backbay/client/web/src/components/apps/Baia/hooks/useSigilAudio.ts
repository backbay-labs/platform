'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { Sigil } from '@/lib/sigil/types';
import {
  seedToAudioParams,
  createSynthChain,
  getRarityBoost,
  buildTraitModulation,
  type SynthChainConfig,
  type TraitModulation,
} from '@/lib/sigil/audio';
import { RARITY_AUDIO_CONFIG, type AudioLayer } from '@/lib/sigil/audio/types';
import {
  calculateEpochModulation,
  type EpochState,
  type EpochModulation,
} from '@/lib/sigil/audio/epochModulation';

// =============================================================================
// Types
// =============================================================================

export interface SigilAudioState {
  /** Whether audio is currently playing */
  isPlaying: boolean;
  /** Whether audio is paused (can be resumed) */
  isPaused: boolean;
  /** Whether audio is muted */
  isMuted: boolean;
  /** Base volume (0-1) */
  volume: number;
  /** Current frequency being played */
  currentFrequency: number;
  /** Effective volume after rarity boost */
  effectiveVolume: number;
  /** Active audio layers based on rarity */
  activeLayers: AudioLayer[];
  /** Whether reverb effect is active */
  reverbActive: boolean;
  /** Whether shimmer effect is active */
  shimmerActive: boolean;
  /** Whether epoch blend is active (mythic only) */
  epochBlendActive: boolean;
}

export interface SigilAudioActions {
  /** Start playing the sigil's audio */
  play: () => void;
  /** Pause playback (suspends AudioContext, allows resume via play) */
  pause: () => void;
  /** Stop playing */
  stop: () => void;
  /** Toggle play/stop */
  toggle: () => void;
  /** Set volume (0-1) */
  setVolume: (volume: number) => void;
  /** Toggle mute */
  toggleMute: () => void;
  /** Set volume for a specific audio layer */
  setLayerVolume: (layer: AudioLayer, volume: number) => void;
}

// =============================================================================
// Hook
// =============================================================================

/**
 * React hook for sigil audio synthesis
 *
 * @param sigil - The sigil to sonify (null if none)
 * @param epochState - Optional epoch state for mythic sigil modulation
 * @returns State and actions for audio control
 */
export function useSigilAudio(
  sigil: Sigil | null,
  epochState?: EpochState | null
): {
  state: SigilAudioState;
  actions: SigilAudioActions;
} {
  // State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.5);

  // Refs for Web Audio API nodes
  const audioContextRef = useRef<AudioContext | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  const gainNodeRef = useRef<GainNode | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);

  // Compute audio params from sigil
  const audioParams = useMemo(() => {
    if (!sigil) return null;

    return seedToAudioParams(
      sigil.seed,
      sigil.style,
      sigil.traits.symmetry,
      sigil.traits.specialElement
    );
  }, [sigil?.seed, sigil?.style, sigil?.traits.symmetry, sigil?.traits.specialElement]);

  // Compute synth chain config
  const synthConfig = useMemo(() => {
    if (!audioParams) return null;
    return createSynthChain(audioParams);
  }, [audioParams]);

  // Compute trait modulation
  const traitModulation = useMemo<TraitModulation | null>(() => {
    if (!sigil) return null;
    return buildTraitModulation(
      sigil.traits.symmetry,
      sigil.traits.specialElement,
      sigil.rarity
    );
  }, [sigil?.traits.symmetry, sigil?.traits.specialElement, sigil?.rarity]);

  // Compute current frequency
  const currentFrequency = audioParams?.baseFrequency ?? 0;

  // Compute effective volume with rarity boost
  const effectiveVolume = useMemo(() => {
    if (!sigil) return volume;
    const boost = getRarityBoost(sigil.rarity);
    return Math.min(1, volume * boost.volumeMultiplier);
  }, [volume, sigil?.rarity]);

  // Compute layer state from rarity configuration
  const layerState = useMemo(() => {
    if (!sigil) {
      return {
        activeLayers: [] as AudioLayer[],
        reverbActive: false,
        shimmerActive: false,
        epochBlendActive: false,
      };
    }

    const rarityConfig = RARITY_AUDIO_CONFIG[sigil.rarity];
    const layers = rarityConfig.layers;

    return {
      activeLayers: layers,
      reverbActive: layers.includes('trait_texture'),
      shimmerActive: layers.includes('shimmer'),
      epochBlendActive: layers.includes('epoch_atmosphere'),
    };
  }, [sigil?.rarity]);

  // Calculate epoch modulation for mythic sigils
  const epochModulation = useMemo<EpochModulation | null>(() => {
    if (!epochState || !layerState.epochBlendActive) return null;
    return calculateEpochModulation(epochState);
  }, [epochState, layerState.epochBlendActive]);

  // Initialize audio context lazily
  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      // webkitAudioContext is a legacy property for Safari compatibility
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContextRef.current = new AudioContextClass();
    }
    return audioContextRef.current;
  }, []);

  // Start audio playback
  const play = useCallback(() => {
    if (!synthConfig || !sigil) return;

    const ctx = getAudioContext();

    // Resume if paused (AudioContext was suspended)
    if (isPaused && ctx.state === 'suspended') {
      ctx.resume();
      setIsPlaying(true);
      setIsPaused(false);
      return;
    }

    // Resume if suspended for other reasons (e.g., autoplay policy)
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    // Stop any existing oscillators
    oscillatorsRef.current.forEach(osc => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore errors from already stopped oscillators
      }
    });
    oscillatorsRef.current = [];

    // Create gain node
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(
      isMuted ? 0 : effectiveVolume,
      ctx.currentTime + synthConfig.envelope.attack
    );
    gainNodeRef.current = gainNode;

    // Create filter
    const filterNode = ctx.createBiquadFilter();
    filterNode.type = synthConfig.filter.type;
    filterNode.frequency.setValueAtTime(synthConfig.filter.frequency, ctx.currentTime);
    filterNode.Q.setValueAtTime(synthConfig.filter.Q, ctx.currentTime);
    filterNodeRef.current = filterNode;

    // Create oscillators for each harmonic
    const oscillators = synthConfig.harmonics.map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = synthConfig.oscillator.type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      // Connect: osc -> filter -> gain -> destination
      osc.connect(filterNode);

      return osc;
    });

    // Connect filter -> gain -> destination
    filterNode.connect(gainNode);
    gainNode.connect(ctx.destination);

    // Start all oscillators
    oscillators.forEach(osc => osc.start());
    oscillatorsRef.current = oscillators;

    setIsPlaying(true);
    setIsPaused(false);
  }, [synthConfig, sigil, getAudioContext, isMuted, effectiveVolume, isPaused]);

  // Pause audio playback (suspends AudioContext, allows resume via play)
  const pause = useCallback(() => {
    const ctx = audioContextRef.current;

    if (ctx && isPlaying) {
      ctx.suspend();
      setIsPlaying(false);
      setIsPaused(true);
    }
  }, [isPlaying]);

  // Stop audio playback
  const stop = useCallback(() => {
    const ctx = audioContextRef.current;
    const gainNode = gainNodeRef.current;

    if (ctx && gainNode && oscillatorsRef.current.length > 0) {
      // Fade out
      const releaseTime = synthConfig?.envelope.release ?? 0.5;
      gainNode.gain.linearRampToValueAtTime(0, ctx.currentTime + releaseTime);

      // Schedule stop
      setTimeout(() => {
        oscillatorsRef.current.forEach(osc => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // Ignore
          }
        });
        oscillatorsRef.current = [];
      }, releaseTime * 1000 + 100);
    }

    setIsPlaying(false);
    setIsPaused(false);
  }, [synthConfig?.envelope.release]);

  // Toggle play/stop
  const toggle = useCallback(() => {
    if (isPlaying) {
      stop();
    } else {
      play();
    }
  }, [isPlaying, play, stop]);

  // Set volume with clamping
  const handleSetVolume = useCallback((newVolume: number) => {
    const clamped = Math.max(0, Math.min(1, newVolume));
    setVolume(clamped);

    // Update live gain if playing
    if (gainNodeRef.current && audioContextRef.current && !isMuted) {
      const boost = sigil ? getRarityBoost(sigil.rarity).volumeMultiplier : 1;
      gainNodeRef.current.gain.linearRampToValueAtTime(
        clamped * boost,
        audioContextRef.current.currentTime + 0.05
      );
    }
  }, [isMuted, sigil]);

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const newMuted = !prev;

      // Update live gain if playing
      if (gainNodeRef.current && audioContextRef.current) {
        const targetVolume = newMuted ? 0 : effectiveVolume;
        gainNodeRef.current.gain.linearRampToValueAtTime(
          targetVolume,
          audioContextRef.current.currentTime + 0.05
        );
      }

      return newMuted;
    });
  }, [effectiveVolume]);

  // Set layer volume (placeholder - full implementation would need layer gain nodes)
  const setLayerVolume = useCallback((_layer: AudioLayer, _volume: number) => {
    // TODO: Implement when full layer system is integrated
    // For now this is a no-op placeholder for the interface
  }, []);

  // Stop playback when sigil changes to null
  useEffect(() => {
    if (!sigil && isPlaying) {
      stop();
    }
  }, [sigil, isPlaying, stop]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      oscillatorsRef.current.forEach(osc => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore
        }
      });

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Apply epoch modulation to filter for mythic sigils
  useEffect(() => {
    if (!epochModulation || !isPlaying || !filterNodeRef.current || !audioContextRef.current) {
      return;
    }

    const ctx = audioContextRef.current;
    const filter = filterNodeRef.current;
    const baseFilterFreq = synthConfig?.filter.frequency ?? 1200;

    // Apply filter bias from epoch modulation
    const targetFreq = Math.max(20, Math.min(20000, baseFilterFreq + epochModulation.filterBias));
    filter.frequency.linearRampToValueAtTime(targetFreq, ctx.currentTime + 2.0);
  }, [epochModulation, isPlaying, synthConfig?.filter.frequency]);

  const state: SigilAudioState = {
    isPlaying,
    isPaused,
    isMuted,
    volume,
    currentFrequency,
    effectiveVolume,
    activeLayers: layerState.activeLayers,
    reverbActive: layerState.reverbActive,
    shimmerActive: layerState.shimmerActive,
    epochBlendActive: layerState.epochBlendActive,
  };

  const actions: SigilAudioActions = {
    play,
    pause,
    stop,
    toggle,
    setVolume: handleSetVolume,
    toggleMute,
    setLayerVolume,
  };

  return { state, actions };
}
