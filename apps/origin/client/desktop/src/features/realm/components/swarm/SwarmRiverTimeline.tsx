/**
 * SwarmRiverTimeline - Canvas-based timeline visualization for swarm episodes
 *
 * Renders episodes as flowing river streams with stacked work category bands,
 * playhead control, and selection support.
 */

import { useRef, useEffect, useCallback, useMemo } from "react";
import type { SwarmEpisode } from "@/types";

export interface SwarmRiverTimelineProps {
  /** Episodes to render */
  episodes: SwarmEpisode[];
  /** Current playhead position in ms */
  playheadMs: number;
  /** Zoom level (1 = default) */
  zoomLevel: number;
  /** Pan offset in ms */
  panOffsetMs: number;
  /** Currently selected episode ID */
  selectedEpisodeId?: string | null;
  /** Callback when an episode is selected */
  onEpisodeSelect: (episodeId: string | null) => void;
  /** Callback when playhead position changes */
  onPlayheadChange: (ms: number) => void;
  /** Additional CSS class */
  className?: string;
}

// Work category colors (oklch values)
const CATEGORY_COLORS = {
  llm: "oklch(65% 0.15 280)", // purple
  tools: "oklch(65% 0.15 180)", // cyan
  external: "oklch(65% 0.15 60)", // orange
  gates: "oklch(65% 0.15 120)", // green
} as const;

// Visual constants
const TIME_AXIS_HEIGHT = 28;
const LEGEND_PADDING = 12;
const LEGEND_ITEM_HEIGHT = 16;
const LEGEND_ITEM_GAP = 6;
const LEGEND_DOT_SIZE = 8;
const PLAYHEAD_HANDLE_HEIGHT = 12;
const PLAYHEAD_HANDLE_WIDTH = 10;
const RISK_MARKER_RADIUS = 4;
const EPISODE_MIN_WIDTH = 3;
const EPISODE_PADDING = 2;
const TICK_HEIGHT = 6;
const MINOR_TICK_HEIGHT = 3;

interface TimeBounds {
  minMs: number;
  maxMs: number;
  durationMs: number;
}

