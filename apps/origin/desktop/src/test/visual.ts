/**
 * Visual Regression Testing Utilities
 *
 * Provides helpers for capturing and comparing screenshots of components.
 * Part of the UI Quality Gate system.
 */

import { chromium, type Browser } from "playwright";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "fs";
import { join } from "path";
import { createHash } from "crypto";

const SNAPSHOTS_DIR = join(process.cwd(), "visual-snapshots");
const DIFFS_DIR = join(process.cwd(), "visual-diffs");

// Ensure directories exist
if (!existsSync(SNAPSHOTS_DIR)) mkdirSync(SNAPSHOTS_DIR, { recursive: true });
if (!existsSync(DIFFS_DIR)) mkdirSync(DIFFS_DIR, { recursive: true });

let browser: Browser | null = null;

/**
 * Get or create a shared browser instance
 */
export async function getBrowser(): Promise<Browser> {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
    });
  }
  return browser;
}

/**
 * Close the shared browser instance
 */
export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

/**
 * Capture a screenshot of a Storybook story
 */
export async function captureStory(
  storyId: string,
  options: {
    storybookUrl?: string;
    viewport?: { width: number; height: number };
    waitFor?: number;
  } = {}
): Promise<Buffer> {
  const {
    storybookUrl = "http://localhost:6006",
    viewport = { width: 1280, height: 720 },
    waitFor = 500,
  } = options;

  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    await page.setViewportSize(viewport);

    // Navigate to story iframe
    const url = `${storybookUrl}/iframe.html?id=${storyId}&viewMode=story`;
    await page.goto(url, { waitUntil: "networkidle" });

    // Wait for any animations to settle
    await page.waitForTimeout(waitFor);

    // Capture screenshot
    const screenshot = await page.screenshot({
      type: "png",
      fullPage: false,
    });

    return screenshot;
  } finally {
    await page.close();
  }
}

/**
 * Compare a screenshot against a baseline
 * Returns the percentage of pixels that differ
 */
export function compareScreenshots(
  actual: Buffer,
  expected: Buffer
): { match: boolean; diffPercentage: number; diffImage?: Buffer } {
  // Simple hash comparison for now
  // For production, use pixelmatch or similar
  const actualHash = createHash("md5").update(actual).digest("hex");
  const expectedHash = createHash("md5").update(expected).digest("hex");

  if (actualHash === expectedHash) {
    return { match: true, diffPercentage: 0 };
  }

  // For now, return a simple mismatch
  // TODO: Implement pixel-level diffing with pixelmatch
  return { match: false, diffPercentage: 100 };
}

/**
 * Save a baseline snapshot
 */
export function saveBaseline(name: string, screenshot: Buffer): void {
  const path = join(SNAPSHOTS_DIR, `${name}.png`);
  writeFileSync(path, screenshot);
}

/**
 * Load a baseline snapshot
 */
export function loadBaseline(name: string): Buffer | null {
  const path = join(SNAPSHOTS_DIR, `${name}.png`);
  if (!existsSync(path)) return null;
  return readFileSync(path);
}

/**
 * High-level visual test helper
 */
export async function visualTest(
  storyId: string,
  options: {
    name?: string;
    threshold?: number;
    update?: boolean;
  } = {}
): Promise<{ passed: boolean; message: string }> {
  const { name = storyId.replace(/--/g, "-"), threshold = 0.01, update = false } = options;

  const screenshot = await captureStory(storyId);
  const baseline = loadBaseline(name);

  if (!baseline || update) {
    saveBaseline(name, screenshot);
    return {
      passed: true,
      message: update ? `Updated baseline for ${name}` : `Created baseline for ${name}`,
    };
  }

  const { match, diffPercentage } = compareScreenshots(screenshot, baseline);

  if (match || diffPercentage <= threshold * 100) {
    return { passed: true, message: `Visual test passed for ${name}` };
  }

  // Save diff
  const diffPath = join(DIFFS_DIR, `${name}-diff.png`);
  writeFileSync(diffPath, screenshot);

  return {
    passed: false,
    message: `Visual regression detected for ${name}: ${diffPercentage.toFixed(2)}% difference. Diff saved to ${diffPath}`,
  };
}

/**
 * Batch visual test multiple stories
 */
export async function visualTestBatch(
  stories: string[],
  options: { threshold?: number; update?: boolean } = {}
): Promise<{ passed: boolean; results: Array<{ story: string; passed: boolean; message: string }> }> {
  const results = [];
  let allPassed = true;

  for (const story of stories) {
    const result = await visualTest(story, options);
    results.push({ story, ...result });
    if (!result.passed) allPassed = false;
  }

  await closeBrowser();

  return { passed: allPassed, results };
}
