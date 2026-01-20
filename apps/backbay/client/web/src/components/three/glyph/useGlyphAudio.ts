// apps/backbay/client/web/src/components/three/glyph/useGlyphAudio.ts

/**
 * Glyph Audio System
 *
 * Maps AVO (Arousal, Valence, Openness) dimensions to ambient audio feedback.
 * Creates a subtle "hum" that responds to the Glyph's emotional state.
 *
 * Audio Mapping:
 * | Dimension | Audio Property         | Range                                   |
 * |-----------|------------------------|-----------------------------------------|
 * | Arousal   | Volume                 | 0.1 - 0.5 (louder when more active)     |
 * | Arousal   | Pitch modulation rate  | 0.5 - 2.0 Hz (faster wobble when energetic) |
 * | Valence   | Base frequency         | 180 Hz (distressed) - 320 Hz (happy)    |
 * | Valence   | Harmonic richness      | More harmonics when positive            |
 * | Openness  | Stereo width           | Mono (receptive) to wide stereo (expressive) |
 *
 * Browser Policy: Audio must be initialized on user interaction (click).
 */

import { useEffect, useRef, useCallback } from 'react';
import type { AVO } from '@backbay/bb-ui';

export interface UseGlyphAudioOptions {
  /** Enable/disable audio output */
  enabled?: boolean;
  /** Master volume multiplier (0-1) */
  masterVolume?: number;
  /** Crossfade time for parameter changes (seconds) */
  smoothingTime?: number;
}

export interface UseGlyphAudioResult {
  /** Initialize audio context on user interaction (required by browsers) */
  initAudio: () => void;
  /** Stop and clean up audio */
  stopAudio: () => void;
  /** Whether audio is currently active */
  isAudioActive: boolean;
}

/**
 * Hook to generate ambient audio feedback based on AVO emotional dimensions.
 *
 * @param dimensions - Current AVO emotional dimensions
 * @param options - Configuration options
 * @returns Audio control functions
 */
