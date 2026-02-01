/**
 * RunFilmPanel - Collapsible panel for rendering Run Film videos
 *
 * Provides video export controls for swarm visualizations:
 * - Format/resolution/speed settings
 * - Progress tracking during render
 * - Download and file management when complete
 */

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import type { SwarmWaypointState } from "@/types";
import {
  startRender,
  cancelRender,
  subscribeToProgress,
  subscribeToCompletion,
  estimateRenderDuration,
  formatFileSize,
  formatDuration,
  type RenderFormat,
  type RenderResolution,
  type RenderProgress,
  type RenderResult,
  type RenderError,
} from "@/services/renderService";

export interface RunFilmPanelProps {
  swarmState: SwarmWaypointState;
  projectRoot: string;
  runId?: string;
  className?: string;
}

type RenderState =
  | { status: "idle" }
  | { status: "preparing" }
  | { status: "bundling"; progress: number }
  | { status: "rendering"; progress: number; currentFrame: number; totalFrames: number }
  | { status: "encoding"; progress: number }
  | { status: "complete"; outputPath: string; fileSize: number; duration: number }
  | { status: "error"; message: string }
  | { status: "cancelled" };

interface RenderSettings {
  format: RenderFormat;
  resolution: RenderResolution;
  speedMultiplier: number;
}

const SPEED_OPTIONS = [
  { value: 1, label: "1x" },
  { value: 5, label: "5x" },
  { value: 10, label: "10x" },
  { value: 20, label: "20x" },
];

const FORMAT_OPTIONS: { value: RenderFormat; label: string; description: string }[] = [
  { value: "mp4", label: "MP4", description: "H.264 - Best compatibility" },
  { value: "webm", label: "WebM", description: "VP9 - Smaller size" },
];

const RESOLUTION_OPTIONS: { value: RenderResolution; label: string; dimensions: string }[] = [
  { value: "1080p", label: "1080p", dimensions: "1920x1080" },
  { value: "720p", label: "720p", dimensions: "1280x720" },
  { value: "square", label: "Square", dimensions: "1080x1080" },
];

