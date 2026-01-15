/**
 * Glob Tool
 *
 * Searches for files matching glob patterns using Bun's native Glob API.
 * This is a core capability of Glia - finding files in the codebase.
 */

import { Glob } from "bun"
import { assertCapability } from "../firewall"
import type { GlobResult } from "../types"

/**
 * Options for glob operations.
 */
export interface GlobOptions {
  /** Base directory to search from. Default: cwd */
  cwd?: string
  /** Maximum number of results. Default: 1000 */
  limit?: number
  /** Include dotfiles. Default: false */
  dot?: boolean
  /** Only return directories. Default: false */
  onlyDirectories?: boolean
  /** Only return files. Default: false */
  onlyFiles?: boolean
  /** Patterns to exclude (gitignore-style). Default: ["node_modules", ".git"] */
  ignore?: string[]
  /** Follow symlinks. Default: false */
  followSymlinks?: boolean
}

const DEFAULT_IGNORE = [
  "**/node_modules/**",
  "**/.git/**",
  "**/dist/**",
  "**/build/**",
  "**/.next/**",
  "**/.nuxt/**",
  "**/coverage/**",
  "**/__pycache__/**",
  "**/.pytest_cache/**",
  "**/venv/**",
  "**/.venv/**",
  "**/target/**", // Rust
  "**/vendor/**", // Go
]

const DEFAULT_LIMIT = 1000

/**
 * Search for files matching a glob pattern.
 *
 * @param pattern - Glob pattern (e.g., "**\/*.ts", "src/**\/*.{ts,tsx}")
 * @param options - Glob options
 * @returns GlobResult with matching file paths
 */
export async function glob(
  pattern: string,
  options: GlobOptions = {}
): Promise<GlobResult> {
  assertCapability("glob", `searching for: ${pattern}`)

  const cwd = options.cwd ?? process.cwd()
  const limit = options.limit ?? DEFAULT_LIMIT
  const ignore = options.ignore ?? DEFAULT_IGNORE

  const globber = new Glob(pattern)
  const matches: string[] = []
  let truncated = false

  // Scan for matching files
  for await (const file of globber.scan({
    cwd,
    dot: options.dot ?? false,
    onlyFiles: options.onlyFiles ?? true,
    followSymlinks: options.followSymlinks ?? false,
  })) {
    // Check if file matches any ignore pattern
    const shouldIgnore = ignore.some((ignorePattern) => {
      const ignoreGlob = new Glob(ignorePattern)
      return ignoreGlob.match(file)
    })

    if (shouldIgnore) {
      continue
    }

    matches.push(file)

    if (matches.length >= limit) {
      truncated = true
      break
    }
  }

  // Sort matches for consistent output
  matches.sort()

  return {
    pattern,
    matches,
    truncated,
  }
}

/**
 * Search with multiple patterns and combine results.
 *
 * @param patterns - Array of glob patterns
 * @param options - Glob options
 * @returns Combined GlobResult with deduplicated matches
 */
export async function multiGlob(
  patterns: string[],
  options: GlobOptions = {}
): Promise<GlobResult> {
  assertCapability("glob", `searching for ${patterns.length} patterns`)

  const limit = options.limit ?? DEFAULT_LIMIT
  const allMatches = new Set<string>()
  let truncated = false

  for (const pattern of patterns) {
    const result = await glob(pattern, {
      ...options,
      limit: limit - allMatches.size,
    })

    for (const match of result.matches) {
      allMatches.add(match)
      if (allMatches.size >= limit) {
        truncated = true
        break
      }
    }

    if (result.truncated || allMatches.size >= limit) {
      truncated = true
      break
    }
  }

  const matches = Array.from(allMatches).sort()

  return {
    pattern: patterns.join(", "),
    matches,
    truncated,
  }
}

/**
 * Common glob patterns for different file types.
 */
export const PATTERNS = {
  typescript: "**/*.{ts,tsx}",
  javascript: "**/*.{js,jsx,mjs,cjs}",
  python: "**/*.py",
  rust: "**/*.rs",
  go: "**/*.go",
  java: "**/*.java",
  csharp: "**/*.cs",
  ruby: "**/*.rb",
  php: "**/*.php",
  swift: "**/*.swift",
  kotlin: "**/*.kt",
  scala: "**/*.scala",
  markdown: "**/*.{md,mdx}",
  json: "**/*.{json,jsonc}",
  yaml: "**/*.{yaml,yml}",
  config: "**/*.{json,yaml,yml,toml,ini,env}",
  tests: "**/*.{test,spec}.{ts,tsx,js,jsx}",
  styles: "**/*.{css,scss,sass,less}",
} as const

/**
 * Find source files (common programming languages).
 */
export async function findSourceFiles(
  options: GlobOptions = {}
): Promise<GlobResult> {
  return multiGlob(
    [
      PATTERNS.typescript,
      PATTERNS.javascript,
      PATTERNS.python,
      PATTERNS.rust,
      PATTERNS.go,
    ],
    options
  )
}

/**
 * Find test files.
 */
export async function findTestFiles(
  options: GlobOptions = {}
): Promise<GlobResult> {
  return multiGlob(
    [
      "**/*.test.{ts,tsx,js,jsx}",
      "**/*.spec.{ts,tsx,js,jsx}",
      "**/test_*.py",
      "**/*_test.py",
      "**/*_test.go",
      "**/*_test.rs",
    ],
    options
  )
}

/**
 * Find configuration files.
 */
export async function findConfigFiles(
  options: GlobOptions = {}
): Promise<GlobResult> {
  return multiGlob(
    [
      "**/*.config.{ts,js,mjs,cjs}",
      "**/tsconfig*.json",
      "**/package.json",
      "**/Cargo.toml",
      "**/go.mod",
      "**/pyproject.toml",
      "**/.env*",
    ],
    options
  )
}
