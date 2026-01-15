/**
 * TUI App - Interactive Terminal User Interface for cod3x
 *
 * A full-screen terminal application that provides:
 * - Dashboard view with status overview
 * - Interactive command selection
 * - Real-time status updates
 */

import { TUI } from "./index"
import { VERSION, init, shutdown, isInitialized } from "../index"
import { Beads } from "../beads"
import { Telemetry } from "../telemetry"
import * as readline from "readline"

// =============================================================================
// CONSTANTS
// =============================================================================

const LOGO = [
  "       ██████╗ ██████╗ ██████╗ ██████╗ ██╗  ██╗",
  "      ██╔════╝██╔═══██╗██╔══██╗╚════██╗╚██╗██╔╝",
  "      ██║     ██║   ██║██║  ██║ █████╔╝ ╚███╔╝ ",
  "      ██║     ██║   ██║██║  ██║ ╚═══██╗ ██╔██╗ ",
  "      ╚██████╗╚██████╔╝██████╔╝██████╔╝██╔╝ ██╗",
  "       ╚═════╝ ╚═════╝ ╚═════╝ ╚═════╝ ╚═╝  ╚═╝",
]

const MINI_LOGO = "cod3x"

const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
  gray: "\x1b[90m",
  bgBlue: "\x1b[44m",
  bgGray: "\x1b[100m",
} as const

// ANSI escape sequences
const ESC = {
  clearScreen: "\x1b[2J",
  moveTo: (row: number, col: number) => `\x1b[${row};${col}H`,
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
  altScreen: "\x1b[?1049h",
  mainScreen: "\x1b[?1049l",
} as const

// =============================================================================
// TYPES
// =============================================================================

interface MenuItem {
  key: string
  label: string
  description: string
  action: () => Promise<void> | void
}

interface AppState {
  selectedIndex: number
  activeRuns: number
  openBeads: number
  lastRefresh: Date
  inputMode: "menu" | "prompt"
  promptBuffer: string
  statusMessage: string
  isRunning: boolean
}

// =============================================================================
// TUI APP
// =============================================================================

export class TUIApp {
  private state: AppState
  private rl: readline.Interface | null = null
  private refreshTimer: ReturnType<typeof setInterval> | null = null
  private width: number = 80
  private height: number = 24
  private cwd: string

  private menuItems: MenuItem[] = [
    {
      key: "d",
      label: "Dispatch",
      description: "Submit a task for AI execution",
      action: () => this.enterPromptMode("dispatch"),
    },
    {
      key: "s",
      label: "Speculate",
      description: "Run task with multiple agents",
      action: () => this.enterPromptMode("speculate"),
    },
    {
      key: "g",
      label: "Gates",
      description: "Run quality gates (pytest, mypy, ruff)",
      action: () => this.runGates(),
    },
    {
      key: "b",
      label: "Beads",
      description: "View and manage work graph",
      action: () => this.showBeads(),
    },
    {
      key: "r",
      label: "Runs",
      description: "View active and recent rollouts",
      action: () => this.showRuns(),
    },
    {
      key: "h",
      label: "Help",
      description: "Show keyboard shortcuts and help",
      action: () => this.showHelp(),
    },
    {
      key: "q",
      label: "Quit",
      description: "Exit cod3x",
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
      statusMessage: "",
      isRunning: false,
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
    this.refreshTimer = setInterval(() => this.refresh(), 1000)

    // Initial render
    await this.refresh()
    this.render()
  }

  private async cleanup(): Promise<void> {
    // Stop refresh loop
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
      this.refreshTimer = null
    }

    // Restore terminal
    process.stdout.write(ESC.showCursor + ESC.mainScreen)

    // Close readline
    if (this.rl) {
      this.rl.close()
      this.rl = null
    }

    // Shutdown cod3x
    if (isInitialized()) {
      await shutdown()
    }
  }

  private updateTerminalSize(): void {
    this.width = process.stdout.columns || 80
    this.height = process.stdout.rows || 24
  }

