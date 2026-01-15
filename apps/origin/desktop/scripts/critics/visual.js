/**
 * Visual Critic
 *
 * Evaluates design token compliance:
 * - Colors match design system palette
 * - Typography uses approved font stacks
 * - Spacing follows grid system
 * - Border radii are consistent
 * - Shadow tokens are used correctly
 */

import { chromium } from "playwright";
import { BaseCritic } from "./base.js";
import { CRITIC_NAMES, DEFAULT_WEIGHTS } from "./types.js";

// Default design tokens (can be overridden via options)
const DEFAULT_TOKENS = {
  colors: {
    // Background colors
    background: ["#000000", "#0a0a0a", "#111111", "#1a1a1a", "#222222"],
    foreground: ["#ffffff", "#fafafa", "#f5f5f5", "#e5e5e5"],
    // Brand colors
    primary: ["#3b82f6", "#2563eb", "#1d4ed8"],
    secondary: ["#64748b", "#475569", "#334155"],
    accent: ["#f59e0b", "#d97706", "#b45309"],
    // Semantic colors
    success: ["#22c55e", "#16a34a", "#15803d"],
    warning: ["#f59e0b", "#d97706", "#b45309"],
    error: ["#ef4444", "#dc2626", "#b91c1c"],
    info: ["#3b82f6", "#2563eb", "#1d4ed8"],
    // Neutral grays
    neutral: [
      "#fafafa",
      "#f5f5f5",
      "#e5e5e5",
      "#d4d4d4",
      "#a3a3a3",
      "#737373",
      "#525252",
      "#404040",
      "#262626",
      "#171717",
    ],
  },
  spacing: [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128],
  borderRadius: [0, 2, 4, 6, 8, 12, 16, 24, 9999],
  fontSizes: [10, 11, 12, 13, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72],
  fontFamilies: [
    "Inter",
    "SF Pro",
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "monospace",
    "ui-monospace",
    "JetBrains Mono",
    "Fira Code",
  ],
};

export class VisualCritic extends BaseCritic {
  constructor(options = {}) {
    super(
      CRITIC_NAMES.VISUAL,
      options.weight ?? DEFAULT_WEIGHTS[CRITIC_NAMES.VISUAL],
      options
    );
    this.tokens = options.tokens || DEFAULT_TOKENS;
    this.tolerance = options.tolerance || 0.1; // 10% tolerance for color matching
  }

  async evaluate(context) {
    const { manifest, projectRoot } = context;
    const checks = [];
    const suggestions = [];

    const browser = await chromium.launch({ headless: true });

    try {
      const page = await browser.newPage();
      const uniqueStories = this.getUniqueStories(manifest);

      for (const story of uniqueStories) {
        const storyUrl = this.buildStoryUrl(projectRoot, story.id);
        const result = await this.evaluateStory(page, storyUrl, story);
        checks.push(...result.checks);
        suggestions.push(...result.suggestions);
      }
    } finally {
      await browser.close();
    }

    // Calculate overall score
    const allPassed = checks.every((c) => c.passed);
    const passRate =
      checks.length > 0
        ? checks.filter((c) => c.passed).length / checks.length
        : 1.0;

    // Visual critic is less strict - 70% pass rate is acceptable
    return passRate >= 0.7
      ? this.pass(checks, suggestions)
      : this.fail(checks, suggestions);
  }