export function useGlyphAudio(
  dimensions: AVO,
  options: UseGlyphAudioOptions = {}
): UseGlyphAudioResult {
  const { enabled = true, masterVolume = 0.2, smoothingTime = 0.1 } = options;

  // Audio context and node refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const isActiveRef = useRef(false);

  // Main oscillator (base hum)
  const oscillatorRef = useRef<OscillatorNode | null>(null);

  // Second oscillator for harmonic richness (octave above, quieter)
  const harmonicOscRef = useRef<OscillatorNode | null>(null);
  const harmonicGainRef = useRef<GainNode | null>(null);

  // Third oscillator for sub-bass warmth (octave below)
  const subOscRef = useRef<OscillatorNode | null>(null);
  const subGainRef = useRef<GainNode | null>(null);

  // LFO for pitch modulation (vibrato)
  const lfoRef = useRef<OscillatorNode | null>(null);
  const lfoGainRef = useRef<GainNode | null>(null);

  // Main output gain
  const mainGainRef = useRef<GainNode | null>(null);

  // Stereo panner for openness-based width
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const panLfoRef = useRef<OscillatorNode | null>(null);
  const panLfoGainRef = useRef<GainNode | null>(null);

  /**
   * Initialize the Web Audio graph.
   * Must be called in response to user gesture (browser policy).
   */
  const initAudio = useCallback(() => {
    if (audioContextRef.current || !enabled) return;

    try {
      const ctx = new AudioContext();
      audioContextRef.current = ctx;

      // ─────────────────────────────────────────────────────────────────
      // Main oscillator (sine wave base hum)
      // ─────────────────────────────────────────────────────────────────
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 250; // Will be modulated by valence

      // ─────────────────────────────────────────────────────────────────
      // Harmonic oscillator (one octave up, for brightness)
      // ─────────────────────────────────────────────────────────────────
      const harmonicOsc = ctx.createOscillator();
      harmonicOsc.type = 'sine';
      harmonicOsc.frequency.value = 500;

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.value = 0; // Controlled by valence

      // ─────────────────────────────────────────────────────────────────
      // Sub oscillator (one octave down, for warmth)
      // ─────────────────────────────────────────────────────────────────
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 125;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.15; // Subtle sub presence

      // ─────────────────────────────────────────────────────────────────
      // LFO for pitch vibrato (modulates main oscillator frequency)
      // ─────────────────────────────────────────────────────────────────
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 1; // Will be modulated by arousal

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 5; // Pitch deviation in Hz

      // ─────────────────────────────────────────────────────────────────
      // Stereo panner with LFO for spatial width (openness)
      // ─────────────────────────────────────────────────────────────────
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;

      const panLfo = ctx.createOscillator();
      panLfo.type = 'sine';
      panLfo.frequency.value = 0.1; // Slow pan movement

      const panLfoGain = ctx.createGain();
      panLfoGain.gain.value = 0; // Will be modulated by openness

      // ─────────────────────────────────────────────────────────────────
      // Main output gain
      // ─────────────────────────────────────────────────────────────────
      const mainGain = ctx.createGain();
      mainGain.gain.value = 0; // Start silent, ramp up smoothly

      // ─────────────────────────────────────────────────────────────────
      // Connect the audio graph
      // ─────────────────────────────────────────────────────────────────

      // LFO -> lfoGain -> main osc frequency (vibrato)
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      // Also modulate harmonic osc (scaled 2x for octave)
      const harmonicLfoGain = ctx.createGain();
      harmonicLfoGain.gain.value = 10;
      lfo.connect(harmonicLfoGain);
      harmonicLfoGain.connect(harmonicOsc.frequency);
      // And sub osc (scaled 0.5x for octave)
      const subLfoGain = ctx.createGain();
      subLfoGain.gain.value = 2.5;
      lfo.connect(subLfoGain);
      subLfoGain.connect(subOsc.frequency);

      // Pan LFO -> panLfoGain -> panner.pan
      panLfo.connect(panLfoGain);
      panLfoGain.connect(panner.pan);

      // Mix oscillators -> mainGain -> panner -> destination
      osc.connect(mainGain);
      harmonicOsc.connect(harmonicGain);
      harmonicGain.connect(mainGain);
      subOsc.connect(subGain);
      subGain.connect(mainGain);

      mainGain.connect(panner);
      panner.connect(ctx.destination);

      // ─────────────────────────────────────────────────────────────────
      // Start all oscillators
      // ─────────────────────────────────────────────────────────────────
      osc.start();
      harmonicOsc.start();
      subOsc.start();
      lfo.start();
      panLfo.start();

      // Store refs
      oscillatorRef.current = osc;
      harmonicOscRef.current = harmonicOsc;
      harmonicGainRef.current = harmonicGain;
      subOscRef.current = subOsc;
      subGainRef.current = subGain;
      lfoRef.current = lfo;
      lfoGainRef.current = lfoGain;
      mainGainRef.current = mainGain;
      pannerRef.current = panner;
      panLfoRef.current = panLfo;
      panLfoGainRef.current = panLfoGain;

      isActiveRef.current = true;

      // Fade in smoothly
      const now = ctx.currentTime;
      mainGain.gain.setTargetAtTime(0.1 * masterVolume, now, 0.3);
    } catch (error) {
      console.warn('[useGlyphAudio] Failed to initialize audio:', error);
    }
  }, [enabled, masterVolume]);

  /**
   * Stop and clean up audio resources.
   */
  const stopAudio = useCallback(() => {
    const ctx = audioContextRef.current;
    if (!ctx) return;

    try {
      // Fade out smoothly before stopping
      const now = ctx.currentTime;
      mainGainRef.current?.gain.setTargetAtTime(0, now, 0.2);

      // Stop and clean up after fade
      setTimeout(() => {
        oscillatorRef.current?.stop();
        harmonicOscRef.current?.stop();
        subOscRef.current?.stop();
        lfoRef.current?.stop();
        panLfoRef.current?.stop();
        ctx.close();

        audioContextRef.current = null;
        oscillatorRef.current = null;
        harmonicOscRef.current = null;
        harmonicGainRef.current = null;
        subOscRef.current = null;
        subGainRef.current = null;
        lfoRef.current = null;
        lfoGainRef.current = null;
        mainGainRef.current = null;
        pannerRef.current = null;
        panLfoRef.current = null;
        panLfoGainRef.current = null;
        isActiveRef.current = false;
      }, 300);
    } catch (error) {
      console.warn('[useGlyphAudio] Error stopping audio:', error);
    }
  }, []);

  /**
   * Update audio parameters based on AVO dimensions.
   */
  useEffect(() => {
    const ctx = audioContextRef.current;
    if (!enabled || !ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const { arousal, valence, openness } = dimensions;

    // ───────────────────────────────────────────────────────────────────
    // Valence -> Base Frequency (180 Hz distressed to 320 Hz happy)
    // ───────────────────────────────────────────────────────────────────
    const baseFreq = 180 + valence * 140;
    oscillatorRef.current?.frequency.setTargetAtTime(
      baseFreq,
      now,
      smoothingTime
    );
    // Harmonic is one octave up
    harmonicOscRef.current?.frequency.setTargetAtTime(
      baseFreq * 2,
      now,
      smoothingTime
    );
    // Sub is one octave down
    subOscRef.current?.frequency.setTargetAtTime(
      baseFreq * 0.5,
      now,
      smoothingTime
    );

    // ───────────────────────────────────────────────────────────────────
    // Valence -> Harmonic Richness (more harmonics when positive)
    // ───────────────────────────────────────────────────────────────────
    // Low valence (0.0-0.3): minimal harmonics
    // High valence (0.7-1.0): richer harmonics
    const harmonicLevel = Math.max(0, (valence - 0.3) * 0.3) * masterVolume;
    harmonicGainRef.current?.gain.setTargetAtTime(
      harmonicLevel,
      now,
      smoothingTime
    );

    // ───────────────────────────────────────────────────────────────────
    // Arousal -> Volume (0.1 - 0.5, louder when more active)
    // ───────────────────────────────────────────────────────────────────
    const volume = (0.1 + arousal * 0.4) * masterVolume;
    mainGainRef.current?.gain.setTargetAtTime(volume, now, smoothingTime);

    // ───────────────────────────────────────────────────────────────────
    // Arousal -> LFO Rate (0.5 - 2.0 Hz, faster wobble when energetic)
    // ───────────────────────────────────────────────────────────────────
    const lfoRate = 0.5 + arousal * 1.5;
    lfoRef.current?.frequency.setTargetAtTime(lfoRate, now, smoothingTime);

    // ───────────────────────────────────────────────────────────────────
    // Arousal -> Pitch Deviation (3 - 10 Hz, more wobble when energetic)
    // ───────────────────────────────────────────────────────────────────
    const pitchDeviation = 3 + arousal * 7;
    lfoGainRef.current?.gain.setTargetAtTime(pitchDeviation, now, smoothingTime);

    // ───────────────────────────────────────────────────────────────────
    // Openness -> Stereo Width (mono when receptive, wide when expressive)
    // ───────────────────────────────────────────────────────────────────
    // Low openness (0.0-0.3): nearly mono (small pan LFO)
    // High openness (0.7-1.0): wide stereo movement
    const stereoWidth = openness * 0.5; // 0 to 0.5 pan range
    panLfoGainRef.current?.gain.setTargetAtTime(stereoWidth, now, smoothingTime);

    // Pan LFO speed also increases slightly with openness
    const panSpeed = 0.1 + openness * 0.2;
    panLfoRef.current?.frequency.setTargetAtTime(panSpeed, now, smoothingTime);
  }, [dimensions, enabled, masterVolume, smoothingTime]);

  /**
   * Handle enabled state changes.
   */
  useEffect(() => {
    if (!enabled && isActiveRef.current) {
      stopAudio();
    }
  }, [enabled, stopAudio]);

  /**
   * Cleanup on unmount.
   */
  useEffect(() => {
    return () => {
      if (isActiveRef.current) {
        // Immediate cleanup on unmount
        oscillatorRef.current?.stop();
        harmonicOscRef.current?.stop();
        subOscRef.current?.stop();
        lfoRef.current?.stop();
        panLfoRef.current?.stop();
        audioContextRef.current?.close();
      }
    };
  }, []);

  return {
    initAudio,
    stopAudio,
    isAudioActive: isActiveRef.current,
  };
}
