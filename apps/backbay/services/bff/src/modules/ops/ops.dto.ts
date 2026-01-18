import { t } from "elysia";

export const JobIdParamSchema = t.Object({ id: t.String() });

export const JobTypeSchema = t.Union([
  t.Literal("render"),
  t.Literal("verify"),
  t.Literal("anchor"),
  t.Literal("export"),
  t.Literal("generate"),
]);

export const JobStatusSchema = t.Union([
  t.Literal("queued"),
  t.Literal("running"),
  t.Literal("completed"),
  t.Literal("blocked"),
  t.Literal("quarantine"),
]);

export const JobPrioritySchema = t.Union([t.Literal("low"), t.Literal("normal"), t.Literal("high")]);
export const StepStatusSchema = t.Union([t.Literal("pending"), t.Literal("running"), t.Literal("completed"), t.Literal("failed")]);
export const GateStatusSchema = t.Union([t.Literal("pass"), t.Literal("fail"), t.Literal("pending")]);

export const ListJobsQuerySchema = t.Object({
  status: t.Optional(JobStatusSchema),
  type: t.Optional(JobTypeSchema),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
});

export const JobStepSchema = t.Object({
  index: t.Integer({ minimum: 1 }),
  name: t.String(),
  status: StepStatusSchema,
  duration_ms: t.Optional(t.Integer({ minimum: 0 })),
});

export const KernelDispatchSchema = t.Object({
  dispatch: t.Optional(t.Boolean()),
  toolchain: t.Optional(t.String()),
  speculate: t.Optional(t.Boolean()),
  parallelism: t.Optional(t.Integer({ minimum: 1, maximum: 5 })),
  dry_run: t.Optional(t.Boolean()),
  issue_title: t.Optional(t.String()),
  issue_description: t.Optional(t.String()),
  issue_priority: t.Optional(t.String()),
  issue_tags: t.Optional(t.Array(t.String())),
});

export const CreateJobSchema = t.Object({
  id: t.Optional(t.String()),
  type: JobTypeSchema,
  status: t.Optional(JobStatusSchema),
  progress: t.Optional(t.Integer({ minimum: 0, maximum: 100 })),
  node_id: t.Optional(t.String()),
  cost_estimate: t.Number(),
  priority: t.Optional(JobPrioritySchema),
  created_at: t.Optional(t.String()),
  steps: t.Optional(t.Array(JobStepSchema)),
  kernel: t.Optional(KernelDispatchSchema),
});

export const UpdateJobSchema = t.Partial(
  t.Object({
    status: JobStatusSchema,
    progress: t.Integer({ minimum: 0, maximum: 100 }),
    node_id: t.String(),
    cost_estimate: t.Number(),
    priority: JobPrioritySchema,
    gate_status: GateStatusSchema,
    receipt_id: t.String(),
    steps: t.Array(JobStepSchema),
  })
);

export const AppendLogsSchema = t.Object({
  logs: t.Array(
    t.Object({
      line: t.String(),
      timestamp: t.Optional(t.String()),
      stream: t.Optional(t.String()),
    })
  ),
});
