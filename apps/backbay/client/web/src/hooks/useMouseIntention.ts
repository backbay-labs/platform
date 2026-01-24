'use client';

import { useEffect, useRef, useState, useCallback, type RefObject } from 'react';

// =============================================================================
// MOUSE INTENTION DETECTION
// =============================================================================
// Detects when the user is "intending" to interact with a target element
// by analyzing mouse proximity AND trajectory toward the target.
//
// This creates a more intelligent, anticipatory UI that reveals controls
// before the user actually hovers over them.

interface MouseIntentionOptions {
  /** Distance threshold in pixels (default: 80) */
  proximityThreshold?: number;
  /** Angle cone in degrees - how directly must mouse point at target (default: 60) */
  angleCone?: number;
  /** Minimum velocity to count as intentional movement (default: 2) */
  minVelocity?: number;
  /** How many frames to average for smoothing (default: 3) */
  smoothingFrames?: number;
  /** Delay before hiding after intention lost (default: 300ms) */
  hideDelay?: number;
}

interface MouseIntentionResult {
  /** Whether the user appears to be intending to interact */
  isIntending: boolean;
  /** Current distance to target center */
  proximity: number;
  /** Whether mouse is currently over the target */
  isHovering: boolean;
}

interface Vector2 {
  x: number;
  y: number;
}

function magnitude(v: Vector2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}

function normalize(v: Vector2): Vector2 {
  const mag = magnitude(v);
  if (mag === 0) return { x: 0, y: 0 };
  return { x: v.x / mag, y: v.y / mag };
}

function dot(a: Vector2, b: Vector2): number {
  return a.x * b.x + a.y * b.y;
}

export function useMouseIntention(
  targetRef: RefObject<HTMLElement | null>,
  options: MouseIntentionOptions = {}
): MouseIntentionResult {
  const {
    proximityThreshold = 80,
    angleCone = 60,
    minVelocity = 2,
    smoothingFrames = 3,
    hideDelay = 300,
  } = options;

  const [isIntending, setIsIntending] = useState(false);
  const [proximity, setProximity] = useState(Infinity);
  const [isHovering, setIsHovering] = useState(false);

  // Track mouse positions for velocity calculation
  const positionHistory = useRef<Vector2[]>([]);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  // Ref to track current intending state to avoid stale closure
  const isIntendingRef = useRef(isIntending);
  isIntendingRef.current = isIntending;

  const calculateIntention = useCallback(
    (mousePos: Vector2) => {
      const target = targetRef.current;
      if (!target) return { intending: false, dist: Infinity, hovering: false };

      // Get target bounds with some padding for the hover zone
      const rect = target.getBoundingClientRect();
      const targetCenter: Vector2 = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };

      // Calculate distance to target center
      const toTarget: Vector2 = {
        x: targetCenter.x - mousePos.x,
        y: targetCenter.y - mousePos.y,
      };
      const dist = magnitude(toTarget);

      // Check if hovering directly over target (with padding)
      const padding = 20;
      const hovering =
        mousePos.x >= rect.left - padding &&
        mousePos.x <= rect.right + padding &&
        mousePos.y >= rect.top - padding &&
        mousePos.y <= rect.bottom + padding;

      if (hovering) {
        return { intending: true, dist, hovering: true };
      }

      // Not close enough - no intention
      if (dist > proximityThreshold) {
        return { intending: false, dist, hovering: false };
      }

      // Calculate velocity from position history
      const history = positionHistory.current;
      if (history.length < 2) {
        return { intending: false, dist, hovering: false };
      }

      // Average velocity over recent frames
      let avgVelocity: Vector2 = { x: 0, y: 0 };
      const framesToUse = Math.min(smoothingFrames, history.length - 1);

      for (let i = 0; i < framesToUse; i++) {
        const curr = history[history.length - 1 - i];
        const prev = history[history.length - 2 - i];
        avgVelocity.x += curr.x - prev.x;
        avgVelocity.y += curr.y - prev.y;
      }
      avgVelocity.x /= framesToUse;
      avgVelocity.y /= framesToUse;

      const speed = magnitude(avgVelocity);

      // Not moving fast enough to be intentional
      if (speed < minVelocity) {
        // But if very close, still show intention
        if (dist < proximityThreshold * 0.4) {
          return { intending: true, dist, hovering: false };
        }
        return { intending: false, dist, hovering: false };
      }

      // Calculate angle between velocity and direction to target
      const velocityDir = normalize(avgVelocity);
      const targetDir = normalize(toTarget);
      const dotProduct = dot(velocityDir, targetDir);

      // dot product of 1 = same direction, 0 = perpendicular, -1 = opposite
      // Convert angle cone from degrees to dot product threshold
      const angleThreshold = Math.cos((angleCone * Math.PI) / 180);

      const intending = dotProduct >= angleThreshold;

      return { intending, dist, hovering: false };
    },
    [targetRef, proximityThreshold, angleCone, minVelocity, smoothingFrames]
  );

  useEffect(() => {
    let mounted = true;

    const handleMouseMove = (e: MouseEvent) => {
      const mousePos: Vector2 = { x: e.clientX, y: e.clientY };

      // Update position history
      positionHistory.current.push(mousePos);
      if (positionHistory.current.length > 10) {
        positionHistory.current.shift();
      }

      // Throttle calculations with RAF
      if (rafRef.current) return;

      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;

        // CRITICAL: Check if component is still mounted before updating state
        if (!mounted) return;

        const { intending, dist, hovering } = calculateIntention(mousePos);

        // Only update state when values actually change to prevent infinite loops
        setProximity((prev) => (prev === dist ? prev : dist));
        setIsHovering((prev) => (prev === hovering ? prev : hovering));

        if (intending) {
          // Clear any pending hide timeout
          if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
            hideTimeoutRef.current = null;
          }
          setIsIntending(true);
        } else if (isIntendingRef.current) {
          // Use ref to get current value, avoiding stale closure
          // Delay hiding to prevent flicker
          if (!hideTimeoutRef.current) {
            hideTimeoutRef.current = setTimeout(() => {
              if (mounted) {
                setIsIntending(false);
              }
              hideTimeoutRef.current = null;
            }, hideDelay);
          }
        }
      });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    return () => {
      mounted = false;
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
  }, [calculateIntention, hideDelay]);

  return { isIntending, proximity, isHovering };
}
