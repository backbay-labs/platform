/**
 * Cyntra Kernel types for mobile app
 */

export type KernelStatus = "idle" | "running" | "error" | "offline";

export type ToolchainId = "codex" | "claude" | "opencode" | "crush";

export type WorkcellStatus = "idle" | "running" | "success" | "failed" | "killed";

export type GateStatus = "pending" | "passed" | "failed" | "skipped";

export interface Workcell {
  id: string;
  beadId: string;
  beadTitle: string;
  toolchain: ToolchainId;
  status: WorkcellStatus;
  branch: string;
  startedAt: string;
  elapsedSeconds: number;
  currentStep?: string;
}

export interface GateResult {
  name: string;
  status: GateStatus;
  message?: string;
}

export interface KernelRun {
  id: string;
  beadId: string;
  beadTitle: string;
  toolchain: ToolchainId;
  status: "running" | "success" | "failed";
  startedAt: string;
  endedAt?: string;
  gates: GateResult[];
}

export interface KernelState {
  status: KernelStatus;
  lastPingAt: string | null;
  activeWorkcells: Workcell[];
  pendingBeadsCount: number;
  recentRuns: KernelRun[];
  version?: string;
}

export type BeadStatus = "open" | "in_progress" | "done" | "blocked";
export type BeadPriority = "low" | "medium" | "high" | "critical";
export type BeadSize = "xs" | "s" | "m" | "l" | "xl";
export type BeadRisk = "low" | "medium" | "high";

export interface BeadSummary {
  id: string;
  title: string;
  status: BeadStatus;
  priority: BeadPriority;
  toolchainHint?: ToolchainId;
  tags: string[];
  createdAt: string;
}

export interface Bead {
  id: string;
  title: string;
  body?: string;
  status: BeadStatus;
  priority: BeadPriority;
  size?: BeadSize;
  risk?: BeadRisk;
  toolchainHint?: ToolchainId;
  tags: string[];
  labels: string[];
  createdAt: string;
  updatedAt: string;
  assignedWorkcell?: string;
  runCount: number;
  lastRunStatus?: "success" | "failed";
}

export const PRIORITY_ORDER: Record<BeadPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export const PRIORITY_COLORS: Record<BeadPriority, string> = {
  critical: "#ef4444",
  high: "#f97316",
  medium: "#eab308",
  low: "#6b7280",
};

export const STATUS_COLORS: Record<BeadStatus, string> = {
  open: "#3b82f6",
  in_progress: "#f59e0b",
  done: "#10b981",
  blocked: "#ef4444",
};

export const SIZE_LABELS: Record<BeadSize, string> = {
  xs: "XS",
  s: "S",
  m: "M",
  l: "L",
  xl: "XL",
};

export const TOOLCHAIN_LABELS: Record<ToolchainId, string> = {
  codex: "Codex",
  claude: "Claude",
  opencode: "OpenCode",
  crush: "Crush",
};

export const TOOLCHAIN_COLORS: Record<ToolchainId, string> = {
  codex: "#10b981",   // green
  claude: "#f59e0b",  // amber
  opencode: "#3b82f6", // blue
  crush: "#8b5cf6",   // purple
};
