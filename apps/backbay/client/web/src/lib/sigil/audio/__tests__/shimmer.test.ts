import { describe, it, expect } from 'vitest';
import { calculateShimmerParams } from '../shimmer';

describe('Shimmer Parameters', () => {
  it('should return zero shimmer for common/uncommon rarity', () => {
    const common = calculateShimmerParams('gothic', 'common');
    expect(common.amount).toBe(0);
    expect(common.oscillatorCount).toBe(0);

    const uncommon = calculateShimmerParams('gothic', 'uncommon');
    expect(uncommon.amount).toBe(0);
    expect(uncommon.oscillatorCount).toBe(0);
  });

  it('should return shimmer for rare and above', () => {
    const params = calculateShimmerParams('gothic', 'rare');
    expect(params.amount).toBeGreaterThan(0);
    expect(params.oscillatorCount).toBeGreaterThan(0);
  });

  it('should increase shimmer with rarity', () => {
    const rare = calculateShimmerParams('celestial', 'rare');
    const legendary = calculateShimmerParams('celestial', 'legendary');
    const mythic = calculateShimmerParams('celestial', 'mythic');

    expect(legendary.amount).toBeGreaterThan(rare.amount);
    expect(mythic.amount).toBeGreaterThan(legendary.amount);
  });

  it('should have style-specific character', () => {
    const crystalline = calculateShimmerParams('crystalline', 'mythic');
    const abyssal = calculateShimmerParams('abyssal', 'mythic');

    // Crystalline should be brighter (higher frequency multiplier)
    expect(crystalline.frequencyMultiplier).toBeGreaterThan(abyssal.frequencyMultiplier);
  });

  it('should scale oscillator count with rarity', () => {
    const rare = calculateShimmerParams('gothic', 'rare');
    const mythic = calculateShimmerParams('gothic', 'mythic');

    expect(mythic.oscillatorCount).toBeGreaterThan(rare.oscillatorCount);
  });

  it('should have detune range based on style', () => {
    const circuit = calculateShimmerParams('circuit', 'mythic');
    const spectral = calculateShimmerParams('spectral', 'mythic');

    // Circuit has tighter detune (5), spectral has wider (30)
    expect(circuit.detuneRange).toBeLessThan(spectral.detuneRange);
  });

  it('should have LFO rate based on style', () => {
    const circuit = calculateShimmerParams('circuit', 'mythic');
    const abyssal = calculateShimmerParams('abyssal', 'mythic');

    // Circuit is fast (2.0), abyssal is slow (0.08)
    expect(circuit.lfoRate).toBeGreaterThan(abyssal.lfoRate);
  });

  it('should have pan spread based on rarity stereo width', () => {
    const rare = calculateShimmerParams('gothic', 'rare');
    const mythic = calculateShimmerParams('gothic', 'mythic');

    expect(mythic.panSpread).toBeGreaterThan(rare.panSpread);
  });
});
