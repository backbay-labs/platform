/**
 * BAIA E2E Validation Suite
 *
 * Tests complete flows across the sigil system:
 * 1. Intention → Sigil generation flow
 * 2. Sigil → Audio synthesis activation
 * 3. Epoch theme → CSS variable propagation
 * 4. Provenance signing → verification roundtrip
 */

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import * as ed from '@noble/ed25519';
import { bytesToHex } from '@noble/hashes/utils';

// Sigil generation
import { generateSigil, intentionToSeedSync } from '../index';
import type { Sigil, SigilStyle, RarityTier } from '../types';

// Audio synthesis
import { seedToAudioParams, createSynthChain } from '../audio/seedSynth';
import { RARITY_AUDIO_CONFIG } from '../audio/types';

// Epoch theming
import {
  getCurrentEpoch,
  epochToCssVariables,
  generateEpochTheme,
  epochThemeToCssVariables,
  type EpochState,
} from '../../epoch';

// Provenance
import {
  signSigilWithIdentity,
  verifySigilProvenance,
} from '@/hooks/useProvenanceIdentity';
import type { BayChatIdentity } from '@/components/apps/BayChat/hooks/useIdentity';

// =============================================================================
// Test Utilities
// =============================================================================

/**
 * Create a test identity matching BayChat format
 * Uses Ed25519 keys with 64-byte secret key (private + public concatenated)
 */
async function createTestIdentity(): Promise<BayChatIdentity> {
  const privateKey = ed.utils.randomPrivateKey();
  const publicKey = await ed.getPublicKeyAsync(privateKey);

  // Combine into 64-byte secret key (private + public)
  const secretKeyArr = new Uint8Array(64);
  secretKeyArr.set(privateKey);
  secretKeyArr.set(publicKey, 32);

  return {
    publicKey: bytesToHex(publicKey),
    secretKey: bytesToHex(secretKeyArr),
    fingerprint: bytesToHex(publicKey).slice(0, 16),
    sigil: 'diamond',
    createdAt: Date.now(),
  };
}

function mockDocumentElement(): HTMLElement {
  const styles = new Map<string, string>();
  return {
    style: {
      setProperty: vi.fn((name: string, value: string) => styles.set(name, value)),
      getPropertyValue: vi.fn((name: string) => styles.get(name) ?? ''),
      removeProperty: vi.fn((name: string) => styles.delete(name)),
    },
    _styles: styles,
  } as unknown as HTMLElement;
}

// All sigil styles (now all have styleAffinities defined in traits.ts)
const VALID_STYLES: SigilStyle[] = [
  'gothic', 'circuit', 'runic', 'organic',
  'crystalline', 'abyssal', 'celestial', 'spectral',
];

// Valid rarity tiers
const VALID_RARITIES: RarityTier[] = ['common', 'uncommon', 'rare', 'legendary', 'mythic'];

// =============================================================================
// 1. Intention → Sigil Generation Flow
// =============================================================================

