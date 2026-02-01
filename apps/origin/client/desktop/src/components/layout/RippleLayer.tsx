/**
 * RippleLayer - Ambient pointer-tracking ripple effects
 *
 * Creates subtle visual feedback following pointer movement.
 * Respects reduced motion preferences and theme modes.
 *
 * Features:
 * - Smooth eased following of pointer position
 * - Dual-layer gradient ripples
 * - Theme-aware colors
 * - Performance-optimized with RAF
 * - Reduced motion support
 */

import React, { useRef, useEffect, useState, useCallback } from "react";
import { motion, useSpring, useMotionValue } from "framer-motion";
import { useTheme } from "@/theme";

// =============================================================================
// Types
// =============================================================================

interface RippleLayerProps {
  /** Enable/disable the effect */
  enabled?: boolean;
  /** Opacity when active (0-1) */
  activeOpacity?: number;
  /** Opacity when inactive (0-1) */
  inactiveOpacity?: number;
  /** Size of the ripple in pixels */
  size?: number;
  /** Additional class name */
  className?: string;
}

// =============================================================================
// RippleLayer Component
// =============================================================================

export function RippleLayer({
  enabled = true,
  activeOpacity = 0.6,
  inactiveOpacity = 0.2,
  size = 400,
  className,
}: RippleLayerProps) {
  const { shouldShowRipples, shouldReduceMotion, theme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isActive, setIsActive] = useState(false);
  const activityTimeoutRef = useRef<number | null>(null);

  // Motion values for smooth animation
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Spring-animated values for smooth following
  const springConfig = { damping: 25, stiffness: 150 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  // Handle pointer movement
  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);

      // Mark as active
      setIsActive(true);

      // Reset activity timeout
      if (activityTimeoutRef.current) {
        window.clearTimeout(activityTimeoutRef.current);
      }
      activityTimeoutRef.current = window.setTimeout(() => {
        setIsActive(false);
      }, 2000);
    },
    [mouseX, mouseY]
  );

  // Handle pointer leave
  const handlePointerLeave = useCallback(() => {
    setIsActive(false);
  }, []);

  // Set up event listeners
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !enabled || !shouldShowRipples) return;

    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerleave", handlePointerLeave);

    return () => {
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      if (activityTimeoutRef.current) {
        window.clearTimeout(activityTimeoutRef.current);
      }
    };
  }, [enabled, shouldShowRipples, handlePointerMove, handlePointerLeave]);

  // Don't render if disabled or reduced motion
  if (!enabled || !shouldShowRipples || shouldReduceMotion) {
    return null;
  }

  const { ripplePrimary, rippleSecondary } = theme.ambient;

  return (
    <div ref={containerRef} className={`ripple-layer ${className ?? ""}`}>
      {/* Primary ripple */}
      <motion.div
        className="ripple-blob ripple-primary"
        style={{
          x: smoothX,
          y: smoothY,
          width: size,
          height: size,
          background: `radial-gradient(circle, ${ripplePrimary} 0%, transparent 70%)`,
        }}
        animate={{
          opacity: isActive ? activeOpacity : inactiveOpacity,
          scale: isActive ? 1 : 0.85,
        }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      />

      {/* Secondary ripple (offset and delayed) */}
      <motion.div
        className="ripple-blob ripple-secondary"
        style={{
          x: smoothX,
          y: smoothY,
          width: size * 0.7,
          height: size * 0.7,
          background: `radial-gradient(circle, ${rippleSecondary} 0%, transparent 60%)`,
        }}
        animate={{
          opacity: isActive ? activeOpacity * 0.6 : inactiveOpacity * 0.5,
          scale: isActive ? 1.05 : 0.9,
        }}
        transition={{ duration: 0.5, ease: "easeOut", delay: 0.05 }}
      />
    </div>
  );
}

// =============================================================================
// ClickRipple - Click feedback effect
// =============================================================================

interface ClickRippleProps {
  /** Duration of the ripple animation in ms */
  duration?: number;
  /** Color of the ripple */
  color?: string;
}

interface RippleInstance {
  id: string;
  x: number;
  y: number;
  size: number;
}

export function ClickRipple({ duration = 600, color }: ClickRippleProps) {
  const [ripples, setRipples] = useState<RippleInstance[]>([]);
  const { theme, shouldReduceMotion } = useTheme();

  const rippleColor = color ?? theme.ambient.ripplePrimary;

  // Handle click to add ripple
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (shouldReduceMotion) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const size = Math.max(rect.width, rect.height) * 2;

      const id = `ripple-${Date.now()}`;
      setRipples((prev) => [...prev, { id, x, y, size }]);

      // Remove ripple after animation
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, duration);
    },
    [duration, shouldReduceMotion]
  );

  return (
    <div className="click-ripple-container" onClick={handleClick}>
      {ripples.map((ripple) => (
        <motion.span
          key={ripple.id}
          className="click-ripple"
          style={{
            left: ripple.x,
            top: ripple.y,
            width: ripple.size,
            height: ripple.size,
            background: `radial-gradient(circle, ${rippleColor} 0%, transparent 70%)`,
          }}
          initial={{ scale: 0, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: duration / 1000, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

export default RippleLayer;
