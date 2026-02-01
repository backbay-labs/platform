/**
 * Read Tool
 *
 * Reads file contents using Bun's native file API.
 * This is a core capability of Glia - reading files for analysis.
 */

import { assertCapability } from "../firewall"
import type { FileContext } from "../types"

/**
 * Options for reading files.
 */
export interface ReadOptions {
  /** Start line (1-indexed). Default: 1 */
  startLine?: number
  /** End line (1-indexed, inclusive). Default: read entire file */
  endLine?: number
  /** Maximum file size in bytes to read. Default: 10MB */
  maxSize?: number
}

const DEFAULT_MAX_SIZE = 10 * 1024 * 1024 // 10MB

/**
 * Detect language from file extension.
 */
function detectLanguage(path: string): string | undefined {
  const ext = path.split(".").pop()?.toLowerCase()
  const languageMap: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    py: "python",
    rs: "rust",
    go: "go",
    rb: "ruby",
    java: "java",
    kt: "kotlin",
    scala: "scala",
    c: "c",
    cpp: "cpp",
    cc: "cpp",
    h: "c",
    hpp: "cpp",
    cs: "csharp",
    swift: "swift",
    m: "objective-c",
    mm: "objective-cpp",
    md: "markdown",
    mdx: "markdown",
    json: "json",
    jsonc: "json",
    yaml: "yaml",
    yml: "yaml",
    toml: "toml",
    xml: "xml",
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    sass: "sass",
    less: "less",
    sql: "sql",
    sh: "shell",
    bash: "shell",
    zsh: "shell",
    fish: "shell",
    ps1: "powershell",
    dockerfile: "dockerfile",
    makefile: "makefile",
    cmake: "cmake",
    gradle: "gradle",
    tf: "terraform",
    hcl: "hcl",
    proto: "protobuf",
    graphql: "graphql",
    gql: "graphql",
    vue: "vue",
    svelte: "svelte",
    astro: "astro",
  }
  return ext ? languageMap[ext] : undefined
}

/**
 * Read a file and return its contents as FileContext.
 *
 * @param path - Path to the file to read
 * @param options - Read options (line range, max size)
 * @returns FileContext with file contents
 * @throws Error if file doesn't exist or is too large
 */
export async function readFile(
  path: string,
  options: ReadOptions = {}
): Promise<FileContext> {
  assertCapability("read", `reading file: ${path}`)

  const file = Bun.file(path)

  // Check if file exists
  if (!(await file.exists())) {
    throw new Error(`File not found: ${path}`)
  }

  // Check file size
  const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE
  if (file.size > maxSize) {
    throw new Error(
      `File too large: ${path} (${(file.size / 1024 / 1024).toFixed(2)}MB > ${(maxSize / 1024 / 1024).toFixed(2)}MB limit)`
    )
  }

  // Read file content
  const fullContent = await file.text()

  // Handle line range if specified
  let content: string
  let lines: { start: number; end: number } | undefined

  if (options.startLine !== undefined || options.endLine !== undefined) {
    const allLines = fullContent.split("\n")
    const startLine = Math.max(1, options.startLine ?? 1)
    const endLine = Math.min(allLines.length, options.endLine ?? allLines.length)

    content = allLines.slice(startLine - 1, endLine).join("\n")
    lines = { start: startLine, end: endLine }
  } else {
    content = fullContent
  }

  return {
    path,
    content,
    language: detectLanguage(path),
    lines,
  }
}

/**
 * Read multiple files in parallel.
 *
 * @param paths - Array of file paths to read
 * @param options - Read options applied to all files
 * @returns Array of FileContext results (errors included as null entries)
 */
export async function readFiles(
  paths: string[],
  options: ReadOptions = {}
): Promise<Array<FileContext | { path: string; error: string }>> {
  assertCapability("read", `reading ${paths.length} files`)

  const results = await Promise.allSettled(
    paths.map((path) => readFile(path, options))
  )

  return results.map((result, index) => {
    if (result.status === "fulfilled") {
      return result.value
    } else {
      return {
        path: paths[index],
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      }
    }
  })
}

/**
 * Check if a file exists.
 */
export async function fileExists(path: string): Promise<boolean> {
  assertCapability("read", `checking if file exists: ${path}`)
  const file = Bun.file(path)
  return await file.exists()
}

/**
 * Get file metadata without reading content.
 */
export async function getFileInfo(path: string): Promise<{
  path: string
  size: number
  language: string | undefined
  exists: boolean
}> {
  assertCapability("read", `getting file info: ${path}`)

  const file = Bun.file(path)
  const exists = await file.exists()

  return {
    path,
    size: exists ? file.size : 0,
    language: detectLanguage(path),
    exists,
  }
}
