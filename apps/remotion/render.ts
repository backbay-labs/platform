/**
 * CLI render script for Run Film
 *
 * Usage:
 *   tsx render.ts <input.json> <output.mp4> [compositionId] [codec]
 *
 * Example:
 *   tsx render.ts ./swarm_summary.json ./output.mp4 RunFilm h264
 */

import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import path from "path";
import fs from "fs";

interface RenderOptions {
  inputFile: string; // Path to swarm_summary.json
  outputFile: string; // Output video path
  compositionId?: string; // "RunFilm" | "RunFilmSquare" | "RunFilmVertical" | "RunFilmPreview"
  codec?: "h264" | "h265" | "vp8" | "vp9";
  concurrency?: number;
}

interface SwarmSummaryInput {
  swarmState?: {
    episodes?: unknown[];
    funnelGroups?: unknown[];
    outlierBeacons?: unknown[];
    exemplars?: unknown[];
    currentTime?: number;
    isLive?: boolean;
  };
  episodes?: unknown[];
  runId?: string;
  projectName?: string;
  startTime?: string;
  endTime?: string;
  runMeta?: {
    runId?: string;
    projectName?: string;
    startTime?: string;
    endTime?: string;
    totalEpisodes?: number;
    successCount?: number;
    failureCount?: number;
  };
}

async function render(options: RenderOptions) {
  const {
    inputFile,
    outputFile,
    compositionId = "RunFilm",
    codec = "h264",
    concurrency,
  } = options;

  console.log("\n========================================");
  console.log("    CYNTRA RUN FILM RENDERER");
  console.log("========================================\n");

  // Validate input file
  if (!fs.existsSync(inputFile)) {
    console.error(`Error: Input file not found: ${inputFile}`);
    process.exit(1);
  }

  console.log("1. Bundling Remotion project...");
  const bundleStart = Date.now();
  const bundleLocation = await bundle({
    entryPoint: path.join(__dirname, "src/index.tsx"),
    webpackOverride: (config) => config,
  });
  console.log(`   Bundle complete (${Date.now() - bundleStart}ms)`);

  console.log("\n2. Loading input data...");
  const inputRaw = fs.readFileSync(inputFile, "utf-8");
  const inputData: SwarmSummaryInput = JSON.parse(inputRaw);

  // Normalize input data to expected format
  const swarmState = inputData.swarmState || {
    episodes: inputData.episodes || [],
    funnelGroups: [],
    outlierBeacons: [],
    exemplars: [],
    currentTime: 0,
    isLive: false,
  };

  const runMeta = inputData.runMeta || {
    runId: inputData.runId || "unknown-run",
    projectName: inputData.projectName || "Cyntra Run",
    startTime: inputData.startTime || new Date().toISOString(),
    endTime: inputData.endTime || new Date().toISOString(),
    totalEpisodes: swarmState.episodes?.length || 0,
    successCount: 0,
    failureCount: 0,
  };

  // Build props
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

  console.log(`   Run ID: ${runMeta.runId}`);
  console.log(`   Project: ${runMeta.projectName}`);
  console.log(`   Episodes: ${swarmState.episodes?.length || 0}`);
  console.log(`   Funnels: ${swarmState.funnelGroups?.length || 0}`);
  console.log(`   Outliers: ${swarmState.outlierBeacons?.length || 0}`);

  console.log("\n3. Selecting composition...");
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: compositionId,
    inputProps,
  });
  console.log(
    `   Composition: ${compositionId} (${composition.width}x${composition.height})`
  );
  console.log(`   Duration: ${composition.durationInFrames} frames @ ${composition.fps}fps`);
  console.log(`   Codec: ${codec}`);

  console.log("\n4. Rendering video...");
  const renderStart = Date.now();

  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec,
    outputLocation: outputFile,
    inputProps,
    concurrency: concurrency,
    onProgress: ({ progress }) => {
      const percent = Math.round(progress * 100);
      const bar = "=".repeat(Math.floor(percent / 2)) + " ".repeat(50 - Math.floor(percent / 2));
      process.stdout.write(`\r   [${bar}] ${percent}%`);
    },
  });

  const renderDuration = Date.now() - renderStart;
  const fileStat = fs.statSync(outputFile);
  const fileSizeMB = (fileStat.size / (1024 * 1024)).toFixed(2);

  console.log("\n");
  console.log("========================================");
  console.log("    RENDER COMPLETE");
  console.log("========================================");
  console.log(`   Output: ${outputFile}`);
  console.log(`   Size: ${fileSizeMB} MB`);
  console.log(`   Duration: ${(renderDuration / 1000).toFixed(1)}s`);
  console.log("========================================\n");
}

// CLI entry point
const args = process.argv.slice(2);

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

Examples:
  tsx render.ts ./data/run-001.json ./output/run-001.mp4
  tsx render.ts ./data/run-001.json ./output/run-001.mp4 RunFilmSquare h264
  tsx render.ts ./data/run-001.json ./output/run-001.webm RunFilm vp9
`);
  process.exit(0);
}

if (args.length < 2) {
  console.error("Error: Missing required arguments");
  console.error("Usage: tsx render.ts <input.json> <output.mp4> [compositionId] [codec]");
  console.error("Run with --help for more information");
  process.exit(1);
}

render({
  inputFile: args[0],
  outputFile: args[1],
  compositionId: args[2] as RenderOptions["compositionId"],
  codec: args[3] as RenderOptions["codec"],
}).catch((err) => {
  console.error("\nRender failed:", err.message);
  if (err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});
