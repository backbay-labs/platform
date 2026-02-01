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
import { CapabilityDeniedError } from "./firewall"
import { DEFAULT_GLIA_DAEMON_SOCKET, GliaDaemon, requestDaemon } from "./daemon"
import { launchTUI } from "./tui"
import type { CLIArgs, OutputFormat } from "./types"

/**
 * Main entry point.
 */
async function main(): Promise<void> {
  try {
    // Parse command-line arguments
    const args = parseArgs()
    const socketPath = args.socket ?? DEFAULT_GLIA_DAEMON_SOCKET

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

    // If no command specified, launch TUI
    if (!args.command && !args.query) {
      await launchTUI({ socketPath })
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
      // Interactive UI
      if (args.command === "tui") {
        await launchTUI({ socketPath })
        process.exit(0)
      }

      // Daemon commands
      if (args.command === "daemon") {
        const sub = (args.query ?? "run").toLowerCase()

        if (sub === "run") {
          const daemon = new GliaDaemon({ socketPath, version: "0.1.0" })
          await daemon.start()

          console.log(`Glia daemon listening on ${daemon.getSocketPath()} (pid ${process.pid})`)
          console.log("Press Ctrl+C to stop.")

          const shutdown = async () => {
            await daemon.stop()
            process.exit(0)
          }

          process.on("SIGINT", () => void shutdown())
          process.on("SIGTERM", () => void shutdown())

          // Keep process alive
          await new Promise(() => undefined)
        }

        if (sub === "status") {
          const resp = await requestDaemon("health", undefined, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "stop") {
          const resp = await requestDaemon("daemon.shutdown", undefined, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "start") {
          // Best-effort background start: spawn a detached daemon process.
          if (!args.background) {
            console.error("Use --background to start the daemon as a background service.")
            process.exit(1)
          }

          const bun = Bun.argv[0]
          const entry = Bun.argv[1]
          if (!bun || !entry) {
            console.error("Unable to determine Bun entrypoint for background start.")
            process.exit(1)
          }

          const proc = Bun.spawn([bun, entry, "daemon", "run", "--socket", socketPath], {
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore",
          })

          // Give it a moment to bind, then poll health.
          const start = Date.now()
          let last = await requestDaemon("health", undefined, { socketPath, timeoutMs: 350 })
          while (!last.ok && Date.now() - start < 2000) {
            await new Promise((r) => setTimeout(r, 150))
            last = await requestDaemon("health", undefined, { socketPath, timeoutMs: 350 })
          }

          const output = format(
            {
              ok: last.ok,
              pid: proc.pid,
              socketPath,
              health: last.ok ? last.result : undefined,
              error: last.ok ? undefined : last.error,
            },
            outputFormat
          )
          print(output)
          process.exit(last.ok ? 0 : 1)
        }

        console.error(`Unknown daemon subcommand: ${sub}`)
        process.exit(1)
      }

      // Bridge commands (daemon RPC)
      if (args.command === "bridge") {
        const sub = (args.query ?? "list").toLowerCase()
        const rest = args.files

        if (sub === "list") {
          const resp = await requestDaemon("bridge.list", undefined, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "add" || sub === "upsert") {
          const [name, kind, ...endpointParts] = rest
          const endpoint = endpointParts.join(" ")
          if (!name || !kind || !endpoint) {
            console.error("Usage: gg bridge add <name> <kind> <endpoint>")
            process.exit(1)
          }

          const resp = await requestDaemon("bridge.upsert", { name, kind, endpoint }, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "rm" || sub === "remove") {
          const [name] = rest
          if (!name) {
            console.error("Usage: gg bridge rm <name>")
            process.exit(1)
          }
          const resp = await requestDaemon("bridge.remove", { name }, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        console.error(`Unknown bridge subcommand: ${sub}`)
        process.exit(1)
      }

      // Market commands (daemon RPC)
      if (args.command === "market") {
        const sub = (args.query ?? "offers").toLowerCase()
        const rest = args.files

        if (sub === "offers") {
          const resp = await requestDaemon("market.offers.list", { bridge: "market" }, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "request" || sub === "task") {
          // Create a task request:
          // gg market request <offerId> <manifestHash> <policyHash> [escrowAmount] [deadlineSec]
          const offerId = rest[0]
          const manifestHash = rest[1]
          const policyHash = rest[2]

          const escrowAmount = rest[3] ? Number(rest[3]) : 0
          const deadlineSec = rest[4] ? Number(rest[4]) : 3600

          if (!offerId || !manifestHash || !policyHash) {
            console.error("Usage: gg market request <offerId> <manifestHash> <policyHash> [escrowAmount] [deadlineSec]")
            process.exit(1)
          }

          const deadlineTs = Math.floor(Date.now() / 1000) + (Number.isFinite(deadlineSec) ? deadlineSec : 3600)

          const resp = await requestDaemon(
            "market.tasks.create",
            { bridge: "market", offerId, manifestHash, policyHash, escrowAmount, deadlineTs },
            { socketPath }
          )
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "accept") {
          const taskId = rest[0]
          const receiptPath = rest[1]
          const bundlePath = rest[2]

          if (!taskId || !receiptPath) {
            console.error("Usage: gg market accept <taskId> <receiptPath> [bundlePath]")
            process.exit(1)
          }

          const resp = await requestDaemon(
            "market.task.accept",
            { bridge: "market", taskId, receiptPath, bundlePath },
            { socketPath }
          )
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "accepted") {
          const taskId = rest[0]
          const method = taskId ? "market.accepted.get" : "market.accepted.list"
          const resp = await requestDaemon(method, taskId ? { taskId } : undefined, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "get") {
          const taskId = rest[0]
          if (!taskId) {
            console.error("Usage: gg market get <taskId>")
            process.exit(1)
          }

          const resp = await requestDaemon("market.tasks.get", { bridge: "market", taskId }, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "watch") {
          const taskId = rest[0]
          if (!taskId) {
            console.error("Usage: gg market watch <taskId>")
            process.exit(1)
          }

          const resp = await requestDaemon("market.tasks.watch", { bridge: "market", taskId }, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "unwatch") {
          const taskId = rest[0]
          if (!taskId) {
            console.error("Usage: gg market unwatch <taskId>")
            process.exit(1)
          }

          const resp = await requestDaemon("market.tasks.unwatch", { taskId }, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        if (sub === "events") {
          const resp = await requestDaemon("events.list", undefined, { socketPath })
          const output = format(resp, outputFormat)
          print(output)
          process.exit(resp.ok ? 0 : 1)
        }

        console.error(`Unknown market subcommand: ${sub}`)
        process.exit(1)
      }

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
