/**
 * CLI render script for NPC.TV Cinema compositions
 *
 * Usage:
 *   tsx render-cinema.ts --composition <id> --props '<json>' --output <path> [--format mp4|webm] [--concurrency N]
 *
 * Examples:
 *   tsx render-cinema.ts --composition NewsSegment --props '{"headline":"Agent builds feature","category":"breaking"}' --output /tmp/news.mp4
 *   tsx render-cinema.ts --composition ShowIntro --props '{"showName":"The NPC Report","palette":"neon"}' --output /tmp/intro.mp4 --format mp4 --concurrency 4
 *   tsx render-cinema.ts --composition DataReport --props '{"title":"Q4 Report","stats":[],"narrative":[]}' --output /tmp/report.webm --format webm
 */

import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import path from "path";
import fs from "fs";

const VALID_COMPOSITIONS = [
  "NewsSegment",
  "NewsSegmentVertical",
  "NewsSegmentSquare",
  "TutorialVideo",
  "ShowIntro",
  "ShowIntroVertical",
  "ProductSpotlight",
  "PodcastClip",
  "PodcastClipVertical",
  "DataReport",
] as const;

type CinemaCompositionId = (typeof VALID_COMPOSITIONS)[number];

interface RenderOptions {
  composition: CinemaCompositionId;
  props: Record<string, unknown>;
  output: string;
  format: "mp4" | "webm";
  concurrency?: number;
  frames?: number;
}

function parseArgs(argv: string[]): RenderOptions {
  const args = argv.slice(2);
  let composition: string | undefined;
  let propsJson: string | undefined;
  let output: string | undefined;
  let format: "mp4" | "webm" = "mp4";
  let concurrency: number | undefined;
  let frames: number | undefined;

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--composition":
        composition = args[++i];
        break;
      case "--props":
        propsJson = args[++i];
        break;
      case "--output":
        output = args[++i];
        break;
      case "--format":
        format = args[++i] as "mp4" | "webm";
        break;
      case "--concurrency":
        concurrency = parseInt(args[++i], 10);
        break;
      case "--frames":
        frames = parseInt(args[++i], 10);
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
    }
  }

  if (!composition || !output) {
    console.error("Error: --composition and --output are required");
    printHelp();
    process.exit(1);
  }

  if (!VALID_COMPOSITIONS.includes(composition as CinemaCompositionId)) {
    console.error(`Error: Unknown composition "${composition}"`);
    console.error(`Valid compositions: ${VALID_COMPOSITIONS.join(", ")}`);
    process.exit(1);
  }

  let props: Record<string, unknown> = {};
  if (propsJson) {
    try {
      props = JSON.parse(propsJson);
    } catch (err) {
      console.error(`Error: Invalid JSON in --props: ${(err as Error).message}`);
      process.exit(1);
    }
  }

  if (format !== "mp4" && format !== "webm") {
    console.error(`Error: --format must be "mp4" or "webm", got "${format}"`);
    process.exit(1);
  }

  return {
    composition: composition as CinemaCompositionId,
    props,
    output,
    format,
    concurrency,
    frames,
  };
}

function printHelp() {
  console.log(`
Usage: tsx render-cinema.ts --composition <id> --props '<json>' --output <path> [options]

Required:
  --composition   Composition ID (see list below)
  --output        Output video file path

Options:
  --props         JSON string of input props (default: {})
  --format        mp4 or webm (default: mp4)
  --concurrency   Number of parallel render threads

Compositions:
  ${VALID_COMPOSITIONS.join("\n  ")}

Examples:
  tsx render-cinema.ts --composition NewsSegment --props '{"headline":"Breaking news","category":"breaking"}' --output /tmp/news.mp4
  tsx render-cinema.ts --composition ShowIntro --props '{"showName":"My Show","palette":"neon"}' --output /tmp/intro.webm --format webm
`);
}

async function render(options: RenderOptions) {
  const { composition, props, output, format, concurrency, frames } = options;
  const codec = format === "mp4" ? ("h264" as const) : ("vp9" as const);

  console.log("\n========================================");
  console.log("    NPC.TV CINEMA RENDERER");
  console.log("========================================\n");

  console.log("1. Bundling Remotion project...");
  const bundleStart = Date.now();
  const bundleLocation = await bundle({
    entryPoint: path.join(__dirname, "src/index.tsx"),
    webpackOverride: (config) => config,
  });
  console.log(`   Bundle complete (${Date.now() - bundleStart}ms)`);

  console.log("\n2. Preparing composition...");
  console.log(`   Composition: ${composition}`);
  console.log(`   Props: ${JSON.stringify(props).slice(0, 200)}${JSON.stringify(props).length > 200 ? "..." : ""}`);
  console.log(`   Format: ${format} (codec: ${codec})`);

  console.log("\n3. Selecting composition...");
  const comp = await selectComposition({
    serveUrl: bundleLocation,
    id: composition,
    inputProps: props,
  });

  // Override duration if --frames was provided
  if (frames) {
    (comp as any).durationInFrames = frames;
    console.log(`   Duration override: ${frames} frames @ ${comp.fps}fps (${(frames / comp.fps).toFixed(1)}s)`);
  }

  console.log(`   Resolution: ${comp.width}x${comp.height}`);
  console.log(`   Duration: ${comp.durationInFrames} frames @ ${comp.fps}fps (${(comp.durationInFrames / comp.fps).toFixed(1)}s)`);

  // Ensure output directory exists
  const outputDir = path.dirname(output);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  console.log("\n4. Rendering video...");
  const renderStart = Date.now();

  await renderMedia({
    composition: comp,
    serveUrl: bundleLocation,
    codec,
    outputLocation: output,
    inputProps: props,
    concurrency,
    onProgress: ({ progress }) => {
      const percent = Math.round(progress * 100);
      const bar = "=".repeat(Math.floor(percent / 2)) + " ".repeat(50 - Math.floor(percent / 2));
      process.stdout.write(`\r   [${bar}] ${percent}%`);
    },
  });

  const renderDuration = Date.now() - renderStart;
  const fileStat = fs.statSync(output);
  const fileSizeMB = (fileStat.size / (1024 * 1024)).toFixed(2);

  console.log("\n");
  console.log("========================================");
  console.log("    RENDER COMPLETE");
  console.log("========================================");
  console.log(`   Output: ${output}`);
  console.log(`   Size: ${fileSizeMB} MB`);
  console.log(`   Duration: ${(renderDuration / 1000).toFixed(1)}s`);
  console.log("========================================\n");
}

const options = parseArgs(process.argv);
render(options).catch((err) => {
  console.error("\nRender failed:", err.message);
  if (err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});
