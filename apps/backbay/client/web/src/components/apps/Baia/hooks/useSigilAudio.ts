'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { Sigil } from '@/lib/sigil/types';
import {
  seedToAudioParams,
  getRarityBoost,
  buildTraitModulation,
  createFullSynthesizer,
  type TraitModulation,
  type FullSynthesizer,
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
  const synthesizerRef = useRef<FullSynthesizer | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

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
    if (!audioParams || !sigil) return;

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

    // Stop and clean up any existing synthesizer
    if (synthesizerRef.current?.isPlaying) {
      try {
        synthesizerRef.current.stop();
        synthesizerRef.current.disconnect();
      } catch {
        // Ignore errors from already stopped synthesizer
      }
    }

    // Create filter for tone shaping and epoch modulation
    const filterNode = ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(audioParams.filterCutoff, ctx.currentTime);
    filterNode.Q.setValueAtTime(audioParams.filterResonance, ctx.currentTime);
    filterNodeRef.current = filterNode;

    // Create master gain with envelope
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(
      isMuted ? 0 : effectiveVolume,
      ctx.currentTime + audioParams.envelope.attack
    );
    masterGainRef.current = masterGain;

    // Create full synthesizer with rarity-based layers
    const synth = createFullSynthesizer(ctx, {
      rarity: sigil.rarity,
      style: sigil.style,
      seed: sigil.seed,
      element: sigil.traits.specialElement,
      symmetry: sigil.traits.symmetry,
      baseFrequency: audioParams.baseFrequency,
    });

    // Connect: synthesizer → filter → masterGain → destination
    synth.connect(filterNode);
    filterNode.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Start the synthesizer
    synth.start();
    synthesizerRef.current = synth;

    setIsPlaying(true);
    setIsPaused(false);
  }, [audioParams, sigil, getAudioContext, isMuted, effectiveVolume, isPaused]);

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
    const masterGain = masterGainRef.current;
    const synth = synthesizerRef.current;

    if (ctx && masterGain && synth?.isPlaying) {
      // Fade out
      const releaseTime = audioParams?.envelope.release ?? 0.5;
      masterGain.gain.linearRampToValueAtTime(0, ctx.currentTime + releaseTime);

      // Schedule stop
      setTimeout(() => {
        try {
          synth.stop();
          synth.disconnect();
        } catch {
          // Ignore errors from already stopped synthesizer
        }
        synthesizerRef.current = null;
      }, releaseTime * 1000 + 100);
    }

    setIsPlaying(false);
    setIsPaused(false);
  }, [audioParams?.envelope.release]);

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
    if (masterGainRef.current && audioContextRef.current && !isMuted) {
      const boost = sigil ? getRarityBoost(sigil.rarity).volumeMultiplier : 1;
      masterGainRef.current.gain.linearRampToValueAtTime(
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
      if (masterGainRef.current && audioContextRef.current) {
        const targetVolume = newMuted ? 0 : effectiveVolume;
        masterGainRef.current.gain.linearRampToValueAtTime(
          targetVolume,
          audioContextRef.current.currentTime + 0.05
        );
      }

      return newMuted;
    });
  }, [effectiveVolume]);

  // Set layer volume using the full synthesizer
  const setLayerVolume = useCallback((layer: AudioLayer, layerVolume: number) => {
    const synth = synthesizerRef.current;
    if (synth) {
      synth.setLayerVolume(layer, layerVolume);
    }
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
      if (synthesizerRef.current) {
        try {
          synthesizerRef.current.stop();
          synthesizerRef.current.disconnect();
        } catch {
          // Ignore errors from already stopped synthesizer
        }
      }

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
    const baseFilterFreq = audioParams?.filterCutoff ?? 1200;

    // Apply filter bias from epoch modulation
    const targetFreq = Math.max(20, Math.min(20000, baseFilterFreq + epochModulation.filterBias));
    filter.frequency.linearRampToValueAtTime(targetFreq, ctx.currentTime + 2.0);
  }, [epochModulation, isPlaying, audioParams?.filterCutoff]);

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
