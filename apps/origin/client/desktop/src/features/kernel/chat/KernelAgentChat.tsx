/**
 * KernelAgentChat Component
 *
 * Conversational interface for kernel orchestration.
 * Allows users to query status and control the kernel through chat.
 */

import React, { useState, useRef, useEffect } from "react";
import type {
  KernelChatMessage,
  KernelAgentContext,
  KernelAgentCallbacks,
  KernelChatState,
} from "./types";
import { DEFAULT_KERNEL_CHAT_STATE } from "./types";
import { useKernelAgent } from "./useKernelAgent";

interface KernelAgentChatProps extends KernelAgentCallbacks {
  /** Current chat state (messages + enabled) */
  chatState: KernelChatState;
  /** Callback to save updated chat state */
  onSaveChatState: (state: KernelChatState) => void;
  /** Kernel context for prompt building */
  context: KernelAgentContext;
  /** Optional class name */
  className?: string;
}

/**
 * Render an action badge showing what action was executed.
 */
function ActionBadge({ action }: { action: NonNullable<KernelChatMessage["actions"]>[0] }) {
  const statusIcon = action.executed
    ? action.result === "success"
      ? "check"
      : "x"
    : "pending";

  const statusClass =
    action.result === "success"
      ? "kernel-chat-action--success"
      : action.result === "error"
        ? "kernel-chat-action--error"
        : "";

  return (
    <span className={`kernel-chat-action ${statusClass}`}>
      <span className="kernel-chat-action__type">{action.type.replace(/_/g, " ")}</span>
      {action.issueId && (
        <span className="kernel-chat-action__id">{action.issueId.slice(0, 8)}</span>
      )}
      <span className={`kernel-chat-action__status kernel-chat-action__status--${statusIcon}`} />
    </span>
  );
}

/**
 * Render a chat message.
 */
function ChatMessage({ message }: { message: KernelChatMessage }) {
  const roleLabel =
    message.role === "user"
      ? "You"
      : message.role === "assistant"
        ? "Kernel Agent"
        : "System";

  return (
    <div className={`kernel-chat-message kernel-chat-message--${message.role}`}>
      <div className="kernel-chat-message__header">
        <span className="kernel-chat-message__role">{roleLabel}</span>
        <span className="kernel-chat-message__time">
          {new Date(message.timestamp).toLocaleTimeString()}
        </span>
      </div>
      <div className="kernel-chat-message__content">{message.content}</div>
      {message.actions && message.actions.length > 0 && (
        <div className="kernel-chat-message__actions">
          {message.actions.map((action, idx) => (
            <ActionBadge key={idx} action={action} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Main chat component.
 */
export function KernelAgentChat({
  chatState,
  onSaveChatState,
  context,
  className = "",
  onRunOnce,
  onRunWatch,
  onStop,
  onRunIssue,
  onRestartIssue,
  onCancelIssue,
}: KernelAgentChatProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Use default state if not provided
  const effectiveState = chatState ?? DEFAULT_KERNEL_CHAT_STATE;

  // Save messages callback
  const handleSaveMessages = (messages: KernelChatMessage[]) => {
    onSaveChatState({
      ...effectiveState,
      messages,
    });
  };

  // Agent hook
  const { messages, sendMessage, isStreaming, error, clearError } = useKernelAgent({
    messages: effectiveState.messages,
    onSaveMessages: handleSaveMessages,
    context,
    onRunOnce,
    onRunWatch,
    onStop,
    onRunIssue,
    onRestartIssue,
    onCancelIssue,
  });

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle submit
  const handleSubmit = async () => {
    if (!input.trim() || isStreaming) return;
    const content = input.trim();
    setInput("");
    await sendMessage(content);
  };

  // Handle key down
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Clear chat
  const handleClear = () => {
    onSaveChatState({
      ...effectiveState,
      messages: [],
    });
    clearError();
  };

  return (
    <div className={`kernel-agent-chat ${className}`}>
      <div className="kernel-agent-chat__header">
        <div className="kernel-agent-chat__title">
          <span className="kernel-agent-chat__icon">ai</span>
          <span>Kernel Agent</span>
        </div>
        <div className="kernel-agent-chat__actions">
          <button
            className="kernel-agent-chat__btn"
            onClick={handleClear}
            title="Clear chat"
            disabled={messages.length === 0}
          >
            clear
          </button>
        </div>
      </div>

      <div className="kernel-agent-chat__messages">
        {messages.length === 0 && (
          <div className="kernel-agent-chat__empty">
            <p className="kernel-agent-chat__empty-title">Kernel Agent</p>
            <p className="kernel-agent-chat__empty-text">
              Ask about kernel status or give commands like "run the kernel" or "restart issue abc123"
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {isStreaming && (
          <div className="kernel-chat-message kernel-chat-message--assistant kernel-chat-message--streaming">
            <div className="kernel-chat-message__typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {error && (
          <div className="kernel-agent-chat__error">
            <span>{error}</span>
            <button onClick={clearError}>dismiss</button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="kernel-agent-chat__input-area">
        <textarea
          ref={inputRef}
          className="kernel-agent-chat__input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about status or give commands..."
          rows={2}
          disabled={isStreaming}
        />
        <button
          className="kernel-agent-chat__send"
          onClick={handleSubmit}
          disabled={!input.trim() || isStreaming}
        >
          {isStreaming ? "..." : "send"}
        </button>
      </div>
    </div>
  );
}

export default KernelAgentChat;
