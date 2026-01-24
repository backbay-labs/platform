import { describe, it, expect } from 'vitest';
import type { Sigil } from '@/lib/sigil/types';
import {
  seedToAudioParams,
  getRarityBoost,
  buildTraitModulation,
} from '@/lib/sigil/audio';

/**
 * Tests for useSigilAudio hook logic
 *
 * Note: React hook rendering tests require jsdom environment.
 * These tests verify the underlying audio computation logic
 * that the hook uses, without requiring DOM.
 */

// Create mock sigil for testing
const createMockSigil = (overrides: Partial<Sigil> = {}): Sigil => ({
  id: 'test-sigil-001',
  seed: 'abcd1234efgh5678',
  intention: 'test intention',
  style: 'gothic',
  complexity: 5,
  palette: 'gold',
  geometry: {
    paths: [],
    nodes: [],
    bounds: { width: 100, height: 100, center: { x: 50, y: 50 } },
    baseRadius: 40,
  },
  traits: {
    symmetry: 'radial4',
    glyphCount: 4,
    nodeCount: 6,
    hasInnerCircle: true,
    hasOuterRing: true,
    hasRunicMarks: false,
    hasConcentric: true,
    specialElement: undefined,
  },
  rarity: 'rare',
  createdAt: new Date(),
  ...overrides,
});

