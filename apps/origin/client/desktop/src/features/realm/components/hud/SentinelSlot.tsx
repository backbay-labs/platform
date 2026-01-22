/**
 * SentinelSlot - Individual Glyph Sentinel slot component
 *
 * A dark glass container housing a glowing orb that represents a deployable sentinel.
 * Each slot shows state visuals (idle rotating, charging particles, deployed dim, returning pulse).
 */

import { useRef, useEffect, useCallback } from "react";
import "./sentinel-hotbar.css";

export type SentinelState = "idle" | "charging" | "deployed" | "returning";

export interface SentinelSlotProps {
  /** Slot index (1-4) */
  index: 1 | 2 | 3 | 4;
  /** Current sentinel state */
  state: SentinelState;
  /** Optional sentinel name */
  name?: string;
  /** Called when drag starts */
  onDragStart?: (index: number) => void;
  /** Called when slot is selected (click or key) */
  onSelect?: (index: number) => void;
  /** Whether this slot is currently selected */
  selected?: boolean;
  /** Hue for the orb color (0-360) */
  hue?: number;
}

/**
 * Individual sentinel slot with orb visual
 */
export function SentinelSlot({
  index,
  state,
  name,
  onDragStart,
  onSelect,
  selected = false,
  hue = 45 + (index - 1) * 60, // Default: warm amber progressing to cool
}: SentinelSlotProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const timeRef = useRef(0);

  const handleClick = useCallback(() => {
    onSelect?.(index);
  }, [index, onSelect]);

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      if (state === "deployed") {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData("sentinel-index", String(index));
      e.dataTransfer.effectAllowed = "move";
      onDragStart?.(index);
    },
    [index, state, onDragStart]
  );

  // Canvas orb animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = 64;
    canvas.width = size * 2; // For retina
    canvas.height = size * 2;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.scale(2, 2);

    const center = size / 2;
    const baseRadius = 18;

    const draw = () => {
      timeRef.current += 0.016;
      const t = timeRef.current;

      ctx.clearRect(0, 0, size, size);

      // State-based parameters
      let glowIntensity = 0.6;
      let rotationSpeed = 0.5;
      let orbAlpha = 1;
      let pulseAmount = 0;
      let particleCount = 0;
      let particleDirection = 1; // 1 = outward, -1 = inward

      switch (state) {
        case "idle":
          glowIntensity = 0.4 + Math.sin(t * 2) * 0.1;
          rotationSpeed = 0.5;
          break;
        case "charging":
          glowIntensity = 0.7 + Math.sin(t * 6) * 0.2;
          pulseAmount = Math.sin(t * 4) * 0.15;
          particleCount = 12;
          particleDirection = -1; // Particles flow inward
          break;
        case "deployed":
          glowIntensity = 0.15;
          orbAlpha = 0.3;
          rotationSpeed = 0.1;
          break;
        case "returning":
          glowIntensity = 0.5 + Math.sin(t * 8) * 0.3;
          pulseAmount = Math.sin(t * 6) * 0.2;
          particleCount = 8;
          particleDirection = 1;
          break;
      }

      // Draw outer glow
      const glowGradient = ctx.createRadialGradient(
        center,
        center,
        0,
        center,
        center,
        baseRadius * 1.8
      );
      glowGradient.addColorStop(0, `hsla(${hue}, 70%, 60%, ${glowIntensity * 0.5})`);
      glowGradient.addColorStop(0.5, `hsla(${hue}, 60%, 50%, ${glowIntensity * 0.2})`);
      glowGradient.addColorStop(1, `hsla(${hue}, 50%, 40%, 0)`);

      ctx.fillStyle = glowGradient;
      ctx.beginPath();
      ctx.arc(center, center, baseRadius * 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Draw particles for charging/returning states
      if (particleCount > 0) {
        for (let i = 0; i < particleCount; i++) {
          const angle = (i / particleCount) * Math.PI * 2 + t * rotationSpeed * 2;
          const particleProgress = ((t * 0.5 + i * 0.1) % 1);
          const particleDist = particleDirection === -1
            ? baseRadius * 1.5 * (1 - particleProgress)
            : baseRadius * 0.5 + particleProgress * baseRadius;

          const px = center + Math.cos(angle) * particleDist;
          const py = center + Math.sin(angle) * particleDist;
          const particleAlpha = particleDirection === -1
            ? particleProgress
            : 1 - particleProgress;

          ctx.fillStyle = `hsla(${hue}, 80%, 70%, ${particleAlpha * 0.8})`;
          ctx.beginPath();
          ctx.arc(px, py, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw rotating ring
      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(t * rotationSpeed);

      const currentRadius = baseRadius * (1 + pulseAmount);

      // Ring
      ctx.strokeStyle = `hsla(${hue}, 50%, 45%, ${orbAlpha * 0.5})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, currentRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Ring markers
      for (let i = 0; i < 4; i++) {
        const markerAngle = (i / 4) * Math.PI * 2;
        const mx = Math.cos(markerAngle) * currentRadius;
        const my = Math.sin(markerAngle) * currentRadius;
        ctx.fillStyle = `hsla(${hue}, 60%, 60%, ${orbAlpha * 0.8})`;
        ctx.beginPath();
        ctx.arc(mx, my, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Draw orb core
      const coreGradient = ctx.createRadialGradient(
        center - 4,
        center - 4,
        0,
        center,
        center,
        baseRadius * 0.7
      );
      coreGradient.addColorStop(0, `hsla(${hue}, 80%, 80%, ${orbAlpha})`);
      coreGradient.addColorStop(0.5, `hsla(${hue}, 70%, 55%, ${orbAlpha})`);
      coreGradient.addColorStop(1, `hsla(${hue}, 60%, 35%, ${orbAlpha * 0.8})`);

      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(center, center, baseRadius * 0.6 * (1 + pulseAmount * 0.5), 0, Math.PI * 2);
      ctx.fill();

      // Inner highlight
      ctx.fillStyle = `hsla(${hue + 20}, 90%, 90%, ${orbAlpha * 0.3})`;
      ctx.beginPath();
      ctx.arc(center - 3, center - 3, 4, 0, Math.PI * 2);
      ctx.fill();

      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationRef.current);
    };
  }, [state, hue]);

  return (
    <button
      className={`sentinel-slot sentinel-slot--${state} ${selected ? "sentinel-slot--selected" : ""}`}
      onClick={handleClick}
      draggable={state !== "deployed"}
      onDragStart={handleDragStart}
      aria-label={`Sentinel ${index}${name ? `: ${name}` : ""} - ${state}`}
      data-state={state}
    >
      {/* Glass container */}
      <div className="sentinel-slot__glass">
        {/* Orb canvas */}
        <canvas ref={canvasRef} className="sentinel-slot__orb" />
      </div>

      {/* Key hint */}
      <span className="sentinel-slot__key">{index}</span>

      {/* Name tooltip on hover */}
      {name && <span className="sentinel-slot__name">{name}</span>}

      {/* Selection indicator */}
      {selected && <div className="sentinel-slot__selection-ring" />}
    </button>
  );
}

export default SentinelSlot;