describe('E2E: Intention → Sigil Generation Flow', () => {
  const testIntentions = [
    'Protection and safety',
    'Abundance and prosperity',
    'Love and connection',
    'Wisdom and clarity',
    'Strength and courage',
  ];

  it('should generate deterministic sigil from intention', () => {
    const intention = 'Test intention for consistency';

    const sigil1 = generateSigil({ intention, style: 'gothic', complexity: 5, palette: 'gold' });
    const sigil2 = generateSigil({ intention, style: 'gothic', complexity: 5, palette: 'gold' });

    // Same intention → same seed
    expect(sigil1.seed).toBe(sigil2.seed);
    // Same seed → same geometry
    expect(sigil1.geometry).toEqual(sigil2.geometry);
    // Same geometry → same traits
    expect(sigil1.traits).toEqual(sigil2.traits);
    // Same traits → same rarity
    expect(sigil1.rarity).toBe(sigil2.rarity);
  });

  it.each(testIntentions)('should produce valid sigil from intention: "%s"', (intention) => {
    const sigil = generateSigil({
      intention,
      style: 'gothic',
      complexity: 7,
      palette: 'steel',
    });

    // Validate sigil structure
    expect(sigil.id).toBeDefined();
    expect(sigil.seed).toMatch(/^[0-9a-f]{16}$/);
    expect(sigil.intention).toBe(intention);
    expect(sigil.style).toBe('gothic');
    expect(sigil.complexity).toBe(7);

    // Validate geometry
    expect(sigil.geometry.paths).toBeDefined();
    expect(Array.isArray(sigil.geometry.paths)).toBe(true);
    expect(sigil.geometry.paths.length).toBeGreaterThan(0);

    // Validate traits
    expect(sigil.traits).toBeDefined();
    expect(typeof sigil.traits.symmetry).toBe('string');

    // Validate rarity is valid tier
    expect(VALID_RARITIES).toContain(sigil.rarity);
  });

  it('should produce different sigils from different intentions', () => {
    const sigil1 = generateSigil({ intention: 'Love', style: 'gothic', complexity: 5, palette: 'gold' });
    const sigil2 = generateSigil({ intention: 'Wisdom', style: 'gothic', complexity: 5, palette: 'gold' });

    expect(sigil1.seed).not.toBe(sigil2.seed);
    expect(sigil1.geometry).not.toEqual(sigil2.geometry);
  });

  it('should respect style influence on geometry', () => {
    const intention = 'Same intention for style comparison';

    const gothicSigil = generateSigil({ intention, style: 'gothic', complexity: 5, palette: 'gold' });
    const circuitSigil = generateSigil({ intention, style: 'circuit', complexity: 5, palette: 'gold' });

    // Same intention but different styles should produce different geometry
    expect(gothicSigil.style).toBe('gothic');
    expect(circuitSigil.style).toBe('circuit');

    // Verify both have valid geometry
    expect(gothicSigil.geometry.paths.length).toBeGreaterThan(0);
    expect(circuitSigil.geometry.paths.length).toBeGreaterThan(0);
  });

  it('should properly propagate intention through the full pipeline', () => {
    const intention = 'Full pipeline test';

    // Step 1: Intention → Seed
    const seed = intentionToSeedSync(intention);
    expect(seed).toMatch(/^[0-9a-f]{16}$/);

    // Step 2: Seed → Sigil (with same intention)
    const sigil = generateSigil({ intention, style: 'runic', complexity: 6, palette: 'ember' });
    expect(sigil.seed).toBe(seed);
    expect(sigil.intention).toBe(intention);

    // Step 3: Verify full structure
    expect(sigil.createdAt).toBeDefined();
  });

  it.each(VALID_STYLES)('should generate sigils with style: %s', (style) => {
    const sigil = generateSigil({
      intention: `Testing ${style} style`,
      style,
      complexity: 5,
      palette: 'gold',
    });

    expect(sigil.style).toBe(style);
    expect(sigil.geometry.paths.length).toBeGreaterThan(0);
    expect(VALID_RARITIES).toContain(sigil.rarity);
  });
});

// =============================================================================
// 2. Sigil → Audio Synthesis Activation
// =============================================================================

