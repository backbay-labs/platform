/**
 * OutlierScene - Highlight anomaly moments with beacon overlays
 */

import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { SwarmEpisode, OutlierBeacon } from "../types";
import { COLORS, FONTS, LAYOUT } from "../styles/theme";

interface OutlierSceneProps {
  beacons: OutlierBeacon[];
  episodes: SwarmEpisode[];
  progress: number; // 0-1
}

// Severity-based styling
const SEVERITY_STYLES = {
  critical: {
    color: COLORS.error,
    glow: COLORS.errorGlow,
    pulseSpeed: 0.15,
    icon: "\u26A0", // warning triangle
  },
  warning: {
    color: COLORS.warning,
    glow: COLORS.warningGlow,
    pulseSpeed: 0.1,
    icon: "\u26A1", // lightning
  },
  info: {
    color: COLORS.info,
    glow: COLORS.infoGlow,
    pulseSpeed: 0.08,
    icon: "\u2139", // info
  },
};

// Type-specific icons
const TYPE_ICONS: Record<OutlierBeacon["type"], string> = {
  slow_p95: "\u23F1", // Clock
  retry: "\u21BB", // Retry
  timeout: "\u23F0", // Alarm
  policy_stall: "\u26D4", // Stop
  gate_failure: "\u2717", // X
};

// Type labels
const TYPE_LABELS: Record<OutlierBeacon["type"], string> = {
  slow_p95: "Slow P95",
  retry: "Retry",
  timeout: "Timeout",
  policy_stall: "Policy Stall",
  gate_failure: "Gate Failure",
};

