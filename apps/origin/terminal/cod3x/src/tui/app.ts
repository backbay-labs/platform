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

// =============================================================================
// THEME - Cyberpunk/Neon aesthetic
// =============================================================================

const THEME = {
  // Primary accent - electric cyan
  accent: "\x1b[38;5;87m",
  // Secondary accent - hot magenta
  secondary: "\x1b[38;5;201m",
  // Tertiary - amber/gold
  tertiary: "\x1b[38;5;214m",
  // Success - neon green
  success: "\x1b[38;5;118m",
  // Warning - orange
  warning: "\x1b[38;5;208m",
  // Error - red
  error: "\x1b[38;5;196m",
  // Muted text
  muted: "\x1b[38;5;242m",
  // Dimmer muted
  dim: "\x1b[38;5;238m",
  // White text
  white: "\x1b[38;5;255m",
  // Reset
  reset: "\x1b[0m",
  // Bold
  bold: "\x1b[1m",
  // Dim
  dimAttr: "\x1b[2m",
  // Italic
  italic: "\x1b[3m",
} as const

// Blocky pixel-art logo for cod3x
const LOGO = [
  "░█▀▀░█▀█░█▀▄░▀▀█░█░█",
  "░█░░░█░█░█░█░░▀▄░▄▀▄",
  "░▀▀▀░▀▀▀░▀▀░░▀▀░░▀░▀",
]

// Alternative minimal logo
const LOGO_MINIMAL = [
  "┌─┐┌─┐┌┬┐┌─┐─┐ ┬",
  "│  │ │ ││├┤ ┌┴┬┘",
  "└─┘└─┘─┴┘└─┘┴ └─",
]

