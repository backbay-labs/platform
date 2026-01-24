import { describe, it, expect } from 'vitest';
import {
  getSymmetryModulation,
  getElementModulation,
  getRarityBoost,
  type TraitModulation,
} from '../traitTextures';
import type { SymmetryType, SpecialElement, RarityTier } from '../../types';

describe('traitTextures', () => {
  describe('getSymmetryModulation', () => {
    it('should return modulation parameters for all symmetry types', () => {
      const symmetries: SymmetryType[] = ['none', 'bilateral', 'radial4', 'radial6', 'radial8', 'perfect'];

      symmetries.forEach(sym => {
        const mod = getSymmetryModulation(sym);
        expect(mod).toHaveProperty('detuneAmount');
        expect(mod).toHaveProperty('panSpread');
        expect(mod).toHaveProperty('harmonicWeight');
      });
    });

    it('should increase harmonic weight with higher symmetry', () => {
      const none = getSymmetryModulation('none');
      const radial8 = getSymmetryModulation('radial8');
      const perfect = getSymmetryModulation('perfect');

      expect(radial8.harmonicWeight).toBeGreaterThan(none.harmonicWeight);
      expect(perfect.harmonicWeight).toBeGreaterThanOrEqual(radial8.harmonicWeight);
    });

    it('should spread pan for bilateral symmetry', () => {
      const none = getSymmetryModulation('none');
      const bilateral = getSymmetryModulation('bilateral');

      expect(bilateral.panSpread).toBeGreaterThan(none.panSpread);
    });

    it('should keep detune amount within reasonable range', () => {
      const symmetries: SymmetryType[] = ['none', 'bilateral', 'radial4', 'radial6', 'radial8', 'perfect'];

      symmetries.forEach(sym => {
        const mod = getSymmetryModulation(sym);
        expect(mod.detuneAmount).toBeGreaterThanOrEqual(0);
        expect(mod.detuneAmount).toBeLessThanOrEqual(50); // Max 50 cents
      });
    });
  });

  describe('getElementModulation', () => {
    it('should return modulation for all special elements', () => {
      const elements: SpecialElement[] = ['eye', 'spiral', 'star', 'void', 'flame', 'crown'];

      elements.forEach(el => {
        const mod = getElementModulation(el);
        expect(mod).toHaveProperty('lfoRate');
        expect(mod).toHaveProperty('lfoDepth');
        expect(mod).toHaveProperty('filterModulation');
        expect(mod).toHaveProperty('waveform');
      });
    });

    it('should return null for undefined element', () => {
      const mod = getElementModulation(undefined);
      expect(mod).toBeNull();
    });

    it('should have distinct LFO characteristics per element', () => {
      const eye = getElementModulation('eye');
      const flame = getElementModulation('flame');
      const void_ = getElementModulation('void');

      // Eye should be slow/subtle
      expect(eye!.lfoRate).toBeLessThan(flame!.lfoRate);

      // Void should have deep modulation
      expect(void_!.lfoDepth).toBeGreaterThan(eye!.lfoDepth);
    });

    it('should use appropriate waveforms for elements', () => {
      const spiral = getElementModulation('spiral');
      const void_ = getElementModulation('void');

      // Spiral should have smooth modulation
      expect(['sine', 'triangle']).toContain(spiral!.waveform);

      // Void can be more aggressive
      expect(void_!.waveform).toBeDefined();
    });
  });

  describe('getRarityBoost', () => {
    it('should return boost parameters for all rarity tiers', () => {
      const rarities: RarityTier[] = ['common', 'uncommon', 'rare', 'legendary', 'mythic'];

      rarities.forEach(rarity => {
        const boost = getRarityBoost(rarity);
        expect(boost).toHaveProperty('volumeMultiplier');
        expect(boost).toHaveProperty('shimmerAmount');
        expect(boost).toHaveProperty('reverbBoost');
      });
    });

    it('should increase effects with higher rarity', () => {
      const common = getRarityBoost('common');
      const rare = getRarityBoost('rare');
      const mythic = getRarityBoost('mythic');

      expect(rare.volumeMultiplier).toBeGreaterThan(common.volumeMultiplier);
      expect(mythic.volumeMultiplier).toBeGreaterThan(rare.volumeMultiplier);

      expect(rare.shimmerAmount).toBeGreaterThan(common.shimmerAmount);
      expect(mythic.shimmerAmount).toBeGreaterThan(rare.shimmerAmount);
    });

    it('should keep volume multiplier within safe range', () => {
      const mythic = getRarityBoost('mythic');
      expect(mythic.volumeMultiplier).toBeLessThanOrEqual(2.0);
    });

    it('should add reverb boost for legendary and above', () => {
      const rare = getRarityBoost('rare');
      const legendary = getRarityBoost('legendary');

      expect(legendary.reverbBoost).toBeGreaterThan(rare.reverbBoost);
    });
  });

  describe('TraitModulation type', () => {
    it('should combine all modulation parameters correctly', () => {
      const mod: TraitModulation = {
        symmetry: getSymmetryModulation('radial6'),
        element: getElementModulation('star'),
        rarity: getRarityBoost('legendary'),
      };

      expect(mod.symmetry.harmonicWeight).toBeGreaterThan(0);
      expect(mod.element).not.toBeNull();
      expect(mod.rarity.volumeMultiplier).toBeGreaterThan(1);
    });
  });
});
