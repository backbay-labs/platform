/**
 * FramePlayer
 *
 * CSS-stacked frame renderer for sigil animations.
 * All 8 frames are stacked absolutely; only opacity animates.
 * GPU-accelerated, no layout thrashing.
 */

import React, { useMemo } from 'react';
import type { StyleProfile } from './types';

interface FramePlayerProps {
  /** Array of 8 SVG strings */
  frames: string[];
  /** Currently active frame index (0-7) */
  activeFrame: number;
  /** Style profile for transition timing */
  profile: StyleProfile;
  /** Size in pixels */
  size: number;
  /** Optional CSS class */
  className?: string;
  /** Optional inline styles */
  style?: React.CSSProperties;
}

export function FramePlayer({
  frames,
  activeFrame,
  profile,
  size,
  className,
  style,
}: FramePlayerProps) {
  // Transition duration is ~1/4 of frame duration for smooth crossfade
  const transitionMs = useMemo(() => {
    const frameDuration = profile.duration / 8;
    return Math.min(frameDuration * 0.4, 100);
  }, [profile.duration]);

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: size,
        height: size,
        // Performance: contain to prevent layout thrashing
        contain: 'layout paint',
        ...style,
      }}
    >
      {frames.map((svg, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            inset: 0,
            opacity: i === activeFrame ? 1 : 0,
            transition: `opacity ${transitionMs}ms ${profile.easing}`,
            willChange: 'opacity',
            pointerEvents: 'none',
          }}
          // Accessibility: only active frame should be visible to screen readers
          aria-hidden={i !== activeFrame}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ))}
      <style>{`
        /* Ensure SVGs fill container */
        div > div > svg {
          width: 100%;
          height: 100%;
          display: block;
        }
        /* Reduced motion: instant transitions */
        @media (prefers-reduced-motion: reduce) {
          div > div {
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Static Fallback (for reduced motion)
// ─────────────────────────────────────────────────────────────────────────────

interface StaticSigilProps {
  /** Single SVG string */
  svg: string;
  /** Size in pixels */
  size: number;
  /** Optional CSS class */
  className?: string;
  /** Optional inline styles */
  style?: React.CSSProperties;
}

export function StaticSigil({ svg, size, className, style }: StaticSigilProps) {
  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        contain: 'layout paint',
        ...style,
      }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
