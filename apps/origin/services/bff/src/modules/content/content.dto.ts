/**
 * Content module DTOs.
 * Request/response schemas for content endpoints.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Domain schemas
// ─────────────────────────────────────────────────────────────

export const DomainResponse = t.Object({
  id: t.String(),
  name: t.String(),
  description: t.Nullable(t.String()),
  color: t.Nullable(t.String()),
  icon: t.Nullable(t.String()),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

// ─────────────────────────────────────────────────────────────
// Topic schemas (v2)
// ─────────────────────────────────────────────────────────────

export const TopicResponse = t.Object({
  id: t.String(),
  domainId: t.String(),
  title: t.String(),
  description: t.Nullable(t.String()),
  parentTopicId: t.Nullable(t.String()),
  color: t.Nullable(t.String()),
  icon: t.Nullable(t.String()),
  slug: t.Nullable(t.String()),
  isArchived: t.Boolean(),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

// ─────────────────────────────────────────────────────────────
// Learning Objective schemas
// ─────────────────────────────────────────────────────────────

export const ObjectiveResponse = t.Object({
  id: t.String(),
  domainId: t.String(),
  topicId: t.Nullable(t.String()),
  title: t.String(),
  description: t.Nullable(t.String()),
  difficulty: t.String(),
  estimatedHours: t.Nullable(t.Number()),
  isArchived: t.Boolean(),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

// ─────────────────────────────────────────────────────────────
// Question schemas
// ─────────────────────────────────────────────────────────────

export const QuestionType = t.Union([
  t.Literal("MULTIPLE_CHOICE"),
  t.Literal("TRUE_FALSE"),
  t.Literal("SHORT_ANSWER"),
  t.Literal("ESSAY"),
  t.Literal("CASE_STEP"),
]);

export const QuestionDifficulty = t.Union([
  t.Literal("EASY"),
  t.Literal("MEDIUM"),
  t.Literal("HARD"),
]);

export const QuestionResponse = t.Object({
  id: t.String(),
  objectiveId: t.String(),
  type: t.String(),
  question: t.String(),
  options: t.Nullable(t.Any()),
  correctAnswer: t.Nullable(t.String()),
  explanation: t.Nullable(t.String()),
  difficulty: t.String(),
  tags: t.Array(t.String()),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

// ─────────────────────────────────────────────────────────────
// Resource schemas (v2)
// ─────────────────────────────────────────────────────────────

export const ResourceType = t.Union([
  t.Literal("QUESTION"),
  t.Literal("FLASHCARD"),
  t.Literal("CASE"),
  t.Literal("READING"),
  t.Literal("VIDEO"),
  t.Literal("IMAGE"),
  t.Literal("LINK"),
]);

export const ResourceResponse = t.Object({
  id: t.String(),
  type: t.String(),
  title: t.String(),
  description: t.Nullable(t.String()),
  uri: t.Nullable(t.String()),
  metadata: t.Nullable(t.Any()),
  createdAt: t.Date(),
  updatedAt: t.Date(),
});

// ─────────────────────────────────────────────────────────────
// Pagination schemas
// ─────────────────────────────────────────────────────────────

export const PaginationQuery = t.Object({
  page: t.Optional(t.Number({ minimum: 1 })),
  pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
});

export const DomainFilterQuery = t.Object({
  domainId: t.Optional(t.String()),
  ...PaginationQuery.properties,
});

