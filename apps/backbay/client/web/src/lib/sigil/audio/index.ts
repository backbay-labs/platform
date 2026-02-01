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
  SynthChainConfig,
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

// =============================================================================
// Extended Type Definitions
// =============================================================================

export type {
  RarityTier,
  AudioLayer,
  RarityAudioConfig,
  SpaceType,
  ReverbConfig,
} from './types';

export {
  RARITY_AUDIO_CONFIG,
  ELEMENT_LFO_MODULATION,
  SYMMETRY_STABILITY,
} from './types';

// =============================================================================
// LFO
// =============================================================================

export type {
  LfoTargetType,
  LfoTarget,
  LfoParams,
  LfoInput,
  LfoManager,
} from './lfo';

export {
  calculateLfoParams,
  createLfoNode,
  connectLfoToTarget,
  createLfoManager,
} from './lfo';

// =============================================================================
// Stereo Field
// =============================================================================

export type { PanZone, StereoConfig, StereoFieldManager } from './stereo';

export {
  calculateHarmonicPanPositions,
  calculateLayerPanZones,
  createStereoPanner,
  createPanLfo,
  createStereoFieldManager,
} from './stereo';

// =============================================================================
// Reverb
// =============================================================================

export type {
  EarlyReflectionConfig,
  LateTailConfig,
  ReverbSpace,
  ReverbParams,
  LayeredReverb,
} from './reverb';

export {
  STYLE_REVERB_SPACES,
  generateImpulseResponse,
  getOrCreateImpulseResponse,
  createLayeredReverb,
  clearIrCache,
} from './reverb';

// =============================================================================
// Shimmer
// =============================================================================

export type { ShimmerParams, ShimmerLayer } from './shimmer';

export {
  calculateShimmerParams,
  createShimmerLayer,
  startShimmerLayer,
  stopShimmerLayer,
  updateShimmerFrequency,
  setShimmerIntensity,
} from './shimmer';

// =============================================================================
// Layers
// =============================================================================

export type {
  SoundLayerType,
  SoundLayer,
  LayerMixer,
  CrossfadeState,
  LayerConfig,
  LayerEventType,
  LayerEvent,
  LayerEventCallback,
  RarityLayerMixerConfig,
  RarityLayerMixer,
  FullSynthesizerConfig,
  FullSynthesizer,
} from './layers';

export {
  DEFAULT_LAYER_CONFIG,
  createSoundLayer,
  generateLayerId,
  createRarityLayerMixer,
  createFullSynthesizer,
} from './layers';

// =============================================================================
// Samples & Textures
// =============================================================================

export type {
  SampleEntry,
  SampleCache,
  TextureType,
  NoiseColor,
  TextureConfig,
} from './samples';

export {
  STYLE_TEXTURE_CONFIGS,
  getSampleCache,
  clearSampleCache,
  getElementSampleUrls,
  getStyleSampleUrls,
  getSampleUrlForSeed,
  getCacheStats,
  createFallbackSample,
  generateFallbackTexture,
  getOrGenerateTexture,
  clearTextureCache,
} from './samples';

// =============================================================================
// Epoch Integration
// =============================================================================

export type {
  MoonPhase,
  EpochMood,
  EpochState,
  EpochModulation,
  EpochPeriod,
  EpochAtmosphere,
} from './epochModulation';

export {
  LUNAR_EFFECTS,
  EPOCH_PERIODS,
  calculateEpochModulation,
  applyFilterModulation,
  applyReverbModulation,
  applyLfoModulation,
  createEpochAtmosphere,
  startEpochAtmosphere,
  stopEpochAtmosphere,
  updateEpochAtmosphere,
} from './epochModulation';

export type {
  FrequencyBand,
  FrequencySplit,
  CrossfadeParams,
  EpochSigilMixer,
} from './epochCrossfade';

export {
  calculateCrossfadeParams,
  createEpochSigilMixer,
} from './epochCrossfade';

// =============================================================================
// Utilities
// =============================================================================

export {
  hashString,
  seededRandom,
  clamp,
  lerp,
  dbToGain,
  gainToDb,
} from './utils';
