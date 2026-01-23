/**
 * Render Service - Tauri IPC for Run Film rendering
 *
 * Handles video rendering of swarm visualizations via Remotion.
 * Provides start/cancel/status operations with progress subscription.
 */

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { SwarmWaypointState } from "@/types";

export type RenderFormat = "mp4" | "webm";
export type RenderResolution = "1080p" | "720p" | "square";

export interface RenderOptions {
  swarmState: SwarmWaypointState;
  outputPath: string;
  format: RenderFormat;
  resolution: RenderResolution;
  speedMultiplier: number;
}

export interface RenderProgress {
  phase: "preparing" | "bundling" | "rendering" | "encoding";
  progress: number;
  currentFrame?: number;
  totalFrames?: number;
  estimatedRemainingMs?: number;
}

export interface RenderResult {
  outputPath: string;
  fileSize: number;
  durationMs: number;
}

export interface RenderError {
  code: string;
  message: string;
}

/**
 * Start a new render job
 * @returns Job ID for tracking progress
 */
export async function startRender(options: RenderOptions): Promise<string> {
  return invoke<string>("start_run_film_render", { options });
}

/**
 * Cancel an in-progress render job
 */
export async function cancelRender(jobId: string): Promise<void> {
  return invoke<void>("cancel_render", { jobId });
}

/**
 * Get the current status of a render job
 */
export async function getRenderStatus(jobId: string): Promise<RenderProgress | RenderResult | RenderError> {
  return invoke<RenderProgress | RenderResult | RenderError>("get_render_status", { jobId });
}

/**
 * Subscribe to progress updates for a render job
 * @returns Cleanup function to unsubscribe
 */
export function subscribeToProgress(
  jobId: string,
  callback: (progress: RenderProgress) => void
): () => void {
  let unlistenFn: (() => void) | null = null;

  const setup = async () => {
    try {
      unlistenFn = await listen<RenderProgress>(
        `render:progress:${jobId}`,
        (event) => {
          callback(event.payload);
        }
      );
    } catch (err) {
      console.error("Failed to subscribe to render progress:", err);
    }
  };

  setup();

  return () => {
    if (unlistenFn) {
      unlistenFn();
    }
  };
}

/**
 * Subscribe to render completion events
 * @returns Cleanup function to unsubscribe
 */
export function subscribeToCompletion(
  jobId: string,
  onComplete: (result: RenderResult) => void,
  onError: (error: RenderError) => void
): () => void {
  let unlistenComplete: (() => void) | null = null;
  let unlistenError: (() => void) | null = null;

  const setup = async () => {
    try {
      unlistenComplete = await listen<RenderResult>(
        `render:complete:${jobId}`,
        (event) => {
          onComplete(event.payload);
        }
      );

      unlistenError = await listen<RenderError>(
        `render:error:${jobId}`,
        (event) => {
          onError(event.payload);
        }
      );
    } catch (err) {
      console.error("Failed to subscribe to render events:", err);
    }
  };

  setup();

  return () => {
    if (unlistenComplete) {
      unlistenComplete();
    }
    if (unlistenError) {
      unlistenError();
    }
  };
}

/**
 * Get resolution dimensions
 */
export function getResolutionDimensions(resolution: RenderResolution): { width: number; height: number } {
  switch (resolution) {
    case "1080p":
      return { width: 1920, height: 1080 };
    case "720p":
      return { width: 1280, height: 720 };
    case "square":
      return { width: 1080, height: 1080 };
    default:
      return { width: 1920, height: 1080 };
  }
}

/**
 * Estimate render duration based on episode count and settings
 */
export function estimateRenderDuration(
  episodeCount: number,
  speedMultiplier: number,
  resolution: RenderResolution
): number {
  // Base time per episode in ms (at 1x speed, 1080p)
  const baseTimePerEpisode = 200;

  // Resolution multiplier
  const resolutionMultiplier = resolution === "1080p" ? 1.0 : resolution === "720p" ? 0.6 : 0.8;

  // Faster playback = more frames to render per second of source
  // But also means shorter output video
  const speedFactor = 1 / speedMultiplier;

  return Math.round(episodeCount * baseTimePerEpisode * resolutionMultiplier * speedFactor);
}

/**
 * Format file size for display
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  } else if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  } else if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  } else {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
}

/**
 * Format duration for display
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes === 0) {
    return `${seconds}s`;
  }
  return `${minutes}m ${seconds}s`;
}