export function RunFilmPanel({
  swarmState,
  projectRoot,
  runId,
  className = "",
}: RunFilmPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [renderState, setRenderState] = useState<RenderState>({ status: "idle" });
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [settings, setSettings] = useState<RenderSettings>({
    format: "mp4",
    resolution: "1080p",
    speedMultiplier: 10,
  });

  // Store job ID in a ref for cleanup on unmount
  const currentJobIdRef = useRef<string | null>(null);

  // Keep ref in sync with state
  useEffect(() => {
    currentJobIdRef.current = currentJobId;
  }, [currentJobId]);

  // Cancel any running render on unmount
  useEffect(() => {
    return () => {
      if (currentJobIdRef.current) {
        cancelRender(currentJobIdRef.current).catch(() => {
          // Ignore errors during cleanup
        });
      }
    };
  }, []);

  // Calculate estimated duration based on episode count
  const estimatedDuration = useMemo(() => {
    const episodeCount = swarmState.episodes.length;
    if (episodeCount === 0) return 0;
    return estimateRenderDuration(episodeCount, settings.speedMultiplier, settings.resolution);
  }, [swarmState.episodes.length, settings.speedMultiplier, settings.resolution]);

  // Calculate video duration (playback time)
  const videoDuration = useMemo(() => {
    const episodes = swarmState.episodes;
    if (episodes.length === 0) return 0;
    const startMs = Math.min(...episodes.map((e) => e.startMs));
    const endMs = Math.max(...episodes.map((e) => e.endMs ?? e.startMs));
    return (endMs - startMs) / settings.speedMultiplier;
  }, [swarmState.episodes, settings.speedMultiplier]);

  // Subscribe to progress and completion events when a job is running
  useEffect(() => {
    if (!currentJobId) return;

    const unsubProgress = subscribeToProgress(currentJobId, (progress: RenderProgress) => {
      switch (progress.phase) {
        case "preparing":
          setRenderState({ status: "preparing" });
          break;
        case "bundling":
          setRenderState({ status: "bundling", progress: progress.progress });
          break;
        case "rendering":
          setRenderState({
            status: "rendering",
            progress: progress.progress,
            currentFrame: progress.currentFrame ?? 0,
            totalFrames: progress.totalFrames ?? 100,
          });
          break;
        case "encoding":
          setRenderState({ status: "encoding", progress: progress.progress });
          break;
      }
    });

    const unsubComplete = subscribeToCompletion(
      currentJobId,
      (result: RenderResult) => {
        setRenderState({
          status: "complete",
          outputPath: result.outputPath,
          fileSize: result.fileSize,
          duration: result.durationMs,
        });
        setCurrentJobId(null);
      },
      (error: RenderError) => {
        setRenderState({ status: "error", message: error.message });
        setCurrentJobId(null);
      }
    );

    return () => {
      unsubProgress();
      unsubComplete();
    };
  }, [currentJobId]);

  const handleStartRender = useCallback(async () => {
    setRenderState({ status: "preparing" });

    try {
      const timestamp = Date.now();
      const runLabel = runId || "swarm";
      const outputPath = `${projectRoot}/.cyntra/renders/${runLabel}-${timestamp}.${settings.format}`;

      const jobId = await startRender({
        swarmState,
        outputPath,
        format: settings.format,
        resolution: settings.resolution,
        speedMultiplier: settings.speedMultiplier,
      });

      setCurrentJobId(jobId);
    } catch (err) {
      setRenderState({
        status: "error",
        message: err instanceof Error ? err.message : "Failed to start render",
      });
    }
  }, [swarmState, projectRoot, runId, settings]);

  const handleCancel = useCallback(async () => {
    if (currentJobId) {
      try {
        await cancelRender(currentJobId);
        setRenderState({ status: "cancelled" });
      } catch (err) {
        console.error("Failed to cancel render:", err);
      }
      setCurrentJobId(null);
    }
  }, [currentJobId]);

  const handleReset = useCallback(() => {
    setRenderState({ status: "idle" });
    setCurrentJobId(null);
  }, []);

  const handleOpenFile = useCallback(async (path: string) => {
    try {
      // Use Tauri shell open to reveal in Finder/Explorer
      const { open } = await import("@tauri-apps/plugin-shell");
      await open(path);
    } catch (err) {
      console.error("Failed to open file:", err);
    }
  }, []);

  const handleRevealInFolder = useCallback(async (path: string) => {
    try {
      // Extract directory from path
      const dir = path.substring(0, path.lastIndexOf("/"));
      const { open } = await import("@tauri-apps/plugin-shell");
      await open(dir);
    } catch (err) {
      console.error("Failed to reveal folder:", err);
    }
  }, []);

  // Can't render without episodes
  const canRender = swarmState.episodes.length > 0;

  const isRendering = ["preparing", "bundling", "rendering", "encoding"].includes(renderState.status);

  return (
    <div className={`run-film-panel ${isExpanded ? "run-film-panel--expanded" : ""} ${className}`}>
      {/* Header - always visible */}
      <button
        className="run-film-panel__header"
        onClick={() => setIsExpanded(!isExpanded)}
        type="button"
      >
        <div className="run-film-panel__header-left">
          <FilmIcon />
          <span className="run-film-panel__title">Run Film</span>
          {swarmState.episodes.length > 0 && (
            <span className="run-film-panel__episode-count">
              {swarmState.episodes.length} episodes
            </span>
          )}
        </div>
        <div className="run-film-panel__header-right">
          {isRendering && (
            <span className="run-film-panel__status-badge run-film-panel__status-badge--rendering">
              Rendering...
            </span>
          )}
          {renderState.status === "complete" && (
            <span className="run-film-panel__status-badge run-film-panel__status-badge--complete">
              Ready
            </span>
          )}
          <ChevronIcon direction={isExpanded ? "up" : "down"} />
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="run-film-panel__content">
          {/* Idle state - show settings and render button */}
          {renderState.status === "idle" && (
            <IdleContent
              settings={settings}
              onSettingsChange={setSettings}
              onRender={handleStartRender}
              canRender={canRender}
              estimatedDuration={estimatedDuration}
              videoDuration={videoDuration}
            />
          )}

          {/* Rendering states - show progress */}
          {isRendering && (
            <ProgressContent state={renderState} onCancel={handleCancel} />
          )}

          {/* Complete state - show result */}
          {renderState.status === "complete" && (
            <CompleteContent
              state={renderState}
              onRenderAgain={handleReset}
              onOpenFile={handleOpenFile}
              onRevealInFolder={handleRevealInFolder}
            />
          )}

          {/* Error state */}
          {renderState.status === "error" && (
            <ErrorContent message={renderState.message} onRetry={handleReset} />
          )}

          {/* Cancelled state */}
          {renderState.status === "cancelled" && (
            <CancelledContent onReset={handleReset} />
          )}
        </div>
      )}

      <style>{styles}</style>
    </div>
  );
}

