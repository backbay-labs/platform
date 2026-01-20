'use client';

import { useEffect, useMemo } from 'react';
import {
  useEmotion,
  LEGACY_STATE_MAP,
  ANCHOR_STATES,
  computeVisualState,
  type AVO,
  type VisualState,
  type AnchorState,
} from '@backbay/bb-ui/emotion';
import type { GlyphState } from './types';

interface UseGlyphEmotionOptions {
  /** Legacy state */
  state?: GlyphState;
  /** Direct AVO dimensions */
  dimensions?: AVO;
  /** Pre-computed visual state */
  visualState?: VisualState;
}

interface UseGlyphEmotionResult {
  dimensions: AVO;
  visualState: VisualState;
}

/**
 * Hook that bridges legacy GlyphState, AVO dimensions, and VisualState.
 *
 * Priority order:
 * 1. If visualState provided, use it directly
 * 2. If dimensions provided, compute visual state from them
 * 3. If legacy state provided, convert to anchor and use useEmotion hook
 */
export function useGlyphEmotion(options: UseGlyphEmotionOptions): UseGlyphEmotionResult {
  const { state, dimensions: directDimensions, visualState: directVisualState } = options;

  // Determine initial anchor from legacy state (or default to 'idle')
  const initialAnchor: AnchorState = state ? LEGACY_STATE_MAP[state] : 'idle';

  // Always call useEmotion to satisfy React rules of hooks
  // Destructure to avoid stale closure issues (emotion object changes every render)
  const { goTo, dimensions, visualState } = useEmotion({
    initialAnchor,
    microExpressions: true,
    autoTick: true,
  });

  // Transition when legacy state changes
  useEffect(() => {
    // Only transition if we're using legacy state mode (no direct dimensions/visualState)
    if (state && !directDimensions && !directVisualState) {
      const anchor = LEGACY_STATE_MAP[state];
      goTo(anchor);
    }
  }, [state, directDimensions, directVisualState, goTo]);

  // Compute the result based on priority
  const result = useMemo((): UseGlyphEmotionResult => {
    // Priority 1: If visual state provided directly, use it
    if (directVisualState) {
      return {
        dimensions: directDimensions ?? ANCHOR_STATES.idle,
        visualState: directVisualState,
      };
    }

    // Priority 2: If dimensions provided directly, compute visual state
    if (directDimensions) {
      return {
        dimensions: directDimensions,
        visualState: computeVisualState(directDimensions),
      };
    }

    // Priority 3: Use the emotion hook's reactive state
    return {
      dimensions,
      visualState,
    };
  }, [directVisualState, directDimensions, dimensions, visualState]);

  return result;
}
