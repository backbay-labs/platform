/**
 * Kernel Agent Chat Types
 *
 * Type definitions for the conversational kernel orchestration interface.
 */

export interface KernelChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  /** Actions parsed from assistant response */
  actions?: KernelChatAction[];
  /** Whether this message is currently streaming */
  streaming?: boolean;
}

export type KernelChatActionType =
  | "run_issue"
  | "run_once"
  | "run_watch"
  | "stop"
  | "restart_issue"
  | "select_issue";

export interface KernelChatAction {
  type: KernelChatActionType;
  issueId?: string;
  executed: boolean;
  result?: "success" | "error";
  error?: string;
}

export interface KernelChatState {
  messages: KernelChatMessage[];
  enabled: boolean;
}

/** Default chat state */
export const DEFAULT_KERNEL_CHAT_STATE: KernelChatState = {
  messages: [],
  enabled: true,
};

export interface KernelAgentCallbacks {
  onRunOnce: () => Promise<void> | void;
  onRunWatch: () => Promise<void> | void;
  onStop: () => Promise<void> | void;
  onRunIssue: (issueId: string) => Promise<void> | void;
  onRestartIssue: (issueId: string) => Promise<void> | void;
  onSelectIssue?: (issueId: string) => void;
  onCancelIssue?: (issueId: string) => Promise<void> | void;
}

export interface KernelAgentContext {
  issues: Array<{
    id: string;
    title: string;
    status: string;
    ready?: boolean;
    tags?: string[];
    dkToolHint?: string | null;
  }>;
  workcells: Array<{
    id: string;
    issueId?: string;
    proofStatus?: string;
    toolchain?: string;
  }>;
  events: Array<{
    type: string;
    timestamp?: string;
    message?: string;
    issueId?: string;
  }>;
  cockpit: {
    runMode?: string;
    isRunning?: boolean;
    parallelism: number;
    speculateEnabled: boolean;
    autoRetry?: boolean;
  };
  kernelState?: "idle" | "running";
}

/** Generate a unique message ID */
export function generateMessageId(): string {
  return "msg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
}

/** Create a new chat message */
export function createChatMessage(
  role: KernelChatMessage["role"],
  content: string,
  actions?: KernelChatAction[]
): KernelChatMessage {
  return {
    id: generateMessageId(),
    role,
    content,
    timestamp: Date.now(),
    actions,
  };
}

/** Options for the useKernelAgent hook */
export interface UseKernelAgentOptions extends KernelAgentCallbacks {
  messages: KernelChatMessage[];
  onSaveMessages: (messages: KernelChatMessage[]) => void;
  context: KernelAgentContext;
  model?: string;
}

/** Return value from useKernelAgent hook */
export interface UseKernelAgentReturn {
  messages: KernelChatMessage[];
  sendMessage: (content: string) => Promise<void>;
  isStreaming: boolean;
  error: string | null;
  clearError: () => void;
}
