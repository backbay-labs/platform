import { t } from "elysia";

export const RunIdParamSchema = t.Object({ id: t.String() });
export const ProjectIdParamSchema = t.Object({ id: t.String() });

export const RunStatusSchema = t.Union([
  t.Literal("queued"),
  t.Literal("running"),
  t.Literal("completed"),
  t.Literal("failed"),
  t.Literal("cancelled"),
]);

export const AccessScopeSchema = t.Union([
  t.Literal("artifact"),
  t.Literal("project"),
  t.Literal("workspace"),
]);

export const ListRunsQuerySchema = t.Object({
  status: t.Optional(RunStatusSchema),
  toolchain: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const CreateRunSchema = t.Object({
  agent_id: t.String(),
  toolchain: t.String(), // baia-generate, canon-draft, forge-scaffold, etc.
  prompt: t.Optional(t.String()),
  parameters: t.Optional(t.Any()),
  access_scope: t.Optional(AccessScopeSchema),
  input_artifact_ids: t.Optional(t.Array(t.String())),
  cost_estimate_usd: t.Optional(t.Number({ minimum: 0 })),
});

export const AcceptRunOutputSchema = t.Object({
  output_artifact_ids: t.Array(t.String()),
  accept: t.Boolean(),
});

export const VerdictSchema = t.Object({
  passed: t.Boolean(),
  gate_id: t.Optional(t.String()),
  scores: t.Optional(t.Record(t.String(), t.Any())),
  threshold: t.Optional(t.Number()),
});

// Receipt schema for API responses
export const RunReceiptSchema = t.Object({
  version: t.String(),
  receipt_id: t.String(),
  universe: t.Object({
    id: t.String(),
    name: t.String(),
  }),
  world: t.Object({
    id: t.String(),
    name: t.String(),
    version: t.String(),
  }),
  run: t.Object({
    id: t.String(),
    timestamp: t.String(),
    git_sha: t.String(),
    toolchain: t.String(),
  }),
  artifacts: t.Object({
    manifest_hash: t.String(),
    proof_hash: t.String(),
    primary_asset_hash: t.Optional(t.String()),
    bundle_uri: t.Optional(t.String()),
  }),
  verdict: t.Optional(VerdictSchema),
  provenance: t.Object({
    kernel_version: t.String(),
    provider: t.String(),
    policy_hash: t.Optional(t.String()),
  }),
});
