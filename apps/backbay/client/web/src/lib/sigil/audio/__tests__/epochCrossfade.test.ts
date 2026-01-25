import { describe, it, expect } from 'vitest';
import { calculateCrossfadeParams, CrossfadeParams } from '../epochCrossfade';

describe('Epoch-Sigil Crossfade', () => {
  it('should return 100% sigil for common rarity', () => {
    const params = calculateCrossfadeParams('common');
    expect(params.sigilWeight).toBe(1.0);
    expect(params.epochWeight).toBe(0);
  });

  it('should blend for mythic rarity', () => {
    const params = calculateCrossfadeParams('mythic');
    expect(params.sigilWeight).toBeLessThan(1.0);
    expect(params.epochWeight).toBeGreaterThan(0);
  });

  it('should define frequency split bands', () => {
    const params = calculateCrossfadeParams('mythic');
    expect(params.frequencySplit).toBeDefined();
    expect(params.frequencySplit.sigilBand).toEqual({ low: 80, high: 2000 });
    expect(params.frequencySplit.epochSubBand).toBeDefined();
    expect(params.frequencySplit.epochAirBand).toBeDefined();
  });

  it('should increase epoch blend as rarity increases', () => {
    const common = calculateCrossfadeParams('common');
    const uncommon = calculateCrossfadeParams('uncommon');
    const rare = calculateCrossfadeParams('rare');
    const legendary = calculateCrossfadeParams('legendary');
    const mythic = calculateCrossfadeParams('mythic');

    expect(common.epochWeight).toBe(0);
    expect(uncommon.epochWeight).toBeGreaterThan(common.epochWeight);
    expect(rare.epochWeight).toBeGreaterThan(uncommon.epochWeight);
    expect(legendary.epochWeight).toBeGreaterThan(rare.epochWeight);
    expect(mythic.epochWeight).toBeGreaterThan(legendary.epochWeight);
  });

  it('should have weights that sum to appropriate values', () => {
    const mythic = calculateCrossfadeParams('mythic');
    // Weights don't need to sum to 1 (frequency split means both can contribute)
    expect(mythic.sigilWeight + mythic.epochWeight).toBe(1.0);
  });

  it('should have sidechain for rarities with epoch presence', () => {
    const common = calculateCrossfadeParams('common');
    const mythic = calculateCrossfadeParams('mythic');

    expect(common.sidechainAmount).toBe(0);
    expect(mythic.sidechainAmount).toBeGreaterThan(0);
  });
});
