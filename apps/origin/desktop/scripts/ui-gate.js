#!/usr/bin/env node
/**
 * UI Quality Gate CLI
 *
 * Unified quality gate for the desktop app that runs multiple critics
 * and produces a weighted score, similar to the fab gate system.
 *
 * Usage:
 *   node scripts/ui-gate.js [--json] [--fail-fast] [--skip=<critic>]
 *
 * Critics:
 *   - typecheck: TypeScript type checking
 *   - lint: ESLint with design token enforcement
 *   - unit: Unit tests with vitest
 *   - a11y: Accessibility tests (part of unit tests)
 *   - bundle: Bundle size limits
 *
 * Output:
 *   - Console report with pass/fail status
 *   - JSON report to .ui-gate-report.json
 *   - Exit code 0 if passed, 1 if failed
 */

import { execSync, spawn } from "child_process";
import { writeFileSync, existsSync, readFileSync } from "fs";
import { join } from "path";

// Gate configuration (similar to fab gates)
const GATE_CONFIG = {
  gate_id: "ui_quality_v001",
  version: "1.0.0",

  critics: {
    typecheck: {
      enabled: true,
      weight: 0.2,
      command: "bun run typecheck",
      description: "TypeScript type checking",
    },
    lint: {
      enabled: true,
      weight: 0.2,
      command: "bun run lint",
      description: "ESLint with design token enforcement",
    },
    unit: {
      enabled: true,
      weight: 0.35,
      command: "bun run test -- --run",
      description: "Unit tests (including a11y)",
    },
    bundle: {
      enabled: true,
      weight: 0.25,
      command: "bun run build && node scripts/bundle-report.js",
      description: "Bundle size limits",
    },
  },

  decision: {
    overall_pass_min: 0.8,
    subscore_floors: {
      typecheck: 1.0, // Must pass completely
      lint: 0.8, // Allow some warnings
      unit: 0.9, // Most tests must pass
      bundle: 1.0, // Must be under limits
    },
  },

  hard_fail_codes: [
    "TYPECHECK_ERROR",
    "LINT_ERROR",
    "TEST_FAILURE",
    "BUNDLE_EXCEEDED",
    "BUILD_FAILURE",
  ],
};

// ANSI colors
const colors = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(msg, color = "") {
  console.log(`${color}${msg}${colors.reset}`);
}

function logSection(title) {
  console.log();
  log(`${"═".repeat(60)}`, colors.cyan);
  log(`  ${title}`, colors.bold + colors.cyan);
  log(`${"═".repeat(60)}`, colors.cyan);
}

function runCommand(command, name) {
  const startTime = Date.now();

  try {
    execSync(command, {
      stdio: "pipe",
      encoding: "utf-8",
      cwd: process.cwd(),
    });

    return {
      passed: true,
      score: 1.0,
      duration: Date.now() - startTime,
      output: "",
      error: null,
    };
  } catch (error) {
    const output = error.stdout || "";
    const stderr = error.stderr || "";

    // Parse output to determine partial score
    let score = 0;

    if (name === "lint") {
      // Count warnings vs errors
      const errorMatch = stderr.match(/(\d+) error/);
      const warningMatch = stderr.match(/(\d+) warning/);
      const errors = errorMatch ? parseInt(errorMatch[1]) : 0;
      const warnings = warningMatch ? parseInt(warningMatch[1]) : 0;

      if (errors === 0 && warnings > 0) {
        // Only warnings, partial credit
        score = Math.max(0.5, 1 - warnings * 0.02);
      }
    } else if (name === "unit") {
      // Parse test results
      const passMatch = output.match(/(\d+) passed/);
      const failMatch = output.match(/(\d+) failed/);
      const passed = passMatch ? parseInt(passMatch[1]) : 0;
      const failed = failMatch ? parseInt(failMatch[1]) : 0;
      const total = passed + failed;

      if (total > 0) {
        score = passed / total;
      }
    }

    return {
      passed: false,
      score,
      duration: Date.now() - startTime,
      output: output + stderr,
      error: error.message,
    };
  }
}

