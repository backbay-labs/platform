import { describe, it, expect } from 'vitest';
import { createRarityLayerMixer, RarityLayerMixerConfig } from '../layers';
import { RARITY_AUDIO_CONFIG } from '../types';

describe('Rarity Layer Mixer', () => {
  const baseConfig: RarityLayerMixerConfig = {
    rarity: 'common',
    style: 'gothic',
    seed: 'test-seed',
  };

  it('should only create layers allowed by rarity', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'common',
    });

    expect(mixer.activeLayers).toEqual(['seed_drone']);
  });

  it('should unlock trait_texture for uncommon', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'uncommon',
    });

    expect(mixer.activeLayers).toContain('seed_drone');
    expect(mixer.activeLayers).toContain('trait_texture');
    expect(mixer.activeLayers).not.toContain('shimmer');
  });

  it('should unlock shimmer for rare', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'rare',
    });

    expect(mixer.activeLayers).toContain('shimmer');
    expect(mixer.activeLayers).not.toContain('lfo_movement');
  });

  it('should unlock lfo_movement for legendary', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'legendary',
    });

    expect(mixer.activeLayers).toContain('lfo_movement');
    expect(mixer.activeLayers).not.toContain('epoch_atmosphere');
  });

  it('should unlock all layers for mythic', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'mythic',
    });

    expect(mixer.activeLayers).toEqual(RARITY_AUDIO_CONFIG.mythic.layers);
    expect(mixer.activeLayers).toContain('epoch_atmosphere');
  });

  it('should provide individual layer volume control', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'legendary',
    });

    expect(mixer.getLayerVolume('seed_drone')).toBeDefined();
    expect(typeof mixer.getLayerVolume('seed_drone')).toBe('number');
  });

  it('should allow setting layer volume', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'legendary',
    });

    mixer.setLayerVolume('seed_drone', 0.8);
    expect(mixer.getLayerVolume('seed_drone')).toBe(0.8);
  });

  it('should clamp volume to valid range', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'legendary',
    });

    mixer.setLayerVolume('seed_drone', 1.5);
    expect(mixer.getLayerVolume('seed_drone')).toBe(1);

    mixer.setLayerVolume('seed_drone', -0.5);
    expect(mixer.getLayerVolume('seed_drone')).toBe(0);
  });

  it('should apply volume multiplier from rarity', () => {
    const commonMixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'common',
    });

    const mythicMixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'mythic',
    });

    expect(mythicMixer.masterVolume).toBeGreaterThan(commonMixer.masterVolume);
  });

  it('should allow muting individual layers', () => {
    const mixer = createRarityLayerMixer({
      ...baseConfig,
      rarity: 'legendary',
    });

    const originalVolume = mixer.getLayerVolume('seed_drone');
    mixer.muteLayer('seed_drone', true);
    expect(mixer.getLayerVolume('seed_drone')).toBe(0);

    mixer.muteLayer('seed_drone', false);
    expect(mixer.getLayerVolume('seed_drone')).toBe(originalVolume);
  });
});
