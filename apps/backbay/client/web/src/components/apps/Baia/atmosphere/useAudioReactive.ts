'use client';

/**
 * useAudioReactive - Hook for audio → visual sync
 *
 * Uses Web Audio API AnalyserNode to extract frequency data
 * and map it to visual parameters for particle systems.
 *
 * Features:
 * - Bass (20-250Hz), Mid (250-2000Hz), Treble (2000-20000Hz) extraction
 * - Overall energy calculation
 * - Beat detection via bass transients
 * - Throttled to 30fps for performance
 */

import { useState, useEffect, useRef, useCallback } from 'react';

export interface AudioReactiveData {
  /** Bass energy (20-250Hz), 0-1 */
  bass: number;
  /** Mid energy (250-2000Hz), 0-1 */
  mid: number;
  /** Treble energy (2000-20000Hz), 0-1 */
  treble: number;
  /** Overall energy (RMS), 0-1 */
  energy: number;
  /** Beat detected this frame */
  beat: boolean;
  /** Raw frequency data (for waveform viz) */
  frequencyData: Uint8Array | null;
  /** Is audio currently being analyzed */
  isActive: boolean;
}

export interface UseAudioReactiveOptions {
  /** FFT size (power of 2, 32-32768). Default 256 */
  fftSize?: number;
  /** Smoothing time constant (0-1). Default 0.8 */
  smoothingTimeConstant?: number;
  /** Target FPS for analysis. Default 30 */
  targetFps?: number;
  /** Beat detection threshold (0-1). Default 0.7 */
  beatThreshold?: number;
  /** Whether to auto-start analysis. Default true */
  autoStart?: boolean;
}

const DEFAULT_OPTIONS: Required<UseAudioReactiveOptions> = {
  fftSize: 256,
  smoothingTimeConstant: 0.8,
  targetFps: 30,
  beatThreshold: 0.7,
  autoStart: true,
};

/**
 * Hook for audio-reactive visual effects.
 *
 * Can connect to:
 * 1. An existing AudioNode (from atmosphere audio)
 * 2. An HTMLMediaElement (audio/video)
 * 3. The microphone (requires permission)
 */