async function runGate(options = {}) {
  const { json = false, failFast = false, skip = [] } = options;

  const results = {
    gate_id: GATE_CONFIG.gate_id,
    version: GATE_CONFIG.version,
    timestamp: new Date().toISOString(),
    critics: {},
    overall: {
      score: 0,
      passed: false,
      duration: 0,
    },
    hard_fails: [],
  };

  const startTime = Date.now();

  logSection("UI QUALITY GATE");
  log(`Gate: ${GATE_CONFIG.gate_id} v${GATE_CONFIG.version}`, colors.dim);
  log(`Threshold: ${GATE_CONFIG.decision.overall_pass_min * 100}%`, colors.dim);

  let totalWeight = 0;
  let weightedScore = 0;
  let allPassed = true;

  for (const [name, config] of Object.entries(GATE_CONFIG.critics)) {
    if (!config.enabled || skip.includes(name)) {
      log(`\n⏭️  Skipping ${name}`, colors.dim);
      continue;
    }

    log(`\n▶️  Running ${name}: ${config.description}`, colors.blue);

    const result = runCommand(config.command, name);
    results.critics[name] = {
      ...result,
      weight: config.weight,
      floor: GATE_CONFIG.decision.subscore_floors[name],
    };

    // Check subscore floor
    const floor = GATE_CONFIG.decision.subscore_floors[name];
    const meetsFloor = result.score >= floor;

    if (result.passed) {
      log(`   ✅ PASSED (${result.duration}ms)`, colors.green);
    } else if (meetsFloor) {
      log(
        `   ⚠️  PARTIAL ${(result.score * 100).toFixed(0)}% (floor: ${floor * 100}%)`,
        colors.yellow
      );
    } else {
      log(
        `   ❌ FAILED ${(result.score * 100).toFixed(0)}% (floor: ${floor * 100}%)`,
        colors.red
      );
      allPassed = false;

      if (name === "typecheck") results.hard_fails.push("TYPECHECK_ERROR");
      if (name === "bundle") results.hard_fails.push("BUNDLE_EXCEEDED");
      if (name === "unit" && result.score < 0.5) results.hard_fails.push("TEST_FAILURE");

      if (failFast) {
        log("\n⛔ Fail-fast enabled, stopping gate", colors.red);
        break;
      }
    }

    totalWeight += config.weight;
    weightedScore += result.score * config.weight;
  }

  // Calculate overall score
  results.overall.score = totalWeight > 0 ? weightedScore / totalWeight : 0;
  results.overall.passed =
    results.overall.score >= GATE_CONFIG.decision.overall_pass_min &&
    results.hard_fails.length === 0;
  results.overall.duration = Date.now() - startTime;

  // Output results
  logSection("GATE VERDICT");

  const scorePercent = (results.overall.score * 100).toFixed(1);
  const thresholdPercent = GATE_CONFIG.decision.overall_pass_min * 100;

  if (results.overall.passed) {
    log(`\n  ✅ PASSED`, colors.bold + colors.green);
    log(`  Score: ${scorePercent}% (threshold: ${thresholdPercent}%)`, colors.green);
  } else {
    log(`\n  ❌ FAILED`, colors.bold + colors.red);
    log(`  Score: ${scorePercent}% (threshold: ${thresholdPercent}%)`, colors.red);

    if (results.hard_fails.length > 0) {
      log(`\n  Hard failures: ${results.hard_fails.join(", ")}`, colors.red);
    }
  }

  log(`\n  Duration: ${(results.overall.duration / 1000).toFixed(1)}s`, colors.dim);

  // Critic breakdown
  log("\n  Critic Breakdown:", colors.dim);
  for (const [name, result] of Object.entries(results.critics)) {
    const icon = result.passed ? "✅" : result.score >= result.floor ? "⚠️" : "❌";
    const weight = (result.weight * 100).toFixed(0);
    const score = (result.score * 100).toFixed(0);
    log(`    ${icon} ${name}: ${score}% (weight: ${weight}%)`, colors.dim);
  }

  console.log();

  // Write JSON report
  const reportPath = join(process.cwd(), ".ui-gate-report.json");
  writeFileSync(reportPath, JSON.stringify(results, null, 2));
  log(`Report written to ${reportPath}`, colors.dim);

  if (json) {
    console.log(JSON.stringify(results, null, 2));
  }

  return results;
}

// Parse CLI arguments
const args = process.argv.slice(2);
const options = {
  json: args.includes("--json"),
  failFast: args.includes("--fail-fast"),
  skip: args
    .filter((a) => a.startsWith("--skip="))
    .map((a) => a.replace("--skip=", "").split(","))
    .flat(),
};

// Run the gate
runGate(options).then((results) => {
  process.exit(results.overall.passed ? 0 : 1);
});
