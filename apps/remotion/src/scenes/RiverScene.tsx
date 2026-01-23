/**
 * RiverScene - Main animated timeline visualization
 */

import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { SwarmEpisode } from "../types";
import { COLORS, FONTS, LAYOUT } from "../styles/theme";
import { TimelineBar } from "../components/TimelineBar";
import { EpisodeBlock } from "../components/EpisodeBlock";

interface RiverSceneProps {
  episodes: SwarmEpisode[];
  progress: number; // 0-1
  speedMultiplier: number;
}

// Work category colors for legend
const CATEGORY_LEGEND = [
  { key: "llm", label: "LLM", color: COLORS.llm },
  { key: "tools", label: "Tools", color: COLORS.tools },
  { key: "external", label: "External", color: COLORS.external },
  { key: "gates", label: "Gates", color: COLORS.gates },
];

export const RiverScene: React.FC<RiverSceneProps> = ({
  episodes,
  progress,
  speedMultiplier,
}) => {
  const frame = useCurrentFrame();

  if (episodes.length === 0) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: COLORS.background,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 24,
            color: COLORS.textMuted,
          }}
        >
          No episodes to display
        </div>
      </AbsoluteFill>
    );
  }

  // Calculate time bounds
  const minTime = Math.min(...episodes.map((e) => e.startMs));
  const maxTime = Math.max(...episodes.map((e) => e.endMs || e.startMs + 1000));
  const duration = maxTime - minTime;

  // Current playhead position
  const currentTime = minTime + duration * progress;

  // Filter visible episodes (started before current time)
  const visibleEpisodes = episodes.filter((e) => e.startMs <= currentTime);

  // Calculate concurrent episodes at current time (for vertical stacking)
  const getCurrentConcurrency = () => {
    return episodes.filter(
      (e) =>
        e.startMs <= currentTime &&
        (e.endMs || e.startMs + 1000) >= currentTime
    ).length;
  };

  const currentConcurrency = getCurrentConcurrency();

  // Subtle scan line animation
  const scanLineY = interpolate(frame % 120, [0, 120], [0, 100]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.background,
        padding: LAYOUT.padding,
      }}
    >
      {/* Background grid */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `
            linear-gradient(${COLORS.borderSubtle} 1px, transparent 1px),
            linear-gradient(90deg, ${COLORS.borderSubtle} 1px, transparent 1px)
          `,
          backgroundSize: "40px 40px",
          opacity: 0.5,
        }}
      />

      {/* Scan line effect */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: `${scanLineY}%`,
          height: 2,
          background: `linear-gradient(90deg, transparent, ${COLORS.accent}40, transparent)`,
          pointerEvents: "none",
        }}
      />

      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 14,
              fontWeight: 600,
              color: COLORS.text,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
            }}
          >
            Timeline
          </span>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 12,
              color: COLORS.textMuted,
            }}
          >
            {visibleEpisodes.length} / {episodes.length} episodes
          </span>
        </div>

        {/* Concurrency indicator */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 11,
              color: COLORS.textMuted,
              textTransform: "uppercase",
            }}
          >
            Active
          </span>
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 20,
              fontWeight: 700,
              color: currentConcurrency > 0 ? COLORS.success : COLORS.textMuted,
            }}
          >
            {currentConcurrency}
          </span>
        </div>
      </div>

      {/* Timeline progress bar */}
      <TimelineBar progress={progress} />

      {/* Episode river */}
      <div
        style={{
          position: "relative",
          flex: 1,
          marginTop: 40,
          overflow: "hidden",
        }}
      >
        {visibleEpisodes.map((episode, index) => {
          const episodeStart = episode.startMs;
          const episodeEnd = episode.endMs || episode.startMs + 1000;
          const episodeProgress = Math.min(
            1,
            Math.max(0, (currentTime - episodeStart) / (episodeEnd - episodeStart))
          );

          const x = ((episodeStart - minTime) / duration) * 100;
          const width = Math.max(
            1,
            ((episodeEnd - episodeStart) / duration) * 100
          );

          return (
            <EpisodeBlock
              key={episode.id}
              episode={episode}
              x={`${x}%`}
              width={`${width}%`}
              progress={episodeProgress}
              index={index}
            />
          );
        })}

        {/* Current time playhead line */}
        <div
          style={{
            position: "absolute",
            left: `${progress * 100}%`,
            top: 0,
            bottom: 0,
            width: 2,
            backgroundColor: COLORS.accent,
            boxShadow: `0 0 12px ${COLORS.accentGlow}`,
            zIndex: 100,
          }}
        />
      </div>

      {/* Legend */}
      <div
        style={{
          position: "absolute",
          top: LAYOUT.padding + 80,
          left: LAYOUT.padding,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          padding: "12px 16px",
          backgroundColor: `${COLORS.surface}ee`,
          borderRadius: 8,
          border: `1px solid ${COLORS.border}`,
        }}
      >
        {CATEGORY_LEGEND.map((cat) => (
          <div
            key={cat.key}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: cat.color,
              }}
            />
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 10,
                color: COLORS.textMuted,
              }}
            >
              {cat.label}
            </span>
          </div>
        ))}
      </div>

      {/* Current time display */}
      <div
        style={{
          position: "absolute",
          bottom: LAYOUT.padding,
          right: LAYOUT.padding,
          display: "flex",
          alignItems: "center",
          gap: 12,
          fontFamily: FONTS.mono,
          fontSize: 16,
          color: COLORS.textMuted,
        }}
      >
        <span style={{ color: COLORS.text }}>
          {formatTime(currentTime - minTime)}
        </span>
        <span>/</span>
        <span>{formatTime(duration)}</span>
        <span
          style={{
            marginLeft: 8,
            padding: "2px 6px",
            backgroundColor: COLORS.surface,
            borderRadius: 4,
            fontSize: 11,
            color: COLORS.accent,
          }}
        >
          {speedMultiplier}x
        </span>
      </div>
    </AbsoluteFill>
  );
};

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((ms % 1000) / 100);

  if (minutes > 0) {
    return `${minutes}:${seconds.toString().padStart(2, "0")}.${tenths}`;
  }
  return `${seconds}.${tenths}s`;
}

export default RiverScene;
