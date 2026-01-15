/**
 * Command Handlers
 *
 * Implements the Glia commands: diff, fix, where, session, context.
 * Each command is read-only and outputs suggestions for the user to act on.
 */

import { assertCapability } from "../firewall"
import { grepWithFallback, findSymbol } from "../tools"
import { checkOllamaHealth } from "../model"
import type {
  CommandInput,
  DiffOutput,
  FixOutput,
  WhereOutput,
  FileContext,
} from "../types"
import type { ContextManager } from "../context"
import type { ModelClient } from "../model"

/**
 * Command handler interface.
 */
export interface CommandHandler {
  execute(input: CommandInput): Promise<unknown>
}

// ============================================================================
// Prompts
// ============================================================================

const DIFF_SYSTEM_PROMPT = `You are Glia, a read-only code assistant analyzing code changes.

Your task is to analyze the user's request and the provided code context, then:
1. Summarize what changes would be needed
2. Provide the exact code changes in unified diff format
3. Suggest shell commands the user can run to apply the changes

IMPORTANT: You cannot modify files directly. Output suggested changes that the user will review and apply manually.

Format your response as follows:
1. Start with a brief summary (1-2 sentences)
2. Show the proposed changes in a code block with diff syntax
3. End with shell commands to apply the changes

Example format:
\`\`\`diff
--- a/path/to/file.ts
+++ b/path/to/file.ts
@@ -10,3 +10,5 @@
 existing line
-removed line
+added line
 existing line
\`\`\`

Shell commands:
\`\`\`shell
# Apply the patch (after saving the diff above to changes.patch)
patch -p1 < changes.patch
\`\`\``

const FIX_SYSTEM_PROMPT = `You are Glia, a read-only code assistant helping fix issues.

Your task is to diagnose the problem described by the user and suggest specific fixes.

IMPORTANT CONSTRAINTS:
- You CANNOT modify files directly
- You CANNOT execute commands
- You can ONLY suggest commands for the user to review and run

Your response must include:
1. A brief diagnosis of the issue
2. Step-by-step fix instructions
3. Exact shell commands to run (the user will review before executing)

Format commands like this:
\`\`\`shell
# Description of what this command does
command here
\`\`\`

Be specific and actionable. If you're unsure, say so and suggest diagnostic steps first.`

// ============================================================================
// Response Parsing
// ============================================================================

/**
 * Extract shell commands from model response.
 */
export function extractShellCommands(content: string): string[] {
  const commands: string[] = []
  const shellBlockRegex = /```(?:shell|bash|sh)\n([\s\S]*?)```/g

  let match
  while ((match = shellBlockRegex.exec(content)) !== null) {
    const block = match[1].trim()
    // Split by newlines but keep comments with their commands
    const lines = block.split("\n")
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed) {
        commands.push(trimmed)
      }
    }
  }

  return commands
}

/**
 * Extract a summary from the model response (first paragraph or sentence).
 */
export function extractSummary(content: string): string {
  // Remove code blocks for summary extraction
  const withoutCode = content.replace(/```[\s\S]*?```/g, "").trim()

  // Get first paragraph
  const paragraphs = withoutCode.split(/\n\n+/)
  const firstParagraph = paragraphs[0]?.trim() ?? ""

  // Limit length
  if (firstParagraph.length > 200) {
    return firstParagraph.slice(0, 200) + "..."
  }

  return firstParagraph
}

/**
 * Estimate confidence based on response characteristics.
 */
export function estimateConfidence(content: string, hasContext: boolean): number {
  let confidence = 0.5

  // Higher confidence if we have code context
  if (hasContext) {
    confidence += 0.2
  }

  // Higher confidence if response contains specific commands
  if (content.includes("```shell") || content.includes("```bash")) {
    confidence += 0.1
  }

  // Higher confidence if response contains diff
  if (content.includes("```diff")) {
    confidence += 0.1
  }

  // Lower confidence if response contains uncertainty markers
  const uncertaintyMarkers = ["might", "maybe", "not sure", "unclear", "could be", "possibly"]
  for (const marker of uncertaintyMarkers) {
    if (content.toLowerCase().includes(marker)) {
      confidence -= 0.1
      break
    }
  }

  return Math.max(0.1, Math.min(1.0, confidence))
}

