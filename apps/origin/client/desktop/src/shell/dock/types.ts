/**
 * Dock System Types
 *
 * Adapted from the web app's dock system for desktop-specific use cases.
 * Capsules can hold: terminal output, kernel events, artifact preview, inspectors.
 */

export type CapsuleKind =
  | "output"        // Job/run output
  | "events"        // Kernel events feed
  | "artifact"      // Artifact preview
  | "inspector"     // Workcell/issue inspector
  | "terminal"      // Terminal session popup
  | "action"        // Agent decision/question requiring user response
  | "chat"          // Chat/messaging capsule
  | "social"        // Social/connections capsule
  | "season_pass"   // Season pass progress/challenges
  | "kernel_agent"; // Kernel orchestration chat with executable actions

// Action types for agent decisions
export type ActionPriority = "critical" | "high" | "normal" | "low";
export type ActionType = "decision" | "question" | "approval" | "input" | "review";

export interface AgentAction {
  id: string;
  type: ActionType;
  priority: ActionPriority;
  title: string;
  description: string;
  agentId: string;
  agentName: string;
  options?: ActionOption[];
  inputSchema?: Record<string, unknown>;
  timeout?: number;          // Deadline in ms
  createdAt: string;
  context?: Record<string, unknown>;
}

export interface ActionOption {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  variant?: "default" | "primary" | "destructive";
}

// Chat types
export interface ChatMessage {
  id: string;
  role: "user" | "agent" | "system";
  content: string;
  timestamp: string;
  agentId?: string;
  agentName?: string;
}

export interface ChatChannel {
  id: string;
  name: string;
  type: "direct" | "group" | "broadcast";
  unreadCount: number;
  lastMessage?: ChatMessage;
  participants?: string[];
}

export type CapsuleViewMode = "compact" | "expanded" | "fullView" | "collapsed";

export interface DockCapsuleState {
  id: string;
  kind: CapsuleKind;
  title: string;
  subtitle?: string;
  badgeCount?: number;

  // Data identifiers
  sourceId?: string;     // e.g. runId, issueId, artifactPath
  sourceData?: unknown;  // Additional data for rendering

  // UI State
  viewMode: CapsuleViewMode;
  isMinimized: boolean;
  isPinned: boolean;

  // Position (for future drag support)
  position?: { x: number; y: number };
}

export interface CapsuleTabState {
  id: string;
  capsuleId: string;
  kind: CapsuleKind;
  title: string;
  badgeCount?: number;
  isMinimized: boolean;
}

// Session rail item (active runs, terminals)
export interface SessionItem {
  id: string;
  kind: "run" | "terminal" | "build";
  title: string;
  status?: "idle" | "running" | "success" | "error";
  progress?: number;
  route?: string;
}

// Dock shelf modes
export type ShelfMode = "events" | "output" | "artifacts";

export interface ShelfState {
  isOpen: boolean;
  mode: ShelfMode | null;
}

// Capsule content renderers
export interface CapsuleContentProps {
  capsule: DockCapsuleState;
  isExpanded: boolean;
}
