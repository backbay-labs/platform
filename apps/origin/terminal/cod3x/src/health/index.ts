/**
 * Health - Integration healthcheck system for cod3x
 *
 * Provides lightweight, parallel healthchecks for:
 * - 3D Pipeline: Blender, Godot
 * - AI Toolchains: Claude, Codex, OpenCode
 * - Infrastructure: Git, Python, Bun
 * - MCP Server: cod3x's own MCP server status
 */

import { spawn } from "node:child_process"

// =============================================================================
// TYPES
// =============================================================================

export interface HealthStatus {
  id: string
  name: string
  category: "3d" | "ai" | "infra" | "mcp"
  available: boolean
  version?: string
  latency?: number
  error?: string
  checkedAt: number
}

export interface HealthCheckOptions {
  force?: boolean
  timeout?: number
}

export interface HealthSummary {
  "3d": HealthStatus[]
  ai: HealthStatus[]
  infra: HealthStatus[]
  mcp: HealthStatus[]
  checkedAt: number
}

// =============================================================================
// INTEGRATION DEFINITIONS
// =============================================================================

interface IntegrationDef {
  id: string
  name: string
  category: "3d" | "ai" | "infra" | "mcp"
  command: string
  args: string[]
  versionParser: (output: string) => string | undefined
}

const INTEGRATIONS: IntegrationDef[] = [
  // 3D Pipeline
  {
    id: "blender",
    name: "Blender",
    category: "3d",
    command: "blender",
    args: ["--version"],
    versionParser: (out) => out.match(/Blender\s+(\d+\.\d+(?:\.\d+)?)/)?.[1],
  },
  {
    id: "godot",
    name: "Godot",
    category: "3d",
    command: "godot",
    args: ["--version"],
    versionParser: (out) => out.match(/(\d+\.\d+(?:\.\d+)?)/)?.[1],
  },

  // AI Toolchains
  {
    id: "claude",
    name: "Claude",
    category: "ai",
    command: "claude",
    args: ["--version"],
    versionParser: (out) => out.match(/(\d+\.\d+(?:\.\d+)?)/)?.[1],
  },
  {
    id: "codex",
    name: "Codex",
    category: "ai",
    command: "codex",
    args: ["--version"],
    versionParser: (out) => out.match(/(\d+\.\d+(?:\.\d+)?)/)?.[1],
  },
  {
    id: "opencode",
    name: "OpenCode",
    category: "ai",
    command: "opencode",
    args: ["--version"],
    versionParser: (out) => out.match(/(\d+\.\d+(?:\.\d+)?)/)?.[1],
  },

  // Infrastructure
  {
    id: "git",
    name: "Git",
    category: "infra",
    command: "git",
    args: ["--version"],
    versionParser: (out) => out.match(/git version (\d+\.\d+(?:\.\d+)?)/)?.[1],
  },
  {
    id: "python",
    name: "Python",
    category: "infra",
    command: "python3",
    args: ["--version"],
    versionParser: (out) => out.match(/Python (\d+\.\d+(?:\.\d+)?)/)?.[1],
  },
  {
    id: "bun",
    name: "Bun",
    category: "infra",
    command: "bun",
    args: ["--version"],
    versionParser: (out) => out.match(/(\d+\.\d+(?:\.\d+)?)/)?.[1],
  },
]

// =============================================================================
// CACHE
// =============================================================================

const CACHE_TTL = 60_000 // 60 seconds
let healthCache: Map<string, HealthStatus> = new Map()
let lastFullCheck = 0

// MCP server state (set externally)
let mcpServerStatus: { running: boolean; port?: number } = { running: false }

// =============================================================================
// HEALTHCHECK FUNCTIONS
// =============================================================================

/**
 * Check a single integration
 */
async function checkIntegration(
  def: IntegrationDef,
  timeout: number
): Promise<HealthStatus> {
  const startTime = Date.now()

  return new Promise((resolve) => {
    const result: HealthStatus = {
      id: def.id,
      name: def.name,
      category: def.category,
      available: false,
      checkedAt: Date.now(),
    }

    try {
      const proc = spawn(def.command, def.args, {
        timeout,
        stdio: ["ignore", "pipe", "pipe"],
      })

      let stdout = ""
      let stderr = ""

      proc.stdout?.on("data", (data) => {
        stdout += data.toString()
      })

      proc.stderr?.on("data", (data) => {
        stderr += data.toString()
      })

      proc.on("error", (err) => {
        result.available = false
        result.error = err.code === "ENOENT" ? "not found" : err.message
        result.latency = Date.now() - startTime
        resolve(result)
      })

      proc.on("close", (code) => {
        result.latency = Date.now() - startTime

        if (code === 0 || stdout.length > 0) {
          const output = stdout || stderr
          const version = def.versionParser(output)
          result.available = true
          result.version = version
        } else {
          result.available = false
          result.error = `exit code ${code}`
        }

        resolve(result)
      })

      // Timeout fallback
      setTimeout(() => {
        proc.kill()
        result.available = false
        result.error = "timeout"
        result.latency = timeout
        resolve(result)
      }, timeout)
    } catch (err) {
      result.available = false
      result.error = err instanceof Error ? err.message : String(err)
      result.latency = Date.now() - startTime
      resolve(result)
    }
  })
}

