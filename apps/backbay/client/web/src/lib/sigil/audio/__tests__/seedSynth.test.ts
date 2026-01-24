import { describe, it, expect } from 'vitest';
import {
  seedToBaseFrequency,
  seedToAudioParams,
  createSynthChain,
} from '../seedSynth';
import type { SigilStyle, SymmetryType, SpecialElement } from '../../types';

describe('seedSynth', () => {
  describe('seedToBaseFrequency', () => {
    it('should return a frequency in the audible range', () => {
      const freq = seedToBaseFrequency('test-seed-123');
      expect(freq).toBeGreaterThanOrEqual(55);  // A1
      expect(freq).toBeLessThanOrEqual(880);    // A5
    });

    it('should produce deterministic output for same seed', () => {
      const seed = 'reproducible-seed';
      const freq1 = seedToBaseFrequency(seed);
      const freq2 = seedToBaseFrequency(seed);
      expect(freq1).toBe(freq2);
    });

    it('should produce varied frequencies across multiple seeds', () => {
      // Generate multiple seeds and check we get variety (not all the same)
      const seeds = ['aaa', 'bbb', 'ccc', 'ddd', 'eee', 'fff', 'ggg', 'hhh'];
      const frequencies = seeds.map(s => seedToBaseFrequency(s));
      const uniqueFreqs = new Set(frequencies);

      // With 8 seeds and 12 possible notes, we should get at least 2 different frequencies
      expect(uniqueFreqs.size).toBeGreaterThan(1);
    });

    it('should respect octave offset', () => {
      const baseFreq = seedToBaseFrequency('test', 0);
      const octaveUp = seedToBaseFrequency('test', 1);
      expect(octaveUp).toBeCloseTo(baseFreq * 2, 1);
    });
  });

  describe('seedToAudioParams', () => {
    const baseSeed = 'sigil-seed-abc';
    const style: SigilStyle = 'gothic';
    const symmetry: SymmetryType = 'radial4';

    it('should return valid audio parameters', () => {
      const params = seedToAudioParams(baseSeed, style, symmetry);

      expect(params.baseFrequency).toBeGreaterThan(0);
      expect(params.harmonics.length).toBeGreaterThan(0);
      expect(params.envelope.attack).toBeGreaterThanOrEqual(0);
      expect(params.envelope.decay).toBeGreaterThan(0);
      expect(params.envelope.sustain).toBeGreaterThanOrEqual(0);
      expect(params.envelope.sustain).toBeLessThanOrEqual(1);
      expect(params.envelope.release).toBeGreaterThan(0);
    });

    it('should incorporate style profile into envelope', () => {
      const gothicParams = seedToAudioParams(baseSeed, 'gothic', symmetry);
      const circuitParams = seedToAudioParams(baseSeed, 'circuit', symmetry);

      // Gothic has longer attack/release than circuit
      expect(gothicParams.envelope.attack).toBeGreaterThan(circuitParams.envelope.attack);
      expect(gothicParams.envelope.release).toBeGreaterThan(circuitParams.envelope.release);
    });

    it('should incorporate symmetry into harmonics', () => {
      const noSymmetry = seedToAudioParams(baseSeed, style, 'none');
      const perfectSymmetry = seedToAudioParams(baseSeed, style, 'perfect');

      // Perfect symmetry adds harmonic richness
      expect(perfectSymmetry.harmonics.length).toBeGreaterThanOrEqual(noSymmetry.harmonics.length);
    });

    it('should apply special element timbre when provided', () => {
      const withoutElement = seedToAudioParams(baseSeed, style, symmetry);
      const withElement = seedToAudioParams(baseSeed, style, symmetry, 'eye');

      // Element affects filter cutoff
      expect(withElement.filterCutoff).not.toBe(withoutElement.filterCutoff);
    });
  });

  describe('createSynthChain', () => {
    it('should return a synth configuration object', () => {
      const params = seedToAudioParams('test', 'gothic', 'bilateral');
      const chain = createSynthChain(params);

      expect(chain).toHaveProperty('oscillator');
      expect(chain).toHaveProperty('filter');
      expect(chain).toHaveProperty('envelope');
      expect(chain).toHaveProperty('gain');
    });

    it('should configure oscillator based on params', () => {
      const params = seedToAudioParams('test', 'circuit', 'radial8');
      const chain = createSynthChain(params);

      expect(chain.oscillator.type).toBeDefined();
      expect(chain.oscillator.frequency).toBe(params.baseFrequency);
    });

    it('should configure filter based on params', () => {
      const params = seedToAudioParams('test', 'runic', 'perfect', 'void');
      const chain = createSynthChain(params);

      expect(chain.filter.frequency).toBe(params.filterCutoff);
      expect(chain.filter.Q).toBe(params.filterResonance);
    });
  });
});
