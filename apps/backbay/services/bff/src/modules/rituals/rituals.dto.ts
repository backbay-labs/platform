/**
 * Ritual System DTO schemas.
 */
import { t } from "elysia";

export const RitualTypeSchema = t.Union([
  t.Literal("convergence"),
  t.Literal("lunar"),
  t.Literal("epoch_transition"),
  t.Literal("flash"),
]);

export const RitualStatusSchema = t.Union([
  t.Literal("pending"),
  t.Literal("active"),
  t.Literal("completed"),
  t.Literal("failed"),
]);

export const RitualIdParamSchema = t.Object({
  id: t.String(),
});

export const CreateRitualSchema = t.Object({
  type: RitualTypeSchema,
  intention: t.String({ minLength: 1, maxLength: 500 }),
  creatorPubkey: t.String({ minLength: 1 }),
  scheduledAt: t.String(), // ISO date string
  minParticipants: t.Optional(t.Numeric({ minimum: 2 })),
  maxParticipants: t.Optional(t.Union([t.Numeric({ minimum: 2 }), t.Null()])),
  epochId: t.String({ minLength: 1 }),
  metadata: t.Optional(t.Record(t.String(), t.Unknown())),
});

export const JoinRitualSchema = t.Object({
  pubkey: t.String({ minLength: 1 }),
  sigilId: t.Optional(t.Union([t.String(), t.Null()])),
  intention: t.Optional(t.Union([t.String(), t.Null()])),
});

export const ListRitualsQuerySchema = t.Object({
  type: t.Optional(RitualTypeSchema),
  status: t.Optional(RitualStatusSchema),
  creatorPubkey: t.Optional(t.String()),
  epochId: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const UpcomingRitualsQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});
