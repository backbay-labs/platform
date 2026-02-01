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

// Background color - deep obsidian black (defined first so reset can use it)
const BG_COLOR = "\x1b[48;2;12;12;16m"

const THEME = {
  // Primary accent - deep crimson (gothic blood)
  accent: BG_COLOR + "\x1b[38;5;124m",
  // Secondary accent - antique gold (classical elegance)
  secondary: BG_COLOR + "\x1b[38;5;178m",
  // Tertiary - deep violet (gothic shadow)
  tertiary: BG_COLOR + "\x1b[38;5;97m",
  // Success - verdigris/aged copper
  success: BG_COLOR + "\x1b[38;5;30m",
  // Warning - burnt sienna
  warning: BG_COLOR + "\x1b[38;5;166m",
  // Error - dark crimson
  error: BG_COLOR + "\x1b[38;5;160m",
  // Muted text - stone gray
  muted: BG_COLOR + "\x1b[38;5;246m",
  // Dimmer muted - charcoal
  dim: BG_COLOR + "\x1b[38;5;240m",
  // White text - ivory/pearl
  white: BG_COLOR + "\x1b[38;5;188m",
  // Background - deep obsidian black
  bg: BG_COLOR,
  // Reset - resets foreground but keeps background
  reset: "\x1b[0m" + BG_COLOR,
  // Bold
  bold: "\x1b[1m",
  // Dim
  dimAttr: "\x1b[2m",
  // Italic
  italic: "\x1b[3m",
} as const

// Gothic ASCII logo - split into parts for animation
// The "3" is highlighted differently and animated
const LOGO_PARTS = {
  // "COD" prefix (before the 3)
  prefix: [
    " ██████╗ ██████╗ ██████╗ ",
    "██╔════╝██╔═══██╗██╔══██╗",
    "██║     ██║   ██║██║  ██║",
    "██║     ██║   ██║██║  ██║",
    "╚██████╗╚██████╔╝██████╔╝",
    " ╚═════╝ ╚═════╝ ╚═════╝ ",
  ],
  // The "3" - will be animated
  three: [
    "██████╗ ",
    "╚════██╗",
    " █████╔╝",
    " ╚═══██╗",
    "██████╔╝",
    "╚═════╝ ",
  ],
  // "X" suffix (after the 3)
  suffix: [
    "██╗  ██╗",
    "╚██╗██╔╝",
    " ╚███╔╝ ",
    " ██╔██╗ ",
    "██╔╝ ██╗",
    "╚═╝  ╚═╝",
  ],
}

// Gold shimmer palette for the animated "3"
const GOLD_SHIMMER_COLORS = [
  "\x1b[38;2;132;90;32m",   // Deep brass
  "\x1b[38;2;165;113;40m",  // Burnished bronze
  "\x1b[38;2;198;142;58m",  // Antique gold
  "\x1b[38;2;224;180;96m",  // Warm gold
  "\x1b[38;2;242;215;150m", // Champagne
  "\x1b[38;2;255;246;228m", // Ivory glint
] as const

// Get animated "3" with smooth metallic shimmer
function getAnimatedThree(frame: number): string[] {
  const result: string[] = []

  const height = LOGO_PARTS.three.length
  const width = LOGO_PARTS.three[0]?.length ?? 0

  const diagonalSlope = 0.75
  const travel = (width - 1) + (height - 1) * diagonalSlope
  const shimmerCenter = (frame * 0.32) % (travel + 1)
  const bandWidth = 1.65

  for (let row = 0; row < height; row++) {
    let line = ""
    let currentColor: string | null = null
    const chars = [...LOGO_PARTS.three[row]]

    for (let col = 0; col < chars.length; col++) {
      const char = chars[col]

      if (char === " ") {
        line += " "
        continue
      }

      // Smooth diagonal shimmer band + subtle micro-variation for "metal" feel
      const pos = col + row * diagonalSlope
      let dist = Math.abs(pos - shimmerCenter)
      dist = Math.min(dist, (travel + 1) - dist)
      const glint = Math.exp(-(dist * dist) / (2 * bandWidth * bandWidth))

      const microWave = (Math.sin(frame * 0.18 + row * 1.1 + col * 0.65) + 1) / 2
      const intensity = Math.min(1, Math.max(0, 0.58 + glint * 0.42 + (microWave - 0.5) * 0.08))

      const colorIdx = Math.min(
        GOLD_SHIMMER_COLORS.length - 1,
        Math.floor(intensity * (GOLD_SHIMMER_COLORS.length - 1)),
      )
      const color = GOLD_SHIMMER_COLORS[colorIdx]

      if (color !== currentColor) {
        line += BG_COLOR + color
        currentColor = color
      }
      line += char
    }
    result.push(line + THEME.reset)
  }

  return result
}

