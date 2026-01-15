/**
 * Tools Module
 *
 * Core read-only tools for Glia:
 * - read: Read file contents
 * - glob: Search files by pattern
 * - grep: Search file contents (using ripgrep)
 */

// Read operations
export {
  readFile,
  readFiles,
  fileExists,
  getFileInfo,
  type ReadOptions,
} from "./read"

// Glob operations
export {
  glob,
  multiGlob,
  findSourceFiles,
  findTestFiles,
  findConfigFiles,
  PATTERNS,
  type GlobOptions,
} from "./glob"

// Grep operations
export {
  grep,
  grepWithFallback,
  grepNative,
  isRipgrepAvailable,
  findSymbol,
  findDefinition,
  findImports,
  type GrepOptions,
} from "./grep"