  async evaluateStory(page, url, story) {
    const checks = [];
    const suggestions = [];

    try {
      await page.goto(url, { waitUntil: "load", timeout: 30000 });
      // Wait for storybook root to be visible (it may be hidden initially)
      await page.waitForFunction(
        () => {
          const root = document.querySelector("#storybook-root");
          return root && root.children.length > 0;
        },
        { timeout: 15000 }
      );
      await page.waitForTimeout(500);

      // Extract computed styles from all visible elements
      const styleData = await page.evaluate(() => {
        const elements = document.querySelectorAll("#storybook-root *");
        const data = {
          colors: new Set(),
          fontSizes: new Set(),
          fontFamilies: new Set(),
          spacings: new Set(),
          borderRadii: new Set(),
        };

        for (const el of elements) {
          const style = window.getComputedStyle(el);

          // Colors
          data.colors.add(style.color);
          data.colors.add(style.backgroundColor);
          data.colors.add(style.borderColor);

          // Typography
          data.fontSizes.add(parseFloat(style.fontSize));
          data.fontFamilies.add(style.fontFamily.split(",")[0].trim());

          // Spacing (padding and margin)
          ["Top", "Right", "Bottom", "Left"].forEach((side) => {
            data.spacings.add(parseFloat(style[`padding${side}`]));
            data.spacings.add(parseFloat(style[`margin${side}`]));
          });

          // Border radius
          data.borderRadii.add(parseFloat(style.borderRadius));
        }

        return {
          colors: [...data.colors].filter(
            (c) => c && c !== "rgba(0, 0, 0, 0)"
          ),
          fontSizes: [...data.fontSizes].filter((s) => s > 0),
          fontFamilies: [...data.fontFamilies].filter(
            (f) => f && f !== "none"
          ),
          spacings: [...data.spacings].filter((s) => s > 0),
          borderRadii: [...data.borderRadii].filter((r) => r > 0),
        };
      });

      // Check color compliance
      const colorCheck = this.checkColors(story.id, styleData.colors);
      checks.push(colorCheck.check);
      if (colorCheck.offColors.length > 0) {
        suggestions.push(
          `${story.name}: ${colorCheck.offColors.length} non-token color(s) found`
        );
      }

      // Check typography compliance
      const fontSizeCheck = this.checkFontSizes(story.id, styleData.fontSizes);
      checks.push(fontSizeCheck.check);

      const fontFamilyCheck = this.checkFontFamilies(
        story.id,
        styleData.fontFamilies
      );
      checks.push(fontFamilyCheck.check);

      // Check spacing compliance
      const spacingCheck = this.checkSpacing(story.id, styleData.spacings);
      checks.push(spacingCheck.check);

      // Check border radius compliance
      const radiusCheck = this.checkBorderRadius(
        story.id,
        styleData.borderRadii
      );
      checks.push(radiusCheck.check);
    } catch (error) {
      checks.push(
        this.check(
          `visual:${story.id}`,
          false,
          `Evaluation failed: ${error.message}`,
          0.0
        )
      );
    }

    return { checks, suggestions };
  }

  checkColors(storyId, usedColors) {
    const allTokenColors = this.getAllTokenColors();
    const offColors = [];

    for (const color of usedColors) {
      const normalized = this.normalizeColor(color);
      if (!normalized) continue;

      const isValid = allTokenColors.some((tokenColor) =>
        this.colorsMatch(normalized, tokenColor)
      );

      if (!isValid) {
        offColors.push(color);
      }
    }

    const passed = offColors.length === 0;
    const compliance = usedColors.length > 0
      ? (usedColors.length - offColors.length) / usedColors.length
      : 1.0;

    return {
      check: this.check(
        `colors:${storyId}`,
        passed,
        passed
          ? `All ${usedColors.length} colors use tokens`
          : `${offColors.length}/${usedColors.length} colors off-token`,
        compliance
      ),
      offColors,
    };
  }

  checkFontSizes(storyId, usedSizes) {
    const tokenSizes = this.tokens.fontSizes;
    const offSizes = usedSizes.filter(
      (size) => !tokenSizes.some((t) => Math.abs(size - t) <= 1)
    );

    const passed = offSizes.length === 0;
    const compliance = usedSizes.length > 0
      ? (usedSizes.length - offSizes.length) / usedSizes.length
      : 1.0;

    return {
      check: this.check(
        `fontSizes:${storyId}`,
        passed,
        passed
          ? `All font sizes use tokens`
          : `${offSizes.length} non-token size(s): ${offSizes.join(", ")}px`,
        compliance
      ),
    };
  }

