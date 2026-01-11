/**
 * Agent domain contracts shared between the Elysia API and Out-of-Scope.
 * Dates are represented as ISO strings for client/server interoperability.
 */

// ─────────────────────────────────────────────────────────────
// Conversation enums
// ─────────────────────────────────────────────────────────────

export type ConversationIntent =
  | "EXPLAIN_CONCEPT"
  | "GENERATE_QUIZ"
  | "REVIEW_SESSION"
  | "PLAN_WEEK"
  | "GENERAL";

export type ConversationMode = "SOCRATIC" | "DIRECT" | "EXAM_SIM";

export type ConversationStatus = "active" | "archived";

// ─────────────────────────────────────────────────────────────
// Message enums
// ─────────────────────────────────────────────────────────────

export type MessageRole = "user" | "assistant" | "system";

// ─────────────────────────────────────────────────────────────
// Recommendation enums
// ─────────────────────────────────────────────────────────────

export type RecommendationType =
  | "ADD_MISSION"
  | "ADD_MISSION_ITEM"
  | "SCHEDULE_BLOCK"
  | "ADJUST_DIFFICULTY"
  | "REVIEW_TOPIC";

export type RecommendationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "MODIFIED"
  | "REJECTED"
  | "EXPIRED";

// ─────────────────────────────────────────────────────────────
// Prompt type enum
// ─────────────────────────────────────────────────────────────

export type PromptType =
  | "TUTOR"
  | "RECOMMENDER"
  | "RAG_QUERY"
  | "PLANNER"
  | "GENERAL";

// ─────────────────────────────────────────────────────────────
// Conversation
// ─────────────────────────────────────────────────────────────

export interface Conversation {
  id: string;
  userId: string;
  title: string | null;
  status: ConversationStatus;
  intent: ConversationIntent | null;
  mode: ConversationMode | null;
  sessionId: string | null;
  topicId: string | null;
  objectiveId: string | null;
  studyPlanId: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─────────────────────────────────────────────────────────────
// Message
// ─────────────────────────────────────────────────────────────

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  metadata: unknown | null;
  createdAt: string;
}

// ─────────────────────────────────────────────────────────────
// LLM Call
// ─────────────────────────────────────────────────────────────

export interface LLMCall {
  id: string;
  userId: string;
  conversationId: string | null;
  messageId: string | null;
  modelName: string;
  promptType: PromptType;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  toolInvocations: unknown | null;
  createdAt: string;
}

export interface LLMStats {
  totalCalls: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalLatencyMs: number;
  averageLatencyMs: number;
}

// ─────────────────────────────────────────────────────────────
// Recommendation
// ─────────────────────────────────────────────────────────────

export interface Recommendation {
  id: string;
  userId: string;
  conversationId: string | null;
  type: RecommendationType;
  payload: unknown;
  status: RecommendationStatus;
  studyPlanId: string | null;
  missionItemId: string | null;
  topicId: string | null;
  objectiveId: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

// ─────────────────────────────────────────────────────────────
// Request types
// ─────────────────────────────────────────────────────────────

export interface StartConversationRequest {
  intent?: ConversationIntent;
  mode?: ConversationMode;
  title?: string;
  missionId?: string;
  topicId?: string;
  objectiveId?: string;
  sessionId?: string;
}

export interface UpdateConversationRequest {
  title?: string;
  status?: ConversationStatus;
  intent?: ConversationIntent;
  mode?: ConversationMode;
}

export interface SendMessageRequest {
  content: string;
}

// ─────────────────────────────────────────────────────────────
// Response types
// ─────────────────────────────────────────────────────────────

export interface SendMessageResponse {
  userMessage: Message;
  assistantMessage: Message;
  llmCall: {
    id: string;
    modelName: string;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
  };
}

export interface AcceptRecommendationResponse {
  recommendation: Recommendation;
  applied: {
    success: boolean;
    message: string;
    createdId?: string;
  };
}

