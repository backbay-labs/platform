import { describe, it, expect } from 'vitest';
import { calculateLfoParams } from '../lfo';

describe('LFO Parameter Calculation', () => {
  it('should calculate base rate from style', () => {
    const params = calculateLfoParams({
      style: 'circuit',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    // Circuit has lfoRange { min: 2.0, max: 4.0 }
    expect(params.rate).toBeGreaterThanOrEqual(2.0);
    expect(params.rate).toBeLessThanOrEqual(4.0);
  });

  it('should apply element rate multiplier', () => {
    const baseParams = calculateLfoParams({
      style: 'organic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    const flameParams = calculateLfoParams({
      style: 'organic',
      element: 'flame',
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    // Flame has rateMultiplier of 2.0
    expect(flameParams.rate).toBeCloseTo(baseParams.rate * 2.0, 1);
  });

  it('should return zero depth for common/uncommon', () => {
    const commonParams = calculateLfoParams({
      style: 'gothic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'common',
    });

    expect(commonParams.targets.every(t => t.depth === 0)).toBe(true);
  });

  it('should return filter target for rare', () => {
    const params = calculateLfoParams({
      style: 'gothic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'rare',
    });

    const filterTarget = params.targets.find(t => t.type === 'filter');
    expect(filterTarget).toBeDefined();
    expect(filterTarget!.depth).toBeGreaterThan(0);
  });

  it('should enable multiple targets for legendary', () => {
    const params = calculateLfoParams({
      style: 'gothic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    const activeTargets = params.targets.filter(t => t.depth > 0);
    expect(activeTargets.length).toBeGreaterThanOrEqual(2);
  });

  it('should enable all targets for mythic', () => {
    const params = calculateLfoParams({
      style: 'gothic',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'mythic',
    });

    expect(params.targets.length).toBe(5);
    expect(params.targets.every(t => t.depth > 0)).toBe(true);
  });

  it('should apply symmetry stability to depth', () => {
    const unstableParams = calculateLfoParams({
      style: 'organic',
      element: undefined,
      symmetry: 'none',
      rarity: 'mythic',
    });

    const stableParams = calculateLfoParams({
      style: 'organic',
      element: undefined,
      symmetry: 'perfect',
      rarity: 'mythic',
    });

    // Perfect symmetry has 0 drift, so depths should be 0
    expect(stableParams.targets[0].depth).toBeLessThan(unstableParams.targets[0].depth);
  });

  it('should choose waveform based on style', () => {
    const circuitParams = calculateLfoParams({
      style: 'circuit',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    const spectralParams = calculateLfoParams({
      style: 'spectral',
      element: undefined,
      symmetry: 'bilateral',
      rarity: 'legendary',
    });

    expect(circuitParams.waveform).toBe('square');
    expect(spectralParams.waveform).toBe('triangle');
  });
});
