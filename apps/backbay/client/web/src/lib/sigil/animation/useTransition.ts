/**
 * useTransition
 *
 * Hook that manages animated transitions between sigil modes.
 * Handles crossfade, cut, and glitch transition types.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { SigilMode, TransitionType } from './types';
import {
  getTransitionConfig,
  getTransitionEasing,
  getGlitchJitter,
  getGlitchOpacity,
  GLITCH_PARAMS,
  type TransitionState,
  createTransitionState,
} from './transitions';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface UseTransitionOptions {
  /** Current mode */
  mode: SigilMode;
  /** Callback when transition completes */
  onTransitionComplete?: () => void;
}

export interface UseTransitionReturn {
  /** Current transition state */
  transition: TransitionState;
  /** Whether a transition is in progress */
  isTransitioning: boolean;
  /** Opacity for the "from" frame pack (0-1) */
  fromOpacity: number;
  /** Opacity for the "to" frame pack (0-1) */
  toOpacity: number;
  /** Jitter offset for glitch effect */
  jitter: { x: number; y: number };
  /** The mode to render (accounts for transition) */
  renderMode: SigilMode;
  /** Previous mode during transition */
  previousMode: SigilMode | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useTransition({
  mode,
  onTransitionComplete,
}: UseTransitionOptions): UseTransitionReturn {
  const [transition, setTransition] = useState<TransitionState>(createTransitionState);
  const previousModeRef = useRef<SigilMode>(mode);
  const rafRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onTransitionComplete);

  // Keep callback ref fresh
  useEffect(() => {
    onCompleteRef.current = onTransitionComplete;
  }, [onTransitionComplete]);

  // Detect mode changes and start transitions
  useEffect(() => {
    const prevMode = previousModeRef.current;

    if (prevMode !== mode) {
      const config = getTransitionConfig(prevMode, mode);

      // For 'cut' transitions, skip animation
      if (config.type === 'cut' || config.duration === 0) {
        previousModeRef.current = mode;
        setTransition(createTransitionState());
        onCompleteRef.current?.();
        return;
      }

      // Start animated transition
      setTransition({
        active: true,
        type: config.type,
        progress: 0,
        fromMode: prevMode,
        toMode: mode,
        startTime: performance.now(),
        duration: config.duration,
      });

      previousModeRef.current = mode;
    }
  }, [mode]);

  // Animate transition progress
  useEffect(() => {
    if (!transition.active) return;

    const animate = (now: number) => {
      const elapsed = now - transition.startTime;
      const progress = Math.min(1, elapsed / transition.duration);

      if (progress >= 1) {
        // Transition complete
        setTransition(createTransitionState());
        onCompleteRef.current?.();
        return;
      }

      setTransition((prev) => ({
        ...prev,
        progress,
      }));

      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [transition.active, transition.startTime, transition.duration]);

  // Calculate render values
  const easing = getTransitionEasing(transition.type);
  const easedProgress = transition.active ? easing(transition.progress) : 1;

  // Opacity values for crossfade
  let fromOpacity = 1;
  let toOpacity = 1;

  if (transition.active && transition.type === 'crossfade') {
    fromOpacity = 1 - easedProgress;
    toOpacity = easedProgress;
  } else if (transition.active && transition.type === 'glitch') {
    // Glitch: flicker both
    const glitchFrame = Math.floor(transition.progress * GLITCH_PARAMS.stutterFrames);
    fromOpacity = getGlitchOpacity(glitchFrame);
    toOpacity = getGlitchOpacity(glitchFrame + 1);
  }

  // Jitter for glitch effect
  let jitter = { x: 0, y: 0 };
  if (transition.active && transition.type === 'glitch') {
    const glitchFrame = Math.floor(transition.progress * GLITCH_PARAMS.stutterFrames);
    jitter = getGlitchJitter(glitchFrame);
  }

  // Which mode to render
  const renderMode = transition.active && transition.toMode ? transition.toMode : mode;

  return {
    transition,
    isTransitioning: transition.active,
    fromOpacity,
    toOpacity,
    jitter,
    renderMode,
    previousMode: transition.active ? transition.fromMode : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Transition Renderer Helper
// ─────────────────────────────────────────────────────────────────────────────

export interface TransitionRenderProps {
  isTransitioning: boolean;
  transitionType: TransitionType;
  fromOpacity: number;
  toOpacity: number;
  jitter: { x: number; y: number };
}

/**
 * Get CSS styles for a transitioning element.
 */
export function getTransitionStyles(
  props: TransitionRenderProps,
  isFromElement: boolean
): React.CSSProperties {
  const { isTransitioning, transitionType, fromOpacity, toOpacity, jitter } = props;

  if (!isTransitioning) {
    return isFromElement ? { display: 'none' } : {};
  }

  const opacity = isFromElement ? fromOpacity : toOpacity;
  const transform =
    transitionType === 'glitch' && !isFromElement
      ? `translate(${jitter.x}px, ${jitter.y}px)`
      : undefined;

  return {
    opacity,
    transform,
    position: isFromElement ? 'absolute' : undefined,
    inset: isFromElement ? 0 : undefined,
    pointerEvents: 'none',
  };
}