// Sub-components

interface IdleContentProps {
  settings: RenderSettings;
  onSettingsChange: (settings: RenderSettings) => void;
  onRender: () => void;
  canRender: boolean;
  estimatedDuration: number;
  videoDuration: number;
}

function IdleContent({
  settings,
  onSettingsChange,
  onRender,
  canRender,
  estimatedDuration,
  videoDuration,
}: IdleContentProps) {
  return (
    <div className="run-film-panel__idle">
      {/* Preview thumbnail placeholder */}
      <div className="run-film-panel__preview">
        <div className="run-film-panel__preview-placeholder">
          <PlayIcon />
          <span className="run-film-panel__preview-duration">
            {videoDuration > 0 ? formatDuration(videoDuration) : "No data"}
          </span>
        </div>
      </div>

      {/* Settings grid */}
      <div className="run-film-panel__settings">
        {/* Format */}
        <div className="run-film-panel__setting">
          <label className="run-film-panel__setting-label">Format</label>
          <div className="run-film-panel__button-group">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`run-film-panel__option-btn ${
                  settings.format === opt.value ? "run-film-panel__option-btn--active" : ""
                }`}
                onClick={() => onSettingsChange({ ...settings, format: opt.value })}
                title={opt.description}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Resolution */}
        <div className="run-film-panel__setting">
          <label className="run-film-panel__setting-label">Resolution</label>
          <div className="run-film-panel__button-group">
            {RESOLUTION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`run-film-panel__option-btn ${
                  settings.resolution === opt.value ? "run-film-panel__option-btn--active" : ""
                }`}
                onClick={() => onSettingsChange({ ...settings, resolution: opt.value })}
                title={opt.dimensions}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Speed */}
        <div className="run-film-panel__setting">
          <label className="run-film-panel__setting-label">Speed</label>
          <div className="run-film-panel__button-group">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`run-film-panel__option-btn ${
                  settings.speedMultiplier === opt.value ? "run-film-panel__option-btn--active" : ""
                }`}
                onClick={() => onSettingsChange({ ...settings, speedMultiplier: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Render button */}
      <div className="run-film-panel__actions">
        <button
          type="button"
          className="run-film-panel__render-btn"
          onClick={onRender}
          disabled={!canRender}
        >
          <RenderIcon />
          <span>Render Film</span>
        </button>
        {estimatedDuration > 0 && (
          <span className="run-film-panel__estimate">
            ~{formatDuration(estimatedDuration)} to render
          </span>
        )}
      </div>
    </div>
  );
}

interface ProgressContentProps {
  state: RenderState;
  onCancel: () => void;
}

