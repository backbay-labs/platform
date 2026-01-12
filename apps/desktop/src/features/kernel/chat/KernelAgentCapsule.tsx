/**
 * KernelAgentCapsule - Dock-integrated kernel chat
 *
 * A specialized capsule content renderer for the kernel agent chat.
 * Provides more space and better UX than the sidebar widget version.
 *
 * Features:
 * - Full chat interface with input
 * - Action badges for executed commands
 * - Streaming indicator
 * - Keyboard shortcuts (Enter to send)
 */

import React, { useState, useRef, useEffect, useCallback } from "react";
import type { DockCapsuleState } from "@/shell/dock/types";
import type {
  KernelChatMessage,
  KernelChatState,
  KernelAgentContext,
  KernelAgentCallbacks,
} from "./types";
import { useKernelAgent } from "./useKernelAgent";

// =============================================================================
// Types
// =============================================================================

/**
 * Data stored in the capsule's sourceData field.
 */
export interface KernelAgentCapsuleData {
  /** Chat state (messages, enabled) */
  chatState: KernelChatState;
  /** Kernel context for prompt building */
  context: KernelAgentContext;
  /** Callbacks for kernel actions */
  callbacks: KernelAgentCallbacks;
  /** Callback to save updated chat state */
  onSaveChatState: (state: KernelChatState) => void;
}

interface KernelAgentCapsuleContentProps {
  capsule: DockCapsuleState;
}

// =============================================================================
// Action Badge
// =============================================================================

function ActionBadge({ action }: { action: NonNullable<KernelChatMessage["actions"]>[0] }) {
  const statusIcon = action.executed
    ? action.result === "success"
      ? "check"
      : "x"
    : "pending";

  const statusClass =
    action.result === "success"
      ? "ka-action--success"
      : action.result === "error"
        ? "ka-action--error"
        : "";

  return (
    <span className={`ka-action ${statusClass}`}>
      <span className="ka-action__type">{action.type.replace(/_/g, " ")}</span>
      {action.issueId && (
        <span className="ka-action__id">{action.issueId.slice(0, 8)}</span>
      )}
      <span className={`ka-action__status ka-action__status--${statusIcon}`} />
    </span>
  );
}

// =============================================================================
// Chat Message
// =============================================================================

function ChatMessage({ message }: { message: KernelChatMessage }) {
  const roleLabel =
    message.role === "user"
      ? "You"
      : message.role === "assistant"
        ? "Kernel"
        : "System";

  return (
    <div className={`ka-message ka-message--${message.role}`}>
      <div className="ka-message__header">
        <span className="ka-message__role">{roleLabel}</span>
        <span className="ka-message__time">
          {new Date(message.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
      <div className="ka-message__content">{message.content}</div>
      {message.actions && message.actions.length > 0 && (
        <div className="ka-message__actions">
          {message.actions.map((action, idx) => (
            <ActionBadge key={idx} action={action} />
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function KernelAgentCapsuleContent({ capsule }: KernelAgentCapsuleContentProps) {
  const data = capsule.sourceData as KernelAgentCapsuleData | undefined;
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // If no data, show empty state
  if (!data) {
    return (
      <div className="ka-capsule ka-capsule--empty">
        <div className="ka-empty">
          <span className="ka-empty__icon">ai</span>
          <span className="ka-empty__text">Kernel agent not connected</span>
        </div>
      </div>
    );
  }

  const { chatState, context, callbacks, onSaveChatState } = data;

  // Save messages callback
  const handleSaveMessages = useCallback(
    (messages: KernelChatMessage[]) => {
      onSaveChatState({
        ...chatState,
        messages,
      });
    },
    [chatState, onSaveChatState]
  );

  // Agent hook
  const { messages, sendMessage, isStreaming, error, clearError } = useKernelAgent({
    messages: chatState.messages,
    onSaveMessages: handleSaveMessages,
    context,
    ...callbacks,
  });

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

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
      ...chatState,
      messages: [],
    });
    clearError();
  };

  // Stats from context
  const readyCount = context.issues.filter(
    (i) => i.status === "ready" || i.status === "open" || !i.status
  ).length;
  const runningCount = context.issues.filter((i) => i.status === "running").length;

  return (
    <div className="ka-capsule">
      {/* Context bar */}
      <div className="ka-context-bar">
        <span className="ka-context-stat">
          <span className="ka-context-stat__value">{readyCount}</span>
          <span className="ka-context-stat__label">ready</span>
        </span>
        <span className="ka-context-stat">
          <span className="ka-context-stat__value">{runningCount}</span>
          <span className="ka-context-stat__label">running</span>
        </span>
        <button
          className="ka-clear-btn"
          onClick={handleClear}
          title="Clear chat"
          disabled={messages.length === 0}
        >
          clear
        </button>
      </div>

      {/* Messages area */}
      <div className="ka-messages">
        {messages.length === 0 && (
          <div className="ka-empty-state">
            <p className="ka-empty-state__title">Kernel Agent</p>
            <p className="ka-empty-state__text">
              Ask about status or give commands like "run all ready issues" or
              "restart issue abc123"
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}

        {isStreaming && (
          <div className="ka-message ka-message--assistant ka-message--streaming">
            <div className="ka-typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {error && (
          <div className="ka-error">
            <span>{error}</span>
            <button onClick={clearError}>dismiss</button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="ka-input-area">
        <textarea
          ref={inputRef}
          className="ka-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about status or give commands..."
          rows={2}
          disabled={isStreaming}
        />
        <button
          className="ka-send-btn"
          onClick={handleSubmit}
          disabled={!input.trim() || isStreaming}
        >
          {isStreaming ? "..." : "send"}
        </button>
      </div>
    </div>
  );
}

export default KernelAgentCapsuleContent;