// ============================================================================
// Commands
// ============================================================================

/**
 * Execute the 'diff' command.
 * Uses the model to analyze code and suggest changes.
 */
export async function executeDiff(
  query: string,
  context: FileContext[],
  model: ModelClient
): Promise<DiffOutput> {
  assertCapability("stdout", "diff command output")
  assertCapability("read", "reading files for diff analysis")

  // Check if Ollama is available
  const ollamaReady = await checkOllamaHealth(model.getConfig().baseUrl)

  if (!ollamaReady) {
    return {
      summary: `Cannot analyze: Ollama is not running`,
      suggestedCommands: [
        "# Start Ollama first:",
        "ollama serve",
        "",
        "# Or install Ollama from https://ollama.ai",
      ],
      analysis: `Ollama is required for the diff command. Please ensure Ollama is running at ${model.getConfig().baseUrl}`,
    }
  }

  // Build prompt with context
  const prompt = model.buildPrompt(
    `Analyze what changes would be needed to: ${query}`,
    context
  )

  try {
    const response = await model.generate({
      prompt,
      systemPrompt: DIFF_SYSTEM_PROMPT,
      temperature: 0.3, // Lower temperature for more precise diffs
    })

    const suggestedCommands = extractShellCommands(response.content)
    const summary = extractSummary(response.content)

    return {
      summary: summary || `Analysis for: ${query}`,
      suggestedCommands:
        suggestedCommands.length > 0
          ? suggestedCommands
          : ["# No specific commands suggested - review the analysis below"],
      analysis: response.content,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    return {
      summary: `Error analyzing: ${errorMessage}`,
      suggestedCommands: [
        "# Error occurred during analysis",
        "# Check that Ollama is running and the model is available:",
        `ollama list`,
        `ollama pull ${model.getConfig().model}`,
      ],
      analysis: `Failed to get model response: ${errorMessage}`,
    }
  }
}

/**
 * Execute the 'fix' command.
 * Uses the model to diagnose issues and suggest fixes.
 */
export async function executeFix(
  query: string,
  context: FileContext[],
  model: ModelClient
): Promise<FixOutput> {
  assertCapability("stdout", "fix command output")
  assertCapability("read", "reading files for fix analysis")

  // Check if Ollama is available
  const ollamaReady = await checkOllamaHealth(model.getConfig().baseUrl)

  if (!ollamaReady) {
    return {
      diagnosis: "Cannot diagnose: Ollama is not running",
      suggestedCommands: [
        "# Start Ollama first:",
        "ollama serve",
        "",
        "# Or install Ollama from https://ollama.ai",
      ],
      explanation: `Ollama is required for the fix command. Please ensure Ollama is running at ${model.getConfig().baseUrl}`,
      confidence: 0,
    }
  }

  // Build prompt with context
  const prompt = model.buildPrompt(
    `Help me fix this issue: ${query}`,
    context
  )

  try {
    const response = await model.generate({
      prompt,
      systemPrompt: FIX_SYSTEM_PROMPT,
      temperature: 0.4,
    })

    const suggestedCommands = extractShellCommands(response.content)
    const summary = extractSummary(response.content)
    const confidence = estimateConfidence(response.content, context.length > 0)

    return {
      diagnosis: summary || `Analyzing: ${query}`,
      suggestedCommands:
        suggestedCommands.length > 0
          ? suggestedCommands
          : ["# No specific commands suggested - review the explanation below"],
      explanation: response.content,
      confidence,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    return {
      diagnosis: `Error: ${errorMessage}`,
      suggestedCommands: [
        "# Error occurred during analysis",
        `ollama list`,
        `ollama pull ${model.getConfig().model}`,
      ],
      explanation: `Failed to get model response: ${errorMessage}`,
      confidence: 0,
    }
  }
}

/**
 * Execute the 'where' command.
 * Finds code locations matching a query using ripgrep.
 */
export async function executeWhere(
  query: string,
  projectRoot: string
): Promise<WhereOutput> {
  assertCapability("grep", "searching file contents")
  assertCapability("stdout", "where command output")

  // Try symbol search first (word boundaries), then fall back to general grep
  let grepResult = await findSymbol(query, { cwd: projectRoot, limit: 20 })

  // If no results with word boundaries, try general search
  if (grepResult.results.length === 0) {
    grepResult = await grepWithFallback(query, { cwd: projectRoot, limit: 20 })
  }

  // Convert grep results to WhereOutput locations
  const locations = await Promise.all(
    grepResult.results.map(async (result, index) => {
      // Calculate relevance based on position (earlier results are more relevant)
      const relevance = Math.max(0.5, 1 - index * 0.05)

      // Get a snippet with some context
      let snippet = result.content.trim()
      if (snippet.length > 100) {
        snippet = snippet.slice(0, 100) + "..."
      }

      return {
        file: result.file,
        line: result.line,
        snippet,
        relevance,
      }
    })
  )

  // Generate summary
  const summary =
    locations.length === 0
      ? `No matches found for "${query}"`
      : locations.length === 1
        ? `Found 1 match for "${query}"`
        : `Found ${locations.length} matches for "${query}"${grepResult.truncated ? " (results truncated)" : ""}`

  return {
    query,
    locations,
    summary,
  }
}

/**
 * Execute the 'session' command.
 * Manages Glia sessions.
 */
export async function executeSession(
  action: "list" | "show" | "new" | "resume" | "delete",
  sessionId?: string
): Promise<{ action: string; result: string }> {
  assertCapability("stdout", "session command output")

  // TODO: Implement session management
  return {
    action,
    result: `Session ${action} - stub implementation`,
  }
}

/**
 * Execute the 'context' command.
 * Manages context files.
 */
export async function executeContext(
  action: "add" | "remove" | "list" | "clear",
  contextManager: ContextManager,
  files?: string[]
): Promise<{ action: string; files: string[] }> {
  assertCapability("stdout", "context command output")

  switch (action) {
    case "add":
      if (files) {
        for (const file of files) {
          await contextManager.addFile(file)
        }
      }
      return { action, files: files ?? [] }

    case "remove":
      if (files) {
        for (const file of files) {
          contextManager.removeFile(file)
        }
      }
      return { action, files: files ?? [] }

    case "list":
      return {
        action,
        files: contextManager.getFiles().map((f) => f.path),
      }

    case "clear":
      contextManager.clear()
      return { action, files: [] }

    default:
      return { action: "unknown", files: [] }
  }
}

/**
 * Command dispatcher.
 */
export async function dispatch(
  input: CommandInput,
  contextManager: ContextManager,
  model: ModelClient
): Promise<unknown> {
  const context = contextManager.getFiles()

  switch (input.command) {
    case "diff":
      return executeDiff(input.args[0] ?? "", context, model)

    case "fix":
      return executeFix(input.args[0] ?? "", context, model)

    case "where":
      return executeWhere(input.args[0] ?? "", contextManager.getProjectRoot())

    case "session":
      return executeSession(
        (input.args[0] as "list" | "show" | "new" | "resume" | "delete") ?? "list",
        input.args[1]
      )

    case "context":
      return executeContext(
        (input.args[0] as "add" | "remove" | "list" | "clear") ?? "list",
        contextManager,
        input.args.slice(1)
      )

    case "help":
      return { command: "help", message: "Use --help flag for usage" }

    default:
      return { error: `Unknown command: ${input.command}` }
  }
}
