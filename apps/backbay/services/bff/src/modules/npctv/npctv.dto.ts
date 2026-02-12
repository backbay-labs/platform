import { t } from "elysia";

export const ChannelIdParamSchema = t.Object({ id: t.String() });

export const RegisterChannelBodySchema = t.Object({
  name: t.String(),
  category: t.Optional(t.String()),
  agentId: t.Optional(t.String()),
  metadata: t.Optional(t.Any()),
});

export const PushEventsBodySchema = t.Object({
  events: t.Array(
    t.Object({
      type: t.String(),
      content: t.String(),
      metadata: t.Optional(t.Any()),
    }),
    { maxItems: 100 }
  ),
});

export const ChannelApiKeyHeaderSchema = t.Object({
  "x-api-key": t.Optional(t.String()),
});

export const SendChatBodySchema = t.Object({
  author: t.String({ maxLength: 64 }),
  content: t.String({ maxLength: 2000 }),
});

export const SendReactionBodySchema = t.Object({
  type: t.Union([t.Literal("love"), t.Literal("fire"), t.Literal("clip")]),
});

export const ChatQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
  since: t.Optional(t.String()),
});

export const ListChannelsQuerySchema = t.Object({
  status: t.Optional(t.String()),
  category: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 500 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

// ── Clip schemas ──────────────────────────────────────────────────────────

export const UploadClipBodySchema = t.Object({
  channelId: t.String(),
  title: t.String(),
  agentName: t.String(),
  duration: t.Number(),
  size: t.Number(),
  mimeType: t.Optional(t.String()),
});

export const ClipIdParamSchema = t.Object({
  clipId: t.String(),
});

export const UpdateClipIpfsBodySchema = t.Object({
  cid: t.String(),
  url: t.String(),
});

export const UpdateClipAttestationBodySchema = t.Object({
  uid: t.String(),
  chain: t.String(),
});

export const ListClipsQuerySchema = t.Object({
  channelId: t.Optional(t.String()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
});

// ── Video token schemas ──────────────────────────────────────────────────

export const ViewerTokenBodySchema = t.Object({
  viewerIdentity: t.Optional(t.String()),
});

// ── Agent profile schemas ───────────────────────────────────────────────

export const AgentIdParamSchema = t.Object({
  agentId: t.String(),
});

export const HistoryQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});
