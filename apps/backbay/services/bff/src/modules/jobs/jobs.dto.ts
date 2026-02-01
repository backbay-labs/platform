import { t } from "elysia";

// -----------------------------------------------------------------------------
// Job Status
// -----------------------------------------------------------------------------

export const JobStatusSchema = t.Union([
  t.Literal("queued"),
  t.Literal("running"),
  t.Literal("completed"),
  t.Literal("blocked"),
  t.Literal("quarantine"),
]);

export type JobStatus = "queued" | "running" | "completed" | "blocked" | "quarantine";

// -----------------------------------------------------------------------------
// Job Entity
// -----------------------------------------------------------------------------

export const JobSchema = t.Object({
  id: t.String(),
  status: JobStatusSchema,
  type: t.String(),
  name: t.String(),
  createdAt: t.String(),
  updatedAt: t.String(),
  progress: t.Optional(t.Number({ minimum: 0, maximum: 100 })),
  metadata: t.Optional(t.Record(t.String(), t.Any())),
});

export type Job = {
  id: string;
  status: JobStatus;
  type: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  progress?: number;
  metadata?: Record<string, unknown>;
};

// -----------------------------------------------------------------------------
// Job Events (SSE)
// -----------------------------------------------------------------------------

export const JobEventTypeSchema = t.Union([
  t.Literal("job:created"),
  t.Literal("job:updated"),
  t.Literal("job:deleted"),
]);

export type JobEventType = "job:created" | "job:updated" | "job:deleted";

export const JobEventSchema = t.Object({
  type: JobEventTypeSchema,
  job: JobSchema,
  previousStatus: t.Optional(JobStatusSchema),
});

export type JobEvent = {
  type: JobEventType;
  job: Job;
  previousStatus?: JobStatus;
};

// -----------------------------------------------------------------------------
// Request Schemas
// -----------------------------------------------------------------------------

export const JobIdParamSchema = t.Object({ id: t.String() });

export const ListJobsQuerySchema = t.Object({
  status: t.Optional(JobStatusSchema),
  type: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const CreateJobSchema = t.Object({
  type: t.String(),
  name: t.String(),
  status: t.Optional(JobStatusSchema),
  metadata: t.Optional(t.Record(t.String(), t.Any())),
});

export type CreateJobInput = {
  type: string;
  name: string;
  status?: JobStatus;
  metadata?: Record<string, unknown>;
};

export const UpdateJobSchema = t.Object({
  status: t.Optional(JobStatusSchema),
  name: t.Optional(t.String()),
  progress: t.Optional(t.Number({ minimum: 0, maximum: 100 })),
  metadata: t.Optional(t.Record(t.String(), t.Any())),
});

export type UpdateJobInput = {
  status?: JobStatus;
  name?: string;
  progress?: number;
  metadata?: Record<string, unknown>;
};
