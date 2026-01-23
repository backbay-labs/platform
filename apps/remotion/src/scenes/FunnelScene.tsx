/**
 * FunnelScene - Fan-out/fan-in transition visualization
 */

import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { SwarmEpisode, FunnelGroup } from "../types";
import { COLORS, FONTS, LAYOUT } from "../styles/theme";
import { FlowLine } from "../components/FlowLine";

interface FunnelSceneProps {
  funnelGroups: FunnelGroup[];
  episodes: SwarmEpisode[];
  progress: number; // 0-1
}

// Toolchain colors
const TOOLCHAIN_COLORS: Record<string, string> = {
  claude: COLORS.claude,
  codex: COLORS.codex,
  opencode: COLORS.opencode,
  crush: COLORS.crush,
  unknown: COLORS.unknown,
};

export const FunnelScene: React.FC<FunnelSceneProps> = ({
  funnelGroups,
  episodes,
  progress,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (funnelGroups.length === 0) {
    return null;
  }

  // Calculate time bounds from episodes
  const minTime = Math.min(...episodes.map((e) => e.startMs));
  const maxTime = Math.max(...episodes.map((e) => e.endMs || e.startMs + 1000));
  const duration = maxTime - minTime;
  const currentTime = minTime + duration * progress;

  // Filter active funnel groups (within current time window)
  const activeFunnels = funnelGroups.filter((group) => {
    const groupEnd = group.endMs || group.startMs + 5000;
    return group.startMs <= currentTime && groupEnd >= currentTime - 2000;
  });

  // Calculate positions for funnel visualization
  const getNodePosition = (
    groupIndex: number,
    memberIndex: number,
    memberCount: number,
    isSource: boolean
  ) => {
    const groupSpacing = 1 / (activeFunnels.length + 1);
    const baseY = (groupIndex + 1) * groupSpacing;

    if (isSource) {
      // Fan-out: sources spread vertically on the left
      const spread = 0.2;
      const memberSpacing = memberCount > 1 ? spread / (memberCount - 1) : 0;
      const startY = baseY - spread / 2;
      return {
        x: 0.15,
        y: startY + memberIndex * memberSpacing,
      };
    } else {
      // Merge target on the right
      return {
        x: 0.85,
        y: baseY,
      };
    }
  };

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
      }}
    >
      {/* Semi-transparent overlay */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "35%",
          background: `linear-gradient(to top, ${COLORS.background}f0, transparent)`,
        }}
      />

      {/* Funnel panel */}
      <div
        style={{
          position: "absolute",
          bottom: LAYOUT.padding,
          left: LAYOUT.padding,
          right: LAYOUT.padding,
          height: 140,
          backgroundColor: `${COLORS.surface}f5`,
          borderRadius: LAYOUT.cornerRadius,
          border: `1px solid ${COLORS.border}`,
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "10px 16px",
            borderBottom: `1px solid ${COLORS.border}`,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 11,
              fontWeight: 600,
              color: COLORS.text,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
            }}
          >
            Funnel Map
          </span>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 10,
              color: COLORS.textMuted,
            }}
          >
            {activeFunnels.length} active / {funnelGroups.length} total
          </span>
        </div>

        {/* Funnel visualization */}
        <div
          style={{
            position: "relative",
            flex: 1,
            height: "calc(100% - 36px)",
            padding: "8px 16px",
          }}
        >
          {activeFunnels.map((group, groupIndex) => {
            // Calculate funnel progress
            const groupStart = group.startMs;
            const groupEnd = group.endMs || group.startMs + 5000;
            const groupProgress = Math.min(
              1,
              Math.max(0, (currentTime - groupStart) / (groupEnd - groupStart))
            );

            // Animation entrance
            const entranceSpring = spring({
              frame: frame - groupIndex * 5,
              fps,
              config: { damping: 20, stiffness: 100 },
            });

            const opacity = interpolate(entranceSpring, [0, 1], [0, 1], {
              extrapolateRight: "clamp",
            });

            return (
              <div
                key={group.id}
                style={{
                  position: "absolute",
                  inset: 0,
                  opacity,
                }}
              >
                {/* Flow lines */}
                {group.memberRunIds.map((runId, memberIndex) => {
                  const sourcePos = getNodePosition(
                    groupIndex,
                    memberIndex,
                    group.memberRunIds.length,
                    true
                  );
                  const mergePos = getNodePosition(
                    groupIndex,
                    0,
                    1,
                    false
                  );

                  const isExemplar = group.exemplarIds.includes(runId);
                  const color = isExemplar ? COLORS.success : COLORS.accent;

                  // Stagger line animations
                  const lineProgress = Math.min(
                    1,
                    Math.max(0, groupProgress * 2 - memberIndex * 0.1)
                  );

                  return (
                    <FlowLine
                      key={`${group.id}-${runId}`}
                      startX={sourcePos.x * 100}
                      startY={sourcePos.y * 100}
                      endX={mergePos.x * 100}
                      endY={mergePos.y * 100}
                      color={color}
                      progress={lineProgress}
                      thickness={isExemplar ? 3 : 2}
                      glow={isExemplar}
                      animated
                    />
                  );
                })}

                {/* Source nodes */}
                {group.memberRunIds.map((runId, memberIndex) => {
                  const pos = getNodePosition(
                    groupIndex,
                    memberIndex,
                    group.memberRunIds.length,
                    true
                  );

                  const isExemplar = group.exemplarIds.includes(runId);

                  return (
                    <div
                      key={`source-${group.id}-${runId}`}
                      style={{
                        position: "absolute",
                        left: `${pos.x * 100}%`,
                        top: `${pos.y * 100}%`,
                        transform: "translate(-50%, -50%)",
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        backgroundColor: isExemplar
                          ? COLORS.success
                          : COLORS.accent,
                        border: `2px solid ${isExemplar ? COLORS.success : COLORS.text}`,
                        boxShadow: isExemplar
                          ? `0 0 12px ${COLORS.successGlow}`
                          : "none",
                      }}
                    />
                  );
                })}

                {/* Merge node */}
                {(() => {
                  const mergePos = getNodePosition(groupIndex, 0, 1, false);
                  const hasWinner = group.exemplarIds.length > 0;

                  return (
                    <div
                      style={{
                        position: "absolute",
                        left: `${mergePos.x * 100}%`,
                        top: `${mergePos.y * 100}%`,
                        transform: "translate(-50%, -50%)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      {/* Merge node circle */}
                      <div
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: "50%",
                          backgroundColor: hasWinner
                            ? `${COLORS.success}30`
                            : COLORS.surface,
                          border: `2px solid ${hasWinner ? COLORS.success : COLORS.textMuted}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontFamily: FONTS.mono,
                          fontSize: 10,
                          fontWeight: 700,
                          color: hasWinner ? COLORS.success : COLORS.textMuted,
                          boxShadow: hasWinner
                            ? `0 0 16px ${COLORS.successGlow}`
                            : "none",
                        }}
                      >
                        {group.memberCount}
                      </div>

                      {/* Winner label */}
                      {hasWinner && groupProgress >= 0.8 && (
                        <span
                          style={{
                            fontFamily: FONTS.mono,
                            fontSize: 8,
                            fontWeight: 600,
                            color: COLORS.success,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                          }}
                        >
                          WINNER
                        </span>
                      )}
                    </div>
                  );
                })()}

                {/* Group type label */}
                <div
                  style={{
                    position: "absolute",
                    left: 16,
                    top: `${((groupIndex + 1) / (activeFunnels.length + 1)) * 100}%`,
                    transform: "translateY(-50%)",
                    fontFamily: FONTS.mono,
                    fontSize: 9,
                    color: COLORS.textSubtle,
                    textTransform: "uppercase",
                  }}
                >
                  {group.groupType}
                </div>
              </div>
            );
          })}

          {/* Empty state */}
          {activeFunnels.length === 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
                fontFamily: FONTS.mono,
                fontSize: 11,
                color: COLORS.textSubtle,
              }}
            >
              No active funnels
            </div>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export default FunnelScene;
