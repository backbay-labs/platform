import { describe, it, expect } from 'vitest';
import {
  SYMMETRY_INTERVALS,
  ELEMENT_TIMBRES,
  STYLE_AUDIO_PROFILES,
  type SeedAudioParams,
  type SigilAudioState,
} from '../types';

describe('Audio Type Definitions', () => {
  describe('SYMMETRY_INTERVALS', () => {
    it('should map all symmetry types to frequency ratios', () => {
      expect(SYMMETRY_INTERVALS.none).toBe(1.0);
      expect(SYMMETRY_INTERVALS.bilateral).toBeCloseTo(1.25, 2);
      expect(SYMMETRY_INTERVALS.radial4).toBeCloseTo(1.33, 2);
      expect(SYMMETRY_INTERVALS.radial6).toBeCloseTo(1.41, 2);
      expect(SYMMETRY_INTERVALS.radial8).toBeCloseTo(1.5, 2);
      expect(SYMMETRY_INTERVALS.perfect).toBeCloseTo(1.5, 2);
    });

    it('should contain all symmetry types from sigil types', () => {
      const expectedKeys = ['none', 'bilateral', 'radial4', 'radial6', 'radial8', 'perfect'];
      expectedKeys.forEach(key => {
        expect(SYMMETRY_INTERVALS).toHaveProperty(key);
      });
    });
  });

  describe('ELEMENT_TIMBRES', () => {
    it('should map all elements to waveform configs', () => {
      const elements = ['eye', 'spiral', 'star', 'void', 'flame', 'crown'] as const;
      elements.forEach(el => {
        expect(ELEMENT_TIMBRES[el].waveform).toBeDefined();
        expect(ELEMENT_TIMBRES[el].filterFreq).toBeGreaterThan(0);
        expect(ELEMENT_TIMBRES[el].resonance).toBeGreaterThan(0);
      });
    });

    it('should use valid oscillator waveform types', () => {
      const validWaveforms = ['sine', 'triangle', 'sawtooth', 'square'];
      Object.values(ELEMENT_TIMBRES).forEach(timbre => {
        expect(validWaveforms).toContain(timbre.waveform);
      });
    });
  });

  describe('STYLE_AUDIO_PROFILES', () => {
    it('should define profiles for all sigil styles', () => {
      expect(STYLE_AUDIO_PROFILES.gothic.baseOctave).toBe(1);
      expect(STYLE_AUDIO_PROFILES.circuit.baseOctave).toBe(2);
      expect(STYLE_AUDIO_PROFILES.runic.baseOctave).toBe(0);
      expect(STYLE_AUDIO_PROFILES.organic.baseOctave).toBe(1);
    });

    it('should have attack/release envelope params for all styles', () => {
      const styles = ['gothic', 'circuit', 'runic', 'organic'] as const;
      styles.forEach(style => {
        expect(STYLE_AUDIO_PROFILES[style].attack).toBeGreaterThanOrEqual(0);
        expect(STYLE_AUDIO_PROFILES[style].release).toBeGreaterThan(0);
        expect(STYLE_AUDIO_PROFILES[style].reverbMix).toBeGreaterThanOrEqual(0);
        expect(STYLE_AUDIO_PROFILES[style].reverbMix).toBeLessThanOrEqual(1);
      });
    });
  });

  describe('Type structure validation', () => {
    it('SeedAudioParams should have expected shape', () => {
      const params: SeedAudioParams = {
        baseFrequency: 220,
        harmonics: [1, 2, 3],
        envelope: { attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.3 },
        filterCutoff: 1000,
        filterResonance: 0.5,
      };
      expect(params.baseFrequency).toBe(220);
      expect(params.harmonics).toHaveLength(3);
      expect(params.envelope.attack).toBe(0.1);
    });

    it('SigilAudioState should have expected shape', () => {
      const state: SigilAudioState = {
        isPlaying: false,
        currentFrequency: 440,
        volume: 0.5,
        isMuted: false,
      };
      expect(state.isPlaying).toBe(false);
      expect(state.currentFrequency).toBe(440);
    });
  });
});
