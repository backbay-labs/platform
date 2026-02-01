/**
 * Epoch Atmosphere Audio
 * Ambient audio synthesis that responds to epoch state
 */

import type { EpochState } from '../types';

/**
 * Atmosphere parameters derived from epoch
 */
export interface EpochAtmosphereParams {
  /** Base drone frequency (Hz) */
  droneFrequency: number;
  /** Secondary harmonic frequencies */
  harmonics: number[];
  /** Low-pass filter cutoff (Hz) */
  filterCutoff: number;
  /** Filter resonance (Q) */
  filterResonance: number;
  /** Reverb mix (0-1) */
  reverbMix: number;
  /** Reverb decay time (seconds) */
  reverbDecay: number;
  /** Overall amplitude (0-1) */
  amplitude: number;
  /** LFO rate for modulation (Hz) */
  lfoRate: number;
  /** LFO depth (0-1) */
  lfoDepth: number;
  /** Stereo width (0-1) */
  stereoWidth: number;
}

/**
 * Derive atmosphere parameters from epoch state
 */
export function deriveAtmosphereParams(epoch: EpochState): EpochAtmosphereParams {
  const { mood, signals } = epoch;

  // Base drone frequency from tempo (lower tempo = lower drone)
  // Range: 40-120 BPM maps to ~30-60 Hz
  const droneFrequency = 30 + (mood.tempo_bpm - 40) * 0.375;

  // Harmonics based on style weights
  const { gothic, circuit, runic, organic } = epoch.geometry_bias.style_weights;
  const harmonics = [
    droneFrequency * 2, // Octave
    droneFrequency * (gothic > 0.3 ? 1.5 : 1.498), // Fifth (slightly detuned for gothic)
    droneFrequency * (circuit > 0.3 ? 3 : 2.99), // Higher harmonics for circuit
    droneFrequency * (organic > 0.3 ? 4.04 : 4), // Slight detune for organic warmth
  ];

  // Filter cutoff from light_dark (darker = more filtered)
  const filterCutoff = 200 + mood.light_dark * 2000;

  // Filter resonance from energy (higher energy = more resonance)
  const filterResonance = 0.5 + mood.energy * 4;

  // Reverb from lunar phase (full moon = more reverb/mystical)
  const fullMoonProximity = 1 - Math.abs(signals.lunar_phase - 0.5) * 2;
  const reverbMix = 0.3 + fullMoonProximity * 0.4;
  const reverbDecay = 2 + fullMoonProximity * 6;

  // Amplitude inversely related to energy (calmer = more prominent atmosphere)
  const amplitude = 0.15 + (1 - mood.energy) * 0.15;

  // LFO rate from tempo
  const lfoRate = mood.tempo_bpm / 120; // Normalized to 0.33-1 Hz

  // LFO depth from curves (more curves = more organic modulation)
  const lfoDepth = 0.1 + epoch.geometry_bias.curves_vs_angles * 0.3;

  // Stereo width from runic weight (runic = wider, more spatial)
  const stereoWidth = 0.5 + runic * 0.4;

  return {
    droneFrequency,
    harmonics,
    filterCutoff,
    filterResonance,
    reverbMix,
    reverbDecay,
    amplitude,
    lfoRate,
    lfoDepth,
    stereoWidth,
  };
}

/**
 * Epoch Atmosphere Audio Engine
 * Uses Web Audio API to create generative ambient soundscape
 */
export class EpochAtmosphere {
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private droneOscillators: OscillatorNode[] = [];
  private harmonicOscillators: OscillatorNode[] = [];
  private filter: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private wetGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private stereoPanner: StereoPannerNode | null = null;

  private currentParams: EpochAtmosphereParams | null = null;
  private isPlaying = false;
  private isMuted = false;
  private volume = 1;

  private crossfadeTime = 2; // seconds

  /**
   * Initialize audio context and nodes
   */
  async initialize(): Promise<void> {
    if (this.audioContext) return;

    this.audioContext = new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();

    // Create master gain
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = 0;

    // Create analyser for visualizations
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.7;

    // Chain: masterGain -> analyser -> destination
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.audioContext.destination);

    // Create filter
    this.filter = this.audioContext.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.connect(this.masterGain);

    // Create reverb
    await this.createReverb();

    // Create LFO for modulation
    this.lfo = this.audioContext.createOscillator();
    this.lfo.type = 'sine';
    this.lfoGain = this.audioContext.createGain();
    this.lfo.connect(this.lfoGain);
    this.lfo.start();