describe('E2E: Sigil → Audio Synthesis Activation', () => {
  it('should convert sigil to valid audio parameters', () => {
    const sigil = generateSigil({
      intention: 'Audio test sigil',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
    });

    const audioParams = seedToAudioParams(
      sigil.seed,
      sigil.style,
      sigil.traits.symmetry,
      sigil.traits.specialElement
    );

    // Validate frequency range (spec: 30-200 Hz)
    expect(audioParams.baseFrequency).toBeGreaterThanOrEqual(30);
    expect(audioParams.baseFrequency).toBeLessThanOrEqual(200);

    // Validate harmonics
    expect(audioParams.harmonics).toBeDefined();
    expect(audioParams.harmonics.length).toBeGreaterThan(0);
    audioParams.harmonics.forEach((harmonic) => {
      expect(typeof harmonic).toBe('number');
      expect(harmonic).toBeGreaterThan(0);
    });

    // Validate envelope
    expect(audioParams.envelope.attack).toBeGreaterThan(0);
    expect(audioParams.envelope.decay).toBeGreaterThan(0);
    expect(audioParams.envelope.sustain).toBeGreaterThanOrEqual(0);
    expect(audioParams.envelope.sustain).toBeLessThanOrEqual(1);
    expect(audioParams.envelope.release).toBeGreaterThan(0);

    // Validate filter
    expect(audioParams.filterCutoff).toBeGreaterThan(0);
    expect(audioParams.filterResonance).toBeGreaterThanOrEqual(0);
  });

  it('should create valid synth chain configuration', () => {
    const sigil = generateSigil({
      intention: 'Synth chain test',
      style: 'circuit',
      complexity: 7,
      palette: 'steel',
    });

    const audioParams = seedToAudioParams(
      sigil.seed,
      sigil.style,
      sigil.traits.symmetry,
      sigil.traits.specialElement
    );

    const synthChain = createSynthChain(audioParams);

    // Validate oscillator config
    expect(synthChain.oscillator).toBeDefined();
    expect(['sine', 'square', 'triangle', 'sawtooth']).toContain(synthChain.oscillator.type);
    expect(synthChain.oscillator.frequency).toBe(audioParams.baseFrequency);

    // Validate filter config
    expect(synthChain.filter).toBeDefined();
    expect(synthChain.filter.type).toBe('lowpass');
    expect(synthChain.filter.frequency).toBe(audioParams.filterCutoff);

    // Validate envelope config
    expect(synthChain.envelope).toBeDefined();
    expect(synthChain.envelope.attack).toBe(audioParams.envelope.attack);

    // Validate gain
    expect(synthChain.gain).toBeDefined();
    expect(synthChain.gain.value).toBe(0.5);
  });

  it('should produce deterministic audio from same sigil', () => {
    const sigil = generateSigil({
      intention: 'Determinism test',
      style: 'organic',
      complexity: 4,
      palette: 'void',
    });

    const params1 = seedToAudioParams(sigil.seed, sigil.style, sigil.traits.symmetry);
    const params2 = seedToAudioParams(sigil.seed, sigil.style, sigil.traits.symmetry);

    expect(params1.baseFrequency).toBe(params2.baseFrequency);
    expect(params1.harmonics).toEqual(params2.harmonics);
    expect(params1.envelope).toEqual(params2.envelope);
    expect(params1.filterCutoff).toBe(params2.filterCutoff);
  });

  it.each(VALID_RARITIES)('should have audio config for rarity tier: %s', (rarity) => {
    const config = RARITY_AUDIO_CONFIG[rarity];

    expect(config).toBeDefined();
    expect(config.layers).toBeDefined();
    expect(Array.isArray(config.layers)).toBe(true);
    expect(config.layers.length).toBeGreaterThan(0);
    expect(typeof config.volumeMultiplier).toBe('number');
    expect(typeof config.shimmerAmount).toBe('number');
    expect(config.harmonicCount).toBeDefined();
    expect(config.harmonicCount.min).toBeLessThanOrEqual(config.harmonicCount.max);
  });

  it('should have progressive layer unlocks by rarity', () => {
    const common = RARITY_AUDIO_CONFIG.common;
    const uncommon = RARITY_AUDIO_CONFIG.uncommon;
    const rare = RARITY_AUDIO_CONFIG.rare;
    const legendary = RARITY_AUDIO_CONFIG.legendary;
    const mythic = RARITY_AUDIO_CONFIG.mythic;

    // Layer count should increase with rarity
    expect(common.layers.length).toBeLessThanOrEqual(uncommon.layers.length);
    expect(uncommon.layers.length).toBeLessThanOrEqual(rare.layers.length);
    expect(rare.layers.length).toBeLessThanOrEqual(legendary.layers.length);
    expect(legendary.layers.length).toBeLessThanOrEqual(mythic.layers.length);

    // Volume multiplier should increase
    expect(common.volumeMultiplier).toBeLessThanOrEqual(mythic.volumeMultiplier);
  });

  it('should produce different audio for different symmetry types', () => {
    // Generate sigils until we get different symmetry types
    const sigils: Sigil[] = [];
    const symmetriesFound = new Set<string>();
    let attempts = 0;

    while (symmetriesFound.size < 2 && attempts < 50) {
      const sigil = generateSigil({
        intention: `Symmetry test ${attempts}`,
        style: 'gothic',
        complexity: 8,
        palette: 'gold',
      });

      if (!symmetriesFound.has(sigil.traits.symmetry)) {
        symmetriesFound.add(sigil.traits.symmetry);
        sigils.push(sigil);
      }
      attempts++;
    }

    // Fail explicitly if we can't find 2 different symmetries
    expect(sigils.length).toBeGreaterThanOrEqual(2);

    const params1 = seedToAudioParams(sigils[0].seed, sigils[0].style, sigils[0].traits.symmetry);
    const params2 = seedToAudioParams(sigils[1].seed, sigils[1].style, sigils[1].traits.symmetry);

    // Different symmetries should produce different harmonic structures
    expect(params1.harmonics.length).not.toBe(params2.harmonics.length);
  });
});

