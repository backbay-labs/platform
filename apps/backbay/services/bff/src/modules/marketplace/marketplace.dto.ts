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

// =============================================================================
// Atlas Compute & Signal Marketplace DTOs
// =============================================================================

export const ComputeProviderStatusSchema = t.Union([
  t.Literal("available"),
  t.Literal("busy"),
  t.Literal("offline"),
]);

export const SignalTypeSchema = t.Union([
  t.Literal("sentiment"),
  t.Literal("technical"),
  t.Literal("fundamental"),
  t.Literal("composite"),
]);

export const BillingPeriodSchema = t.Union([
  t.Literal("hourly"),
  t.Literal("daily"),
  t.Literal("monthly"),
]);

export const ComputeProviderSchema = t.Object({
  provider_id: t.String(),
  name: t.String(),
  description: t.Optional(t.String()),
  agent_types: t.Array(t.String()),
  price_per_hour: t.Number({ minimum: 0 }),
  quality_score: t.Number({ minimum: 0, maximum: 5 }),
  latency_ms: t.Number({ minimum: 0 }),
  status: ComputeProviderStatusSchema,
  capacity: t.Object({
    total: t.Integer({ minimum: 0 }),
    available: t.Integer({ minimum: 0 }),
  }),
  created_at: t.String(),
});

export const SignalFeedSchema = t.Object({
  feed_id: t.String(),
  name: t.String(),
  description: t.Optional(t.String()),
  signal_type: SignalTypeSchema,
  instruments: t.Array(t.String()),
  price_per_month: t.Number({ minimum: 0 }),
  publisher_id: t.String(),
  publisher_name: t.String(),
  subscribers: t.Integer({ minimum: 0 }),
  accuracy_30d: t.Optional(t.Number({ minimum: 0, maximum: 100 })),
  created_at: t.String(),
});

export const SubscriptionSchema = t.Object({
  subscription_id: t.String(),
  user_id: t.String(),
  feed_id: t.String(),
  status: t.Union([t.Literal("active"), t.Literal("paused"), t.Literal("cancelled")]),
  started_at: t.String(),
  expires_at: t.Optional(t.String()),
});

export const UsageRecordSchema = t.Object({
  record_id: t.String(),
  user_id: t.String(),
  resource_type: t.Union([t.Literal("compute"), t.Literal("signal"), t.Literal("data")]),
  resource_id: t.String(),
  quantity: t.Number({ minimum: 0 }),
  unit: t.String(),
  cost: t.Number({ minimum: 0 }),
  timestamp: t.String(),
});

export const BillingBreakdownSchema = t.Object({
  period: BillingPeriodSchema,
  start_date: t.String(),
  end_date: t.String(),
  compute_cost: t.Number({ minimum: 0 }),
  signal_cost: t.Number({ minimum: 0 }),
  data_cost: t.Number({ minimum: 0 }),
  total_cost: t.Number({ minimum: 0 }),
  usage_records: t.Array(UsageRecordSchema),
});

// Query schemas
export const ComputeProvidersQuerySchema = t.Object({
  agent_type: t.Optional(t.String()),
  status: t.Optional(ComputeProviderStatusSchema),
  max_price: t.Optional(t.Number({ minimum: 0 })),
});

export const SignalFeedsQuerySchema = t.Object({
  signal_type: t.Optional(SignalTypeSchema),
  instrument: t.Optional(t.String()),
  max_price: t.Optional(t.Number({ minimum: 0 })),
});

export const BillingQuerySchema = t.Object({
  period: t.Optional(BillingPeriodSchema),
  start_date: t.Optional(t.String()),
  end_date: t.Optional(t.String()),
});

// Param schemas
export const ProviderIdParamSchema = t.Object({ provider_id: t.String() });
export const FeedIdParamSchema = t.Object({ feed_id: t.String() });
export const SubscriptionIdParamSchema = t.Object({ subscription_id: t.String() });

// Create schemas
export const SubscribeToFeedSchema = t.Object({
  feed_id: t.String(),
  auto_renew: t.Optional(t.Boolean()),
});

export const RecordUsageSchema = t.Object({
  resource_type: t.Union([t.Literal("compute"), t.Literal("signal"), t.Literal("data")]),
  resource_id: t.String(),
  quantity: t.Number({ minimum: 0 }),
  unit: t.String(),
});

// =============================================================================
// Signal Publication DTOs
// =============================================================================

export const PublishedSignalSchema = t.Object({
  signal_id: t.String(),
  feed_id: t.String(),
  publisher_id: t.String(),
  signal_type: SignalTypeSchema,
  instrument: t.String(),
  direction: t.Union([t.Literal("bullish"), t.Literal("bearish"), t.Literal("neutral")]),
  confidence: t.Number({ minimum: 0, maximum: 1 }),
  price_target: t.Optional(t.Number()),
  stop_loss: t.Optional(t.Number()),
  reasoning: t.Optional(t.String()),
  metadata: t.Optional(t.Record(t.String(), t.Unknown())),
  created_at: t.String(),
  expires_at: t.Optional(t.String()),
});

export const PublishSignalSchema = t.Object({
  feed_id: t.String(),
  instrument: t.String(),
  direction: t.Union([t.Literal("bullish"), t.Literal("bearish"), t.Literal("neutral")]),
  confidence: t.Number({ minimum: 0, maximum: 1 }),
  price_target: t.Optional(t.Number()),
  stop_loss: t.Optional(t.Number()),
  reasoning: t.Optional(t.String()),
  metadata: t.Optional(t.Record(t.String(), t.Unknown())),
  expires_in_minutes: t.Optional(t.Number({ minimum: 1 })),
});

export const CreateSignalFeedSchema = t.Object({
  name: t.String(),
  description: t.Optional(t.String()),
  signal_type: SignalTypeSchema,
  instruments: t.Array(t.String()),
  price_per_month: t.Number({ minimum: 0 }),
});

export const SignalIdParamSchema = t.Object({ signal_id: t.String() });

export const SignalsQuerySchema = t.Object({
  feed_id: t.Optional(t.String()),
  instrument: t.Optional(t.String()),
  direction: t.Optional(t.Union([t.Literal("bullish"), t.Literal("bearish"), t.Literal("neutral")])),
  limit: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
});
