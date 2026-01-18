import { t } from "elysia";

export const OfferTypeSchema = t.Union([
  t.Literal("builder"),
  t.Literal("verifier"),
  t.Literal("responder"),
]);

export const PriceModelSchema = t.Union([
  t.Literal("fixed"),
  t.Literal("per_minute"),
  t.Literal("per_artifact"),
]);

export const OfferStatusSchema = t.Union([t.Literal("active"), t.Literal("paused"), t.Literal("retired")]);

export const TaskStatusSchema = t.Union([
  t.Literal("open"),
  t.Literal("claimed"),
  t.Literal("running"),
  t.Literal("completed"),
  t.Literal("verified"),
  t.Literal("settled"),
]);

export const AttestationVerdictSchema = t.Union([t.Literal("approve"), t.Literal("reject")]);

export const IncidentSeveritySchema = t.Union([
  t.Literal("low"),
  t.Literal("medium"),
  t.Literal("high"),
  t.Literal("critical"),
]);

export const IncidentCategorySchema = t.Union([
  t.Literal("data_exfil"),
  t.Literal("policy_violation"),
  t.Literal("malicious_patch"),
  t.Literal("supply_chain_compromise"),
  t.Literal("jailbreak_attempt"),
]);

export const IncidentStatusSchema = t.Union([
  t.Literal("reported"),
  t.Literal("triaged"),
  t.Literal("verified"),
  t.Literal("resolved"),
  t.Literal("paid"),
]);

export const IncidentVerdictSchema = t.Union([t.Literal("confirm"), t.Literal("reject")]);

export const OfferCreateSchema = t.Object({
  offer_type: OfferTypeSchema,
  capabilities_hash: t.Optional(t.String()),
  price_model: PriceModelSchema,
  price: t.Integer({ minimum: 0 }),
  min_stake: t.Optional(t.Integer({ minimum: 0 })),
  sla_latency_seconds: t.Integer({ minimum: 0 }),
  max_runtime_seconds: t.Optional(t.Integer({ minimum: 0 })),
  policy_hashes_allowed: t.Optional(t.Array(t.String())),
});

export const OfferIdParamSchema = t.Object({ offer_id: t.String() });
export const OfferListQuerySchema = t.Object({
  type: t.Optional(OfferTypeSchema),
});

export const TaskCreateSchema = t.Object({
  offer_id: t.String(),
  manifest_hash: t.String(),
  policy_hash: t.String(),
  bundle_requirements_hash: t.Optional(t.String()),
  deadline_ts: t.Integer({ minimum: 1 }),
  escrow_amount: t.Integer({ minimum: 0 }),
  verifier_quorum: t.Optional(t.Integer({ minimum: 1 })),
});

export const TaskIdParamSchema = t.Object({ task_id: t.String() });

export const TaskClaimSchema = t.Object({
  claimer: t.String(),
  signature: t.Optional(t.String()),
});

export const TaskCompleteSchema = t.Object({
  receipt_hash: t.String(),
  bundle_uri: t.Optional(t.String()),
});

export const VerifierTasksQuerySchema = t.Object({
  status: t.Optional(t.Union([t.Literal("open"), t.Literal("claimed"), t.Literal("completed")])),
});

export const AttestationSchema = t.Object({
  verdict: AttestationVerdictSchema,
  signature: t.String(),
  proof_pointer: t.Optional(t.String()),
});

export const IncidentCreateSchema = t.Object({
  ioc_hashes: t.Optional(t.Array(t.String())),
  severity: IncidentSeveritySchema,
  category: IncidentCategorySchema,
  policy_hash: t.Optional(t.String()),
  bundle_hash: t.String(),
  bundle_uri: t.String(),
  bounty: t.Optional(t.Integer({ minimum: 0 })),
  envelope: t.Optional(t.Any()),
});

export const IncidentIdParamSchema = t.Object({ incident_id: t.String() });

export const IncidentVerifySchema = t.Object({
  verdict: IncidentVerdictSchema,
  notes: t.Optional(t.String()),
});

export const DecryptGrantSchema = t.Object({
  recipient: t.String(),
  expires_at: t.Integer({ minimum: 1 }),
});
