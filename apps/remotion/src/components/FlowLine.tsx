/**
 * FlowLine - Animated connection line between elements
 */

import { interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../styles/theme";

interface FlowLineProps {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  color?: string;
  animated?: boolean;
  progress?: number; // 0-1, how much of the line to show
  thickness?: number;
  dashed?: boolean;
  glow?: boolean;
}

export const FlowLine: React.FC<FlowLineProps> = ({
  startX,
  startY,
  endX,
  endY,
  color = COLORS.accent,
  animated = true,
  progress = 1,
  thickness = 2,
  dashed = false,
  glow = true,
}) => {
  const frame = useCurrentFrame();

  // Calculate line properties
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
  const angle = Math.atan2(deltaY, deltaX) * (180 / Math.PI);

  // Animated dash offset
  const dashOffset = animated
    ? interpolate(frame % 60, [0, 60], [0, -20])
    : 0;

  // Visible length based on progress
  const visibleLength = length * progress;

  // Create bezier control points for a smooth curve
  const midX = (startX + endX) / 2;
  const controlOffset = Math.min(length * 0.3, 100);

  // SVG path for curved line
  const pathD = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;

  return (
    <svg
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      <defs>
        {/* Glow filter */}
        {glow && (
          <filter id={`glow-${startX}-${startY}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}

        {/* Gradient for line */}
        <linearGradient
          id={`line-gradient-${startX}-${startY}`}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="0%"
        >
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="50%" stopColor={color} stopOpacity={1} />
          <stop offset="100%" stopColor={color} stopOpacity={0.3} />
        </linearGradient>
      </defs>

      {/* Main line */}
      <path
        d={pathD}
        fill="none"
        stroke={glow ? `url(#line-gradient-${startX}-${startY})` : color}
        strokeWidth={thickness}
        strokeDasharray={dashed ? "8 4" : `${visibleLength} ${length}`}
        strokeDashoffset={dashed ? dashOffset : length - visibleLength}
        strokeLinecap="round"
        filter={glow ? `url(#glow-${startX}-${startY})` : undefined}
        opacity={0.8}
      />

      {/* Flow particles (when animated) */}
      {animated && progress >= 1 && (
        <>
          {[0, 0.33, 0.66].map((offset, i) => {
            const particleProgress = ((frame * 0.02 + offset) % 1);
            const particleX = startX + (midX - startX) * 2 * particleProgress + (endX - midX) * Math.max(0, (particleProgress - 0.5) * 2);
            const particleY = startY + (endY - startY) * particleProgress;

            return (
              <circle
                key={i}
                cx={particleX}
                cy={particleY}
                r={3}
                fill={color}
                opacity={interpolate(particleProgress, [0, 0.5, 1], [0, 1, 0])}
              />
            );
          })}
        </>
      )}

      {/* End cap indicator */}
      {progress >= 1 && (
        <circle
          cx={endX}
          cy={endY}
          r={4}
          fill={color}
          filter={glow ? `url(#glow-${startX}-${startY})` : undefined}
        >
          {animated && (
            <animate
              attributeName="r"
              values="3;5;3"
              dur="1s"
              repeatCount="indefinite"
            />
          )}
        </circle>
      )}
    </svg>
  );
};

export default FlowLine;
