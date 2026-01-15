/**
 * Grep Tool
 *
 * Searches file contents using ripgrep (rg) for maximum speed.
 * Falls back to Bun-native search if rg is not available.
 *
 * Note: While Glia has "bash" denied, spawning rg directly is a specific
 * read-only tool invocation, not arbitrary shell execution.
 */

import { assertCapability } from "../firewall"
import type { GrepResult, SearchResult } from "../types"

/**
 * Options for grep operations.
 */
export interface GrepOptions {
  /** Base directory to search from. Default: cwd */
  cwd?: string
  /** Case insensitive search. Default: false */
  ignoreCase?: boolean
  /** Maximum number of results. Default: 100 */
  limit?: number
  /** Include hidden files. Default: false */
  hidden?: boolean
  /** File patterns to include (glob). */
  include?: string[]
  /** File patterns to exclude (glob). Default: common ignores */
  exclude?: string[]
  /** Context lines before match. Default: 0 */
  before?: number
  /** Context lines after match. Default: 0 */
  after?: number
  /** Treat pattern as literal string, not regex. Default: false */
  literal?: boolean
  /** Search for whole words only. Default: false */
  wordBoundary?: boolean
  /** Only show file paths, not matches. Default: false */
  filesOnly?: boolean
}

const DEFAULT_EXCLUDE = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  "__pycache__",
  "venv",
  ".venv",
  "target",
  "vendor",
]

const DEFAULT_LIMIT = 100

/**
 * Check if ripgrep is available.
 */
export async function isRipgrepAvailable(): Promise<boolean> {
  try {
    const proc = Bun.spawn(["rg", "--version"], {
      stdout: "pipe",
      stderr: "pipe",
    })
    await proc.exited
    return proc.exitCode === 0
  } catch {
    return false
  }
}

/**
 * Parse ripgrep JSON output into SearchResult.
 */
function parseRgJsonLine(line: string): SearchResult | null {
  try {
    const parsed = JSON.parse(line)
    if (parsed.type !== "match") {
      return null
    }

    const data = parsed.data
    const submatches = data.submatches?.[0]

    return {
      file: data.path?.text ?? "",
      line: data.line_number ?? 0,
      content: data.lines?.text?.trimEnd() ?? "",
      matchStart: submatches?.start ?? 0,
      matchEnd: submatches?.end ?? 0,
    }
  } catch {
    return null
  }
}

/**
 * Search file contents using ripgrep.
 *
 * @param pattern - Search pattern (regex or literal string)
 * @param options - Grep options
 * @returns GrepResult with matching lines
 */
export async function grep(
  pattern: string,
  options: GrepOptions = {}
): Promise<GrepResult> {
  assertCapability("grep", `searching for: ${pattern}`)

  const cwd = options.cwd ?? process.cwd()
  const limit = options.limit ?? DEFAULT_LIMIT
  const exclude = options.exclude ?? DEFAULT_EXCLUDE

  // Build rg command arguments
  const args: string[] = [
    "rg",
    "--json", // JSON output for structured parsing
    "--no-heading",
    "--line-number",
  ]

  if (options.ignoreCase) {
    args.push("-i")
  }

  if (options.hidden) {
    args.push("--hidden")
  }

  if (options.literal) {
    args.push("-F") // Fixed string, not regex
  }

  if (options.wordBoundary) {
    args.push("-w")
  }

  if (options.filesOnly) {
    args.push("-l")
  }

  if (options.before) {
    args.push("-B", String(options.before))
  }

  if (options.after) {
    args.push("-A", String(options.after))
  }

  // Add include patterns
  if (options.include?.length) {
    for (const inc of options.include) {
      args.push("-g", inc)
    }
  }

  // Add exclude patterns
  for (const exc of exclude) {
    args.push("-g", `!${exc}`)
  }

  // Limit results (rg uses -m for max count per file, we'll filter)
  args.push("-m", "50") // Max 50 per file to avoid overwhelming

  // Add pattern and path
  args.push("--", pattern, ".")

  // Run ripgrep
  const proc = Bun.spawn(args, {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  })

  const output = await new Response(proc.stdout).text()
  const exitCode = await proc.exited

  // Parse results
  const results: SearchResult[] = []
  let truncated = false

  if (exitCode === 0 || exitCode === 1) {
    // 0 = matches found, 1 = no matches
    const lines = output.trim().split("\n").filter(Boolean)

    for (const line of lines) {
      const result = parseRgJsonLine(line)
      if (result) {
        results.push(result)
        if (results.length >= limit) {
          truncated = true
          break
        }
      }
    }
  }

  return {
    pattern,
    results,
    totalMatches: results.length,
    truncated,
  }
}

