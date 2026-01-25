'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { Sigil } from '@/lib/sigil/types';
import {
  seedToAudioParams,
  getRarityBoost,
  createFullSynthesizer,
  type FullSynthesizer,
  // Shimmer
  calculateShimmerParams,
  createShimmerLayer,
  startShimmerLayer,
  stopShimmerLayer,
  type ShimmerLayer,
  // LFO
  createLfoManager,
  type LfoManager,
  type LfoInput,
  // Reverb
  createLayeredReverb,
  type LayeredReverb,
  type ReverbParams,
  // Textures
  getOrGenerateTexture,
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
  /** Frequency data for visualization (32 bins) */
  frequencyData: Uint8Array;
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
// Options
// =============================================================================

export interface UseSigilAudioOptions {
  /** Callback when an audio error occurs */
  onError?: (error: string) => void;
}

// =============================================================================
// Hook
// =============================================================================

/**
 * React hook for sigil audio synthesis
 *
 * @param sigil - The sigil to sonify (null if none)
 * @param epochState - Optional epoch state for mythic sigil modulation
 * @param options - Optional configuration including error callback
 * @returns State and actions for audio control
 */
export function useSigilAudio(
  sigil: Sigil | null,
  epochState?: EpochState | null,
  options?: UseSigilAudioOptions
): {
  state: SigilAudioState;
  actions: SigilAudioActions;
} {
  const onError = options?.onError;
  // State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const [frequencyData, setFrequencyData] = useState<Uint8Array>(
    () => new Uint8Array(32)
  );

  // Refs for Web Audio API nodes
  const audioContextRef = useRef<AudioContext | null>(null);
  const synthesizerRef = useRef<FullSynthesizer | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  // Task 1: Analyser for visualization
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number>(0);

  // Task 2: Shimmer layer (rare+ rarity)
  const shimmerLayerRef = useRef<ShimmerLayer | null>(null);

  // Task 3: LFO modulation (rare+ rarity)
  const lfoManagerRef = useRef<LfoManager | null>(null);

  // Task 4: Reverb layer (uncommon+ rarity)
  const reverbRef = useRef<LayeredReverb | null>(null);
  const reverbLoadingRef = useRef<Promise<LayeredReverb> | null>(null);

  // Task 5: Trait textures (uncommon+ rarity)
  const textureSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const textureGainRef = useRef<GainNode | null>(null);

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
      try {
        // webkitAudioContext is a legacy property for Safari compatibility
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        if (!AudioContextClass) {
          throw new Error('Web Audio API not supported');
        }

        audioContextRef.current = new AudioContextClass();
      } catch (err) {
        console.error('Failed to create AudioContext:', err);
        onError?.('Audio not supported in this browser');
        throw err;
      }
    }
    return audioContextRef.current;
  }, [onError]);

  // Start audio playback
  const play = useCallback(() => {
    if (!audioParams || !sigil) return;

    let ctx: AudioContext;
    try {
      ctx = getAudioContext();
    } catch {
      // Error already reported by getAudioContext
      return;
    }

    // Resume if paused (AudioContext was suspended)
    if (isPaused && ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        onError?.('Audio playback blocked. Try clicking to enable.');
      });
      setIsPlaying(true);
      setIsPaused(false);
      return;
    }

    // Resume if suspended for other reasons (e.g., autoplay policy)
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        onError?.('Audio playback blocked. Try clicking to enable.');
      });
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

    // ==========================================================================
    // Task 1: Create analyser for visualization
    // ==========================================================================
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.8;
    analyserRef.current = analyser;

    // Create full synthesizer with rarity-based layers
    const synth = createFullSynthesizer(ctx, {
      rarity: sigil.rarity,
      style: sigil.style,
      seed: sigil.seed,
      element: sigil.traits.specialElement,
      symmetry: sigil.traits.symmetry,
      baseFrequency: audioParams.baseFrequency,
    });

    // Connect synthesizer to filter
    synth.connect(filterNode);

    // ==========================================================================
    // Task 2: Shimmer layer (rare+ rarity)
    // ==========================================================================
    if (layerState.shimmerActive) {
      const shimmerParams = calculateShimmerParams(sigil.style, sigil.rarity);
      const shimmerLayer = createShimmerLayer(ctx, audioParams.baseFrequency, shimmerParams);
      if (shimmerLayer) {
        shimmerLayer.masterGain.connect(filterNode);
        startShimmerLayer(shimmerLayer, ctx.currentTime);
        shimmerLayerRef.current = shimmerLayer;
      }
    }

    // ==========================================================================
    // Task 3: LFO modulation (rare+ rarity)
    // ==========================================================================
    if (sigil.rarity !== 'common' && sigil.rarity !== 'uncommon') {
      const lfoInput: LfoInput = {
        style: sigil.style,
        element: sigil.traits.specialElement,
        symmetry: sigil.traits.symmetry,
        rarity: sigil.rarity,
      };
      const lfoManager = createLfoManager(ctx, lfoInput);

      // Connect filter modulation
      const filterLfoGain = lfoManager.gains.get('filter');
      if (filterLfoGain) {
        filterLfoGain.connect(filterNode.frequency);
      }

      // Connect amplitude modulation (legendary+)
      if (sigil.rarity === 'legendary' || sigil.rarity === 'mythic') {
        const ampLfoGain = lfoManager.gains.get('amplitude');
        if (ampLfoGain) {
          ampLfoGain.connect(masterGain.gain);
        }
      }

      lfoManager.start(ctx.currentTime);
      lfoManagerRef.current = lfoManager;
    }

    // ==========================================================================
    // Task 4: Reverb layer (uncommon+ rarity) - async loading
    // ==========================================================================
    if (layerState.reverbActive) {
      const reverbParams: ReverbParams = {
        style: sigil.style,
        seed: sigil.seed,
        rarity: sigil.rarity,
      };

      // Start loading reverb (async)
      reverbLoadingRef.current = createLayeredReverb(ctx, reverbParams);

      // Connect dry signal initially: filter → masterGain
      filterNode.connect(masterGain);

      // Rewire when reverb is ready
      reverbLoadingRef.current
        .then((reverb) => {
          // Only rewire if still playing
          if (synthesizerRef.current?.isPlaying) {
            try {
              filterNode.disconnect(masterGain);
            } catch {
              // Already disconnected by stop()
            }
            filterNode.connect(reverb.input);
            reverb.output.connect(masterGain);
            reverbRef.current = reverb;
          }
        })
        .catch((err) => {
          console.warn('Reverb loading failed:', err);
          onError?.('Audio reverb effect unavailable');
        });
    } else {
      // No reverb: filter → masterGain directly
      filterNode.connect(masterGain);
    }

    // ==========================================================================
    // Task 5: Trait textures (uncommon+ rarity)
    // ==========================================================================
    if (layerState.reverbActive) {
      getOrGenerateTexture(ctx, sigil.style)
        .then((buffer) => {
          // Only apply if still playing and context is running
          if (!synthesizerRef.current?.isPlaying || ctx.state === 'closed') return;

          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.loop = true;

          const textureGain = ctx.createGain();
          textureGain.gain.value = 0.25; // Subtle blend

          source.connect(textureGain);
          try {
            textureGain.connect(filterNode);
            source.start(ctx.currentTime);
            textureSourceRef.current = source;
            textureGainRef.current = textureGain;
          } catch {
            // Filter node already disconnected by stop()
          }
        })
        .catch((err) => {
          console.warn('Texture loading failed:', err);
          // Don't notify user for texture - non-critical
        });
    }

    // ==========================================================================
    // Connect master chain: masterGain → analyser → destination
    // ==========================================================================
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    // Start visualization loop
    const updateVisualization = () => {
      if (analyserRef.current) {
        const data = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(data);
        setFrequencyData(data);
        animationFrameRef.current = requestAnimationFrame(updateVisualization);
      }
    };
    updateVisualization();

    // Start the synthesizer
    synth.start();
    synthesizerRef.current = synth;

    setIsPlaying(true);
    setIsPaused(false);
  }, [audioParams, sigil, getAudioContext, isMuted, effectiveVolume, isPaused, layerState, onError]);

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

    // Task 1: Cancel visualization loop
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = 0;
    }

    // Task 2: Cleanup shimmer layer
    if (shimmerLayerRef.current) {
      try {
        stopShimmerLayer(shimmerLayerRef.current);
        shimmerLayerRef.current.masterGain.disconnect();
      } catch {
        // Ignore errors
      }
      shimmerLayerRef.current = null;
    }

    // Task 3: Cleanup LFO manager
    if (lfoManagerRef.current) {
      try {
        lfoManagerRef.current.stop();
        // Disconnect all LFO gain nodes
        lfoManagerRef.current.gains.forEach((gain) => {
          try {
            gain.disconnect();
          } catch {
            // Already disconnected
          }
        });
      } catch {
        // Ignore errors
      }
      lfoManagerRef.current = null;
    }

    // Task 4: Cleanup reverb
    if (reverbRef.current) {
      try {
        reverbRef.current.input.disconnect();
        reverbRef.current.output.disconnect();
      } catch {
        // Ignore errors
      }
      reverbRef.current = null;
    }
    reverbLoadingRef.current = null;

    // Task 5: Cleanup texture source
    if (textureSourceRef.current) {
      try {
        textureSourceRef.current.stop();
        textureSourceRef.current.disconnect();
      } catch {
        // Ignore errors from already stopped source
      }
      textureSourceRef.current = null;
    }
    if (textureGainRef.current) {
      try {
        textureGainRef.current.disconnect();
      } catch {
        // Ignore errors
      }
      textureGainRef.current = null;
    }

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

    // Clear analyser ref
    analyserRef.current = null;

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
      // Cancel visualization loop
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      // Cleanup shimmer
      if (shimmerLayerRef.current) {
        try {
          stopShimmerLayer(shimmerLayerRef.current);
        } catch {
          // Ignore errors
        }
      }

      // Cleanup LFO
      if (lfoManagerRef.current) {
        try {
          lfoManagerRef.current.stop();
          lfoManagerRef.current.gains.forEach((gain) => {
            try {
              gain.disconnect();
            } catch {
              // Already disconnected
            }
          });
        } catch {
          // Ignore errors
        }
      }

      // Cleanup texture
      if (textureSourceRef.current) {
        try {
          textureSourceRef.current.stop();
        } catch {
          // Ignore errors
        }
      }

      // Cleanup synthesizer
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
    frequencyData,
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
