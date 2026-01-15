/**
 * Output Formatters
 *
 * Formats command output for display in various formats (text, JSON, markdown).
 */

import { assertCapability } from "../firewall"
import type {
  OutputFormat,
  FormattedOutput,
  DiffOutput,
  FixOutput,
  WhereOutput,
  GliaError,
} from "../types"

/**
 * Format output based on the requested format.
 */
export function format(
  data: unknown,
  outputFormat: OutputFormat
): FormattedOutput {
  assertCapability("stdout", "formatting output")

  switch (outputFormat) {
    case "json":
      return formatJson(data)
    case "markdown":
      return formatMarkdown(data)
    case "text":
    default:
      return formatText(data)
  }
}

/**
 * Format as JSON.
 */
function formatJson(data: unknown): FormattedOutput {
  return {
    format: "json",
    content: JSON.stringify(data, null, 2),
  }
}

/**
 * Format as plain text.
 */
function formatText(data: unknown): FormattedOutput {
  if (typeof data === "string") {
    return { format: "text", content: data }
  }

  if (isDiffOutput(data)) {
    return {
      format: "text",
      content: formatDiffText(data),
    }
  }

  if (isFixOutput(data)) {
    return {
      format: "text",
      content: formatFixText(data),
    }
  }

  if (isWhereOutput(data)) {
    return {
      format: "text",
      content: formatWhereText(data),
    }
  }

  if (isGliaError(data)) {
    return {
      format: "text",
      content: formatErrorText(data),
    }
  }

  // Default: stringify
  return {
    format: "text",
    content: typeof data === "object" ? JSON.stringify(data, null, 2) : String(data),
  }
}

/**
 * Format as markdown.
 */
function formatMarkdown(data: unknown): FormattedOutput {
  if (typeof data === "string") {
    return { format: "markdown", content: data }
  }

  if (isDiffOutput(data)) {
    return {
      format: "markdown",
      content: formatDiffMarkdown(data),
    }
  }

  if (isFixOutput(data)) {
    return {
      format: "markdown",
      content: formatFixMarkdown(data),
    }
  }

  if (isWhereOutput(data)) {
    return {
      format: "markdown",
      content: formatWhereMarkdown(data),
    }
  }

  // Default: JSON in code block
  return {
    format: "markdown",
    content: `\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``,
  }
}

// ============================================================================
// Type Guards
// ============================================================================

function isDiffOutput(data: unknown): data is DiffOutput {
  return (
    typeof data === "object" &&
    data !== null &&
    "summary" in data &&
    "suggestedCommands" in data &&
    "analysis" in data
  )
}

function isFixOutput(data: unknown): data is FixOutput {
  return (
    typeof data === "object" &&
    data !== null &&
    "diagnosis" in data &&
    "suggestedCommands" in data &&
    "explanation" in data &&
    "confidence" in data
  )
}

function isWhereOutput(data: unknown): data is WhereOutput {
  return (
    typeof data === "object" &&
    data !== null &&
    "query" in data &&
    "locations" in data &&
    "summary" in data
  )
}

function isGliaError(data: unknown): data is GliaError {
  return (
    typeof data === "object" &&
    data !== null &&
    "code" in data &&
    "message" in data
  )
}

// ============================================================================
// Format Helpers
// ============================================================================

function formatDiffText(data: DiffOutput): string {
  return `
${data.summary}

${data.analysis}

Suggested commands:
${data.suggestedCommands.map((cmd) => `  ${cmd}`).join("\n")}
`.trim()
}

function formatDiffMarkdown(data: DiffOutput): string {
  return `
## Summary

${data.summary}

## Analysis

${data.analysis}

## Suggested Commands

\`\`\`shell
${data.suggestedCommands.join("\n")}
\`\`\`
`.trim()
}

function formatFixText(data: FixOutput): string {
  return `
Diagnosis: ${data.diagnosis}

${data.explanation}

Confidence: ${(data.confidence * 100).toFixed(0)}%

Suggested fix:
${data.suggestedCommands.map((cmd) => `  ${cmd}`).join("\n")}
`.trim()
}

function formatFixMarkdown(data: FixOutput): string {
  return `
## Diagnosis

${data.diagnosis}

## Explanation

${data.explanation}

**Confidence:** ${(data.confidence * 100).toFixed(0)}%

## Suggested Fix

\`\`\`shell
${data.suggestedCommands.join("\n")}
\`\`\`
`.trim()
}

function formatWhereText(data: WhereOutput): string {
  if (data.locations.length === 0) {
    return `No results found for: ${data.query}\n\n${data.summary}`
  }

  const locations = data.locations
    .map((loc) => `  ${loc.file}:${loc.line} (${(loc.relevance * 100).toFixed(0)}%)\n    ${loc.snippet}`)
    .join("\n\n")

  return `
Results for: ${data.query}

${locations}

${data.summary}
`.trim()
}

function formatWhereMarkdown(data: WhereOutput): string {
  if (data.locations.length === 0) {
    return `
## No Results

No results found for: **${data.query}**

${data.summary}
`.trim()
  }

  const locations = data.locations
    .map(
      (loc) =>
        `### ${loc.file}:${loc.line}\n\nRelevance: ${(loc.relevance * 100).toFixed(0)}%\n\n\`\`\`\n${loc.snippet}\n\`\`\``
    )
    .join("\n\n")

  return `
## Results for: ${data.query}

${locations}

---

${data.summary}
`.trim()
}

function formatErrorText(data: GliaError): string {
  return `Error [${data.code}]: ${data.message}`
}

/**
 * Print formatted output to stdout.
 */
export function print(output: FormattedOutput): void {
  assertCapability("stdout", "printing output")
  console.log(output.content)
}

/**
 * Print error to stderr.
 */
export function printError(error: GliaError | Error): void {
  assertCapability("stdout", "printing error")

  if ("code" in error) {
    console.error(`Error [${error.code}]: ${error.message}`)
  } else {
    console.error(`Error: ${error.message}`)
  }
}