// ANSI escape sequences
const ESC = {
  clearScreen: "\x1b[2J",
  moveTo: (row: number, col: number) => `\x1b[${row};${col}H`,
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
  altScreen: "\x1b[?1049h",
  mainScreen: "\x1b[?1049l",
  clearLine: "\x1b[2K",
  clearToEndOfScreen: "\x1b[J",
} as const

// =============================================================================
// TYPES
// =============================================================================

interface Command {
  key: string
  label: string
  description: string
  action: () => Promise<void> | void
}

// Available agents/toolchains
const AGENTS = [
  { id: "claude", name: "Claude", model: "Opus 4", provider: "Anthropic" },
  { id: "codex", name: "Codex", model: "GPT-5.2", provider: "OpenAI" },
  { id: "opencode", name: "OpenCode", model: "Multi", provider: "Open" },
  { id: "crush", name: "Crush", model: "Fallback", provider: "Multi" },
] as const

interface AppState {
  // Input
  promptBuffer: string
  agentIndex: number

  // UI mode
  inputMode: "main" | "commands" | "integrations"
  commandIndex: number

  // Status
  statusMessage: string
  isRunning: boolean
  activeRuns: number
  openBeads: number
  lastRefresh: Date

  // Health
  health: HealthSummary | null
  healthChecking: boolean

  // Animation
  animationFrame: number
}

// =============================================================================
// TUI APP
// =============================================================================

export class TUIApp {
  private state: AppState
  private refreshTimer: ReturnType<typeof setInterval> | null = null
  private animationTimer: ReturnType<typeof setInterval> | null = null
  private width: number = 80
  private height: number = 24
  private cwd: string

  private commands: Command[] = [
    { key: "d", label: "dispatch", description: "send task to agent", action: () => this.submitPrompt("dispatch") },
    { key: "s", label: "speculate", description: "parallel multi-agent", action: () => this.submitPrompt("speculate") },
    { key: "g", label: "gates", description: "run quality gates", action: () => this.runGates() },
    { key: "b", label: "beads", description: "view work graph", action: () => this.showBeads() },
    { key: "r", label: "runs", description: "active rollouts", action: () => this.showRuns() },
    { key: "i", label: "integrations", description: "system status", action: () => this.showIntegrations() },
    { key: "?", label: "help", description: "keyboard shortcuts", action: () => this.showHelp() },
    { key: "q", label: "quit", description: "exit cod3x", action: () => this.quit() },
  ]