    // Create stereo panner
    this.stereoPanner = this.audioContext.createStereoPanner();
    this.stereoPanner.connect(this.filter);
  }

  /**
   * Create impulse response for reverb
   */
  private async createReverb(): Promise<void> {
    if (!this.audioContext) return;

    this.convolver = this.audioContext.createConvolver();
    this.wetGain = this.audioContext.createGain();
    this.dryGain = this.audioContext.createGain();

    // Generate impulse response
    const impulse = this.generateImpulseResponse(4, 2);
    this.convolver.buffer = impulse;

    this.convolver.connect(this.wetGain);
    this.wetGain.connect(this.masterGain);
    this.dryGain.connect(this.masterGain);
  }

  /**
   * Generate impulse response for convolution reverb
   */
  private generateImpulseResponse(duration: number, decay: number): AudioBuffer {
    if (!this.audioContext) throw new Error('Audio context not initialized');

    const sampleRate = this.audioContext.sampleRate;
    const length = sampleRate * duration;
    const impulse = this.audioContext.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        // Exponential decay with noise
        channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }

    return impulse;
  }

  /**
   * Create and start drone oscillators
   */
  private createDroneOscillators(params: EpochAtmosphereParams): void {
    if (!this.audioContext || !this.stereoPanner) return;

    // Stop existing oscillators
    this.stopOscillators();

    // Create main drone
    const drone = this.audioContext.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = params.droneFrequency;
    drone.connect(this.stereoPanner);
    drone.start();
    this.droneOscillators.push(drone);

    // Create sub drone (octave below)
    const subDrone = this.audioContext.createOscillator();
    subDrone.type = 'triangle';
    subDrone.frequency.value = params.droneFrequency / 2;
    const subGain = this.audioContext.createGain();
    subGain.gain.value = 0.5;
    subDrone.connect(subGain);
    subGain.connect(this.stereoPanner);
    subDrone.start();
    this.droneOscillators.push(subDrone);

    // Create harmonics with varying gains
    params.harmonics.forEach((freq, i) => {
      const osc = this.audioContext!.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;

      const gain = this.audioContext!.createGain();
      gain.gain.value = 0.15 / (i + 1); // Decreasing gain for higher harmonics

      osc.connect(gain);
      gain.connect(this.stereoPanner!);
      osc.start();

      this.harmonicOscillators.push(osc);
    });

    // Connect LFO to filter frequency
    if (this.lfoGain && this.filter) {
      this.lfoGain.gain.value = params.filterCutoff * params.lfoDepth;
      this.lfoGain.connect(this.filter.frequency);
    }
  }

  /**
   * Stop all oscillators
   */
  private stopOscillators(): void {
    [...this.droneOscillators, ...this.harmonicOscillators].forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Oscillator may already be stopped
      }
    });
    this.droneOscillators = [];
    this.harmonicOscillators = [];
  }

  /**
   * Apply atmosphere parameters with smooth transition
   */
  applyParams(params: EpochAtmosphereParams): void {
    if (!this.audioContext || !this.filter || !this.masterGain) {
      this.currentParams = params;
      return;
    }

    const now = this.audioContext.currentTime;

    // Update filter
    this.filter.frequency.linearRampToValueAtTime(params.filterCutoff, now + this.crossfadeTime);
    this.filter.Q.linearRampToValueAtTime(params.filterResonance, now + this.crossfadeTime);

    // Update reverb mix
    if (this.wetGain && this.dryGain) {
      this.wetGain.gain.linearRampToValueAtTime(params.reverbMix, now + this.crossfadeTime);
      this.dryGain.gain.linearRampToValueAtTime(1 - params.reverbMix, now + this.crossfadeTime);
    }

    // Update LFO
    if (this.lfo && this.lfoGain) {
      this.lfo.frequency.linearRampToValueAtTime(params.lfoRate, now + this.crossfadeTime);
      this.lfoGain.gain.linearRampToValueAtTime(
        params.filterCutoff * params.lfoDepth,
        now + this.crossfadeTime
      );
    }

    // Update stereo width
    if (this.stereoPanner) {
      // Create subtle stereo movement
      const pan = (Math.sin(now * params.lfoRate * 0.5) * params.stereoWidth * 0.3);
      this.stereoPanner.pan.linearRampToValueAtTime(pan, now + 0.1);
    }

    // Update master volume
    const targetGain = this.isMuted ? 0 : params.amplitude * this.volume;
    this.masterGain.gain.linearRampToValueAtTime(targetGain, now + this.crossfadeTime);

    // Update oscillators if frequencies changed significantly
    if (
      !this.currentParams ||
      Math.abs(this.currentParams.droneFrequency - params.droneFrequency) > 1
    ) {
      // Create new oscillators and crossfade
      this.createDroneOscillators(params);
    } else {
      // Update existing oscillator frequencies
      this.droneOscillators.forEach((osc, i) => {
        const targetFreq = i === 0 ? params.droneFrequency : params.droneFrequency / 2;
        osc.frequency.linearRampToValueAtTime(targetFreq, now + this.crossfadeTime);
      });

      this.harmonicOscillators.forEach((osc, i) => {
        osc.frequency.linearRampToValueAtTime(params.harmonics[i], now + this.crossfadeTime);
      });
    }

    this.currentParams = params;
  }

  /**
   * Start the atmosphere audio
   */
  async start(): Promise<void> {
    if (this.isPlaying) return;

    await this.initialize();

    if (this.audioContext?.state === 'suspended') {
      await this.audioContext.resume();
    }

    if (this.currentParams) {
      this.createDroneOscillators(this.currentParams);
      this.applyParams(this.currentParams);
    }

    // Fade in
    if (this.masterGain && this.audioContext && this.currentParams) {
      const now = this.audioContext.currentTime;
      this.masterGain.gain.setValueAtTime(0, now);
      this.masterGain.gain.linearRampToValueAtTime(
        this.isMuted ? 0 : this.currentParams.amplitude * this.volume,
        now + this.crossfadeTime
      );
    }

    this.isPlaying = true;
  }

  /**
   * Stop the atmosphere audio
   */
  stop(): void {
    if (!this.isPlaying || !this.audioContext || !this.masterGain) return;

    const now = this.audioContext.currentTime;

    // Fade out
    this.masterGain.gain.linearRampToValueAtTime(0, now + this.crossfadeTime);

    // Stop oscillators after fade out
    setTimeout(() => {
      this.stopOscillators();
      this.isPlaying = false;
    }, this.crossfadeTime * 1000);
  }

  /**
   * Toggle mute
   */
  toggleMute(): boolean {
    return this.setMuted(!this.isMuted);
  }

  /**
   * Set mute state directly
   */
  setMuted(muted: boolean): boolean {
    this.isMuted = muted;

    if (this.masterGain && this.audioContext && this.currentParams) {
      const now = this.audioContext.currentTime;
      const targetGain = this.isMuted ? 0 : this.currentParams.amplitude * this.volume;
      this.masterGain.gain.linearRampToValueAtTime(targetGain, now + 0.5);
    }

    return this.isMuted;
  }

  /**
   * Set volume (0-1)
   */
  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));

    if (this.masterGain && this.audioContext && this.currentParams && !this.isMuted) {
      const now = this.audioContext.currentTime;
      this.masterGain.gain.linearRampToValueAtTime(
        this.currentParams.amplitude * this.volume,
        now + 0.5
      );
    }
  }

  /**
   * Get current state
   */
  getState(): {
    isPlaying: boolean;
    isMuted: boolean;
    volume: number;
    params: EpochAtmosphereParams | null;
  } {
    return {
      isPlaying: this.isPlaying,
      isMuted: this.isMuted,
      volume: this.volume,
      params: this.currentParams,
    };
  }

  /**
   * Update from epoch state
   */
  updateFromEpoch(epoch: EpochState): void {
    const params = deriveAtmosphereParams(epoch);
    this.applyParams(params);
  }

  /**
   * Get the analyser node for audio visualizations
   */
  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  /**
   * Cleanup and release resources
   */
  dispose(): void {
    this.stop();
    this.stopOscillators();

    if (this.lfo) {
      this.lfo.stop();
      this.lfo.disconnect();
    }

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    this.masterGain = null;
    this.analyser = null;
    this.filter = null;
    this.convolver = null;
    this.wetGain = null;
    this.dryGain = null;
    this.lfoGain = null;
    this.stereoPanner = null;
    this.currentParams = null;
  }
}

// Singleton instance
let globalAtmosphere: EpochAtmosphere | null = null;

export function getGlobalAtmosphere(): EpochAtmosphere {
  if (!globalAtmosphere) {
    globalAtmosphere = new EpochAtmosphere();
  }
  return globalAtmosphere;
}

export function disposeGlobalAtmosphere(): void {
  if (globalAtmosphere) {
    globalAtmosphere.dispose();
    globalAtmosphere = null;
  }
}
