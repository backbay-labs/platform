/**
 * useFrameCycler
 *
 * Hook that cycles through animation frames at a rate determined by
 * the style profile and speed multiplier.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { StyleProfile } from './types';

const FRAME_COUNT = 8;

interface UseFrameCyclerOptions {
  /** Style profile controlling timing */
  profile: StyleProfile;
  /** Speed multiplier (1.0 = normal) */
  speed: number;
  /** Whether animation is paused */
  paused: boolean;
  /** Callback when a full cycle completes */
  onCycleComplete?: () => void;
}

interface UseFrameCyclerReturn {
  /** Current active frame index (0-7) */
  activeFrame: number;
  /** Manually set frame (for transitions) */
  setFrame: (frame: number) => void;
  /** Reset to frame 0 */
  reset: () => void;
  /** Duration of each frame in ms */
  frameDuration: number;
}

export function useFrameCycler({
  profile,
  speed,
  paused,
  onCycleComplete,
}: UseFrameCyclerOptions): UseFrameCyclerReturn {
  const [activeFrame, setActiveFrame] = useState(0);
  const cycleCompleteRef = useRef(onCycleComplete);

  // Keep callback ref fresh
  useEffect(() => {
    cycleCompleteRef.current = onCycleComplete;
  }, [onCycleComplete]);

  // Calculate frame duration from profile
  const frameDuration = (profile.duration / FRAME_COUNT) / speed;

  useEffect(() => {
    if (paused) return;

    const interval = setInterval(() => {
      setActiveFrame((current) => {
        const next = (current + 1) % FRAME_COUNT;
        // Fire callback when we wrap back to 0
        if (next === 0 && cycleCompleteRef.current) {
          cycleCompleteRef.current();
        }
        return next;
      });
    }, frameDuration);

    return () => clearInterval(interval);
  }, [paused, frameDuration]);

  const setFrame = useCallback((frame: number) => {
    setActiveFrame(Math.max(0, Math.min(FRAME_COUNT - 1, frame)));
  }, []);

  const reset = useCallback(() => {
    setActiveFrame(0);
  }, []);

  return {
    activeFrame,
    setFrame,
    reset,
    frameDuration,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Reduced Motion Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState(false);

  useEffect(() => {
    // SSR-safe check
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReduced(mediaQuery.matches);

    const handler = (event: MediaQueryListEvent) => {
      setPrefersReduced(event.matches);
    };

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  return prefersReduced;
}