  constructor(cwd: string = process.cwd()) {
    this.cwd = cwd
    this.state = {
      promptBuffer: "",
      agentIndex: 0,
      inputMode: "main",
      commandIndex: 0,
      statusMessage: "",
      isRunning: false,
      activeRuns: 0,
      openBeads: 0,
      lastRefresh: new Date(),
      health: null,
      healthChecking: false,
      animationFrame: 0,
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

    // Start animation loop (smooth shimmer)
    this.animationTimer = setInterval(() => {
      this.state.animationFrame++
      if (this.state.inputMode === "main") {
        this.render()
      }
    }, 80)

    // Initial render
    await this.refresh()
    this.render()
  }

  private async startMcpServer(): Promise<void> {
    try {
      await MCP.start({ cwd: this.cwd, projectId: "default" })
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

    if (this.animationTimer) {
      clearInterval(this.animationTimer)
      this.animationTimer = null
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
    // Ctrl+C always quits
    if (key === "\x03") {
      this.quit()
      return
    }

    if (this.state.inputMode === "commands") {
      this.handleCommandsInput(key)
    } else if (this.state.inputMode === "integrations") {
      this.handleIntegrationsInput(key)
    } else {
      this.handleMainInput(key)
    }
  }

  private handleMainInput(key: string): void {
    // Tab - cycle agents
    if (key === "\t") {
      this.state.agentIndex = (this.state.agentIndex + 1) % AGENTS.length
      this.render()
      return
    }

    // Ctrl+P - open command palette
    if (key === "\x10") {
      this.state.inputMode = "commands"
      this.state.commandIndex = 0
      this.render()
      return
    }

    // Enter - submit prompt
    if (key === "\r") {
      if (this.state.promptBuffer.trim()) {
        this.submitPrompt("dispatch")
      }
      return
    }

    // Backspace
    if (key === "\x7f" || key === "\b") {
      this.state.promptBuffer = this.state.promptBuffer.slice(0, -1)
      this.render()
      return
    }

    // Ctrl+U - clear line
    if (key === "\x15") {
      this.state.promptBuffer = ""
      this.render()
      return
    }

    // Escape - clear or quit
    if (key === "\x1b" || key === "\x1b\x1b") {
      if (this.state.promptBuffer) {
        this.state.promptBuffer = ""
        this.render()
      } else {
        this.quit()
      }
      return
    }

    // Regular characters - add to prompt
    if (key.length === 1 && key >= " ") {
      this.state.promptBuffer += key
      this.render()
    }
  }

  private handleCommandsInput(key: string): void {
    // Escape - close palette
    if (key === "\x1b" || key === "\x1b\x1b" || key === "\x10") {
      this.state.inputMode = "main"
      this.render()
      return
    }

    // Arrow up / k
    if (key === "\x1b[A" || key === "k") {
      this.state.commandIndex = Math.max(0, this.state.commandIndex - 1)
      this.render()
      return
    }

    // Arrow down / j
    if (key === "\x1b[B" || key === "j") {
      this.state.commandIndex = Math.min(this.commands.length - 1, this.state.commandIndex + 1)
      this.render()
      return
    }

    // Enter - execute command
    if (key === "\r") {
      const cmd = this.commands[this.state.commandIndex]
      this.state.inputMode = "main"
      cmd.action()
      return
    }

    // Direct key shortcuts
    const cmd = this.commands.find((c) => c.key.toLowerCase() === key.toLowerCase())
    if (cmd) {
      this.state.inputMode = "main"
      cmd.action()
    }
  }

  private handleIntegrationsInput(key: string): void {
    if (key === "\x1b" || key === "\x1b\x1b" || key === "q" || key === "i") {
      this.state.inputMode = "main"
      this.render()
      return
    }

    if (key === "r") {
      this.runHealthcheck()
    }
  }

  // ===========================================================================
  // RENDERING
  // ===========================================================================

  private render(): void {
    // Move to top; clear-to-end avoids full-screen flicker on animation frames
    let output = ESC.moveTo(1, 1)

    let screenContent: string
    if (this.state.inputMode === "integrations") {
      screenContent = this.renderIntegrationsScreen()
    } else {
      screenContent = this.renderMainScreen()
      // Overlay command palette if open
      if (this.state.inputMode === "commands") {
        screenContent = this.overlayCommandPalette(screenContent)
      }
    }

    // Apply background to each line using clear-to-end-of-line escape
    const clearToEol = "\x1b[K"
    const lines = screenContent.split("\n")
    const paddedLines = lines.map((line) => {
      return THEME.bg + line + clearToEol
    })

    output += paddedLines.join("\n")
    output += THEME.bg + ESC.clearToEndOfScreen
    process.stdout.write(output)
  }

  private renderMainScreen(): string {
    const lines: string[] = []

    // Calculate vertical centering for logo + input
    const contentHeight = LOGO_PARTS.prefix.length + 8 // logo + spacing + input + agent + hints
    const startY = Math.max(2, Math.floor((this.height - contentHeight) / 2))

    // Top padding
    for (let i = 0; i < startY; i++) {
      lines.push("")
    }

    // Logo - centered, with animated "3"
    const fullLogoWidth = LOGO_PARTS.prefix[0].length + LOGO_PARTS.three[0].length + LOGO_PARTS.suffix[0].length
    const logoPad = Math.max(0, Math.floor((this.width - fullLogoWidth) / 2))

    // Get animated "3" for current frame
    const animatedThree = getAnimatedThree(this.state.animationFrame)

    for (let i = 0; i < LOGO_PARTS.prefix.length; i++) {
      const prefix = THEME.accent + LOGO_PARTS.prefix[i] + THEME.reset
      const three = animatedThree[i]
      const suffix = THEME.accent + LOGO_PARTS.suffix[i] + THEME.reset
      lines.push(" ".repeat(logoPad) + prefix + three + suffix)
    }

    lines.push("")
    lines.push("")

    // Hero input box
    const inputWidth = Math.min(80, this.width - 8)
    const inputPad = Math.max(0, Math.floor((this.width - inputWidth) / 2))

    // Input area with left accent bar (like OpenCode)
    const prompt = this.state.promptBuffer
    const placeholder = 'Ask anything... "Fix broken tests"'
    const displayText = prompt || (THEME.dim + placeholder + THEME.reset)
    const cursor = prompt ? THEME.secondary + "▎" + THEME.reset : ""

    // Top of input box
    lines.push(" ".repeat(inputPad) + THEME.dim + "┌" + "─".repeat(inputWidth - 2) + "┐" + THEME.reset)

    // Input line with accent bar
    const innerWidth = inputWidth - 4
    const visiblePrompt = prompt.length > innerWidth - 2
      ? "…" + prompt.slice(-(innerWidth - 3))
      : prompt
    const inputContent = visiblePrompt + cursor
    const inputPadding = Math.max(0, innerWidth - visiblePrompt.length - 1)

    if (prompt) {
      lines.push(" ".repeat(inputPad) + THEME.accent + "│" + THEME.reset + " " + THEME.white + inputContent + THEME.reset + " ".repeat(inputPadding) + THEME.dim + "│" + THEME.reset)
    } else {
      lines.push(" ".repeat(inputPad) + THEME.accent + "│" + THEME.reset + " " + displayText + " ".repeat(Math.max(0, innerWidth - placeholder.length)) + THEME.dim + "│" + THEME.reset)
    }

    lines.push(" ".repeat(inputPad) + THEME.dim + "│" + " ".repeat(inputWidth - 2) + "│" + THEME.reset)

    // Agent info line
    const agent = AGENTS[this.state.agentIndex]
    const agentLine = `${THEME.accent}${agent.name}${THEME.reset}  ${THEME.muted}${agent.model}${THEME.reset} ${THEME.dim}${agent.provider}${THEME.reset}`
    const agentTextLen = agent.name.length + 2 + agent.model.length + 1 + agent.provider.length
    const agentPadding = Math.max(0, inputWidth - 4 - agentTextLen)
    lines.push(" ".repeat(inputPad) + THEME.dim + "│" + THEME.reset + " " + agentLine + " ".repeat(agentPadding) + THEME.dim + "│" + THEME.reset)

    // Bottom of input box
    lines.push(" ".repeat(inputPad) + THEME.dim + "└" + "─".repeat(inputWidth - 2) + "┘" + THEME.reset)

    lines.push("")

    // Hint bar - centered
    const hints = `${THEME.bold}tab${THEME.reset}${THEME.muted} switch agent${THEME.reset}    ${THEME.bold}ctrl+p${THEME.reset}${THEME.muted} commands${THEME.reset}`
    const hintsTextLen = "tab switch agent    ctrl+p commands".length
    const hintsPad = Math.max(0, Math.floor((this.width - hintsTextLen) / 2))
    lines.push(" ".repeat(hintsPad) + hints)

    // Status message (if any)
    if (this.state.statusMessage) {
      lines.push("")
      const statusLen = this.state.statusMessage.replace(/\x1b\[[0-9;]*m/g, "").length
      const statusPad = Math.max(0, Math.floor((this.width - statusLen) / 2))
      lines.push(" ".repeat(statusPad) + this.state.statusMessage)
    }

    // Fill remaining space (leave room for status bar)
    const currentLines = lines.length
    for (let i = currentLines; i < this.height - 2; i++) {
      lines.push("")
    }

    // Bottom status bar
    lines.push(this.renderStatusBar())

    return lines.join("\n")
  }

  private overlayCommandPalette(baseScreen: string): string {
    const lines = baseScreen.split("\n")

    // OpenCode-style modal - clean, no per-line borders
    const paletteWidth = Math.min(70, this.width - 10)
    const startX = Math.max(0, Math.floor((this.width - paletteWidth) / 2))
    const startY = 3

    // Colors
    const modalBg = "\x1b[48;2;32;32;36m"
    const highlightBg = "\x1b[48;2;204;153;102m" // Peach/salmon like OpenCode
    const highlightFg = "\x1b[38;5;235m" // Dark text on highlight

    // Build palette lines
    const paletteLines: string[] = []

    // Top border (rounded)
    paletteLines.push(modalBg + THEME.dim + "╭" + "─".repeat(paletteWidth - 2) + "╮" + THEME.reset)

    // Header: "Commands" on left, "esc" on right
    const title = "Commands"
    const escHint = "esc"
    const headerPad = paletteWidth - 4 - title.length - escHint.length
    paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " " + THEME.white + THEME.bold + title + THEME.reset + modalBg + " ".repeat(headerPad) + THEME.muted + escHint + " " + THEME.dim + "│" + THEME.reset)

    // Empty line
    paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " ".repeat(paletteWidth - 2) + THEME.dim + "│" + THEME.reset)

    // Search placeholder
    paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " " + THEME.dim + "Search" + THEME.reset + modalBg + " ".repeat(paletteWidth - 9) + THEME.dim + "│" + THEME.reset)

    // Empty line
    paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " ".repeat(paletteWidth - 2) + THEME.dim + "│" + THEME.reset)

    // Group commands by category
    const categories = [
      { name: "Actions", commands: this.commands.filter(c => ["d", "s", "g"].includes(c.key)) },
      { name: "Views", commands: this.commands.filter(c => ["b", "r", "i"].includes(c.key)) },
      { name: "System", commands: this.commands.filter(c => ["?", "q"].includes(c.key)) },
    ]

    let globalIndex = 0
    for (const category of categories) {
      // Category header (gold/secondary color)
      const catPad = paletteWidth - 3 - category.name.length
      paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " " + THEME.secondary + category.name + THEME.reset + modalBg + " ".repeat(catPad) + THEME.dim + "│" + THEME.reset)

      // Commands in category
      for (const cmd of category.commands) {
        const isSelected = globalIndex === this.state.commandIndex
        const label = cmd.label
        const shortcut = cmd.key
        const contentWidth = paletteWidth - 4 // Inside padding

        if (isSelected) {
          // Full-width highlight bar
          const labelPad = contentWidth - label.length - shortcut.length - 1
          paletteLines.push(
            modalBg + THEME.dim + "│" + THEME.reset +
            highlightBg + highlightFg + " " + THEME.bold + label + THEME.reset +
            highlightBg + " ".repeat(Math.max(1, labelPad)) +
            highlightFg + shortcut + " " + THEME.reset +
            modalBg + THEME.dim + "│" + THEME.reset
          )
        } else {
          const labelPad = contentWidth - label.length - shortcut.length - 1
          paletteLines.push(
            modalBg + THEME.dim + "│" + THEME.reset +
            modalBg + " " + THEME.white + label + THEME.reset +
            modalBg + " ".repeat(Math.max(1, labelPad)) +
            THEME.dim + shortcut + " " + THEME.reset +
            modalBg + THEME.dim + "│" + THEME.reset
          )
        }
        globalIndex++
      }

      // Empty line after category (except last)
      if (category !== categories[categories.length - 1]) {
        paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " ".repeat(paletteWidth - 2) + THEME.dim + "│" + THEME.reset)
      }
    }

    // Empty line before bottom
    paletteLines.push(modalBg + THEME.dim + "│" + THEME.reset + modalBg + " ".repeat(paletteWidth - 2) + THEME.dim + "│" + THEME.reset)

    // Bottom border (rounded)
    paletteLines.push(modalBg + THEME.dim + "╰" + "─".repeat(paletteWidth - 2) + "╯" + THEME.reset)

    // Overlay palette onto base screen
    for (let i = 0; i < paletteLines.length; i++) {
      const lineIndex = startY + i
      if (lineIndex < lines.length) {
        lines[lineIndex] = " ".repeat(startX) + paletteLines[i]
      }
    }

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

    const agent = AGENTS[this.state.agentIndex]
    const rightContent = integrationIndicators
      ? `${integrationIndicators}  ${activeIndicator}  ${beadsIndicator}`
      : `${activeIndicator}  ${beadsIndicator}  ${THEME.accent}${agent.id}${THEME.reset}`

    // Calculate spacing (approximate - ANSI codes make this tricky)
    const leftLen = `cod3x v${VERSION}  ${cwdName}`.length
    const rightLenApprox = health
      ? `◆◆3D  ◆◆◆AI  ◆◆◆sys  ◆MCP  ◆ ${this.state.activeRuns}  ◆ ${this.state.openBeads}`.length
      : `◆ ${this.state.activeRuns}  ◆ ${this.state.openBeads}  ${agent.id}`.length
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

      if (this.state.inputMode === "main" && !this.state.isRunning) {
        this.render()
      }
    } catch {
      // Ignore refresh errors
    }
  }

  // ===========================================================================
  // ACTIONS
  // ===========================================================================

  private showIntegrations(): void {
    this.state.inputMode = "integrations"
    this.render()
  }

  private async submitPrompt(action: "dispatch" | "speculate"): Promise<void> {
    const prompt = this.state.promptBuffer.trim()
    if (!prompt) {
      return
    }

    const agent = AGENTS[this.state.agentIndex]
    this.state.statusMessage = `${THEME.accent}⠋${THEME.reset} ${action === "dispatch" ? "Dispatching" : "Speculating"} via ${agent.name}...`
    this.state.isRunning = true
    this.render()

    try {
      const { executeTool } = await import("../tools")
      const context = { cwd: this.cwd, projectId: "default" }

      if (action === "dispatch") {
        await executeTool("dispatch", { prompt, toolchain: agent.id }, context)
        this.state.statusMessage = `${THEME.success}✓${THEME.reset} Task dispatched to ${agent.name}`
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
