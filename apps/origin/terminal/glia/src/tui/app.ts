/**
 * Glia TUI
 *
 * A minimalist terminal UI for Glia's "Neural Bridge" model.
 * Runs as a client to the local Glia daemon (Unix socket).
 */

import { DEFAULT_GLIA_DAEMON_SOCKET, requestDaemon, type BridgeRecord, type DaemonHealth } from "../daemon"

// =============================================================================
// THEME (glial twilight)
// =============================================================================

const BG = "\x1b[48;2;12;12;16m"

const THEME = {
  accent: BG + "\x1b[38;5;45m", // cyan
  secondary: BG + "\x1b[38;5;178m", // gold
  tertiary: BG + "\x1b[38;5;97m", // violet
  success: BG + "\x1b[38;5;30m",
  warning: BG + "\x1b[38;5;166m",
  error: BG + "\x1b[38;5;160m",
  muted: BG + "\x1b[38;5;246m",
  dim: BG + "\x1b[38;5;240m",
  white: BG + "\x1b[38;5;188m",
  reset: "\x1b[0m" + BG,
  bold: "\x1b[1m",
  dimAttr: "\x1b[2m",
} as const

const ESC = {
  clearScreen: "\x1b[2J",
  moveTo: (row: number, col: number) => `\x1b[${row};${col}H`,
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
  altScreen: "\x1b[?1049h",
  mainScreen: "\x1b[?1049l",
  clearLine: "\x1b[2K",
} as const

const LOGO = [
  " ██████╗ ██╗     ██╗ █████╗ ",
  "██╔════╝ ██║     ██║██╔══██╗",
  "██║  ███╗██║     ██║███████║",
  "██║   ██║██║     ██║██╔══██║",
  "╚██████╔╝███████╗██║██║  ██║",
  " ╚═════╝ ╚══════╝╚═╝╚═╝  ╚═╝",
] as const

type View = "home" | "help"

interface AppState {
  view: View
  promptBuffer: string
  statusMessage: string
  socketPath: string
  daemon: {
    connected: boolean
    health: DaemonHealth | null
    bridges: BridgeRecord[]
    lastError: string | null
  }
  logs: string[]
}

export interface LaunchTUIOptions {
  socketPath?: string
}

export class GliaTUIApp {
  private state: AppState
  private width = 80
  private height = 24
  private refreshTimer: ReturnType<typeof setInterval> | null = null

  constructor(options: LaunchTUIOptions = {}) {
    this.state = {
      view: "home",
      promptBuffer: "",
      statusMessage: "",
      socketPath: options.socketPath ?? DEFAULT_GLIA_DAEMON_SOCKET,
      daemon: {
        connected: false,
        health: null,
        bridges: [],
        lastError: null,
      },
      logs: [
        `${this.formatDim("Glia: neural bridges for machine collaboration.")}`,
        `${this.formatDim("Type ") + this.formatAccent("help") + this.formatDim(" or press ") + this.formatAccent("?") + this.formatDim(" for commands.")}`,
      ],
    }
  }

  async run(): Promise<void> {
    this.enter()
    this.resize()
    this.installHandlers()
    await this.refreshDaemon()

    this.refreshTimer = setInterval(() => void this.refreshDaemon(), 900)
    this.render()
  }

  private enter(): void {
    process.stdout.write(ESC.altScreen + ESC.hideCursor + THEME.reset + ESC.clearScreen)
    if (process.stdin.isTTY) process.stdin.setRawMode(true)
    process.stdin.resume()
    process.stdin.setEncoding("utf8")
  }

  private exit(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer)
    this.refreshTimer = null

    process.stdin.removeAllListeners("data")
    process.stdout.removeAllListeners("resize")

