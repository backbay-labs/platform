/**
 * DraggableSentinel - The dragged orb that follows cursor
 *
 * Renders as an HTML overlay when a sentinel is being dragged.
 * Shows a glowing energy orb with particle trail effect during drag.
 */

import { useRef, useEffect, memo } from "react";
import type { MonumentType } from "../../types";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface DraggableSentinelProps {
  /** Whether the draggable is currently active/visible */
  active: boolean;
  /** Screen position to render at (cursor position) */
  position: { x: number; y: number };
  /** Hue for the orb color (0-360), defaults to warm amber */
  hue?: number;
  /** Currently hovered monument type (affects color/intensity) */
  hoveredMonument?: MonumentType | null;
  /** Size of the orb in pixels */
  size?: number;
}

// -----------------------------------------------------------------------------
// Monument-specific colors for visual feedback
// -----------------------------------------------------------------------------

const MONUMENT_HUES: Record<MonumentType, number> = {
  claude: 45,    // Amber
  codex: 145,    // Emerald
  opencode: 210, // Azure
  crush: 280,    // Prismatic purple
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

/**
 * Floating orb that follows the cursor during sentinel drag operations.
 * Rendered as an HTML overlay for consistent positioning regardless of camera.
 */
export const DraggableSentinel = memo(function DraggableSentinel({
  active,
  position,
  hue = 45,
  hoveredMonument,
  size = 80,
}: DraggableSentinelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const timeRef = useRef(0);
  const trailRef = useRef<Array<{ x: number; y: number; alpha: number }>>([]);

  // Track position history for trail effect
  const positionHistoryRef = useRef<Array<{ x: number; y: number }>>([]);

  useEffect(() => {
    if (!active) {
      positionHistoryRef.current = [];
      trailRef.current = [];
      return;
    }

    // Add current position to history
    positionHistoryRef.current.push({ ...position });
    if (positionHistoryRef.current.length > 15) {
      positionHistoryRef.current.shift();
    }
  }, [active, position.x, position.y]);

  // Canvas animation loop
  useEffect(() => {
    if (!active) {
      cancelAnimationFrame(animationRef.current);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set up canvas for retina displays
    const scale = window.devicePixelRatio || 1;
    const canvasSize = size * 2; // Extra space for glow
    canvas.width = canvasSize * scale;
    canvas.height = canvasSize * scale;
    canvas.style.width = `${canvasSize}px`;
    canvas.style.height = `${canvasSize}px`;
    ctx.scale(scale, scale);

    const center = canvasSize / 2;
    const baseRadius = size / 3;

    // Determine current hue (blend toward monument hue when hovering)
    const activeHue = hoveredMonument ? MONUMENT_HUES[hoveredMonument] : hue;

    const draw = () => {
      timeRef.current += 0.016;
      const t = timeRef.current;

      ctx.clearRect(0, 0, canvasSize, canvasSize);

      // Intensity based on hover state
      const isHovering = hoveredMonument !== null;
      const glowIntensity = isHovering ? 0.9 : 0.6;
      const pulseAmount = isHovering
        ? Math.sin(t * 8) * 0.15
        : Math.sin(t * 4) * 0.08;

      // Draw outer glow (larger when hovering)
      const glowRadius = baseRadius * (isHovering ? 2.5 : 2);
      const glowGradient = ctx.createRadialGradient(
        center,
        center,
        0,
        center,
        center,
        glowRadius
      );
      glowGradient.addColorStop(0, `hsla(${activeHue}, 80%, 65%, ${glowIntensity * 0.6})`);
      glowGradient.addColorStop(0.4, `hsla(${activeHue}, 70%, 55%, ${glowIntensity * 0.3})`);
      glowGradient.addColorStop(0.7, `hsla(${activeHue}, 60%, 45%, ${glowIntensity * 0.1})`);
      glowGradient.addColorStop(1, `hsla(${activeHue}, 50%, 35%, 0)`);

      ctx.fillStyle = glowGradient;
      ctx.beginPath();
      ctx.arc(center, center, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Draw energy ring
      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(t * (isHovering ? 2 : 1));

      const ringRadius = baseRadius * (1.2 + pulseAmount);
      ctx.strokeStyle = `hsla(${activeHue}, 70%, 60%, ${glowIntensity * 0.6})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ring nodes
      const nodeCount = isHovering ? 6 : 4;
      for (let i = 0; i < nodeCount; i++) {
        const nodeAngle = (i / nodeCount) * Math.PI * 2;
        const nx = Math.cos(nodeAngle) * ringRadius;
        const ny = Math.sin(nodeAngle) * ringRadius;

        ctx.fillStyle = `hsla(${activeHue + 20}, 80%, 70%, ${glowIntensity})`;
        ctx.beginPath();
        ctx.arc(nx, ny, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Draw orbiting particles (when hovering)
      if (isHovering) {
        const particleCount = 12;
        for (let i = 0; i < particleCount; i++) {
          const angle = (i / particleCount) * Math.PI * 2 + t * 3;
          const orbitRadius = baseRadius * 0.9;
          const px = center + Math.cos(angle) * orbitRadius;
          const py = center + Math.sin(angle) * orbitRadius;

          const particleAlpha = 0.6 + Math.sin(t * 8 + i) * 0.3;
          ctx.fillStyle = `hsla(${activeHue}, 90%, 75%, ${particleAlpha})`;
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw inward-flowing energy particles
      const energyParticleCount = isHovering ? 16 : 8;
      for (let i = 0; i < energyParticleCount; i++) {
        const angle = (i / energyParticleCount) * Math.PI * 2 + t * 0.5;
        const progress = ((t * 0.8 + i * 0.05) % 1);
        const dist = baseRadius * 1.8 * (1 - progress);
        const px = center + Math.cos(angle) * dist;
        const py = center + Math.sin(angle) * dist;

        const particleAlpha = progress * 0.7;
        ctx.fillStyle = `hsla(${activeHue + 30}, 85%, 70%, ${particleAlpha})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + progress, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw core orb
      const coreRadius = baseRadius * (0.7 + pulseAmount * 0.3);
      const coreGradient = ctx.createRadialGradient(
        center - coreRadius * 0.2,
        center - coreRadius * 0.2,
        0,
        center,
        center,
        coreRadius
      );
      coreGradient.addColorStop(0, `hsla(${activeHue}, 85%, 85%, 1)`);
      coreGradient.addColorStop(0.4, `hsla(${activeHue}, 80%, 65%, 1)`);
      coreGradient.addColorStop(0.8, `hsla(${activeHue}, 70%, 50%, 0.95)`);
      coreGradient.addColorStop(1, `hsla(${activeHue}, 60%, 40%, 0.9)`);

      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(center, center, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // Inner highlight
      ctx.fillStyle = `hsla(${activeHue + 30}, 100%, 95%, 0.5)`;
      ctx.beginPath();
      ctx.arc(center - coreRadius * 0.25, center - coreRadius * 0.25, coreRadius * 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Center glow point
      ctx.fillStyle = `hsla(${activeHue + 20}, 100%, 90%, 0.8)`;
      ctx.beginPath();
      ctx.arc(center, center, coreRadius * 0.15, 0, Math.PI * 2);
      ctx.fill();

      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationRef.current);
    };
  }, [active, hue, hoveredMonument, size]);

  if (!active) return null;

  const canvasSize = size * 2;

  return (
    <div
      className="draggable-sentinel"
      style={{
        position: "fixed",
        left: position.x - canvasSize / 2,
        top: position.y - canvasSize / 2,
        width: canvasSize,
        height: canvasSize,
        pointerEvents: "none",
        zIndex: 9999,
        transform: "translateZ(0)", // Force GPU compositing
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: "100%",
          height: "100%",
        }}
      />

      {/* Trail effect via CSS */}
      <div
        className="draggable-sentinel__trail"
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at center, hsla(${hoveredMonument ? MONUMENT_HUES[hoveredMonument] : hue}, 70%, 60%, 0.1) 0%, transparent 70%)`,
          filter: "blur(10px)",
          transform: "scale(1.5)",
        }}
      />

      {/* Drop indicator text when hovering monument */}
      {hoveredMonument && (
        <div
          className="draggable-sentinel__target-label"
          style={{
            position: "absolute",
            top: "100%",
            left: "50%",
            transform: "translateX(-50%)",
            marginTop: 8,
            padding: "4px 10px",
            background: `hsla(${MONUMENT_HUES[hoveredMonument]}, 50%, 15%, 0.9)`,
            border: `1px solid hsla(${MONUMENT_HUES[hoveredMonument]}, 60%, 50%, 0.6)`,
            borderRadius: 4,
            color: `hsl(${MONUMENT_HUES[hoveredMonument]}, 80%, 80%)`,
            fontSize: 11,
            fontWeight: 500,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            whiteSpace: "nowrap",
            boxShadow: `0 2px 8px hsla(${MONUMENT_HUES[hoveredMonument]}, 50%, 30%, 0.4)`,
          }}
        >
          Deploy to {hoveredMonument.charAt(0).toUpperCase() + hoveredMonument.slice(1)}
        </div>
      )}
    </div>
  );
});

export default DraggableSentinel;
