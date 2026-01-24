import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  epochToCssVariables,
  applyEpochTheme,
  CSS_VAR_PREFIX,
  generateEpochGradient,
} from '../css';
import { createDefaultEpoch } from '../types';
import type { EpochState } from '../types';

describe('Epoch CSS Utilities', () => {
  describe('CSS_VAR_PREFIX', () => {
    it('should use baia-epoch prefix', () => {
      expect(CSS_VAR_PREFIX).toBe('--baia-epoch');
    });
  });

  describe('epochToCssVariables', () => {
    it('should generate palette CSS variables', () => {
      const epoch = createDefaultEpoch();
      const vars = epochToCssVariables(epoch);

      expect(vars['--baia-epoch-primary']).toBe(epoch.palette.primary);
      expect(vars['--baia-epoch-secondary']).toBe(epoch.palette.secondary);
      expect(vars['--baia-epoch-accent']).toBe(epoch.palette.accent);
      expect(vars['--baia-epoch-void']).toBe(epoch.palette.void);
      expect(vars['--baia-epoch-glow']).toBe(epoch.palette.glow);
    });

    it('should generate mood CSS variables', () => {
      const epoch = createDefaultEpoch();
      const vars = epochToCssVariables(epoch);

      expect(vars['--baia-epoch-tempo']).toBe(`${epoch.mood.tempo_bpm}bpm`);
      expect(vars['--baia-epoch-energy']).toBe(String(epoch.mood.energy));
      expect(vars['--baia-epoch-light-dark']).toBe(String(epoch.mood.light_dark));
    });

    it('should generate timing CSS variables', () => {
      const epoch = createDefaultEpoch();
      const vars = epochToCssVariables(epoch);

      // Tempo of 60bpm = 1000ms per beat
      const expectedDuration = Math.round(60000 / epoch.mood.tempo_bpm);
      expect(vars['--baia-epoch-beat-duration']).toBe(`${expectedDuration}ms`);
    });

    it('should generate progress CSS variable', () => {
      const epoch = createDefaultEpoch();
      epoch.epoch_day = 45;
      epoch.epoch_total_days = 90;
      const vars = epochToCssVariables(epoch);

      // Day 45 of 90 = ~0.5 progress
      const progress = parseFloat(vars['--baia-epoch-progress']);
      expect(progress).toBeGreaterThan(0.4);
      expect(progress).toBeLessThan(0.6);
    });

    it('should include geometry bias variables', () => {
      const epoch = createDefaultEpoch();
      const vars = epochToCssVariables(epoch);

      expect(vars['--baia-epoch-curves']).toBe(String(epoch.geometry_bias.curves_vs_angles));
      expect(vars['--baia-epoch-density']).toBe(String(epoch.geometry_bias.density));
      expect(vars['--baia-epoch-symmetry']).toBe(String(epoch.geometry_bias.symmetry_preference));
    });
  });

  describe('applyEpochTheme', () => {
    it('should apply CSS variables to document root', () => {
      const epoch = createDefaultEpoch();
      const mockElement = {
        style: {
          setProperty: vi.fn(),
        },
      } as unknown as HTMLElement;

      applyEpochTheme(epoch, mockElement);

      expect(mockElement.style.setProperty).toHaveBeenCalled();
      expect(mockElement.style.setProperty).toHaveBeenCalledWith(
        '--baia-epoch-primary',
        epoch.palette.primary
      );
    });

    it('should apply all palette variables', () => {
      const epoch = createDefaultEpoch();
      const mockSetProperty = vi.fn();
      const mockElement = {
        style: { setProperty: mockSetProperty },
      } as unknown as HTMLElement;

      applyEpochTheme(epoch, mockElement);

      const calls = mockSetProperty.mock.calls.map(c => c[0]);
      expect(calls).toContain('--baia-epoch-primary');
      expect(calls).toContain('--baia-epoch-secondary');
      expect(calls).toContain('--baia-epoch-accent');
      expect(calls).toContain('--baia-epoch-void');
      expect(calls).toContain('--baia-epoch-glow');
    });

    it('should apply to custom element when provided', () => {
      const epoch = createDefaultEpoch();
      const mockSetProperty = vi.fn();
      const element = {
        style: { setProperty: mockSetProperty },
      } as unknown as HTMLElement;

      applyEpochTheme(epoch, element);

      expect(mockSetProperty).toHaveBeenCalledWith(
        '--baia-epoch-primary',
        epoch.palette.primary
      );
    });
  });

  describe('generateEpochGradient', () => {
    it('should generate valid CSS gradient', () => {
      const epoch = createDefaultEpoch();
      const gradient = generateEpochGradient(epoch);

      expect(gradient).toContain('radial-gradient');
      expect(gradient).toContain(epoch.palette.void);
      expect(gradient).toContain(epoch.palette.primary);
    });

    it('should support linear direction', () => {
      const epoch = createDefaultEpoch();
      const gradient = generateEpochGradient(epoch, 'linear', 'to bottom');

      expect(gradient).toContain('linear-gradient');
      expect(gradient).toContain('to bottom');
    });

    it('should include glow color at appropriate position', () => {
      const epoch = createDefaultEpoch();
      const gradient = generateEpochGradient(epoch);

      expect(gradient).toContain(epoch.palette.glow);
    });
  });
});
