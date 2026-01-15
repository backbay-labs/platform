/**
 * TUI App - Interactive Terminal User Interface for cod3x
 *
 * A clean, minimalist terminal interface inspired by modern CLI tools.
 * Features centered layout, command palette, and real-time status.
 */

import { TUI } from "./index"
import { VERSION, init, shutdown, isInitialized } from "../index"
import { Beads } from "../beads"
import { Telemetry } from "../telemetry"
import { Health, type HealthSummary, type HealthStatus } from "../health"
import { MCP } from "../mcp"

// =============================================================================
// THEME - Techno Classical Gothic
// =============================================================================

const THEME = {
  // Primary accent - deep crimson (gothic blood)
  accent: "\x1b[38;5;124m",
  // Secondary accent - antique gold (classical elegance)
  secondary: "\x1b[38;5;178m",
  // Tertiary - deep violet (gothic shadow)
  tertiary: "\x1b[38;5;97m",
  // Success - verdigris/aged copper
  success: "\x1b[38;5;30m",
  // Warning - burnt sienna
  warning: "\x1b[38;5;166m",
  // Error - dark crimson
  error: "\x1b[38;5;160m",
  // Muted text - stone gray
  muted: "\x1b[38;5;246m",
  // Dimmer muted - charcoal
  dim: "\x1b[38;5;240m",
  // White text - ivory/pearl
  white: "\x1b[38;5;188m",
  // Background - deep obsidian black
  bg: "\x1b[48;2;12;12;16m",
  // Reset
  reset: "\x1b[0m",
  // Bold
  bold: "\x1b[1m",
  // Dim
  dimAttr: "\x1b[2m",
  // Italic
  italic: "\x1b[3m",
} as const

// Gothic ASCII logo - elegant and simple
const LOGO_MODERN = [
  "  ◆═══════════════════════════════◆",
  "  ║  ██████╗ ██████╗ ██████╗ ██╗  ║",
  "  ║ ██╔════╝██╔═══██╗██╔══██╗╚═██╗║",
  "  ║ ██║     ██║   ██║██║  ██║  ██║║",
  "  ║ ██║     ██║   ██║██║  ██║ ██╔╝║",
  "  ║ ╚██████╗╚██████╔╝██████╔╝██╔╝ ║",
  "  ║  ╚═════╝ ╚═════╝ ╚═════╝ ╚═╝  ║",
  "  ◆═══════════════════════════════◆",
]

// ANSI escape sequences
const ESC = {
  clearScreen: "\x1b[2J",
  moveTo: (row: number, col: number) => `\x1b[${row};${col}H`,
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
  altScreen: "\x1b[?1049h",
  mainScreen: "\x1b[?1049l",
  clearLine: "\x1b[2K",
} as const

// =============================================================================
// TYPES
// =============================================================================

interface Command {
  key: string
  command: string
  description: string
  shortcut?: string
  action: () => Promise<void> | void
}

interface AppState {
  selectedIndex: number
  activeRuns: number
  openBeads: number
  lastRefresh: Date
  inputMode: "menu" | "prompt" | "integrations"
  promptBuffer: string
  promptAction: "dispatch" | "speculate"
  statusMessage: string
  isRunning: boolean
  currentToolchain: string
  health: HealthSummary | null
  healthChecking: boolean
}

// =============================================================================
// TUI APP
// =============================================================================

export class TUIApp {
  private state: AppState
  private refreshTimer: ReturnType<typeof setInterval> | null = null
  private width: number = 80
  private height: number = 24
  private cwd: string

  private commands: Command[] = [
    {
      key: "d",
      command: "/dispatch",
      description: "submit task to AI agent",
      shortcut: "d",
      action: () => this.enterPromptMode("dispatch"),
    },
    {
      key: "s",
      command: "/speculate",
      description: "run with multiple agents",
      shortcut: "s",
      action: () => this.enterPromptMode("speculate"),
    },
    {
      key: "g",
      command: "/gates",
      description: "run quality gates",
      shortcut: "g",
      action: () => this.runGates(),
    },
    {
      key: "b",
      command: "/beads",
      description: "view work graph",
      shortcut: "b",
      action: () => this.showBeads(),
    },
    {
      key: "r",
      command: "/runs",
      description: "view active rollouts",
      shortcut: "r",
      action: () => this.showRuns(),
    },
    {
      key: "i",
      command: "/integrations",
      description: "view system status",
      shortcut: "i",
      action: () => this.showIntegrations(),
    },
    {
      key: "h",
      command: "/help",
      description: "show keyboard shortcuts",
      shortcut: "?",
      action: () => this.showHelp(),
    },
    {
      key: "q",
      command: "/quit",
      description: "exit cod3x",
      shortcut: "q",
      action: () => this.quit(),
    },
  ]