/**
 * Health namespace - Integration healthchecks
 */
export namespace Health {
  /**
   * Check all integrations in parallel
   */
  export async function checkAll(
    options: HealthCheckOptions = {}
  ): Promise<HealthSummary> {
    const { force = false, timeout = 2000 } = options
    const now = Date.now()

    // Return cached if fresh and not forced
    if (!force && now - lastFullCheck < CACHE_TTL && healthCache.size > 0) {
      return getSummary()
    }

    // Check all integrations in parallel
    const checks = INTEGRATIONS.map((def) => checkIntegration(def, timeout))
    const results = await Promise.all(checks)

    // Update cache
    for (const result of results) {
      healthCache.set(result.id, result)
    }
    lastFullCheck = now

    return getSummary()
  }

  /**
   * Check a single integration
   */
  export async function check(
    id: string,
    options: HealthCheckOptions = {}
  ): Promise<HealthStatus | undefined> {
    const { force = false, timeout = 2000 } = options

    // Return cached if fresh and not forced
    const cached = healthCache.get(id)
    if (!force && cached && Date.now() - cached.checkedAt < CACHE_TTL) {
      return cached
    }

    // Find integration definition
    const def = INTEGRATIONS.find((i) => i.id === id)
    if (!def) {
      return undefined
    }

    // Check and cache
    const result = await checkIntegration(def, timeout)
    healthCache.set(id, result)
    return result
  }

  /**
   * Get cached health summary (no new checks)
   */
  export function getSummary(): HealthSummary {
    const summary: HealthSummary = {
      "3d": [],
      ai: [],
      infra: [],
      mcp: [],
      checkedAt: lastFullCheck,
    }

    // Group by category
    for (const status of healthCache.values()) {
      if (status.category === "3d") {
        summary["3d"].push(status)
      } else if (status.category === "ai") {
        summary.ai.push(status)
      } else if (status.category === "infra") {
        summary.infra.push(status)
      }
    }

    // Add MCP server status
    summary.mcp.push({
      id: "cod3x-mcp",
      name: "cod3x MCP",
      category: "mcp",
      available: mcpServerStatus.running,
      version: mcpServerStatus.port ? `:${mcpServerStatus.port}` : undefined,
      checkedAt: Date.now(),
    })

    // Sort each category by id for consistent order
    summary["3d"].sort((a, b) => a.id.localeCompare(b.id))
    summary.ai.sort((a, b) => a.id.localeCompare(b.id))
    summary.infra.sort((a, b) => a.id.localeCompare(b.id))

    return summary
  }

  /**
   * Get status for a single integration from cache
   */
  export function getStatus(id: string): HealthStatus | undefined {
    if (id === "cod3x-mcp") {
      return {
        id: "cod3x-mcp",
        name: "cod3x MCP",
        category: "mcp",
        available: mcpServerStatus.running,
        version: mcpServerStatus.port ? `:${mcpServerStatus.port}` : undefined,
        checkedAt: Date.now(),
      }
    }
    return healthCache.get(id)
  }

  /**
   * Set MCP server status (called by MCP module)
   */
  export function setMcpStatus(running: boolean, port?: number): void {
    mcpServerStatus = { running, port }
  }

  /**
   * Get MCP server status
   */
  export function getMcpStatus(): { running: boolean; port?: number } {
    return { ...mcpServerStatus }
  }

  /**
   * Clear the health cache
   */
  export function clearCache(): void {
    healthCache.clear()
    lastFullCheck = 0
  }

  /**
   * Get list of all integration IDs
   */
  export function getIntegrationIds(): string[] {
    return INTEGRATIONS.map((i) => i.id)
  }

  /**
   * Check if cache is stale
   */
  export function isCacheStale(): boolean {
    return Date.now() - lastFullCheck > CACHE_TTL
  }
}

export default Health
