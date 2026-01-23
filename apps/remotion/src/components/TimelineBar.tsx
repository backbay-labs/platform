/**
 * TimelineBar - Horizontal progress bar showing overall run progress
 */

import { interpolate, useCurrentFrame } from "remotion";
import { COLORS, FONTS, LAYOUT } from "../styles/theme";

interface TimelineBarProps {
  progress: number; // 0-1
}

export const TimelineBar: React.FC<TimelineBarProps> = ({ progress }) => {
  const frame = useCurrentFrame();

  // Subtle pulse animation on the progress indicator
  const pulseOpacity = interpolate(
    Math.sin(frame * 0.15),
    [-1, 1],
    [0.6, 1]
  );

  return (
    <div style={styles.container}>
      {/* Track */}
      <div style={styles.track}>
        {/* Progress fill */}
        <div
          style={{
            ...styles.fill,
            width: `${progress * 100}%`,
          }}
        />

        {/* Playhead indicator */}
        <div
          style={{
            ...styles.playhead,
            left: `${progress * 100}%`,
            opacity: pulseOpacity,
          }}
        />

        {/* Tick marks */}
        {[0.25, 0.5, 0.75].map((tick) => (
          <div
            key={tick}
            style={{
              ...styles.tick,
              left: `${tick * 100}%`,
            }}
          />
        ))}
      </div>

      {/* Labels */}
      <div style={styles.labels}>
        <span style={styles.label}>0%</span>
        <span style={styles.label}>25%</span>
        <span style={styles.label}>50%</span>
        <span style={styles.label}>75%</span>
        <span style={styles.label}>100%</span>
      </div>

      {/* Current progress label */}
      <div
        style={{
          ...styles.currentLabel,
          left: `${Math.min(85, Math.max(5, progress * 100))}%`,
        }}
      >
        {Math.round(progress * 100)}%
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    position: "relative",
    width: "100%",
    height: 48,
  },
  track: {
    position: "absolute",
    top: 8,
    left: 0,
    right: 0,
    height: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    border: `1px solid ${COLORS.border}`,
    overflow: "visible",
  },
  fill: {
    position: "absolute",
    top: 0,
    left: 0,
    height: "100%",
    background: `linear-gradient(90deg, ${COLORS.accent}, ${COLORS.success})`,
    borderRadius: 3,
    transition: "width 0.1s linear",
  },
  playhead: {
    position: "absolute",
    top: -4,
    width: 3,
    height: 16,
    backgroundColor: COLORS.text,
    borderRadius: 2,
    transform: "translateX(-50%)",
    boxShadow: `0 0 12px ${COLORS.accentGlow}`,
  },
  tick: {
    position: "absolute",
    top: -2,
    width: 1,
    height: 12,
    backgroundColor: COLORS.borderSubtle,
    transform: "translateX(-50%)",
  },
  labels: {
    position: "absolute",
    top: 22,
    left: 0,
    right: 0,
    display: "flex",
    justifyContent: "space-between",
    paddingLeft: 2,
    paddingRight: 2,
  },
  label: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.textSubtle,
  },
  currentLabel: {
    position: "absolute",
    top: -16,
    transform: "translateX(-50%)",
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: 600,
    color: COLORS.accent,
    padding: "2px 6px",
    backgroundColor: COLORS.surface,
    borderRadius: 4,
    border: `1px solid ${COLORS.accent}`,
  },
};

export default TimelineBar;