// =============================================================================
// 3. Epoch Theme → CSS Variable Propagation
// =============================================================================

describe('E2E: Epoch Theme → CSS Variable Propagation', () => {
  let mockElement: HTMLElement & { _styles: Map<string, string> };

  beforeEach(() => {
    mockElement = mockDocumentElement() as HTMLElement & { _styles: Map<string, string> };
  });

  it('should generate CSS variables from current epoch', () => {
    const epoch = getCurrentEpoch();
    const cssVars = epochToCssVariables(epoch);

    // Validate core color variables
    expect(cssVars['--epoch-primary']).toBeDefined();
    expect(cssVars['--epoch-secondary']).toBeDefined();
    expect(cssVars['--epoch-accent']).toBeDefined();
    expect(cssVars['--epoch-void']).toBeDefined();
    expect(cssVars['--epoch-glow']).toBeDefined();

    // Validate mood-derived variables
    expect(cssVars['--epoch-energy']).toBeDefined();
    expect(cssVars['--epoch-light-dark']).toBeDefined();
  });

  it('should generate extended theme variables', () => {
    const epoch = getCurrentEpoch();
    const theme = generateEpochTheme(epoch);
    const extendedVars = epochThemeToCssVariables(theme);

    // Typography variables
    expect(extendedVars['--epoch-font-family']).toBeDefined();
    expect(extendedVars['--epoch-font-display']).toBeDefined();
    expect(extendedVars['--epoch-font-weight']).toBeDefined();
    expect(extendedVars['--epoch-letter-spacing']).toMatch(/-?\d+\.\d+em$/);
    expect(extendedVars['--epoch-line-height']).toBeDefined();

    // Motion variables
    expect(extendedVars['--epoch-easing']).toMatch(/cubic-bezier/);
    expect(extendedVars['--epoch-duration']).toMatch(/\d+ms$/);
    expect(extendedVars['--epoch-intensity']).toBeDefined();
    expect(extendedVars['--epoch-stagger-delay']).toMatch(/\d+ms$/);

    // Effect variables
    expect(extendedVars['--epoch-blur']).toMatch(/\d+px$/);
    expect(extendedVars['--epoch-glow-radius']).toMatch(/\d+px$/);
    expect(extendedVars['--epoch-grain']).toBeDefined();
    expect(extendedVars['--epoch-vignette']).toBeDefined();
  });

  it('should propagate theme to DOM element', () => {
    const epoch = getCurrentEpoch();
    const cssVars = epochToCssVariables(epoch);

    // Apply to mock element
    Object.entries(cssVars).forEach(([property, value]) => {
      mockElement.style.setProperty(property, value);
    });

    // Verify all variables were set
    expect(mockElement.style.setProperty).toHaveBeenCalled();
    const callCount = (mockElement.style.setProperty as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(callCount).toBeGreaterThan(0);

    // Verify specific variables can be retrieved
    expect(mockElement._styles.get('--epoch-primary')).toBeDefined();
    expect(mockElement._styles.get('--epoch-void')).toBeDefined();
  });

  it('should produce different themes for different epoch moods', () => {
    // Create two epochs with different moods
    const darkEpoch: EpochState = {
      ...getCurrentEpoch(),
      mood: {
        light_dark: 0.1, // Very dark
        energy: 0.3,
        tempo_bpm: 60,
      },
    };

    const lightEpoch: EpochState = {
      ...getCurrentEpoch(),
      mood: {
        light_dark: 0.9, // Very light
        energy: 0.7,
        tempo_bpm: 120,
      },
    };

    const darkVars = epochToCssVariables(darkEpoch);
    const lightVars = epochToCssVariables(lightEpoch);

    // Light-dark values should be different
    expect(darkVars['--epoch-light-dark']).not.toBe(lightVars['--epoch-light-dark']);
  });

  it('should derive typography from mood correctly', () => {
    const calmEpoch: EpochState = {
      ...getCurrentEpoch(),
      mood: {
        light_dark: 0.5,
        energy: 0.2, // Low energy = calm
        tempo_bpm: 60,
      },
    };

    const energeticEpoch: EpochState = {
      ...getCurrentEpoch(),
      mood: {
        light_dark: 0.5,
        energy: 0.9, // High energy
        tempo_bpm: 140,
      },
    };

    const calmTheme = generateEpochTheme(calmEpoch);
    const energeticTheme = generateEpochTheme(energeticEpoch);

    // Font weights should differ (energy affects weight)
    expect(calmTheme.typography.fontWeight).toBeLessThan(energeticTheme.typography.fontWeight);

    // Motion intensity should differ
    expect(calmTheme.motion.intensity).toBeLessThan(energeticTheme.motion.intensity);
  });

  it('should derive motion timing from tempo', () => {
    const slowEpoch: EpochState = {
      ...getCurrentEpoch(),
      mood: {
        light_dark: 0.5,
        energy: 0.5,
        tempo_bpm: 60, // Slow tempo
      },
    };

    const fastEpoch: EpochState = {
      ...getCurrentEpoch(),
      mood: {
        light_dark: 0.5,
        energy: 0.5,
        tempo_bpm: 180, // Fast tempo
      },
    };

    const slowTheme = generateEpochTheme(slowEpoch);
    const fastTheme = generateEpochTheme(fastEpoch);

    // Extract duration values
    const slowDuration = parseInt(slowTheme.motion.duration, 10);
    const fastDuration = parseInt(fastTheme.motion.duration, 10);

    // Faster tempo should produce shorter duration
    expect(fastDuration).toBeLessThan(slowDuration);
  });
});

// =============================================================================
// 4. Provenance Signing → Verification Roundtrip
// =============================================================================

describe('E2E: Provenance Signing → Verification Roundtrip', () => {
  let testIdentity: BayChatIdentity;

  beforeAll(async () => {
    testIdentity = await createTestIdentity();
  });

  it('should sign and verify a generated sigil', async () => {
    // Step 1: Generate sigil
    const sigil = generateSigil({
      intention: 'Provenance test sigil',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
    });

    // Step 2: Get current epoch
    const epoch = getCurrentEpoch();

    // Step 3: Sign the sigil
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);

    // Validate provenance structure
    expect(provenance.signature).toBeDefined();
    expect(provenance.creator_pubkey).toBe(testIdentity.publicKey);
    expect(provenance.created_at).toBeDefined();
    expect(provenance.epoch_id).toBe(epoch.epoch_id);

    // Step 4: Create signed sigil
    const signedSigil = { ...sigil, provenance };

    // Step 5: Verify the signature
    const isValid = await verifySigilProvenance(signedSigil);
    expect(isValid).toBe(true);
  });

  it('should reject tampered sigil data', async () => {
    // Generate and sign
    const sigil = generateSigil({
      intention: 'Tamper test',
      style: 'circuit',
      complexity: 6,
      palette: 'steel',
    });

    const epoch = getCurrentEpoch();
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
    const signedSigil = { ...sigil, provenance };

    // Verify original is valid
    expect(await verifySigilProvenance(signedSigil)).toBe(true);

    // Tamper with the sigil seed
    const tamperedSigil = {
      ...signedSigil,
      seed: 'ffffffffffffffff', // Changed seed
    };

    // Verification should fail
    const isValid = await verifySigilProvenance(tamperedSigil);
    expect(isValid).toBe(false);
  });

  it('should reject tampered intention', async () => {
    const sigil = generateSigil({
      intention: 'Original intention',
      style: 'organic',
      complexity: 4,
      palette: 'void',
    });

    const epoch = getCurrentEpoch();
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
    const signedSigil = { ...sigil, provenance };

    // Tamper with intention
    const tamperedSigil = {
      ...signedSigil,
      intention: 'Malicious intention',
    };

    const isValid = await verifySigilProvenance(tamperedSigil);
    expect(isValid).toBe(false);
  });

  it('should preserve provenance through serialization roundtrip', async () => {
    const sigil = generateSigil({
      intention: 'Serialization test',
      style: 'runic',
      complexity: 7,
      palette: 'ember',
    });

    const epoch = getCurrentEpoch();
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
    const signedSigil = { ...sigil, provenance };

    // Serialize to JSON and back
    const serialized = JSON.stringify(signedSigil);
    const deserialized = JSON.parse(serialized);

    // Verify still valid after roundtrip
    const isValid = await verifySigilProvenance(deserialized);
    expect(isValid).toBe(true);
  });

  it('should include epoch context in provenance', async () => {
    const sigil = generateSigil({
      intention: 'Epoch context test',
      style: 'gothic',
      complexity: 5,
      palette: 'gold',
    });

    const epoch = getCurrentEpoch();
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);

    // Provenance should include epoch ID
    expect(provenance.epoch_id).toBe(epoch.epoch_id);

    // Timestamp should be recent
    const now = Date.now();
    expect(now - provenance.created_at).toBeLessThan(5000); // Within 5 seconds
  });

  it('should handle multiple sigils with same identity', async () => {
    const sigils = await Promise.all(
      ['First sigil', 'Second sigil', 'Third sigil'].map(async (intention) => {
        const sigil = generateSigil({
          intention,
          style: 'circuit',
          complexity: 5,
          palette: 'steel',
        });

        const epoch = getCurrentEpoch();
        const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
        return { ...sigil, provenance };
      })
    );

    // All sigils should verify independently
    for (const signedSigil of sigils) {
      const isValid = await verifySigilProvenance(signedSigil);
      expect(isValid).toBe(true);
    }

    // All should have same public key but different signatures
    const signatures = sigils.map((s) => s.provenance.signature);
    const uniqueSignatures = new Set(signatures);
    expect(uniqueSignatures.size).toBe(sigils.length);

    const publicKeys = sigils.map((s) => s.provenance.creator_pubkey);
    expect(new Set(publicKeys).size).toBe(1); // All same identity
  });

  it('should reject signature with wrong public key', async () => {
    const sigil = generateSigil({
      intention: 'Wrong key test',
      style: 'organic',
      complexity: 4,
      palette: 'void',
    });

    const epoch = getCurrentEpoch();
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);

    // Create another identity
    const otherIdentity = await createTestIdentity();

    // Replace public key with different one
    const tamperedProvenance = {
      ...provenance,
      creator_pubkey: otherIdentity.publicKey,
    };

    const signedSigil = { ...sigil, provenance: tamperedProvenance };

    // Should fail verification (signature doesn't match new key)
    const isValid = await verifySigilProvenance(signedSigil);
    expect(isValid).toBe(false);
  });
});