// Modern ASCII logo
const LOGO_MODERN = [
  " ██████╗ ██████╗ ██████╗ ██████╗ ██╗  ██╗",
  "██╔════╝██╔═══██╗██╔══██╗╚════██╗╚██╗██╔╝",
  "██║     ██║   ██║██║  ██║ █████╔╝ ╚███╔╝ ",
  "██║     ██║   ██║██║  ██║ ╚═══██╗ ██╔██╗ ",
  "╚██████╗╚██████╔╝██████╔╝██████╔╝██╔╝ ██╗",
  " ╚═════╝ ╚═════╝ ╚═════╝ ╚═════╝ ╚═╝  ╚═╝",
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
  inputMode: "menu" | "prompt"
  promptBuffer: string
  promptAction: "dispatch" | "speculate"
  statusMessage: string
  isRunning: boolean
  currentToolchain: string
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

    // Start refresh loop
    this.refreshTimer = setInterval(() => this.refresh(), 2000)

    // Initial render
    await this.refresh()
    this.render()
  }

  private async cleanup(): Promise<void> {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
      this.refreshTimer = null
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

  // ===========================================================================
  // RENDERING
  // ===========================================================================

  private render(): void {
    let output = ESC.clearScreen + ESC.moveTo(1, 1)

    if (this.state.inputMode === "prompt") {
      output += this.renderPromptScreen()
    } else {
      output += this.renderMainScreen()
    }

    process.stdout.write(output)
  }

  private renderMainScreen(): string {
    const lines: string[] = []
    const centerX = Math.floor(this.width / 2)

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

    // Command palette
    const menuWidth = 50
    const menuPad = Math.max(0, Math.floor((this.width - menuWidth) / 2))

    for (let i = 0; i < this.commands.length; i++) {
      const cmd = this.commands[i]
      const isSelected = i === this.state.selectedIndex

      const cmdColor = isSelected ? THEME.tertiary : THEME.accent
      const descColor = isSelected ? THEME.white : THEME.muted
      const shortcutColor = THEME.dim

      const commandCol = cmd.command.padEnd(14)
      const descCol = cmd.description.padEnd(25)
      const shortcut = cmd.shortcut || cmd.key

      const line = `${cmdColor}${commandCol}${THEME.reset}${descColor}${descCol}${THEME.reset}${shortcutColor}${shortcut}${THEME.reset}`

      if (isSelected) {
        lines.push(" ".repeat(menuPad - 2) + THEME.tertiary + "▸ " + THEME.reset + line)
      } else {
        lines.push(" ".repeat(menuPad) + line)
      }
    }

    lines.push("")
    lines.push("")

    // Input prompt area
    const promptPad = Math.max(0, Math.floor((this.width - 60) / 2))
    lines.push(" ".repeat(promptPad) + THEME.dim + "│" + THEME.reset)
    lines.push(" ".repeat(promptPad) + THEME.dim + "│  " + THEME.accent + ">" + THEME.reset + THEME.muted + " type to search or select command" + THEME.reset)
    lines.push(" ".repeat(promptPad) + THEME.dim + "│" + THEME.reset)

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

    // Title
    const title = action === "dispatch" ? "Dispatch Task" : "Speculate Task"
    const titlePad = Math.max(0, Math.floor((this.width - title.length) / 2))
    lines.push(" ".repeat(titlePad) + THEME.accent + THEME.bold + title + THEME.reset)
    lines.push("")

    // Subtitle
    const subtitle = action === "dispatch"
      ? "Submit a task to a single AI agent"
      : "Run task with multiple agents in parallel"
    const subtitlePad = Math.max(0, Math.floor((this.width - subtitle.length) / 2))
    lines.push(" ".repeat(subtitlePad) + THEME.muted + subtitle + THEME.reset)
    lines.push("")
    lines.push("")

    // Input box
    const boxWidth = Math.min(70, this.width - 10)
    const boxPad = Math.max(0, Math.floor((this.width - boxWidth) / 2))
    const innerWidth = boxWidth - 4

    // Top border
    lines.push(" ".repeat(boxPad) + THEME.dim + "┌" + "─".repeat(boxWidth - 2) + "┐" + THEME.reset)

    // Input line
    const prompt = this.state.promptBuffer
    const displayPrompt = prompt.length > innerWidth - 2
      ? "…" + prompt.slice(-(innerWidth - 3))
      : prompt
    const cursor = THEME.accent + "▌" + THEME.reset
    const inputLine = " " + THEME.tertiary + ">" + THEME.reset + " " + displayPrompt + cursor
    const padding = innerWidth - displayPrompt.length - 4
    lines.push(
      " ".repeat(boxPad) +
      THEME.dim + "│" + THEME.reset +
      inputLine +
      " ".repeat(Math.max(0, padding)) +
      THEME.dim + "│" + THEME.reset
    )

    // Bottom border
    lines.push(" ".repeat(boxPad) + THEME.dim + "└" + "─".repeat(boxWidth - 2) + "┘" + THEME.reset)

    lines.push("")

    // Help text
    const helpText = "enter submit  •  esc cancel  •  ctrl+u clear"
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

  private renderStatusBar(): string {
    const leftPad = 2

    // Left side: version and cwd
    const cwdName = this.cwd.split("/").pop() || "~"
    const leftContent = `${THEME.muted}cod3x v${VERSION}${THEME.reset}  ${THEME.dim}${cwdName}${THEME.reset}`

    // Right side: status indicators
    const activeIndicator = this.state.activeRuns > 0
      ? `${THEME.success}●${THEME.reset} ${this.state.activeRuns} active`
      : `${THEME.dim}○${THEME.reset} ${THEME.dim}idle${THEME.reset}`

    const beadsIndicator = this.state.openBeads > 0
      ? `${THEME.tertiary}●${THEME.reset} ${this.state.openBeads} beads`
      : `${THEME.dim}○${THEME.reset} ${THEME.dim}0 beads${THEME.reset}`

    const toolchainIndicator = `${THEME.accent}${this.state.currentToolchain}${THEME.reset}`

    const rightContent = `${activeIndicator}  ${beadsIndicator}  ${toolchainIndicator}`

    // Calculate spacing
    const leftLen = `cod3x v${VERSION}  ${cwdName}`.length
    const rightLen = `● ${this.state.activeRuns} active  ● ${this.state.openBeads} beads  ${this.state.currentToolchain}`.length
    const spacing = Math.max(1, this.width - leftPad - leftLen - rightLen - 4)

    return (
      THEME.dim + "─".repeat(this.width) + THEME.reset + "\n" +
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
    console.log(THEME.accent + THEME.bold + "  Beads - Work Graph" + THEME.reset)
    console.log(THEME.dim + "  " + "─".repeat(40) + THEME.reset)
    console.log("")

    try {
      const beads = await Beads.query({ limit: 20 })

      if (beads.length === 0) {
        console.log(THEME.muted + "  No issues found" + THEME.reset)
      } else {
        for (const bead of beads) {
          const statusColor =
            bead.status === "open" ? THEME.tertiary :
            bead.status === "in_progress" ? THEME.accent :
            bead.status === "completed" ? THEME.success :
            THEME.muted
          const statusIcon =
            bead.status === "open" ? "○" :
            bead.status === "in_progress" ? "◐" :
            bead.status === "completed" ? "●" :
            "○"
          console.log(`  ${statusColor}${statusIcon}${THEME.reset} ${THEME.muted}${bead.id}${THEME.reset}  ${bead.title}`)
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
    console.log(THEME.accent + THEME.bold + "  Active Rollouts" + THEME.reset)
    console.log(THEME.dim + "  " + "─".repeat(40) + THEME.reset)
    console.log("")

    try {
      const active = Telemetry.getActive()

      if (active.length === 0) {
        console.log(THEME.muted + "  No active rollouts" + THEME.reset)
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
    console.log(THEME.accent + THEME.bold + "  cod3x Help" + THEME.reset)
    console.log(THEME.dim + "  " + "─".repeat(40) + THEME.reset)
    console.log("")
    console.log(THEME.white + THEME.bold + "  Keyboard Shortcuts" + THEME.reset)
    console.log("")
    console.log(`  ${THEME.tertiary}↑/↓${THEME.reset}  ${THEME.muted}or${THEME.reset}  ${THEME.tertiary}j/k${THEME.reset}     Navigate menu`)
    console.log(`  ${THEME.tertiary}Enter${THEME.reset}  ${THEME.muted}or${THEME.reset}  ${THEME.tertiary}Space${THEME.reset}   Select item`)
    console.log(`  ${THEME.tertiary}d${THEME.reset}                   Quick dispatch`)
    console.log(`  ${THEME.tertiary}s${THEME.reset}                   Quick speculate`)
    console.log(`  ${THEME.tertiary}g${THEME.reset}                   Run quality gates`)
    console.log(`  ${THEME.tertiary}b${THEME.reset}                   View beads`)
    console.log(`  ${THEME.tertiary}r${THEME.reset}                   View runs`)
    console.log(`  ${THEME.tertiary}?${THEME.reset}  ${THEME.muted}or${THEME.reset}  ${THEME.tertiary}h${THEME.reset}         Show help`)
    console.log(`  ${THEME.tertiary}q${THEME.reset}                   Quit`)
    console.log(`  ${THEME.tertiary}Ctrl+C${THEME.reset}              Force quit`)
    console.log("")
    console.log(THEME.white + THEME.bold + "  CLI Commands" + THEME.reset)
    console.log("")
    console.log(`  ${THEME.accent}cod3x${THEME.reset}                    ${THEME.muted}Launch TUI${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x dispatch${THEME.reset} <prompt>  ${THEME.muted}Dispatch task${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x speculate${THEME.reset} <prompt> ${THEME.muted}Run speculation${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x gate${THEME.reset} [gates...]    ${THEME.muted}Run quality gates${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x beads${THEME.reset} <cmd>        ${THEME.muted}Manage work graph${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x status${THEME.reset}             ${THEME.muted}Show status${THEME.reset}`)
    console.log(`  ${THEME.accent}cod3x help${THEME.reset}               ${THEME.muted}Show CLI help${THEME.reset}`)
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
