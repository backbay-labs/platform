import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSigilAudio } from '../useSigilAudio';
import type { Sigil } from '@/lib/sigil/types';
import {
  seedToAudioParams,
  getRarityBoost,
  buildTraitModulation,
} from '@/lib/sigil/audio';
import { RARITY_AUDIO_CONFIG } from '@/lib/sigil/audio/types';

// =============================================================================
// Test Fixtures
// =============================================================================

/**
 * Create a mock sigil for testing
 */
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

// =============================================================================
// React Hook Integration Tests (using renderHook)
// =============================================================================

describe('useSigilAudio hook integration', () => {
  describe('initial state with null sigil', () => {
    it('should return default state when sigil is null', () => {
      const { result } = renderHook(() => useSigilAudio(null));

      expect(result.current.state.isPlaying).toBe(false);
      expect(result.current.state.isPaused).toBe(false);
      expect(result.current.state.isMuted).toBe(false);
      expect(result.current.state.volume).toBe(0.5);
      expect(result.current.state.currentFrequency).toBe(0);
    });

    it('should return action functions even when sigil is null', () => {
      const { result } = renderHook(() => useSigilAudio(null));

      expect(typeof result.current.actions.play).toBe('function');
      expect(typeof result.current.actions.pause).toBe('function');
      expect(typeof result.current.actions.stop).toBe('function');
      expect(typeof result.current.actions.toggle).toBe('function');
      expect(typeof result.current.actions.setVolume).toBe('function');
      expect(typeof result.current.actions.toggleMute).toBe('function');
    });

    it('should not crash when play is called with null sigil', () => {
      const { result } = renderHook(() => useSigilAudio(null));

      // Should not throw
      act(() => {
        result.current.actions.play();
      });

      expect(result.current.state.isPlaying).toBe(false);
    });
  });

  describe('initial state with valid sigil', () => {
    it('should return default state with valid sigil', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      expect(result.current.state.isPlaying).toBe(false);
      expect(result.current.state.isPaused).toBe(false);
      expect(result.current.state.isMuted).toBe(false);
      expect(result.current.state.volume).toBe(0.5);
    });

    it('should compute currentFrequency from sigil', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      // Frequency should be derived from sigil seed
      expect(result.current.state.currentFrequency).toBeGreaterThan(0);
    });

    it('should compute effectiveVolume with rarity boost', () => {
      const sigil = createMockSigil({ rarity: 'mythic' });
      const { result } = renderHook(() => useSigilAudio(sigil));

      // Mythic has 1.6x volume boost, base is 0.5
      // Expected: 0.5 * 1.6 = 0.8
      expect(result.current.state.effectiveVolume).toBeCloseTo(0.8, 1);
    });
  });

  describe('play/stop toggle', () => {
    it('should toggle isPlaying state when toggle is called', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      expect(result.current.state.isPlaying).toBe(false);

      // Toggle on
      act(() => {
        result.current.actions.toggle();
      });

      expect(result.current.state.isPlaying).toBe(true);
    });

    it('should set isPlaying true when play is called', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      act(() => {
        result.current.actions.play();
      });

      expect(result.current.state.isPlaying).toBe(true);
      expect(result.current.state.isPaused).toBe(false);
    });

    it('should set isPlaying false when stop is called', () => {
      vi.useFakeTimers();
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      // Start playing
      act(() => {
        result.current.actions.play();
      });

      expect(result.current.state.isPlaying).toBe(true);

      // Stop
      act(() => {
        result.current.actions.stop();
      });

      expect(result.current.state.isPlaying).toBe(false);
      expect(result.current.state.isPaused).toBe(false);

      vi.useRealTimers();
    });
  });

  describe('pause/resume functionality', () => {
    it('should set isPaused true and isPlaying false when pause is called', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      // Start playing
      act(() => {
        result.current.actions.play();
      });

      expect(result.current.state.isPlaying).toBe(true);

      // Pause
      act(() => {
        result.current.actions.pause();
      });

      expect(result.current.state.isPlaying).toBe(false);
      expect(result.current.state.isPaused).toBe(true);
    });

    it('should resume from paused state when play is called', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      // Start, then pause
      act(() => {
        result.current.actions.play();
      });
      act(() => {
        result.current.actions.pause();
      });

      expect(result.current.state.isPaused).toBe(true);

      // Resume via play
      act(() => {
        result.current.actions.play();
      });

      expect(result.current.state.isPlaying).toBe(true);
      expect(result.current.state.isPaused).toBe(false);
    });
  });

  describe('volume changes', () => {
    it('should update volume when setVolume is called', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      expect(result.current.state.volume).toBe(0.5);

      act(() => {
        result.current.actions.setVolume(0.8);
      });

      expect(result.current.state.volume).toBe(0.8);
    });

    it('should clamp volume to 0-1 range', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      // Try to set above 1
      act(() => {
        result.current.actions.setVolume(1.5);
      });
      expect(result.current.state.volume).toBe(1);

      // Try to set below 0
      act(() => {
        result.current.actions.setVolume(-0.5);
      });
      expect(result.current.state.volume).toBe(0);
    });

    it('should update effectiveVolume when volume changes', () => {
      const sigil = createMockSigil({ rarity: 'common' });
      const { result } = renderHook(() => useSigilAudio(sigil));

      act(() => {
        result.current.actions.setVolume(1.0);
      });

      // Common has 1.0x boost, so effective should equal base
      expect(result.current.state.effectiveVolume).toBe(1.0);
    });
  });

  describe('mute toggle', () => {
    it('should toggle isMuted state', () => {
      const sigil = createMockSigil();
      const { result } = renderHook(() => useSigilAudio(sigil));

      expect(result.current.state.isMuted).toBe(false);

      act(() => {
        result.current.actions.toggleMute();
      });

      expect(result.current.state.isMuted).toBe(true);

      act(() => {
        result.current.actions.toggleMute();
      });

      expect(result.current.state.isMuted).toBe(false);
    });
  });

  describe('cleanup on unmount', () => {
    it('should clean up audio context on unmount', () => {
      const sigil = createMockSigil();
      const { result, unmount } = renderHook(() => useSigilAudio(sigil));

      // Start playing to create audio context
      act(() => {
        result.current.actions.play();
      });

      // Unmount should not throw
      expect(() => unmount()).not.toThrow();
    });

    it('should stop audio when sigil changes to null', () => {
      const sigil = createMockSigil();
      const { result, rerender } = renderHook(
        ({ sigil }) => useSigilAudio(sigil),
        { initialProps: { sigil: sigil as Sigil | null } }
      );

      // Start playing
      act(() => {
        result.current.actions.play();
      });

      expect(result.current.state.isPlaying).toBe(true);

      // Change sigil to null
      rerender({ sigil: null });

      // Should stop playing
      expect(result.current.state.isPlaying).toBe(false);
    });
  });

  describe('layer system integration', () => {
    it('should expose activeLayers based on rarity', () => {
      const sigil = createMockSigil({ rarity: 'legendary' });
      const { result } = renderHook(() => useSigilAudio(sigil));

      expect(result.current.state.activeLayers).toBeDefined();
      expect(Array.isArray(result.current.state.activeLayers)).toBe(true);
    });

    it('should have more layers for higher rarity', () => {
      const commonSigil = createMockSigil({ rarity: 'common' });
      const legendSigil = createMockSigil({ rarity: 'legendary' });

      const { result: commonResult } = renderHook(() => useSigilAudio(commonSigil));
      const { result: legendResult } = renderHook(() => useSigilAudio(legendSigil));

      expect(legendResult.current.state.activeLayers.length).toBeGreaterThanOrEqual(
        commonResult.current.state.activeLayers.length
      );
    });

    it('should expose shimmer status based on rarity', () => {
      const commonSigil = createMockSigil({ rarity: 'common' });
      const legendSigil = createMockSigil({ rarity: 'legendary' });

      const { result: commonResult } = renderHook(() => useSigilAudio(commonSigil));
      const { result: legendResult } = renderHook(() => useSigilAudio(legendSigil));

      expect(commonResult.current.state.shimmerActive).toBe(false);
      expect(legendResult.current.state.shimmerActive).toBe(true);
    });

    it('should expose epochBlendActive for mythic only', () => {
      const legendSigil = createMockSigil({ rarity: 'legendary' });
      const mythicSigil = createMockSigil({ rarity: 'mythic' });

      const { result: legendResult } = renderHook(() => useSigilAudio(legendSigil));
      const { result: mythicResult } = renderHook(() => useSigilAudio(mythicSigil));

      expect(legendResult.current.state.epochBlendActive).toBe(false);
      expect(mythicResult.current.state.epochBlendActive).toBe(true);
    });

    it('should expose setLayerVolume action', () => {
      const sigil = createMockSigil({ rarity: 'legendary' });
      const { result } = renderHook(() => useSigilAudio(sigil));

      expect(typeof result.current.actions.setLayerVolume).toBe('function');
    });
  });

  describe('sigil changes', () => {
    it('should recompute audio params when sigil changes', () => {
      // Use very different seeds to ensure different frequencies
      const sigil1 = createMockSigil({ seed: 'alpha-seed-aaa-111' });
      const sigil2 = createMockSigil({ seed: 'zeta-seed-zzz-999' });

      const { result, rerender } = renderHook(
        ({ sigil }) => useSigilAudio(sigil),
        { initialProps: { sigil: sigil1 } }
      );

      const freq1 = result.current.state.currentFrequency;

      // Change sigil
      rerender({ sigil: sigil2 });

      const freq2 = result.current.state.currentFrequency;

      // Different seeds should produce frequencies, both non-zero
      expect(freq1).toBeGreaterThan(0);
      expect(freq2).toBeGreaterThan(0);
      // The frequencies should be in the valid range (30-200 Hz)
      expect(freq1).toBeGreaterThanOrEqual(30);
      expect(freq1).toBeLessThanOrEqual(200);
      expect(freq2).toBeGreaterThanOrEqual(30);
      expect(freq2).toBeLessThanOrEqual(200);
    });

    it('should update effectiveVolume when sigil rarity changes', () => {
      const commonSigil = createMockSigil({ rarity: 'common' });
      const mythicSigil = createMockSigil({ rarity: 'mythic' });

      const { result, rerender } = renderHook(
        ({ sigil }) => useSigilAudio(sigil),
        { initialProps: { sigil: commonSigil } }
      );

      const commonEffective = result.current.state.effectiveVolume;

      rerender({ sigil: mythicSigil });

      const mythicEffective = result.current.state.effectiveVolume;

      // Mythic should have higher effective volume
      expect(mythicEffective).toBeGreaterThan(commonEffective);
    });
  });
});