/**
 * Search with fallback to Bun-native if rg unavailable.
 */
export async function grepWithFallback(
  pattern: string,
  options: GrepOptions = {}
): Promise<GrepResult> {
  if (await isRipgrepAvailable()) {
    return grep(pattern, options)
  }

  // Fallback to native search (slower but works without rg)
  return grepNative(pattern, options)
}

/**
 * Native grep implementation using Bun (fallback).
 * Slower than ripgrep but doesn't require external dependency.
 */
export async function grepNative(
  pattern: string,
  options: GrepOptions = {}
): Promise<GrepResult> {
  assertCapability("grep", `native search for: ${pattern}`)
  assertCapability("glob", "finding files to search")
  assertCapability("read", "reading files to search")

  const cwd = options.cwd ?? process.cwd()
  const limit = options.limit ?? DEFAULT_LIMIT
  const exclude = options.exclude ?? DEFAULT_EXCLUDE

  // Build regex
  const flags = options.ignoreCase ? "gi" : "g"
  let regex: RegExp
  try {
    if (options.literal) {
      // Escape special regex characters
      const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      regex = new RegExp(escaped, flags)
    } else {
      regex = new RegExp(pattern, flags)
    }
  } catch (e) {
    throw new Error(`Invalid regex pattern: ${pattern}`)
  }

  // Find files to search
  const { Glob } = await import("bun")

  const includePatterns = options.include ?? ["**/*"]
  const results: SearchResult[] = []
  let truncated = false

  for (const includePattern of includePatterns) {
    const globber = new Glob(includePattern)

    for await (const file of globber.scan({
      cwd,
      onlyFiles: true,
      dot: options.hidden ?? false,
    })) {
      // Check exclusions
      const shouldExclude = exclude.some((exc) =>
        file.includes(exc) || file.startsWith(exc)
      )
      if (shouldExclude) continue

      try {
        const filePath = `${cwd}/${file}`
        const content = await Bun.file(filePath).text()
        const lines = content.split("\n")

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i]
          const match = regex.exec(line)

          if (match) {
            results.push({
              file,
              line: i + 1,
              content: line,
              matchStart: match.index,
              matchEnd: match.index + match[0].length,
            })

            if (results.length >= limit) {
              truncated = true
              break
            }
          }

          // Reset regex state for global flag
          regex.lastIndex = 0
        }

        if (truncated) break
      } catch {
        // Skip files that can't be read (binary, permissions, etc.)
        continue
      }
    }

    if (truncated) break
  }

  return {
    pattern,
    results,
    totalMatches: results.length,
    truncated,
  }
}

/**
 * Search for a symbol/identifier across the codebase.
 */
export async function findSymbol(
  symbol: string,
  options: Omit<GrepOptions, "literal" | "wordBoundary"> = {}
): Promise<GrepResult> {
  return grep(symbol, {
    ...options,
    wordBoundary: true,
    literal: true,
  })
}

/**
 * Search for a function/method definition.
 */
export async function findDefinition(
  name: string,
  options: GrepOptions = {}
): Promise<GrepResult> {
  // Pattern matches common definition patterns across languages
  const patterns = [
    `function\\s+${name}\\s*[(<]`, // JS/TS function
    `const\\s+${name}\\s*=`, // JS/TS const
    `let\\s+${name}\\s*=`, // JS/TS let
    `def\\s+${name}\\s*\\(`, // Python
    `fn\\s+${name}\\s*[(<]`, // Rust
    `func\\s+${name}\\s*\\(`, // Go
    `class\\s+${name}`, // Class definition
    `interface\\s+${name}`, // TS interface
    `type\\s+${name}\\s*=`, // TS type alias
  ]

  // Combine patterns with OR
  const combinedPattern = patterns.join("|")

  return grep(combinedPattern, options)
}

/**
 * Search for imports/requires of a module.
 */
export async function findImports(
  moduleName: string,
  options: GrepOptions = {}
): Promise<GrepResult> {
  const patterns = [
    `import.*from\\s+['"\`].*${moduleName}`, // ES import
    `require\\s*\\(\\s*['"\`].*${moduleName}`, // CommonJS require
    `from\\s+${moduleName}\\s+import`, // Python import
    `use\\s+.*${moduleName}`, // Rust use
  ]

  const combinedPattern = patterns.join("|")

  return grep(combinedPattern, options)
}
