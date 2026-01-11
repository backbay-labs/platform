#!/usr/bin/env node
/**
 * Bundle Size Report Generator
 *
 * Generates a human-readable and CI-friendly report of bundle sizes.
 * Part of the UI Quality Gate system.
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";

// Limits for uncompressed bundle (React + Three.js + Tauri app)
// These are realistic for a feature-rich desktop app
const LIMITS = {
  js: 6 * 1024 * 1024, // 6 MB uncompressed
  css: 800 * 1024, // 800 KB uncompressed
  total: 7 * 1024 * 1024, // 7 MB total uncompressed
};

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getDistFiles() {
  const distPath = path.join(process.cwd(), "dist", "assets");

  if (!fs.existsSync(distPath)) {
    console.error("Error: dist/assets not found. Run `bun run build` first.");
    process.exit(1);
  }

  const files = fs.readdirSync(distPath);
  const sizes = {
    js: 0,
    css: 0,
    other: 0,
    files: [],
  };

  for (const file of files) {
    const filePath = path.join(distPath, file);
    const stat = fs.statSync(filePath);

    sizes.files.push({
      name: file,
      size: stat.size,
      type: file.endsWith(".js") ? "js" : file.endsWith(".css") ? "css" : "other",
    });

    if (file.endsWith(".js")) {
      sizes.js += stat.size;
    } else if (file.endsWith(".css")) {
      sizes.css += stat.size;
    } else {
      sizes.other += stat.size;
    }
  }

  sizes.total = sizes.js + sizes.css + sizes.other;
  return sizes;
}

function generateReport(sizes) {
  const lines = [
    "",
    "╔════════════════════════════════════════════════════════════════╗",
    "║                    BUNDLE SIZE REPORT                          ║",
    "╠════════════════════════════════════════════════════════════════╣",
  ];

  // Summary
  const jsStatus = sizes.js <= LIMITS.js ? "✅" : "❌";
  const cssStatus = sizes.css <= LIMITS.css ? "✅" : "❌";
  const totalStatus = sizes.total <= LIMITS.total ? "✅" : "❌";

  lines.push(
    `║  ${jsStatus} JavaScript:  ${formatBytes(sizes.js).padEnd(12)} / ${formatBytes(LIMITS.js).padEnd(10)} ║`
  );
  lines.push(
    `║  ${cssStatus} CSS:         ${formatBytes(sizes.css).padEnd(12)} / ${formatBytes(LIMITS.css).padEnd(10)} ║`
  );
  lines.push(
    `║  ${totalStatus} Total:       ${formatBytes(sizes.total).padEnd(12)} / ${formatBytes(LIMITS.total).padEnd(10)} ║`
  );

  lines.push("╠════════════════════════════════════════════════════════════════╣");
  lines.push("║  File Details:                                                 ║");

  // Sort files by size descending
  sizes.files.sort((a, b) => b.size - a.size);

  for (const file of sizes.files.slice(0, 10)) {
    const icon = file.type === "js" ? "📦" : file.type === "css" ? "🎨" : "📄";
    const name = file.name.length > 40 ? file.name.slice(0, 37) + "..." : file.name;
    lines.push(`║  ${icon} ${name.padEnd(42)} ${formatBytes(file.size).padStart(10)} ║`);
  }

  if (sizes.files.length > 10) {
    lines.push(`║     ... and ${sizes.files.length - 10} more files                                  ║`);
  }

  lines.push("╚════════════════════════════════════════════════════════════════╝");
  lines.push("");

  return lines.join("\n");
}

function generateJsonReport(sizes) {
  return {
    timestamp: new Date().toISOString(),
    limits: LIMITS,
    sizes: {
      js: sizes.js,
      css: sizes.css,
      other: sizes.other,
      total: sizes.total,
    },
    passed: {
      js: sizes.js <= LIMITS.js,
      css: sizes.css <= LIMITS.css,
      total: sizes.total <= LIMITS.total,
    },
    allPassed: sizes.js <= LIMITS.js && sizes.css <= LIMITS.css && sizes.total <= LIMITS.total,
    files: sizes.files,
  };
}

// Main
const sizes = getDistFiles();
const report = generateReport(sizes);
const jsonReport = generateJsonReport(sizes);

console.log(report);

// Write JSON report
fs.writeFileSync(
  path.join(process.cwd(), ".bundle-report.json"),
  JSON.stringify(jsonReport, null, 2)
);

// Exit with error if limits exceeded
if (!jsonReport.allPassed) {
  console.error("❌ Bundle size limits exceeded!");
  process.exit(1);
}

console.log("✅ All bundle size limits passed!");
