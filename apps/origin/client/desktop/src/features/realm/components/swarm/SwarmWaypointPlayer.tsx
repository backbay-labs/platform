/**
 * SwarmWaypointPlayer - Main container component for Swarm Waypoint visualization
 *
 * Orchestrates the swarm visualization including:
 * - Episode timeline with river-style flow
 * - Funnel map panel for convergence visualization
 * - Outlier beacon overlay for anomaly detection
 * - Exemplar drawer for detailed trace inspection
 * - Zoom and pan controls with keyboard shortcuts
 */

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSwarmState } from "../../hooks/useSwarmState";
import { SwarmRiverTimeline } from "./SwarmRiverTimeline";
import { FunnelMapPanel } from "./FunnelMapPanel";
import { OutlierBeaconsOverlay } from "./OutlierBeaconsOverlay";
import { ExemplarDrawer } from "./ExemplarDrawer";
import { RunFilmPanel } from "./RunFilmPanel";
import type { SwarmEpisode, ExemplarTraceRef, OutlierBeacon } from "@/types";

export interface SwarmWaypointPlayerProps {
  /** Project root path for data fetching */
  projectRoot: string;
  /** Optional run ID to filter episodes */
  runId?: string;
  /** Auto-refresh interval in ms (0 to disable) */
  autoRefreshMs?: number;
  /** Whether to show the funnel map panel */
  showFunnelMap?: boolean;
  /** Whether to show outlier beacons */
  showBeacons?: boolean;
  /** Whether to show the Run Film rendering panel */
  showRunFilm?: boolean;
  /** Callback when an episode is selected */
  onEpisodeSelect?: (episodeId: string | null) => void;
  /** Callback when an exemplar is selected */
  onExemplarSelect?: (exemplarId: string | null) => void;
  /** Additional CSS class */
  className?: string;
}

const DEFAULT_ZOOM_LEVEL = 1;
const MIN_ZOOM_LEVEL = 0.5;
const MAX_ZOOM_LEVEL = 10;
const ZOOM_STEP = 1.5;
const PAN_STEP_MS = 5000; // 5 seconds per arrow key press
const DEFAULT_AUTO_REFRESH_MS = 5000;

