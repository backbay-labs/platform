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
 *
 * @example State machine usage
 * ```tsx
 * import { useSigilStateMachine, mapCod3xStatusToMode } from '@/lib/sigil/animation';
 *
 * const { mode, transition, canTransitionTo } = useSigilStateMachine('idle');
 *
 * // From telemetry
 * useEffect(() => {
 *   const sigilMode = mapCod3xStatusToMode(kernelStatus);
 *   transition(sigilMode);
 * }, [kernelStatus]);
 * ```
 */

// ─────────────────────────────────────────────────────────────────────────────
// Components
// ─────────────────────────────────────────────────────────────────────────────

export { SigilAnimator, useSigilController } from './SigilAnimator';
export { FramePlayer, StaticSigil } from './FramePlayer';
export { SmoothPlayer } from './SmoothPlayer';

// ─────────────────────────────────────────────────────────────────────────────
// Hooks
// ─────────────────────────────────────────────────────────────────────────────

export { useFrameCycler, useReducedMotion } from './useFrameCycler';
export { useFramePack } from './framePackRegistry';
export { useTransition } from './useTransition';
export {
  useSigilStateMachine,
  isValidTransition,
  getValidNextModes,
  mapCod3xStatusToMode,
} from './stateMachine';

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

export {
  getTransitionConfig,
  getTransitionEasing,
  getGlitchJitter,
  getGlitchOpacity,
  GLITCH_PARAMS,
  EASINGS,
} from './transitions';

export {
  sigilStateMachineReducer,
  createInitialState,
} from './stateMachine';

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

export type {
  SigilStateMachineState,
  SigilStateMachineAction,
  UseSigilStateMachineReturn,
  Cod3xStatus,
} from './stateMachine';

export type {
  TransitionState,
  GlitchParams,
  EasingFunction,
} from './transitions';

export type {
  UseTransitionOptions,
  UseTransitionReturn,
  TransitionRenderProps,
} from './useTransition';
