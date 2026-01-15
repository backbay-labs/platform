#!/usr/bin/env bun
/**
 * Glia - Read-Only Code Assistant
 *
 * A security-constrained assistant that can ONLY:
 * - Read files (read)
 * - Search files (glob, grep)
 * - Communicate with aegisnet (Unix socket)
 * - Output to stdout
 *
 * Glia CANNOT:
 * - Write or edit files
 * - Execute shell commands
 * - Make network requests
 *
 * When fixes are needed, Glia outputs suggested commands for the user to review and run.
 */

import { parseArgs, getUsage, getVersion } from "./parser"
import { createContext } from "./context"
import { createModelClient } from "./model"
import { dispatch } from "./commands"
import { format, print, printError } from "./format"
import { formatCapabilityModel, CapabilityDeniedError } from "./firewall"
import type { CLIArgs, OutputFormat } from "./types"

/**
 * Main entry point.
 */
async function main(): Promise<void> {
  try {
    // Parse command-line arguments
    const args = parseArgs()

    // Handle help flag
    if (args.help) {
      console.log(getUsage())
      process.exit(0)
    }

    // Handle version flag
    if (args.version) {
      console.log(getVersion())
      process.exit(0)
    }

    // Initialize components
    const projectRoot = process.cwd()
    const contextManager = createContext(projectRoot)
    const model = createModelClient({
      model: args.model ?? "llama3.2",
    })

    // Add any specified files to context
    for (const file of args.files) {
      await contextManager.addFile(file)
    }

    // Determine output format
    const outputFormat: OutputFormat = args.json ? "json" : "text"

    // If no command specified, show help or interactive mode
    if (!args.command && !args.query) {
      console.log(getUsage())
      console.log("\n" + formatCapabilityModel())
      process.exit(0)
    }

    // If just a query (no command), default to conversational mode
    if (!args.command && args.query) {
      // For now, treat as a 'where' query
      const result = await dispatch(
        {
          command: "where",
          args: [args.query],
          flags: {},
        },
        contextManager,
        model
      )
      const output = format(result, outputFormat)
      print(output)
      process.exit(0)
    }

    // Execute the specified command
    if (args.command) {
      const result = await dispatch(
        {
          command: args.command,
          args: args.query ? [args.query, ...args.files] : args.files,
          flags: {
            verbose: args.verbose,
          },
        },
        contextManager,
        model
      )

      const output = format(result, outputFormat)
      print(output)
      process.exit(0)
    }
  } catch (error) {
    // Handle capability denied errors specially
    if (error instanceof CapabilityDeniedError) {
      console.error(`\nSecurity: ${error.message}`)
      console.error(`\n${error.getExplanation()}`)
      process.exit(1)
    }

    // Handle other errors
    if (error instanceof Error) {
      printError(error)
      if (process.env.DEBUG) {
        console.error(error.stack)
      }
    } else {
      console.error("Unknown error:", error)
    }
    process.exit(1)
  }
}

// Run main
main()
