// apps/backbay/client/web/src/types/stream.ts

export type StreamCategory = 'fab' | 'trading' | 'verification' | 'general';

export interface Streamer {
  did: string;
  handle: string;
  backbay_user_id?: string;
  display_name: string;
  avatar_url?: string;
  is_verified: boolean;
}

export interface LiveStream {
  streamer: Streamer;
  title: string;
  category: StreamCategory;
  viewer_count: number;
  started_at: string;

  // Backbay-specific
  job_id?: string;
  realm_id?: string;
  is_automated: boolean;

  // Provenance
  verified: boolean;
  segment_count: number;
}

export interface StreamSegment {
  index: number;
  timestamp: string;
  duration_ms: number;
  bytes: ArrayBuffer;
  signature: string;

  manifest: {
    segment_hash: string;
    prev_segment_hash: string;
    streamer_did: string;
    sequence: number;
  };
}

export interface StreamChatMessage {
  id: string;
  sender: Streamer;
  text: string;
  created_at: string;
  reply_to?: string;
}

export type PlaybackState = 'idle' | 'loading' | 'playing' | 'buffering' | 'error';

export interface StreamIdentity {
  backbay_user_id: string;
  did: string;
  handle: string;
  stream_key_id: string;
  stream_key_created_at: string;
  stream_key_rotated_at?: string;
  pds_url: string;
  public_key_multibase: string;
}

export interface GoLiveOptions {
  title: string;
  category: StreamCategory;
  job_id?: string;
  distribution: {
    allow_syndication: boolean;
    vod_retention_days: number;
  };
}

export interface GoLiveResult {
  rtmp_url: string;
  stream_key: string;
  whip_url?: string;
  stream_id: string;
  ingest_token: string;
}