export function useAudioReactive(
  source: AudioNode | HTMLMediaElement | 'microphone' | null = null,
  options: UseAudioReactiveOptions = {}
) {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const [data, setData] = useState<AudioReactiveData>({
    bass: 0,
    mid: 0,
    treble: 0,
    energy: 0,
    beat: false,
    frequencyData: null,
    isActive: false,
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<AudioNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const ownsContextRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const lastBassRef = useRef<number>(0);
  const frequencyDataRef = useRef<Uint8Array | null>(null);

  // Cleanup function
  const cleanup = useCallback(() => {
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    // Stop media stream tracks (releases microphone)
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Node may already be disconnected
      }
      sourceNodeRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // Node may already be disconnected
      }
      analyserRef.current = null;
    }
    // Close audio context only if we created it
    if (ownsContextRef.current && audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
      ownsContextRef.current = false;
    }
  }, []);

  // Initialize audio analysis
  const initialize = useCallback(async () => {
    if (!source) return false;

    try {
      // Get or create audio context
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        ownsContextRef.current = true;
      }

      const ctx = audioContextRef.current;

      // Resume if suspended
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      // Create analyser
      analyserRef.current = ctx.createAnalyser();
      analyserRef.current.fftSize = opts.fftSize;
      analyserRef.current.smoothingTimeConstant = opts.smoothingTimeConstant;

      // Create frequency data buffer
      frequencyDataRef.current = new Uint8Array(analyserRef.current.frequencyBinCount);

      // Connect source
      if (source === 'microphone') {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        sourceNodeRef.current = ctx.createMediaStreamSource(stream);
        sourceNodeRef.current.connect(analyserRef.current);
      } else if (source instanceof HTMLMediaElement) {
        sourceNodeRef.current = ctx.createMediaElementSource(source);
        sourceNodeRef.current.connect(analyserRef.current);
        sourceNodeRef.current.connect(ctx.destination); // Also output audio
      } else if (source instanceof AudioNode) {
        // Source is already an AudioNode, connect analyser
        source.connect(analyserRef.current);
        sourceNodeRef.current = source;
      }

      return true;
    } catch (error) {
      console.warn('[useAudioReactive] Failed to initialize:', error);
      return false;
    }
  }, [source, opts.fftSize, opts.smoothingTimeConstant]);

  // Analysis loop
  const analyze = useCallback((timestamp: number) => {
    const analyser = analyserRef.current;
    const frequencyData = frequencyDataRef.current;

    if (!analyser || !frequencyData) {
      rafIdRef.current = requestAnimationFrame(analyze);
      return;
    }

    // Throttle to target FPS
    const frameInterval = 1000 / opts.targetFps;
    if (timestamp - lastFrameTimeRef.current < frameInterval) {
      rafIdRef.current = requestAnimationFrame(analyze);
      return;
    }
    lastFrameTimeRef.current = timestamp;

    // Get frequency data
    analyser.getByteFrequencyData(frequencyData);

    // Calculate frequency ranges
    const binCount = analyser.frequencyBinCount;
    const sampleRate = audioContextRef.current?.sampleRate || 44100;
    const binWidth = sampleRate / (opts.fftSize);

    // Frequency to bin index
    const freqToBin = (freq: number) =>
      Math.min(Math.floor(freq / binWidth), binCount - 1);

    // Calculate bass (20-250Hz)
    const bassStart = freqToBin(20);
    const bassEnd = freqToBin(250);
    let bassSum = 0;
    for (let i = bassStart; i <= bassEnd; i++) {
      bassSum += frequencyData[i];
    }
    const bass = bassSum / ((bassEnd - bassStart + 1) * 255);

    // Calculate mid (250-2000Hz)
    const midStart = freqToBin(250);
    const midEnd = freqToBin(2000);
    let midSum = 0;
    for (let i = midStart; i <= midEnd; i++) {
      midSum += frequencyData[i];
    }
    const mid = midSum / ((midEnd - midStart + 1) * 255);

    // Calculate treble (2000-20000Hz)
    const trebleStart = freqToBin(2000);
    const trebleEnd = Math.min(freqToBin(20000), binCount - 1);
    let trebleSum = 0;
    for (let i = trebleStart; i <= trebleEnd; i++) {
      trebleSum += frequencyData[i];
    }
    const treble = trebleSum / ((trebleEnd - trebleStart + 1) * 255);

    // Calculate overall energy (RMS-like)
    let totalSum = 0;
    for (let i = 0; i < binCount; i++) {
      totalSum += frequencyData[i];
    }
    const energy = totalSum / (binCount * 255);

    // Beat detection: bass transient above threshold
    const bassDelta = bass - lastBassRef.current;
    const beat = bassDelta > opts.beatThreshold && bass > 0.3;
    lastBassRef.current = bass;

    setData({
      bass,
      mid,
      treble,
      energy,
      beat,
      frequencyData: new Uint8Array(frequencyData),
      isActive: true,
    });

    rafIdRef.current = requestAnimationFrame(analyze);
  }, [opts.targetFps, opts.fftSize, opts.beatThreshold]);

  // Start analysis
  const start = useCallback(async () => {
    const success = await initialize();
    if (success) {
      rafIdRef.current = requestAnimationFrame(analyze);
    }
    return success;
  }, [initialize, analyze]);

  // Stop analysis
  const stop = useCallback(() => {
    cleanup();
    setData((prev) => ({ ...prev, isActive: false }));
  }, [cleanup]);

  // Auto-start effect
  useEffect(() => {
    if (source && opts.autoStart) {
      start();
    }

    return cleanup;
  }, [source, opts.autoStart, start, cleanup]);

  return {
    ...data,
    start,
    stop,
    analyser: analyserRef.current,
  };
}

/**
 * Create a standalone audio analyser that can be connected to any audio source.
 * Useful for connecting to the EpochAtmosphere audio chain.
 */
export function createAudioAnalyser(
  audioContext: AudioContext,
  options: Pick<UseAudioReactiveOptions, 'fftSize' | 'smoothingTimeConstant'> = {}
): AnalyserNode {
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = options.fftSize ?? 256;
  analyser.smoothingTimeConstant = options.smoothingTimeConstant ?? 0.8;
  return analyser;
}

export default useAudioReactive;
