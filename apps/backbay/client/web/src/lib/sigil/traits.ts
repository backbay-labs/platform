/**
 * Sigil Trait Detection and Rarity Calculation
 * Analyzes generated geometry to detect emergent properties
 */

import { createPRNG } from './prng';
import { seedToNumber } from './hash';
import type {
  SigilGeometry,
  SigilTraits,
  SigilStyle,
  SymmetryType,
  SpecialElement,
  RarityTier,
  RARITY_CONFIG,
} from './types';

/**
 * Detect traits from sigil geometry and seed
 */
export function detectTraits(
  geometry: SigilGeometry,
  seed: string,
  style: SigilStyle,
  complexity: number
): SigilTraits {
  const rng = createPRNG(seedToNumber(seed) + 7919); // Offset for trait randomness

  // Count elements
  const glyphCount = geometry.paths.filter(p => p.type === 'glyph').length;
  const nodeCount = geometry.nodes.length;

  // Detect structural features
  const hasInnerCircle = geometry.paths.some(p =>
    p.id.includes('concentric') || p.id.includes('inner') || p.id.includes('seed')
  );

  const hasOuterRing = geometry.paths.some(p =>
    p.id.includes('outer') || p.id.includes('ring') || p.id.includes('frame')
  );

  const hasRunicMarks = style === 'runic' || (
    geometry.nodes.some(n => n.type === 'rune') ||
    geometry.paths.some(p => p.id.includes('arm') || p.id.includes('bar'))
  );

  const hasConcentric = geometry.paths.filter(p =>
    p.id.includes('concentric') || p.type === 'circle'
  ).length >= 2;

  // Detect symmetry
  const symmetry = detectSymmetry(geometry, rng);

  // Special elements (rare, seed-based)
  const specialElement = detectSpecialElement(seed, style, complexity, rng);

  return {
    symmetry,
    glyphCount,
    nodeCount,
    hasInnerCircle,
    hasOuterRing,
    hasRunicMarks,
    hasConcentric,
    specialElement,
  };
}

/**
 * Detect symmetry type from geometry patterns
 */
function detectSymmetry(geometry: SigilGeometry, rng: typeof createPRNG extends (...args: any) => infer R ? R : never): SymmetryType {
  const pathCount = geometry.paths.length;
  const nodeCount = geometry.nodes.length;

  // Check for radial patterns by analyzing path IDs and counts
  const rayPaths = geometry.paths.filter(p => p.id.includes('ray') || p.id.includes('petal'));
  const rayCount = rayPaths.length;

  if (rayCount >= 8 && nodeCount >= 8) {
    // High symmetry
    if (rng.bool(0.1)) return 'perfect'; // 10% of 8-fold becomes perfect
    return 'radial8';
  }

  if (rayCount >= 6 || pathCount >= 12) {
    return 'radial6';
  }

  if (rayCount >= 4 || pathCount >= 8) {
    return 'radial4';
  }

  // Check for bilateral (vertical spine patterns)
  const hasSpine = geometry.paths.some(p => p.id.includes('spine'));
  if (hasSpine) {
    return 'bilateral';
  }

  // Default based on structure
  if (pathCount > 6) {
    return rng.pick(['bilateral', 'radial4', 'none']);
  }

  return 'none';
}

/**
 * Detect special elements (rare, ~5% each)
 */
function detectSpecialElement(
  seed: string,
  style: SigilStyle,
  complexity: number,
  rng: typeof createPRNG extends (...args: any) => infer R ? R : never
): SpecialElement | undefined {
  // Base probability increases with complexity
  const baseProb = 0.03 + (complexity / 100);

  // Style affinities - each style has preferred special elements
  const styleAffinities: Record<SigilStyle, SpecialElement[]> = {
    gothic: ['eye', 'crown', 'star'],
    circuit: ['void', 'star'],
    runic: ['flame', 'eye'],
    organic: ['spiral', 'flame'],
    crystalline: ['star', 'spiral', 'crown'],  // Ice/crystal: radiant, geometric
    abyssal: ['void', 'eye'],                   // Deep/dark: mysterious, watching
    celestial: ['crown', 'star', 'spiral'],    // Heavenly: divine, luminous
    spectral: ['eye', 'void', 'flame'],        // Ghostly: ethereal, haunting
  };

  const preferredElements = styleAffinities[style];

  // Roll for each possible element
  const elements: SpecialElement[] = ['eye', 'spiral', 'star', 'void', 'flame', 'crown'];

  for (const element of elements) {
    const isPreferred = preferredElements.includes(element);
    const probability = isPreferred ? baseProb * 1.5 : baseProb;

    if (rng.bool(probability)) {
      return element;
    }
  }

  return undefined;
}

/**
 * Calculate rarity tier from traits
 */
export function calculateRarity(traits: SigilTraits): RarityTier {
  let traitCount = 0;

  // Count boolean traits
  if (traits.hasInnerCircle) traitCount++;
  if (traits.hasOuterRing) traitCount++;
  if (traits.hasRunicMarks) traitCount++;
  if (traits.hasConcentric) traitCount++;

  // Symmetry contributes
  const symmetryValue: Record<SymmetryType, number> = {
    none: 0,
    bilateral: 0.5,
    radial4: 1,
    radial6: 1.5,
    radial8: 2,
    perfect: 3,
  };
  traitCount += symmetryValue[traits.symmetry];

  // Special element is significant
  if (traits.specialElement) {
    traitCount += 2;
  }

  // High glyph/node counts contribute
  if (traits.glyphCount >= 8) traitCount += 0.5;
  if (traits.nodeCount >= 10) traitCount += 0.5;

  // Determine tier
  if (traits.symmetry === 'perfect' && traits.specialElement) {
    return 'mythic';
  }

  if (traitCount >= 5) return 'legendary';
  if (traitCount >= 3.5) return 'rare';
  if (traitCount >= 2) return 'uncommon';

  return 'common';
}

/**
 * Get trait descriptions for display
 */
export function getTraitDescriptions(traits: SigilTraits): string[] {
  const descriptions: string[] = [];

  // Symmetry
  const symmetryNames: Record<SymmetryType, string> = {
    none: 'Asymmetric',
    bilateral: 'Bilateral Symmetry',
    radial4: 'Fourfold Symmetry',
    radial6: 'Sixfold Symmetry',
    radial8: 'Eightfold Symmetry',
    perfect: 'Perfect Symmetry',
  };
  if (traits.symmetry !== 'none') {
    descriptions.push(symmetryNames[traits.symmetry]);
  }

  // Structural features
  if (traits.hasInnerCircle) descriptions.push('Inner Circle');
  if (traits.hasOuterRing) descriptions.push('Outer Ring');
  if (traits.hasRunicMarks) descriptions.push('Runic Marks');
  if (traits.hasConcentric) descriptions.push('Concentric Rings');

  // Special element
  if (traits.specialElement) {
    const elementNames: Record<SpecialElement, string> = {
      eye: 'The Eye',
      spiral: 'Golden Spiral',
      star: 'Star of Power',
      void: 'Void Gate',
      flame: 'Sacred Flame',
      crown: 'Crown of Light',
    };
    descriptions.push(elementNames[traits.specialElement]);
  }

  // Counts
  descriptions.push(`${traits.glyphCount} Glyphs`);
  descriptions.push(`${traits.nodeCount} Nodes`);

  return descriptions;
}

/**
 * Generate a unique sigil ID
 */
export function generateSigilId(seed: string): string {
  const timestamp = Date.now().toString(36);
  const seedPart = seed.slice(0, 6);
  return `sigil-${seedPart}-${timestamp}`;
}
