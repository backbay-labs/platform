#!/usr/bin/env node
/**
 * fab-ui-render - UI Screenshot Capture Pipeline
 *
 * Captures screenshots of Storybook stories across multiple viewports
 * for the UI-Fab quality gate system.
 *
 * Usage:
 *   node scripts/fab-ui-render.js [options]
 *
 * Options:
 *   --stories=<pattern>   Glob pattern for stories (e.g., "Button/*")
 *   --viewports=<list>    Comma-separated viewports (mobile,tablet,desktop,ultrawide)
 *   --output=<dir>        Output directory (default: .cyntra/ui-renders)
 *   --storybook=<url>     Storybook URL (default: http://localhost:6006)
 *   --interactions        Capture hover/focus states
 *   --verbose             Verbose output
 *   --help                Show help
 *
 * Part of the Cyntra UI-Fab Loop system.
 * See: docs/specs/cyntra-ui-fab-loop.md
 */

import { chromium } from "playwright";
import { mkdirSync, existsSync, writeFileSync, readFileSync } from "fs";
import { join, dirname } from "path";
import { execSync } from "child_process";
import { createHash } from "crypto";

// =============================================================================
// Configuration
// =============================================================================

const VIEWPORT_PRESETS = {
  mobile: { width: 375, height: 667, deviceScaleFactor: 2, label: "Mobile" },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 2, label: "Tablet" },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, label: "Desktop" },
  ultrawide: { width: 2560, height: 1080, deviceScaleFactor: 1, label: "Ultrawide" },
};

const DEFAULT_VIEWPORTS = ["mobile", "desktop"];
const DEFAULT_OUTPUT = join(process.cwd(), ".cyntra/ui-renders");
const DEFAULT_STORYBOOK = "http://localhost:6006";

// Interaction states to capture (when --interactions is enabled)
const INTERACTION_STATES = ["default", "hover", "focus", "active"];

// =============================================================================
// Utilities
// =============================================================================

function hashFile(filePath) {
  const content = readFileSync(filePath);
  return createHash("sha256").update(content).digest("hex");
}

function parseArgs(argv) {
  const args = {
    stories: null,
    viewports: DEFAULT_VIEWPORTS,
    output: DEFAULT_OUTPUT,
    storybook: DEFAULT_STORYBOOK,
    interactions: false,
    verbose: false,
    help: false,
  };

  for (const arg of argv.slice(2)) {
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--interactions") {
      args.interactions = true;
    } else if (arg === "--verbose" || arg === "-v") {
      args.verbose = true;
    } else if (arg.startsWith("--stories=")) {
      args.stories = arg.replace("--stories=", "");
    } else if (arg.startsWith("--viewports=")) {
      args.viewports = arg.replace("--viewports=", "").split(",").filter(Boolean);
    } else if (arg.startsWith("--output=")) {
      args.output = arg.replace("--output=", "");
    } else if (arg.startsWith("--storybook=")) {
      args.storybook = arg.replace("--storybook=", "");
    }
  }

  return args;
}

function showHelp() {
  console.log(`
fab-ui-render - UI Screenshot Capture Pipeline

Usage:
  node scripts/fab-ui-render.js [options]

Options:
  --stories=<pattern>   Glob pattern for stories (e.g., "Button/*", "UI/*")
  --viewports=<list>    Comma-separated viewports: mobile,tablet,desktop,ultrawide
                        Default: mobile,desktop
  --output=<dir>        Output directory
                        Default: .cyntra/ui-renders
  --storybook=<url>     Storybook URL
                        Default: http://localhost:6006
  --interactions        Capture hover/focus states (slower)
  --verbose             Verbose output
  --help                Show this help

Examples:
  # Capture all stories at mobile and desktop
  node scripts/fab-ui-render.js

  # Capture only Button stories at all viewports
  node scripts/fab-ui-render.js --stories="Button" --viewports=mobile,tablet,desktop,ultrawide

  # Capture with interaction states
  node scripts/fab-ui-render.js --stories="Button" --interactions

Output Structure:
  .cyntra/ui-renders/
  ├── manifest.json
  └── components/
      └── Button/
          └── Primary/
              ├── desktop-default.png
              ├── mobile-default.png
              └── metadata.json
`);
}

function log(message, verbose = false) {
  if (!verbose || args.verbose) {
    console.log(message);
  }
}

// =============================================================================
// Storybook Integration
// =============================================================================

