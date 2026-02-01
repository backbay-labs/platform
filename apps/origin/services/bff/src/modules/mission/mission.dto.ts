/**
 * Mission module DTOs.
 * Request/response schemas for mission endpoints.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Mission (StudyPlan) schemas
// ─────────────────────────────────────────────────────────────

export const MissionStatus = t.Union([
  t.Literal("active"),
  t.Literal("completed"),
  t.Literal("paused"),
  t.Literal("archived"),
]);

export const MissionMode = t.Union([
  t.Literal("exam_prep"),
  t.Literal("foundational"),
  t.Literal("maintenance"),
  t.Literal("deep_dive"),
]);

export const MissionSeason = t.Union([
  t.Literal("STUDY"),
  t.Literal("SHIP"),
  t.Literal("RECOVER"),
]);

export const MissionResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  title: t.String(),
  description: t.Nullable(t.String()),
  status: t.String(),
  startDate: t.Date(),
  endDate: t.Nullable(t.Date()),
  mode: t.Optional(t.String()),
  season: t.Optional(t.String()),
  domainIds: t.Array(t.String()),
  objectiveIds: t.Array(t.String()),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

export const CreateMissionRequest = t.Object({
  title: t.String(),
  description: t.Optional(t.String()),
  startDate: t.String(),
  endDate: t.Optional(t.String()),
  mode: t.Optional(t.String()),
  season: t.Optional(t.String()),
  domainIds: t.Optional(t.Array(t.String())),
  objectiveIds: t.Optional(t.Array(t.String())),
});

export const UpdateMissionRequest = t.Object({
  title: t.Optional(t.String()),
  description: t.Optional(t.String()),
  status: t.Optional(t.String()),
  endDate: t.Optional(t.String()),
  mode: t.Optional(t.String()),
  season: t.Optional(t.String()),
});

// ─────────────────────────────────────────────────────────────
// Mission Item schemas (v2)
// ─────────────────────────────────────────────────────────────

export const MissionItemType = t.Union([
  t.Literal("PRACTICE_BLOCK"),
  t.Literal("REVIEW"),
  t.Literal("READING"),
  t.Literal("EXAM_SIMULATION"),
  t.Literal("REFLECTION"),
]);

export const MissionItemStatus = t.Union([
  t.Literal("PENDING"),
  t.Literal("IN_PROGRESS"),
  t.Literal("COMPLETED"),
  t.Literal("SKIPPED"),
]);

export const MissionItemResponse = t.Object({
  id: t.String(),
  missionId: t.String(),
  type: t.String(),
  title: t.Nullable(t.String()),
  description: t.Nullable(t.String()),
  orderIndex: t.Number(),
  estimatedMinutes: t.Nullable(t.Number()),
  status: t.String(),
  completedAt: t.Nullable(t.Date()),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

export const CreateMissionItemRequest = t.Object({
  type: t.String(),
  title: t.Optional(t.String()),
  description: t.Optional(t.String()),
  orderIndex: t.Optional(t.Number()),
  estimatedMinutes: t.Optional(t.Number()),
  topicId: t.Optional(t.String()),
  objectiveId: t.Optional(t.String()),
});

// ─────────────────────────────────────────────────────────────
// Scheduled Block schemas (v2)
// ─────────────────────────────────────────────────────────────

export const ScheduledBlockStatus = t.Union([
  t.Literal("PLANNED"),
  t.Literal("SKIPPED"),
  t.Literal("COMPLETED"),
]);

export const ScheduledBlockResponse = t.Object({
  id: t.String(),
  userId: t.String(),
  missionId: t.Nullable(t.String()),
  missionItemId: t.Nullable(t.String()),
  title: t.String(),
  description: t.Nullable(t.String()),
  startTime: t.Date(),
  endTime: t.Date(),
  status: t.String(),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

