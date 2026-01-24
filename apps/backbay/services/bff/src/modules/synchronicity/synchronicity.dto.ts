/**
 * Synchronicity Engine DTO schemas.
 */
import { t } from "elysia";

export const SynchronicityTypeSchema = t.Union([
  t.Literal("same_element"),
  t.Literal("same_rarity"),
  t.Literal("semantic_match"),
  t.Literal("fork_convergence"),
]);

export const EventIdParamSchema = t.Object({
  id: t.String(),
});

export const PubkeyParamSchema = t.Object({
  pubkey: t.String(),
});

export const DetectSynchronicitiesQuerySchema = t.Object({
  windowMs: t.Optional(t.Numeric({ minimum: 1000 })),
  minStrength: t.Optional(t.Numeric({ minimum: 0, maximum: 1 })),
  type: t.Optional(SynchronicityTypeSchema),
});

export const ListEventsQuerySchema = t.Object({
  type: t.Optional(SynchronicityTypeSchema),
  creatorPubkey: t.Optional(t.String()),
  sigilId: t.Optional(t.String()),
  notified: t.Optional(t.Boolean()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

export const NotificationsQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
});
