/**
 * Sigil Animation System
 *
 * Reusable system for rendering animated sigil icons.
 *
 * @example
 * ```tsx
 * import { SigilAnimator } from '@/lib/sigil/animation';
 *
 * // Basic usage
 * <SigilAnimator sigil="cod3x" />
 *
 * // With mode and profile
 * <SigilAnimator
 *   sigil="cod3x"
 *   mode="speculate"
 *   profile="compute"
 *   size="lg"
 * />
 *
 * // With imperative control
 * const ref = useRef<SigilAnimatorHandle>(null);
 * const { setMode, pause, play } = useSigilController(ref);
 *
 * <SigilAnimator ref={ref} sigil="cod3x" />
 * <button onClick={() => setMode('error')}>Trigger Error</button>
 * ```
 */

// ─────────────────────────────────────────────────────────────────────────────
// Components
// ─────────────────────────────────────────────────────────────────────────────

export { SigilAnimator, useSigilController } from './SigilAnimator';
export { FramePlayer, StaticSigil } from './FramePlayer';

// ─────────────────────────────────────────────────────────────────────────────
// Hooks
// ─────────────────────────────────────────────────────────────────────────────

export { useFrameCycler, useReducedMotion } from './useFrameCycler';
export { useFramePack } from './framePackRegistry';

// ─────────────────────────────────────────────────────────────────────────────
// Utilities
// ─────────────────────────────────────────────────────────────────────────────

export {
  loadFramePack,
  preloadFramePacks,
  getFramePackSync,
  clearFrameCache,
} from './framePackRegistry';

export {
  STYLE_PROFILES,
  DEFAULT_PROFILE,
  ERROR_OVERRIDES,
  ERROR_GLOW_COLOR,
  getProfile,
  getEffectiveProfile,
} from './profiles';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type {
  SigilMode,
  SigilName,
  StyleProfileName,
  StyleProfile,
  FramePack,
  FramePackKey,
  TransitionType,
  TransitionConfig,
  SigilTelemetry,
  SigilSizePreset,
  SigilAnimatorProps,
  SigilAnimatorHandle,
} from './types';

export { SIZE_PRESETS } from './types';
