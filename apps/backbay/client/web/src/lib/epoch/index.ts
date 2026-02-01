/**
 * Epoch Engine Library
 * Core exports for BAIA's living epoch system
 *
 * The epoch engine modulates global aesthetics, colors, and behaviors
 * based on time, lunar cycles, and collective user activity.
 */

// Types
export type {
  EpochState,
  EpochPalette,
  EpochMood,
  EpochSignals,
  GeometryBias,
  EpochTransition,
} from './types';

export { createDefaultEpoch, EPOCH_DEFAULTS } from './types';

// State utilities
export {
  getCurrentEpoch,
  refreshEpoch,
  getEpochSnapshot,
  hashEpochState,
  interpolateEpochProgress,
  isNearingTransition,
} from './state';

// CSS utilities
export {
  CSS_VAR_PREFIX,
  epochToCssVariables,
  applyEpochTheme,
  clearEpochTheme,
  generateEpochGradient,
  getEpochAnimationTiming,
  epochTimingFunction,
} from './css';

export type { EpochCssVariables } from './css';

// Extended theme system
export {
  deriveTypography,
  deriveMotion,
  deriveEffects,
  generateEpochTheme,
  epochThemeToCssVariables,
  applyEpochExtendedTheme,
  clearEpochExtendedTheme,
} from './theme';

export type { EpochTypography, EpochMotion, EpochEffects, EpochTheme } from './theme';

// Theme provider
export {
  EpochThemeProvider,
  useEpochContext,
  useEpochTheme,
  useEpochTransition,
} from './EpochThemeProvider';

export type { EpochContextValue, EpochThemeProviderProps } from './EpochThemeProvider';
