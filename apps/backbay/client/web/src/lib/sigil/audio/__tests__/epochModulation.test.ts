import { describe, it, expect } from 'vitest';
import {
  calculateEpochModulation,
  LUNAR_EFFECTS,
  EPOCH_PERIODS,
  type MoonPhase,
} from '../epochModulation';

describe('Epoch Mood Tinting', () => {
  it('should brighten filter for light mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.8, dark: 0.2, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 6,
    });

    expect(mod.filterBias).toBeGreaterThan(0);
  });

  it('should darken filter for dark mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.2, dark: 0.8, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 21,
    });

    expect(mod.filterBias).toBeLessThan(0);
  });

  it('should affect attack based on energy', () => {
    const lowEnergy = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.1, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    const highEnergy = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.9, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    // Low energy = slower attack (higher multiplier)
    expect(lowEnergy.attackMultiplier).toBeGreaterThan(highEnergy.attackMultiplier);
  });

  it('should affect stereo activity based on tension', () => {
    const lowTension = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.1 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    const highTension = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.9 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    expect(highTension.stereoActivity).toBeGreaterThan(lowTension.stereoActivity);
  });
});

describe('Lunar Phase Effects', () => {
  it('should maximize shimmer on full moon', () => {
    const full = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    const newMoon = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 12,
    });

    expect(full.shimmerMultiplier).toBeGreaterThan(newMoon.shimmerMultiplier);
  });

  it('should slow LFO on new moon', () => {
    const newMoon = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 12,
    });

    expect(newMoon.lfoMultiplier).toBeLessThan(1);
  });

  it('should define effects for all moon phases', () => {
    const phases: MoonPhase[] = [
      'new', 'waxing_crescent', 'first_quarter', 'waxing_gibbous',
      'full', 'waning_gibbous', 'last_quarter', 'waning_crescent'
    ];

    phases.forEach(phase => {
      expect(LUNAR_EFFECTS[phase]).toBeDefined();
      expect(LUNAR_EFFECTS[phase].lfoMult).toBeGreaterThan(0);
    });
  });

  it('should have progressive shimmer through lunar cycle', () => {
    // New → Full should increase shimmer
    expect(LUNAR_EFFECTS.new.shimmer).toBeLessThan(LUNAR_EFFECTS.waxing_crescent.shimmer);
    expect(LUNAR_EFFECTS.waxing_crescent.shimmer).toBeLessThan(LUNAR_EFFECTS.first_quarter.shimmer);
    expect(LUNAR_EFFECTS.first_quarter.shimmer).toBeLessThan(LUNAR_EFFECTS.waxing_gibbous.shimmer);
    expect(LUNAR_EFFECTS.waxing_gibbous.shimmer).toBeLessThan(LUNAR_EFFECTS.full.shimmer);
  });
});

describe('Time of Epoch Effects', () => {
  it('should be brightest at midday', () => {
    const midday = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 7,  // midday is 6-9
    });

    const midnight = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 22, // midnight is 21-24
    });

    expect(midday.filterBias).toBeGreaterThan(midnight.filterBias);
  });

  it('should define all epoch periods', () => {
    expect(EPOCH_PERIODS.length).toBe(8);

    // Should cover full 24 hours
    const covered = new Set<number>();
    EPOCH_PERIODS.forEach(period => {
      for (let h = period.start; h < period.end; h++) {
        covered.add(h);
      }
    });
    expect(covered.size).toBe(24);
  });

  it('should have faster LFO during day', () => {
    const morning = EPOCH_PERIODS.find(p => p.character === 'morning');
    const night = EPOCH_PERIODS.find(p => p.character === 'night');

    expect(morning).toBeDefined();
    expect(night).toBeDefined();
    expect(morning!.lfoMult).toBeGreaterThan(night!.lfoMult);
  });
});

describe('Harmonic Emphasis', () => {
  it('should emphasize upper harmonics for light mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.9, dark: 0.1, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    expect(mod.harmonicEmphasis).toBe('upper');
  });

  it('should emphasize lower harmonics for dark mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.1, dark: 0.9, energy: 0.5, tension: 0.3 },
      lunarPhase: 'new',
      epochHour: 22,
    });

    expect(mod.harmonicEmphasis).toBe('lower');
  });

  it('should be balanced for neutral mood', () => {
    const mod = calculateEpochModulation({
      mood: { light: 0.5, dark: 0.5, energy: 0.5, tension: 0.3 },
      lunarPhase: 'full',
      epochHour: 12,
    });

    expect(mod.harmonicEmphasis).toBe('balanced');
  });
});