  constructor(cwd: string = process.cwd()) {
    this.cwd = cwd
    this.state = {
      selectedIndex: 0,
      activeRuns: 0,
      openBeads: 0,
      lastRefresh: new Date(),
      inputMode: "menu",
      promptBuffer: "",
      promptAction: "dispatch",
      statusMessage: "",
      isRunning: false,
      currentToolchain: "claude",
      health: null,
      healthChecking: false,
    }
  }

  // ===========================================================================
  // LIFECYCLE
  // ===========================================================================

  async start(): Promise<void> {
    // Initialize cod3x
    if (!isInitialized()) {
      await init({
        beadsPath: `${this.cwd}/.beads`,
        telemetryDir: `${this.cwd}/.cod3x/runs`,
      })
    }

    // Get terminal size
    this.updateTerminalSize()

    // Setup input handling
    this.setupInput()

    // Enter alternate screen and hide cursor
    process.stdout.write(ESC.altScreen + ESC.hideCursor)

    // Start MCP server (non-blocking)
    this.startMcpServer()

    // Run initial healthcheck (non-blocking)
    this.runHealthcheck()

    // Start refresh loop
    this.refreshTimer = setInterval(() => this.refresh(), 2000)

    // Initial render
    await this.refresh()
    this.render()
  }

  private async startMcpServer(): Promise<void> {
    try {
      const port = await MCP.start({ cwd: this.cwd, projectId: "default" })
      // Health module is updated automatically via Health.setMcpStatus
      this.render()
    } catch {
      // MCP server failed to start - not critical
    }
  }

  private async runHealthcheck(): Promise<void> {
    this.state.healthChecking = true
    this.render()

    try {
      this.state.health = await Health.checkAll({ timeout: 2000 })
    } catch {
      // Healthcheck failed - show empty state
    }

    this.state.healthChecking = false
    this.render()
  }

  private async cleanup(): Promise<void> {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
      this.refreshTimer = null
    }

    // Stop MCP server
    try {
      await MCP.stop()
    } catch {
      // Ignore MCP shutdown errors
    }

    process.stdout.write(ESC.showCursor + ESC.mainScreen)

