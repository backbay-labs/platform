/**
 * OutroScene - Summary stats and conclusion
 */

import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { RunMeta, SwarmWaypointState } from "../types";
import { COLORS, FONTS, GRADIENTS, LAYOUT } from "../styles/theme";
import { StatCard } from "../components/StatCard";

interface OutroSceneProps {
  runMeta: RunMeta;
  swarmState: SwarmWaypointState;
}

export const OutroScene: React.FC<OutroSceneProps> = ({
  runMeta,
  swarmState,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Calculate additional stats from swarm state
  const totalDurationMs =
    swarmState.episodes.length > 0
      ? Math.max(...swarmState.episodes.map((e) => e.endMs || e.startMs)) -
        Math.min(...swarmState.episodes.map((e) => e.startMs))
      : 0;

  const avgConcurrency =
    swarmState.episodes.length > 0
      ? swarmState.episodes.reduce((sum, e) => sum + e.concurrency, 0) /
        swarmState.episodes.length
      : 0;

  const maxConcurrency =
    swarmState.episodes.length > 0
      ? Math.max(...swarmState.episodes.map((e) => e.concurrency))
      : 0;

  // Count by episode kind
  const kindCounts = swarmState.episodes.reduce(
    (acc, e) => {
      acc[e.kind] = (acc[e.kind] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  // Count outliers by severity
  const outlierCounts = swarmState.outlierBeacons.reduce(
    (acc, b) => {
      acc[b.severity] = (acc[b.severity] || 0) + 1;
      return acc;
    },
    { critical: 0, warning: 0, info: 0 } as Record<string, number>
  );

  // Success rate
  const successRate =
    runMeta.totalEpisodes > 0
      ? Math.round((runMeta.successCount / runMeta.totalEpisodes) * 100)
      : 0;

  // Staggered animations
  const headerSpring = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const gridSpring = spring({
    frame: frame - 15,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  const footerSpring = spring({
    frame: frame - 30,
    fps,
    config: { damping: 20, stiffness: 80 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        padding: LAYOUT.padding,
      }}
    >
      {/* Background gradient */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: GRADIENTS.darkRadial,
          opacity: 0.6,
        }}
      />

      {/* Success/failure accent bar at top */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          background:
            successRate >= 80
              ? `linear-gradient(90deg, ${COLORS.success}, ${COLORS.accent})`
              : successRate >= 50
                ? `linear-gradient(90deg, ${COLORS.warning}, ${COLORS.accent})`
                : `linear-gradient(90deg, ${COLORS.error}, ${COLORS.warning})`,
        }}
      />

      {/* Header */}
      <div
        style={{
          opacity: interpolate(headerSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(headerSpring, [0, 1], [20, 0])}px)`,
          marginBottom: 40,
        }}
      >
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontSize: 48,
            fontWeight: 700,
            color: COLORS.text,
            margin: 0,
            marginBottom: 8,
          }}
        >
          Run Complete
        </h2>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 18,
              color: COLORS.accent,
            }}
          >
            {runMeta.runId}
          </span>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 14,
              color: COLORS.textMuted,
            }}
          >
            {runMeta.projectName}
          </span>
        </div>
      </div>

      {/* Stats grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 20,
          opacity: interpolate(gridSpring, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(gridSpring, [0, 1], [20, 0])}px)`,
        }}
      >
        {/* Primary stats row */}
        <StatCard
          label="Success Rate"
          value={successRate}
          unit="%"
          color={
            successRate >= 80
              ? COLORS.success
              : successRate >= 50
                ? COLORS.warning
                : COLORS.error
          }
          size="large"
          delay={20}
        />
        <StatCard
          label="Total Episodes"
          value={runMeta.totalEpisodes}
          color={COLORS.accent}
          size="large"
          delay={23}
        />
        <StatCard
          label="Duration"
          value={formatDuration(totalDurationMs)}
          color={COLORS.text}
          size="large"
          delay={26}
        />
        <StatCard
          label="Peak Concurrency"
          value={maxConcurrency}
          unit="workers"
          color={COLORS.tools}
          size="large"
          delay={29}
        />

        {/* Secondary stats row */}
        <StatCard
          label="Passed"
          value={runMeta.successCount}
          color={COLORS.success}
          icon="\u2713"
          delay={35}
        />
        <StatCard
          label="Failed"
          value={runMeta.failureCount}
          color={COLORS.error}
          icon="\u2717"
          delay={38}
        />
        <StatCard
          label="Avg Concurrency"
          value={avgConcurrency.toFixed(1)}
          color={COLORS.textMuted}
          delay={41}
        />
        <StatCard
          label="Funnel Groups"
          value={swarmState.funnelGroups.length}
          color={COLORS.llm}
          delay={44}
        />

        {/* Episode breakdown */}
        <StatCard
          label="Cycles"
          value={kindCounts.cycle || 0}
          color={COLORS.cycle}
          size="small"
          delay={50}
        />
        <StatCard
          label="Dispatches"
          value={kindCounts.dispatch || 0}
          color={COLORS.dispatch}
          size="small"
          delay={52}
        />
        <StatCard
          label="Speculations"
          value={kindCounts.speculation || 0}
          color={COLORS.speculation}
          size="small"
          delay={54}
        />
        <StatCard
          label="Verifications"
          value={kindCounts.verification || 0}
          color={COLORS.verification}
          size="small"
          delay={56}
        />
      </div>

      {/* Outlier summary */}
      {swarmState.outlierBeacons.length > 0 && (
        <div
          style={{
            marginTop: 32,
            opacity: interpolate(footerSpring, [0, 1], [0, 1]),
            transform: `translateY(${interpolate(footerSpring, [0, 1], [20, 0])}px)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              padding: "16px 20px",
              backgroundColor: COLORS.surface,
              borderRadius: LAYOUT.cornerRadius,
              border: `1px solid ${COLORS.border}`,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 11,
                fontWeight: 600,
                color: COLORS.textMuted,
                textTransform: "uppercase",
                letterSpacing: "0.1em",
              }}
            >
              Anomalies Detected
            </span>
            {outlierCounts.critical > 0 && (
              <OutlierBadge
                count={outlierCounts.critical}
                severity="critical"
              />
            )}
            {outlierCounts.warning > 0 && (
              <OutlierBadge count={outlierCounts.warning} severity="warning" />
            )}
            {outlierCounts.info > 0 && (
              <OutlierBadge count={outlierCounts.info} severity="info" />
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <div
        style={{
          position: "absolute",
          bottom: LAYOUT.padding,
          left: LAYOUT.padding,
          right: LAYOUT.padding,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: interpolate(footerSpring, [0, 1], [0, 0.6]),
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: 12,
            color: COLORS.textSubtle,
          }}
        >
          Generated by Cyntra Run Film
        </span>
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: 12,
            color: COLORS.textSubtle,
          }}
        >
          {new Date(runMeta.endTime).toLocaleString()}
        </span>
      </div>
    </AbsoluteFill>
  );
};

// Helper component for outlier badges
const OutlierBadge: React.FC<{
  count: number;
  severity: "critical" | "warning" | "info";
}> = ({ count, severity }) => {
  const colors = {
    critical: COLORS.error,
    warning: COLORS.warning,
    info: COLORS.info,
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 6,
        backgroundColor: `${colors[severity]}20`,
      }}
    >
      <span
        style={{
          fontFamily: FONTS.mono,
          fontSize: 14,
          fontWeight: 700,
          color: colors[severity],
        }}
      >
        {count}
      </span>
      <span
        style={{
          fontFamily: FONTS.mono,
          fontSize: 10,
          color: colors[severity],
          textTransform: "uppercase",
        }}
      >
        {severity}
      </span>
    </div>
  );
};

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export default OutroScene;