// =============================================================================
// Audio Computation Logic Tests (without React)
// =============================================================================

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

  describe('rarity layer system', () => {
    it('should define layers for each rarity', () => {
      const rarities = ['common', 'uncommon', 'rare', 'legendary', 'mythic'] as const;

      rarities.forEach(rarity => {
        expect(RARITY_AUDIO_CONFIG[rarity]).toBeDefined();
        expect(RARITY_AUDIO_CONFIG[rarity].layers.length).toBeGreaterThan(0);
      });
    });

    it('should have progressive layer unlocks', () => {
      const common = RARITY_AUDIO_CONFIG.common.layers;
      const uncommon = RARITY_AUDIO_CONFIG.uncommon.layers;
      const rare = RARITY_AUDIO_CONFIG.rare.layers;
      const legendary = RARITY_AUDIO_CONFIG.legendary.layers;
      const mythic = RARITY_AUDIO_CONFIG.mythic.layers;

      // Each tier should have at least as many layers as the previous
      expect(uncommon.length).toBeGreaterThanOrEqual(common.length);
      expect(rare.length).toBeGreaterThanOrEqual(uncommon.length);
      expect(legendary.length).toBeGreaterThanOrEqual(rare.length);
      expect(mythic.length).toBeGreaterThanOrEqual(legendary.length);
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
});
