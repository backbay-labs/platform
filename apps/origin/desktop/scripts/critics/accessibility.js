/**
 * Accessibility Critic
 *
 * Evaluates WCAG 2.1 AA compliance using axe-core:
 * - Color contrast ratios
 * - ARIA attributes and roles
 * - Keyboard navigation
 * - Focus management
 * - Screen reader compatibility
 */

import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import { BaseCritic } from "./base.js";
import { CRITIC_NAMES, DEFAULT_WEIGHTS } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "../..");
const MONOREPO_ROOT = resolve(__dirname, "../../../..");

// WCAG 2.1 AA severity mapping
const IMPACT_SCORES = {
  critical: 0.0,
  serious: 0.25,
  moderate: 0.5,
  minor: 0.75,
};

export class AccessibilityCritic extends BaseCritic {
  constructor(options = {}) {
    super(
      CRITIC_NAMES.ACCESSIBILITY,
      options.weight ?? DEFAULT_WEIGHTS[CRITIC_NAMES.ACCESSIBILITY],
      options
    );
  }

  async evaluate(context) {
    const { manifest, projectRoot } = context;
    const checks = [];
    const suggestions = [];
    const allViolations = [];

    // Run axe-core on each captured story
    const browser = await chromium.launch({ headless: true });

    try {
      const page = await browser.newPage();

      // Inject axe-core
      await page.addInitScript({
        path: this.getAxeCorePath(),
      });

      // Evaluate each unique story (not each viewport)
      const uniqueStories = this.getUniqueStories(manifest);

      for (const story of uniqueStories) {
        const storyUrl = this.buildStoryUrl(projectRoot, story.id);
        const result = await this.evaluateStory(page, storyUrl, story);
        checks.push(result.check);

        if (result.violations.length > 0) {
          allViolations.push(...result.violations);
          result.violations.forEach((v) => {
            suggestions.push(`${story.name}: ${v.help} (${v.impact})`);
          });
        }
      }
    } finally {
      await browser.close();
    }

    // Calculate overall score
    const passed = checks.filter((c) => c.passed).length;
    const total = checks.length;
    const passRate = total > 0 ? passed / total : 1.0;

    // Factor in violation severity
    const severityPenalty = this.calculateSeverityPenalty(allViolations);
    const finalScore = Math.max(0, passRate - severityPenalty);

    // Critical/serious violations fail the critic
    const hasCritical = allViolations.some(
      (v) => v.impact === "critical" || v.impact === "serious"
    );

    if (hasCritical) {
      return this.fail(checks, suggestions);
    }

    return finalScore >= 0.8
      ? this.pass(checks, suggestions)
      : this.fail(checks, suggestions);
  }

  async evaluateStory(page, url, story) {
    const violations = [];

    try {
      await page.goto(url, { waitUntil: "load", timeout: 30000 });
      // Wait for storybook root to be visible with content
      await page.waitForFunction(
        () => {
          const root = document.querySelector("#storybook-root");
          return root && root.children.length > 0;
        },
        { timeout: 15000 }
      );
      // Wait for any animations to settle
      await page.waitForTimeout(500);

      // Run axe-core analysis
      const results = await page.evaluate(async () => {
        if (typeof axe === "undefined") {
          return { violations: [], passes: [], incomplete: [] };
        }

        const config = {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
          rules: {
            // Disable rules that don't apply to component isolation
            "page-has-heading-one": { enabled: false },
            "landmark-one-main": { enabled: false },
            bypass: { enabled: false },
            region: { enabled: false },
          },
        };

        return await axe.run(document.body, config);
      });

      // Process violations
      for (const violation of results.violations) {
        violations.push({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          helpUrl: violation.helpUrl,
          nodes: violation.nodes.length,
        });
      }

      const passed = violations.length === 0;
      const score = passed ? 1.0 : this.calculateViolationScore(violations);

      return {
        check: this.check(
          `a11y:${story.id}`,
          passed,
          passed
            ? `${results.passes.length} checks passed`
            : `${violations.length} violation(s)`,
          score
        ),
        violations,
      };
    } catch (error) {
      return {
        check: this.check(
          `a11y:${story.id}`,
          false,
          `Evaluation failed: ${error.message}`,
          0.0
        ),
        violations: [],
      };
    }
  }

  calculateViolationScore(violations) {
    if (violations.length === 0) return 1.0;

    // Weight by impact severity
    let totalPenalty = 0;
    for (const v of violations) {
      const impactScore = IMPACT_SCORES[v.impact] ?? 0.5;
      totalPenalty += (1 - impactScore) * v.nodes;
    }

    // Normalize to 0-1 range
    const maxPenalty = violations.length * 3; // Assume max 3 nodes per violation avg
    return Math.max(0, 1 - totalPenalty / maxPenalty);
  }

  calculateSeverityPenalty(allViolations) {
    let penalty = 0;
    for (const v of allViolations) {
      if (v.impact === "critical") penalty += 0.15;
      else if (v.impact === "serious") penalty += 0.1;
      else if (v.impact === "moderate") penalty += 0.05;
      else penalty += 0.02;
    }
    return Math.min(penalty, 0.5); // Cap at 50% penalty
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
    // Storybook dev server or static build
    const baseUrl = this.options.storybookUrl || "http://localhost:6006";
    return `${baseUrl}/iframe.html?viewMode=story&id=${storyId}`;
  }

  getAxeCorePath() {
    if (this.options.axeCorePath) {
      return this.options.axeCorePath;
    }

    // Search in multiple locations (monorepo structure)
    const candidates = [
      resolve(PROJECT_ROOT, "node_modules/axe-core/axe.min.js"),
      resolve(MONOREPO_ROOT, "node_modules/axe-core/axe.min.js"),
      resolve(PROJECT_ROOT, "node_modules/@storybook/addon-a11y/node_modules/axe-core/axe.min.js"),
    ];

    for (const path of candidates) {
      if (existsSync(path)) {
        return path;
      }
    }

    throw new Error(
      `axe-core not found. Searched: ${candidates.join(", ")}`
    );
  }
}