  private setupInput(): void {
    // Enable raw mode for keyboard input
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true)
    }
    process.stdin.resume()
    process.stdin.setEncoding("utf8")

    process.stdin.on("data", (key: string) => {
      this.handleInput(key)
    })

    // Handle resize
    process.stdout.on("resize", () => {
      this.updateTerminalSize()
      this.render()
    })
  }

  // ===========================================================================
  // INPUT HANDLING
  // ===========================================================================

  private handleInput(key: string): void {
    // Handle Ctrl+C always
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
    // Arrow keys
    if (key === "\x1b[A" || key === "k") {
      // Up
      this.state.selectedIndex = Math.max(0, this.state.selectedIndex - 1)
      this.render()
    } else if (key === "\x1b[B" || key === "j") {
      // Down
      this.state.selectedIndex = Math.min(
        this.menuItems.length - 1,
        this.state.selectedIndex + 1
      )
      this.render()
    } else if (key === "\r" || key === " ") {
      // Enter or Space - activate selection
      const item = this.menuItems[this.state.selectedIndex]
      item.action()
    } else {
      // Check for hotkey
      const item = this.menuItems.find(
        (m) => m.key.toLowerCase() === key.toLowerCase()
      )
      if (item) {
        item.action()
      }
    }
  }

  private handlePromptInput(key: string): void {
    // Escape - cancel
    if (key === "\x1b" || key === "\x1b\x1b") {
      this.state.inputMode = "menu"
      this.state.promptBuffer = ""
      this.render()
      return
    }

    // Enter - submit
    if (key === "\r") {
      this.submitPrompt()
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

    // Regular character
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

    // Header
    output += this.renderHeader()

    // Status bar
    output += this.renderStatusBar()

    // Main content
    if (this.state.inputMode === "prompt") {
      output += this.renderPromptMode()
    } else {
      output += this.renderMenu()
    }

    // Footer
    output += this.renderFooter()

    process.stdout.write(output)
  }

  private renderHeader(): string {
    const centerPad = Math.max(0, Math.floor((this.width - 46) / 2))
    const pad = " ".repeat(centerPad)

    let header = "\n"
    for (const line of LOGO) {
      header += `${pad}${COLORS.cyan}${line}${COLORS.reset}\n`
    }
    header += `${pad}${COLORS.dim}AI Coding Agent Orchestrator v${VERSION}${COLORS.reset}\n`
    header += "\n"

    return header
  }

  private renderStatusBar(): string {
    const line = "─".repeat(this.width - 2)
    let status = `${COLORS.dim}${line}${COLORS.reset}\n`

    // Status items
    const items = [
      `${COLORS.green}●${COLORS.reset} Active: ${this.state.activeRuns}`,
      `${COLORS.blue}●${COLORS.reset} Beads: ${this.state.openBeads}`,
      `${COLORS.gray}●${COLORS.reset} ${this.state.lastRefresh.toLocaleTimeString()}`,
    ]

    status += ` ${items.join("  │  ")}\n`
    status += `${COLORS.dim}${line}${COLORS.reset}\n\n`

    return status
  }

  private renderMenu(): string {
    let menu = ""

    for (let i = 0; i < this.menuItems.length; i++) {
      const item = this.menuItems[i]
      const isSelected = i === this.state.selectedIndex
      const prefix = isSelected ? `${COLORS.cyan}▶${COLORS.reset}` : " "
      const highlight = isSelected ? COLORS.bold : ""
      const keyColor = COLORS.yellow

      menu += `  ${prefix} ${keyColor}[${item.key}]${COLORS.reset} ${highlight}${item.label}${COLORS.reset}\n`
      if (isSelected) {
        menu += `       ${COLORS.dim}${item.description}${COLORS.reset}\n`
      }
    }

    menu += "\n"

    // Status message
    if (this.state.statusMessage) {
      menu += `  ${this.state.statusMessage}\n`
    }

    return menu
  }

  private renderPromptMode(): string {
    const action =
      this.state.selectedIndex === 0
        ? "dispatch"
        : this.state.selectedIndex === 1
          ? "speculate"
          : "dispatch"

    let content = `\n  ${COLORS.cyan}Enter prompt for ${action}:${COLORS.reset}\n\n`
    content += `  ${COLORS.dim}>${COLORS.reset} ${this.state.promptBuffer}${COLORS.bgGray} ${COLORS.reset}\n\n`
    content += `  ${COLORS.dim}Press Enter to submit, Escape to cancel${COLORS.reset}\n`

    return content
  }

  private renderFooter(): string {
    const line = "─".repeat(this.width - 2)
    let footer = `${COLORS.dim}${line}${COLORS.reset}\n`

    const shortcuts =
      this.state.inputMode === "prompt"
        ? "Enter: Submit │ Esc: Cancel │ Ctrl+C: Quit"
        : "↑/↓ or j/k: Navigate │ Enter: Select │ q: Quit"

    footer += ` ${COLORS.dim}${shortcuts}${COLORS.reset}\n`

    return footer
  }

  // ===========================================================================
  // DATA REFRESH
  // ===========================================================================

  private async refresh(): Promise<void> {
    try {
      // Get active runs
      const active = Telemetry.getActive()
      this.state.activeRuns = active.length

      // Get open beads
      const beads = await Beads.query({ status: "open", limit: 100 })
      this.state.openBeads = beads.length

      this.state.lastRefresh = new Date()

      if (this.state.inputMode === "menu") {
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
    this.state.selectedIndex = action === "dispatch" ? 0 : 1
    this.render()
  }

  private async submitPrompt(): Promise<void> {
    const prompt = this.state.promptBuffer.trim()
    if (!prompt) {
      this.state.inputMode = "menu"
      this.render()
      return
    }

    const action = this.state.selectedIndex === 0 ? "dispatch" : "speculate"

    // Show status
    this.state.statusMessage = `${COLORS.cyan}⠋${COLORS.reset} ${action === "dispatch" ? "Dispatching" : "Running speculation"}...`
    this.state.inputMode = "menu"
    this.state.isRunning = true
    this.render()

    try {
      const { executeTool } = await import("../tools")
      const context = { cwd: this.cwd, projectId: "default" }

      if (action === "dispatch") {
        await executeTool("dispatch", { prompt }, context)
        this.state.statusMessage = `${COLORS.green}✓${COLORS.reset} Task dispatched successfully`
      } else {
        await executeTool("speculate", { prompt }, context)
        this.state.statusMessage = `${COLORS.green}✓${COLORS.reset} Speculation completed`
      }
    } catch (err) {
      this.state.statusMessage = `${COLORS.red}✗${COLORS.reset} Error: ${err}`
    }

    this.state.isRunning = false
    this.state.promptBuffer = ""
    this.render()

    // Clear status message after delay
    setTimeout(() => {
      this.state.statusMessage = ""
      this.render()
    }, 5000)
  }

  private async runGates(): Promise<void> {
    this.state.statusMessage = `${COLORS.cyan}⠋${COLORS.reset} Running quality gates...`
    this.render()

    try {
      const { executeTool } = await import("../tools")
      const context = { cwd: this.cwd, projectId: "default" }
      const result = (await executeTool("gate", { directory: this.cwd }, context)) as {
        success: boolean
        score: number
      }

      if (result.success) {
        this.state.statusMessage = `${COLORS.green}✓${COLORS.reset} All gates passed (${result.score}/100)`
      } else {
        this.state.statusMessage = `${COLORS.red}✗${COLORS.reset} Gates failed (${result.score}/100)`
      }
    } catch (err) {
      this.state.statusMessage = `${COLORS.red}✗${COLORS.reset} Error: ${err}`
    }

    this.render()

    setTimeout(() => {
      this.state.statusMessage = ""
      this.render()
    }, 5000)
  }

  private async showBeads(): Promise<void> {
    // Exit TUI temporarily to show beads
    await this.cleanup()

    console.log(TUI.header("Beads - Work Graph"))
    console.log("")

    try {
      const beads = await Beads.query({ limit: 20 })

      if (beads.length === 0) {
        console.log(TUI.info("No issues found"))
      } else {
        for (const bead of beads) {
          const status = TUI.formatStatus(
            bead.status === "open"
              ? "pending"
              : bead.status === "in_progress"
                ? "executing"
                : bead.status === "completed"
                  ? "completed"
                  : "cancelled"
          )
          console.log(`  ${bead.id} ${status} ${bead.title}`)
        }
      }
    } catch (err) {
      console.log(TUI.error(`Error: ${err}`))
    }

    console.log("")
    console.log(TUI.dim("Press any key to return..."))

    await this.waitForKey()
    await this.start()
  }

  private async showRuns(): Promise<void> {
    // Exit TUI temporarily to show runs
    await this.cleanup()

    console.log(TUI.header("Active Rollouts"))
    console.log("")

    try {
      const active = Telemetry.getActive()

      if (active.length === 0) {
        console.log(TUI.info("No active rollouts"))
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
      console.log(TUI.error(`Error: ${err}`))
    }

    console.log("")
    console.log(TUI.dim("Press any key to return..."))

    await this.waitForKey()
    await this.start()
  }

  private async showHelp(): Promise<void> {
    // Exit TUI temporarily to show help
    await this.cleanup()

    console.log(TUI.header("cod3x Help"))
    console.log("")
    console.log(`${COLORS.bold}Keyboard Shortcuts${COLORS.reset}`)
    console.log("")
    console.log("  ↑/↓ or j/k    Navigate menu")
    console.log("  Enter/Space   Select item")
    console.log("  d             Quick dispatch")
    console.log("  s             Quick speculate")
    console.log("  g             Run gates")
    console.log("  b             View beads")
    console.log("  r             View runs")
    console.log("  q             Quit")
    console.log("  Ctrl+C        Force quit")
    console.log("")
    console.log(`${COLORS.bold}Commands${COLORS.reset}`)
    console.log("")
    console.log("  cod3x                 Open TUI")
    console.log("  cod3x dispatch <p>    Dispatch task")
    console.log("  cod3x speculate <p>   Run speculation")
    console.log("  cod3x gate [gates]    Run quality gates")
    console.log("  cod3x beads <cmd>     Manage work graph")
    console.log("  cod3x status          Show status")
    console.log("  cod3x help            Show CLI help")
    console.log("")
    console.log(TUI.dim("Press any key to return..."))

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