export function SwarmWaypointPlayer({
  projectRoot,
  runId,
  autoRefreshMs = DEFAULT_AUTO_REFRESH_MS,
  showFunnelMap = true,
  showBeacons = true,
  showRunFilm = false,
  onEpisodeSelect,
  onExemplarSelect,
  className = "",
}: SwarmWaypointPlayerProps) {
  // Fetch swarm state
  const { state, isLoading, error, refresh } = useSwarmState(projectRoot);

  // UI state
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null);
  const [selectedExemplarId, setSelectedExemplarId] = useState<string | null>(null);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM_LEVEL);
  const [panOffsetMs, setPanOffsetMs] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Refs
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Calculate time range from episodes
  const timeRange = useMemo(() => {
    if (!state?.episodes || state.episodes.length === 0) {
      return { start: 0, end: 0, duration: 0 };
    }
    const episodes = runId
      ? state.episodes.filter((e) => e.runId === runId)
      : state.episodes;

    if (episodes.length === 0) {
      return { start: 0, end: 0, duration: 0 };
    }

    const start = Math.min(...episodes.map((e) => e.startMs));
    const end = Math.max(...episodes.map((e) => e.endMs ?? e.startMs));
    return { start, end, duration: end - start };
  }, [state?.episodes, runId]);

  // Calculate visible time range based on zoom and pan
  const visibleTimeRange = useMemo(() => {
    const visibleDuration = timeRange.duration / zoomLevel;
    const visibleStart = timeRange.start + panOffsetMs;
    const visibleEnd = visibleStart + visibleDuration;
    return { start: visibleStart, end: visibleEnd, duration: visibleDuration };
  }, [timeRange, zoomLevel, panOffsetMs]);

  // Format time helper
  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    setZoomLevel((z) => Math.min(z * ZOOM_STEP, MAX_ZOOM_LEVEL));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomLevel((z) => Math.max(z / ZOOM_STEP, MIN_ZOOM_LEVEL));
  }, []);

  const handleFitAll = useCallback(() => {
    setZoomLevel(DEFAULT_ZOOM_LEVEL);
    setPanOffsetMs(0);
  }, []);

  // Pan controls
  const handlePanLeft = useCallback(() => {
    setPanOffsetMs((p) => Math.max(0, p - PAN_STEP_MS));
  }, []);

  const handlePanRight = useCallback(() => {
    const maxPan = timeRange.duration - timeRange.duration / zoomLevel;
    setPanOffsetMs((p) => Math.min(maxPan, p + PAN_STEP_MS));
  }, [timeRange.duration, zoomLevel]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      switch (e.key) {
        case "+":
        case "=":
          e.preventDefault();
          handleZoomIn();
          break;
        case "-":
          e.preventDefault();
          handleZoomOut();
          break;
        case "0":
          e.preventDefault();
          handleFitAll();
          break;
        case "ArrowLeft":
          e.preventDefault();
          handlePanLeft();
          break;
        case "ArrowRight":
          e.preventDefault();
          handlePanRight();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleZoomIn, handleZoomOut, handleFitAll, handlePanLeft, handlePanRight]);

  // Mouse wheel zoom (Ctrl/Cmd + scroll)
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (!contentRef.current?.contains(e.target as Node)) return;

      if (e.ctrlKey || e.metaKey) {
        // Zoom with Ctrl/Cmd + scroll
        e.preventDefault();
        if (e.deltaY < 0) {
          handleZoomIn();
        } else {
          handleZoomOut();
        }
      } else if (zoomLevel > 1) {
        // Pan with regular scroll when zoomed in
        e.preventDefault();
        const maxPan = timeRange.duration - timeRange.duration / zoomLevel;
        setPanOffsetMs((p) =>
          Math.max(0, Math.min(maxPan, p + e.deltaX * 10 + e.deltaY * 10))
        );
      }
    };

    const element = contentRef.current;
    if (element) {
      element.addEventListener("wheel", handleWheel, { passive: false });
      return () => element.removeEventListener("wheel", handleWheel);
    }
  }, [zoomLevel, timeRange.duration, handleZoomIn, handleZoomOut]);

  // Auto-refresh in live mode
  useEffect(() => {
    if (autoRefreshMs > 0 && state?.isLive) {
      refreshTimerRef.current = setInterval(() => {
        refresh();
      }, autoRefreshMs);

      return () => {
        if (refreshTimerRef.current) {
          clearInterval(refreshTimerRef.current);
        }
      };
    }
  }, [autoRefreshMs, state?.isLive, refresh]);

  // Update playhead to current time in live mode
  useEffect(() => {
    if (state?.isLive && state.currentTime) {
      setPlayheadMs(state.currentTime);
    }
  }, [state?.isLive, state?.currentTime]);

  // Handle episode selection
  const handleEpisodeSelect = useCallback(
    (episodeId: string | null) => {
      setSelectedEpisodeId(episodeId);
      onEpisodeSelect?.(episodeId);

      // Auto-open drawer when selecting an episode
      if (episodeId) {
        const episode = state?.episodes.find((e) => e.id === episodeId);
        if (episode) {
          // Find related exemplars
          const relatedExemplars = state?.exemplars.filter(
            (ex) => ex.workcellId === episodeId || ex.runId === episode.runId
          );
          if (relatedExemplars && relatedExemplars.length > 0) {
            setIsDrawerOpen(true);
          }
        }
      }
    },
    [state?.episodes, state?.exemplars, onEpisodeSelect]
  );

  // Handle playhead change
  const handlePlayheadChange = useCallback((ms: number) => {
    setPlayheadMs(ms);
  }, []);

  // Handle beacon click
  const handleBeaconClick = useCallback(
    (beacon: OutlierBeacon) => {
      // Select the related episode
      if (beacon.episodeRef) {
        handleEpisodeSelect(beacon.episodeRef);
      }
      // Move playhead to beacon timestamp
      if (beacon.value) {
        setPlayheadMs(beacon.value);
      }
    },
    [handleEpisodeSelect]
  );

  // Handle exemplar selection
  const handleExemplarSelect = useCallback(
    (exemplarId: string | null) => {
      setSelectedExemplarId(exemplarId);
      onExemplarSelect?.(exemplarId);
    },
    [onExemplarSelect]
  );

  // Handle drawer close
  const handleDrawerClose = useCallback(() => {
    setIsDrawerOpen(false);
    setSelectedExemplarId(null);
  }, []);

  // Filter episodes by runId if provided
  const filteredEpisodes = runId
    ? state?.episodes.filter((e) => e.runId === runId)
    : state?.episodes;

  // Filter beacons for selected episode or show all
  const visibleBeacons = selectedEpisodeId
    ? state?.outlierBeacons.filter((b) => b.episodeRef === selectedEpisodeId)
    : state?.outlierBeacons;

  // Get critical and warning counts
  const criticalCount = visibleBeacons?.filter((b) => b.severity === "critical").length ?? 0;
  const warningCount = visibleBeacons?.filter((b) => b.severity === "warning").length ?? 0;

  // Loading state
  if (isLoading && !state) {
    return (
      <div className={`swarm-player swarm-player--loading ${className}`}>
        <div className="swarm-player__loader">
          <div className="swarm-player__spinner" />
          <span className="swarm-player__loader-text">Loading swarm data...</span>
        </div>
        <style>{styles}</style>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className={`swarm-player swarm-player--error ${className}`}>
        <div className="swarm-player__error">
          <span className="swarm-player__error-icon">!</span>
          <span className="swarm-player__error-text">{error}</span>
          <button className="swarm-player__retry-btn" onClick={refresh}>
            Retry
          </button>
        </div>
        <style>{styles}</style>
      </div>
    );
  }

  // Empty state
  if (!state || !filteredEpisodes || filteredEpisodes.length === 0) {
    return (
      <div className={`swarm-player swarm-player--empty ${className}`}>
        <div className="swarm-player__empty">
          <span className="swarm-player__empty-icon">~</span>
          <span className="swarm-player__empty-text">No episodes to display</span>
          <span className="swarm-player__empty-hint">
            Run the kernel to generate swarm data
          </span>
        </div>
        <style>{styles}</style>
      </div>
    );
  }

  return (
    <div className={`swarm-player ${className}`}>
      {/* Header bar */}
      <div className="swarm-player__header">
        <div className="swarm-player__header-left">
          <span className="swarm-player__title">Swarm Waypoint</span>
          {state.isLive && <span className="swarm-player__live-badge">LIVE</span>}
          <span className="swarm-player__episode-count">
            {filteredEpisodes.length} episodes
          </span>
        </div>
        <div className="swarm-player__header-right">
          {showBeacons && (criticalCount > 0 || warningCount > 0) && (
            <div className="swarm-player__beacon-summary">
              {criticalCount > 0 && (
                <span className="swarm-player__beacon-count swarm-player__beacon-count--critical">
                  {criticalCount}
                </span>
              )}
              {warningCount > 0 && (
                <span className="swarm-player__beacon-count swarm-player__beacon-count--warning">
                  {warningCount}
                </span>
              )}
            </div>
          )}
          <button
            className="swarm-player__refresh-btn"
            onClick={refresh}
            disabled={isLoading}
            title="Refresh swarm data"
          >
            <RefreshIcon spinning={isLoading} />
          </button>
        </div>
      </div>

      {/* Zoom toolbar */}
      <div className="swarm-player__toolbar">
        <div className="swarm-player__toolbar-section">
          <button
            className="swarm-player__toolbar-btn"
            onClick={handleZoomOut}
            disabled={zoomLevel <= MIN_ZOOM_LEVEL}
            title="Zoom out (-)"
          >
            <MinusIcon />
          </button>
          <span className="swarm-player__zoom-indicator" title="Current zoom level">
            {zoomLevel >= 1 ? `${zoomLevel.toFixed(1)}x` : `${Math.round(zoomLevel * 100)}%`}
          </span>
          <button
            className="swarm-player__toolbar-btn"
            onClick={handleZoomIn}
            disabled={zoomLevel >= MAX_ZOOM_LEVEL}
            title="Zoom in (+)"
          >
            <PlusIcon />
          </button>
          <div className="swarm-player__toolbar-divider" />
          <button
            className="swarm-player__toolbar-btn swarm-player__toolbar-btn--text"
            onClick={handleFitAll}
            title="Fit all (0)"
          >
            Fit All
          </button>
        </div>

        <div className="swarm-player__toolbar-section">
          <span className="swarm-player__time-range" title="Visible time range">
            {formatTime(visibleTimeRange.start)} - {formatTime(visibleTimeRange.end)}
          </span>
        </div>

        <div className="swarm-player__toolbar-section swarm-player__toolbar-section--hint">
          <span className="swarm-player__hint">
            Scroll to pan | Cmd+scroll to zoom | Arrow keys to navigate
          </span>
        </div>
      </div>

      {/* Main content area */}
      <div className="swarm-player__content" ref={contentRef}>
        {/* Timeline */}
        <SwarmRiverTimeline
          episodes={filteredEpisodes}
          playheadMs={playheadMs}
          zoomLevel={zoomLevel}
          panOffsetMs={panOffsetMs}
          selectedEpisodeId={selectedEpisodeId}
          onEpisodeSelect={handleEpisodeSelect}
          onPlayheadChange={handlePlayheadChange}
        />

        {/* Funnel map panel */}
        {showFunnelMap && state.funnelGroups.length > 0 && (
          <FunnelMapPanel
            funnelGroups={state.funnelGroups}
            episodes={filteredEpisodes}
            playheadMs={playheadMs}
          />
        )}

        {/* Outlier beacons overlay */}
        {showBeacons && visibleBeacons && visibleBeacons.length > 0 && (
          <OutlierBeaconsOverlay
            beacons={visibleBeacons}
            episodes={filteredEpisodes}
            onBeaconClick={handleBeaconClick}
          />
        )}
      </div>

      {/* Exemplar drawer */}
      <ExemplarDrawer
        exemplars={state.exemplars}
        selectedExemplarId={selectedExemplarId}
        onExemplarSelect={handleExemplarSelect}
        projectRoot={projectRoot}
        isOpen={isDrawerOpen}
        onClose={handleDrawerClose}
      />

      {/* Pan controls (visible when zoomed in) */}
      {zoomLevel > 1 && (
        <div className="swarm-player__pan-controls">
          <button
            className="swarm-player__pan-btn"
            onClick={handlePanLeft}
            disabled={panOffsetMs <= 0}
            title="Pan left (Left Arrow)"
          >
            <ChevronLeftIcon />
          </button>
          <button
            className="swarm-player__pan-btn"
            onClick={handlePanRight}
            disabled={panOffsetMs >= timeRange.duration - timeRange.duration / zoomLevel}
            title="Pan right (Right Arrow)"
          >
            <ChevronRightIcon />
          </button>
        </div>
      )}

      {/* Run Film rendering panel */}
      {showRunFilm && state && (
        <RunFilmPanel
          swarmState={state}
          projectRoot={projectRoot}
          runId={runId}
        />
      )}

      <style>{styles}</style>
    </div>
  );
}