interface EpisodeHitBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function SwarmRiverTimeline({
  episodes,
  playheadMs,
  zoomLevel,
  panOffsetMs,
  selectedEpisodeId,
  onEpisodeSelect,
  onPlayheadChange,
  className = "",
}: SwarmRiverTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitBoxesRef = useRef<EpisodeHitBox[]>([]);

  // Calculate time bounds from episodes
  const timeBounds = useMemo<TimeBounds>(() => {
    if (episodes.length === 0) {
      return { minMs: 0, maxMs: 10000, durationMs: 10000 };
    }

    let minMs = Infinity;
    let maxMs = 0;

    for (const ep of episodes) {
      minMs = Math.min(minMs, ep.startMs);
      maxMs = Math.max(maxMs, ep.endMs ?? ep.startMs + 1000);
    }

    // Add padding
    const padding = (maxMs - minMs) * 0.05;
    minMs = Math.max(0, minMs - padding);
    maxMs = maxMs + padding;

    return {
      minMs,
      maxMs,
      durationMs: maxMs - minMs || 1,
    };
  }, [episodes]);

  // Find max concurrency for scaling
  const maxConcurrency = useMemo(() => {
    if (episodes.length === 0) return 1;
    return Math.max(1, ...episodes.map((ep) => ep.concurrency ?? 1));
  }, [episodes]);

  // Convert milliseconds to x position
  const msToX = useCallback(
    (ms: number, width: number): number => {
      const adjustedMs = (ms - panOffsetMs) * zoomLevel;
      const normalizedMs = adjustedMs - timeBounds.minMs * zoomLevel;
      const visibleDuration = timeBounds.durationMs * zoomLevel;
      return (normalizedMs / visibleDuration) * width;
    },
    [timeBounds, zoomLevel, panOffsetMs]
  );

  // Convert x position to milliseconds
  const xToMs = useCallback(
    (x: number, width: number): number => {
      const visibleDuration = timeBounds.durationMs * zoomLevel;
      const normalizedMs = (x / width) * visibleDuration;
      const adjustedMs = normalizedMs + timeBounds.minMs * zoomLevel;
      return adjustedMs / zoomLevel + panOffsetMs;
    },
    [timeBounds, zoomLevel, panOffsetMs]
  );

  // Format time for axis labels
  const formatTime = useCallback((ms: number): string => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes > 0) {
      return `${minutes}:${seconds.toString().padStart(2, "0")}`;
    }
    return `${seconds}s`;
  }, []);

  // Calculate tick interval based on visible duration
  const getTickInterval = useCallback(
    (width: number): { major: number; minor: number } => {
      const visibleDurationMs = timeBounds.durationMs / zoomLevel;
      const pixelsPerSecond = width / (visibleDurationMs / 1000);

      // Target roughly 100px between major ticks
      const targetMajorPixels = 100;
      const secondsPerMajor = targetMajorPixels / pixelsPerSecond;

      // Round to nice intervals
      const intervals = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
      let majorSeconds = 5;
      for (const interval of intervals) {
        if (interval >= secondsPerMajor) {
          majorSeconds = interval;
          break;
        }
      }

      return {
        major: majorSeconds * 1000,
        minor: (majorSeconds * 1000) / 5,
      };
    },
    [timeBounds, zoomLevel]
  );

  // Draw the canvas
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Get device pixel ratio for retina displays
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    // Set canvas size accounting for DPR
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(dpr, dpr);

    // Clear with dark background
    ctx.fillStyle = "#0a0a0f";
    ctx.fillRect(0, 0, width, height);

    // Calculate drawable area (above time axis)
    const drawableHeight = height - TIME_AXIS_HEIGHT;

    // Reset hit boxes
    hitBoxesRef.current = [];

    // Draw time axis
    drawTimeAxis(ctx, width, height, drawableHeight);

    // Draw episodes
    drawEpisodes(ctx, width, drawableHeight);

    // Draw playhead
    drawPlayhead(ctx, width, height);

    // Draw legend
    drawLegend(ctx);
  }, [
    episodes,
    playheadMs,
    zoomLevel,
    panOffsetMs,
    selectedEpisodeId,
    timeBounds,
    maxConcurrency,
    msToX,
    formatTime,
    getTickInterval,
  ]);

  // Draw time axis with ticks and labels
  const drawTimeAxis = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      drawableHeight: number
    ) => {
      const { major: majorInterval, minor: minorInterval } =
        getTickInterval(width);

      // Draw axis line
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, drawableHeight);
      ctx.lineTo(width, drawableHeight);
      ctx.stroke();

      // Find first tick position
      const visibleMinMs =
        timeBounds.minMs + panOffsetMs - (panOffsetMs % minorInterval);
      const visibleMaxMs = timeBounds.maxMs + panOffsetMs;

      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";

      for (let ms = visibleMinMs; ms <= visibleMaxMs; ms += minorInterval) {
        const x = msToX(ms, width);

        // Skip if off screen
        if (x < 0 || x > width) continue;

        const isMajor = ms % majorInterval === 0;

        ctx.beginPath();
        ctx.moveTo(x, drawableHeight);
        ctx.lineTo(
          x,
          drawableHeight + (isMajor ? TICK_HEIGHT : MINOR_TICK_HEIGHT)
        );
        ctx.strokeStyle = isMajor
          ? "rgba(255, 255, 255, 0.3)"
          : "rgba(255, 255, 255, 0.12)";
        ctx.stroke();

        // Draw label for major ticks
        if (isMajor) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
          ctx.fillText(formatTime(ms), x, height - 6);
        }
      }
    },
    [getTickInterval, timeBounds, panOffsetMs, msToX, formatTime]
  );

  // Draw episodes as stacked river bands
  const drawEpisodes = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, drawableHeight: number) => {
      const bandHeight = drawableHeight - 40; // Leave space for risk markers

      for (const episode of episodes) {
        const x = msToX(episode.startMs, width);
        const endMs = episode.endMs ?? episode.startMs + 1000;
        const endX = msToX(endMs, width);
        let episodeWidth = Math.max(EPISODE_MIN_WIDTH, endX - x);

        // Skip if completely off screen
        if (x + episodeWidth < 0 || x > width) continue;

        // Calculate height based on concurrency
        const heightRatio = episode.concurrency / maxConcurrency;
        const episodeHeight = Math.max(20, bandHeight * heightRatio * 0.8);

        // Center vertically in drawable area
        const y = (drawableHeight - episodeHeight) / 2 + 10;

        // Store hit box for click detection
        hitBoxesRef.current.push({
          id: episode.id,
          x,
          y,
          width: episodeWidth,
          height: episodeHeight,
        });

        // Calculate band widths from work categories
        const categories = episode.workCategories;

        if (!categories) {
          // No work categories data, draw a single neutral band
          ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
          roundedRect(ctx, x, y, episodeWidth, episodeHeight, 4);
          ctx.fill();
          continue;
        }

        const total =
          categories.llm +
          categories.tools +
          categories.external +
          categories.gates;

        if (total === 0) {
          // Work categories all zero, draw a single neutral band
          ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
          roundedRect(ctx, x, y, episodeWidth, episodeHeight, 4);
          ctx.fill();
        } else {
          // Draw stacked bands
          let bandY = y;
          const categoryBands = [
            { key: "llm", value: categories.llm },
            { key: "tools", value: categories.tools },
            { key: "external", value: categories.external },
            { key: "gates", value: categories.gates },
          ] as const;

          for (const cat of categoryBands) {
            if (cat.value === 0) continue;

            const bandRatio = cat.value / total;
            const bandSegmentHeight = episodeHeight * bandRatio;

            ctx.fillStyle = CATEGORY_COLORS[cat.key];
            ctx.globalAlpha = 0.7;

            // Use rounded corners only for first and last visible bands
            const isFirst = bandY === y;
            const isLast =
              bandY + bandSegmentHeight >= y + episodeHeight - 1;

            if (isFirst && isLast) {
              roundedRect(
                ctx,
                x + EPISODE_PADDING,
                bandY,
                episodeWidth - EPISODE_PADDING * 2,
                bandSegmentHeight,
                4
              );
            } else if (isFirst) {
              roundedRectTop(
                ctx,
                x + EPISODE_PADDING,
                bandY,
                episodeWidth - EPISODE_PADDING * 2,
                bandSegmentHeight,
                4
              );
            } else if (isLast) {
              roundedRectBottom(
                ctx,
                x + EPISODE_PADDING,
                bandY,
                episodeWidth - EPISODE_PADDING * 2,
                bandSegmentHeight,
                4
              );
            } else {
              ctx.fillRect(
                x + EPISODE_PADDING,
                bandY,
                episodeWidth - EPISODE_PADDING * 2,
                bandSegmentHeight
              );
            }

            ctx.fill();
            ctx.globalAlpha = 1;

            bandY += bandSegmentHeight;
          }
        }

        // Draw selection highlight
        if (selectedEpisodeId === episode.id) {
          ctx.strokeStyle = "oklch(80% 0.18 280)";
          ctx.lineWidth = 2;
          roundedRect(ctx, x, y, episodeWidth, episodeHeight, 4);
          ctx.stroke();

          // Add subtle glow
          ctx.shadowColor = "oklch(80% 0.18 280)";
          ctx.shadowBlur = 8;
          ctx.strokeStyle = "oklch(80% 0.18 280 / 0.5)";
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Draw risk marker if has risk flags
        if (episode.riskFlags.length > 0) {
          const markerX = x + episodeWidth / 2;
          const markerY = y - RISK_MARKER_RADIUS - 4;

          ctx.beginPath();
          ctx.arc(markerX, markerY, RISK_MARKER_RADIUS, 0, Math.PI * 2);
          ctx.fillStyle = "oklch(65% 0.22 25)"; // Red/coral
          ctx.fill();

          // Add glow for emphasis
          ctx.shadowColor = "oklch(65% 0.22 25)";
          ctx.shadowBlur = 6;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    },
    [episodes, maxConcurrency, selectedEpisodeId, msToX]
  );

  // Draw playhead
  const drawPlayhead = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const x = msToX(playheadMs, width);

      // Skip if off screen
      if (x < 0 || x > width) return;

      // Draw vertical line
      ctx.strokeStyle = "oklch(80% 0.18 280)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height - TIME_AXIS_HEIGHT);
      ctx.stroke();

      // Add glow effect
      ctx.strokeStyle = "oklch(80% 0.18 280 / 0.3)";
      ctx.lineWidth = 4;
      ctx.stroke();

      // Draw triangular handle at top
      ctx.fillStyle = "oklch(80% 0.18 280)";
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - PLAYHEAD_HANDLE_WIDTH / 2, PLAYHEAD_HANDLE_HEIGHT);
      ctx.lineTo(x + PLAYHEAD_HANDLE_WIDTH / 2, PLAYHEAD_HANDLE_HEIGHT);
      ctx.closePath();
      ctx.fill();
    },
    [playheadMs, msToX]
  );

  // Draw legend
  const drawLegend = useCallback((ctx: CanvasRenderingContext2D) => {
    const categories = [
      { label: "LLM", color: CATEGORY_COLORS.llm },
      { label: "Tools", color: CATEGORY_COLORS.tools },
      { label: "External", color: CATEGORY_COLORS.external },
      { label: "Gates", color: CATEGORY_COLORS.gates },
    ];

    const legendWidth = 70;
    const legendHeight =
      LEGEND_PADDING * 2 +
      categories.length * LEGEND_ITEM_HEIGHT +
      (categories.length - 1) * LEGEND_ITEM_GAP;

    // Draw background
    ctx.fillStyle = "rgba(10, 10, 15, 0.85)";
    roundedRect(
      ctx,
      LEGEND_PADDING,
      LEGEND_PADDING,
      legendWidth,
      legendHeight,
      6
    );
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Draw items
    let itemY = LEGEND_PADDING * 2;
    ctx.font = "10px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";

    for (const cat of categories) {
      // Draw color dot
      ctx.beginPath();
      ctx.arc(
        LEGEND_PADDING * 2 + LEGEND_DOT_SIZE / 2,
        itemY + LEGEND_ITEM_HEIGHT / 2,
        LEGEND_DOT_SIZE / 2,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = cat.color;
      ctx.fill();

      // Draw label
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.fillText(
        cat.label,
        LEGEND_PADDING * 2 + LEGEND_DOT_SIZE + 6,
        itemY + LEGEND_ITEM_HEIGHT / 2 + 3
      );

      itemY += LEGEND_ITEM_HEIGHT + LEGEND_ITEM_GAP;
    }
  }, []);

  // Handle canvas click
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const drawableHeight = rect.height - TIME_AXIS_HEIGHT;

      // Check if click is in time axis area (bottom)
      if (y > drawableHeight) {
        // Move playhead
        const ms = xToMs(x, rect.width);
        const clampedMs = Math.max(
          timeBounds.minMs,
          Math.min(timeBounds.maxMs, ms)
        );
        onPlayheadChange(clampedMs);
        return;
      }

      // Check if click is on an episode
      for (const hitBox of hitBoxesRef.current) {
        if (
          x >= hitBox.x &&
          x <= hitBox.x + hitBox.width &&
          y >= hitBox.y &&
          y <= hitBox.y + hitBox.height
        ) {
          // Toggle selection
          onEpisodeSelect(
            hitBox.id === selectedEpisodeId ? null : hitBox.id
          );
          return;
        }
      }

      // Click on empty space - deselect
      onEpisodeSelect(null);
    },
    [
      xToMs,
      timeBounds,
      selectedEpisodeId,
      onEpisodeSelect,
      onPlayheadChange,
    ]
  );

  // Handle resize and DPR changes (e.g., moving window between monitors)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Track current DPR to detect changes
    let currentDpr = window.devicePixelRatio || 1;

    const observer = new ResizeObserver(() => {
      draw();
    });

    observer.observe(container);

    // Handle DPR changes (monitor switches)
    const dprMediaQuery = window.matchMedia(
      `(resolution: ${currentDpr}dppx)`
    );

    const handleDprChange = () => {
      const newDpr = window.devicePixelRatio || 1;
      if (newDpr !== currentDpr) {
        currentDpr = newDpr;
        draw();
      }
    };

    dprMediaQuery.addEventListener("change", handleDprChange);

    return () => {
      observer.disconnect();
      dprMediaQuery.removeEventListener("change", handleDprChange);
    };
  }, [draw]);

  // Initial draw and redraw on state changes
  useEffect(() => {
    draw();

    // Cleanup: null the context reference on unmount to aid garbage collection
    return () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
    };
  }, [draw]);

  return (
    <div ref={containerRef} className={`swarm-timeline ${className}`}>
      <canvas
        ref={canvasRef}
        className="swarm-timeline__canvas"
        onClick={handleClick}
        role="img"
        aria-label={`Swarm timeline visualization with ${episodes.length} episodes. Click on timeline to move playhead or select episodes.`}
      />
      <style>{styles}</style>
    </div>
  );
}

// Helper: Draw rounded rectangle
function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

// Helper: Draw rounded rectangle with only top corners rounded
function roundedRectTop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

// Helper: Draw rounded rectangle with only bottom corners rounded
function roundedRectBottom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y);
  ctx.closePath();
}

const styles = `
  .swarm-timeline {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--swarm-bg, #0a0a0f);
    border-radius: 8px;
  }

  .swarm-timeline__canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: pointer;
  }
`;

export default SwarmRiverTimeline;