function ProgressContent({ state, onCancel }: ProgressContentProps) {
  const progress = "progress" in state ? state.progress : 0;
  const phase = state.status;

  const phaseLabels: Record<string, string> = {
    preparing: "Preparing...",
    bundling: "Bundling assets...",
    rendering: "Rendering frames...",
    encoding: "Encoding video...",
  };

  const frameInfo =
    state.status === "rendering" && "currentFrame" in state
      ? `Frame ${state.currentFrame} / ${state.totalFrames}`
      : null;

  return (
    <div className="run-film-panel__progress">
      <div className="run-film-panel__progress-header">
        <span className="run-film-panel__progress-phase">
          {phaseLabels[phase] || "Processing..."}
        </span>
        {frameInfo && (
          <span className="run-film-panel__progress-frames">{frameInfo}</span>
        )}
      </div>

      <div className="run-film-panel__progress-bar">
        <div
          className="run-film-panel__progress-fill"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      <div className="run-film-panel__progress-footer">
        <span className="run-film-panel__progress-percent">
          {Math.round(progress * 100)}%
        </span>
        <button
          type="button"
          className="run-film-panel__cancel-btn"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

interface CompleteContentProps {
  state: Extract<RenderState, { status: "complete" }>;
  onRenderAgain: () => void;
  onOpenFile: (path: string) => void;
  onRevealInFolder: (path: string) => void;
}

function CompleteContent({
  state,
  onRenderAgain,
  onOpenFile,
  onRevealInFolder,
}: CompleteContentProps) {
  const fileName = state.outputPath.split("/").pop() || "video";

  return (
    <div className="run-film-panel__complete">
      <div className="run-film-panel__complete-header">
        <CheckIcon />
        <span className="run-film-panel__complete-title">Render Complete</span>
      </div>

      <div className="run-film-panel__complete-info">
        <div className="run-film-panel__complete-filename" title={state.outputPath}>
          {fileName}
        </div>
        <div className="run-film-panel__complete-meta">
          <span>{formatFileSize(state.fileSize)}</span>
          <span className="run-film-panel__complete-separator">|</span>
          <span>{formatDuration(state.duration)}</span>
        </div>
      </div>

      <div className="run-film-panel__complete-actions">
        <button
          type="button"
          className="run-film-panel__action-btn run-film-panel__action-btn--primary"
          onClick={() => onOpenFile(state.outputPath)}
        >
          <DownloadIcon />
          <span>Open</span>
        </button>
        <button
          type="button"
          className="run-film-panel__action-btn"
          onClick={() => onRevealInFolder(state.outputPath)}
        >
          <FolderIcon />
          <span>Reveal</span>
        </button>
        <button
          type="button"
          className="run-film-panel__action-btn"
          onClick={onRenderAgain}
        >
          <RefreshIcon />
          <span>Again</span>
        </button>
      </div>
    </div>
  );
}

interface ErrorContentProps {
  message: string;
  onRetry: () => void;
}

function ErrorContent({ message, onRetry }: ErrorContentProps) {
  return (
    <div className="run-film-panel__error">
      <div className="run-film-panel__error-header">
        <ErrorIcon />
        <span className="run-film-panel__error-title">Render Failed</span>
      </div>
      <p className="run-film-panel__error-message">{message}</p>
      <button
        type="button"
        className="run-film-panel__action-btn"
        onClick={onRetry}
      >
        Try Again
      </button>
    </div>
  );
}

interface CancelledContentProps {
  onReset: () => void;
}

function CancelledContent({ onReset }: CancelledContentProps) {
  return (
    <div className="run-film-panel__cancelled">
      <span className="run-film-panel__cancelled-text">Render cancelled</span>
      <button
        type="button"
        className="run-film-panel__action-btn"
        onClick={onReset}
      >
        Start Over
      </button>
    </div>
  );
}

// Icon components

function FilmIcon() {
  return (
    <svg
      className="run-film-panel__icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect x="2" y="3" width="12" height="10" rx="1" />
      <path d="M2 6h12M2 10h12M5 3v10M11 3v10" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon({ direction }: { direction: "up" | "down" }) {
  return (
    <svg
      className="run-film-panel__chevron"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path
        d={direction === "up" ? "M4 9l3-3 3 3" : "M4 5l3 3 3-3"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      className="run-film-panel__play-icon"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M8 5.14v14l11-7-11-7z" />
    </svg>
  );
}

function RenderIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="8" cy="8" r="5.5" />
      <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M3 8l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M7 2v8M4 7l3 3 3-3M3 11h8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M2 4v7a1 1 0 001 1h8a1 1 0 001-1V5a1 1 0 00-1-1H7L5.5 2.5A.5.5 0 005 2H3a1 1 0 00-1 1v1z" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M12 7a5 5 0 11-1.2-3.2" strokeLinecap="round" />
      <path d="M12 2.5v3h-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M8 5v4M8 10.5v.5" strokeLinecap="round" />
    </svg>
  );
}

const styles = `
  .run-film-panel {
    --rfp-bg: var(--surface-0, #0a0a0f);
    --rfp-surface: var(--surface-1, #12121a);
    --rfp-surface-hover: var(--surface-2, #1a1a24);
    --rfp-border: var(--border-subtle, rgba(255, 255, 255, 0.06));
    --rfp-text: var(--text-primary, #e8e8ed);
    --rfp-text-muted: var(--text-secondary, #8b8b9e);
    --rfp-accent: var(--accent-primary, #7c5cff);
    --rfp-accent-hover: oklch(68% 0.18 280);
    --rfp-success: var(--signal-success, #34d399);
    --rfp-error: var(--signal-error, #f87171);
    --rfp-warning: var(--signal-warning, #fbbf24);

    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    background: var(--rfp-surface);
    border-top: 1px solid var(--rfp-border);
    font-family: 'JetBrains Mono', 'SF Mono', 'Consolas', monospace;
    z-index: 20;
    transition: max-height 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    max-height: 40px;
    overflow: hidden;
  }

  .run-film-panel--expanded {
    max-height: 220px;
  }

  /* Header */
  .run-film-panel__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 40px;
    padding: 0 16px;
    background: transparent;
    border: none;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .run-film-panel__header:hover {
    background: var(--rfp-surface-hover);
  }

  .run-film-panel__header-left,
  .run-film-panel__header-right {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .run-film-panel__icon {
    color: var(--rfp-text-muted);
  }

  .run-film-panel__title {
    font-size: 12px;
    font-weight: 600;
    color: var(--rfp-text);
    letter-spacing: 0.02em;
  }

  .run-film-panel__episode-count {
    font-size: 10px;
    color: var(--rfp-text-muted);
    padding: 2px 8px;
    background: var(--rfp-bg);
    border-radius: 4px;
  }

  .run-film-panel__status-badge {
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 3px 8px;
    border-radius: 4px;
  }

  .run-film-panel__status-badge--rendering {
    background: rgba(124, 92, 255, 0.15);
    color: var(--rfp-accent);
    animation: pulse-badge 1.5s ease-in-out infinite;
  }

  .run-film-panel__status-badge--complete {
    background: rgba(52, 211, 153, 0.15);
    color: var(--rfp-success);
  }

  @keyframes pulse-badge {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.6; }
  }

  .run-film-panel__chevron {
    color: var(--rfp-text-muted);
    transition: transform 0.2s ease;
  }

  /* Content */
  .run-film-panel__content {
    padding: 12px 16px 16px;
    border-top: 1px solid var(--rfp-border);
  }

  /* Idle state */
  .run-film-panel__idle {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 16px;
    align-items: start;
  }

  .run-film-panel__preview {
    width: 100px;
    height: 56px;
    border-radius: 6px;
    overflow: hidden;
    background: var(--rfp-bg);
    border: 1px solid var(--rfp-border);
  }

  .run-film-panel__preview-placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    gap: 4px;
  }

  .run-film-panel__play-icon {
    color: var(--rfp-text-muted);
    opacity: 0.5;
  }

  .run-film-panel__preview-duration {
    font-size: 9px;
    color: var(--rfp-text-muted);
  }

  .run-film-panel__settings {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .run-film-panel__setting {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .run-film-panel__setting-label {
    font-size: 10px;
    color: var(--rfp-text-muted);
    min-width: 60px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .run-film-panel__button-group {
    display: flex;
    gap: 4px;
  }

  .run-film-panel__option-btn {
    padding: 4px 10px;
    font-size: 10px;
    font-family: inherit;
    font-weight: 500;
    color: var(--rfp-text-muted);
    background: var(--rfp-bg);
    border: 1px solid var(--rfp-border);
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .run-film-panel__option-btn:hover {
    background: var(--rfp-surface-hover);
    color: var(--rfp-text);
    border-color: var(--rfp-text-muted);
  }

  .run-film-panel__option-btn--active {
    background: var(--rfp-accent);
    color: #fff;
    border-color: var(--rfp-accent);
  }

  .run-film-panel__option-btn--active:hover {
    background: var(--rfp-accent-hover);
    border-color: var(--rfp-accent-hover);
  }

  .run-film-panel__actions {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 4px;
    padding-top: 12px;
    border-top: 1px solid var(--rfp-border);
  }

  .run-film-panel__render-btn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 20px;
    font-size: 12px;
    font-family: inherit;
    font-weight: 600;
    color: #fff;
    background: var(--rfp-accent);
    border: none;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .run-film-panel__render-btn:hover:not(:disabled) {
    background: var(--rfp-accent-hover);
    transform: translateY(-1px);
  }

  .run-film-panel__render-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .run-film-panel__estimate {
    font-size: 10px;
    color: var(--rfp-text-muted);
  }

  /* Progress state */
  .run-film-panel__progress {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .run-film-panel__progress-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .run-film-panel__progress-phase {
    font-size: 12px;
    font-weight: 500;
    color: var(--rfp-text);
  }

  .run-film-panel__progress-frames {
    font-size: 10px;
    color: var(--rfp-text-muted);
  }

  .run-film-panel__progress-bar {
    height: 6px;
    background: var(--rfp-bg);
    border-radius: 3px;
    overflow: hidden;
  }

  .run-film-panel__progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--rfp-accent), oklch(70% 0.2 300));
    border-radius: 3px;
    transition: width 0.3s ease;
    animation: shimmer 2s linear infinite;
    background-size: 200% 100%;
  }

  @keyframes shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  .run-film-panel__progress-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .run-film-panel__progress-percent {
    font-size: 11px;
    font-weight: 600;
    color: var(--rfp-accent);
    font-variant-numeric: tabular-nums;
  }

  .run-film-panel__cancel-btn {
    padding: 4px 12px;
    font-size: 10px;
    font-family: inherit;
    font-weight: 500;
    color: var(--rfp-text-muted);
    background: transparent;
    border: 1px solid var(--rfp-border);
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .run-film-panel__cancel-btn:hover {
    color: var(--rfp-error);
    border-color: var(--rfp-error);
  }

  /* Complete state */
  .run-film-panel__complete {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .run-film-panel__complete-header {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--rfp-success);
  }

  .run-film-panel__complete-title {
    font-size: 12px;
    font-weight: 600;
  }

  .run-film-panel__complete-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    background: var(--rfp-bg);
    border: 1px solid var(--rfp-border);
    border-radius: 6px;
  }

  .run-film-panel__complete-filename {
    font-size: 11px;
    font-weight: 500;
    color: var(--rfp-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .run-film-panel__complete-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 10px;
    color: var(--rfp-text-muted);
  }

  .run-film-panel__complete-separator {
    opacity: 0.4;
  }

  .run-film-panel__complete-actions {
    display: flex;
    gap: 8px;
  }

  .run-film-panel__action-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    font-size: 11px;
    font-family: inherit;
    font-weight: 500;
    color: var(--rfp-text);
    background: var(--rfp-bg);
    border: 1px solid var(--rfp-border);
    border-radius: 5px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .run-film-panel__action-btn:hover {
    background: var(--rfp-surface-hover);
    border-color: var(--rfp-text-muted);
  }

  .run-film-panel__action-btn--primary {
    background: var(--rfp-accent);
    border-color: var(--rfp-accent);
    color: #fff;
  }

  .run-film-panel__action-btn--primary:hover {
    background: var(--rfp-accent-hover);
    border-color: var(--rfp-accent-hover);
  }

  /* Error state */
  .run-film-panel__error {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    background: rgba(248, 113, 113, 0.08);
    border: 1px solid rgba(248, 113, 113, 0.2);
    border-radius: 6px;
  }

  .run-film-panel__error-header {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--rfp-error);
  }

  .run-film-panel__error-title {
    font-size: 12px;
    font-weight: 600;
  }

  .run-film-panel__error-message {
    font-size: 11px;
    color: var(--rfp-text-muted);
    margin: 0;
    line-height: 1.5;
  }

  /* Cancelled state */
  .run-film-panel__cancelled {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px;
    background: var(--rfp-bg);
    border: 1px solid var(--rfp-border);
    border-radius: 6px;
  }

  .run-film-panel__cancelled-text {
    font-size: 11px;
    color: var(--rfp-text-muted);
  }
`;

export default RunFilmPanel;
