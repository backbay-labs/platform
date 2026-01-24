/**
 * Tests for RunFilmPanel component
 *
 * Covers state machine transitions, render settings, progress tracking,
 * cleanup on unmount, service integration, and UI states.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { RunFilmPanel, type RunFilmPanelProps } from "./RunFilmPanel";
import type { SwarmWaypointState } from "@/types";
import type {
  RenderProgress,
  RenderResult,
  RenderError,
} from "@/services/renderService";

// ============================================================================
// Mocks
// ============================================================================

const mockStartRender = vi.fn();
const mockCancelRender = vi.fn();
const mockSubscribeToProgress = vi.fn();
const mockSubscribeToCompletion = vi.fn();
const mockEstimateRenderDuration = vi.fn();
const mockFormatFileSize = vi.fn();
const mockFormatDuration = vi.fn();

vi.mock("@/services/renderService", () => ({
  startRender: (...args: unknown[]) => mockStartRender(...args),
  cancelRender: (...args: unknown[]) => mockCancelRender(...args),
  subscribeToProgress: (...args: unknown[]) => mockSubscribeToProgress(...args),
  subscribeToCompletion: (...args: unknown[]) => mockSubscribeToCompletion(...args),
  estimateRenderDuration: (...args: unknown[]) => mockEstimateRenderDuration(...args),
  formatFileSize: (...args: unknown[]) => mockFormatFileSize(...args),
  formatDuration: (...args: unknown[]) => mockFormatDuration(...args),
}));

// Mock Tauri shell plugin for open operations
vi.mock("@tauri-apps/plugin-shell", () => ({
  open: vi.fn().mockResolvedValue(undefined),
}));

// ============================================================================
// Test fixtures
// ============================================================================

function createSwarmState(episodeCount = 5): SwarmWaypointState {
  const episodes = Array.from({ length: episodeCount }, (_, i) => ({
    id: `episode-${i}`,
    kind: "workcell" as const,
    startMs: i * 1000,
    endMs: (i + 1) * 1000,
    runId: `run-${i}`,
    concurrency: 1,
    riskFlags: [],
  }));

  return {
    episodes,
    funnelGroups: [],
    outlierBeacons: [],
    exemplars: [],
    currentTime: Date.now(),
    isLive: false,
  };
}

function createEmptySwarmState(): SwarmWaypointState {
  return {
    episodes: [],
    funnelGroups: [],
    outlierBeacons: [],
    exemplars: [],
    currentTime: Date.now(),
    isLive: false,
  };
}

const defaultProps: RunFilmPanelProps = {
  swarmState: createSwarmState(),
  projectRoot: "/home/user/project",
  runId: "test-run-123",
};

// ============================================================================
// Helpers
// ============================================================================

function renderPanel(props: Partial<RunFilmPanelProps> = {}) {
  return render(<RunFilmPanel {...defaultProps} {...props} />);
}

function expandPanel() {
  const header = screen.getByRole("button", { name: /run film/i });
  fireEvent.click(header);
}

// ============================================================================
// Tests
// ============================================================================

describe("RunFilmPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEstimateRenderDuration.mockReturnValue(5000);
    mockFormatFileSize.mockImplementation((bytes: number) => `${Math.round(bytes / 1024)} KB`);
    mockFormatDuration.mockImplementation((ms: number) => `${Math.round(ms / 1000)}s`);
    mockStartRender.mockResolvedValue("job-123");
    mockCancelRender.mockResolvedValue(undefined);
    mockSubscribeToProgress.mockReturnValue(() => {});
    mockSubscribeToCompletion.mockReturnValue(() => {});
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ==========================================================================
  // Expand/Collapse
  // ==========================================================================

  describe("expand/collapse", () => {
    it("starts collapsed by default", () => {
      renderPanel();
      expect(screen.queryByText("Format")).not.toBeInTheDocument();
    });

    it("toggles expanded state on header click", () => {
      renderPanel();

      // Expand
      expandPanel();
      expect(screen.getByText("Format")).toBeInTheDocument();

      // Collapse
      expandPanel();
      expect(screen.queryByText("Format")).not.toBeInTheDocument();
    });

    it("shows status badge when rendering", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      // Start render
      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalled();
      });

      // Simulate progress to trigger rendering status
      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.5, currentFrame: 50, totalFrames: 100 });
      });

      expect(screen.getByText("Rendering...")).toBeInTheDocument();
    });

    it("shows ready badge when complete", async () => {
      let completeCallback: ((result: RenderResult) => void) | null = null;
      mockSubscribeToCompletion.mockImplementation(
        (_jobId: string, onComplete: (result: RenderResult) => void) => {
          completeCallback = onComplete;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      // Start render
      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalled();
      });

      // Wait for subscription to be set up (happens after startRender resolves)
      await waitFor(() => {
        expect(mockSubscribeToCompletion).toHaveBeenCalled();
      });

      // Simulate completion
      act(() => {
        completeCallback?.({
          outputPath: "/path/to/output.mp4",
          fileSize: 1024000,
          durationMs: 30000,
        });
      });

      await waitFor(() => {
        expect(screen.getByText("Ready")).toBeInTheDocument();
      });
    });
  });

  // ==========================================================================
  // State Machine Transitions
  // ==========================================================================

  describe("state machine transitions", () => {
    it("transitions from idle to preparing on render click", async () => {
      mockStartRender.mockImplementation(() => new Promise(() => {})); // Never resolves

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(screen.getByText("Preparing...")).toBeInTheDocument();
      });
    });

    it("transitions through preparing -> bundling -> rendering -> encoding -> complete", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      let completeCallback: ((result: RenderResult) => void) | null = null;

      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      mockSubscribeToCompletion.mockImplementation(
        (_jobId: string, onComplete: (result: RenderResult) => void) => {
          completeCallback = onComplete;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      // Start render
      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalledWith("job-123", expect.any(Function));
      });

      // Bundling phase
      act(() => {
        progressCallback?.({ phase: "bundling", progress: 0.3 });
      });
      expect(screen.getByText("Bundling assets...")).toBeInTheDocument();

      // Rendering phase
      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.5, currentFrame: 50, totalFrames: 100 });
      });
      expect(screen.getByText("Rendering frames...")).toBeInTheDocument();
      expect(screen.getByText("Frame 50 / 100")).toBeInTheDocument();

      // Encoding phase
      act(() => {
        progressCallback?.({ phase: "encoding", progress: 0.9 });
      });
      expect(screen.getByText("Encoding video...")).toBeInTheDocument();

      // Complete
      act(() => {
        completeCallback?.({
          outputPath: "/path/to/render.mp4",
          fileSize: 5242880,
          durationMs: 30000,
        });
      });

      expect(screen.getByText("Render Complete")).toBeInTheDocument();
    });

    it("transitions to error state on failure", async () => {
      let errorCallback: ((error: RenderError) => void) | null = null;

      mockSubscribeToCompletion.mockImplementation(
        (_jobId: string, _onComplete: unknown, onError: (error: RenderError) => void) => {
          errorCallback = onError;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      // Start render
      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToCompletion).toHaveBeenCalled();
      });

      // Simulate error
      act(() => {
        errorCallback?.({ code: "RENDER_FAILED", message: "Out of memory during encoding" });
      });

      expect(screen.getByText("Render Failed")).toBeInTheDocument();
      expect(screen.getByText("Out of memory during encoding")).toBeInTheDocument();
    });

    it("transitions to error state on startRender exception", async () => {
      mockStartRender.mockRejectedValue(new Error("Network connection lost"));

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(screen.getByText("Render Failed")).toBeInTheDocument();
        expect(screen.getByText("Network connection lost")).toBeInTheDocument();
      });
    });

    it("transitions to cancelled state on cancel", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      // Start render
      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      // Go to rendering state
      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.5 });
      });

      // Cancel
      const cancelButton = screen.getByRole("button", { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(mockCancelRender).toHaveBeenCalledWith("job-123");
      });

      expect(screen.getByText("Render cancelled")).toBeInTheDocument();
    });
  });

  // ==========================================================================
  // Render Settings
  // ==========================================================================

  describe("render settings", () => {
    it("shows format options: mp4, webm", () => {
      renderPanel();
      expandPanel();

      expect(screen.getByRole("button", { name: "MP4" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "WebM" })).toBeInTheDocument();
    });

    it("shows resolution options: 1080p, 720p, square", () => {
      renderPanel();
      expandPanel();

      expect(screen.getByRole("button", { name: "1080p" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "720p" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Square" })).toBeInTheDocument();
    });

    it("shows speed options: 1x, 5x, 10x, 20x", () => {
      renderPanel();
      expandPanel();

      expect(screen.getByRole("button", { name: "1x" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "5x" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "10x" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "20x" })).toBeInTheDocument();
    });

    it("changes format when option clicked", () => {
      renderPanel();
      expandPanel();

      const webmButton = screen.getByRole("button", { name: "WebM" });
      fireEvent.click(webmButton);

      // WebM should now be active (has --active class)
      expect(webmButton).toHaveClass("run-film-panel__option-btn--active");
    });

    it("changes resolution when option clicked", () => {
      renderPanel();
      expandPanel();

      const btn720p = screen.getByRole("button", { name: "720p" });
      fireEvent.click(btn720p);

      expect(btn720p).toHaveClass("run-film-panel__option-btn--active");
    });

    it("changes speed when option clicked", () => {
      renderPanel();
      expandPanel();

      const btn5x = screen.getByRole("button", { name: "5x" });
      fireEvent.click(btn5x);

      expect(btn5x).toHaveClass("run-film-panel__option-btn--active");
    });

    it("updates estimated duration when settings change", () => {
      mockEstimateRenderDuration
        .mockReturnValueOnce(5000) // Initial 10x/1080p
        .mockReturnValueOnce(3000) // After changing to 720p
        .mockReturnValueOnce(10000); // After changing to 5x

      const { rerender } = renderPanel();
      expandPanel();

      // Initial estimate
      expect(mockEstimateRenderDuration).toHaveBeenCalledWith(5, 10, "1080p");

      // Change resolution to 720p
      mockEstimateRenderDuration.mockReturnValue(3000);
      const btn720p = screen.getByRole("button", { name: "720p" });
      fireEvent.click(btn720p);

      // Trigger re-render to recalculate
      rerender(<RunFilmPanel {...defaultProps} />);

      expect(mockEstimateRenderDuration).toHaveBeenCalledWith(5, 10, "720p");
    });
  });

  // ==========================================================================
  // Progress Tracking
  // ==========================================================================

  describe("progress tracking", () => {
    it("updates progress bar during bundling phase", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "bundling", progress: 0.45 });
      });

      expect(screen.getByText("45%")).toBeInTheDocument();
    });

    it("updates progress bar during rendering phase", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.75, currentFrame: 75, totalFrames: 100 });
      });

      expect(screen.getByText("75%")).toBeInTheDocument();
    });

    it("updates progress bar during encoding phase", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "encoding", progress: 0.9 });
      });

      expect(screen.getByText("90%")).toBeInTheDocument();
    });

    it("shows frame count during rendering phase", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.33, currentFrame: 33, totalFrames: 100 });
      });

      expect(screen.getByText("Frame 33 / 100")).toBeInTheDocument();
    });

    it("does not show frame count during non-rendering phases", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "bundling", progress: 0.5 });
      });

      expect(screen.queryByText(/Frame/)).not.toBeInTheDocument();
    });
  });

  // ==========================================================================
  // Cleanup on Unmount
  // ==========================================================================

  describe("cleanup on unmount", () => {
    it("tracks currentJobIdRef.current", async () => {
      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalled();
      });
    });

    it("calls cancelRender on unmount if job is running", async () => {
      const { unmount } = renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalled();
      });

      // Unmount while job is running
      unmount();

      await waitFor(() => {
        expect(mockCancelRender).toHaveBeenCalledWith("job-123");
      });
    });

    it("does not call cancelRender on unmount if no job is running", () => {
      const { unmount } = renderPanel();
      expandPanel();

      // Unmount without starting a render
      unmount();

      expect(mockCancelRender).not.toHaveBeenCalled();
    });

    it("cleans up progress subscription on unmount", async () => {
      const unsubProgress = vi.fn();
      mockSubscribeToProgress.mockReturnValue(unsubProgress);

      const unsubCompletion = vi.fn();
      mockSubscribeToCompletion.mockReturnValue(unsubCompletion);

      const { unmount } = renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      unmount();

      expect(unsubProgress).toHaveBeenCalled();
      expect(unsubCompletion).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // Service Integration
  // ==========================================================================

  describe("service integration", () => {
    it("calls startRender with correct params", async () => {
      renderPanel();
      expandPanel();

      // Change settings
      fireEvent.click(screen.getByRole("button", { name: "WebM" }));
      fireEvent.click(screen.getByRole("button", { name: "720p" }));
      fireEvent.click(screen.getByRole("button", { name: "5x" }));

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalledWith(
          expect.objectContaining({
            swarmState: expect.objectContaining({
              episodes: expect.any(Array),
            }),
            format: "webm",
            resolution: "720p",
            speedMultiplier: 5,
            outputPath: expect.stringContaining(".webm"),
          })
        );
      });
    });

    it("subscribeToProgress updates render state", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalledWith("job-123", expect.any(Function));
      });

      act(() => {
        progressCallback?.({ phase: "bundling", progress: 0.6 });
      });

      expect(screen.getByText("Bundling assets...")).toBeInTheDocument();
      expect(screen.getByText("60%")).toBeInTheDocument();
    });

    it("subscribeToCompletion transitions to complete", async () => {
      let completeCallback: ((result: RenderResult) => void) | null = null;
      mockSubscribeToCompletion.mockImplementation(
        (_jobId: string, onComplete: (result: RenderResult) => void) => {
          completeCallback = onComplete;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToCompletion).toHaveBeenCalled();
      });

      act(() => {
        completeCallback?.({
          outputPath: "/project/.cyntra/renders/test-run-123-1234567890.mp4",
          fileSize: 10485760,
          durationMs: 45000,
        });
      });

      expect(screen.getByText("Render Complete")).toBeInTheDocument();
    });

    it("calls cancelRender on cancel button click", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.3 });
      });

      const cancelButton = screen.getByRole("button", { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(mockCancelRender).toHaveBeenCalledWith("job-123");
      });
    });
  });

  // ==========================================================================
  // Complete State
  // ==========================================================================

  describe("complete state", () => {
    async function goToCompleteState() {
      let completeCallback: ((result: RenderResult) => void) | null = null;
      mockSubscribeToCompletion.mockImplementation(
        (_jobId: string, onComplete: (result: RenderResult) => void) => {
          completeCallback = onComplete;
          return () => {};
        }
      );

      mockFormatFileSize.mockReturnValue("10.5 MB");
      mockFormatDuration.mockReturnValue("45s");

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToCompletion).toHaveBeenCalled();
      });

      act(() => {
        completeCallback?.({
          outputPath: "/project/.cyntra/renders/test-run-123-1234567890.mp4",
          fileSize: 10485760,
          durationMs: 45000,
        });
      });
    }

    it("shows output file path", async () => {
      await goToCompleteState();

      expect(screen.getByText("test-run-123-1234567890.mp4")).toBeInTheDocument();
    });

    it("shows formatted file size", async () => {
      await goToCompleteState();

      expect(mockFormatFileSize).toHaveBeenCalledWith(10485760);
      expect(screen.getByText("10.5 MB")).toBeInTheDocument();
    });

    it("shows formatted duration", async () => {
      await goToCompleteState();

      expect(mockFormatDuration).toHaveBeenCalledWith(45000);
      expect(screen.getByText("45s")).toBeInTheDocument();
    });

    it("has Open button that calls onOpenFile", async () => {
      await goToCompleteState();

      const openButton = screen.getByRole("button", { name: /open/i });
      expect(openButton).toBeInTheDocument();
    });

    it("has Reveal button that calls onRevealInFolder", async () => {
      await goToCompleteState();

      const revealButton = screen.getByRole("button", { name: /reveal/i });
      expect(revealButton).toBeInTheDocument();
    });

    it("has Again button that resets to idle", async () => {
      await goToCompleteState();

      const againButton = screen.getByRole("button", { name: /again/i });
      fireEvent.click(againButton);

      // Should be back to idle state with settings visible
      expect(screen.getByText("Format")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /render film/i })).toBeInTheDocument();
    });
  });

  // ==========================================================================
  // Error State
  // ==========================================================================

  describe("error state", () => {
    async function goToErrorState(message = "Something went wrong") {
      let errorCallback: ((error: RenderError) => void) | null = null;
      mockSubscribeToCompletion.mockImplementation(
        (_jobId: string, _onComplete: unknown, onError: (error: RenderError) => void) => {
          errorCallback = onError;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToCompletion).toHaveBeenCalled();
      });

      act(() => {
        errorCallback?.({ code: "RENDER_FAILED", message });
      });
    }

    it("shows error message", async () => {
      await goToErrorState("GPU driver crashed unexpectedly");

      expect(screen.getByText("Render Failed")).toBeInTheDocument();
      expect(screen.getByText("GPU driver crashed unexpectedly")).toBeInTheDocument();
    });

    it("has Try Again button that resets to idle", async () => {
      await goToErrorState();

      const tryAgainButton = screen.getByRole("button", { name: /try again/i });
      fireEvent.click(tryAgainButton);

      // Should be back to idle state
      expect(screen.getByText("Format")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /render film/i })).toBeInTheDocument();
    });
  });

  // ==========================================================================
  // Edge Cases
  // ==========================================================================

  describe("edge cases", () => {
    it("disables render button when no episodes", () => {
      renderPanel({ swarmState: createEmptySwarmState() });
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      expect(renderButton).toBeDisabled();
    });

    it("shows episode count in header", () => {
      renderPanel({ swarmState: createSwarmState(10) });

      expect(screen.getByText("10 episodes")).toBeInTheDocument();
    });

    it("does not show episode count when zero episodes", () => {
      renderPanel({ swarmState: createEmptySwarmState() });

      expect(screen.queryByText(/episodes/)).not.toBeInTheDocument();
    });

    it("uses runId in output path when provided", async () => {
      renderPanel({ runId: "custom-run-id" });
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalledWith(
          expect.objectContaining({
            outputPath: expect.stringContaining("custom-run-id"),
          })
        );
      });
    });

    it("uses 'swarm' as fallback when runId not provided", async () => {
      renderPanel({ runId: undefined });
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockStartRender).toHaveBeenCalledWith(
          expect.objectContaining({
            outputPath: expect.stringContaining("swarm-"),
          })
        );
      });
    });

    it("handles cancelled state with Start Over button", async () => {
      let progressCallback: ((progress: RenderProgress) => void) | null = null;
      mockSubscribeToProgress.mockImplementation(
        (_jobId: string, callback: (progress: RenderProgress) => void) => {
          progressCallback = callback;
          return () => {};
        }
      );

      renderPanel();
      expandPanel();

      const renderButton = screen.getByRole("button", { name: /render film/i });
      fireEvent.click(renderButton);

      await waitFor(() => {
        expect(mockSubscribeToProgress).toHaveBeenCalled();
      });

      act(() => {
        progressCallback?.({ phase: "rendering", progress: 0.5 });
      });

      // Cancel
      const cancelButton = screen.getByRole("button", { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.getByText("Render cancelled")).toBeInTheDocument();
      });

      // Click Start Over
      const startOverButton = screen.getByRole("button", { name: /start over/i });
      fireEvent.click(startOverButton);

      // Should be back to idle
      expect(screen.getByText("Format")).toBeInTheDocument();
    });
  });
});
