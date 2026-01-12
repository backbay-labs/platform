/**
 * useKernelAgent Hook
 *
 * Manages kernel agent chat state, LLM communication, and action execution.
 * Uses Anthropic Claude API for conversational responses with action tags.
 */

import { useState, useCallback, useMemo } from "react";
import { useIntegration } from "@/features/integrations/context";
import type {
  KernelChatMessage,
  KernelAgentContext,
  KernelAgentCallbacks,
  UseKernelAgentReturn,
} from "./types";
import { buildKernelSystemPrompt } from "./systemPrompt";
import { parseActionsFromResponse, executeActions } from "./actionParser";

/**
 * Default model for kernel agent.
 * Using Sonnet for good balance of speed and capability.
 */
const DEFAULT_MODEL = "claude-sonnet-4-20250514";

/**
 * Max tokens for response.
 */
const MAX_TOKENS = 1024;

interface UseKernelAgentOptions extends KernelAgentCallbacks {
  messages: KernelChatMessage[];
  onSaveMessages: (messages: KernelChatMessage[]) => void;
  context: KernelAgentContext;
  model?: string;
}

/**
 * Create a unique message ID.
 */
function createMessageId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Create a chat message.
 */
function createMessage(
  role: "user" | "assistant" | "system",
  content: string,
  options?: {
    actions?: KernelChatMessage["actions"];
    streaming?: boolean;
  }
): KernelChatMessage {
  return {
    id: createMessageId(),
    role,
    content,
    timestamp: Date.now(),
    actions: options?.actions,
    streaming: options?.streaming,
  };
}

/**
 * Hook for kernel agent chat functionality.
 */
export function useKernelAgent(options: UseKernelAgentOptions): UseKernelAgentReturn {
  const {
    messages,
    onSaveMessages,
    context,
    model = DEFAULT_MODEL,
    onRunOnce,
    onRunWatch,
    onStop,
    onRunIssue,
    onRestartIssue,
    onCancelIssue,
  } = options;

  const { isConnected, getCredential } = useIntegration("anthropic");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Build system prompt from current context
  const systemPrompt = useMemo(
    () => buildKernelSystemPrompt(context),
    [context]
  );

  // Callbacks for action execution
  const callbacks: KernelAgentCallbacks = useMemo(
    () => ({
      onRunOnce,
      onRunWatch,
      onStop,
      onRunIssue,
      onRestartIssue,
      onCancelIssue,
    }),
    [onRunOnce, onRunWatch, onStop, onRunIssue, onRestartIssue, onCancelIssue]
  );

  /**
   * Send a message to the kernel agent.
   */
  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim()) return;

      // Check connection
      if (!isConnected) {
        setError("Anthropic integration not connected. Configure it in Settings.");
        return;
      }

      setError(null);
      setIsStreaming(true);

      // Add user message
      const userMessage = createMessage("user", content.trim());
      const updatedMessages = [...messages, userMessage];
      onSaveMessages(updatedMessages);

      try {
        // Get API key
        const apiKey = await getCredential("apiKey");
        if (!apiKey) {
          throw new Error("Anthropic API key not found");
        }

        // Prepare messages for API
        const apiMessages = updatedMessages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));

        // Call Anthropic API
        const response = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            max_tokens: MAX_TOKENS,
            system: systemPrompt,
            messages: apiMessages,
          }),
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.error?.message || `API error: HTTP ${response.status}`);
        }

        const data = await response.json();
        const rawContent = data.content?.[0]?.text || "";

        // Parse actions from response
        const { text: cleanContent, actions } = parseActionsFromResponse(rawContent);

        // Execute any actions
        if (actions.length > 0) {
          await executeActions(actions, callbacks);
        }

        // Create assistant message
        const assistantMessage = createMessage("assistant", cleanContent, {
          actions: actions.length > 0 ? actions : undefined,
        });

        // Save updated conversation
        onSaveMessages([...updatedMessages, assistantMessage]);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Failed to send message";
        setError(errorMessage);

        // Add error message to chat
        const errorMsg = createMessage("system", `Error: ${errorMessage}`);
        onSaveMessages([...updatedMessages, errorMsg]);
      } finally {
        setIsStreaming(false);
      }
    },
    [
      messages,
      onSaveMessages,
      isConnected,
      getCredential,
      model,
      systemPrompt,
      callbacks,
    ]
  );

  /**
   * Clear the error state.
   */
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    messages,
    sendMessage,
    isStreaming,
    error,
    clearError,
  };
}

export default useKernelAgent;
