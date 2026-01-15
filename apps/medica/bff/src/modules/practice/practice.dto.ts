/**
 * Practice module DTOs.
 * Request/response schemas for practice endpoints.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Session schemas
// ─────────────────────────────────────────────────────────────

export const SessionStatus = t.Union([
  t.Literal("in_progress"),
  t.Literal("completed"),
  t.Literal("abandoned"),
]);

export const SessionResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  studyPlanId: t.Nullable(t.String()),
  startTime: t.Date(),
  endTime: t.Nullable(t.Date()),
  duration: t.Nullable(t.Number()),
  score: t.Nullable(t.Number()),
  status: t.String(),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

export const StartSessionRequest = t.Object({
  missionId: t.Optional(t.String()),
  missionItemId: t.Optional(t.String()),
  scheduledBlockId: t.Optional(t.String()),
  objectiveIds: t.Optional(t.Array(t.String())),
});

// ─────────────────────────────────────────────────────────────
// Answer schemas
// ─────────────────────────────────────────────────────────────

export const AnswerResponse = t.Object({
  id: t.String(),
  sessionId: t.String(),
  questionId: t.String(),
  userAnswer: t.String(),
  isCorrect: t.Boolean(),
  timeSpent: t.Number(),
  hintsUsed: t.Number(),
  createdAt: t.Date(),
});

export const SubmitAnswerRequest = t.Object({
  questionId: t.String(),
  userAnswer: t.String(),
  timeSpent: t.Number(),
  hintsUsed: t.Optional(t.Number()),
});

// ─────────────────────────────────────────────────────────────
// Event schemas (v2)
// ─────────────────────────────────────────────────────────────

export const EventType = t.Union([
  t.Literal("SESSION_STARTED"),
  t.Literal("SESSION_COMPLETED"),
  t.Literal("SESSION_ABANDONED"),
  t.Literal("QUESTION_ANSWERED"),
  t.Literal("HINT_USED"),
  t.Literal("OBJECTIVE_MASTERED"),
  t.Literal("DOMAIN_MILESTONE_REACHED"),
  t.Literal("STREAK_EXTENDED"),
  t.Literal("STREAK_BROKEN"),
]);

export const EventResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  type: t.String(),
  occurredAt: t.Date(),
  practiceSessionId: t.Nullable(t.String()),
  questionId: t.Nullable(t.String()),
  metadata: t.Nullable(t.Any()),
  createdAt: t.Date(),
});

