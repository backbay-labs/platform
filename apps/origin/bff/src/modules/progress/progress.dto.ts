/**
 * Progress module DTOs.
 * Request/response schemas for progress endpoints.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Overview schemas
// ─────────────────────────────────────────────────────────────

export const ProgressOverviewResponse = t.Object({
  totalQuestions: t.Number(),
  totalTimeSpent: t.Number(),
  accuracy: t.Number(),
  currentStreak: t.Number(),
  sessionsCompleted: t.Number(),
});

// ─────────────────────────────────────────────────────────────
// Domain progress schemas
// ─────────────────────────────────────────────────────────────

export const DomainProgressResponse = t.Object({
  domainId: t.String(),
  domainName: t.String(),
  totalQuestions: t.Number(),
  correctAnswers: t.Number(),
  accuracy: t.Number(),
  objectiveCount: t.Number(),
});

// ─────────────────────────────────────────────────────────────
// Objective progress schemas
// ─────────────────────────────────────────────────────────────

export const MasteryLevel = t.Union([
  t.Literal("none"),
  t.Literal("learning"),
  t.Literal("familiar"),
  t.Literal("mastered"),
]);

export const ObjectiveProgressResponse = t.Object({
  objectiveId: t.String(),
  objectiveTitle: t.String(),
  domainId: t.String(),
  domainName: t.String(),
  totalQuestions: t.Number(),
  correctAnswers: t.Number(),
  accuracy: t.Number(),
  masteryLevel: t.String(),
});

// ─────────────────────────────────────────────────────────────
// Streak schemas
// ─────────────────────────────────────────────────────────────

export const StreakMetric = t.Union([
  t.Literal("DAILY_STUDY"),
  t.Literal("QUESTIONS_PER_DAY"),
]);

export const StreakInfo = t.Object({
  metric: t.String(),
  length: t.Number(),
  isActive: t.Optional(t.Boolean()),
});

export const StreaksResponse = t.Object({
  current: StreakInfo,
  best: StreakInfo,
});

// ─────────────────────────────────────────────────────────────
// Milestone schemas
// ─────────────────────────────────────────────────────────────

export const MilestoneResponse = t.Object({
  id: t.String(),
  name: t.String(),
  achievedAt: t.Date(),
});

