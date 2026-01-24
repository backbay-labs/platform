import { describe, it, expect } from 'vitest';
import type { EpochState, EpochPalette, EpochMood, GeometryBias } from '../types';
import { createDefaultEpoch, EPOCH_DEFAULTS } from '../types';

describe('Epoch Types', () => {
  describe('EpochState interface', () => {
    it('should accept valid epoch state', () => {
      const epoch: EpochState = {
        epoch_id: 'void-bloom-2026-q1',
        epoch_name: 'VOID BLOOM',
        epoch_day: 47,
        epoch_total_days: 90,
        palette: {
          primary: '#7b2cbf',
          secondary: '#5a189a',
          accent: '#e0aaff',
          void: '#010100',
          glow: '#7b2cbf66',
        },
        geometry_bias: {
          curves_vs_angles: 0.7,
          density: 0.5,
          symmetry_preference: 0.8,
          style_weights: { gothic: 0.4, circuit: 0.2, runic: 0.3, organic: 0.1 },
        },
        mood: {
          light_dark: 0.2,
          energy: 0.4,
          tempo_bpm: 52,
        },
        signals: {
          lunar_phase: 0.75,
          collective_creations_24h: 1234,
          dominant_traits_24h: ['eye', 'spiral'],
          reality_sentiment: 0.6,
        },
        updated_at: Date.now(),
        next_major_shift: Date.now() + 86400000,
      };
      expect(epoch.epoch_id).toBe('void-bloom-2026-q1');
      expect(epoch.palette.primary).toBe('#7b2cbf');
    });

    it('should enforce required palette fields', () => {
      const palette: EpochPalette = {
        primary: '#ff0000',
        secondary: '#00ff00',
        accent: '#0000ff',
        void: '#000000',
        glow: '#ff000066',
      };
      expect(palette.primary).toMatch(/^#[0-9a-f]{6}$/i);
      expect(palette.glow).toMatch(/^#[0-9a-f]{8}$/i);
    });

    it('should enforce mood constraints', () => {
      const mood: EpochMood = {
        light_dark: 0.5,
        energy: 0.7,
        tempo_bpm: 90,
      };
      expect(mood.light_dark).toBeGreaterThanOrEqual(0);
      expect(mood.light_dark).toBeLessThanOrEqual(1);
      expect(mood.tempo_bpm).toBeGreaterThan(0);
    });

    it('should enforce geometry bias style weights sum', () => {
      const bias: GeometryBias = {
        curves_vs_angles: 0.5,
        density: 0.5,
        symmetry_preference: 0.5,
        style_weights: { gothic: 0.25, circuit: 0.25, runic: 0.25, organic: 0.25 },
      };
      const sum = Object.values(bias.style_weights).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1.0, 5);
    });
  });

  describe('createDefaultEpoch', () => {
    it('should create valid default epoch', () => {
      const epoch = createDefaultEpoch();
      expect(epoch.epoch_id).toBeDefined();
      expect(epoch.palette).toBeDefined();
      expect(epoch.mood.tempo_bpm).toBeGreaterThan(0);
    });

    it('should have valid timestamps', () => {
      const epoch = createDefaultEpoch();
      expect(epoch.updated_at).toBeLessThanOrEqual(Date.now());
      expect(epoch.next_major_shift).toBeGreaterThan(epoch.updated_at);
    });

    it('should have normalized style weights', () => {
      const epoch = createDefaultEpoch();
      const sum = Object.values(epoch.geometry_bias.style_weights).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1.0, 5);
    });
  });

  describe('EPOCH_DEFAULTS', () => {
    it('should have valid default palette', () => {
      expect(EPOCH_DEFAULTS.palette.primary).toMatch(/^#[0-9a-f]{6}$/i);
    });

    it('should have all required palette colors', () => {
      expect(EPOCH_DEFAULTS.palette.primary).toBeDefined();
      expect(EPOCH_DEFAULTS.palette.secondary).toBeDefined();
      expect(EPOCH_DEFAULTS.palette.accent).toBeDefined();
      expect(EPOCH_DEFAULTS.palette.void).toBeDefined();
      expect(EPOCH_DEFAULTS.palette.glow).toBeDefined();
    });

    it('should have valid mood defaults', () => {
      expect(EPOCH_DEFAULTS.mood.tempo_bpm).toBeGreaterThan(30);
      expect(EPOCH_DEFAULTS.mood.tempo_bpm).toBeLessThan(200);
    });
  });
});
