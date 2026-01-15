/**
 * CLI Argument Parser
 *
 * Parses command-line arguments into structured CLIArgs.
 * Uses Bun's built-in argument parsing capabilities.
 */

import { CLIArgs } from "../types"
import type { CLIArgs as CLIArgsType, Command } from "../types"

const COMMANDS = ["diff", "fix", "where", "session", "context", "help"] as const

/**
 * Parse command-line arguments into CLIArgs structure.
 */
export function parseArgs(args: string[] = Bun.argv.slice(2)): CLIArgsType {
  const result: CLIArgsType = {
    files: [],
    verbose: false,
    json: false,
    help: false,
    version: false,
  }

  let i = 0
  while (i < args.length) {
    const arg = args[i]

    // Check for flags
    if (arg === "--help" || arg === "-h") {
      result.help = true
      i++
      continue
    }

    if (arg === "--version" || arg === "-V") {
      result.version = true
      i++
      continue
    }

    if (arg === "--verbose" || arg === "-v") {
      result.verbose = true
      i++
      continue
    }

    if (arg === "--json") {
      result.json = true
      i++
      continue
    }

    if (arg === "--model" || arg === "-m") {
      result.model = args[++i]
      i++
      continue
    }

    if (arg === "--session" || arg === "-s") {
      result.session = args[++i]
      i++
      continue
    }

    // Check for command
    if (!result.command && COMMANDS.includes(arg as typeof COMMANDS[number])) {
      result.command = arg as Command
      i++
      continue
    }

    // Check for file arguments (starts with ./ or / or doesn't start with -)
    if (!arg.startsWith("-")) {
      if (!result.query) {
        result.query = arg
      } else {
        result.files.push(arg)
      }
    }

    i++
  }

  return CLIArgs.parse(result)
}

/**
 * Generate usage help text.
 */
export function getUsage(): string {
  return `
Usage: gg [command] [options] [query] [files...]

Commands:
  diff      Show what would change to fix an issue
  fix       Suggest shell commands to fix an issue (outputs, doesn't execute)
  where     Find code locations matching a query
  session   Manage sessions
  context   Manage context files
  help      Show this help message

Options:
  -h, --help      Show help
  -V, --version   Show version
  -v, --verbose   Verbose output
  --json          Output as JSON
  -m, --model     Model to use (default: llama3.2)
  -s, --session   Session ID to resume

Examples:
  gg "explain this function"           # Ask about code
  gg where "handleError"               # Find code locations
  gg fix "type error on line 42"       # Get suggested fixes
  gg diff src/main.ts                  # Show suggested changes

Note: Glia is read-only. It will suggest commands but never execute them.
`.trim()
}

/**
 * Get version string.
 */
export function getVersion(): string {
  return "glia v0.1.0"
}
