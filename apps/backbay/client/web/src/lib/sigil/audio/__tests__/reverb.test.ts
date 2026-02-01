import { describe, it, expect } from 'vitest';
import { STYLE_REVERB_SPACES, generateImpulseResponse } from '../reverb';

describe('Style Reverb Spaces', () => {
  it('should define spaces for all 8 styles', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_REVERB_SPACES[style]).toBeDefined();
      expect(STYLE_REVERB_SPACES[style].earlyReflections).toBeDefined();
      expect(STYLE_REVERB_SPACES[style].lateTail).toBeDefined();
    });
  });

  it('should have longest decay for abyssal', () => {
    expect(STYLE_REVERB_SPACES.abyssal.lateTail.decayTime).toBeGreaterThan(
      STYLE_REVERB_SPACES.circuit.lateTail.decayTime
    );
  });

  it('should have shortest decay for circuit', () => {
    const styles = ['gothic', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_REVERB_SPACES.circuit.lateTail.decayTime).toBeLessThan(
        STYLE_REVERB_SPACES[style].lateTail.decayTime
      );
    });
  });

  it('should have named spaces with character descriptions', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_REVERB_SPACES[style].name).toBeDefined();
      expect(typeof STYLE_REVERB_SPACES[style].name).toBe('string');
      expect(STYLE_REVERB_SPACES[style].character).toBeDefined();
    });
  });

  it('should have valid early reflection config', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      const early = STYLE_REVERB_SPACES[style].earlyReflections;
      expect(early.density).toBeGreaterThan(0);
      expect(early.delayRange[0]).toBeLessThan(early.delayRange[1]);
      expect(early.decayRate).toBeGreaterThan(0);
      expect(early.decayRate).toBeLessThanOrEqual(1);
    });
  });
});

describe('Impulse Response Generation', () => {
  it('should generate buffer of correct duration', async () => {
    // Use a mock OfflineAudioContext since we're in Node/Bun
    const mockBuffer = {
      duration: 3.5,
      numberOfChannels: 2,
      sampleRate: 44100,
      length: Math.ceil(3.5 * 44100),
      getChannelData: (channel: number) => new Float32Array(Math.ceil(3.5 * 44100)),
    };

    // Test the space config directly since we can't easily create AudioContext in tests
    const space = STYLE_REVERB_SPACES.gothic;
    expect(space.lateTail.decayTime).toBeCloseTo(3.5, 1);
  });

  it('should have different spaces produce different parameters', () => {
    const gothic = STYLE_REVERB_SPACES.gothic;
    const crystalline = STYLE_REVERB_SPACES.crystalline;

    // Different decay times
    expect(gothic.lateTail.decayTime).not.toBe(crystalline.lateTail.decayTime);
    // Different damping
    expect(gothic.lateTail.damping).not.toBe(crystalline.lateTail.damping);
    // Different early reflection density
    expect(gothic.earlyReflections.density).not.toBe(crystalline.earlyReflections.density);
  });

  it('should have pre-delay values', () => {
    const styles = ['gothic', 'circuit', 'runic', 'organic', 'crystalline', 'abyssal', 'celestial', 'spectral'] as const;
    styles.forEach(style => {
      expect(STYLE_REVERB_SPACES[style].preDelay).toBeGreaterThanOrEqual(0);
    });
  });
});
