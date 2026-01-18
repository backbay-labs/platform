/**
 * Glia Type Definitions
 *
 * Core types for the read-only assistant. Glia can ONLY:
 * - Read files
 * - Search with glob/grep
 * - Communicate with aegisnet (Unix socket)
 * - Output to stdout
 *
 * Glia CANNOT write, edit, execute bash, or make network requests.
 */

import { z } from "zod"

// ============================================================================
// CAPABILITIES
// ============================================================================

export const AllowedCapability = z.enum([
  "read",      // Read file contents
  "glob",      // Search files by pattern
  "grep",      // Search content by pattern
  "aegisnet",  // Local Unix socket to aegisnet
  "stdout",    // Output to terminal
])

export const DeniedCapability = z.enum([
  "write",        // Write/create files
  "edit",         // Edit existing files
  "bash",         // Execute shell commands
  "web_fetch",    // HTTP requests
  "tcp_connect",  // Arbitrary TCP connections
])

export const Capability = z.union([AllowedCapability, DeniedCapability])

// ============================================================================
// SESSION
// ============================================================================

export const SessionId = z.string().uuid()

export const SessionConfig = z.object({
  id: SessionId,
  projectRoot: z.string(),
  createdAt: z.number(),
  lastActiveAt: z.number(),
  model: z.string().default("llama3.2"),
  temperature: z.number().min(0).max(2).default(0.7),
  maxTokens: z.number().int().positive().default(4096),
})

export const SessionState = z.object({
  config: SessionConfig,
  conversationHistory: z.array(z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.string(),
    timestamp: z.number(),
  })),
  contextFiles: z.array(z.string()),
  lastQuery: z.string().optional(),
})

// ============================================================================
// CONTEXT
// ============================================================================

export const FileContext = z.object({
  path: z.string(),
  content: z.string(),
  language: z.string().optional(),
  lines: z.object({
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
  }).optional(),
})

export const SearchResult = z.object({
  file: z.string(),
  line: z.number().int().positive(),
  content: z.string(),
  matchStart: z.number().int().nonnegative(),
  matchEnd: z.number().int().positive(),
})

export const GlobResult = z.object({
  pattern: z.string(),
  matches: z.array(z.string()),
  truncated: z.boolean().default(false),
})

export const GrepResult = z.object({
  pattern: z.string(),
  results: z.array(SearchResult),
  totalMatches: z.number().int().nonnegative(),
  truncated: z.boolean().default(false),
})

// ============================================================================
// COMMANDS
// ============================================================================

export const Command = z.enum([
  "diff",     // Show what would change
  "fix",      // Suggest fixes (outputs bash commands, doesn't execute)
  "where",    // Find code locations
  "session",  // Session management
  "context",  // Context management
  "bridge",   // Manage neural bridges (daemon RPC)
  "daemon",   // Run/control the local daemon
  "market",   // Talk to the market (via daemon)
  "tui",      // Launch the interactive terminal UI
  "help",     // Show help
])

export const CommandInput = z.object({
  command: Command,
  args: z.array(z.string()).default([]),
  flags: z.record(z.string(), z.union([z.string(), z.boolean()])).default({}),
})

export const DiffOutput = z.object({
  summary: z.string(),
  suggestedCommands: z.array(z.string()),
  analysis: z.string(),
})

export const FixOutput = z.object({
  diagnosis: z.string(),
  suggestedCommands: z.array(z.string()),
  explanation: z.string(),
  confidence: z.number().min(0).max(1),
})

export const WhereOutput = z.object({
  query: z.string(),
  locations: z.array(z.object({
    file: z.string(),
    line: z.number().int().positive(),
    snippet: z.string(),
    relevance: z.number().min(0).max(1),
  })),
  summary: z.string(),
})

// ============================================================================
// MODEL INTERFACE
// ============================================================================

export const ModelRequest = z.object({
  prompt: z.string(),
  systemPrompt: z.string().optional(),
  context: z.array(FileContext).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().optional(),
  stopSequences: z.array(z.string()).optional(),
})

export const ModelResponse = z.object({
  content: z.string(),
  finishReason: z.enum(["stop", "length", "error"]),
  usage: z.object({
    promptTokens: z.number().int().nonnegative(),
    completionTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
  }).optional(),
  model: z.string(),
  latencyMs: z.number().nonnegative(),
})

// ============================================================================
// AEGISNET
// ============================================================================

export const AegisnetRequest = z.object({
  type: z.enum(["query", "validate", "sync"]),
  payload: z.record(z.string(), z.unknown()),
})

export const AegisnetResponse = z.object({
  success: z.boolean(),
  data: z.record(z.string(), z.unknown()).optional(),
  error: z.string().optional(),
})

// ============================================================================
// CLI
// ============================================================================

export const CLIArgs = z.object({
  command: Command.optional(),
  query: z.string().optional(),
  files: z.array(z.string()).default([]),
  verbose: z.boolean().default(false),
  json: z.boolean().default(false),
  model: z.string().optional(),
  session: SessionId.optional(),
  socket: z.string().optional(),
  background: z.boolean().default(false),
  help: z.boolean().default(false),
  version: z.boolean().default(false),
})

// ============================================================================
// OUTPUT FORMAT
// ============================================================================

export const OutputFormat = z.enum(["text", "json", "markdown"])

export const FormattedOutput = z.object({
  format: OutputFormat,
  content: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
})

// ============================================================================
// ERRORS
// ============================================================================

export const GliaErrorCode = z.enum([
  "CAPABILITY_DENIED",
  "SESSION_NOT_FOUND",
  "MODEL_ERROR",
  "AEGISNET_ERROR",
  "PARSE_ERROR",
  "FILE_NOT_FOUND",
  "INVALID_INPUT",
  "UNKNOWN",
])

export const GliaError = z.object({
  code: GliaErrorCode,
  message: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
  stack: z.string().optional(),
})

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type AllowedCapability = z.infer<typeof AllowedCapability>
export type DeniedCapability = z.infer<typeof DeniedCapability>
export type Capability = z.infer<typeof Capability>
export type SessionId = z.infer<typeof SessionId>
export type SessionConfig = z.infer<typeof SessionConfig>
export type SessionState = z.infer<typeof SessionState>
export type FileContext = z.infer<typeof FileContext>
export type SearchResult = z.infer<typeof SearchResult>
export type GlobResult = z.infer<typeof GlobResult>
export type GrepResult = z.infer<typeof GrepResult>
export type Command = z.infer<typeof Command>
export type CommandInput = z.infer<typeof CommandInput>
export type DiffOutput = z.infer<typeof DiffOutput>
export type FixOutput = z.infer<typeof FixOutput>
export type WhereOutput = z.infer<typeof WhereOutput>
export type ModelRequest = z.infer<typeof ModelRequest>
export type ModelResponse = z.infer<typeof ModelResponse>
export type AegisnetRequest = z.infer<typeof AegisnetRequest>
export type AegisnetResponse = z.infer<typeof AegisnetResponse>
export type CLIArgs = z.infer<typeof CLIArgs>
export type OutputFormat = z.infer<typeof OutputFormat>
export type FormattedOutput = z.infer<typeof FormattedOutput>
export type GliaErrorCode = z.infer<typeof GliaErrorCode>
export type GliaError = z.infer<typeof GliaError>
