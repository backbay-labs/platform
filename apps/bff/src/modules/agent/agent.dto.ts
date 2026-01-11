/**
 * Agent module DTOs.
 * Request/response schemas for agent endpoints.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Conversation schemas
// ─────────────────────────────────────────────────────────────

export const ConversationIntent = t.Union([
  t.Literal("EXPLAIN_CONCEPT"),
  t.Literal("GENERATE_QUIZ"),
  t.Literal("REVIEW_SESSION"),
  t.Literal("PLAN_WEEK"),
  t.Literal("GENERAL"),
]);

export const ConversationMode = t.Union([
  t.Literal("SOCRATIC"),
  t.Literal("DIRECT"),
  t.Literal("EXAM_SIM"),
]);

export const ConversationStatus = t.Union([
  t.Literal("active"),
  t.Literal("archived"),
]);

export const ConversationResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  title: t.Nullable(t.String()),
  status: t.String(),
  intent: t.Nullable(t.String()),
  mode: t.Nullable(t.String()),
  sessionId: t.Nullable(t.String()),
  topicId: t.Nullable(t.String()),
  objectiveId: t.Nullable(t.String()),
  studyPlanId: t.Nullable(t.String()),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

export const StartConversationRequest = t.Object({
  intent: t.Optional(t.String()),
  mode: t.Optional(t.String()),
  title: t.Optional(t.String()),
  missionId: t.Optional(t.String()),
  topicId: t.Optional(t.String()),
  objectiveId: t.Optional(t.String()),
  sessionId: t.Optional(t.String()),
});

export const UpdateConversationRequest = t.Object({
  title: t.Optional(t.String()),
  status: t.Optional(t.String()),
  intent: t.Optional(t.String()),
  mode: t.Optional(t.String()),
});

// ─────────────────────────────────────────────────────────────
// Message schemas
// ─────────────────────────────────────────────────────────────

export const MessageRole = t.Union([
  t.Literal("user"),
  t.Literal("assistant"),
  t.Literal("system"),
]);

export const MessageResponse = t.Object({
  id: t.String(),
  conversationId: t.String(),
  role: t.String(),
  content: t.String(),
  metadata: t.Nullable(t.Any()),
  createdAt: t.Date(),
});

export const SendMessageRequest = t.Object({
  content: t.String({ minLength: 1 }),
});

export const SendMessageResponse = t.Object({
  userMessage: MessageResponse,
  assistantMessage: MessageResponse,
  llmCall: t.Object({
    id: t.String(),
    modelName: t.String(),
    inputTokens: t.Number(),
    outputTokens: t.Number(),
    latencyMs: t.Number(),
  }),
});

// ─────────────────────────────────────────────────────────────
// LLM Call schemas (v2)
// ─────────────────────────────────────────────────────────────

export const PromptType = t.Union([
  t.Literal("TUTOR"),
  t.Literal("RECOMMENDER"),
  t.Literal("RAG_QUERY"),
  t.Literal("PLANNER"),
  t.Literal("GENERAL"),
]);

export const LLMCallResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  conversationId: t.Nullable(t.String()),
  messageId: t.Nullable(t.String()),
  modelName: t.String(),
  promptType: t.String(),
  inputTokens: t.Number(),
  outputTokens: t.Number(),
  totalTokens: t.Number(),
  latencyMs: t.Number(),
  toolInvocations: t.Nullable(t.Any()),
  createdAt: t.Date(),
});

export const LLMStatsResponse = t.Object({
  totalCalls: t.Number(),
  totalInputTokens: t.Number(),
  totalOutputTokens: t.Number(),
  totalTokens: t.Number(),
  totalLatencyMs: t.Number(),
  averageLatencyMs: t.Number(),
});

// ─────────────────────────────────────────────────────────────
// Recommendation schemas (v2)
// ─────────────────────────────────────────────────────────────

export const RecommendationType = t.Union([
  t.Literal("ADD_MISSION"),
  t.Literal("ADD_MISSION_ITEM"),
  t.Literal("SCHEDULE_BLOCK"),
  t.Literal("ADJUST_DIFFICULTY"),
  t.Literal("REVIEW_TOPIC"),
]);

export const RecommendationStatus = t.Union([
  t.Literal("PENDING"),
  t.Literal("ACCEPTED"),
  t.Literal("MODIFIED"),
  t.Literal("REJECTED"),
  t.Literal("EXPIRED"),
]);

export const RecommendationResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  conversationId: t.Nullable(t.String()),
  type: t.String(),
  payload: t.Any(),
  status: t.String(),
  studyPlanId: t.Nullable(t.String()),
  missionItemId: t.Nullable(t.String()),
  topicId: t.Nullable(t.String()),
  objectiveId: t.Nullable(t.String()),
  createdAt: t.Date(),
  resolvedAt: t.Nullable(t.Date()),
});

export const AcceptRecommendationResponse = t.Object({
  recommendation: RecommendationResponse,
  applied: t.Object({
    success: t.Boolean(),
    message: t.String(),
    createdId: t.Optional(t.String()),
  }),
});

export const ExpireRecommendationsRequest = t.Object({
  daysOld: t.Optional(t.Number({ minimum: 1, maximum: 30 })),
});

export const ExpireRecommendationsResponse = t.Object({
  expiredCount: t.Number(),
});