// Icon components
function RefreshIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      className={`swarm-player__refresh-icon ${spinning ? "swarm-player__refresh-icon--spinning" : ""}`}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M14 8a6 6 0 11-1.5-4" strokeLinecap="round" />
      <path d="M14 3v4h-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M7 3v8M3 7h8" strokeLinecap="round" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 7h8" strokeLinecap="round" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M9 3L5 7l4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M5 3l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const styles = `
  .swarm-player {
    --swarm-bg: var(--surface-0, #0a0a0f);
    --swarm-surface: var(--surface-1, #12121a);
    --swarm-border: var(--border-subtle, rgba(255, 255, 255, 0.06));
    --swarm-text: var(--text-primary, #e8e8ed);
    --swarm-text-muted: var(--text-secondary, #8b8b9e);
    --swarm-accent: var(--accent-primary, #7c5cff);
    --swarm-success: var(--signal-success, #34d399);
    --swarm-warning: var(--signal-warning, #fbbf24);
    --swarm-error: var(--signal-error, #f87171);
    --swarm-live: #00ff88;

    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 400px;
    background: var(--swarm-bg);
    border-radius: 12px;
    overflow: hidden;
    font-family: 'JetBrains Mono', 'SF Mono', 'Consolas', monospace;
  }

  .swarm-player--loading,
  .swarm-player--error,
  .swarm-player--empty {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Header */
  .swarm-player__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    background: var(--swarm-surface);
    border-bottom: 1px solid var(--swarm-border);
  }

  .swarm-player__header-left,
  .swarm-player__header-right {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .swarm-player__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--swarm-text);
    letter-spacing: 0.02em;
  }

  .swarm-player__live-badge {
    padding: 2px 8px;
    background: var(--swarm-live);
    color: #000;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.08em;
    border-radius: 4px;
    animation: live-pulse 2s ease-in-out infinite;
  }

  @keyframes live-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.7; }
  }

  .swarm-player__episode-count {
    font-size: 11px;
    color: var(--swarm-text-muted);
  }

  .swarm-player__beacon-summary {
    display: flex;
    gap: 6px;
  }

  .swarm-player__beacon-count {
    padding: 2px 8px;
    font-size: 10px;
    font-weight: 600;
    border-radius: 4px;
  }

  .swarm-player__beacon-count--critical {
    background: rgba(248, 113, 113, 0.15);
    color: var(--swarm-error);
  }

  .swarm-player__beacon-count--warning {
    background: rgba(251, 191, 36, 0.15);
    color: var(--swarm-warning);
  }

  .swarm-player__refresh-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    background: transparent;
    border: 1px solid var(--swarm-border);
    border-radius: 6px;
    color: var(--swarm-text-muted);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .swarm-player__refresh-btn:hover {
    background: var(--swarm-surface);
    color: var(--swarm-text);
    border-color: var(--swarm-accent);
  }

  .swarm-player__refresh-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .swarm-player__refresh-icon--spinning {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  /* Toolbar */
  .swarm-player__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 16px;
    background: var(--swarm-surface);
    border-bottom: 1px solid var(--swarm-border);
    gap: 16px;
  }

  .swarm-player__toolbar-section {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .swarm-player__toolbar-section--hint {
    flex: 1;
    justify-content: flex-end;
  }

  .swarm-player__toolbar-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    background: var(--swarm-bg);
    border: 1px solid var(--swarm-border);
    border-radius: 6px;
    color: var(--swarm-text-muted);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .swarm-player__toolbar-btn:hover:not(:disabled) {
    background: var(--swarm-accent);
    border-color: var(--swarm-accent);
    color: #fff;
  }

  .swarm-player__toolbar-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .swarm-player__toolbar-btn--text {
    width: auto;
    padding: 0 12px;
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  .swarm-player__toolbar-divider {
    width: 1px;
    height: 20px;
    background: var(--swarm-border);
    margin: 0 4px;
  }

  .swarm-player__zoom-indicator {
    font-size: 11px;
    font-weight: 600;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text);
    min-width: 42px;
    text-align: center;
    padding: 4px 8px;
    background: var(--swarm-bg);
    border-radius: 4px;
  }

  .swarm-player__time-range {
    font-size: 10px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted);
    padding: 4px 10px;
    background: var(--swarm-bg);
    border: 1px solid var(--swarm-border);
    border-radius: 4px;
  }

  .swarm-player__hint {
    font-size: 10px;
    color: var(--swarm-text-muted);
    opacity: 0.7;
  }

  /* Content */
  .swarm-player__content {
    flex: 1;
    position: relative;
    overflow: hidden;
  }

  /* Pan controls (floating) */
  .swarm-player__pan-controls {
    position: absolute;
    bottom: 16px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    background: var(--swarm-surface);
    border: 1px solid var(--swarm-border);
    border-radius: 8px;
    z-index: 10;
    backdrop-filter: blur(8px);
  }

  .swarm-player__pan-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    background: transparent;
    border: none;
    border-radius: 6px;
    color: var(--swarm-text-muted);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .swarm-player__pan-btn:hover:not(:disabled) {
    background: var(--swarm-accent);
    color: #fff;
  }

  .swarm-player__pan-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  /* Loading state */
  .swarm-player__loader {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
  }

  .swarm-player__spinner {
    width: 32px;
    height: 32px;
    border: 2px solid var(--swarm-border);
    border-top-color: var(--swarm-accent);
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  .swarm-player__loader-text {
    font-size: 12px;
    color: var(--swarm-text-muted);
  }

  /* Error state */
  .swarm-player__error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 32px;
    text-align: center;
  }

  .swarm-player__error-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    background: rgba(248, 113, 113, 0.1);
    border: 1px solid var(--swarm-error);
    border-radius: 50%;
    color: var(--swarm-error);
    font-size: 18px;
    font-weight: 700;
  }

  .swarm-player__error-text {
    font-size: 13px;
    color: var(--swarm-text);
    max-width: 300px;
  }

  .swarm-player__retry-btn {
    padding: 8px 16px;
    background: var(--swarm-surface);
    border: 1px solid var(--swarm-border);
    border-radius: 6px;
    color: var(--swarm-text);
    font-size: 12px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .swarm-player__retry-btn:hover {
    background: var(--swarm-accent);
    border-color: var(--swarm-accent);
  }

  /* Empty state */
  .swarm-player__empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 32px;
    text-align: center;
  }

  .swarm-player__empty-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    background: var(--swarm-surface);
    border: 1px solid var(--swarm-border);
    border-radius: 12px;
    color: var(--swarm-text-muted);
    font-size: 24px;
  }

  .swarm-player__empty-text {
    font-size: 14px;
    color: var(--swarm-text);
  }

  .swarm-player__empty-hint {
    font-size: 12px;
    color: var(--swarm-text-muted);
  }
`;

export default SwarmWaypointPlayer;
