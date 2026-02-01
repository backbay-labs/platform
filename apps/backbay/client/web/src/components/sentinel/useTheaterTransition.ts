'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useMotionValue, useSpring, useTransform, animate } from 'motion/react';
import { useSentinelStore } from '@/state/sentinelStore';

// -----------------------------------------------------------------------------
// Spring Configuration
// -----------------------------------------------------------------------------

const SPRING_CONFIG = {
  stiffness: 180,
  damping: 22,
  mass: 1.2,
};

// Timing offsets for staggered reveals
const LAYER_REVEAL_DELAY = 0.15; // seconds after scale reaches threshold

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseTheaterTransitionOptions {
  onExpansionComplete?: () => void;
  onCollapseComplete?: () => void;
}

export interface UseTheaterTransitionResult {
  scale: number;           // 0-1, theater expansion
  backdropOpacity: number; // 0-1
  backdropBlur: number;    // 0-20px
  layerRevealProgress: number; // 0-1
  isExpanding: boolean;
  isCollapsing: boolean;
  collapse: () => void;
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useTheaterTransition(
  options: UseTheaterTransitionOptions = {}
): UseTheaterTransitionResult {
  const { onExpansionComplete, onCollapseComplete } = options;

  // Store state
  const phase = useSentinelStore((s) => s.phase);
  const setPhase = useSentinelStore((s) => s.setPhase);
  const collapseTheater = useSentinelStore((s) => s.collapseTheater);
  const setTheaterScale = useSentinelStore((s) => s.setTheaterScale);

  // Refs for callbacks to avoid stale closures
  const onExpansionCompleteRef = useRef(onExpansionComplete);
  const onCollapseCompleteRef = useRef(onCollapseComplete);
  onExpansionCompleteRef.current = onExpansionComplete;
  onCollapseCompleteRef.current = onCollapseComplete;

  // Core motion value for expansion progress
  const expansionProgress = useMotionValue(0);

  // Apply spring physics to the expansion
  const springProgress = useSpring(expansionProgress, SPRING_CONFIG);

  // Derived values with transforms
  const backdropOpacity = useTransform(springProgress, [0, 0.4, 1], [0, 0.6, 0.95]);
  const backdropBlur = useTransform(springProgress, [0, 0.3, 1], [0, 8, 20]);
  const layerRevealProgress = useTransform(springProgress, [0.4, 1], [0, 1]);

  // State for React component consumption
  const scaleRef = useRef(0);
  const backdropOpacityRef = useRef(0);
  const backdropBlurRef = useRef(0);
  const layerRevealRef = useRef(0);

  // Subscribe to motion value changes
  useEffect(() => {
    const unsubScale = springProgress.on('change', (v) => {
      scaleRef.current = v;
      setTheaterScale(v);
    });
    const unsubOpacity = backdropOpacity.on('change', (v) => {
      backdropOpacityRef.current = v;
    });
    const unsubBlur = backdropBlur.on('change', (v) => {
      backdropBlurRef.current = v;
    });
    const unsubLayer = layerRevealProgress.on('change', (v) => {
      layerRevealRef.current = Math.max(0, v);
    });

    return () => {
      unsubScale();
      unsubOpacity();
      unsubBlur();
      unsubLayer();
    };
  }, [springProgress, backdropOpacity, backdropBlur, layerRevealProgress, setTheaterScale]);

  // Handle phase transitions
  useEffect(() => {
    if (phase === 'theater_expanding') {
      // Animate expansion from 0 to 1
      animate(expansionProgress, 1, {
        type: 'spring',
        ...SPRING_CONFIG,
        onComplete: () => {
          setPhase('theater');
          onExpansionCompleteRef.current?.();
        },
      });
    } else if (phase === 'theater_collapsing') {
      // Animate collapse from current to 0, then dismiss to docked
      animate(expansionProgress, 0, {
        type: 'spring',
        ...SPRING_CONFIG,
        onComplete: () => {
          setPhase('dismissing');
          onCollapseCompleteRef.current?.();
        },
      });
    }
  }, [phase, expansionProgress, setPhase]);

  // Handle escape key to collapse
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (phase === 'theater' || phase === 'theater_expanding')) {
        e.preventDefault();
        collapseTheater();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, collapseTheater]);

  // Collapse function for external use
  const collapse = useCallback(() => {
    if (phase === 'theater' || phase === 'theater_expanding') {
      collapseTheater();
    }
  }, [phase, collapseTheater]);

  // Compute current values (using motion value .get() for immediate values)
  const isExpanding = phase === 'theater_expanding';
  const isCollapsing = phase === 'theater_collapsing';

  return {
    scale: springProgress.get(),
    backdropOpacity: backdropOpacity.get(),
    backdropBlur: backdropBlur.get(),
    layerRevealProgress: Math.max(0, layerRevealProgress.get()),
    isExpanding,
    isCollapsing,
    collapse,
  };
}
