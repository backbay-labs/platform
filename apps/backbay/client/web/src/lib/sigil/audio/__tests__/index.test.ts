import { describe, it, expect } from 'vitest';
import * as audioModule from '../index';

describe('audio module exports', () => {
  it('should export type definitions', () => {
    expect(audioModule.SYMMETRY_INTERVALS).toBeDefined();
    expect(audioModule.ELEMENT_TIMBRES).toBeDefined();
    expect(audioModule.STYLE_AUDIO_PROFILES).toBeDefined();
    expect(audioModule.RARITY_AUDIO_BOOSTS).toBeDefined();
  });

  it('should export seed synthesizer functions', () => {
    expect(audioModule.seedToBaseFrequency).toBeTypeOf('function');
    expect(audioModule.seedToAudioParams).toBeTypeOf('function');
    expect(audioModule.createSynthChain).toBeTypeOf('function');
  });

  it('should export trait texture functions', () => {
    expect(audioModule.getSymmetryModulation).toBeTypeOf('function');
    expect(audioModule.getElementModulation).toBeTypeOf('function');
    expect(audioModule.getRarityBoost).toBeTypeOf('function');
    expect(audioModule.buildTraitModulation).toBeTypeOf('function');
    expect(audioModule.applyTraitModulation).toBeTypeOf('function');
  });

  it('should allow type imports via module', () => {
    // Type-only test - these imports should work
    type SeedParams = audioModule.SeedAudioParams;
    type AudioState = audioModule.SigilAudioState;
    type TraitMod = audioModule.TraitModulation;

    // Type assertions (won't run, just compile check)
    const _testParams: SeedParams = {
      baseFrequency: 440,
      harmonics: [440],
      envelope: { attack: 0, decay: 0, sustain: 0, release: 0 },
      filterCutoff: 1000,
      filterResonance: 0.5,
    };

    expect(_testParams.baseFrequency).toBe(440);
  });
});
