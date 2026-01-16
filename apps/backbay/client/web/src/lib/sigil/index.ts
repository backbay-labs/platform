/**
 * Sigil Generation Library
 * Main exports for the Baia algorithmic art system
 */

export * from './types';
export * from './prng';
export * from './hash';
export * from './geometry';
export * from './traits';

import { generateSigilGeometry } from './geometry';
import { detectTraits, calculateRarity, generateSigilId } from './traits';
import { intentionToSeedSync, randomSeed } from './hash';
import type { Sigil, SigilGenerationParams } from './types';

/**
 * Generate a complete sigil from parameters
 */
export function generateSigil(params: SigilGenerationParams): Sigil {
  const {
    intention,
    style,
    complexity,
    palette,
    seed: providedSeed,
  } = params;

  // Determine seed
  const seed = providedSeed || (intention ? intentionToSeedSync(intention) : randomSeed());

  // Generate geometry
  const geometry = generateSigilGeometry({
    ...params,
    seed,
  });

  // Detect traits
  const traits = detectTraits(geometry, seed, style, complexity);

  // Calculate rarity
  const rarity = calculateRarity(traits);

  // Create sigil object
  return {
    id: generateSigilId(seed),
    seed,
    intention,
    style,
    complexity,
    palette,
    geometry,
    traits,
    rarity,
    createdAt: new Date(),
  };
}

/**
 * Regenerate sigil with same seed but different parameters
 */
export function regenerateSigil(
  sigil: Sigil,
  updates: Partial<Pick<SigilGenerationParams, 'style' | 'complexity' | 'palette'>>
): Sigil {
  return generateSigil({
    intention: sigil.intention,
    style: updates.style ?? sigil.style,
    complexity: updates.complexity ?? sigil.complexity,
    palette: updates.palette ?? sigil.palette,
    seed: sigil.seed,
  });
}