async function checkStorybookRunning(url) {
  try {
    execSync(`curl -s ${url} > /dev/null`, { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

async function getStories(page, storybookUrl) {
  // Use Storybook's index.json API to get stories
  const response = await page.goto(`${storybookUrl}/index.json`, {
    waitUntil: "networkidle",
  });

  if (!response || !response.ok()) {
    throw new Error("Failed to fetch Storybook index");
  }

  const text = await response.text();
  const index = JSON.parse(text);

  // Extract stories (not docs) from the index
  const stories = Object.values(index.entries || {})
    .filter((entry) => entry.type === "story")
    .map((entry) => {
      const id = entry.id;
      const parts = id.split("--");
      const componentPath = parts[0].replace(/-/g, "/");
      const storyName = parts[1] || "default";

      return {
        id,
        name: entry.name || storyName,
        component: componentPath,
        story: storyName,
        title: entry.title,
      };
    });

  return stories;
}

// =============================================================================
// Screenshot Capture
// =============================================================================

async function captureScreenshot(page, storyId, viewport, state, outputDir) {
  const viewportConfig = VIEWPORT_PRESETS[viewport];
  if (!viewportConfig) {
    throw new Error(`Unknown viewport: ${viewport}`);
  }

  // Set viewport
  await page.setViewportSize({
    width: viewportConfig.width,
    height: viewportConfig.height,
  });

  // Navigate to story iframe
  const url = `${args.storybook}/iframe.html?id=${storyId}&viewMode=story`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });

  // Wait for Storybook to render the story
  await page.waitForSelector("#storybook-root", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500); // Wait for animations and styles

  // Apply interaction state if needed
  if (state !== "default") {
    await applyInteractionState(page, state);
  }

  // Generate filename
  const fileName = `${viewport}-${state}.png`;
  const filePath = join(outputDir, fileName);

  // Capture
  await page.screenshot({
    path: filePath,
    type: "png",
    fullPage: false,
  });

  // Generate hash
  const hash = hashFile(filePath);

  return {
    viewport,
    state,
    path: filePath,
    fileName,
    hash: `sha256:${hash}`,
    dimensions: {
      width: viewportConfig.width,
      height: viewportConfig.height,
      scale: viewportConfig.deviceScaleFactor,
    },
  };
}

async function applyInteractionState(page, state) {
  // Find the main interactive element
  const interactiveSelector = "button, a, input, [role='button'], [tabindex='0']";

  switch (state) {
    case "hover":
      await page.hover(interactiveSelector).catch(() => {});
      await page.waitForTimeout(100);
      break;
    case "focus":
      await page.focus(interactiveSelector).catch(() => {});
      await page.waitForTimeout(100);
      break;
    case "active":
      await page.hover(interactiveSelector).catch(() => {});
      await page.mouse.down();
      await page.waitForTimeout(50);
      break;
  }
}

async function captureStory(page, story, viewports, captureInteractions, baseOutputDir) {
  const storyOutputDir = join(baseOutputDir, "components", story.component, story.story);

  // Ensure output directory exists
  if (!existsSync(storyOutputDir)) {
    mkdirSync(storyOutputDir, { recursive: true });
  }

  const captures = [];
  const errors = [];
  const states = captureInteractions ? INTERACTION_STATES : ["default"];

  for (const viewport of viewports) {
    for (const state of states) {
      try {
        const capture = await captureScreenshot(
          page,
          story.id,
          viewport,
          state,
          storyOutputDir
        );
        captures.push(capture);
      } catch (error) {
        errors.push({
          viewport,
          state,
          error: error.message,
        });
      }
    }
  }

  // Write story metadata
  const metadata = {
    storyId: story.id,
    component: story.component,
    story: story.story,
    name: story.name,
    captures,
    errors,
    capturedAt: new Date().toISOString(),
  };

  writeFileSync(
    join(storyOutputDir, "metadata.json"),
    JSON.stringify(metadata, null, 2)
  );

  return metadata;
}

// =============================================================================
// Manifest Generation
// =============================================================================

function generateManifest(allCaptures, config, duration) {
  const manifest = {
    $schema: "https://cyntra.dev/schemas/ui-render-manifest.json",
    version: "1.0.0",
    created: new Date().toISOString(),
    config: {
      mode: "storybook",
      storybookUrl: config.storybook,
      viewports: config.viewports,
      interactions: config.interactions,
      storyPattern: config.stories || "*",
    },
    stats: {
      totalStories: allCaptures.length,
      totalCaptures: allCaptures.reduce((sum, s) => sum + s.captures.length, 0),
      totalErrors: allCaptures.reduce((sum, s) => sum + s.errors.length, 0),
      durationMs: duration,
    },
    stories: allCaptures.map((s) => ({
      id: s.storyId,
      component: s.component,
      story: s.story,
      captures: s.captures.length,
      errors: s.errors.length,
    })),
    captures: allCaptures.flatMap((s) =>
      s.captures.map((c) => ({
        component: s.component,
        story: s.story,
        viewport: c.viewport,
        state: c.state,
        path: c.path,
        hash: c.hash,
        dimensions: c.dimensions,
      }))
    ),
    errors: allCaptures.flatMap((s) =>
      s.errors.map((e) => ({
        component: s.component,
        story: s.story,
        viewport: e.viewport,
        state: e.state,
        error: e.error,
      }))
    ),
  };

  return manifest;
}

// =============================================================================
// Main Pipeline
// =============================================================================

let args;

async function runCapture() {
  args = parseArgs(process.argv);

  if (args.help) {
    showHelp();
    process.exit(0);
  }

  const startTime = Date.now();

  console.log("");
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  fab-ui-render - UI Screenshot Capture                   ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log("");
  console.log(`  Storybook:   ${args.storybook}`);
  console.log(`  Output:      ${args.output}`);
  console.log(`  Viewports:   ${args.viewports.join(", ")}`);
  console.log(`  Pattern:     ${args.stories || "*"}`);
  console.log(`  Interactions: ${args.interactions ? "Yes" : "No"}`);
  console.log("");

  // Check Storybook
  const isRunning = await checkStorybookRunning(args.storybook);
  if (!isRunning) {
    console.error("❌ Storybook is not running!");
    console.error(`   Start with: bun run storybook`);
    console.error(`   Or specify URL with: --storybook=<url>`);
    process.exit(1);
  }
  console.log("✓ Storybook is running\n");

  // Ensure output directory exists
  if (!existsSync(args.output)) {
    mkdirSync(args.output, { recursive: true });
  }

  // Launch browser
  console.log("▶ Launching browser...");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    // Get stories
    console.log("▶ Fetching story list...");
    let stories = await getStories(page, args.storybook);

    // Filter by pattern
    if (args.stories) {
      const pattern = args.stories.toLowerCase();
      stories = stories.filter(
        (s) =>
          s.id.toLowerCase().includes(pattern) ||
          s.component.toLowerCase().includes(pattern) ||
          s.name.toLowerCase().includes(pattern)
      );
    }

    console.log(`  Found ${stories.length} stories\n`);

    if (stories.length === 0) {
      console.log("⚠ No stories found matching pattern");
      await browser.close();
      process.exit(0);
    }

    // Capture each story
    const allCaptures = [];
    const totalCaptures = stories.length * args.viewports.length * (args.interactions ? INTERACTION_STATES.length : 1);
    let captureCount = 0;

    for (let i = 0; i < stories.length; i++) {
      const story = stories[i];
      const prefix = `[${i + 1}/${stories.length}]`;

      process.stdout.write(`${prefix} ${story.component}/${story.story}...`);

      const result = await captureStory(
        page,
        story,
        args.viewports,
        args.interactions,
        args.output
      );

      allCaptures.push(result);
      captureCount += result.captures.length;

      if (result.errors.length > 0) {
        console.log(` ⚠ ${result.captures.length} ok, ${result.errors.length} failed`);
      } else {
        console.log(` ✓ ${result.captures.length} captures`);
      }
    }

    // Generate manifest
    const duration = Date.now() - startTime;
    const manifest = generateManifest(allCaptures, args, duration);
    const manifestPath = join(args.output, "manifest.json");
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    // Summary
    console.log("");
    console.log("════════════════════════════════════════════════════════════");
    console.log("  CAPTURE COMPLETE");
    console.log("════════════════════════════════════════════════════════════");
    console.log("");
    console.log(`  Stories:     ${allCaptures.length}`);
    console.log(`  Captures:    ${manifest.stats.totalCaptures}`);
    console.log(`  Errors:      ${manifest.stats.totalErrors}`);
    console.log(`  Duration:    ${(duration / 1000).toFixed(1)}s`);
    console.log("");
    console.log(`  Manifest:    ${manifestPath}`);
    console.log(`  Output:      ${args.output}`);
    console.log("");

    await browser.close();

    // Exit with error if there were failures
    if (manifest.stats.totalErrors > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error("\n❌ Fatal error:", error.message);
    if (args.verbose) {
      console.error(error.stack);
    }
    await browser.close();
    process.exit(1);
  }
}

// Run
runCapture();
