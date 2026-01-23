/**
 * OutlierBeaconsOverlay - Anomaly detection visualization
 *
 * Renders outlier beacons as pulsing markers positioned on the timeline,
 * with tooltips showing beacon details and click-to-select functionality.
 */

import { useState, useMemo, useCallback, useRef } from "react";
import type { SwarmEpisode, OutlierBeacon } from "@/types";

export interface OutlierBeaconsOverlayProps {
  /** Beacons to render */
  beacons: OutlierBeacon[];
  /** Episodes for positioning context */
  episodes: SwarmEpisode[];
  /** Callback when a beacon is clicked */
  onBeaconClick: (beacon: OutlierBeacon) => void;
  /** Additional CSS class */
  className?: string;
}

// Severity-based styling
const SEVERITY_STYLES = {
  critical: {
    color: "oklch(65% 0.22 25)", // red
    bgColor: "rgba(248, 113, 113, 0.15)",
    pulseColor: "rgba(248, 113, 113, 0.4)",
    borderColor: "rgba(248, 113, 113, 0.6)",
    animationDuration: "1.2s",
  },
  warning: {
    color: "oklch(75% 0.15 60)", // amber
    bgColor: "rgba(251, 191, 36, 0.15)",
    pulseColor: "rgba(251, 191, 36, 0.4)",
    borderColor: "rgba(251, 191, 36, 0.6)",
    animationDuration: "1.8s",
  },
  info: {
    color: "oklch(65% 0.15 240)", // blue
    bgColor: "rgba(96, 165, 250, 0.15)",
    pulseColor: "rgba(96, 165, 250, 0.4)",
    borderColor: "rgba(96, 165, 250, 0.6)",
    animationDuration: "2.4s",
  },
} as const;

// Type-specific icons
const TYPE_ICONS: Record<OutlierBeacon["type"], string> = {
  slow_p95: "\u23F1", // Clock/stopwatch
  retry: "\u21BB", // Retry arrow
  timeout: "\u23F0", // Alarm clock
  policy_stall: "\u26D4", // No entry/stop
  gate_failure: "\u2717", // X mark
  failure: "\u26A0", // Warning sign
};

// Type labels for tooltips
const TYPE_LABELS: Record<OutlierBeacon["type"], string> = {
  slow_p95: "Slow P95",
  retry: "Retry",
  timeout: "Timeout",
  policy_stall: "Policy Stall",
  gate_failure: "Gate Failure",
  failure: "Failure",
};

// Beacon marker size
const BEACON_SIZE = 24;
const BEACON_VERTICAL_GAP = 6;
const STACK_THRESHOLD_MS = 500; // Beacons within this range stack vertically

interface PositionedBeacon {
  beacon: OutlierBeacon;
  x: number; // percentage position (0-100)
  y: number; // vertical offset for stacking
  stackIndex: number;
}

interface TooltipPosition {
  x: number;
  y: number;
}

/**
 * Calculate beacon positions based on episode timestamps
 */
function calculateBeaconPositions(
  beacons: OutlierBeacon[],
  episodes: SwarmEpisode[]
): PositionedBeacon[] {
  if (episodes.length === 0 || beacons.length === 0) {
    return [];
  }

  // Calculate time bounds from episodes
  const minMs = Math.min(...episodes.map((e) => e.startMs));
  const maxMs = Math.max(...episodes.map((e) => e.endMs ?? e.startMs + 1000));
  const durationMs = maxMs - minMs || 1;

  // Map beacons to their episode timestamps
  const beaconsWithTime = beacons
    .map((beacon) => {
      const episode = episodes.find((e) => e.id === beacon.episodeRef);
      const timestamp = episode?.startMs ?? 0;
      return { beacon, timestamp };
    })
    .sort((a, b) => a.timestamp - b.timestamp);

  // Calculate x positions and detect overlaps for stacking
  const positioned: PositionedBeacon[] = [];
  const stacks: Map<number, number> = new Map(); // timestamp bucket -> current stack height

  for (const { beacon, timestamp } of beaconsWithTime) {
    // Calculate percentage position
    const x = ((timestamp - minMs) / durationMs) * 100;

    // Find the stack bucket (group nearby beacons)
    const bucketKey = Math.floor(timestamp / STACK_THRESHOLD_MS);

    // Get current stack count for this bucket
    let stackIndex = 0;
    for (let i = bucketKey - 1; i <= bucketKey + 1; i++) {
      const existingStack = stacks.get(i) ?? 0;
      if (existingStack > stackIndex) {
        stackIndex = existingStack;
      }
    }

    // Update stack count
    stacks.set(bucketKey, stackIndex + 1);

    positioned.push({
      beacon,
      x: Math.max(2, Math.min(98, x)), // Clamp to prevent edge overflow
      y: stackIndex * (BEACON_SIZE + BEACON_VERTICAL_GAP),
      stackIndex,
    });
  }

  return positioned;
}

