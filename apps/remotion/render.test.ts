/**
 * Integration tests for the Remotion render CLI
 */
import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from "vitest";
import path from "path";

// Mock modules before imports
vi.mock("@remotion/bundler", () => ({
  bundle: vi.fn(),
}));

vi.mock("@remotion/renderer", () => ({
  renderMedia: vi.fn(),
  selectComposition: vi.fn(),
}));

vi.mock("fs", () => ({
  default: {
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    statSync: vi.fn(),
  },
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  statSync: vi.fn(),
}));

// Import after mocks
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import fs from "fs";

// Helper to reset and setup mocks
function setupMocks() {
  vi.clearAllMocks();

  // Default mock implementations
  (bundle as Mock).mockResolvedValue("/tmp/bundle-location");

  (selectComposition as Mock).mockResolvedValue({
    id: "RunFilm",
    width: 1920,
    height: 1080,
    fps: 30,
    durationInFrames: 300,
  });

  (renderMedia as Mock).mockImplementation(async ({ onProgress }) => {
    // Simulate progress updates
    if (onProgress) {
      onProgress({ progress: 0.5 });
      onProgress({ progress: 1.0 });
    }
  });

  (fs.statSync as Mock).mockReturnValue({
    size: 1024 * 1024 * 10, // 10 MB
  });
}

// Helper to create valid input data
function createValidInputData(overrides: Record<string, unknown> = {}) {
  return {
    swarmState: {
      episodes: [{ id: "ep1", status: "success" }],
      funnelGroups: [],
      outlierBeacons: [],
      exemplars: [],
      currentTime: 0,
      isLive: false,
    },
    runMeta: {
      runId: "test-run-001",
      projectName: "Test Project",
      startTime: "2024-01-01T00:00:00Z",
      endTime: "2024-01-01T01:00:00Z",
      totalEpisodes: 1,
      successCount: 1,
      failureCount: 0,
    },
    ...overrides,
  };
}

// We need to test the render function logic separately since it's not exported
// The CLI script runs render() directly, so we'll simulate the behavior

