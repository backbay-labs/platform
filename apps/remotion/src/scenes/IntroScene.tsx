/**
 * IntroScene - Title card with run metadata
 */

import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { RunMeta } from "../types";
import { COLORS, FONTS, GRADIENTS } from "../styles/theme";

interface IntroSceneProps {
  runMeta: RunMeta;
}

export const IntroScene: React.FC<IntroSceneProps> = ({ runMeta }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Staggered entrance animations
  const titleSpring = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const subtitleSpring = spring({
    frame: frame - 10,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const statsSpring = spring({
    frame: frame - 20,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const dividerSpring = spring({
    frame: frame - 15,
    fps,
    config: { damping: 30, stiffness: 100 },
  });

  // Background particles animation
  const particlePhase = frame * 0.02;

  // Format date
  const startDate = new Date(runMeta.startTime);
  const formattedDate = startDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const formattedTime = startDate.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        justifyContent: "center",
        alignItems: "center",
        fontFamily: FONTS.sans,
      }}
    >
      {/* Background gradient */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: GRADIENTS.darkRadial,
          opacity: 0.8,
        }}
      />

      {/* Animated grid lines */}
      <svg
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.1,
        }}
      >
        {Array.from({ length: 20 }).map((_, i) => (
          <line
            key={`h-${i}`}
            x1="0"
            y1={`${i * 5}%`}
            x2="100%"
            y2={`${i * 5}%`}
            stroke={COLORS.accent}
            strokeWidth={0.5}
            opacity={interpolate(
              Math.sin(particlePhase + i * 0.3),
              [-1, 1],
              [0.2, 0.5]
            )}
          />
        ))}
        {Array.from({ length: 40 }).map((_, i) => (
          <line
            key={`v-${i}`}
            x1={`${i * 2.5}%`}
            y1="0"
            x2={`${i * 2.5}%`}
            y2="100%"
            stroke={COLORS.accent}
            strokeWidth={0.5}
            opacity={interpolate(
              Math.sin(particlePhase + i * 0.2),
              [-1, 1],
              [0.1, 0.3]
            )}
          />
        ))}
      </svg>

      {/* CYNTRA badge */}
      <div
        style={{
          position: "absolute",
          top: 60,
          left: 60,
          opacity: interpolate(titleSpring, [0, 1], [0, 0.6]),
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: 14,
            fontWeight: 600,
            color: COLORS.accent,
            letterSpacing: "0.2em",
            textTransform: "uppercase",
          }}
        >
          CYNTRA RUN FILM
        </span>
      </div>

      {/* Main content */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 24,
        }}
      >
        {/* Project name */}
        <div
          style={{
            opacity: interpolate(titleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(titleSpring, [0, 1], [40, 0])}px)`,
          }}
        >
          <h1
            style={{
              fontSize: 72,
              fontWeight: 700,
              color: COLORS.text,
              letterSpacing: "-0.02em",
              margin: 0,
              textShadow: `0 4px 24px rgba(0,0,0,0.5)`,
            }}
          >
            {runMeta.projectName}
          </h1>
        </div>

        {/* Animated divider */}
        <div
          style={{
            width: interpolate(dividerSpring, [0, 1], [0, 400]),
            height: 2,
            background: GRADIENTS.accentBeam,
            borderRadius: 1,
          }}
        />

        {/* Run ID */}
        <div
          style={{
            opacity: interpolate(subtitleSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(subtitleSpring, [0, 1], [20, 0])}px)`,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 24,
              color: COLORS.accent,
              letterSpacing: "0.02em",
            }}
          >
            {runMeta.runId}
          </span>
        </div>

        {/* Stats row */}
        <div
          style={{
            opacity: interpolate(statsSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(statsSpring, [0, 1], [20, 0])}px)`,
            display: "flex",
            gap: 48,
            marginTop: 24,
          }}
        >
          <StatItem
            label="Episodes"
            value={runMeta.totalEpisodes}
            color={COLORS.textMuted}
          />
          <StatItem
            label="Passed"
            value={runMeta.successCount}
            color={COLORS.success}
          />
          <StatItem
            label="Failed"
            value={runMeta.failureCount}
            color={COLORS.error}
          />
        </div>

        {/* Date/time */}
        <div
          style={{
            opacity: interpolate(statsSpring, [0, 1], [0, 0.6]),
            marginTop: 32,
            display: "flex",
            gap: 24,
            fontFamily: FONTS.mono,
            fontSize: 14,
            color: COLORS.textSubtle,
          }}
        >
          <span>{formattedDate}</span>
          <span>{formattedTime}</span>
        </div>
      </div>

      {/* Bottom corner decoration */}
      <div
        style={{
          position: "absolute",
          bottom: 60,
          right: 60,
          opacity: interpolate(statsSpring, [0, 1], [0, 0.4]),
        }}
      >
        <svg width={80} height={80} viewBox="0 0 80 80">
          <path
            d="M 0 80 L 80 80 L 80 0"
            fill="none"
            stroke={COLORS.accent}
            strokeWidth={1}
            opacity={0.5}
          />
          <path
            d="M 20 80 L 80 80 L 80 20"
            fill="none"
            stroke={COLORS.accent}
            strokeWidth={1}
            opacity={0.3}
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
};

// Helper component for stat items
const StatItem: React.FC<{
  label: string;
  value: number;
  color: string;
}> = ({ label, value, color }) => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 4,
    }}
  >
    <span
      style={{
        fontFamily: FONTS.mono,
        fontSize: 36,
        fontWeight: 600,
        color,
      }}
    >
      {value}
    </span>
    <span
      style={{
        fontFamily: FONTS.mono,
        fontSize: 12,
        color: COLORS.textMuted,
        textTransform: "uppercase",
        letterSpacing: "0.1em",
      }}
    >
      {label}
    </span>
  </div>
);

export default IntroScene;
