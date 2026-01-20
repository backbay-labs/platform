import { t } from "elysia";

// -----------------------------------------------------------------------------
// Agent State (for GlyphAvatar)
// -----------------------------------------------------------------------------

export const AgentStateSchema = t.Union([
  t.Literal("idle"),
  t.Literal("listening"),
  t.Literal("thinking"),
  t.Literal("speaking"),
  t.Literal("error"),
]);

export type AgentState = "idle" | "listening" | "thinking" | "speaking" | "error";

export const AgentMoodSchema = t.Union([
  t.Literal("neutral"),
  t.Literal("positive"),
  t.Literal("concerned"),
  t.Literal("alert"),
]);

export type AgentMood = "neutral" | "positive" | "concerned" | "alert";

// -----------------------------------------------------------------------------
// Message Role
// -----------------------------------------------------------------------------

export const MessageRoleSchema = t.Union([
  t.Literal("user"),
  t.Literal("assistant"),
  t.Literal("system"),
]);

export type MessageRole = "user" | "assistant" | "system";

// -----------------------------------------------------------------------------
// Agent Message
// -----------------------------------------------------------------------------

export const AgentMessageSchema = t.Object({
  id: t.String(),
  sessionId: t.String(),
  role: MessageRoleSchema,
  content: t.String(),
  createdAt: t.String(),
  metadata: t.Optional(t.Object({
    toolCalls: t.Optional(t.Array(t.Object({
      id: t.String(),
      name: t.String(),
      args: t.Record(t.String(), t.Any()),
      result: t.Optional(t.Any()),
    }))),
    thinking: t.Optional(t.String()),
    tokens: t.Optional(t.Object({
      input: t.Number(),
      output: t.Number(),
    })),
  })),
});

export type AgentMessage = {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  metadata?: {
    toolCalls?: Array<{
      id: string;
      name: string;
      args: Record<string, unknown>;
      result?: unknown;
    }>;
    thinking?: string;
    tokens?: {
      input: number;
      output: number;
    };
  };
};

// -----------------------------------------------------------------------------
// Agent Session
// -----------------------------------------------------------------------------

export const AgentSessionSchema = t.Object({
  id: t.String(),
  title: t.Optional(t.String()),
  agentState: AgentStateSchema,
  agentMood: AgentMoodSchema,
  createdAt: t.String(),
  updatedAt: t.String(),
  messageCount: t.Number(),
  metadata: t.Optional(t.Record(t.String(), t.Any())),
});

export type AgentSession = {
  id: string;
  title?: string;
  agentState: AgentState;
  agentMood: AgentMood;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  metadata?: Record<string, unknown>;
};

// -----------------------------------------------------------------------------
// SSE Events
// -----------------------------------------------------------------------------

export const AgentEventTypeSchema = t.Union([
  t.Literal("session:created"),
  t.Literal("session:updated"),
  t.Literal("session:deleted"),
  t.Literal("message:created"),
  t.Literal("message:delta"),
  t.Literal("state:changed"),
]);

export type AgentEventType =
  | "session:created"
  | "session:updated"
  | "session:deleted"
  | "message:created"
  | "message:delta"
  | "state:changed";

export type AgentEvent =
  | { type: "session:created"; session: AgentSession }
  | { type: "session:updated"; session: AgentSession }
  | { type: "session:deleted"; sessionId: string }
  | { type: "message:created"; message: AgentMessage }
  | { type: "message:delta"; sessionId: string; messageId: string; delta: string }
  | { type: "state:changed"; sessionId: string; state: AgentState; mood: AgentMood };

// -----------------------------------------------------------------------------
// Request Schemas
// -----------------------------------------------------------------------------

export const SessionIdParamSchema = t.Object({ sessionId: t.String() });
export const MessageIdParamSchema = t.Object({ sessionId: t.String(), messageId: t.String() });

export const CreateSessionSchema = t.Object({
  title: t.Optional(t.String()),
  metadata: t.Optional(t.Record(t.String(), t.Any())),
});

export type CreateSessionInput = {
  title?: string;
  metadata?: Record<string, unknown>;
};

export const SendMessageSchema = t.Object({
  content: t.String({ minLength: 1 }),
});

export type SendMessageInput = {
  content: string;
};

export const ListMessagesQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  before: t.Optional(t.String()),
});