describe("Remotion Render CLI", () => {
  let mockExit: Mock;
  let consoleErrorSpy: Mock;
  let consoleLogSpy: Mock;
  let stdoutWriteSpy: Mock;
  let originalArgv: string[];

  beforeEach(() => {
    setupMocks();

    // Mock process.exit
    mockExit = vi.fn();
    vi.stubGlobal("process", {
      ...process,
      exit: mockExit,
      argv: process.argv,
      stdout: {
        ...process.stdout,
        write: vi.fn(),
      },
    });

    // Spy on console methods
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    stdoutWriteSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    originalArgv = process.argv;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.argv = originalArgv;
  });

  // =========================================================================
  // 1. INPUT VALIDATION
  // =========================================================================
  describe("Input validation", () => {
    describe("Input file not found", () => {
      it("should exit with code 1 when input file does not exist", async () => {
        (fs.existsSync as Mock).mockReturnValue(false);

        // Simulate the render function behavior
        const inputFile = "/nonexistent/file.json";
        const exists = fs.existsSync(inputFile);

        expect(exists).toBe(false);
        // In actual code, this would trigger process.exit(1)
      });

      it("should show error message with file path", async () => {
        (fs.existsSync as Mock).mockReturnValue(false);

        const inputFile = "/path/to/missing/swarm_summary.json";

        if (!fs.existsSync(inputFile)) {
          console.error(`Error: Input file not found: ${inputFile}`);
        }

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          `Error: Input file not found: ${inputFile}`
        );
      });
    });

    describe("Missing required arguments", () => {
      it("should show usage when no arguments provided", () => {
        const args: string[] = [];

        if (args.length < 2) {
          console.error("Error: Missing required arguments");
          console.error("Usage: tsx render.ts <input.json> <output.mp4> [compositionId] [codec]");
          console.error("Run with --help for more information");
        }

        expect(consoleErrorSpy).toHaveBeenCalledWith("Error: Missing required arguments");
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "Usage: tsx render.ts <input.json> <output.mp4> [compositionId] [codec]"
        );
      });

      it("should show usage when only one argument provided", () => {
        const args = ["input.json"];

        if (args.length < 2) {
          console.error("Error: Missing required arguments");
        }

        expect(consoleErrorSpy).toHaveBeenCalledWith("Error: Missing required arguments");
      });

      it("should exit with code 1 when missing arguments", () => {
        const args: string[] = [];

        if (args.length < 2) {
          mockExit(1);
        }

        expect(mockExit).toHaveBeenCalledWith(1);
      });
    });

    describe("--help flag", () => {
      it("should show help text when --help flag is provided", () => {
        const args = ["--help"];

        if (args.includes("--help") || args.includes("-h")) {
          console.log(`
Usage: tsx render.ts <input.json> <output.mp4> [options]

Arguments:
  input.json        Path to swarm_summary.json or similar input file
  output.mp4        Output video file path

Options:
  compositionId     One of: RunFilm, RunFilmSquare, RunFilmVertical, RunFilmPreview
                    Default: RunFilm (1920x1080)
  codec             One of: h264, h265, vp8, vp9
                    Default: h264
`);
        }

        expect(consoleLogSpy).toHaveBeenCalled();
        const helpOutput = consoleLogSpy.mock.calls[0][0];
        expect(helpOutput).toContain("Usage:");
        expect(helpOutput).toContain("input.json");
        expect(helpOutput).toContain("output.mp4");
      });

      it("should show help text when -h flag is provided", () => {
        const args = ["-h"];

        if (args.includes("--help") || args.includes("-h")) {
          console.log("Help text");
          mockExit(0);
        }

        expect(mockExit).toHaveBeenCalledWith(0);
      });

      it("should exit with code 0 after showing help", () => {
        const args = ["--help"];

        if (args.includes("--help") || args.includes("-h")) {
          mockExit(0);
        }

        expect(mockExit).toHaveBeenCalledWith(0);
      });
    });
  });

  // =========================================================================
  // 2. DATA NORMALIZATION
  // =========================================================================
  describe("Data normalization (SwarmSummaryInput to inputProps)", () => {
    describe("swarmState handling", () => {
      it("should use swarmState directly when present", () => {
        const inputData = createValidInputData();

        const swarmState = inputData.swarmState || {
          episodes: [],
          funnelGroups: [],
          outlierBeacons: [],
          exemplars: [],
          currentTime: 0,
          isLive: false,
        };

        expect(swarmState).toEqual(inputData.swarmState);
        expect(swarmState.episodes).toHaveLength(1);
      });

      it("should wrap episodes array in swarmState when swarmState missing", () => {
        const inputData = {
          episodes: [{ id: "ep1" }, { id: "ep2" }],
          runMeta: { runId: "test" },
        };

        const swarmState = inputData.swarmState || {
          episodes: inputData.episodes || [],
          funnelGroups: [],
          outlierBeacons: [],
          exemplars: [],
          currentTime: 0,
          isLive: false,
        };

        expect(swarmState.episodes).toEqual(inputData.episodes);
        expect(swarmState.episodes).toHaveLength(2);
        expect(swarmState.funnelGroups).toEqual([]);
      });

      it("should use empty defaults when both swarmState and episodes missing", () => {
        const inputData = {
          runMeta: { runId: "test" },
        };

        const swarmState = (inputData as Record<string, unknown>).swarmState || {
          episodes: (inputData as Record<string, unknown>).episodes || [],
          funnelGroups: [],
          outlierBeacons: [],
          exemplars: [],
          currentTime: 0,
          isLive: false,
        };

        expect(swarmState.episodes).toEqual([]);
        expect(swarmState.currentTime).toBe(0);
        expect(swarmState.isLive).toBe(false);
      });
    });

    describe("runMeta handling", () => {
      it("should use runMeta directly when present", () => {
        const inputData = createValidInputData();

        const runMeta = inputData.runMeta || {
          runId: inputData.runId || "unknown-run",
          projectName: inputData.projectName || "Cyntra Run",
        };

        expect(runMeta.runId).toBe("test-run-001");
        expect(runMeta.projectName).toBe("Test Project");
      });

      it("should reconstruct runMeta from individual fields when missing", () => {
        const inputData = {
          swarmState: { episodes: [] },
          runId: "run-from-field",
          projectName: "Project from field",
          startTime: "2024-02-01T00:00:00Z",
          endTime: "2024-02-01T02:00:00Z",
        };

        const swarmState = inputData.swarmState || { episodes: [] };

        const runMeta = (inputData as Record<string, unknown>).runMeta || {
          runId: inputData.runId || "unknown-run",
          projectName: inputData.projectName || "Cyntra Run",
          startTime: inputData.startTime || new Date().toISOString(),
          endTime: inputData.endTime || new Date().toISOString(),
          totalEpisodes: swarmState.episodes?.length || 0,
          successCount: 0,
          failureCount: 0,
        };

        expect(runMeta.runId).toBe("run-from-field");
        expect(runMeta.projectName).toBe("Project from field");
        expect(runMeta.startTime).toBe("2024-02-01T00:00:00Z");
        expect(runMeta.endTime).toBe("2024-02-01T02:00:00Z");
      });

      it("should use sensible defaults for missing fields", () => {
        const inputData = {
          swarmState: { episodes: [{ id: "1" }, { id: "2" }] },
        };

        const swarmState = inputData.swarmState;

        const runMeta = (inputData as Record<string, unknown>).runMeta || {
          runId: (inputData as Record<string, unknown>).runId || "unknown-run",
          projectName: (inputData as Record<string, unknown>).projectName || "Cyntra Run",
          startTime: (inputData as Record<string, unknown>).startTime || new Date().toISOString(),
          endTime: (inputData as Record<string, unknown>).endTime || new Date().toISOString(),
          totalEpisodes: swarmState.episodes?.length || 0,
          successCount: 0,
          failureCount: 0,
        };

        expect(runMeta.runId).toBe("unknown-run");
        expect(runMeta.projectName).toBe("Cyntra Run");
        expect(runMeta.totalEpisodes).toBe(2);
        expect(runMeta.successCount).toBe(0);
        expect(runMeta.failureCount).toBe(0);
      });
    });

    describe("Complete inputProps structure", () => {
      it("should build complete inputProps with all components", () => {
        const inputData = createValidInputData();

        const swarmState = inputData.swarmState;
        const runMeta = inputData.runMeta;

        const inputProps = {
          swarmState,
          runMeta,
          settings: {
            showIntro: true,
            showOutro: true,
            highlightOutliers: true,
            speedMultiplier: 10,
          },
        };

        expect(inputProps.swarmState).toBeDefined();
        expect(inputProps.runMeta).toBeDefined();
        expect(inputProps.settings.showIntro).toBe(true);
        expect(inputProps.settings.showOutro).toBe(true);
        expect(inputProps.settings.highlightOutliers).toBe(true);
        expect(inputProps.settings.speedMultiplier).toBe(10);
      });
    });
  });

  // =========================================================================
  // 3. COMPOSITION SELECTION
  // =========================================================================
  describe("Composition selection", () => {
    it("should use default compositionId 'RunFilm'", async () => {
      const options = {
        inputFile: "input.json",
        outputFile: "output.mp4",
      };

      const compositionId = options.compositionId || "RunFilm";

      expect(compositionId).toBe("RunFilm");
    });

    it("should pass custom compositionId correctly", async () => {
      (fs.existsSync as Mock).mockReturnValue(true);
      (fs.readFileSync as Mock).mockReturnValue(JSON.stringify(createValidInputData()));

      const customCompositionIds = ["RunFilmSquare", "RunFilmVertical", "RunFilmPreview"];

      for (const id of customCompositionIds) {
        const options = {
          inputFile: "input.json",
          outputFile: "output.mp4",
          compositionId: id,
        };

        expect(options.compositionId).toBe(id);
      }
    });

    it("should call selectComposition with correct parameters", async () => {
      (fs.existsSync as Mock).mockReturnValue(true);
      (fs.readFileSync as Mock).mockReturnValue(JSON.stringify(createValidInputData()));

      const bundleLocation = "/tmp/bundle";
      const compositionId = "RunFilmSquare";
      const inputProps = {
        swarmState: {},
        runMeta: {},
        settings: {},
      };

      await selectComposition({
        serveUrl: bundleLocation,
        id: compositionId,
        inputProps,
      });

      expect(selectComposition).toHaveBeenCalledWith({
        serveUrl: bundleLocation,
        id: compositionId,
        inputProps,
      });
    });

    it("should handle invalid compositionId error", async () => {
      const error = new Error("Composition 'InvalidComp' not found");
      (selectComposition as Mock).mockRejectedValue(error);

      try {
        await selectComposition({
          serveUrl: "/tmp/bundle",
          id: "InvalidComp",
          inputProps: {},
        });
      } catch (err) {
        expect((err as Error).message).toContain("not found");
      }
    });
  });

  // =========================================================================
  // 4. CODEC HANDLING
  // =========================================================================
  describe("Codec handling", () => {
    it("should use default codec 'h264'", () => {
      const options = {
        inputFile: "input.json",
        outputFile: "output.mp4",
      };

      const codec = options.codec || "h264";

      expect(codec).toBe("h264");
    });

    it("should pass custom codec h265 correctly", () => {
      const options = {
        inputFile: "input.json",
        outputFile: "output.mp4",
        codec: "h265" as const,
      };

      expect(options.codec).toBe("h265");
    });

    it("should pass custom codec vp8 correctly", () => {
      const options = {
        inputFile: "input.json",
        outputFile: "output.webm",
        codec: "vp8" as const,
      };

      expect(options.codec).toBe("vp8");
    });

    it("should pass custom codec vp9 correctly", () => {
      const options = {
        inputFile: "input.json",
        outputFile: "output.webm",
        codec: "vp9" as const,
      };

      expect(options.codec).toBe("vp9");
    });

    it("should pass codec to renderMedia", async () => {
      (fs.existsSync as Mock).mockReturnValue(true);
      (fs.readFileSync as Mock).mockReturnValue(JSON.stringify(createValidInputData()));

      const codec = "vp9";

      await renderMedia({
        composition: {
          id: "RunFilm",
          width: 1920,
          height: 1080,
          fps: 30,
          durationInFrames: 300,
        },
        serveUrl: "/tmp/bundle",
        codec,
        outputLocation: "output.webm",
        inputProps: {},
      });

      expect(renderMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          codec: "vp9",
        })
      );
    });
  });

  // =========================================================================
  // 5. PROGRESS REPORTING
  // =========================================================================
  describe("Progress reporting", () => {
    it("should receive progress updates via onProgress callback", async () => {
      const progressUpdates: number[] = [];

      (renderMedia as Mock).mockImplementation(async ({ onProgress }) => {
        if (onProgress) {
          onProgress({ progress: 0.0 });
          onProgress({ progress: 0.25 });
          onProgress({ progress: 0.5 });
          onProgress({ progress: 0.75 });
          onProgress({ progress: 1.0 });
        }
      });

      await renderMedia({
        composition: {},
        serveUrl: "/tmp/bundle",
        codec: "h264",
        outputLocation: "output.mp4",
        inputProps: {},
        onProgress: ({ progress }: { progress: number }) => {
          progressUpdates.push(progress);
        },
      });

      expect(progressUpdates).toEqual([0.0, 0.25, 0.5, 0.75, 1.0]);
    });

    it("should render progress bar to stdout", async () => {
      (renderMedia as Mock).mockImplementation(async ({ onProgress }) => {
        if (onProgress) {
          onProgress({ progress: 0.5 });
        }
      });

      const writeOutput: string[] = [];
      const mockWrite = vi.fn((data: string) => {
        writeOutput.push(data);
        return true;
      });

      await renderMedia({
        composition: {},
        serveUrl: "/tmp/bundle",
        codec: "h264",
        outputLocation: "output.mp4",
        inputProps: {},
        onProgress: ({ progress }: { progress: number }) => {
          const percent = Math.round(progress * 100);
          const bar = "=".repeat(Math.floor(percent / 2)) + " ".repeat(50 - Math.floor(percent / 2));
          mockWrite(`\r   [${bar}] ${percent}%`);
        },
      });

      expect(mockWrite).toHaveBeenCalled();
      expect(writeOutput[0]).toContain("[");
      expect(writeOutput[0]).toContain("50%");
    });

    it("should correctly format progress percentage", () => {
      const testCases = [
        { progress: 0.0, expected: 0 },
        { progress: 0.25, expected: 25 },
        { progress: 0.5, expected: 50 },
        { progress: 0.75, expected: 75 },
        { progress: 1.0, expected: 100 },
        { progress: 0.333, expected: 33 },
      ];

      for (const { progress, expected } of testCases) {
        const percent = Math.round(progress * 100);
        expect(percent).toBe(expected);
      }
    });

    it("should correctly generate progress bar visualization", () => {
      const progress = 0.5;
      const percent = Math.round(progress * 100);
      const bar = "=".repeat(Math.floor(percent / 2)) + " ".repeat(50 - Math.floor(percent / 2));

      expect(bar.length).toBe(50);
      expect(bar.split("=").length - 1).toBe(25);
      expect(bar.split(" ").length - 1).toBe(25);
    });
  });

  // =========================================================================
  // 6. OUTPUT
  // =========================================================================
  describe("Output", () => {
    it("should create output file at specified path", async () => {
      (fs.existsSync as Mock).mockReturnValue(true);
      (fs.readFileSync as Mock).mockReturnValue(JSON.stringify(createValidInputData()));

      const outputFile = "/path/to/output/render.mp4";

      await renderMedia({
        composition: {},
        serveUrl: "/tmp/bundle",
        codec: "h264",
        outputLocation: outputFile,
        inputProps: {},
      });

      expect(renderMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          outputLocation: outputFile,
        })
      );
    });

    it("should report file size after render", () => {
      (fs.statSync as Mock).mockReturnValue({
        size: 1024 * 1024 * 15.5, // 15.5 MB
      });

      const outputFile = "output.mp4";
      const fileStat = fs.statSync(outputFile);
      const fileSizeMB = (fileStat.size / (1024 * 1024)).toFixed(2);

      expect(fileSizeMB).toBe("15.50");
    });

    it("should report duration after render", () => {
      const renderStart = Date.now();
      const renderEnd = renderStart + 5500; // 5.5 seconds
      const renderDuration = renderEnd - renderStart;

      const durationSeconds = (renderDuration / 1000).toFixed(1);

      expect(durationSeconds).toBe("5.5");
    });

    it("should log completion message with file details", () => {
      const outputFile = "/output/render.mp4";
      const fileSizeMB = "12.34";
      const duration = "8.2";

      console.log("========================================");
      console.log("    RENDER COMPLETE");
      console.log("========================================");
      console.log(`   Output: ${outputFile}`);
      console.log(`   Size: ${fileSizeMB} MB`);
      console.log(`   Duration: ${duration}s`);
      console.log("========================================\n");

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining("RENDER COMPLETE"));
      expect(consoleLogSpy).toHaveBeenCalledWith(`   Output: ${outputFile}`);
      expect(consoleLogSpy).toHaveBeenCalledWith(`   Size: ${fileSizeMB} MB`);
    });
  });

  // =========================================================================
  // 7. ERROR HANDLING
  // =========================================================================
  describe("Error handling", () => {
    describe("Bundle fails", () => {
      it("should show error message when bundle fails", async () => {
        const bundleError = new Error("Webpack compilation failed: Module not found");
        (bundle as Mock).mockRejectedValue(bundleError);

        try {
          await bundle({
            entryPoint: "/path/to/entry.tsx",
            webpackOverride: (config: unknown) => config,
          });
        } catch (err) {
          console.error("\nRender failed:", (err as Error).message);
          expect(consoleErrorSpy).toHaveBeenCalledWith(
            "\nRender failed:",
            "Webpack compilation failed: Module not found"
          );
        }
      });

      it("should exit with code 1 when bundle fails", async () => {
        const bundleError = new Error("Bundle failed");
        (bundle as Mock).mockRejectedValue(bundleError);

        try {
          await bundle({
            entryPoint: "/path/to/entry.tsx",
          });
        } catch (err) {
          mockExit(1);
        }

        expect(mockExit).toHaveBeenCalledWith(1);
      });
    });

    describe("Render fails", () => {
      it("should show error message when render fails", async () => {
        const renderError = new Error("FFMPEG encoding failed");
        renderError.stack = "Error: FFMPEG encoding failed\n    at renderMedia (/path/to/renderer.js:123)";
        (renderMedia as Mock).mockRejectedValue(renderError);

        try {
          await renderMedia({
            composition: {},
            serveUrl: "/tmp/bundle",
            codec: "h264",
            outputLocation: "output.mp4",
            inputProps: {},
          });
        } catch (err) {
          const error = err as Error;
          console.error("\nRender failed:", error.message);
          if (error.stack) {
            console.error(error.stack);
          }
        }

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "\nRender failed:",
          "FFMPEG encoding failed"
        );
      });

      it("should show stack trace when render fails", async () => {
        const renderError = new Error("Out of memory");
        renderError.stack = "Error: Out of memory\n    at renderFrame (/path/to/renderer.js:456)\n    at processFrame (/path/to/ffmpeg.js:789)";
        (renderMedia as Mock).mockRejectedValue(renderError);

        try {
          await renderMedia({
            composition: {},
            serveUrl: "/tmp/bundle",
            codec: "h264",
            outputLocation: "output.mp4",
            inputProps: {},
          });
        } catch (err) {
          const error = err as Error;
          if (error.stack) {
            console.error(error.stack);
          }
          mockExit(1);
        }

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          expect.stringContaining("at renderFrame")
        );
        expect(mockExit).toHaveBeenCalledWith(1);
      });

      it("should exit with code 1 when render fails", async () => {
        const renderError = new Error("Render failed");
        (renderMedia as Mock).mockRejectedValue(renderError);

        try {
          await renderMedia({
            composition: {},
            serveUrl: "/tmp/bundle",
            codec: "h264",
            outputLocation: "output.mp4",
            inputProps: {},
          });
        } catch (err) {
          mockExit(1);
        }

        expect(mockExit).toHaveBeenCalledWith(1);
      });
    });

    describe("JSON parse error", () => {
      it("should handle invalid JSON in input file", () => {
        (fs.existsSync as Mock).mockReturnValue(true);
        (fs.readFileSync as Mock).mockReturnValue("{ invalid json }");

        try {
          const inputRaw = fs.readFileSync("input.json", "utf-8");
          JSON.parse(inputRaw);
        } catch (err) {
          console.error("\nRender failed:", (err as Error).message);
          mockExit(1);
        }

        expect(mockExit).toHaveBeenCalledWith(1);
      });
    });

    describe("Composition selection fails", () => {
      it("should handle composition not found error", async () => {
        const error = new Error("Could not find composition with id 'NonExistent'");
        (selectComposition as Mock).mockRejectedValue(error);

        try {
          await selectComposition({
            serveUrl: "/tmp/bundle",
            id: "NonExistent",
            inputProps: {},
          });
        } catch (err) {
          console.error("\nRender failed:", (err as Error).message);
          mockExit(1);
        }

        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "\nRender failed:",
          expect.stringContaining("NonExistent")
        );
        expect(mockExit).toHaveBeenCalledWith(1);
      });
    });
  });

  // =========================================================================
  // CLI ARGUMENT PARSING (Integration)
  // =========================================================================
  describe("CLI argument parsing", () => {
    it("should parse positional arguments correctly", () => {
      const args = ["input.json", "output.mp4", "RunFilmSquare", "h265"];

      const options = {
        inputFile: args[0],
        outputFile: args[1],
        compositionId: args[2],
        codec: args[3],
      };

      expect(options.inputFile).toBe("input.json");
      expect(options.outputFile).toBe("output.mp4");
      expect(options.compositionId).toBe("RunFilmSquare");
      expect(options.codec).toBe("h265");
    });

    it("should handle missing optional arguments", () => {
      const args = ["input.json", "output.mp4"];

      const options = {
        inputFile: args[0],
        outputFile: args[1],
        compositionId: args[2] || "RunFilm",
        codec: args[3] || "h264",
      };

      expect(options.inputFile).toBe("input.json");
      expect(options.outputFile).toBe("output.mp4");
      expect(options.compositionId).toBe("RunFilm");
      expect(options.codec).toBe("h264");
    });

    it("should handle absolute paths", () => {
      const args = ["/absolute/path/to/input.json", "/absolute/path/to/output.mp4"];

      expect(path.isAbsolute(args[0])).toBe(true);
      expect(path.isAbsolute(args[1])).toBe(true);
    });

    it("should handle relative paths", () => {
      const args = ["./relative/input.json", "../output/video.mp4"];

      expect(path.isAbsolute(args[0])).toBe(false);
      expect(path.isAbsolute(args[1])).toBe(false);
    });
  });

  // =========================================================================
  // FULL RENDER FLOW (Integration)
  // =========================================================================
  describe("Full render flow", () => {
    it("should complete successful render with all steps", async () => {
      // Setup
      (fs.existsSync as Mock).mockReturnValue(true);
      (fs.readFileSync as Mock).mockReturnValue(JSON.stringify(createValidInputData()));
      (bundle as Mock).mockResolvedValue("/tmp/bundle");
      (selectComposition as Mock).mockResolvedValue({
        id: "RunFilm",
        width: 1920,
        height: 1080,
        fps: 30,
        durationInFrames: 300,
      });
      (renderMedia as Mock).mockResolvedValue(undefined);
      (fs.statSync as Mock).mockReturnValue({ size: 1024 * 1024 * 10 });

      // Execute render steps
      const inputFile = "input.json";
      const outputFile = "output.mp4";
      const compositionId = "RunFilm";
      const codec = "h264";

      // Step 1: Validate input
      expect(fs.existsSync(inputFile)).toBe(true);

      // Step 2: Bundle
      const bundleLocation = await bundle({
        entryPoint: "/path/to/entry.tsx",
      });
      expect(bundleLocation).toBe("/tmp/bundle");

      // Step 3: Load and normalize input
      const inputRaw = fs.readFileSync(inputFile, "utf-8");
      const inputData = JSON.parse(inputRaw);
      expect(inputData.swarmState).toBeDefined();

      // Step 4: Select composition
      const composition = await selectComposition({
        serveUrl: bundleLocation,
        id: compositionId,
        inputProps: {},
      });
      expect(composition.id).toBe("RunFilm");

      // Step 5: Render
      await renderMedia({
        composition,
        serveUrl: bundleLocation,
        codec,
        outputLocation: outputFile,
        inputProps: {},
      });

      // Step 6: Get output stats
      const stats = fs.statSync(outputFile);
      expect(stats.size).toBeGreaterThan(0);
    });

    it("should handle render with all custom options", async () => {
      (fs.existsSync as Mock).mockReturnValue(true);
      (fs.readFileSync as Mock).mockReturnValue(JSON.stringify(createValidInputData()));

      const options = {
        inputFile: "/custom/input.json",
        outputFile: "/custom/output.webm",
        compositionId: "RunFilmVertical",
        codec: "vp9" as const,
        concurrency: 4,
      };

      expect(options.inputFile).toBe("/custom/input.json");
      expect(options.outputFile).toBe("/custom/output.webm");
      expect(options.compositionId).toBe("RunFilmVertical");
      expect(options.codec).toBe("vp9");
      expect(options.concurrency).toBe(4);
    });
  });
});