    if (process.stdin.isTTY) process.stdin.setRawMode(false)
    process.stdin.pause()
    process.stdout.write(THEME.reset + ESC.showCursor + ESC.mainScreen)
  }

  private installHandlers(): void {
    process.stdout.on("resize", () => {
      this.resize()
      this.render()
    })

    process.stdin.on("data", (key: string) => {
      // Ctrl+C
      if (key === "\u0003") {
        this.exit()
        process.exit(0)
      }

      // ESC
      if (key === "\u001b") {
        if (this.state.view === "help") {
          this.state.view = "home"
          this.render()
        }
        return
      }

      // Help toggle
      if (key === "?") {
        this.state.view = this.state.view === "help" ? "home" : "help"
        this.render()
        return
      }

      // Quit (when not typing)
      if ((key === "q" || key === "Q") && this.state.promptBuffer.length === 0) {
        this.exit()
        process.exit(0)
      }

      // Enter
      if (key === "\r") {
        const cmd = this.state.promptBuffer.trim()
        this.state.promptBuffer = ""
        if (cmd) void this.executeLine(cmd)
        this.render()
        return
      }

      // Backspace
      if (key === "\u007f") {
        this.state.promptBuffer = this.state.promptBuffer.slice(0, -1)
        this.render()
        return
      }

      // Ignore multi-byte control sequences (arrow keys, etc.) for now.
      if (key.length > 1) return

      // Printable
      if (key >= " " && key <= "~") {
        this.state.promptBuffer += key
        this.render()
      }
    })
  }

  private resize(): void {
    // Bun/Node expose stdout columns/rows for TTY
    this.width = process.stdout.columns ?? 80
    this.height = process.stdout.rows ?? 24
  }

  private pushLog(line: string): void {
    this.state.logs.push(line)
    const max = Math.max(6, this.height - 14)
    if (this.state.logs.length > max) {
      this.state.logs = this.state.logs.slice(this.state.logs.length - max)
    }
  }

  private async refreshDaemon(): Promise<void> {
    const health = await requestDaemon("health", undefined, { socketPath: this.state.socketPath, timeoutMs: 450 })
    if (health.ok) {
      this.state.daemon.connected = true
      this.state.daemon.lastError = null
      this.state.daemon.health = health.result as DaemonHealth

      const bridgesResp = await requestDaemon("bridge.list", undefined, { socketPath: this.state.socketPath, timeoutMs: 650 })
      if (bridgesResp.ok) {
        this.state.daemon.bridges = bridgesResp.result as BridgeRecord[]
      }
    } else {
      this.state.daemon.connected = false
      this.state.daemon.health = null
      this.state.daemon.bridges = []
      this.state.daemon.lastError = health.error.message
    }
    this.render()
  }

  private async executeLine(raw: string): Promise<void> {
    const line = raw.startsWith(":") ? raw.slice(1) : raw
    const parts = line.split(/\s+/).filter(Boolean)
    const cmd = parts[0]?.toLowerCase()

    if (!cmd) return

    if (cmd === "help") {
      this.state.view = "help"
      return
    }

    if (cmd === "clear") {
      this.state.logs = []
      return
    }

    if (cmd === "daemon") {
      const sub = parts[1]?.toLowerCase() ?? "status"
      if (sub === "status") {
        const resp = await requestDaemon("health", undefined, { socketPath: this.state.socketPath })
        this.pushLog(resp.ok ? this.formatSuccess("daemon ok") : this.formatError(`daemon: ${resp.error.message}`))
        return
      }
      if (sub === "stop") {
        const resp = await requestDaemon("daemon.shutdown", undefined, { socketPath: this.state.socketPath })
        this.pushLog(resp.ok ? this.formatWarning("daemon shutting down") : this.formatError(`daemon: ${resp.error.message}`))
        return
      }

      this.pushLog(this.formatError(`unknown daemon subcommand: ${sub}`))
      return
    }

    if (cmd === "bridge") {
      const sub = parts[1]?.toLowerCase() ?? "list"

      if (sub === "list") {
        const resp = await requestDaemon("bridge.list", undefined, { socketPath: this.state.socketPath })
        if (!resp.ok) {
          this.pushLog(this.formatError(`bridge.list: ${resp.error.message}`))
          return
        }
        const bridges = resp.result as BridgeRecord[]
        this.pushLog(this.formatDim(`bridges: ${bridges.length}`))
        for (const b of bridges) {
          this.pushLog(this.formatMuted(`- ${b.name}`) + this.formatDim(` (${b.kind}) `) + this.formatMuted(b.endpoint))
        }
        return
      }

      if (sub === "add" || sub === "upsert") {
        const name = parts[2]
        const kind = parts[3]
        const endpoint = parts.slice(4).join(" ")
        if (!name || !kind || !endpoint) {
          this.pushLog(this.formatError("usage: bridge add <name> <kind> <endpoint>"))
          return
        }
        const resp = await requestDaemon("bridge.upsert", { name, kind, endpoint }, { socketPath: this.state.socketPath })
        this.pushLog(resp.ok ? this.formatSuccess(`bridge saved: ${name}`) : this.formatError(`bridge: ${resp.error.message}`))
        return
      }

      if (sub === "rm" || sub === "remove") {
        const name = parts[2]
        if (!name) {
          this.pushLog(this.formatError("usage: bridge rm <name>"))
          return
        }
        const resp = await requestDaemon("bridge.remove", { name }, { socketPath: this.state.socketPath })
        this.pushLog(resp.ok ? this.formatWarning(`bridge removed: ${name}`) : this.formatError(`bridge: ${resp.error.message}`))
        return
      }

      this.pushLog(this.formatError(`unknown bridge subcommand: ${sub}`))
      return
    }

    if (cmd === "market") {
      const sub = parts[1]?.toLowerCase() ?? "offers"

      if (sub === "offers") {
        const resp = await requestDaemon("market.offers.list", { bridge: "market" }, { socketPath: this.state.socketPath })
        if (!resp.ok) {
          this.pushLog(this.formatError(`market.offers.list: ${resp.error.message}`))
          return
        }
        const offers = resp.result as any[]
        this.pushLog(this.formatDim(`offers: ${offers.length}`))
        for (const o of offers.slice(0, 12)) {
          const id = String(o.offer_id ?? o.offerId ?? "offer").slice(0, 14)
          const kind = String(o.offer_type ?? o.offerType ?? "").toUpperCase()
          const price = o.price !== undefined ? ` price=${o.price}` : ""
          this.pushLog(this.formatMuted(`- ${id}`) + this.formatDim(` ${kind}${price}`))
        }
        if (offers.length > 12) this.pushLog(this.formatDim(`…and ${offers.length - 12} more`))
        return
      }

      if (sub === "request" || sub === "task") {
        const offerId = parts[2]
        const manifestHash = parts[3]
        const policyHash = parts[4]
        const escrowAmount = parts[5] ? Number(parts[5]) : 0
        const deadlineSec = parts[6] ? Number(parts[6]) : 3600

        if (!offerId || !manifestHash || !policyHash) {
          this.pushLog(this.formatError("usage: market request <offerId> <manifestHash> <policyHash> [escrowAmount] [deadlineSec]"))
          return
        }

        const deadlineTs = Math.floor(Date.now() / 1000) + (Number.isFinite(deadlineSec) ? deadlineSec : 3600)
        const resp = await requestDaemon(
          "market.tasks.create",
          { bridge: "market", offerId, manifestHash, policyHash, escrowAmount, deadlineTs },
          { socketPath: this.state.socketPath }
        )
        if (!resp.ok) {
          this.pushLog(this.formatError(`market.tasks.create: ${resp.error.message}`))
          return
        }
        const taskId = (resp.result as any)?.task_id ?? (resp.result as any)?.taskId
        this.pushLog(this.formatSuccess(`task created: ${taskId ?? "ok"}`))
        return
      }

      if (sub === "accept") {
        const taskId = parts[2]
        const receiptPath = parts[3]
        const bundlePath = parts[4]

        if (!taskId || !receiptPath) {
          this.pushLog(this.formatError("usage: market accept <taskId> <receiptPath> [bundlePath]"))
          return
        }

        const resp = await requestDaemon(
          "market.task.accept",
          { bridge: "market", taskId, receiptPath, bundlePath },
          { socketPath: this.state.socketPath }
        )
        this.pushLog(resp.ok ? this.formatSuccess(`accepted: ${taskId}`) : this.formatError(`accept: ${resp.error.message}`))
        return
      }

      if (sub === "accepted") {
        const taskId = parts[2]
        const method = taskId ? "market.accepted.get" : "market.accepted.list"
        const resp = await requestDaemon(method, taskId ? { taskId } : undefined, { socketPath: this.state.socketPath })
        if (!resp.ok) {
          this.pushLog(this.formatError(`accepted: ${resp.error.message}`))
          return
        }
        const list = Array.isArray(resp.result) ? resp.result : [resp.result]
        this.pushLog(this.formatDim(`accepted: ${list.length}`))
        for (const r of list.slice(-8)) {
          const t = r as any
          this.pushLog(this.formatMuted(`- ${t.taskId ?? "task"}`) + this.formatDim(` receiptHash=${String(t.receiptHash ?? "").slice(0, 18)}…`))
        }
        return
      }

      if (sub === "get") {
        const taskId = parts[2]
        if (!taskId) {
          this.pushLog(this.formatError("usage: market get <taskId>"))
          return
        }

        const resp = await requestDaemon("market.tasks.get", { bridge: "market", taskId }, { socketPath: this.state.socketPath })
        if (!resp.ok) {
          this.pushLog(this.formatError(`market.tasks.get: ${resp.error.message}`))
          return
        }
        const t = resp.result as any
        this.pushLog(this.formatMuted(`task ${t.task_id ?? taskId}`) + this.formatDim(` status=${t.status ?? "?"}`))
        if (t.receipt_hash) this.pushLog(this.formatDim(`receiptHash: ${t.receipt_hash}`))
        if (t.bundle_uri) this.pushLog(this.formatDim(`bundle: ${t.bundle_uri}`))
        return
      }

      if (sub === "watch") {
        const taskId = parts[2]
        if (!taskId) {
          this.pushLog(this.formatError("usage: market watch <taskId>"))
          return
        }
        const resp = await requestDaemon("market.tasks.watch", { bridge: "market", taskId }, { socketPath: this.state.socketPath })
        this.pushLog(resp.ok ? this.formatSuccess(`watching: ${taskId}`) : this.formatError(`watch: ${resp.error.message}`))
        return
      }

      if (sub === "unwatch") {
        const taskId = parts[2]
        if (!taskId) {
          this.pushLog(this.formatError("usage: market unwatch <taskId>"))
          return
        }
        const resp = await requestDaemon("market.tasks.unwatch", { taskId }, { socketPath: this.state.socketPath })
        this.pushLog(resp.ok ? this.formatWarning(`unwatched: ${taskId}`) : this.formatError(`unwatch: ${resp.error.message}`))
        return
      }

      this.pushLog(this.formatError(`unknown market subcommand: ${sub}`))
      return
    }

    if (cmd === "events") {
      const resp = await requestDaemon("events.list", undefined, { socketPath: this.state.socketPath })
      if (!resp.ok) {
        this.pushLog(this.formatError(`events: ${resp.error.message}`))
        return
      }
      const events = resp.result as any[]
      this.pushLog(this.formatDim(`daemon events: ${events.length}`))
      for (const e of events.slice(-12)) {
        const lvl = String(e.level ?? "info").toUpperCase()
        const msg = String(e.message ?? "")
        const line = `[${lvl}] ${msg}`
        this.pushLog(lvl === "ERROR" ? this.formatError(line) : lvl === "WARN" ? this.formatWarning(line) : this.formatDim(line))
      }
      return
    }

    this.pushLog(this.formatError(`unknown command: ${cmd}`))
  }

  private render(): void {
    const out: string[] = []
    out.push(ESC.clearScreen)

    // Header
    const headerTop = 1
    const headerLeft = Math.max(1, Math.floor((this.width - 34) / 2))

    for (let i = 0; i < LOGO.length; i++) {
      out.push(ESC.moveTo(headerTop + i, headerLeft))
      out.push(THEME.secondary + THEME.bold + LOGO[i] + THEME.reset)
    }

    out.push(ESC.moveTo(headerTop + LOGO.length + 1, Math.max(1, Math.floor((this.width - 74) / 2))))
    out.push(
      this.formatDim(
        "Neural bridges for machine collaboration — coordinate, share context, and achieve more together."
      )
    )

    // Status line
    const statusRow = headerTop + LOGO.length + 3
    out.push(ESC.moveTo(statusRow, 3))
    out.push(this.renderStatus())

    // Body
    if (this.state.view === "help") {
      out.push(this.renderHelp(statusRow + 2))
    } else {
      out.push(this.renderHome(statusRow + 2))
    }

    // Prompt
    const promptRow = this.height
    out.push(ESC.moveTo(promptRow, 1))
    out.push(ESC.clearLine)
    out.push(this.formatAccent("> ") + this.formatWhite(this.state.promptBuffer))

    process.stdout.write(out.join(""))
  }

  private renderStatus(): string {
    const socket = this.formatMuted(`socket: ${this.state.socketPath}`)
    if (!this.state.daemon.connected) {
      const err = this.state.daemon.lastError ? this.formatDim(` (${this.state.daemon.lastError})`) : ""
      return this.formatError("daemon: offline") + this.formatDim("  •  ") + socket + err
    }

    const uptime = this.state.daemon.health ? Math.floor(this.state.daemon.health.uptimeMs / 1000) : 0
    const bridges = this.state.daemon.bridges.length
    return (
      this.formatSuccess("daemon: online") +
      this.formatDim(`  •  uptime: ${uptime}s  •  bridges: ${bridges}  •  `) +
      socket
    )
  }

  private renderHome(startRow: number): string {
    const out: string[] = []

    // Bridges panel
    out.push(ESC.moveTo(startRow, 3))
    out.push(this.formatSectionTitle("Bridges"))

    const bridges = this.state.daemon.bridges
    const bridgeRows = Math.max(4, Math.floor((this.height - startRow - 6) / 2))
    for (let i = 0; i < bridgeRows; i++) {
      out.push(ESC.moveTo(startRow + 1 + i, 3))
      out.push(ESC.clearLine)

      const b = bridges[i]
      if (!b) {
        if (i === 0 && this.state.daemon.connected) out.push(this.formatDim("(no bridges yet)  try: bridge add local aegisnet /tmp/aegisnet.sock"))
        continue
      }

      const name = this.formatWhite(b.name)
      const kind = this.formatDim(` ${b.kind}`)
      out.push(this.truncate(`${name}${kind} ${this.formatMuted(b.endpoint)}`, this.width - 6))
    }

    // Logs panel
    const logsStart = startRow + 3 + bridgeRows
    out.push(ESC.moveTo(logsStart, 3))
    out.push(this.formatSectionTitle("Log"))

    const logRows = this.height - logsStart - 2
    const logs = this.state.logs.slice(-logRows)
    for (let i = 0; i < logRows; i++) {
      out.push(ESC.moveTo(logsStart + 1 + i, 3))
      out.push(ESC.clearLine)
      out.push(this.truncate(logs[i] ?? "", this.width - 6))
    }

    // Footer keys
    out.push(ESC.moveTo(this.height - 1, 3))
    out.push(
      this.formatDim("keys: ") +
        this.formatAccent("?") +
        this.formatDim(" help  •  ") +
        this.formatAccent("Esc") +
        this.formatDim(" close  •  ") +
        this.formatAccent("Ctrl+C") +
        this.formatDim(" quit")
    )

    return out.join("")
  }

  private renderHelp(startRow: number): string {
    const out: string[] = []
    out.push(ESC.moveTo(startRow, 3))
    out.push(this.formatSectionTitle("Commands"))

    const lines = [
      `${this.formatAccent("daemon status")}  ${this.formatDim("show daemon health")}`,
      `${this.formatAccent("daemon stop")}    ${this.formatDim("ask daemon to shutdown")}`,
      `${this.formatAccent("bridge list")}    ${this.formatDim("list registered bridges")}`,
      `${this.formatAccent("bridge add <name> <kind> <endpoint>")}  ${this.formatDim("create/update a bridge")}`,
      `${this.formatAccent("bridge rm <name>")} ${this.formatDim("remove a bridge")}`,
      `${this.formatAccent("market offers")}   ${this.formatDim("list market offers (requires market bridge + CYNTRA_API_KEY)")}`,
      `${this.formatAccent("market request <offerId> <manifestHash> <policyHash>")}  ${this.formatDim("create a market task")}`,
      `${this.formatAccent("market get <taskId>")} ${this.formatDim("fetch a market task")}`,
      `${this.formatAccent("market accept <taskId> <receiptPath> [bundlePath]")} ${this.formatDim("verify receiptHash (and optional bundle_hash) then mark usable")}`,
      `${this.formatAccent("market accepted [taskId]")} ${this.formatDim("list accepted results")}`,
      `${this.formatAccent("market watch <taskId>")} ${this.formatDim("daemon watches a task and emits events")}`,
      `${this.formatAccent("events")}         ${this.formatDim("show daemon events")}`,
      `${this.formatAccent("clear")}          ${this.formatDim("clear log panel")}`,
      `${this.formatAccent("help")}           ${this.formatDim("show this screen")}`,
    ]

    for (let i = 0; i < lines.length; i++) {
      out.push(ESC.moveTo(startRow + 2 + i, 3))
      out.push(ESC.clearLine)
      out.push(this.truncate(lines[i], this.width - 6))
    }

    out.push(ESC.moveTo(startRow + 2 + lines.length + 2, 3))
    out.push(this.formatSectionTitle("Notes"))
    const notes = [
      this.formatDim("Glia TUI is a client; run the daemon separately for persistence."),
      this.formatDim(`Default socket: ${DEFAULT_GLIA_DAEMON_SOCKET}`),
    ]
    for (let i = 0; i < notes.length; i++) {
      out.push(ESC.moveTo(startRow + 2 + lines.length + 3 + i, 3))
      out.push(ESC.clearLine)
      out.push(this.truncate(notes[i], this.width - 6))
    }

    out.push(ESC.moveTo(this.height - 1, 3))
    out.push(this.formatDim("Press ") + this.formatAccent("?") + this.formatDim(" or ") + this.formatAccent("Esc") + this.formatDim(" to return."))

    return out.join("")
  }

  private formatSectionTitle(text: string): string {
    return THEME.tertiary + THEME.bold + text + THEME.reset + this.formatDim(" —") + THEME.reset
  }

  private truncate(text: string, max: number): string {
    // Strip nothing; ANSI codes will skew but acceptable for now.
    if (text.length <= max) return text
    return text.slice(0, Math.max(0, max - 1)) + "…"
  }

  private formatAccent(text: string): string {
    return THEME.accent + THEME.bold + text + THEME.reset
  }

  private formatSuccess(text: string): string {
    return THEME.success + THEME.bold + text + THEME.reset
  }

  private formatWarning(text: string): string {
    return THEME.warning + THEME.bold + text + THEME.reset
  }

  private formatError(text: string): string {
    return THEME.error + THEME.bold + text + THEME.reset
  }

  private formatMuted(text: string): string {
    return THEME.muted + text + THEME.reset
  }

  private formatDim(text: string): string {
    return THEME.dim + text + THEME.reset
  }

  private formatWhite(text: string): string {
    return THEME.white + text + THEME.reset
  }
}

export async function launchTUI(options: LaunchTUIOptions = {}): Promise<void> {
  const app = new GliaTUIApp(options)
  await app.run()
}
