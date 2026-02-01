import { t } from "elysia";

export const LiveEventsQuerySchema = t.Object({
  category: t.Optional(
    t.Union([
      t.Literal("MARKET"),
      t.Literal("OPS"),
      t.Literal("VERIFY"),
      t.Literal("SECURITY"),
      t.Literal("PLAY"),
    ])
  ),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 500 })),
  since: t.Optional(t.String()),
});

export const CreateLiveEventSchema = t.Object({
  event_id: t.String(),
  category: t.Union([
    t.Literal("MARKET"),
    t.Literal("OPS"),
    t.Literal("VERIFY"),
    t.Literal("SECURITY"),
    t.Literal("PLAY"),
  ]),
  title: t.String(),
  severity: t.Union([t.Literal("info"), t.Literal("warn"), t.Literal("critical")]),
  timestamp: t.String(),
  ref: t.Object({
    app: t.String(),
    entity_type: t.String(),
    entity_id: t.String(),
  }),
  metadata: t.Optional(t.Any()),
});

