import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { AVO, LegacyGlyphState } from '@backbay/bb-ui';
import { getAnimationWeights } from '@backbay/bb-ui';
import type { GlyphState } from './types';

type ActionsMap = Record<string, THREE.AnimationAction | undefined>;

const LOOP_STATES: GlyphState[] = ['idle', 'listening', 'thinking', 'sleep'];
const ALL_STATES: GlyphState[] = ['idle', 'listening', 'thinking', 'responding', 'success', 'error', 'sleep'];

// TimeScale modulation constants
const BASE_TIME_SCALE = 1.0;
const AROUSAL_INFLUENCE = 0.5; // How much arousal affects speed (0.75 to 1.25 range)

// Weight threshold for enabling/disabling animations
const WEIGHT_THRESHOLD = 0.01;

function getPrefixForState(state: GlyphState): string {
  const capitalized = state.charAt(0).toUpperCase() + state.slice(1);
  return `Glyph_${capitalized}_`;
}

function getActionsForState(state: GlyphState, actions: ActionsMap): THREE.AnimationAction[] {
  const prefix = getPrefixForState(state);
  return Object.entries(actions)
    .filter(([name]) => name.startsWith(prefix))
    .map(([, action]) => action)
    .filter((a): a is THREE.AnimationAction => !!a);
}

/**
 * Calculates animation timeScale based on arousal.
 * Arousal 0 -> timeScale 0.75 (slower, calmer)
 * Arousal 0.5 -> timeScale 1.0 (baseline)
 * Arousal 1 -> timeScale 1.25 (faster, more energetic)
 */
function calculateTimeScale(arousal: number): number {
  return BASE_TIME_SCALE + (arousal - 0.5) * AROUSAL_INFLUENCE;
}

export interface UseGlyphControllerOptions {
  /** Arousal value for timeScale modulation (0-1) */
  arousal?: number;
  /** Current AVO dimensions for proximity-based blending */
  dimensions?: AVO;
  /** Enable blending mode (default: false for backward compatibility) */
  enableBlending?: boolean;
}

/**
 * Controls glyph baked animations, supporting either:
 * 1. Legacy mode: Hard transitions between states based on GlyphState (with arousal-based timeScale)
 * 2. Blending mode: Weighted blending of multiple animations based on AVO proximity
 */
export function useGlyphController(
  state: GlyphState,
  actions: ActionsMap,
  arousalOrOptions?: number | UseGlyphControllerOptions
) {
  // Support both legacy signature (arousal?: number) and new options object
  const options: UseGlyphControllerOptions = typeof arousalOrOptions === 'number'
    ? { arousal: arousalOrOptions }
    : arousalOrOptions ?? {};

  const {
    arousal,
    dimensions,
    enableBlending = false,
  } = options;

  // Track active actions for cleanup
  const activeActionsRef = useRef<Set<THREE.AnimationAction>>(new Set());
  const initializedRef = useRef(false);

  // Blending mode: weight multiple animations by AVO proximity
  useEffect(() => {
    if (!enableBlending || !dimensions || !actions) return;

    const weights = getAnimationWeights(dimensions);
    const timeScale = calculateTimeScale(dimensions.arousal);

    // Initialize all animations on first run
    if (!initializedRef.current) {
      ALL_STATES.forEach((glyphState) => {
        const stateActions = getActionsForState(glyphState, actions);
        const loop = LOOP_STATES.includes(glyphState);

        stateActions.forEach((action) => {
          action.reset();
          action.setEffectiveTimeScale(timeScale);
          action.setEffectiveWeight(0);
          action.clampWhenFinished = !loop;
          action.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
          action.play();
          activeActionsRef.current.add(action);
        });
      });
      initializedRef.current = true;
    }

    // Apply weights to all state animations
    ALL_STATES.forEach((glyphState) => {
      const stateActions = getActionsForState(glyphState, actions);
      const weight = weights[glyphState as LegacyGlyphState] ?? 0;

      stateActions.forEach((action) => {
        // Apply weight with smooth transition via AnimationMixer
        action.setEffectiveWeight(weight);
        action.setEffectiveTimeScale(timeScale);
      });
    });
  }, [actions, dimensions, enableBlending]);

  // Legacy mode: hard transitions between states
  useEffect(() => {
    // Skip legacy mode if blending is enabled with dimensions
    if (enableBlending && dimensions) return;
    if (!actions) return;

    const prefix = getPrefixForState(state);
    const loop = LOOP_STATES.includes(state);

    const targetActions = Object.entries(actions)
      .filter(([name]) => name.startsWith(prefix))
      .map(([, action]) => action)
      .filter((a): a is THREE.AnimationAction => !!a);

    if (targetActions.length === 0) {
      return;
    }

    Object.values(actions).forEach((action) => {
      if (!action || !action.isRunning()) return;
      action.fadeOut(0.3);
    });

    // Calculate initial timeScale based on arousal
    const timeScale = calculateTimeScale(arousal ?? 0.5);

    targetActions.forEach((action) => {
      action.reset();
      action.setEffectiveTimeScale(timeScale);
      action.setEffectiveWeight(1);
      action.clampWhenFinished = !loop;
      action.loop = loop ? THREE.LoopRepeat : THREE.LoopOnce;
      action.fadeIn(0.3).play();
    });

    // Track active actions
    activeActionsRef.current = new Set(targetActions);
    initializedRef.current = false; // Reset for potential switch to blending mode
  }, [state, actions, arousal, enableBlending, dimensions]);

  // Continuous timeScale modulation based on arousal (legacy mode only)
  useEffect(() => {
    if (enableBlending && dimensions) return;
    if (arousal === undefined) return;

    const timeScale = calculateTimeScale(arousal);

    // Update timeScale on all running actions
    Object.values(actions).forEach((action) => {
      if (action?.isRunning()) {
        action.setEffectiveTimeScale(timeScale);
      }
    });
  }, [arousal, actions, enableBlending, dimensions]);
}