export const OutlierScene: React.FC<OutlierSceneProps> = ({
  beacons,
  episodes,
  progress,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (beacons.length === 0 || episodes.length === 0) {
    return null;
  }

  // Calculate time bounds
  const minTime = Math.min(...episodes.map((e) => e.startMs));
  const maxTime = Math.max(...episodes.map((e) => e.endMs || e.startMs + 1000));
  const duration = maxTime - minTime;
  const currentTime = minTime + duration * progress;

  // Map beacons to episode timestamps
  const beaconPositions = beacons
    .map((beacon) => {
      const episode = episodes.find((e) => e.id === beacon.episodeRef);
      if (!episode) return null;

      const timestamp = episode.startMs;
      const x = ((timestamp - minTime) / duration) * 100;

      // Check if beacon should be visible (episode has started)
      const isVisible = timestamp <= currentTime;
      // Calculate how recently the beacon appeared
      const timeSinceAppear = currentTime - timestamp;
      const isRecent = timeSinceAppear >= 0 && timeSinceAppear < 3000;

      return {
        beacon,
        x,
        isVisible,
        isRecent,
        timestamp,
      };
    })
    .filter(Boolean) as Array<{
    beacon: OutlierBeacon;
    x: number;
    isVisible: boolean;
    isRecent: boolean;
    timestamp: number;
  }>;

  // Get visible beacons
  const visibleBeacons = beaconPositions.filter((bp) => bp.isVisible);

  // Get recently triggered beacons for callout
  const recentBeacon = beaconPositions.find((bp) => bp.isRecent);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* Beacon track at top */}
      <div
        style={{
          position: "absolute",
          top: LAYOUT.padding + 10,
          left: LAYOUT.padding + 100,
          right: LAYOUT.padding,
          height: 40,
        }}
      >
        {visibleBeacons.map((bp, index) => {
          const severity = SEVERITY_STYLES[bp.beacon.severity];
          const pulseOpacity = interpolate(
            Math.sin(frame * severity.pulseSpeed),
            [-1, 1],
            [0.4, 1]
          );

          // Entrance animation
          const entranceSpring = spring({
            frame: frame - Math.floor((bp.timestamp - minTime) / (duration / 60)),
            fps,
            config: { damping: 15, stiffness: 100 },
          });

          const scale = interpolate(entranceSpring, [0, 1], [0, 1], {
            extrapolateRight: "clamp",
          });

          return (
            <div
              key={bp.beacon.id}
              style={{
                position: "absolute",
                left: `${bp.x}%`,
                top: "50%",
                transform: `translate(-50%, -50%) scale(${scale})`,
              }}
            >
              {/* Pulse ring */}
              <div
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  border: `2px solid ${severity.color}`,
                  opacity: pulseOpacity * 0.5,
                  animation: bp.isRecent ? "pulse 1s ease-out infinite" : "none",
                }}
              />

              {/* Beacon marker */}
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  backgroundColor: `${severity.color}30`,
                  border: `2px solid ${severity.color}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  color: severity.color,
                  boxShadow: bp.isRecent
                    ? `0 0 20px ${severity.glow}`
                    : `0 0 8px ${severity.glow}`,
                }}
              >
                {TYPE_ICONS[bp.beacon.type]}
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary badge */}
      <div
        style={{
          position: "absolute",
          top: LAYOUT.padding + 12,
          left: LAYOUT.padding,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: "8px 12px",
          backgroundColor: COLORS.surface,
          borderRadius: 8,
          border: `1px solid ${COLORS.border}`,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: 9,
            fontWeight: 600,
            color: COLORS.textMuted,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          Anomalies
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          {(["critical", "warning", "info"] as const).map((severity) => {
            const count = visibleBeacons.filter(
              (bp) => bp.beacon.severity === severity
            ).length;
            if (count === 0) return null;

            const style = SEVERITY_STYLES[severity];
            return (
              <span
                key={severity}
                style={{
                  minWidth: 20,
                  height: 20,
                  padding: "0 6px",
                  borderRadius: 4,
                  backgroundColor: `${style.color}30`,
                  color: style.color,
                  fontFamily: FONTS.mono,
                  fontSize: 11,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {count}
              </span>
            );
          })}
        </div>
      </div>

      {/* Recent beacon callout */}
      {recentBeacon && (
        <BeaconCallout beacon={recentBeacon.beacon} frame={frame} fps={fps} />
      )}
    </AbsoluteFill>
  );
};

// Callout component for recently triggered beacons
const BeaconCallout: React.FC<{
  beacon: OutlierBeacon;
  frame: number;
  fps: number;
}> = ({ beacon, frame, fps }) => {
  const severity = SEVERITY_STYLES[beacon.severity];

  const entranceSpring = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 80 },
  });

  const opacity = interpolate(entranceSpring, [0, 1], [0, 1], {
    extrapolateRight: "clamp",
  });

  const translateY = interpolate(entranceSpring, [0, 1], [20, 0], {
    extrapolateRight: "clamp",
  });

  // Fade out after 2 seconds
  const fadeOut = interpolate(frame, [45, 60], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        top: 120,
        right: LAYOUT.padding,
        width: 280,
        padding: 16,
        backgroundColor: COLORS.surface,
        borderRadius: LAYOUT.cornerRadius,
        border: `1px solid ${severity.color}60`,
        boxShadow: `0 8px 32px rgba(0,0,0,0.4), 0 0 20px ${severity.glow}`,
        opacity: opacity * fadeOut,
        transform: `translateY(${translateY}px)`,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            backgroundColor: `${severity.color}20`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            color: severity.color,
          }}
        >
          {TYPE_ICONS[beacon.type]}
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 11,
              fontWeight: 600,
              color: COLORS.text,
              textTransform: "uppercase",
              letterSpacing: "0.03em",
            }}
          >
            {TYPE_LABELS[beacon.type]}
          </div>
        </div>
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 4,
            backgroundColor: `${severity.color}20`,
            fontFamily: FONTS.mono,
            fontSize: 9,
            fontWeight: 700,
            color: severity.color,
            textTransform: "uppercase",
          }}
        >
          {beacon.severity}
        </span>
      </div>

      {/* Message */}
      <div
        style={{
          fontFamily: FONTS.sans,
          fontSize: 12,
          lineHeight: 1.5,
          color: COLORS.textMuted,
          marginBottom: beacon.value != null ? 12 : 0,
        }}
      >
        {beacon.message}
      </div>

      {/* Metrics */}
      {beacon.value != null && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            paddingTop: 12,
            borderTop: `1px solid ${COLORS.border}`,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 14,
              fontWeight: 600,
              color: severity.color,
            }}
          >
            {beacon.value.toFixed(1)}ms
          </span>
          {beacon.threshold != null && (
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 11,
                color: COLORS.textSubtle,
              }}
            >
              threshold: {beacon.threshold}ms
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default OutlierScene;