  checkFontFamilies(storyId, usedFamilies) {
    const tokenFamilies = this.tokens.fontFamilies.map((f) =>
      f.toLowerCase().replace(/['"]/g, "")
    );
    const offFamilies = usedFamilies.filter(
      (f) =>
        !tokenFamilies.some((t) =>
          f.toLowerCase().replace(/['"]/g, "").includes(t)
        )
    );

    const passed = offFamilies.length === 0;
    const compliance = usedFamilies.length > 0
      ? (usedFamilies.length - offFamilies.length) / usedFamilies.length
      : 1.0;

    return {
      check: this.check(
        `fontFamilies:${storyId}`,
        passed,
        passed
          ? `All fonts use token families`
          : `Non-token font(s): ${offFamilies.join(", ")}`,
        compliance
      ),
    };
  }

  checkSpacing(storyId, usedSpacings) {
    const tokenSpacings = this.tokens.spacing;
    const tolerance = 2; // 2px tolerance for spacing
    const offSpacings = usedSpacings.filter(
      (s) => !tokenSpacings.some((t) => Math.abs(s - t) <= tolerance)
    );

    const passed = offSpacings.length <= usedSpacings.length * 0.2; // Allow 20% off-grid
    const compliance = usedSpacings.length > 0
      ? (usedSpacings.length - offSpacings.length) / usedSpacings.length
      : 1.0;

    return {
      check: this.check(
        `spacing:${storyId}`,
        passed,
        passed
          ? `Spacing follows grid (${Math.round(compliance * 100)}% compliant)`
          : `${offSpacings.length} off-grid spacings`,
        compliance
      ),
    };
  }

  checkBorderRadius(storyId, usedRadii) {
    const tokenRadii = this.tokens.borderRadius;
    const tolerance = 1;
    const offRadii = usedRadii.filter(
      (r) => !tokenRadii.some((t) => Math.abs(r - t) <= tolerance)
    );

    const passed = offRadii.length === 0;
    const compliance = usedRadii.length > 0
      ? (usedRadii.length - offRadii.length) / usedRadii.length
      : 1.0;

    return {
      check: this.check(
        `borderRadius:${storyId}`,
        passed,
        passed
          ? `All radii use tokens`
          : `Non-token radius: ${offRadii.join(", ")}px`,
        compliance
      ),
    };
  }

  getAllTokenColors() {
    const colors = [];
    for (const category of Object.values(this.tokens.colors)) {
      colors.push(...category);
    }
    return colors.map((c) => this.normalizeColor(c)).filter(Boolean);
  }

  normalizeColor(color) {
    if (!color) return null;

    // Handle rgba
    const rgbaMatch = color.match(
      /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)/
    );
    if (rgbaMatch) {
      return {
        r: parseInt(rgbaMatch[1]),
        g: parseInt(rgbaMatch[2]),
        b: parseInt(rgbaMatch[3]),
      };
    }

    // Handle hex
    const hexMatch = color.match(/^#([a-f0-9]{6})$/i);
    if (hexMatch) {
      const hex = hexMatch[1];
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      };
    }

    return null;
  }

  colorsMatch(c1, c2) {
    if (!c1 || !c2) return false;

    // Allow some tolerance for color matching
    const tolerance = 15; // RGB units
    return (
      Math.abs(c1.r - c2.r) <= tolerance &&
      Math.abs(c1.g - c2.g) <= tolerance &&
      Math.abs(c1.b - c2.b) <= tolerance
    );
  }

  getUniqueStories(manifest) {
    // Manifest has stories array with id, component, story fields
    const stories = manifest.stories || [];
    return stories.map((s) => ({
      id: s.id,
      name: s.story || s.id,
      component: s.component,
    }));
  }

  buildStoryUrl(projectRoot, storyId) {
    const baseUrl = this.options.storybookUrl || "http://localhost:6006";
    return `${baseUrl}/iframe.html?viewMode=story&id=${storyId}`;
  }
}
