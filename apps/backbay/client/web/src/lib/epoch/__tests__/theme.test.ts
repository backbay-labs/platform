/**
 * Epoch Theme Tests
 */

import { describe, it, expect, beforeEach } from 'bun:test';
import {
  deriveTypography,
  deriveMotion,
  deriveEffects,
  generateEpochTheme,
  epochThemeToCssVariables,
} from '../theme';
import { createDefaultEpoch, type EpochState } from '../types';

describe('Epoch Theme', () => {
  let defaultEpoch: EpochState;

  beforeEach(() => {
    defaultEpoch = createDefaultEpoch();
  });

  describe('deriveTypography', () => {
    it('should return valid typography settings', () => {
      const typography = deriveTypography(defaultEpoch);

      expect(typography.fontFamily).toBeDefined();
      expect(typography.displayFont).toBeDefined();
      expect(typography.fontWeight).toBeGreaterThanOrEqual(100);
      expect(typography.fontWeight).toBeLessThanOrEqual(900);
      expect(typography.letterSpacing).toMatch(/-?\d+\.?\d*em/);
      expect(typography.lineHeight).toBeGreaterThan(1);
    });

    it('should use darker fonts for dark epochs', () => {
      const darkEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, light_dark: 0.1 },
      };

      const typography = deriveTypography(darkEpoch);

      expect(typography.fontFamily).toContain('Mono');
    });

    it('should use energetic fonts for high energy epochs', () => {
      const energeticEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, energy: 0.9 },
      };

      const typography = deriveTypography(energeticEpoch);

      expect(typography.fontWeight).toBeGreaterThan(500);
    });
  });

  describe('deriveMotion', () => {
    it('should return valid motion settings', () => {
      const motion = deriveMotion(defaultEpoch);

      expect(motion.easing).toContain('cubic-bezier');
      expect(motion.duration).toMatch(/\d+ms/);
      expect(motion.intensity).toBeGreaterThanOrEqual(0);
      expect(motion.intensity).toBeLessThanOrEqual(1);
      expect(motion.staggerDelay).toMatch(/\d+ms/);
    });

    it('should have shorter duration for faster tempos', () => {
      const fastEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, tempo_bpm: 120 },
      };
      const slowEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, tempo_bpm: 40 },
      };

      const fastMotion = deriveMotion(fastEpoch);
      const slowMotion = deriveMotion(slowEpoch);

      const fastDuration = parseInt(fastMotion.duration);
      const slowDuration = parseInt(slowMotion.duration);

      expect(fastDuration).toBeLessThan(slowDuration);
    });

    it('should have snappier easing for high energy', () => {
      const energeticEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, energy: 0.9 },
      };

      const motion = deriveMotion(energeticEpoch);

      // Snappy easing has lower y value at x=0.2
      expect(motion.easing).toContain('0.4, 0, 0.2, 1');
    });
  });

  describe('deriveEffects', () => {
    it('should return valid effect settings', () => {
      const effects = deriveEffects(defaultEpoch);

      expect(effects.blur).toBeGreaterThanOrEqual(0);
      expect(effects.glow).toBeGreaterThanOrEqual(0);
      expect(effects.grain).toBeGreaterThanOrEqual(0);
      expect(effects.grain).toBeLessThanOrEqual(1);
      expect(effects.vignette).toBeGreaterThanOrEqual(0);
      expect(effects.vignette).toBeLessThanOrEqual(1);
    });

    it('should have more blur for darker epochs', () => {
      const darkEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, light_dark: 0.1 },
      };
      const lightEpoch = {
        ...defaultEpoch,
        mood: { ...defaultEpoch.mood, light_dark: 0.9 },
      };

      const darkEffects = deriveEffects(darkEpoch);
      const lightEffects = deriveEffects(lightEpoch);

      expect(darkEffects.blur).toBeGreaterThan(lightEffects.blur);
    });

    it('should have more glow near full moon', () => {
      const fullMoonEpoch = {
        ...defaultEpoch,
        signals: { ...defaultEpoch.signals, lunar_phase: 0.5 },
      };
      const newMoonEpoch = {
        ...defaultEpoch,
        signals: { ...defaultEpoch.signals, lunar_phase: 0 },
      };

      const fullMoonEffects = deriveEffects(fullMoonEpoch);
      const newMoonEffects = deriveEffects(newMoonEpoch);

      expect(fullMoonEffects.glow).toBeGreaterThan(newMoonEffects.glow);
    });
  });

  describe('generateEpochTheme', () => {
    it('should return complete theme object', () => {
      const theme = generateEpochTheme(defaultEpoch);

      expect(theme.typography).toBeDefined();
      expect(theme.motion).toBeDefined();
      expect(theme.effects).toBeDefined();
    });
  });

  describe('epochThemeToCssVariables', () => {
    it('should generate CSS variables for all theme properties', () => {
      const theme = generateEpochTheme(defaultEpoch);
      const vars = epochThemeToCssVariables(theme);

      // Typography vars
      expect(vars['--epoch-font-family']).toBeDefined();
      expect(vars['--epoch-font-display']).toBeDefined();
      expect(vars['--epoch-font-weight']).toBeDefined();
      expect(vars['--epoch-letter-spacing']).toBeDefined();
      expect(vars['--epoch-line-height']).toBeDefined();

      // Motion vars
      expect(vars['--epoch-easing']).toBeDefined();
      expect(vars['--epoch-duration']).toBeDefined();
      expect(vars['--epoch-intensity']).toBeDefined();
      expect(vars['--epoch-stagger-delay']).toBeDefined();

      // Effect vars
      expect(vars['--epoch-blur']).toBeDefined();
      expect(vars['--epoch-glow-radius']).toBeDefined();
      expect(vars['--epoch-grain']).toBeDefined();
      expect(vars['--epoch-vignette']).toBeDefined();
    });

    it('should format values correctly for CSS', () => {
      const theme = generateEpochTheme(defaultEpoch);
      const vars = epochThemeToCssVariables(theme);

      expect(vars['--epoch-blur']).toMatch(/\d+px/);
      expect(vars['--epoch-glow-radius']).toMatch(/\d+px/);
      expect(vars['--epoch-duration']).toMatch(/\d+ms/);
    });
  });
});
