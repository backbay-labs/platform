/**
 * CLI Argument Parser
 *
 * Parses command-line arguments into structured CLIArgs.
 * Uses Bun's built-in argument parsing capabilities.
 */

import { CLIArgs } from "../types"
import type { CLIArgs as CLIArgsType, Command } from "../types"

const COMMANDS = ["diff", "fix", "where", "session", "context", "bridge", "daemon", "market", "tui", "help"] as const

/**
 * Parse command-line arguments into CLIArgs structure.
 */
export function parseArgs(args: string[] = Bun.argv.slice(2)): CLIArgsType {
  const result: CLIArgsType = {
    files: [],
    verbose: false,
    json: false,
    background: false,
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

    if (arg === "--socket") {
      result.socket = args[++i]
      i++
      continue
    }

    if (arg === "--background" || arg === "-b") {
      result.background = true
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
Usage: glia|gg [command] [options] [query] [args...]

Commands:
  diff      Show what would change to fix an issue
  fix       Suggest shell commands to fix an issue (outputs, doesn't execute)
  where     Find code locations matching a query
  session   Manage sessions
  context   Manage context files
  bridge    Manage neural bridges (via daemon)
  daemon    Run/control the local Glia daemon
  market    Talk to the market (offers/tasks)
  tui       Launch the Glia terminal UI
  help      Show this help message

Options:
  -h, --help      Show help
  -V, --version   Show version
  -v, --verbose   Verbose output
  --json          Output as JSON
  --socket        Unix socket path (daemon/TUI)
  -b, --background  Start daemon in background (daemon start)
  -m, --model     Model to use (default: llama3.2)
  -s, --session   Session ID to resume

Examples:
  gg                                # Launch Glia TUI
  gg tui                            # Launch Glia TUI
  gg daemon                         # Run daemon in foreground
  gg daemon start --background      # Start daemon in background
  gg daemon status                  # Check daemon health
  gg bridge list                    # List bridges
  gg bridge add local aegisnet /tmp/aegisnet.sock
  gg bridge add market market.http http://127.0.0.1:8080
  CYNTRA_API_KEY=... gg market offers
  gg market request <offerId> <manifestHash> <policyHash>
  gg market accept <taskId> ./receipt.json [./bundle.bin]
  gg "where is verify_receipt implemented?"  # Quick 'where' search

Note: Glia's code-assistant mode is read-only. It suggests diffs/commands but never applies them.
`.trim()
}

/**
 * Get version string.
 */
export function getVersion(): string {
  return "glia v0.1.0"
}
