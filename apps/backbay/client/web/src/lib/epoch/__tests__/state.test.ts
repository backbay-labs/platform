import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getCurrentEpoch,
  getEpochSnapshot,
  hashEpochState,
  interpolateEpochProgress,
} from '../state';
import { createDefaultEpoch } from '../types';
import type { EpochState } from '../types';

describe('Epoch State Utilities', () => {
  describe('getCurrentEpoch', () => {
    it('should return a valid epoch state', () => {
      const epoch = getCurrentEpoch();
      expect(epoch).toBeDefined();
      expect(epoch.epoch_id).toBeDefined();
      expect(epoch.palette).toBeDefined();
      expect(epoch.mood).toBeDefined();
    });

    it('should return consistent epoch for same time period', () => {
      const epoch1 = getCurrentEpoch();
      const epoch2 = getCurrentEpoch();
      expect(epoch1.epoch_id).toBe(epoch2.epoch_id);
    });
  });

  describe('getEpochSnapshot', () => {
    it('should return immutable snapshot', () => {
      const epoch = createDefaultEpoch();
      const snapshot = getEpochSnapshot(epoch);

      // Verify it's a different object
      expect(snapshot).not.toBe(epoch);
      expect(snapshot.palette).not.toBe(epoch.palette);

      // Verify values match
      expect(snapshot.epoch_id).toBe(epoch.epoch_id);
      expect(snapshot.palette.primary).toBe(epoch.palette.primary);
    });

    it('should deep clone nested objects', () => {
      const epoch = createDefaultEpoch();
      const snapshot = getEpochSnapshot(epoch);

      // Modify original
      epoch.palette.primary = '#ff0000';
      epoch.geometry_bias.density = 0.9;

      // Snapshot should be unchanged
      expect(snapshot.palette.primary).not.toBe('#ff0000');
      expect(snapshot.geometry_bias.density).not.toBe(0.9);
    });

    it('should preserve timestamp', () => {
      const epoch = createDefaultEpoch();
      const snapshot = getEpochSnapshot(epoch);
      expect(snapshot.updated_at).toBe(epoch.updated_at);
    });
  });

  describe('hashEpochState', () => {
    it('should return consistent hash for same state', () => {
      const epoch = createDefaultEpoch();
      const hash1 = hashEpochState(epoch);
      const hash2 = hashEpochState(epoch);
      expect(hash1).toBe(hash2);
    });

    it('should return different hash for different states', () => {
      const epoch1 = createDefaultEpoch();
      const epoch2 = createDefaultEpoch();
      epoch2.epoch_id = 'different-epoch';

      const hash1 = hashEpochState(epoch1);
      const hash2 = hashEpochState(epoch2);
      expect(hash1).not.toBe(hash2);
    });

    it('should return 0x-prefixed hex string', () => {
      const epoch = createDefaultEpoch();
      const hash = hashEpochState(epoch);
      expect(hash).toMatch(/^0x[0-9a-f]+$/i);
    });

    it('should be sensitive to palette changes', () => {
      const epoch1 = createDefaultEpoch();
      const epoch2 = createDefaultEpoch();
      epoch2.palette.primary = '#ffffff';

      expect(hashEpochState(epoch1)).not.toBe(hashEpochState(epoch2));
    });

    it('should be sensitive to mood changes', () => {
      const epoch1 = createDefaultEpoch();
      const epoch2 = createDefaultEpoch();
      epoch2.mood.tempo_bpm = 120;

      expect(hashEpochState(epoch1)).not.toBe(hashEpochState(epoch2));
    });
  });

  describe('interpolateEpochProgress', () => {
    it('should return 0 at epoch start', () => {
      const epoch = createDefaultEpoch();
      epoch.epoch_day = 1;
      const progress = interpolateEpochProgress(epoch);
      expect(progress).toBeCloseTo(0, 2);
    });

    it('should return close to 1 at epoch end', () => {
      const epoch = createDefaultEpoch();
      epoch.epoch_day = epoch.epoch_total_days;
      const progress = interpolateEpochProgress(epoch);
      expect(progress).toBeCloseTo(1, 2);
    });

    it('should return 0.5 at midpoint', () => {
      const epoch = createDefaultEpoch();
      epoch.epoch_day = Math.floor(epoch.epoch_total_days / 2);
      const progress = interpolateEpochProgress(epoch);
      expect(progress).toBeGreaterThan(0.4);
      expect(progress).toBeLessThan(0.6);
    });

    it('should clamp to valid range', () => {
      const epoch = createDefaultEpoch();
      epoch.epoch_day = 200; // Beyond total
      const progress = interpolateEpochProgress(epoch);
      expect(progress).toBeLessThanOrEqual(1);
      expect(progress).toBeGreaterThanOrEqual(0);
    });
  });
});