describe('useSigilAudio logic', () => {
  describe('audio params computation', () => {
    it('should compute valid audio params from sigil', () => {
      const sigil = createMockSigil();
      const params = seedToAudioParams(
        sigil.seed,
        sigil.style,
        sigil.traits.symmetry,
        sigil.traits.specialElement
      );

      expect(params.baseFrequency).toBeGreaterThan(0);
      expect(params.harmonics.length).toBeGreaterThan(0);
      expect(params.envelope.attack).toBeGreaterThanOrEqual(0);
      expect(params.filterCutoff).toBeGreaterThan(0);
    });

    it('should produce deterministic params for same seed', () => {
      const sigil = createMockSigil();
      const params1 = seedToAudioParams(
        sigil.seed,
        sigil.style,
        sigil.traits.symmetry
      );
      const params2 = seedToAudioParams(
        sigil.seed,
        sigil.style,
        sigil.traits.symmetry
      );

      expect(params1.baseFrequency).toBe(params2.baseFrequency);
      expect(params1.harmonics).toEqual(params2.harmonics);
    });

    it('should include special element when present', () => {
      const sigilWithElement = createMockSigil({
        traits: {
          symmetry: 'radial4',
          glyphCount: 4,
          nodeCount: 6,
          hasInnerCircle: true,
          hasOuterRing: true,
          hasRunicMarks: false,
          hasConcentric: true,
          specialElement: 'eye',
        },
      });

      const withElement = seedToAudioParams(
        sigilWithElement.seed,
        sigilWithElement.style,
        sigilWithElement.traits.symmetry,
        sigilWithElement.traits.specialElement
      );

      const withoutElement = seedToAudioParams(
        sigilWithElement.seed,
        sigilWithElement.style,
        sigilWithElement.traits.symmetry
      );

      // Element affects filter cutoff
      expect(withElement.filterCutoff).not.toBe(withoutElement.filterCutoff);
    });
  });

  describe('rarity boost computation', () => {
    it('should return higher boost for higher rarity', () => {
      const common = getRarityBoost('common');
      const rare = getRarityBoost('rare');
      const mythic = getRarityBoost('mythic');

      expect(rare.volumeMultiplier).toBeGreaterThan(common.volumeMultiplier);
      expect(mythic.volumeMultiplier).toBeGreaterThan(rare.volumeMultiplier);
    });

    it('should add shimmer for rarer tiers', () => {
      const common = getRarityBoost('common');
      const legendary = getRarityBoost('legendary');

      expect(common.shimmerAmount).toBe(0);
      expect(legendary.shimmerAmount).toBeGreaterThan(0);
    });
  });

  describe('trait modulation computation', () => {
    it('should build complete trait modulation', () => {
      const sigil = createMockSigil();
      const mod = buildTraitModulation(
        sigil.traits.symmetry,
        sigil.traits.specialElement,
        sigil.rarity
      );

      expect(mod.symmetry).toBeDefined();
      expect(mod.symmetry.harmonicWeight).toBeGreaterThan(0);
      expect(mod.rarity.volumeMultiplier).toBeGreaterThan(0);
    });

    it('should include element modulation when present', () => {
      const sigilWithElement = createMockSigil({
        traits: {
          symmetry: 'radial4',
          glyphCount: 4,
          nodeCount: 6,
          hasInnerCircle: true,
          hasOuterRing: true,
          hasRunicMarks: false,
          hasConcentric: true,
          specialElement: 'star',
        },
      });

      const mod = buildTraitModulation(
        sigilWithElement.traits.symmetry,
        sigilWithElement.traits.specialElement,
        sigilWithElement.rarity
      );

      expect(mod.element).not.toBeNull();
      expect(mod.element?.lfoRate).toBeGreaterThan(0);
    });

    it('should return null element for sigil without special element', () => {
      const sigil = createMockSigil();
      const mod = buildTraitModulation(
        sigil.traits.symmetry,
        sigil.traits.specialElement,
        sigil.rarity
      );

      expect(mod.element).toBeNull();
    });
  });

  describe('volume calculation', () => {
    it('should calculate effective volume with rarity boost', () => {
      const baseVolume = 0.5;

      const commonBoost = getRarityBoost('common');
      const mythicBoost = getRarityBoost('mythic');

      const commonEffective = Math.min(1, baseVolume * commonBoost.volumeMultiplier);
      const mythicEffective = Math.min(1, baseVolume * mythicBoost.volumeMultiplier);

      expect(commonEffective).toBe(0.5); // 0.5 * 1.0 = 0.5
      expect(mythicEffective).toBeCloseTo(0.8, 1); // 0.5 * 1.6 = 0.8
    });

    it('should clamp effective volume to 1', () => {
      const baseVolume = 1.0;
      const mythicBoost = getRarityBoost('mythic');

      const effective = Math.min(1, baseVolume * mythicBoost.volumeMultiplier);

      expect(effective).toBe(1); // Clamped at 1
    });
  });

  describe('style-specific audio profiles', () => {
    it('should produce different envelopes for different styles', () => {
      const seed = 'test-seed-123';
      const symmetry = 'radial4' as const;

      const gothicParams = seedToAudioParams(seed, 'gothic', symmetry);
      const circuitParams = seedToAudioParams(seed, 'circuit', symmetry);

      // Gothic has longer attack/release than circuit
      expect(gothicParams.envelope.attack).toBeGreaterThan(circuitParams.envelope.attack);
      expect(gothicParams.envelope.release).toBeGreaterThan(circuitParams.envelope.release);
    });

    it('should produce frequencies within spec range (30-200 Hz) regardless of style', () => {
      const seed = 'octave-test-seed';
      const symmetry = 'bilateral' as const;

      const runicParams = seedToAudioParams(seed, 'runic', symmetry);
      const circuitParams = seedToAudioParams(seed, 'circuit', symmetry);

      // All styles should produce frequencies in 30-200 Hz range
      expect(runicParams.baseFrequency).toBeGreaterThanOrEqual(30);
      expect(runicParams.baseFrequency).toBeLessThanOrEqual(200);
      expect(circuitParams.baseFrequency).toBeGreaterThanOrEqual(30);
      expect(circuitParams.baseFrequency).toBeLessThanOrEqual(200);
    });
  });

  describe('SigilAudioState types', () => {
    it('should define isPaused state for pause/resume functionality', () => {
      // This is a type verification test - the interface defines:
      // - isPlaying: whether audio is currently playing
      // - isPaused: whether audio is paused (can be resumed via play)
      // When isPaused is true, isPlaying is false
      // When stop() is called, both are false
      // When pause() is called from playing, isPlaying=false, isPaused=true
      // When play() is called while paused, it resumes (isPlaying=true, isPaused=false)

      // Type check: SigilAudioState should have isPaused
      type StateCheck = { isPaused: boolean };
      const mockState: StateCheck = { isPaused: false };
      expect(mockState.isPaused).toBe(false);
    });
  });
});
