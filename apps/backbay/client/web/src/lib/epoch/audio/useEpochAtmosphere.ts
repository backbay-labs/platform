'use client';

/**
 * useEpochAtmosphere Hook
 * React hook for controlling epoch-based atmosphere audio
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { EpochState } from '../types';
import {
  EpochAtmosphere,
  deriveAtmosphereParams,
  type EpochAtmosphereParams,
} from './atmosphere';

export interface UseEpochAtmosphereOptions {
  /** Auto-start audio (requires user interaction first) */
  autoStart?: boolean;
  /** Initial volume (0-1) */
  initialVolume?: number;
  /** Initial muted state */
  initialMuted?: boolean;
}

export interface UseEpochAtmosphereReturn {
  /** Start playing atmosphere audio */
  start: () => Promise<void>;
  /** Stop playing atmosphere audio */
  stop: () => void;
  /** Toggle mute state */
  toggleMute: () => void;
  /** Set volume (0-1) */
  setVolume: (volume: number) => void;
  /** Update from epoch state */
  updateFromEpoch: (epoch: EpochState) => void;
  /** Whether currently playing */
  isPlaying: boolean;
  /** Whether muted */
  isMuted: boolean;
  /** Current volume (0-1) */
  volume: number;
  /** Current atmosphere parameters */
  params: EpochAtmosphereParams | null;
  /** Whether audio is ready (user has interacted) */
  isReady: boolean;
  /** Analyser node for audio visualization */
  analyser: AnalyserNode | null;
}

/**
 * Hook for epoch atmosphere audio control
 */
export function useEpochAtmosphere(
  epoch: EpochState | null,
  options: UseEpochAtmosphereOptions = {}
): UseEpochAtmosphereReturn {
  const {
    autoStart = false,
    initialVolume = 0.5,
    initialMuted = true,
  } = options;

  const atmosphereRef = useRef<EpochAtmosphere | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(initialMuted);
  const [volume, setVolumeState] = useState(initialVolume);
  const [params, setParams] = useState<EpochAtmosphereParams | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  // Initialize atmosphere on mount
  useEffect(() => {
    atmosphereRef.current = new EpochAtmosphere();

    // Check if audio context can be created
    const checkAudioSupport = () => {
      try {
        const ctx = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        ctx.close();
        return true;
      } catch {
        return false;
      }
    };

    if (checkAudioSupport()) {
      setIsReady(true);
    }

    return () => {
      if (atmosphereRef.current) {
        atmosphereRef.current.dispose();
        atmosphereRef.current = null;
      }
    };
  }, []);

  // Update params when epoch changes
  useEffect(() => {
    if (!epoch) return;

    const newParams = deriveAtmosphereParams(epoch);
    setParams(newParams);

    if (atmosphereRef.current) {
      atmosphereRef.current.updateFromEpoch(epoch);
    }
  }, [epoch]);

  // Apply initial volume and mute state
  useEffect(() => {
    if (atmosphereRef.current) {
      atmosphereRef.current.setVolume(initialVolume);
      atmosphereRef.current.setMuted(initialMuted);
    }
  }, [initialVolume, initialMuted]);

  // Auto-start if enabled
  useEffect(() => {
    if (autoStart && isReady && !isPlaying && atmosphereRef.current) {
      // Note: This will fail unless user has interacted with the page
      atmosphereRef.current.start().catch(() => {
        // Audio context blocked, will need user interaction
      });
    }
  }, [autoStart, isReady, isPlaying]);

  const start = useCallback(async () => {
    if (!atmosphereRef.current) return;

    try {
      await atmosphereRef.current.start();
      setIsPlaying(true);
      setIsReady(true);
      // Get analyser after audio is initialized
      setAnalyser(atmosphereRef.current.getAnalyser());
    } catch (error) {
      console.warn('[EpochAtmosphere] Failed to start:', error);
    }
  }, []);

  const stop = useCallback(() => {
    if (!atmosphereRef.current) return;

    atmosphereRef.current.stop();
    setIsPlaying(false);
  }, []);

  const toggleMute = useCallback(() => {
    if (!atmosphereRef.current) return;

    const newMuted = atmosphereRef.current.toggleMute();
    setIsMuted(newMuted);
  }, []);

  const setVolume = useCallback((newVolume: number) => {
    if (!atmosphereRef.current) return;

    atmosphereRef.current.setVolume(newVolume);
    setVolumeState(newVolume);
  }, []);

  const updateFromEpoch = useCallback((newEpoch: EpochState) => {
    if (!atmosphereRef.current) return;

    atmosphereRef.current.updateFromEpoch(newEpoch);
    setParams(deriveAtmosphereParams(newEpoch));
  }, []);

  return {
    start,
    stop,
    toggleMute,
    setVolume,
    updateFromEpoch,
    isPlaying,
    isMuted,
    volume,
    params,
    isReady,
    analyser,
  };
}

export default useEpochAtmosphere;
