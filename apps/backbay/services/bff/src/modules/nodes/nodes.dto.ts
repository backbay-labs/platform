import { t } from "elysia";

export const NodeIdParamSchema = t.Object({ id: t.String() });

export const NodeTypeSchema = t.Union([
  t.Literal("operator"),
  t.Literal("fab"),
  t.Literal("verifier"),
  t.Literal("relay"),
]);

export const TrustTierSchema = t.Union([t.Literal("bronze"), t.Literal("silver"), t.Literal("gold")]);
export const NodeStatusSchema = t.Union([t.Literal("online"), t.Literal("offline"), t.Literal("degraded")]);

export const NodeOfferSchema = t.Object({
  id: t.String(),
  resource_type: t.String(),
  rate: t.Number(),
  rate_unit: t.String(),
  min_term: t.String(),
  max_term: t.String(),
});

export const UpsertNodeSchema = t.Object({
  id: t.String(),
  type: NodeTypeSchema,
  trust_tier: TrustTierSchema,
  status: NodeStatusSchema,
  uptime_percent: t.Number(),
  joined_at: t.String(),
  runs_completed: t.Integer(),
  capabilities: t.Array(t.String()),
  policies: t.Array(t.String()),
  offers: t.Optional(t.Array(NodeOfferSchema)),
});

