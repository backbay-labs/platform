/**
 * Epoch Evolution Tests
 */

import { describe, it, expect, beforeEach } from 'bun:test';
import { EpochEvolver, initializeGlobalEvolver, getGlobalEvolver } from '../evolution';
import { DEFAULT_EPOCH, type EpochState } from '../types';

describe('EpochEvolver', () => {
  describe('initialization', () => {
    it('should create with default epoch', () => {
      const evolver = new EpochEvolver();
      const epoch = evolver.getEpoch();

      expect(epoch.epoch_id).toBeDefined();
      expect(epoch.palette).toBeDefined();
      expect(epoch.mood).toBeDefined();
      expect(epoch.signals).toBeDefined();
    });

    it('should create with custom initial epoch', () => {
      const customEpoch: EpochState = {
        ...DEFAULT_EPOCH,
        epoch_id: 'custom-epoch',
        epoch_name: 'CUSTOM',
        updated_at: Date.now(),
        next_major_shift: Date.now() + 86400000,
      };

      const evolver = new EpochEvolver(customEpoch);
      const epoch = evolver.getEpoch();

      expect(epoch.epoch_id).toBe('custom-epoch');
      expect(epoch.epoch_name).toBe('CUSTOM');
    });

    it('should accept custom evolution config', () => {
      const evolver = new EpochEvolver(undefined, {
        driftRate: 0.05,
        influenceWeight: 0.25,
      });

      const config = evolver.getConfig();
      expect(config.driftRate).toBe(0.05);
      expect(config.influenceWeight).toBe(0.25);
    });
  });

  describe('evolution tick', () => {
    let evolver: EpochEvolver;

    beforeEach(() => {
      evolver = new EpochEvolver();
    });

    it('should evolve epoch on tick', () => {
      const before = evolver.getEpoch();
      const timestamp = Date.now();

      const after = evolver.tick(timestamp);

      expect(after.updated_at).toBe(timestamp);
      // Epoch should have changed slightly
      expect(after.epoch_id).toBe(before.epoch_id); // ID stays same within epoch
    });

    it('should produce deterministic results for same timestamp', () => {
      const timestamp = 1706140800000; // Fixed timestamp

      const evolver1 = new EpochEvolver();
      const evolver2 = new EpochEvolver();

      const result1 = evolver1.tick(timestamp);
      const result2 = evolver2.tick(timestamp);

      expect(result1.geometry_bias.curves_vs_angles).toBe(result2.geometry_bias.curves_vs_angles);
      expect(result1.mood.energy).toBe(result2.mood.energy);
    });

    it('should include updated signals', () => {
      const epoch = evolver.tick();

      expect(epoch.signals.lunar_phase).toBeGreaterThanOrEqual(0);
      expect(epoch.signals.lunar_phase).toBeLessThanOrEqual(1);
      expect(epoch.signals.time_of_day).toBeDefined();
    });

    it('should keep values within valid ranges', () => {
      // Run multiple ticks to test boundary conditions
      for (let i = 0; i < 10; i++) {
        const epoch = evolver.tick(Date.now() + i * 300000);

        // Mood values
        expect(epoch.mood.light_dark).toBeGreaterThanOrEqual(0);
        expect(epoch.mood.light_dark).toBeLessThanOrEqual(1);
        expect(epoch.mood.energy).toBeGreaterThanOrEqual(0);
        expect(epoch.mood.energy).toBeLessThanOrEqual(1);
        expect(epoch.mood.tempo_bpm).toBeGreaterThanOrEqual(40);
        expect(epoch.mood.tempo_bpm).toBeLessThanOrEqual(120);

        // Geometry values
        expect(epoch.geometry_bias.curves_vs_angles).toBeGreaterThanOrEqual(0);
        expect(epoch.geometry_bias.curves_vs_angles).toBeLessThanOrEqual(1);
        expect(epoch.geometry_bias.density).toBeGreaterThanOrEqual(0);
        expect(epoch.geometry_bias.density).toBeLessThanOrEqual(1);

        // Style weights should sum to ~1
        const weightSum = Object.values(epoch.geometry_bias.style_weights).reduce((a, b) => a + b, 0);
        expect(weightSum).toBeCloseTo(1, 5);
      }
    });
  });

  describe('keyframe anchoring', () => {
    it('should blend toward keyframe when set', () => {
      const evolver = new EpochEvolver(undefined, { anchorBlend: 0.5 });

      const keyframe = {
        epoch_id: 'keyframe-epoch',
        epoch_name: 'KEYFRAME',
        palette: {
          primary: '#ff0000',
          secondary: '#00ff00',
          accent: '#0000ff',
          void: '#000000',
          glow: '#ff000066',
        },
        geometry_bias: {
          curves_vs_angles: 1.0,
          density: 1.0,
          symmetry_preference: 1.0,
          style_weights: { gothic: 1, circuit: 0, runic: 0, organic: 0 },
        },
        mood: {
          light_dark: 1.0,
          energy: 1.0,
          tempo_bpm: 120,
        },
        start_date: new Date(),
        end_date: new Date(Date.now() + 86400000),
      };

      evolver.setKeyframe(keyframe);
      const epoch = evolver.tick();

      // Should have moved toward keyframe values
      expect(epoch.geometry_bias.curves_vs_angles).toBeGreaterThan(0.5);
      expect(epoch.mood.energy).toBeGreaterThan(0.5);
    });
  });

  describe('collective metrics influence', () => {
    it('should adjust based on collective activity', () => {
      const evolver = new EpochEvolver(undefined, { influenceWeight: 0.5 });

      evolver.setCollectiveMetrics({
        creations_24h: 1000,
        dominant_traits: ['eye', 'spiral'],
        average_energy: 0.9,
      });

      const epoch = evolver.tick();

      // Energy should be influenced toward higher activity
      expect(epoch.mood.energy).toBeGreaterThan(0.4);
    });
  });

  describe('global evolver', () => {
    it('should create and return singleton', () => {
      const evolver1 = getGlobalEvolver();
      const evolver2 = getGlobalEvolver();

      expect(evolver1).toBe(evolver2);
    });

    it('should allow reinitialization', () => {
      const customEpoch: EpochState = {
        ...DEFAULT_EPOCH,
        epoch_id: 'reinitialized',
        updated_at: Date.now(),
        next_major_shift: Date.now() + 86400000,
      };

      initializeGlobalEvolver(customEpoch);
      const evolver = getGlobalEvolver();

      expect(evolver.getEpoch().epoch_id).toBe('reinitialized');
    });
  });
});
