#!/usr/bin/env node

/**
 * fab-ui-gate CLI
 *
 * Multi-signal UI quality gate for the Cyntra UI-Fab Loop.
 * Runs critics against rendered UI components and produces a verdict.
 *
 * Usage:
 *   bun run fab-ui-gate                          # Run with defaults
 *   bun run fab-ui-gate --config gate.yaml       # Use custom gate config
 *   bun run fab-ui-gate --manifest path/to/manifest.json
 *   bun run fab-ui-gate --output verdict.json    # Custom output path
 *   bun run fab-ui-gate --strict                 # Use strict gate config
 *   bun run fab-ui-gate --functional-only        # Only run functional critic
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { parse as parseYaml } from "yaml";

import {
  VerdictAggregator,
  DEFAULT_GATE_CONFIG,
  STRICT_GATE_CONFIG,
  CRITIC_NAMES,
} from "./critics/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "..");
const DEFAULT_MANIFEST = resolve(
  PROJECT_ROOT,
  ".cyntra/ui-renders/manifest.json"
);
const DEFAULT_OUTPUT = resolve(PROJECT_ROOT, ".cyntra/ui-renders/verdict.json");

function parseArgs(args) {
  const options = {
    config: null,
    manifest: DEFAULT_MANIFEST,
    output: DEFAULT_OUTPUT,
    strict: false,
    functionalOnly: false,
    verbose: false,
    json: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    switch (arg) {
      case "--config":
      case "-c":
        options.config = args[++i];
        break;
      case "--manifest":
      case "-m":
        options.manifest = args[++i];
        break;
      case "--output":
      case "-o":
        options.output = args[++i];
        break;
      case "--strict":
        options.strict = true;
        break;
      case "--functional-only":
        options.functionalOnly = true;
        break;
      case "--verbose":
      case "-v":
        options.verbose = true;
        break;
      case "--json":
        options.json = true;
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
    }
  }

  return options;
}

function printHelp() {
  console.log(`
fab-ui-gate - UI Quality Gate for Cyntra

Usage: bun run fab-ui-gate [options]

Options:
  -c, --config <path>    Path to gate config YAML/JSON
  -m, --manifest <path>  Path to render manifest (default: .cyntra/ui-renders/manifest.json)
  -o, --output <path>    Output path for verdict (default: .cyntra/ui-renders/verdict.json)
  --strict               Use strict gate configuration (higher thresholds)
  --functional-only      Only run functional critic (typecheck, lint, tests)
  -v, --verbose          Verbose output
  --json                 Output raw JSON to stdout
  -h, --help             Show this help

Examples:
  bun run fab-ui-gate
  bun run fab-ui-gate --strict
  bun run fab-ui-gate --functional-only
  bun run fab-ui-gate --config my-gate.yaml --output verdict.json
`);
}

function loadConfig(options) {
  // Custom config file
  if (options.config) {
    const configPath = resolve(options.config);
    if (!existsSync(configPath)) {
      console.error(`Config file not found: ${configPath}`);
      process.exit(1);
    }

    const content = readFileSync(configPath, "utf8");
    return configPath.endsWith(".yaml") || configPath.endsWith(".yml")
      ? parseYaml(content)
      : JSON.parse(content);
  }

  // Preset configs
  if (options.strict) {
    return STRICT_GATE_CONFIG;
  }

  if (options.functionalOnly) {
    return {
      name: "ui-fab-gate-functional",
      version: "1.0.0",
      passThreshold: 1.0,
      critics: [
        {
          name: CRITIC_NAMES.FUNCTIONAL,
          weight: 1.0,
          required: true,
          options: { runTests: true },
        },
      ],
    };
  }

  return DEFAULT_GATE_CONFIG;
}

function loadManifest(manifestPath) {
  if (!existsSync(manifestPath)) {
    console.error(`Manifest not found: ${manifestPath}`);
    console.error("Run 'bun run fab-ui-render' first to generate screenshots.");
    process.exit(1);
  }

  const content = readFileSync(manifestPath, "utf8");
  return JSON.parse(content);
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function printVerdict(verdict, verbose) {
  const passed = verdict.passed;
  const icon = passed ? "✓" : "✗";
  const status = passed ? "PASSED" : "FAILED";
  const color = passed ? "\x1b[32m" : "\x1b[31m";
  const reset = "\x1b[0m";

  console.log("");
  console.log(`${color}${icon} ${status}${reset} - ${verdict.gate} v${verdict.version}`);
  console.log(`  Score: ${(verdict.score * 100).toFixed(1)}% (threshold: ${(verdict.threshold * 100).toFixed(0)}%)`);
  console.log("");

  // Print critic summaries
  for (const critic of verdict.critics) {
    const criticIcon = critic.passed ? "✓" : "✗";
    const criticColor = critic.passed ? "\x1b[32m" : "\x1b[31m";
    console.log(
      `  ${criticColor}${criticIcon}${reset} ${critic.critic}: ${(critic.score * 100).toFixed(1)}% (weight: ${critic.weight})`
    );

    if (verbose && critic.checks.length > 0) {
      for (const check of critic.checks.slice(0, 5)) {
        const checkIcon = check.passed ? "  ✓" : "  ✗";
        console.log(`    ${checkIcon} ${check.name}: ${check.details || ""}`);
      }
      if (critic.checks.length > 5) {
        console.log(`    ... and ${critic.checks.length - 5} more checks`);
      }
    }
  }

  // Print blockers
  if (verdict.blockers.length > 0) {
    console.log("");
    console.log("  Blockers:");
    for (const blocker of verdict.blockers) {
      console.log(`    ✗ ${blocker}`);
    }
  }

  // Print suggestions
  if (verdict.suggestions.length > 0 && verbose) {
    console.log("");
    console.log("  Suggestions:");
    for (const suggestion of verdict.suggestions.slice(0, 10)) {
      console.log(`    → ${suggestion}`);
    }
    if (verdict.suggestions.length > 10) {
      console.log(`    ... and ${verdict.suggestions.length - 10} more`);
    }
  }

  console.log("");
}

async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  const startTime = Date.now();

  if (!options.json) {
    console.log("fab-ui-gate - UI Quality Gate");
    console.log("==============================");
  }

  // Load configuration
  const config = loadConfig(options);

  if (!options.json && options.verbose) {
    console.log(`Gate: ${config.name} v${config.version}`);
    console.log(`Threshold: ${(config.passThreshold * 100).toFixed(0)}%`);
    console.log(`Critics: ${config.critics.map((c) => c.name).join(", ")}`);
  }

  // Load manifest
  const manifest = loadManifest(resolve(options.manifest));

  if (!options.json) {
    console.log(`Manifest: ${manifest.captures?.length || 0} captures`);
  }

  // Build evaluation context
  const context = {
    manifest,
    outputDir: dirname(resolve(options.manifest)),
    projectRoot: PROJECT_ROOT,
  };

  // Run verdict aggregator
  if (!options.json) {
    console.log("");
    console.log("Running critics...");
  }

  const aggregator = new VerdictAggregator(config);
  const verdict = await aggregator.evaluate(context);

  // Add timing
  verdict.duration = Date.now() - startTime;

  // Write output
  writeFileSync(resolve(options.output), JSON.stringify(verdict, null, 2));

  if (!options.json) {
    console.log(`Verdict written to: ${options.output}`);
    printVerdict(verdict, options.verbose);
    console.log(`Completed in ${formatDuration(verdict.duration)}`);
  } else {
    console.log(JSON.stringify(verdict, null, 2));
  }

  // Exit with appropriate code
  process.exit(verdict.passed ? 0 : 1);
}

main().catch((error) => {
  console.error("Fatal error:", error.message);
  process.exit(1);
});
