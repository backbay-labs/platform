"use client";

/**
 * App-integrated CommsTool — Real chat using useChatRoom
 * Overrides the stub glia.comms tool with a real implementation
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, Send, Users } from "lucide-react";

import { useMissionRuntime, type MissionTool, type MissionToolRenderProps } from "@/compat/oos-stubs";
import { cn } from "@/lib/utils";
import { useChatRoom } from "@/hooks/useChatRoom";
import { getCurrentUser } from "@/lib/currentUser";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface CommsToolConfig {
  roomId?: string;
  currentUserId?: string;
  title?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tool Panel Component
// ─────────────────────────────────────────────────────────────────────────────

export function CommsToolPanel({ toolId, config, context }: MissionToolRenderProps) {
  const { dispatch } = useMissionRuntime();
  const currentUser = getCurrentUser();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Extract config or use defaults
  const toolConfig = config as CommsToolConfig | undefined;
  const roomId = toolConfig?.roomId ?? `mission:${context.runId}`;
  const currentUserId = toolConfig?.currentUserId ?? currentUser.id;
  const title = toolConfig?.title ?? context.definition.title ?? "Mission Chat";

  // Connect to chat room
  const {
    messages,
    participants,
    typing,
    isConnected,
    isConnecting,
    isLoading,
    sendMessage,
    setTyping,
  } = useChatRoom({
    roomId,
    kind: "mission",
    title,
    description: context.definition.description,
    currentUserId,
    loadOnMount: true,
    enabled: true,
  });

  // Draft state
  const [draft, setDraft] = useState("");

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle sending message
  const handleSend = useCallback(() => {
    if (!draft.trim()) return;

    sendMessage(draft.trim());
    setDraft("");

    // Emit tool event for step completion tracking
    dispatch({
      type: "tool/event",
      toolId,
      name: "comms/messageSent",
      data: { text: draft.trim() },
    });
  }, [draft, sendMessage, dispatch, toolId]);

  // Handle keydown for Enter to send
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handle typing indicator
  const handleDraftChange = (value: string) => {
    setDraft(value);
    setTyping(value.length > 0);
  };

  // Online participants
  const onlineCount = participants.filter((p) => p.presence === "online").length;

  // Format message time
  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="comms-tool flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Pod Chat</span>
          {isConnecting && (
            <span className="text-xs text-muted-foreground">(connecting...)</span>
          )}
        </div>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Users className="h-3 w-3" />
          <span>
            {isConnected
              ? `${onlineCount || participants.length} online`
              : "offline"}
          </span>
        </div>
      </div>

      {/* Participants */}
      {participants.length > 0 && (
        <div className="flex gap-1 border-b border-border/40 px-4 py-2 overflow-x-auto">
          {participants.map((p) => (
            <div
              key={p.userId}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2 py-1 text-xs whitespace-nowrap",
                p.presence === "online"
                  ? "bg-emerald-neon/10 text-emerald-neon"
                  : "bg-muted/40 text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  p.presence === "online" ? "bg-emerald-neon" : "bg-muted-foreground"
                )}
              />
              {p.userId}
              {p.userId === currentUserId && " (you)"}
            </div>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
        {isLoading && messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
            Loading messages...
          </div>
        )}

        {!isLoading && messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
            No messages yet. Start the conversation!
          </div>
        )}

        {messages.map((msg) => {
          const isMe = msg.senderId === currentUserId;
          const displayName = msg.senderId === currentUserId
            ? "You"
            : participants.find((p) => p.userId === msg.senderId)?.userId ?? msg.senderId;
          
          const messageText = msg.payload.type === "text"
            ? msg.payload.text
            : msg.payload.type === "system"
              ? msg.payload.text
              : JSON.stringify(msg.payload);

          return (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col gap-1",
                isMe ? "items-end" : "items-start"
              )}
            >
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium">{displayName}</span>
                <span>{formatTime(msg.createdAt)}</span>
              </div>
              <div
                className={cn(
                  "rounded-lg px-3 py-2 text-sm max-w-[80%]",
                  msg.payload.type === "system"
                    ? "bg-muted/40 text-muted-foreground italic"
                    : isMe
                      ? "bg-cyan-neon/20 text-cyan-neon"
                      : "bg-card/60 text-foreground"
                )}
              >
                {messageText}
              </div>
            </div>
          );
        })}

        {/* Typing indicators */}
        {typing.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {typing
              .filter((t) => t.userId !== currentUserId)
              .map((t) => t.userId)
              .join(", ")}{" "}
            is typing...
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border/40 p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => setTyping(false)}
            placeholder={isConnected ? "Type a message..." : "Connecting..."}
            disabled={!isConnected}
            className="flex-1 rounded-lg border border-border/40 bg-background/50 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-cyan-neon/40 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            onClick={handleSend}
            disabled={!draft.trim() || !isConnected}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-neon/20 text-cyan-neon hover:bg-cyan-neon/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tool Definition
// ─────────────────────────────────────────────────────────────────────────────

export const AppCommsTool: MissionTool = {
  id: "glia.comms",
  title: "Comms",
  description: "Chat with your pod members",
  icon: <MessageSquare className="h-4 w-4" />,
  Panel: CommsToolPanel,
  handlesEvents: true,
};

