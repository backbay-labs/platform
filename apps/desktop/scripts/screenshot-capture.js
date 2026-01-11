#!/usr/bin/env node
/**
 * Screenshot Capture Pipeline
 *
 * Captures screenshots of Storybook stories for aesthetic analysis.
 * Part of the UI Quality Gate system's LLM Aesthetic Critique.
 *
 * Usage:
 *   node scripts/screenshot-capture.js [--stories=<pattern>] [--output=<dir>]
 */

import { chromium } from "playwright";
import { mkdirSync, existsSync, writeFileSync, readdirSync } from "fs";
import { join, basename } from "path";
import { execSync } from "child_process";

const STORYBOOK_URL = process.env.STORYBOOK_URL || "http://localhost:6006";
const OUTPUT_DIR = process.env.OUTPUT_DIR || join(process.cwd(), "aesthetic-captures");
const VIEWPORT = { width: 1280, height: 720 };

// Ensure output directory exists
if (!existsSync(OUTPUT_DIR)) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
}

/**
 * Get list of stories from Storybook
 */
async function getStories(page) {
  // Navigate to Storybook and extract story list
  await page.goto(`${STORYBOOK_URL}/?path=/docs/`);
  await page.waitForTimeout(2000);

  // Get stories from the sidebar
  const stories = await page.evaluate(() => {
    const storyLinks = document.querySelectorAll('[data-item-id]');
    return Array.from(storyLinks)
      .map((link) => ({
        id: link.getAttribute('data-item-id'),
        name: link.textContent?.trim() || '',
      }))
      .filter((s) => s.id && !s.id.includes('--docs'));
  });

  return stories;
}

/**
 * Capture a single story screenshot
 */
async function captureStory(page, storyId, name) {
  const url = `${STORYBOOK_URL}/iframe.html?id=${storyId}&viewMode=story`;

  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(500); // Wait for animations

    const fileName = `${storyId.replace(/--/g, "-")}.png`;
    const filePath = join(OUTPUT_DIR, fileName);

    await page.screenshot({
      path: filePath,
      type: "png",
      fullPage: false,
    });

    return {
      storyId,
      name,
      path: filePath,
      success: true,
    };
  } catch (error) {
    return {
      storyId,
      name,
      path: null,
      success: false,
      error: error.message,
    };
  }
}

/**
 * Generate manifest of captured screenshots
 */
function generateManifest(captures) {
  const manifest = {
    timestamp: new Date().toISOString(),
    viewport: VIEWPORT,
    storybookUrl: STORYBOOK_URL,
    captures: captures.filter((c) => c.success),
    failures: captures.filter((c) => !c.success),
    stats: {
      total: captures.length,
      success: captures.filter((c) => c.success).length,
      failed: captures.filter((c) => !c.success).length,
    },
  };

  const manifestPath = join(OUTPUT_DIR, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return manifestPath;
}

/**
 * Main capture pipeline
 */
async function runCapture(options = {}) {
  const { pattern = null, maxStories = 50 } = options;

  console.log("🎯 Screenshot Capture Pipeline");
  console.log(`   Storybook: ${STORYBOOK_URL}`);
  console.log(`   Output: ${OUTPUT_DIR}`);
  console.log();

  // Check if Storybook is running
  try {
    execSync(`curl -s ${STORYBOOK_URL} > /dev/null`, { timeout: 5000 });
  } catch {
    console.error("❌ Storybook not running. Start with: bun run storybook");
    process.exit(1);
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize(VIEWPORT);

  console.log("📚 Fetching story list...");
  let stories = await getStories(page);

  if (pattern) {
    const regex = new RegExp(pattern, "i");
    stories = stories.filter((s) => regex.test(s.id) || regex.test(s.name));
  }

  stories = stories.slice(0, maxStories);
  console.log(`   Found ${stories.length} stories to capture\n`);

  const captures = [];

  for (let i = 0; i < stories.length; i++) {
    const story = stories[i];
    const progress = `[${i + 1}/${stories.length}]`;
    process.stdout.write(`${progress} Capturing ${story.id}...`);

    const result = await captureStory(page, story.id, story.name);
    captures.push(result);

    if (result.success) {
      console.log(" ✅");
    } else {
      console.log(` ❌ ${result.error}`);
    }
  }

  await browser.close();

  // Generate manifest
  const manifestPath = generateManifest(captures);
  console.log(`\n📋 Manifest: ${manifestPath}`);
  console.log(`   Captured: ${captures.filter((c) => c.success).length}/${captures.length}`);

  return captures;
}

// Parse CLI arguments
const args = process.argv.slice(2);
const options = {
  pattern: args.find((a) => a.startsWith("--stories="))?.replace("--stories=", ""),
  maxStories: parseInt(args.find((a) => a.startsWith("--max="))?.replace("--max=", "") || "50"),
};

if (args.includes("--output")) {
  const idx = args.indexOf("--output");
  if (args[idx + 1]) {
    process.env.OUTPUT_DIR = args[idx + 1];
  }
}

// Run capture
runCapture(options).catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
