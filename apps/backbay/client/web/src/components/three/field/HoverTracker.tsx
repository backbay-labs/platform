'use client';

/**
 * Hover Tracker
 *
 * Captures mouse movements and clicks across the viewport
 * and sends them to the field bus for visual effects.
 */

import { useEffect, useRef, useCallback } from 'react';
import styled from 'styled-components';
import { useFieldEmitters } from '@/providers/FieldBusProvider';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const TrackerOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: auto;
`;

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface HoverTrackerProps {
  /** Whether to track hover events */
  trackHover?: boolean;
  /** Whether to track click events */
  trackClick?: boolean;
  /** Throttle interval for hover events (ms) */
  throttleMs?: number;
  /** Children to render inside the tracker */
  children?: React.ReactNode;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function HoverTracker({
  trackHover = true,
  trackClick = true,
  throttleMs = 16, // ~60fps
  children,
}: HoverTrackerProps) {
  const { emitHover, emitHoverLeave, emitBurst } = useFieldEmitters();
  const lastEmitRef = useRef(0);
  const isHoveringRef = useRef(false);

  // Throttled hover handler
  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!trackHover) return;

      const now = Date.now();
      if (now - lastEmitRef.current < throttleMs) return;
      lastEmitRef.current = now;

      // Determine intent based on button state
      const intent = e.buttons > 0 ? 'etch' : 'probe';
      emitHover(e.clientX, e.clientY, intent);
      isHoveringRef.current = true;
    },
    [trackHover, throttleMs, emitHover]
  );

  // Mouse leave handler
  const handleMouseLeave = useCallback(() => {
    if (isHoveringRef.current) {
      emitHoverLeave();
      isHoveringRef.current = false;
    }
  }, [emitHoverLeave]);

  // Click handler
  const handleClick = useCallback(
    (e: MouseEvent) => {
      if (!trackClick) return;
      emitBurst(e.clientX, e.clientY, 0.8, 0.1);
    },
    [trackClick, emitBurst]
  );

  // Attach listeners to window for full viewport coverage
  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('click', handleClick);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('click', handleClick);
    };
  }, [handleMouseMove, handleMouseLeave, handleClick]);

  // Render children if provided, otherwise render invisible overlay
  if (children) {
    return <>{children}</>;
  }

  return <TrackerOverlay data-hover-tracker />;
}

export default HoverTracker;
