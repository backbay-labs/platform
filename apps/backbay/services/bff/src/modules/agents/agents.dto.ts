import { t } from "elysia";

export const AgentIdParamSchema = t.Object({ id: t.String() });

export const AppTypeSchema = t.Union([
  t.Literal("baia"),
  t.Literal("musicae"),
  t.Literal("canon"),
  t.Literal("forge"),
]);

export const PriceModelSchema = t.Union([
  t.Literal("per_run"),
  t.Literal("per_token"),
  t.Literal("per_minute"),
  t.Literal("per_artifact"),
]);

export const VerificationStatusSchema = t.Union([
  t.Literal("verified"),
  t.Literal("community"),
  t.Literal("experimental"),
]);

export const ReproducibilitySchema = t.Union([
  t.Literal("exact"),
  t.Literal("partial"),
  t.Literal("non_deterministic"),
]);

export const SafetyTierSchema = t.Union([
  t.Literal("safe"),
  t.Literal("moderate"),
  t.Literal("unrestricted"),
]);

export const ListAgentsQuerySchema = t.Object({
  domain: t.Optional(AppTypeSchema),
  task: t.Optional(t.String()),
  provider: t.Optional(t.String()),
  verification_status: t.Optional(VerificationStatusSchema),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const AgentSchema = t.Object({
  id: t.String(),
  name: t.String(),
  provider: t.String(),
  domains: t.Array(AppTypeSchema),
  tasks: t.Array(t.String()),
  price_model: PriceModelSchema,
  price_usd: t.Number(),
  verification_status: VerificationStatusSchema,
  reputation_score: t.Integer({ minimum: 0, maximum: 100 }),
  reproducibility: ReproducibilitySchema,
  safety_tier: SafetyTierSchema,
  description: t.String(),
  example_outputs: t.Array(t.String()),
  documentation_url: t.Optional(t.String()),
  active: t.Boolean(),
});
