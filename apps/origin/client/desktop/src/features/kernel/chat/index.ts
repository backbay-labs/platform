/**
 * Kernel Agent Chat Module
 *
 * Conversational interface for kernel orchestration.
 */

export { KernelAgentChat } from "./KernelAgentChat";
export {
  KernelAgentCapsuleContent,
  type KernelAgentCapsuleData,
} from "./KernelAgentCapsule";
export { useKernelAgent } from "./useKernelAgent";
export { buildKernelSystemPrompt, buildCompactContext } from "./systemPrompt";
export { parseActionsFromResponse, executeAction, executeActions } from "./actionParser";
export {
  DEFAULT_KERNEL_CHAT_STATE,
  type KernelChatMessage,
  type KernelChatAction,
  type KernelChatActionType,
  type KernelChatState,
  type KernelAgentContext,
  type KernelAgentCallbacks,
  type UseKernelAgentOptions,
  type UseKernelAgentReturn,
} from "./types";
