// packages/bb-ui/src/emotion/index.ts

// Types
export type {
  AVO,
  AVODimensions,
  AnchorState,
  EasingFunction,
  TransitionOptions,
  VisualState,
  EmotionEvent,
  MicroExpressionConfig,
  LegacyGlyphState,
} from './types';

// Constants
export {
  ANCHOR_STATES,
  LEGACY_STATE_MAP,
  DEFAULT_AVO,
  DEFAULT_MICRO_CONFIG,
  DEFAULT_TRANSITION_DURATIONS,
  isValidAVO,
  clampAVO,
} from './constants';

// Mapping
export {
  lerp,
  mapArousal,
  mapValence,
  mapOpenness,
  computeVisualState,
  avoDistance,
  blendAVO,
  getAnimationWeights,
} from './mapping';

// Transitions
export {
  ease,
  getTransitionDuration,
  getTransitionEasing,
  getTransitionConfig,
} from './transitions';

// Micro-expressions
export {
  createNoiseGenerator,
  applyMicroExpression,
  createMicroExpressionAnimator,
} from './micro-expressions';

// Controller
export { EmotionController } from './controller';
export type { EmotionControllerOptions } from './controller';

// Hooks
export { useEmotion } from './hooks';
export type { UseEmotionOptions, UseEmotionResult } from './hooks';
