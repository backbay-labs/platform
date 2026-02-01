// apps/backbay/services/bff/src/modules/stream/stream.dto.ts

import { t } from "elysia";

export const StreamCategorySchema = t.Union([
  t.Literal("fab"),
  t.Literal("trading"),
  t.Literal("verification"),
  t.Literal("general"),
]);

export const StreamerSchema = t.Object({
  did: t.String(),
  handle: t.String(),
  backbay_user_id: t.Optional(t.String()),
  display_name: t.String(),
  avatar_url: t.Optional(t.String()),
  is_verified: t.Boolean(),
});

export const LiveStreamSchema = t.Object({
  streamer: StreamerSchema,
  title: t.String(),
  category: StreamCategorySchema,
  viewer_count: t.Number(),
  started_at: t.String(),
  job_id: t.Optional(t.String()),
  realm_id: t.Optional(t.String()),
  is_automated: t.Boolean(),
  verified: t.Boolean(),
  segment_count: t.Number(),
});

export const LiveStreamsQuerySchema = t.Object({
  category: t.Optional(StreamCategorySchema),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  cursor: t.Optional(t.String()),
});

export const LiveStreamsResponseSchema = t.Object({
  streams: t.Array(LiveStreamSchema),
  cursor: t.Optional(t.String()),
});

export const GoLiveRequestSchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 200 }),
  category: StreamCategorySchema,
  job_id: t.Optional(t.String()),
  distribution: t.Object({
    allow_syndication: t.Boolean(),
    vod_retention_days: t.Number({ minimum: -1, maximum: 365 }),
  }),
});

export const GoLiveResponseSchema = t.Object({
  rtmp_url: t.String(),
  stream_key: t.String(),
  whip_url: t.Optional(t.String()),
  stream_id: t.String(),
  ingest_token: t.String(),
});

export const ChatMessageRequestSchema = t.Object({
  text: t.String({ minLength: 1, maxLength: 500 }),
  reply_to: t.Optional(t.String()),
});

export const ChatMessageSchema = t.Object({
  id: t.String(),
  sender: StreamerSchema,
  text: t.String(),
  created_at: t.String(),
  reply_to: t.Optional(t.String()),
});

// Identity bridge schemas
export const StreamIdentitySchema = t.Object({
  backbay_user_id: t.String(),
  did: t.String(),
  handle: t.String(),
  stream_key_id: t.String(),
  stream_key_created_at: t.String(),
  stream_key_rotated_at: t.Optional(t.String()),
  pds_url: t.String(),
  public_key_multibase: t.String(),
});

export const CreateStreamIdentityResponseSchema = t.Object({
  identity: StreamIdentitySchema,
  created: t.Boolean(),
});

// Type exports for service layer
export type StreamCategory = "fab" | "trading" | "verification" | "general";
export type Streamer = typeof StreamerSchema.static;
export type LiveStream = typeof LiveStreamSchema.static;
export type GoLiveRequest = typeof GoLiveRequestSchema.static;
export type GoLiveResponse = typeof GoLiveResponseSchema.static;
export type ChatMessage = typeof ChatMessageSchema.static;
export type StreamIdentity = typeof StreamIdentitySchema.static;
