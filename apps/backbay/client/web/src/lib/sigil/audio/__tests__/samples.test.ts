import { describe, it, expect } from 'vitest';
import {
  generateFallbackTexture,
  STYLE_TEXTURE_CONFIGS,
  type TextureType
} from '../samples';

describe('Style Texture Configs', () => {
  it('should define configs for all 8 styles', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_TEXTURE_CONFIGS[style]).toBeDefined();
      expect(STYLE_TEXTURE_CONFIGS[style].type).toBeDefined();
      expect(STYLE_TEXTURE_CONFIGS[style].filterFreq).toBeGreaterThan(0);
      expect(STYLE_TEXTURE_CONFIGS[style].duration).toBeGreaterThan(0);
    });
  });

  it('should have varied texture types', () => {
    const types = new Set(Object.values(STYLE_TEXTURE_CONFIGS).map(c => c.type));
    expect(types.size).toBeGreaterThan(1);
  });

  it('should have abyssal with longest duration', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_TEXTURE_CONFIGS.abyssal.duration).toBeGreaterThanOrEqual(
        STYLE_TEXTURE_CONFIGS[style].duration
      );
    });
  });

  it('should have circuit with shortest duration', () => {
    const styles = ['gothic', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_TEXTURE_CONFIGS.circuit.duration).toBeLessThanOrEqual(
        STYLE_TEXTURE_CONFIGS[style].duration
      );
    });
  });
});

describe('Generative Fallback Textures', () => {
  // Note: We can't easily create AudioContext in tests, so we test the config layer
  it('should have valid noise color for each style', () => {
    const validColors = ['white', 'pink', 'brown'];
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;

    styles.forEach(style => {
      expect(validColors).toContain(STYLE_TEXTURE_CONFIGS[style].noiseColor);
    });
  });

  it('should have modulation rates appropriate for style', () => {
    // Circuit should be fast, abyssal should be slow
    expect(STYLE_TEXTURE_CONFIGS.circuit.modulationRate).toBeGreaterThan(
      STYLE_TEXTURE_CONFIGS.abyssal.modulationRate
    );
  });

  it('should have filter frequencies appropriate for style', () => {
    // Crystalline should be bright (high freq), abyssal should be dark (low freq)
    expect(STYLE_TEXTURE_CONFIGS.crystalline.filterFreq).toBeGreaterThan(
      STYLE_TEXTURE_CONFIGS.abyssal.filterFreq
    );
  });

  it('should have different texture types for different sonic characters', () => {
    // Crystalline should be bell-like, abyssal should be drone
    expect(STYLE_TEXTURE_CONFIGS.crystalline.type).toBe('bell');
    expect(STYLE_TEXTURE_CONFIGS.abyssal.type).toBe('drone');
  });
});
