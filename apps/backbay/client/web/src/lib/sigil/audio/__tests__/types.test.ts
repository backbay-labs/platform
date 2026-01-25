import { describe, it, expect } from 'vitest';
import {
  SYMMETRY_INTERVALS,
  ELEMENT_TIMBRES,
  ELEMENT_LFO_MODULATION,
  SYMMETRY_STABILITY,
  STYLE_AUDIO_PROFILES,
  RARITY_AUDIO_CONFIG,
  type SeedAudioParams,
  type SigilAudioState,
  type RarityTier,
} from '../types';
import type { RarityTier as BaseRarityTier } from '../../types';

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

  describe('ELEMENT_LFO_MODULATION', () => {
    it('should define rate multipliers for all elements', () => {
      expect(ELEMENT_LFO_MODULATION.flame.rateMultiplier).toBe(2.0);
      expect(ELEMENT_LFO_MODULATION.void.rateMultiplier).toBe(0.5);
      expect(ELEMENT_LFO_MODULATION.spiral.rateMultiplier).toBeCloseTo(1.618); // golden ratio
    });

    it('should have character description for all elements', () => {
      const elements = ['eye', 'spiral', 'star', 'void', 'flame', 'crown'] as const;
      elements.forEach(el => {
        expect(ELEMENT_LFO_MODULATION[el].character).toBeDefined();
        expect(typeof ELEMENT_LFO_MODULATION[el].character).toBe('string');
      });
    });

    it('should define depth multipliers', () => {
      expect(ELEMENT_LFO_MODULATION.void.depthMultiplier).toBe(1.5);
      expect(ELEMENT_LFO_MODULATION.eye.depthMultiplier).toBe(0.8);
    });
  });

  describe('SYMMETRY_STABILITY', () => {
    it('should have decreasing detune with higher symmetry', () => {
      expect(SYMMETRY_STABILITY.none.detuneRange).toBeGreaterThan(
        SYMMETRY_STABILITY.perfect.detuneRange
      );
      expect(SYMMETRY_STABILITY.bilateral.detuneRange).toBeGreaterThan(
        SYMMETRY_STABILITY.radial8.detuneRange
      );
    });

    it('should have decreasing drift with higher symmetry', () => {
      expect(SYMMETRY_STABILITY.none.driftAmount).toBe(1.0);
      expect(SYMMETRY_STABILITY.perfect.driftAmount).toBe(0);
    });

    it('should have decreasing pan spread with higher symmetry', () => {
      expect(SYMMETRY_STABILITY.none.panSpread).toBeGreaterThan(
        SYMMETRY_STABILITY.perfect.panSpread
      );
    });

    it('should define all symmetry types', () => {
      const symmetryTypes = ['none', 'bilateral', 'radial4', 'radial6', 'radial8', 'perfect'] as const;
      symmetryTypes.forEach(sym => {
        expect(SYMMETRY_STABILITY[sym]).toBeDefined();
        expect(SYMMETRY_STABILITY[sym].detuneRange).toBeGreaterThanOrEqual(0);
        expect(SYMMETRY_STABILITY[sym].driftAmount).toBeGreaterThanOrEqual(0);
        expect(SYMMETRY_STABILITY[sym].driftAmount).toBeLessThanOrEqual(1);
      });
    });
  });

  describe('STYLE_AUDIO_PROFILES', () => {
    it('should have profiles for all 8 styles', () => {
      const expectedStyles = [
        'gothic', 'circuit', 'runic', 'organic',
        'crystalline', 'abyssal', 'celestial', 'spectral'
      ] as const;

      expectedStyles.forEach(style => {
        expect(STYLE_AUDIO_PROFILES[style]).toBeDefined();
        expect(STYLE_AUDIO_PROFILES[style].baseFrequency).toBeGreaterThan(0);
        expect(STYLE_AUDIO_PROFILES[style].envelope).toBeDefined();
        expect(STYLE_AUDIO_PROFILES[style].reverb).toBeDefined();
      });
    });

    it('should have distinct frequency ranges', () => {
      expect(STYLE_AUDIO_PROFILES.crystalline.baseFrequency).toBe(440);
      expect(STYLE_AUDIO_PROFILES.abyssal.baseFrequency).toBe(32);
      expect(STYLE_AUDIO_PROFILES.celestial.baseFrequency).toBe(330);
      expect(STYLE_AUDIO_PROFILES.spectral.baseFrequency).toBe(165);
    });

    it('should have envelope with ADSR params for all styles', () => {
      const styles = [
        'gothic', 'circuit', 'runic', 'organic',
        'crystalline', 'abyssal', 'celestial', 'spectral'
      ] as const;
      styles.forEach(style => {
        const envelope = STYLE_AUDIO_PROFILES[style].envelope;
        expect(envelope.attack).toBeGreaterThanOrEqual(0);
        expect(envelope.decay).toBeGreaterThan(0);
        expect(envelope.sustain).toBeGreaterThanOrEqual(0);
        expect(envelope.sustain).toBeLessThanOrEqual(1);
        expect(envelope.release).toBeGreaterThan(0);
      });
    });

    it('should have reverb config for all styles', () => {
      const styles = [
        'gothic', 'circuit', 'runic', 'organic',
        'crystalline', 'abyssal', 'celestial', 'spectral'
      ] as const;
      styles.forEach(style => {
        const reverb = STYLE_AUDIO_PROFILES[style].reverb;
        expect(reverb.wet).toBeGreaterThanOrEqual(0);
        expect(reverb.wet).toBeLessThanOrEqual(1);
        expect(reverb.decay).toBeGreaterThan(0);
        expect(reverb.damping).toBeGreaterThanOrEqual(0);
        expect(reverb.damping).toBeLessThanOrEqual(1);
      });
    });

    it('should have LFO ranges and space types', () => {
      const styles = [
        'gothic', 'circuit', 'runic', 'organic',
        'crystalline', 'abyssal', 'celestial', 'spectral'
      ] as const;
      styles.forEach(style => {
        expect(STYLE_AUDIO_PROFILES[style].lfoRange.min).toBeGreaterThan(0);
        expect(STYLE_AUDIO_PROFILES[style].lfoRange.max).toBeGreaterThan(
          STYLE_AUDIO_PROFILES[style].lfoRange.min
        );
        expect(STYLE_AUDIO_PROFILES[style].spaceType).toBeDefined();
        expect(STYLE_AUDIO_PROFILES[style].oscillatorType).toBeDefined();
      });
    });
  });

  describe('RARITY_AUDIO_CONFIG', () => {
    it('should define progressive layer unlocks', () => {
      expect(RARITY_AUDIO_CONFIG.common.layers).toEqual(['seed_drone']);
      expect(RARITY_AUDIO_CONFIG.uncommon.layers).toContain('trait_texture');
      expect(RARITY_AUDIO_CONFIG.rare.layers).toContain('shimmer');
      expect(RARITY_AUDIO_CONFIG.legendary.layers).toContain('lfo_movement');
      expect(RARITY_AUDIO_CONFIG.mythic.layers).toContain('epoch_atmosphere');
    });

    it('should have increasing stereo width', () => {
      expect(RARITY_AUDIO_CONFIG.common.stereoWidth).toBe(0);
      expect(RARITY_AUDIO_CONFIG.mythic.stereoWidth).toBe(1.0);
    });

    it('should have increasing reverb wet', () => {
      expect(RARITY_AUDIO_CONFIG.common.reverbWet.early).toBe(0);
      expect(RARITY_AUDIO_CONFIG.common.reverbWet.tail).toBe(0);
      expect(RARITY_AUDIO_CONFIG.mythic.reverbWet.early).toBeGreaterThan(0);
      expect(RARITY_AUDIO_CONFIG.mythic.reverbWet.tail).toBeGreaterThan(0.3);
    });

    it('should have progressive harmonic counts', () => {
      const rarities: BaseRarityTier[] = ['common', 'uncommon', 'rare', 'legendary', 'mythic'];
      for (let i = 1; i < rarities.length; i++) {
        const prev = RARITY_AUDIO_CONFIG[rarities[i - 1]];
        const curr = RARITY_AUDIO_CONFIG[rarities[i]];
        expect(curr.harmonicCount.max).toBeGreaterThanOrEqual(prev.harmonicCount.max);
      }
    });

    it('should only enable LFO for legendary and mythic', () => {
      expect(RARITY_AUDIO_CONFIG.common.lfoDepth).toBe(0);
      expect(RARITY_AUDIO_CONFIG.uncommon.lfoDepth).toBe(0);
      expect(RARITY_AUDIO_CONFIG.rare.lfoDepth).toBe(0);
      expect(RARITY_AUDIO_CONFIG.legendary.lfoDepth).toBeGreaterThan(0);
      expect(RARITY_AUDIO_CONFIG.mythic.lfoDepth).toBeGreaterThan(0);
    });

    it('should only enable shimmer for rare and above', () => {
      expect(RARITY_AUDIO_CONFIG.common.shimmerAmount).toBe(0);
      expect(RARITY_AUDIO_CONFIG.uncommon.shimmerAmount).toBe(0);
      expect(RARITY_AUDIO_CONFIG.rare.shimmerAmount).toBeGreaterThan(0);
      expect(RARITY_AUDIO_CONFIG.legendary.shimmerAmount).toBeGreaterThan(0);
      expect(RARITY_AUDIO_CONFIG.mythic.shimmerAmount).toBeGreaterThan(0);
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
