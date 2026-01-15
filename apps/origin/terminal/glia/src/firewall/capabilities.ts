/**
 * Glia Firewall - Capability Enforcement
 *
 * This is the core of Glia's safety guarantee. Glia is a read-only assistant
 * that CANNOT modify files, execute commands, or make network requests.
 *
 * The security model is enforced at the capability level:
 * - ALLOWED capabilities are permitted
 * - DENIED capabilities throw CapabilityDeniedError
 *
 * This design ensures that even if the model attempts to perform a forbidden
 * action, the firewall will block it at the tool invocation layer.
 */

import type { AllowedCapability, DeniedCapability, Capability } from "../types"

// ============================================================================
// CAPABILITY DEFINITIONS
// ============================================================================

/**
 * Capabilities that Glia IS allowed to use.
 * These are read-only operations that cannot modify system state.
 */
export const ALLOWED_CAPABILITIES = [
  "read",      // Read file contents (no modification)
  "glob",      // Search files by pattern (directory listing)
  "grep",      // Search content by pattern (text search)
  "aegisnet",  // Local Unix socket communication (local IPC only)
  "stdout",    // Output to terminal (display only)
] as const satisfies readonly AllowedCapability[]

/**
 * Capabilities that Glia is DENIED from using.
 * These operations could modify system state or leak data.
 */
export const DENIED_CAPABILITIES = [
  "write",        // Create or overwrite files
  "edit",         // Modify existing files
  "bash",         // Execute arbitrary shell commands
  "web_fetch",    // HTTP/HTTPS requests to external servers
  "tcp_connect",  // Arbitrary TCP connections
] as const satisfies readonly DeniedCapability[]

// Type helpers
type AllowedCapabilityTuple = typeof ALLOWED_CAPABILITIES
type DeniedCapabilityTuple = typeof DENIED_CAPABILITIES

// ============================================================================
// ERRORS
// ============================================================================

/**
 * Error thrown when attempting to use a denied capability.
 * This is the primary enforcement mechanism for Glia's security model.
 */
export class CapabilityDeniedError extends Error {
  public readonly code = "CAPABILITY_DENIED" as const
  public readonly capability: DeniedCapability

  constructor(capability: DeniedCapability, context?: string) {
    const message = context
      ? `Capability '${capability}' is denied: ${context}`
      : `Capability '${capability}' is denied. Glia is a read-only assistant.`
    super(message)
    this.name = "CapabilityDeniedError"
    this.capability = capability

    // Maintain proper stack trace in V8 environments
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, CapabilityDeniedError)
    }
  }

  /**
   * Get a user-friendly explanation of why this capability is denied.
   */
  getExplanation(): string {
    const explanations: Record<DeniedCapability, string> = {
      write: "Glia cannot create or modify files. Use 'gg fix' to get suggested commands you can run yourself.",
      edit: "Glia cannot edit files. Use 'gg diff' to see suggested changes, then apply them yourself.",
      bash: "Glia cannot execute shell commands. It will suggest commands for you to review and run.",
      web_fetch: "Glia cannot make HTTP requests. It operates entirely offline for security.",
      tcp_connect: "Glia cannot make network connections. It can only communicate via local Unix sockets.",
    }
    return explanations[this.capability]
  }
}

/**
 * Error thrown when an unknown capability is requested.
 */
export class UnknownCapabilityError extends Error {
  public readonly code = "UNKNOWN_CAPABILITY" as const
  public readonly capability: string

  constructor(capability: string) {
    super(`Unknown capability '${capability}'. Valid capabilities are: ${[...ALLOWED_CAPABILITIES, ...DENIED_CAPABILITIES].join(", ")}`)
    this.name = "UnknownCapabilityError"
    this.capability = capability

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, UnknownCapabilityError)
    }
  }
}

// ============================================================================
// CAPABILITY CHECKING
// ============================================================================

/**
 * Check if a capability is in the allowed list.
 */
export function isAllowed(capability: string): capability is AllowedCapability {
  return (ALLOWED_CAPABILITIES as readonly string[]).includes(capability)
}

/**
 * Check if a capability is in the denied list.
 */
export function isDenied(capability: string): capability is DeniedCapability {
  return (DENIED_CAPABILITIES as readonly string[]).includes(capability)
}

/**
 * Check if a capability is known (either allowed or denied).
 */
export function isKnownCapability(capability: string): capability is Capability {
  return isAllowed(capability) || isDenied(capability)
}

/**
 * Assert that a capability is allowed.
 *
 * This is the primary enforcement function. Call this before any operation
 * that requires a specific capability.
 *
 * @param capability - The capability to check
 * @param context - Optional context message for error reporting
 * @throws {CapabilityDeniedError} If the capability is denied
 * @throws {UnknownCapabilityError} If the capability is not recognized
 *
 * @example
 * ```typescript
 * // This succeeds
 * assertCapability("read")
 *
 * // This throws CapabilityDeniedError
 * assertCapability("write")
 *
 * // This throws UnknownCapabilityError
 * assertCapability("unknown")
 * ```
 */
export function assertCapability(capability: string, context?: string): asserts capability is AllowedCapability {
  if (isDenied(capability)) {
    throw new CapabilityDeniedError(capability as DeniedCapability, context)
  }

  if (!isAllowed(capability)) {
    throw new UnknownCapabilityError(capability)
  }

  // Capability is allowed - assertion passes
}

/**
 * Non-throwing version of assertCapability.
 * Returns a result object instead of throwing.
 */
export function checkCapability(capability: string): {
  allowed: boolean
  error?: CapabilityDeniedError | UnknownCapabilityError
} {
  if (isDenied(capability)) {
    return {
      allowed: false,
      error: new CapabilityDeniedError(capability as DeniedCapability),
    }
  }

  if (!isAllowed(capability)) {
    return {
      allowed: false,
      error: new UnknownCapabilityError(capability),
    }
  }

  return { allowed: true }
}

/**
 * Get all capabilities with their status.
 * Useful for debugging and displaying the security model.
 */
export function getCapabilityStatus(): Map<string, "allowed" | "denied"> {
  const status = new Map<string, "allowed" | "denied">()

  for (const cap of ALLOWED_CAPABILITIES) {
    status.set(cap, "allowed")
  }

  for (const cap of DENIED_CAPABILITIES) {
    status.set(cap, "denied")
  }

  return status
}

/**
 * Format the capability model for display.
 */
export function formatCapabilityModel(): string {
  const lines: string[] = [
    "Glia Capability Model",
    "=====================",
    "",
    "ALLOWED (read-only operations):",
    ...ALLOWED_CAPABILITIES.map((cap) => `  + ${cap}`),
    "",
    "DENIED (modification operations):",
    ...DENIED_CAPABILITIES.map((cap) => `  - ${cap}`),
    "",
    "Glia is a read-only assistant. It cannot modify files or execute commands.",
    "Use 'gg fix' or 'gg diff' to get suggested commands you can run yourself.",
  ]

  return lines.join("\n")
}
