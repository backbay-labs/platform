/**
 * Sigil Audio Synthesis Module
 * Barrel export for audio-related types, constants, and functions
 */

// =============================================================================
// Type Definitions
// =============================================================================

export type {
  OscillatorWaveform,
  AudioEnvelope,
  SeedAudioParams,
  SigilAudioState,
  ElementTimbre,
  StyleAudioProfile,
  RarityAudioBoost,
} from './types';

export {
  SYMMETRY_INTERVALS,
  ELEMENT_TIMBRES,
  STYLE_AUDIO_PROFILES,
  RARITY_AUDIO_BOOSTS,
} from './types';

// =============================================================================
// Seed Synthesizer
// =============================================================================

export {
  seedToBaseFrequency,
  seedToAudioParams,
  createSynthChain,
  type SynthChainConfig,
} from './seedSynth';

// =============================================================================
// Trait Textures
// =============================================================================

export type {
  SymmetryModulation,
  ElementModulation,
  RarityBoost,
  TraitModulation,
} from './traitTextures';

export {
  getSymmetryModulation,
  getElementModulation,
  getRarityBoost,
  buildTraitModulation,
  applyTraitModulation,
} from './traitTextures';