/**
 * Beacon tooltip component
 */
function BeaconTooltip({
  beacon,
  position,
}: {
  beacon: OutlierBeacon;
  position: TooltipPosition;
}) {
  const severity = SEVERITY_STYLES[beacon.severity];

  return (
    <div
      className="beacon-tooltip"
      style={{
        left: position.x,
        top: position.y,
        "--tooltip-border-color": severity.borderColor,
        "--tooltip-accent": severity.color,
      } as React.CSSProperties}
    >
      <div className="beacon-tooltip__header">
        <span className="beacon-tooltip__icon">{TYPE_ICONS[beacon.type]}</span>
        <span className="beacon-tooltip__type">{TYPE_LABELS[beacon.type]}</span>
        <span
          className={`beacon-tooltip__severity beacon-tooltip__severity--${beacon.severity}`}
        >
          {beacon.severity}
        </span>
      </div>
      <div className="beacon-tooltip__message">{beacon.message}</div>
      {beacon.value !== null && beacon.value !== undefined && (
        <div className="beacon-tooltip__metrics">
          <span className="beacon-tooltip__value">
            {typeof beacon.value === "number"
              ? beacon.value.toFixed(1)
              : beacon.value}
            ms
          </span>
          {beacon.threshold !== null && beacon.threshold !== undefined && (
            <span className="beacon-tooltip__threshold">
              threshold: {beacon.threshold}ms
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Individual beacon marker component
 */
function BeaconMarker({
  beacon,
  x,
  y,
  onHover,
  onLeave,
  onClick,
}: {
  beacon: OutlierBeacon;
  x: number;
  y: number;
  onHover: (e: React.MouseEvent) => void;
  onLeave: () => void;
  onClick: () => void;
}) {
  const severity = SEVERITY_STYLES[beacon.severity];

  // Handle keyboard navigation for accessibility
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <button
      className={`beacon-marker beacon-marker--${beacon.severity}`}
      style={{
        left: `${x}%`,
        top: y,
        "--beacon-color": severity.color,
        "--beacon-bg": severity.bgColor,
        "--beacon-pulse": severity.pulseColor,
        "--beacon-border": severity.borderColor,
        "--beacon-animation-duration": severity.animationDuration,
      } as React.CSSProperties}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      tabIndex={0}
      aria-label={`${TYPE_LABELS[beacon.type]}: ${beacon.message}${
        beacon.value !== undefined && beacon.value !== null
          ? `. Value: ${beacon.value}ms`
          : ""
      }${
        beacon.threshold !== undefined && beacon.threshold !== null
          ? `. Threshold: ${beacon.threshold}ms`
          : ""
      }`}
      role="button"
    >
      <span className="beacon-marker__icon">{TYPE_ICONS[beacon.type]}</span>
      <span className="beacon-marker__pulse" />
    </button>
  );
}

/**
 * Main OutlierBeaconsOverlay component
 */
export function OutlierBeaconsOverlay({
  beacons,
  episodes,
  onBeaconClick,
  className = "",
}: OutlierBeaconsOverlayProps) {
  const [hoveredBeacon, setHoveredBeacon] = useState<OutlierBeacon | null>(null);
  const [tooltipPos, setTooltipPos] = useState<TooltipPosition>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Calculate positioned beacons
  const positionedBeacons = useMemo(
    () => calculateBeaconPositions(beacons, episodes),
    [beacons, episodes]
  );

  // Calculate max stack height for container sizing
  const maxStackHeight = useMemo(() => {
    if (positionedBeacons.length === 0) return BEACON_SIZE;
    const maxY = Math.max(...positionedBeacons.map((pb) => pb.y));
    return maxY + BEACON_SIZE + 8;
  }, [positionedBeacons]);

  // Handle hover with tooltip positioning
  const handleHover = useCallback(
    (beacon: OutlierBeacon, e: React.MouseEvent) => {
      setHoveredBeacon(beacon);

      if (containerRef.current) {
        const containerRect = containerRef.current.getBoundingClientRect();
        const x = e.clientX - containerRect.left;
        const y = e.clientY - containerRect.top;

        // Adjust position to keep tooltip in view
        const tooltipWidth = 280;
        const tooltipHeight = 120;

        let adjustedX = x + 12;
        let adjustedY = y + 12;

        // Flip horizontally if too close to right edge
        if (adjustedX + tooltipWidth > containerRect.width) {
          adjustedX = x - tooltipWidth - 12;
        }

        // Flip vertically if too close to bottom
        if (adjustedY + tooltipHeight > containerRect.height) {
          adjustedY = y - tooltipHeight - 12;
        }

        setTooltipPos({ x: adjustedX, y: adjustedY });
      }
    },
    []
  );

  const handleLeave = useCallback(() => {
    setHoveredBeacon(null);
  }, []);

  // Count by severity for summary
  const severityCounts = useMemo(() => {
    return {
      critical: beacons.filter((b) => b.severity === "critical").length,
      warning: beacons.filter((b) => b.severity === "warning").length,
      info: beacons.filter((b) => b.severity === "info").length,
    };
  }, [beacons]);

  // Don't render if no beacons
  if (beacons.length === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className={`outlier-beacons ${className}`}
      style={{ "--beacon-track-height": `${maxStackHeight}px` } as React.CSSProperties}
    >
      {/* Beacon track (positioned markers) */}
      <div className="outlier-beacons__track">
        {positionedBeacons.map(({ beacon, x, y }) => (
          <BeaconMarker
            key={beacon.id}
            beacon={beacon}
            x={x}
            y={y}
            onHover={(e) => handleHover(beacon, e)}
            onLeave={handleLeave}
            onClick={() => onBeaconClick(beacon)}
          />
        ))}
      </div>

      {/* Summary badge */}
      <div className="outlier-beacons__summary">
        <span className="outlier-beacons__summary-label">Anomalies</span>
        <div className="outlier-beacons__summary-counts">
          {severityCounts.critical > 0 && (
            <span className="outlier-beacons__count outlier-beacons__count--critical">
              {severityCounts.critical}
            </span>
          )}
          {severityCounts.warning > 0 && (
            <span className="outlier-beacons__count outlier-beacons__count--warning">
              {severityCounts.warning}
            </span>
          )}
          {severityCounts.info > 0 && (
            <span className="outlier-beacons__count outlier-beacons__count--info">
              {severityCounts.info}
            </span>
          )}
        </div>
      </div>

      {/* Tooltip */}
      {hoveredBeacon && (
        <BeaconTooltip beacon={hoveredBeacon} position={tooltipPos} />
      )}

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .outlier-beacons {
    position: absolute;
    top: 8px;
    left: 100px;
    right: 16px;
    z-index: 5;
    pointer-events: none;
  }

  .outlier-beacons__track {
    position: relative;
    width: 100%;
    height: var(--beacon-track-height, 32px);
    pointer-events: auto;
  }

  /* Summary badge */
  .outlier-beacons__summary {
    position: absolute;
    top: 0;
    left: -88px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 6px 10px;
    background: var(--swarm-surface, #12121a);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 8px;
    pointer-events: auto;
  }

  .outlier-beacons__summary-label {
    font-size: 9px;
    font-weight: 600;
    color: var(--swarm-text-muted, #8b8b9e);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .outlier-beacons__summary-counts {
    display: flex;
    gap: 4px;
  }

  .outlier-beacons__count {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    font-size: 10px;
    font-weight: 700;
    font-family: 'JetBrains Mono', monospace;
    border-radius: 4px;
  }

  .outlier-beacons__count--critical {
    background: rgba(248, 113, 113, 0.2);
    color: #f87171;
  }

  .outlier-beacons__count--warning {
    background: rgba(251, 191, 36, 0.2);
    color: #fbbf24;
  }

  .outlier-beacons__count--info {
    background: rgba(96, 165, 250, 0.2);
    color: #60a5fa;
  }

  /* Beacon marker */
  .beacon-marker {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin-left: -12px;
    background: var(--beacon-bg);
    border: 1.5px solid var(--beacon-border);
    border-radius: 6px;
    cursor: pointer;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
    pointer-events: auto;
  }

  .beacon-marker:hover {
    transform: scale(1.15);
    box-shadow: 0 0 12px var(--beacon-pulse);
    z-index: 10;
  }

  .beacon-marker:focus {
    outline: none;
  }

  .beacon-marker:focus-visible {
    outline: 2px solid var(--beacon-color);
    outline-offset: 2px;
    box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.1);
    z-index: 11;
  }

  .beacon-marker__icon {
    font-size: 12px;
    color: var(--beacon-color);
    z-index: 1;
  }

  /* Pulse animation */
  .beacon-marker__pulse {
    position: absolute;
    inset: -3px;
    border-radius: 8px;
    border: 2px solid var(--beacon-pulse);
    animation: beacon-pulse var(--beacon-animation-duration, 2s) ease-in-out infinite;
    pointer-events: none;
  }

  @keyframes beacon-pulse {
    0%, 100% {
      opacity: 0.6;
      transform: scale(1);
    }
    50% {
      opacity: 0;
      transform: scale(1.3);
    }
  }

  /* Critical beacons have faster, more intense pulse */
  .beacon-marker--critical .beacon-marker__pulse {
    animation: beacon-pulse-critical 1.2s ease-in-out infinite;
  }

  @keyframes beacon-pulse-critical {
    0%, 100% {
      opacity: 0.8;
      transform: scale(1);
      box-shadow: 0 0 0 0 rgba(248, 113, 113, 0.4);
    }
    50% {
      opacity: 0;
      transform: scale(1.4);
      box-shadow: 0 0 0 8px rgba(248, 113, 113, 0);
    }
  }

  /* Warning beacons */
  .beacon-marker--warning .beacon-marker__pulse {
    animation: beacon-pulse-warning 1.8s ease-in-out infinite;
  }

  @keyframes beacon-pulse-warning {
    0%, 100% {
      opacity: 0.6;
      transform: scale(1);
      box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.4);
    }
    50% {
      opacity: 0;
      transform: scale(1.25);
      box-shadow: 0 0 0 6px rgba(251, 191, 36, 0);
    }
  }

  /* Info beacons (subtle) */
  .beacon-marker--info .beacon-marker__pulse {
    animation: beacon-pulse-info 2.4s ease-in-out infinite;
  }

  @keyframes beacon-pulse-info {
    0%, 100% {
      opacity: 0.4;
      transform: scale(1);
    }
    50% {
      opacity: 0;
      transform: scale(1.2);
    }
  }

  /* Tooltip */
  .beacon-tooltip {
    position: absolute;
    width: 260px;
    padding: 12px;
    background: var(--swarm-surface, #12121a);
    border: 1px solid var(--tooltip-border-color, rgba(255, 255, 255, 0.1));
    border-radius: 10px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(12px);
    z-index: 100;
    pointer-events: none;
    animation: tooltip-appear 0.15s ease-out;
  }

  @keyframes tooltip-appear {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .beacon-tooltip__header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  .beacon-tooltip__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    background: var(--swarm-bg, #0a0a0f);
    border-radius: 6px;
    font-size: 12px;
    color: var(--tooltip-accent);
  }

  .beacon-tooltip__type {
    flex: 1;
    font-size: 12px;
    font-weight: 600;
    color: var(--swarm-text, #e8e8ed);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .beacon-tooltip__severity {
    padding: 2px 6px;
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    border-radius: 4px;
  }

  .beacon-tooltip__severity--critical {
    background: rgba(248, 113, 113, 0.2);
    color: #f87171;
  }

  .beacon-tooltip__severity--warning {
    background: rgba(251, 191, 36, 0.2);
    color: #fbbf24;
  }

  .beacon-tooltip__severity--info {
    background: rgba(96, 165, 250, 0.2);
    color: #60a5fa;
  }

  .beacon-tooltip__message {
    font-size: 11px;
    line-height: 1.5;
    color: var(--swarm-text-muted, #8b8b9e);
    margin-bottom: 10px;
  }

  .beacon-tooltip__metrics {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
  }

  .beacon-tooltip__value {
    font-size: 13px;
    font-weight: 600;
    font-family: 'JetBrains Mono', monospace;
    color: var(--tooltip-accent);
  }

  .beacon-tooltip__threshold {
    font-size: 10px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted, #8b8b9e);
  }
`;

export default OutlierBeaconsOverlay;
