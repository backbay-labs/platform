/**
 * Context Management
 *
 * Manages the context (files, conversation history) for Glia sessions.
 * Context is used to inform the model about the codebase being analyzed.
 */

import { readFile, glob } from "../tools"
import type { FileContext, SessionState } from "../types"

/**
 * Context manager for a Glia session.
 */
export class ContextManager {
  private files: Map<string, FileContext> = new Map()
  private projectRoot: string

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot
  }

  /**
   * Get the project root directory.
   */
  getProjectRoot(): string {
    return this.projectRoot
  }

  /**
   * Add a file to the context.
   * Reads the file content using the tools module.
   */
  async addFile(path: string): Promise<FileContext> {
    // Resolve path relative to project root if not absolute
    const fullPath = path.startsWith("/") ? path : `${this.projectRoot}/${path}`

    const context = await readFile(fullPath)
    this.files.set(path, context)
    return context
  }

  /**
   * Add multiple files matching a glob pattern.
   */
  async addGlob(pattern: string): Promise<FileContext[]> {
    const result = await glob(pattern, { cwd: this.projectRoot })
    const contexts: FileContext[] = []

    for (const match of result.matches) {
      try {
        const context = await this.addFile(match)
        contexts.push(context)
      } catch {
        // Skip files that can't be read
        continue
      }
    }

    return contexts
  }

  /**
   * Remove a file from the context.
   */
  removeFile(path: string): boolean {
    return this.files.delete(path)
  }

  /**
   * Get all files in context.
   */
  getFiles(): FileContext[] {
    return Array.from(this.files.values())
  }

  /**
   * Get context for a specific file.
   */
  getFile(path: string): FileContext | undefined {
    return this.files.get(path)
  }

  /**
   * Check if a file is in context.
   */
  hasFile(path: string): boolean {
    return this.files.has(path)
  }

  /**
   * Clear all context.
   */
  clear(): void {
    this.files.clear()
  }

  /**
   * Get the number of files in context.
   */
  size(): number {
    return this.files.size
  }

  /**
   * Get total token estimate for context.
   * Rough estimate: ~4 chars per token.
   */
  estimateTokens(): number {
    let total = 0
    for (const file of this.files.values()) {
      total += Math.ceil(file.content.length / 4)
    }
    return total
  }

  /**
   * Get a summary of the context.
   */
  getSummary(): { files: number; tokens: number; languages: string[] } {
    const languages = new Set<string>()
    for (const file of this.files.values()) {
      if (file.language) {
        languages.add(file.language)
      }
    }

    return {
      files: this.files.size,
      tokens: this.estimateTokens(),
      languages: Array.from(languages),
    }
  }
}

/**
 * Create a new context manager.
 */
export function createContext(projectRoot: string): ContextManager {
  return new ContextManager(projectRoot)
}

/**
 * Stub: Load context from session state.
 */
export async function loadContextFromSession(_state: SessionState): Promise<ContextManager> {
  // TODO: Implement session context loading
  const manager = new ContextManager(_state.config.projectRoot)
  return manager
}
