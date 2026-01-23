/**
 * StatCard - Metric display card for summary statistics
 */

import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS, LAYOUT } from "../styles/theme";

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  icon?: string;
  color?: string;
  delay?: number; // Animation delay in frames
  size?: "small" | "medium" | "large";
  trend?: "up" | "down" | "neutral";
}

const SIZE_STYLES = {
  small: {
    padding: "12px 16px",
    labelSize: 10,
    valueSize: 24,
    unitSize: 12,
    iconSize: 16,
  },
  medium: {
    padding: "16px 20px",
    labelSize: 11,
    valueSize: 32,
    unitSize: 14,
    iconSize: 20,
  },
  large: {
    padding: "20px 24px",
    labelSize: 12,
    valueSize: 48,
    unitSize: 16,
    iconSize: 24,
  },
};

const TREND_ICONS = {
  up: "\u2191",
  down: "\u2193",
  neutral: "\u2192",
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  icon,
  color = COLORS.accent,
  delay = 0,
  size = "medium",
  trend,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const sizeStyles = SIZE_STYLES[size];

  // Entrance animation
  const entranceProgress = spring({
    frame: frame - delay,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const opacity = interpolate(entranceProgress, [0, 1], [0, 1], {
    extrapolateRight: "clamp",
  });

  const translateY = interpolate(entranceProgress, [0, 1], [20, 0], {
    extrapolateRight: "clamp",
  });

  const scale = interpolate(entranceProgress, [0, 1], [0.95, 1], {
    extrapolateRight: "clamp",
  });

  // Counting animation for numeric values
  const isNumeric = typeof value === "number";
  const displayValue = isNumeric
    ? Math.round(
        interpolate(
          Math.min(1, (frame - delay) / 30),
          [0, 1],
          [0, value],
          { extrapolateRight: "clamp" }
        )
      )
    : value;

  return (
    <div
      style={{
        padding: sizeStyles.padding,
        backgroundColor: COLORS.surface,
        borderRadius: LAYOUT.cornerRadius,
        border: `1px solid ${COLORS.border}`,
        opacity,
        transform: `translateY(${translateY}px) scale(${scale})`,
        boxShadow: `0 4px 24px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255,255,255,0.03)`,
      }}
    >
      {/* Header row with label and icon */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: sizeStyles.labelSize,
            fontWeight: 600,
            color: COLORS.textMuted,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          {label}
        </span>

        {icon && (
          <span
            style={{
              fontSize: sizeStyles.iconSize,
              color,
              opacity: 0.8,
            }}
          >
            {icon}
          </span>
        )}
      </div>

      {/* Value row */}
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 6,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: sizeStyles.valueSize,
            fontWeight: 700,
            color,
            lineHeight: 1,
          }}
        >
          {displayValue}
        </span>

        {unit && (
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: sizeStyles.unitSize,
              color: COLORS.textMuted,
            }}
          >
            {unit}
          </span>
        )}

        {trend && (
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: sizeStyles.unitSize,
              color:
                trend === "up"
                  ? COLORS.success
                  : trend === "down"
                    ? COLORS.error
                    : COLORS.textMuted,
              marginLeft: 4,
            }}
          >
            {TREND_ICONS[trend]}
          </span>
        )}
      </div>
    </div>
  );
};

export default StatCard;
