import { describe, it, expect } from 'vitest';
import {
  seedToBaseFrequency,
  seedToAudioParams,
  createSynthChain,
} from '../seedSynth';
import type { SigilStyle, SymmetryType, SpecialElement } from '../../types';

describe('seedSynth', () => {
  describe('seedToBaseFrequency', () => {
    it('should return a frequency in the spec-compliant 30-200 Hz range', () => {
      const freq = seedToBaseFrequency('test-seed-123');
      expect(freq).toBeGreaterThanOrEqual(30);  // Spec minimum
      expect(freq).toBeLessThanOrEqual(200);    // Spec maximum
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

      // With 8 seeds and continuous frequency range, we should get varied frequencies
      expect(uniqueFreqs.size).toBeGreaterThan(1);
    });

    it('should ignore octave offset (deprecated) and stay in 30-200 Hz range', () => {
      // octaveOffset is deprecated but kept for API compatibility
      const baseFreq = seedToBaseFrequency('test', 0);
      const withOffset = seedToBaseFrequency('test', 2);
      // Both should be identical (octave offset is ignored)
      expect(withOffset).toBe(baseFreq);
      // Both should be in spec range
      expect(baseFreq).toBeGreaterThanOrEqual(30);
      expect(baseFreq).toBeLessThanOrEqual(200);
    });

    it('should cover the full 30-200 Hz range across different seeds', () => {
      // Test with many valid hex seeds to verify range coverage
      // seedToNumber uses first 8 hex chars, so we vary those
      const hexChars = '0123456789abcdef';
      const seeds = Array.from({ length: 50 }, (_, i) => {
        // Create seeds with varied first 8 characters
        const h1 = hexChars[i % 16];
        const h2 = hexChars[(i * 3) % 16];
        const h3 = hexChars[(i * 7) % 16];
        const h4 = hexChars[(i * 11) % 16];
        return `${h1}${h2}${h3}${h4}123456789abcdef`;
      });
      const frequencies = seeds.map(s => seedToBaseFrequency(s));

      const minFreq = Math.min(...frequencies);
      const maxFreq = Math.max(...frequencies);

      // Verify all are in range
      frequencies.forEach(f => {
        expect(f).toBeGreaterThanOrEqual(30);
        expect(f).toBeLessThanOrEqual(200);
      });

      // Verify we get reasonable spread (not all clustered in one spot)
      const range = maxFreq - minFreq;
      expect(range).toBeGreaterThan(20);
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
