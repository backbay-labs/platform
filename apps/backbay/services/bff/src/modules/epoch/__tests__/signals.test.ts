/**
 * Reality Signals Tests
 */

import { describe, it, expect } from 'bun:test';
import {
  calculateLunarPhase,
  getTimeOfDay,
  timeOfDayToMoodFactor,
  lunarPhaseToAesthetic,
  computeCurrentSignals,
  calculateCollectiveSentiment,
} from '../signals';

describe('Reality Signals', () => {
  describe('calculateLunarPhase', () => {
    it('should return value between 0 and 1', () => {
      const phase = calculateLunarPhase();
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThanOrEqual(1);
    });

    it('should return consistent results for same timestamp', () => {
      const timestamp = 1706140800000;
      const phase1 = calculateLunarPhase(timestamp);
      const phase2 = calculateLunarPhase(timestamp);
      expect(phase1).toBe(phase2);
    });

    it('should progress through cycle over ~29.5 days', () => {
      const start = 1706140800000;
      const synodicMonthMs = 29.53 * 24 * 60 * 60 * 1000;

      const phaseStart = calculateLunarPhase(start);
      const phaseMid = calculateLunarPhase(start + synodicMonthMs / 2);
      const phaseEnd = calculateLunarPhase(start + synodicMonthMs);

      // Phase should be different at midpoint
      expect(Math.abs(phaseStart - phaseMid)).toBeGreaterThan(0.4);
      // Should return to ~same phase after full cycle
      expect(phaseEnd).toBeCloseTo(phaseStart, 1);
    });

    it('should return ~0.5 at known full moon', () => {
      // Jan 25, 2024 17:54 UTC was a full moon
      const fullMoonTime = Date.UTC(2024, 0, 25, 17, 54, 0);
      const phase = calculateLunarPhase(fullMoonTime);
      expect(phase).toBeCloseTo(0.5, 1);
    });
  });

  describe('getTimeOfDay', () => {
    it('should return dawn for 5-7 AM', () => {
      const time = Date.UTC(2024, 0, 15, 6, 0, 0);
      expect(getTimeOfDay(time)).toBe('dawn');
    });

    it('should return morning for 7-12', () => {
      const time = Date.UTC(2024, 0, 15, 10, 0, 0);
      expect(getTimeOfDay(time)).toBe('morning');
    });

    it('should return afternoon for 12-17', () => {
      const time = Date.UTC(2024, 0, 15, 14, 0, 0);
      expect(getTimeOfDay(time)).toBe('afternoon');
    });

    it('should return evening for 17-21', () => {
      const time = Date.UTC(2024, 0, 15, 19, 0, 0);
      expect(getTimeOfDay(time)).toBe('evening');
    });

    it('should return night for 21-24', () => {
      const time = Date.UTC(2024, 0, 15, 22, 0, 0);
      expect(getTimeOfDay(time)).toBe('night');
    });

    it('should return midnight for 0-5', () => {
      const time = Date.UTC(2024, 0, 15, 2, 0, 0);
      expect(getTimeOfDay(time)).toBe('midnight');
    });
  });

  describe('timeOfDayToMoodFactor', () => {
    it('should return highest light_dark for afternoon', () => {
      const afternoon = timeOfDayToMoodFactor('afternoon');
      const midnight = timeOfDayToMoodFactor('midnight');

      expect(afternoon.light_dark).toBeGreaterThan(midnight.light_dark);
    });

    it('should return lowest energy for midnight', () => {
      const midnight = timeOfDayToMoodFactor('midnight');

      expect(midnight.energy).toBe(0.2);
    });

    it('should return highest tempo factor for afternoon', () => {
      const afternoon = timeOfDayToMoodFactor('afternoon');

      expect(afternoon.tempo_factor).toBe(1.1);
    });
  });

  describe('lunarPhaseToAesthetic', () => {
    it('should return higher values near full moon', () => {
      const fullMoon = lunarPhaseToAesthetic(0.5);
      const newMoon = lunarPhaseToAesthetic(0);

      expect(fullMoon.curves_factor).toBeGreaterThan(newMoon.curves_factor);
      expect(fullMoon.glow_intensity).toBeGreaterThan(newMoon.glow_intensity);
      expect(fullMoon.mysticism_factor).toBeGreaterThan(newMoon.mysticism_factor);
    });

    it('should return values in valid ranges', () => {
      for (let phase = 0; phase <= 1; phase += 0.1) {
        const aesthetic = lunarPhaseToAesthetic(phase);

        expect(aesthetic.curves_factor).toBeGreaterThanOrEqual(0.3);
        expect(aesthetic.curves_factor).toBeLessThanOrEqual(0.7);
        expect(aesthetic.glow_intensity).toBeGreaterThanOrEqual(0.2);
        expect(aesthetic.glow_intensity).toBeLessThanOrEqual(0.8);
      }
    });
  });

  describe('calculateCollectiveSentiment', () => {
    it('should return higher sentiment for more activity', () => {
      const lowActivity = calculateCollectiveSentiment({
        creations_24h: 10,
        dominant_traits: [],
        average_energy: 0.5,
      });

      const highActivity = calculateCollectiveSentiment({
        creations_24h: 1000,
        dominant_traits: [],
        average_energy: 0.5,
      });

      expect(highActivity).toBeGreaterThan(lowActivity);
    });

    it('should factor in average energy', () => {
      const lowEnergy = calculateCollectiveSentiment({
        creations_24h: 500,
        dominant_traits: [],
        average_energy: 0.2,
      });

      const highEnergy = calculateCollectiveSentiment({
        creations_24h: 500,
        dominant_traits: [],
        average_energy: 0.9,
      });

      expect(highEnergy).toBeGreaterThan(lowEnergy);
    });

    it('should clamp to 0-1 range', () => {
      const extreme = calculateCollectiveSentiment({
        creations_24h: 10000,
        dominant_traits: [],
        average_energy: 1.5,
      });

      expect(extreme).toBeLessThanOrEqual(1);
      expect(extreme).toBeGreaterThanOrEqual(0);
    });
  });

  describe('computeCurrentSignals', () => {
    it('should return all signal fields', () => {
      const signals = computeCurrentSignals();

      expect(signals).toHaveProperty('lunar_phase');
      expect(signals).toHaveProperty('time_of_day');
      expect(signals).toHaveProperty('collective_creations_24h');
      expect(signals).toHaveProperty('dominant_traits_24h');
      expect(signals).toHaveProperty('reality_sentiment');
    });

    it('should use provided collective metrics', () => {
      const signals = computeCurrentSignals({
        creations_24h: 500,
        dominant_traits: ['eye', 'spiral'],
        average_energy: 0.8,
      });

      expect(signals.collective_creations_24h).toBe(500);
      expect(signals.dominant_traits_24h).toEqual(['eye', 'spiral']);
    });

    it('should use current time when no timestamp provided', () => {
      const before = Date.now();
      const signals = computeCurrentSignals();
      const after = Date.now();

      // The signals should be based on current time
      // We can't test exact values, but we can verify structure
      expect(signals.lunar_phase).toBeDefined();
      expect(signals.time_of_day).toBeDefined();
    });
  });
});