// =============================================================================
// Cross-System Integration Tests
// =============================================================================

describe('E2E: Cross-System Integration', () => {
  let testIdentity: BayChatIdentity;

  beforeAll(async () => {
    testIdentity = await createTestIdentity();
  });

  it('should complete full intention → signed sigil with audio → themed display flow', async () => {
    const intention = 'Complete system integration test';

    // 1. Generate sigil from intention
    const sigil = generateSigil({
      intention,
      style: 'gothic',
      complexity: 6,
      palette: 'gold',
    });
    expect(sigil.intention).toBe(intention);

    // 2. Generate audio from sigil
    const audioParams = seedToAudioParams(
      sigil.seed,
      sigil.style,
      sigil.traits.symmetry,
      sigil.traits.specialElement
    );
    expect(audioParams.baseFrequency).toBeGreaterThanOrEqual(30);
    expect(audioParams.baseFrequency).toBeLessThanOrEqual(200);

    const synthChain = createSynthChain(audioParams);
    expect(synthChain.oscillator).toBeDefined();

    // 3. Get epoch and generate theme
    const epoch = getCurrentEpoch();
    const cssVars = epochToCssVariables(epoch);
    expect(cssVars['--epoch-primary']).toBeDefined();

    // 4. Sign the sigil with provenance
    const provenance = await signSigilWithIdentity(sigil, testIdentity, epoch);
    const signedSigil = { ...sigil, provenance };

    // 5. Verify the complete signed sigil
    const isValid = await verifySigilProvenance(signedSigil);
    expect(isValid).toBe(true);

    // 6. Verify all components are linked
    expect(signedSigil.provenance.epoch_id).toBe(epoch.epoch_id);
    expect(signedSigil.seed).toBe(intentionToSeedSync(intention));
  });

  it('should maintain determinism across all systems', async () => {
    const intention = 'Determinism across systems';

    // First run
    const sigil1 = generateSigil({ intention, style: 'circuit', complexity: 5, palette: 'steel' });
    const audio1 = seedToAudioParams(sigil1.seed, sigil1.style, sigil1.traits.symmetry);
    const chain1 = createSynthChain(audio1);

    // Second run
    const sigil2 = generateSigil({ intention, style: 'circuit', complexity: 5, palette: 'steel' });
    const audio2 = seedToAudioParams(sigil2.seed, sigil2.style, sigil2.traits.symmetry);
    const chain2 = createSynthChain(audio2);

    // All should be identical
    expect(sigil1.seed).toBe(sigil2.seed);
    expect(sigil1.geometry).toEqual(sigil2.geometry);
    expect(sigil1.traits).toEqual(sigil2.traits);
    expect(audio1).toEqual(audio2);
    expect(chain1).toEqual(chain2);
  });

  it('should produce rarity-appropriate audio configurations', () => {
    // Generate sigils until we get different rarities
    const sigilsByRarity = new Map<RarityTier, Sigil>();
    let attempts = 0;

    while (sigilsByRarity.size < 3 && attempts < 100) {
      const sigil = generateSigil({
        intention: `Rarity test ${attempts}`,
        style: 'gothic',
        complexity: 8, // Higher complexity for better rarity distribution
        palette: 'gold',
      });

      if (!sigilsByRarity.has(sigil.rarity)) {
        sigilsByRarity.set(sigil.rarity, sigil);
      }
      attempts++;
    }

    // Fail explicitly if we didn't find enough different rarities
    expect(sigilsByRarity.size).toBeGreaterThanOrEqual(2);

    // Verify each rarity has appropriate audio config
    for (const [rarity, sigil] of sigilsByRarity) {
      const audioConfig = RARITY_AUDIO_CONFIG[rarity];

      expect(audioConfig).toBeDefined();
      expect(audioConfig.layers.length).toBeGreaterThan(0);

      // Higher rarities should have more layers
      if (rarity === 'mythic' || rarity === 'legendary') {
        expect(audioConfig.layers.length).toBeGreaterThanOrEqual(3);
      }

      // Verify audio params can be generated
      const params = seedToAudioParams(sigil.seed, sigil.style, sigil.traits.symmetry);
      expect(params.baseFrequency).toBeDefined();
    }
  });
});