    if (isInitialized()) {
      await shutdown()
    }
  }

  private updateTerminalSize(): void {
    this.width = process.stdout.columns || 80
    this.height = process.stdout.rows || 24
  }

  private setupInput(): void {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true)
    }
    process.stdin.resume()
    process.stdin.setEncoding("utf8")

    process.stdin.on("data", (key: string) => {
      this.handleInput(key)
    })

    process.stdout.on("resize", () => {
      this.updateTerminalSize()
      this.render()
    })
  }

  // ===========================================================================
  // INPUT HANDLING
  // ===========================================================================

  private handleInput(key: string): void {
    if (key === "\x03") {
      this.quit()
      return
    }

    if (this.state.inputMode === "prompt") {
      this.handlePromptInput(key)
    } else if (this.state.inputMode === "integrations") {
      this.handleIntegrationsInput(key)
    } else {
      this.handleMenuInput(key)
    }
  }

  private handleMenuInput(key: string): void {
    if (key === "\x1b[A" || key === "k") {
      this.state.selectedIndex = Math.max(0, this.state.selectedIndex - 1)
      this.render()
    } else if (key === "\x1b[B" || key === "j") {
      this.state.selectedIndex = Math.min(
        this.commands.length - 1,
        this.state.selectedIndex + 1
      )
      this.render()
    } else if (key === "\r" || key === " ") {
      const item = this.commands[this.state.selectedIndex]
      item.action()
    } else if (key === "?") {
      this.showHelp()
    } else {
      const item = this.commands.find(
        (m) => m.key.toLowerCase() === key.toLowerCase()
      )
      if (item) {
        item.action()
      }
    }
  }

  private handlePromptInput(key: string): void {
    if (key === "\x1b" || key === "\x1b\x1b") {
      this.state.inputMode = "menu"
      this.state.promptBuffer = ""
      this.render()
      return
    }

    if (key === "\r") {
      this.submitPrompt()
      return
    }

    if (key === "\x7f" || key === "\b") {
      this.state.promptBuffer = this.state.promptBuffer.slice(0, -1)
      this.render()
      return
    }

    if (key === "\x15") {
      this.state.promptBuffer = ""
      this.render()
      return
    }

    if (key.length === 1 && key >= " ") {
      this.state.promptBuffer += key
      this.render()
    }
  }

  private handleIntegrationsInput(key: string): void {
    if (key === "\x1b" || key === "\x1b\x1b" || key === "q" || key === "i") {
      this.state.inputMode = "menu"
      this.render()
      return
    }

    if (key === "r") {
      // Refresh healthcheck
      this.runHealthcheck()
    }
  }

  // ===========================================================================
  // RENDERING
  // ===========================================================================

  private render(): void {
    // Set background color and clear screen
    let output = ESC.clearScreen + ESC.moveTo(1, 1)

    let screenContent: string
    if (this.state.inputMode === "prompt") {
      screenContent = this.renderPromptScreen()
    } else if (this.state.inputMode === "integrations") {
      screenContent = this.renderIntegrationsScreen()
    } else {
      screenContent = this.renderMainScreen()
    }

    // Apply background to each line by padding to full width
    const lines = screenContent.split("\n")
    const paddedLines = lines.map((line) => {
      // Strip all ANSI escape sequences to get visible length
      const visibleLen = this.stripAnsi(line).length
      const padding = Math.max(0, this.width - visibleLen)
      return THEME.bg + line + " ".repeat(padding) + THEME.reset
    })

    output += paddedLines.join("\n")
    process.stdout.write(output)
  }

  private stripAnsi(str: string): string {
    // Comprehensive ANSI escape sequence removal
    return str.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "").replace(/\x1b\].*?\x07/g, "")
  }

  private renderMainScreen(): string {
    const lines: string[] = []

    // Calculate vertical positioning
    const logoHeight = LOGO_MODERN.length
    const menuHeight = this.commands.length * 2
    const totalContentHeight = logoHeight + 4 + menuHeight + 6
    const startY = Math.max(2, Math.floor((this.height - totalContentHeight) / 2))

    // Add top padding
    for (let i = 0; i < startY; i++) {
      lines.push("")
    }

    // Render logo centered
    const logoWidth = LOGO_MODERN[0].length
    const logoPad = Math.max(0, Math.floor((this.width - logoWidth) / 2))
    for (const line of LOGO_MODERN) {
      lines.push(" ".repeat(logoPad) + THEME.accent + line + THEME.reset)
    }

    // Version under logo
    const versionText = `v${VERSION}`
    const versionPad = Math.max(0, Math.floor((this.width - logoWidth) / 2) + logoWidth - versionText.length - 1)
    lines.push(" ".repeat(versionPad) + THEME.muted + versionText + THEME.reset)
    lines.push("")

    // Command palette with gothic styling
    // Content: │ + 3 (selector) + 14 (command) + 25 (desc) + 1 (shortcut) + 1 (space) + │ = 46
    const menuWidth = 46
    const menuPad = Math.max(0, Math.floor((this.width - menuWidth) / 2))
    const menuBorder = "─".repeat(menuWidth - 2)

    // Gothic ornamental header
    lines.push(" ".repeat(menuPad) + THEME.dim + "┌" + menuBorder + "┐" + THEME.reset)

    for (let i = 0; i < this.commands.length; i++) {
      const cmd = this.commands[i]
      const isSelected = i === this.state.selectedIndex

      const cmdColor = isSelected ? THEME.secondary : THEME.accent
      const descColor = isSelected ? THEME.white : THEME.muted
      const shortcutColor = THEME.dim

      const commandCol = cmd.command.padEnd(14)
      const descCol = cmd.description.padEnd(24)
      const shortcut = cmd.shortcut || cmd.key

      if (isSelected) {
        lines.push(" ".repeat(menuPad) + THEME.dim + "│" + THEME.secondary + " ◆ " + cmdColor + commandCol + THEME.reset + descColor + descCol + shortcutColor + shortcut + THEME.dim + "│" + THEME.reset)
      } else {
        lines.push(" ".repeat(menuPad) + THEME.dim + "│   " + cmdColor + commandCol + THEME.reset + descColor + descCol + shortcutColor + shortcut + THEME.dim + "│" + THEME.reset)
      }
    }

    // Gothic ornamental footer
    lines.push(" ".repeat(menuPad) + THEME.dim + "└" + menuBorder + "┘" + THEME.reset)
    lines.push("")

    // Input prompt area with gothic styling
    const promptWidth = 46
    const promptPad = Math.max(0, Math.floor((this.width - promptWidth) / 2))
    const promptBorder = "─".repeat(promptWidth - 2)
    const promptText = "› type to search or invoke command"
    const promptInnerPad = promptWidth - 4 - promptText.length
    lines.push(" ".repeat(promptPad) + THEME.dim + "╭" + promptBorder + "╮" + THEME.reset)
    lines.push(" ".repeat(promptPad) + THEME.dim + "│ " + THEME.secondary + promptText + THEME.reset + " ".repeat(promptInnerPad) + THEME.dim + " │" + THEME.reset)
    lines.push(" ".repeat(promptPad) + THEME.dim + "╰" + promptBorder + "╯" + THEME.reset)

    // Status message
    if (this.state.statusMessage) {
      lines.push("")
      const msgPad = Math.max(0, Math.floor((this.width - this.state.statusMessage.length) / 2))
      lines.push(" ".repeat(msgPad) + this.state.statusMessage)
    }

    // Fill remaining space
    const currentLines = lines.length
    for (let i = currentLines; i < this.height - 2; i++) {
      lines.push("")
    }

    // Bottom status bar
    lines.push(this.renderStatusBar())

    return lines.join("\n")
  }

  private renderPromptScreen(): string {
    const lines: string[] = []
    const action = this.state.promptAction

    // Calculate vertical positioning
    const startY = Math.max(2, Math.floor(this.height / 3))

    for (let i = 0; i < startY; i++) {
      lines.push("")
    }

    // Gothic ornamental title
    const title = action === "dispatch" ? "⟨ Dispatch Task ⟩" : "⟨ Speculate Task ⟩"
    const titlePad = Math.max(0, Math.floor((this.width - title.length) / 2))
    lines.push(" ".repeat(titlePad) + THEME.secondary + THEME.bold + title + THEME.reset)
    lines.push("")

    // Subtitle
    const subtitle = action === "dispatch"
      ? "Submit a task to a single AI agent"
      : "Run task with multiple agents in parallel"
    const subtitlePad = Math.max(0, Math.floor((this.width - subtitle.length) / 2))
    lines.push(" ".repeat(subtitlePad) + THEME.muted + subtitle + THEME.reset)
    lines.push("")
    lines.push("")

    // Input box with gothic borders
    const boxWidth = Math.min(70, this.width - 10)
    const boxPad = Math.max(0, Math.floor((this.width - boxWidth) / 2))
    const innerWidth = boxWidth - 4

    // Top border with ornamental corners
    lines.push(" ".repeat(boxPad) + THEME.dim + "╔" + "═".repeat(boxWidth - 2) + "╗" + THEME.reset)

    // Input line
    const prompt = this.state.promptBuffer
    const displayPrompt = prompt.length > innerWidth - 2
      ? "…" + prompt.slice(-(innerWidth - 3))
      : prompt
    const cursor = THEME.secondary + "▎" + THEME.reset
    const inputLine = " " + THEME.accent + "›" + THEME.reset + " " + displayPrompt + cursor
    const padding = innerWidth - displayPrompt.length - 4
    lines.push(
      " ".repeat(boxPad) +
      THEME.dim + "║" + THEME.reset +
      inputLine +
      " ".repeat(Math.max(0, padding)) +
      THEME.dim + "║" + THEME.reset
    )

    // Bottom border with ornamental corners
    lines.push(" ".repeat(boxPad) + THEME.dim + "╚" + "═".repeat(boxWidth - 2) + "╝" + THEME.reset)

    lines.push("")

    // Help text with gothic bullet
    const helpText = "enter submit  ◆  esc cancel  ◆  ctrl+u clear"
    const helpPad = Math.max(0, Math.floor((this.width - helpText.length) / 2))
    lines.push(" ".repeat(helpPad) + THEME.dim + helpText + THEME.reset)

    // Fill remaining space
    const currentLines = lines.length
    for (let i = currentLines; i < this.height - 2; i++) {
      lines.push("")
    }

    // Bottom status bar
    lines.push(this.renderStatusBar())

    return lines.join("\n")
  }

  private renderIntegrationsScreen(): string {
    const lines: string[] = []
    const health = this.state.health

    // Calculate box dimensions
    const boxWidth = Math.min(65, this.width - 10)
    const boxPad = Math.max(0, Math.floor((this.width - boxWidth) / 2))
    const startY = Math.max(2, Math.floor(this.height / 6))

    // Add top padding
    for (let i = 0; i < startY; i++) {
      lines.push("")
    }

    // Gothic title bar with ornamental border
    const title = "⟨ Integrations ⟩"
    const titlePadLeft = Math.floor((boxWidth - title.length - 4) / 2)
    const titlePadRight = boxWidth - title.length - titlePadLeft - 4
    const titleLine = "╔═" + "═".repeat(titlePadLeft) + title + "═".repeat(titlePadRight) + "═╗"
    lines.push(" ".repeat(boxPad) + THEME.dim + titleLine + THEME.reset)
    lines.push(" ".repeat(boxPad) + THEME.dim + "║" + " ".repeat(boxWidth - 2) + "║" + THEME.reset)

    const addSection = (label: string, items: HealthStatus[], color: string) => {
      // Section header with gothic ornament
      lines.push(" ".repeat(boxPad) + THEME.dim + "║  " + THEME.reset + THEME.secondary + "◇ " + THEME.reset + THEME.white + THEME.bold + label + THEME.reset + " ".repeat(boxWidth - label.length - 6) + THEME.dim + "║" + THEME.reset)

      for (const item of items) {
        const icon = item.available ? `${color}◆${THEME.reset}` : `${THEME.dim}◇${THEME.reset}`
        const name = item.name.toLowerCase().padEnd(12)
        const version = item.available ? (item.version || "").padEnd(12) : ""
        const latency = item.available && item.latency ? `${THEME.muted}${item.latency}ms${THEME.reset}` : ""
        const error = !item.available && item.error ? THEME.dim + item.error + THEME.reset : ""

        const content = `    ${icon} ${THEME.muted}${name}${THEME.reset}${version}${latency}${error}`
        const contentLen = `    ◆ ${item.name.toLowerCase().padEnd(12)}${version}${item.latency ? `${item.latency}ms` : ""}${item.error || ""}`.length
        const rightPad = Math.max(0, boxWidth - contentLen - 3)

        lines.push(" ".repeat(boxPad) + THEME.dim + "║" + THEME.reset + content + " ".repeat(rightPad) + THEME.dim + "║" + THEME.reset)
      }

      lines.push(" ".repeat(boxPad) + THEME.dim + "║" + " ".repeat(boxWidth - 2) + "║" + THEME.reset)
    }

    if (this.state.healthChecking) {
      lines.push(" ".repeat(boxPad) + THEME.dim + "║  " + THEME.secondary + "◈" + THEME.reset + THEME.muted + " Divining system state..." + THEME.reset + " ".repeat(boxWidth - 30) + THEME.dim + "║" + THEME.reset)
      lines.push(" ".repeat(boxPad) + THEME.dim + "║" + " ".repeat(boxWidth - 2) + "║" + THEME.reset)
    } else if (health) {
      addSection("3D Pipeline", health["3d"], THEME.tertiary)
      addSection("AI Toolchains", health.ai, THEME.accent)
      addSection("Infrastructure", health.infra, THEME.white)
      addSection("MCP Server", health.mcp, THEME.success)
    } else {
      lines.push(" ".repeat(boxPad) + THEME.dim + "║  " + THEME.muted + "No readings available. Press r to divine." + THEME.reset + " ".repeat(boxWidth - 45) + THEME.dim + "║" + THEME.reset)
      lines.push(" ".repeat(boxPad) + THEME.dim + "║" + " ".repeat(boxWidth - 2) + "║" + THEME.reset)
    }

    // Help text with gothic bullet
    const helpText = "r refresh  ◆  esc back"
    const helpPad = Math.max(0, Math.floor((boxWidth - helpText.length) / 2))
    lines.push(" ".repeat(boxPad) + THEME.dim + "║" + " ".repeat(helpPad) + helpText + " ".repeat(boxWidth - helpPad - helpText.length - 2) + "║" + THEME.reset)

    // Gothic bottom border
    lines.push(" ".repeat(boxPad) + THEME.dim + "╚" + "═".repeat(boxWidth - 2) + "╝" + THEME.reset)

    // Fill remaining space
    const currentLines = lines.length
    for (let i = currentLines; i < this.height - 2; i++) {
      lines.push("")
    }

    // Bottom status bar
    lines.push(this.renderStatusBar())

    return lines.join("\n")
  }

  private renderStatusBar(): string {
    const leftPad = 2
    const health = this.state.health

    // Left side: version and cwd with gothic styling
    const cwdName = this.cwd.split("/").pop() || "~"
    const leftContent = `${THEME.muted}cod3x v${VERSION}${THEME.reset}  ${THEME.dim}${cwdName}${THEME.reset}`

    // Integration indicators (compact) with gothic diamonds
    let integrationIndicators = ""
    if (this.state.healthChecking) {
      integrationIndicators = `${THEME.secondary}◈${THEME.reset} ${THEME.dim}divining...${THEME.reset}`
    } else if (health) {
      // 3D: blender, godot - violet
      const d3Available = health["3d"].filter(h => h.available).length
      const d3Total = health["3d"].length
      const d3Color = d3Available === d3Total ? THEME.tertiary : d3Available > 0 ? THEME.warning : THEME.dim
      const d3Dots = health["3d"].map(h => h.available ? "◆" : "◇").join("")

      // AI: claude, codex, opencode - crimson
      const aiAvailable = health.ai.filter(h => h.available).length
      const aiTotal = health.ai.length
      const aiColor = aiAvailable === aiTotal ? THEME.accent : aiAvailable > 0 ? THEME.warning : THEME.dim
      const aiDots = health.ai.map(h => h.available ? "◆" : "◇").join("")

      // Infra: git, python, bun - gold
      const infraAvailable = health.infra.filter(h => h.available).length
      const infraTotal = health.infra.length
      const infraColor = infraAvailable === infraTotal ? THEME.secondary : infraAvailable > 0 ? THEME.warning : THEME.dim
      const infraDots = health.infra.map(h => h.available ? "◆" : "◇").join("")

      // MCP - verdigris
      const mcpStatus = health.mcp[0]
      const mcpIndicator = mcpStatus?.available
        ? `${THEME.success}◆${THEME.reset}`
        : `${THEME.dim}◇${THEME.reset}`

      integrationIndicators =
        `${d3Color}${d3Dots}${THEME.reset}${THEME.dim}3D${THEME.reset}  ` +
        `${aiColor}${aiDots}${THEME.reset}${THEME.dim}AI${THEME.reset}  ` +
        `${infraColor}${infraDots}${THEME.reset}${THEME.dim}sys${THEME.reset}  ` +
        `${mcpIndicator}${THEME.dim}MCP${THEME.reset}`
    }

    // Right side: activity indicators with gothic styling
    const activeIndicator = this.state.activeRuns > 0
      ? `${THEME.success}◆${THEME.reset} ${this.state.activeRuns}`
      : `${THEME.dim}◇${THEME.reset}`

    const beadsIndicator = this.state.openBeads > 0
      ? `${THEME.secondary}◆${THEME.reset} ${this.state.openBeads}`
      : `${THEME.dim}◇${THEME.reset}`

    const rightContent = integrationIndicators
      ? `${integrationIndicators}  ${activeIndicator}  ${beadsIndicator}`
      : `${activeIndicator}  ${beadsIndicator}  ${THEME.accent}${this.state.currentToolchain}${THEME.reset}`

    // Calculate spacing (approximate - ANSI codes make this tricky)
    const leftLen = `cod3x v${VERSION}  ${cwdName}`.length
    const rightLenApprox = health
      ? `◆◆3D  ◆◆◆AI  ◆◆◆sys  ◆MCP  ◆ ${this.state.activeRuns}  ◆ ${this.state.openBeads}`.length
      : `◆ ${this.state.activeRuns}  ◆ ${this.state.openBeads}  ${this.state.currentToolchain}`.length
    const spacing = Math.max(1, this.width - leftPad - leftLen - rightLenApprox - 4)

    return (
      THEME.dim + "═".repeat(this.width) + THEME.reset + "\n" +
      " ".repeat(leftPad) + leftContent + " ".repeat(spacing) + rightContent
    )
  }

  // ===========================================================================
  // DATA REFRESH
  // ===========================================================================

  private async refresh(): Promise<void> {
    try {
      const active = Telemetry.getActive()
      this.state.activeRuns = active.length

      const beads = await Beads.query({ status: "open", limit: 100 })
      this.state.openBeads = beads.length

      this.state.lastRefresh = new Date()

      if (this.state.inputMode === "menu" && !this.state.isRunning) {
        this.render()
      }
    } catch {
      // Ignore refresh errors
    }
  }

  // ===========================================================================
  // ACTIONS
  // ===========================================================================

  private enterPromptMode(action: "dispatch" | "speculate"): void {
    this.state.inputMode = "prompt"
    this.state.promptBuffer = ""
    this.state.promptAction = action
    this.render()
  }

  private showIntegrations(): void {
    this.state.inputMode = "integrations"
    this.render()
  }

  private async submitPrompt(): Promise<void> {
    const prompt = this.state.promptBuffer.trim()
    if (!prompt) {
      this.state.inputMode = "menu"
      this.render()
      return
    }

    const action = this.state.promptAction

    this.state.statusMessage = `${THEME.accent}⠋${THEME.reset} ${action === "dispatch" ? "Dispatching" : "Running speculation"}...`
    this.state.inputMode = "menu"
    this.state.isRunning = true
    this.render()

    try {
      const { executeTool } = await import("../tools")
      const context = { cwd: this.cwd, projectId: "default" }

      if (action === "dispatch") {
        await executeTool("dispatch", { prompt }, context)
        this.state.statusMessage = `${THEME.success}✓${THEME.reset} Task dispatched successfully`
      } else {
        await executeTool("speculate", { prompt }, context)
        this.state.statusMessage = `${THEME.success}✓${THEME.reset} Speculation completed`
      }
    } catch (err) {
      this.state.statusMessage = `${THEME.error}✗${THEME.reset} Error: ${err}`
    }

    this.state.isRunning = false
    this.state.promptBuffer = ""
    this.render()

    setTimeout(() => {
      this.state.statusMessage = ""
      this.render()
    }, 5000)
  }

  private async runGates(): Promise<void> {
    this.state.statusMessage = `${THEME.accent}⠋${THEME.reset} Running quality gates...`
    this.render()

    try {
      const { executeTool } = await import("../tools")
      const context = { cwd: this.cwd, projectId: "default" }
      const result = (await executeTool("gate", { directory: this.cwd }, context)) as {
        success: boolean
        score: number
      }

      if (result.success) {
        this.state.statusMessage = `${THEME.success}✓${THEME.reset} All gates passed (${result.score}/100)`
      } else {
        this.state.statusMessage = `${THEME.error}✗${THEME.reset} Gates failed (${result.score}/100)`
      }
    } catch (err) {
      this.state.statusMessage = `${THEME.error}✗${THEME.reset} Error: ${err}`
    }

    this.render()

    setTimeout(() => {
      this.state.statusMessage = ""
      this.render()
    }, 5000)
  }

  private async showBeads(): Promise<void> {
    await this.cleanup()

    console.log("")
    console.log(THEME.secondary + THEME.bold + "  ⟨ Beads ◇ Work Graph ⟩" + THEME.reset)
    console.log(THEME.dim + "  " + "═".repeat(40) + THEME.reset)
    console.log("")

    try {
      const beads = await Beads.query({ limit: 20 })

      if (beads.length === 0) {
        console.log(THEME.muted + "  No tasks inscribed" + THEME.reset)
      } else {
        for (const bead of beads) {
          const statusColor =
            bead.status === "open" ? THEME.secondary :
            bead.status === "in_progress" ? THEME.accent :
            bead.status === "completed" ? THEME.success :
            THEME.muted
          const statusIcon =
            bead.status === "open" ? "◇" :
            bead.status === "in_progress" ? "◈" :
            bead.status === "completed" ? "◆" :
            "◇"
          console.log(`  ${statusColor}${statusIcon}${THEME.reset} ${THEME.dim}${bead.id}${THEME.reset}  ${bead.title}`)
        }
      }
    } catch (err) {
      console.log(THEME.error + `  Error: ${err}` + THEME.reset)
    }

    console.log("")
    console.log(THEME.dim + "  Press any key to return..." + THEME.reset)

    await this.waitForKey()
    await this.start()
  }

  private async showRuns(): Promise<void> {
    await this.cleanup()

    console.log("")
    console.log(THEME.secondary + THEME.bold + "  ⟨ Active Rollouts ⟩" + THEME.reset)
    console.log(THEME.dim + "  " + "═".repeat(40) + THEME.reset)
    console.log("")

    try {
      const active = Telemetry.getActive()

      if (active.length === 0) {
        console.log(THEME.muted + "  No active incantations" + THEME.reset)
      } else {
        for (const id of active) {
          const rollout = await Telemetry.getRollout(id)
          if (rollout) {
            console.log(TUI.formatRollout(rollout))
            console.log("")
          }
        }
      }
    } catch (err) {
      console.log(THEME.error + `  Error: ${err}` + THEME.reset)
    }

    console.log("")
    console.log(THEME.dim + "  Press any key to return..." + THEME.reset)

    await this.waitForKey()
    await this.start()
  }

  private async showHelp(): Promise<void> {
    await this.cleanup()

    console.log("")
    console.log(THEME.secondary + THEME.bold + "  ⟨ cod3x Grimoire ⟩" + THEME.reset)
    console.log(THEME.dim + "  " + "═".repeat(40) + THEME.reset)
    console.log("")
    console.log(THEME.white + THEME.bold + "  Invocations" + THEME.reset)
    console.log("")
    console.log(`  ${THEME.secondary}↑/↓${THEME.reset}  ${THEME.muted}or${THEME.reset}  ${THEME.secondary}j/k${THEME.reset}     Navigate`)
    console.log(`  ${THEME.secondary}Enter${THEME.reset}  ${THEME.muted}or${THEME.reset}  ${THEME.secondary}Space${THEME.reset}   Select`)
    console.log(`  ${THEME.secondary}d${THEME.reset}                   Dispatch`)
    console.log(`  ${THEME.secondary}s${THEME.reset}                   Speculate`)
    console.log(`  ${THEME.secondary}g${THEME.reset}                   Gates`)
    console.log(`  ${THEME.secondary}b${THEME.reset}                   Beads`)
    console.log(`  ${THEME.secondary}r${THEME.reset}                   Runs`)
    console.log(`  ${THEME.secondary}i${THEME.reset}                   Integrations`)
    console.log(`  ${THEME.secondary}?${THEME.reset}  ${THEME.muted}or${THEME.reset}  ${THEME.secondary}h${THEME.reset}         Help`)
    console.log(`  ${THEME.secondary}q${THEME.reset}                   Quit`)
    console.log(`  ${THEME.secondary}Ctrl+C${THEME.reset}              Force quit`)
    console.log("")
    console.log(THEME.white + THEME.bold + "  CLI Rituals" + THEME.reset)
    console.log("")
    console.log(`  ${THEME.accent}cod3x${THEME.reset}                    ${THEME.muted}Launch interface${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x dispatch${THEME.reset} <task>    ${THEME.muted}Dispatch task${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x speculate${THEME.reset} <task>   ${THEME.muted}Run speculation${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x gate${THEME.reset} [gates...]    ${THEME.muted}Run quality gates${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x beads${THEME.reset} <cmd>        ${THEME.muted}Manage work graph${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x status${THEME.reset}             ${THEME.muted}Show status${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x help${THEME.reset}               ${THEME.muted}Show help${THEME.reset}`)
    console.log("")
    console.log(THEME.dim + "  Press any key to return..." + THEME.reset)

    await this.waitForKey()
    await this.start()
  }

  private async quit(): Promise<void> {
    await this.cleanup()
    process.exit(0)
  }

  private waitForKey(): Promise<void> {
    return new Promise((resolve) => {
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(true)
      }
      process.stdin.resume()
      process.stdin.once("data", () => {
        if (process.stdin.isTTY) {
          process.stdin.setRawMode(false)
        }
        resolve()
      })
    })
  }
}

/**
 * Launch the TUI app
 */
export async function launchTUI(cwd?: string): Promise<void> {
  const app = new TUIApp(cwd)
  await app.start()
}
