import { describe, it, expect } from 'vitest';
import {
  calculateHarmonicPanPositions,
  calculateLayerPanZones,
} from '../stereo';

describe('Harmonic Pan Distribution', () => {
  it('should center the fundamental', () => {
    const positions = calculateHarmonicPanPositions(4, 'bilateral', 'rare');
    expect(positions[0]).toBe(0); // fundamental centered
  });

  it('should alternate left/right for harmonics', () => {
    const positions = calculateHarmonicPanPositions(4, 'bilateral', 'legendary');
    expect(positions[1]).toBeLessThan(0);  // 2nd harmonic left
    expect(positions[2]).toBeGreaterThan(0); // 3rd harmonic right
  });

  it('should return mono for common rarity', () => {
    const positions = calculateHarmonicPanPositions(4, 'bilateral', 'common');
    expect(positions.every(p => p === 0)).toBe(true);
  });

  it('should apply symmetry spread multiplier', () => {
    const widePan = calculateHarmonicPanPositions(4, 'none', 'legendary');
    const narrowPan = calculateHarmonicPanPositions(4, 'perfect', 'legendary');

    // "none" symmetry has higher panSpread (1.2) than "perfect" (0.2)
    expect(Math.abs(widePan[1])).toBeGreaterThan(Math.abs(narrowPan[1]));
  });

  it('should increase width with rarity', () => {
    const rarePan = calculateHarmonicPanPositions(4, 'bilateral', 'rare');
    const mythicPan = calculateHarmonicPanPositions(4, 'bilateral', 'mythic');

    // Mythic has stereoWidth 1.0, rare has 0.3
    expect(Math.abs(mythicPan[1])).toBeGreaterThan(Math.abs(rarePan[1]));
  });

  it('should generate correct number of positions', () => {
    const positions = calculateHarmonicPanPositions(6, 'bilateral', 'legendary');
    expect(positions).toHaveLength(6);
  });
});

describe('Layer Pan Zones', () => {
  it('should place seed drone near center', () => {
    const zones = calculateLayerPanZones('legendary');
    expect(zones.seed_drone.center).toBe(0);
    expect(zones.seed_drone.width).toBeLessThan(0.3);
  });

  it('should place shimmer wide', () => {
    const zones = calculateLayerPanZones('legendary');
    expect(zones.shimmer.width).toBeGreaterThan(0.3);
  });

  it('should have zero width for inactive layers', () => {
    const zones = calculateLayerPanZones('common');
    // Common only has seed_drone active
    expect(zones.trait_texture.width).toBe(0);
    expect(zones.shimmer.width).toBe(0);
  });

  it('should scale width with rarity', () => {
    const rareZones = calculateLayerPanZones('rare');
    const mythicZones = calculateLayerPanZones('mythic');

    expect(mythicZones.shimmer.width).toBeGreaterThan(rareZones.shimmer.width);
  });

  it('should define all layer zones', () => {
    const zones = calculateLayerPanZones('mythic');
    expect(zones.seed_drone).toBeDefined();
    expect(zones.trait_texture).toBeDefined();
    expect(zones.shimmer).toBeDefined();
    expect(zones.lfo_movement).toBeDefined();
    expect(zones.epoch_atmosphere).toBeDefined();
  });

  it('should have LFO rates for each zone', () => {
    const zones = calculateLayerPanZones('mythic');
    expect(zones.seed_drone.lfoRate).toBeGreaterThan(0);
    expect(zones.epoch_atmosphere.lfoRate).toBeGreaterThan(0);
  });
});
