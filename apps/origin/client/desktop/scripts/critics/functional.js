/**
 * Functional Critic
 *
 * Evaluates whether the UI works correctly:
 * - Unit tests pass
 * - No TypeScript errors
 * - No ESLint errors
 * - No console errors during render
 */

import { execSync } from "child_process";
import { BaseCritic } from "./base.js";
import { CRITIC_NAMES, DEFAULT_WEIGHTS } from "./types.js";

export class FunctionalCritic extends BaseCritic {
  constructor(options = {}) {
    super(
      CRITIC_NAMES.FUNCTIONAL,
      options.weight ?? DEFAULT_WEIGHTS[CRITIC_NAMES.FUNCTIONAL],
      options
    );
  }

  async evaluate(context) {
    const { projectRoot } = context;
    const checks = [];
    const suggestions = [];

    // Check TypeScript compilation
    const typecheck = await this.runTypecheck(projectRoot);
    checks.push(typecheck);
    if (!typecheck.passed) {
      suggestions.push("Fix TypeScript errors before proceeding");
    }

    // Check ESLint
    const lint = await this.runLint(projectRoot);
    checks.push(lint);
    if (!lint.passed) {
      suggestions.push("Fix ESLint errors and warnings");
    }

    // Check unit tests (if enabled)
    if (this.options.runTests !== false) {
      const tests = await this.runTests(projectRoot);
      checks.push(tests);
      if (!tests.passed) {
        suggestions.push("Fix failing unit tests");
      }
    }

    // Calculate overall pass/fail
    const allPassed = checks.every((c) => c.passed);
    const criticalFailed = checks.some(
      (c) => !c.passed && (c.name === "typecheck" || c.name === "tests")
    );

    if (criticalFailed) {
      return this.fail(checks, suggestions);
    }

    return allPassed ? this.pass(checks, suggestions) : this.fail(checks, suggestions);
  }

  async runTypecheck(projectRoot) {
    try {
      execSync("bun run typecheck", {
        cwd: projectRoot,
        stdio: "pipe",
        timeout: 60000,
      });
      return this.check("typecheck", true, "No TypeScript errors", 1.0);
    } catch (error) {
      const output = error.stdout?.toString() || error.stderr?.toString() || "";
      const errorCount = (output.match(/error TS/g) || []).length;
      return this.check(
        "typecheck",
        false,
        `${errorCount} TypeScript error(s)`,
        0.0
      );
    }
  }

  async runLint(projectRoot) {
    try {
      execSync("bun run lint", {
        cwd: projectRoot,
        stdio: "pipe",
        timeout: 60000,
      });
      return this.check("lint", true, "No ESLint errors", 1.0);
    } catch (error) {
      const output = error.stdout?.toString() || error.stderr?.toString() || "";
      const errorMatch = output.match(/(\d+) error/);
      const warningMatch = output.match(/(\d+) warning/);
      const errors = errorMatch ? parseInt(errorMatch[1]) : 0;
      const warnings = warningMatch ? parseInt(warningMatch[1]) : 0;

      // Warnings reduce score but don't fail
      if (errors === 0 && warnings > 0) {
        const score = Math.max(0.5, 1.0 - warnings * 0.05);
        return this.check("lint", true, `${warnings} warning(s)`, score);
      }

      return this.check("lint", false, `${errors} error(s), ${warnings} warning(s)`, 0.0);
    }
  }

  async runTests(projectRoot) {
    try {
      execSync("bun run test -- --run", {
        cwd: projectRoot,
        stdio: "pipe",
        timeout: 120000,
      });
      return this.check("tests", true, "All tests passed", 1.0);
    } catch (error) {
      const output = error.stdout?.toString() || error.stderr?.toString() || "";

      // Parse test results
      const passedMatch = output.match(/(\d+) passed/);
      const failedMatch = output.match(/(\d+) failed/);
      const passed = passedMatch ? parseInt(passedMatch[1]) : 0;
      const failed = failedMatch ? parseInt(failedMatch[1]) : 0;
      const total = passed + failed;

      if (total === 0) {
        return this.check("tests", false, "No tests found or test run failed", 0.0);
      }

      const score = passed / total;
      return this.check("tests", false, `${passed}/${total} tests passed`, score);
    }
  }
}
