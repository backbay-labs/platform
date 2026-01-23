/**
 * EpisodeBlock - Single episode visualization block
 */

import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SwarmEpisode } from "../types";
import { COLORS, FONTS, LAYOUT } from "../styles/theme";

interface EpisodeBlockProps {
  episode: SwarmEpisode;
  x: string; // CSS position (e.g., "10%")
  width: string; // CSS width (e.g., "5%")
  progress: number; // 0-1, how much of this episode has elapsed
  index: number; // For stagger animation
}

// Work category colors
const CATEGORY_COLORS: Record<string, string> = {
  llm: COLORS.llm,
  tools: COLORS.tools,
  external: COLORS.external,
  gates: COLORS.gates,
};

// Episode kind indicators
const KIND_ICONS: Record<string, string> = {
  cycle: "\u21BB", // recycle
  dispatch: "\u279C", // arrow
  speculation: "\u2726", // star
  verification: "\u2713", // check
};

export const EpisodeBlock: React.FC<EpisodeBlockProps> = ({
  episode,
  x,
  width,
  progress,
  index,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Staggered entrance animation
  const entranceDelay = index * 2;
  const entranceProgress = spring({
    frame: frame - entranceDelay,
    fps,
    config: { damping: 20, stiffness: 100 },
  });

  const opacity = interpolate(entranceProgress, [0, 1], [0, 1], {
    extrapolateRight: "clamp",
  });

  const scale = interpolate(entranceProgress, [0, 1], [0.8, 1], {
    extrapolateRight: "clamp",
  });

  // Calculate work category distribution
  const { llm, tools, external, gates } = episode.workCategories;
  const total = llm + tools + external + gates || 1;

  // Height based on concurrency (scaled)
  const baseHeight = 40;
  const maxHeight = 120;
  const height = baseHeight + Math.min(episode.concurrency, 10) * ((maxHeight - baseHeight) / 10);

  // Y position - center vertically with some variation based on index
  const yOffset = Math.sin(index * 0.5) * 20;
  const yPosition = 50 + yOffset;

  // Active state glow
  const isActive = progress > 0 && progress < 1;
  const pulseIntensity = isActive
    ? interpolate(Math.sin(frame * 0.2), [-1, 1], [0.3, 0.8])
    : progress >= 1
      ? 0.4
      : 0.2;

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: `calc(${yPosition}% - ${height / 2}px)`,
        width,
        minWidth: LAYOUT.episodeMinWidth,
        height,
        opacity,
        transform: `scale(${scale})`,
        transformOrigin: "left center",
      }}
    >
      {/* Main block with stacked category bands */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          borderRadius: LAYOUT.cornerRadius / 2,
          overflow: "hidden",
          border: `1px solid ${COLORS.border}`,
          boxShadow: isActive
            ? `0 0 20px ${COLORS.accentGlow}`
            : `0 2px 8px rgba(0,0,0,0.3)`,
        }}
      >
        {/* Category bands (stacked vertically) */}
        {[
          { key: "llm", value: llm },
          { key: "tools", value: tools },
          { key: "external", value: external },
          { key: "gates", value: gates },
        ]
          .filter((cat) => cat.value > 0)
          .map((cat, catIndex, arr) => {
            const bandHeight = (cat.value / total) * 100;
            const prevHeight = arr
              .slice(0, catIndex)
              .reduce((sum, c) => sum + (c.value / total) * 100, 0);

            return (
              <div
                key={cat.key}
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: `${prevHeight}%`,
                  height: `${bandHeight}%`,
                  backgroundColor: CATEGORY_COLORS[cat.key],
                  opacity: progress > 0 ? 0.85 : 0.5,
                }}
              />
            );
          })}

        {/* Progress overlay */}
        {progress > 0 && progress < 1 && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: `${progress * 100}%`,
              height: "100%",
              background: "linear-gradient(90deg, rgba(255,255,255,0.1), transparent)",
              borderRight: `2px solid ${COLORS.text}`,
            }}
          />
        )}

        {/* Completion shimmer */}
        {progress >= 1 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(135deg, transparent 40%, rgba(255,255,255,0.1) 50%, transparent 60%)`,
              opacity: pulseIntensity,
            }}
          />
        )}
      </div>

      {/* Kind indicator */}
      <div
        style={{
          position: "absolute",
          top: -16,
          left: "50%",
          transform: "translateX(-50%)",
          fontFamily: FONTS.mono,
          fontSize: 12,
          color: COLORS[episode.kind as keyof typeof COLORS] || COLORS.accent,
          opacity: 0.8,
        }}
      >
        {KIND_ICONS[episode.kind]}
      </div>

      {/* Risk flag indicator */}
      {episode.riskFlags.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: -8,
            right: -4,
            width: 8,
            height: 8,
            borderRadius: "50%",
            backgroundColor: COLORS.error,
            boxShadow: `0 0 8px ${COLORS.errorGlow}`,
          }}
        />
      )}

      {/* Concurrency label */}
      {episode.concurrency > 1 && (
        <div
          style={{
            position: "absolute",
            bottom: -18,
            left: "50%",
            transform: "translateX(-50%)",
            fontFamily: FONTS.mono,
            fontSize: 9,
            color: COLORS.textMuted,
            whiteSpace: "nowrap",
          }}
        >
          x{episode.concurrency}
        </div>
      )}
    </div>
  );
};

export default EpisodeBlock;
