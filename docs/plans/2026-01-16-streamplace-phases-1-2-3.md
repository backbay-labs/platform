# Streamplace Phases 1-2-3 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Integrate Streamplace as the streaming backbone for Backbay - watch streams, manage identities, and go live.

**Architecture:** BFF module proxies Streamplace XRPC API, frontend StreamProvider manages playback state via Zustand, identity bridge mints DIDs behind Backbay auth.

**Tech Stack:** Elysia (BFF), Zustand (state), @noble/secp256k1 (signing), WebSocket (segments), MediaSource API (playback)

---

## Phase 1: Watch-Only Integration

### Task 1.1: Stream Types

**Files:**
- Create: `apps/backbay/client/web/src/types/stream.ts`

**Step 1: Create stream type definitions**

```typescript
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
```

**Step 2: Export from types index**

Add to `apps/backbay/client/web/src/types/index.ts` (if exists) or create:

```typescript
export * from './stream';
```

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/types/stream.ts
git commit -m "feat(backbay): add stream types for Streamplace integration"
```

---

### Task 1.2: BFF Stream DTOs

**Files:**
- Create: `apps/backbay/services/bff/src/modules/stream/stream.dto.ts`

**Step 1: Create DTO schemas**

```typescript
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
```

**Step 2: Commit**

```bash
git add apps/backbay/services/bff/src/modules/stream/stream.dto.ts
git commit -m "feat(bff): add stream module DTOs"
```

---

### Task 1.3: BFF Stream Service (Stub)

**Files:**
- Create: `apps/backbay/services/bff/src/modules/stream/stream.service.ts`

**Step 1: Create service with stub data**

```typescript
// apps/backbay/services/bff/src/modules/stream/stream.service.ts

import type {
  StreamCategory,
  LiveStream,
  GoLiveRequest,
  GoLiveResponse,
  ChatMessage,
  StreamIdentity,
} from "./stream.dto";

// Stub data for Phase 1 development
const stubStreamers = [
  {
    did: "did:web:stream.backbay.io:u:fab-master",
    handle: "fab.master",
    backbay_user_id: "usr_001",
    display_name: "Fab Master",
    avatar_url: undefined,
    is_verified: true,
  },
  {
    did: "did:web:stream.backbay.io:u:trader-eth",
    handle: "trader.eth",
    backbay_user_id: "usr_002",
    display_name: "Trader ETH",
    avatar_url: undefined,
    is_verified: true,
  },
  {
    did: "did:web:stream.backbay.io:u:realm-ops",
    handle: "realm.ops",
    backbay_user_id: "usr_003",
    display_name: "Realm Operator",
    avatar_url: undefined,
    is_verified: false,
  },
];

const stubStreams: LiveStream[] = [
  {
    streamer: stubStreamers[0],
    title: "Baking Car Asset v2.1 - Diffuse + Normal Pass",
    category: "fab",
    viewer_count: 127,
    started_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    job_id: "JOB-4a2f-8b3c",
    realm_id: "REALM-001",
    is_automated: true,
    verified: true,
    segment_count: 2714,
  },
  {
    streamer: stubStreamers[1],
    title: "Live Trading Session - High Volatility",
    category: "trading",
    viewer_count: 89,
    started_at: new Date(Date.now() - 120 * 60 * 1000).toISOString(),
    is_automated: false,
    verified: true,
    segment_count: 7234,
  },
  {
    streamer: stubStreamers[2],
    title: "Gate Verification Marathon",
    category: "verification",
    viewer_count: 34,
    started_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    is_automated: false,
    verified: false,
    segment_count: 1823,
  },
];

const stubChatMessages: ChatMessage[] = [
  {
    id: "msg_001",
    sender: stubStreamers[1],
    text: "nice topology on that mesh",
    created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  },
  {
    id: "msg_002",
    sender: stubStreamers[2],
    text: "what gate config?",
    created_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
  },
  {
    id: "msg_003",
    sender: stubStreamers[0],
    text: "car_realism_v001, strict mode",
    created_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    reply_to: "msg_002",
  },
];

export const streamService = {
  /**
   * List live streams, optionally filtered by category
   */
  async listLive(params: {
    category?: StreamCategory;
    limit?: number;
    cursor?: string;
  }): Promise<{ streams: LiveStream[]; cursor?: string }> {
    let streams = [...stubStreams];

    if (params.category) {
      streams = streams.filter((s) => s.category === params.category);
    }

    const limit = params.limit ?? 20;
    streams = streams.slice(0, limit);

    // TODO: Replace with Streamplace API call
    // const response = await fetch(
    //   `${env.STREAMPLACE_API_URL}/xrpc/place.stream.live.getLiveUsers?limit=${limit}`
    // );

    return { streams };
  },

  /**
   * Get stream by streamer DID
   */
  async getStream(did: string): Promise<LiveStream | null> {
    const stream = stubStreams.find((s) => s.streamer.did === did);
    return stream ?? null;
  },

  /**
   * Get chat messages for a stream
   */
  async getChatMessages(
    streamerDid: string,
    params: { limit?: number; before?: string }
  ): Promise<ChatMessage[]> {
    // TODO: Replace with ATProto chat record query
    return stubChatMessages.slice(0, params.limit ?? 50);
  },

  /**
   * Send a chat message (requires authenticated user)
   */
  async sendChatMessage(
    streamerDid: string,
    userId: string,
    text: string,
    replyTo?: string
  ): Promise<ChatMessage> {
    // TODO: Create ATProto place.stream.chat.message record
    const message: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: {
        did: `did:web:stream.backbay.io:u:${userId}`,
        handle: "you",
        backbay_user_id: userId,
        display_name: "You",
        is_verified: false,
      },
      text,
      created_at: new Date().toISOString(),
      reply_to: replyTo,
    };
    return message;
  },

  /**
   * Start streaming (go live)
   */
  async goLive(userId: string, options: GoLiveRequest): Promise<GoLiveResponse> {
    // TODO: Phase 3 - implement with identity bridge
    // 1. Get or create stream identity
    // 2. Decrypt stream key from vault
    // 3. Create Streamplace session
    return {
      rtmp_url: "rtmps://stream.backbay.io/live",
      stream_key: `sk_${userId}_${Date.now()}`,
      whip_url: "https://stream.backbay.io/whip",
      stream_id: `stream_${Date.now()}`,
      ingest_token: `tok_${Date.now()}`,
    };
  },

  /**
   * End current stream
   */
  async endStream(userId: string, streamId: string): Promise<void> {
    // TODO: Phase 3 - notify Streamplace session ended
  },
};
```

**Step 2: Commit**

```bash
git add apps/backbay/services/bff/src/modules/stream/stream.service.ts
git commit -m "feat(bff): add stream service with stub data"
```

---

### Task 1.4: BFF Stream Routes

**Files:**
- Create: `apps/backbay/services/bff/src/modules/stream/stream.routes.ts`
- Create: `apps/backbay/services/bff/src/modules/stream/index.ts`

**Step 1: Create routes**

```typescript
// apps/backbay/services/bff/src/modules/stream/stream.routes.ts

import { Elysia } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { success } from "../../core/types";
import { UnauthorizedError, NotFoundError } from "../../core/errors";
import { streamService } from "./stream.service";
import {
  LiveStreamsQuerySchema,
  GoLiveRequestSchema,
  ChatMessageRequestSchema,
} from "./stream.dto";

export const streamRoutes = new Elysia({ name: "stream-routes", prefix: "/stream" })
  .use(identityMiddleware)

  // List live streams
  .get(
    "/live",
    async ({ query }) => {
      const result = await streamService.listLive({
        category: query.category,
        limit: query.limit,
        cursor: query.cursor,
      });
      return success(result);
    },
    {
      query: LiveStreamsQuerySchema,
      detail: {
        tags: ["stream"],
        summary: "List live streams",
        description: "Get currently live streams, optionally filtered by category",
      },
    }
  )

  // Get specific stream
  .get(
    "/live/:did",
    async ({ params }) => {
      const stream = await streamService.getStream(decodeURIComponent(params.did));
      if (!stream) {
        throw new NotFoundError("stream", params.did);
      }
      return success(stream);
    },
    {
      detail: {
        tags: ["stream"],
        summary: "Get stream by DID",
        description: "Get details of a specific live stream",
      },
    }
  )

  // Get chat messages
  .get(
    "/live/:did/chat",
    async ({ params, query }) => {
      const messages = await streamService.getChatMessages(
        decodeURIComponent(params.did),
        { limit: Number(query.limit) || 50, before: query.before as string }
      );
      return success({ messages });
    },
    {
      detail: {
        tags: ["stream"],
        summary: "Get chat messages",
        description: "Get chat messages for a stream",
      },
    }
  )

  // Send chat message (requires auth)
  .post(
    "/live/:did/chat",
    async ({ params, body, identity }) => {
      if (identity.kind !== "user") {
        throw new UnauthorizedError("Authentication required to send chat messages");
      }
      const message = await streamService.sendChatMessage(
        decodeURIComponent(params.did),
        identity.userId,
        body.text,
        body.reply_to
      );
      return success(message);
    },
    {
      body: ChatMessageRequestSchema,
      detail: {
        tags: ["stream"],
        summary: "Send chat message",
        description: "Send a chat message to a stream (requires authentication)",
      },
    }
  )

  // Go live (requires auth)
  .post(
    "/go-live",
    async ({ body, identity }) => {
      if (identity.kind !== "user") {
        throw new UnauthorizedError("Authentication required to go live");
      }
      const result = await streamService.goLive(identity.userId, body);
      return success(result);
    },
    {
      body: GoLiveRequestSchema,
      detail: {
        tags: ["stream"],
        summary: "Go live",
        description: "Start streaming (requires authentication)",
      },
    }
  )

  // End stream (requires auth)
  .post(
    "/end-stream/:streamId",
    async ({ params, identity }) => {
      if (identity.kind !== "user") {
        throw new UnauthorizedError("Authentication required");
      }
      await streamService.endStream(identity.userId, params.streamId);
      return success({ ended: true });
    },
    {
      detail: {
        tags: ["stream"],
        summary: "End stream",
        description: "End current live stream (requires authentication)",
      },
    }
  );
```

**Step 2: Create module index**

```typescript
// apps/backbay/services/bff/src/modules/stream/index.ts

export { streamRoutes } from "./stream.routes";
export { streamService } from "./stream.service";
export * from "./stream.dto";
```

**Step 3: Commit**

```bash
git add apps/backbay/services/bff/src/modules/stream/
git commit -m "feat(bff): add stream routes and module index"
```

---

### Task 1.5: Register Stream Routes

**Files:**
- Modify: `apps/backbay/services/bff/src/app/routes.ts`

**Step 1: Read current routes file**

Run: `cat apps/backbay/services/bff/src/app/routes.ts`

**Step 2: Add stream routes import and use**

Add import at top:
```typescript
import { streamRoutes } from "../modules/stream";
```

Add to moduleRoutes chain:
```typescript
.use(streamRoutes)   // /api/v1/stream
```

**Step 3: Commit**

```bash
git add apps/backbay/services/bff/src/app/routes.ts
git commit -m "feat(bff): register stream routes"
```

---

### Task 1.6: Frontend Stream Store

**Files:**
- Create: `apps/backbay/client/web/src/state/streamStore.ts`

**Step 1: Create Zustand store**

```typescript
// apps/backbay/client/web/src/state/streamStore.ts

import { create } from "zustand";
import type {
  LiveStream,
  StreamChatMessage,
  PlaybackState,
  StreamCategory,
  Streamer,
} from "../types/stream";

interface StreamState {
  // Discovery
  liveStreams: LiveStream[];
  isLoadingStreams: boolean;
  streamsError: string | null;

  // Current playback
  currentStream: LiveStream | null;
  playbackState: PlaybackState;

  // Chat
  chatMessages: StreamChatMessage[];
  isLoadingChat: boolean;

  // Filters
  categoryFilter: StreamCategory | null;

  // Following (local state for now)
  following: string[]; // DIDs

  // Actions - Discovery
  setLiveStreams: (streams: LiveStream[]) => void;
  setStreamsLoading: (loading: boolean) => void;
  setStreamsError: (error: string | null) => void;
  setCategoryFilter: (category: StreamCategory | null) => void;

  // Actions - Playback
  setCurrentStream: (stream: LiveStream | null) => void;
  setPlaybackState: (state: PlaybackState) => void;

  // Actions - Chat
  setChatMessages: (messages: StreamChatMessage[]) => void;
  addChatMessage: (message: StreamChatMessage) => void;
  setChatLoading: (loading: boolean) => void;

  // Actions - Following
  follow: (did: string) => void;
  unfollow: (did: string) => void;
  isFollowing: (did: string) => boolean;

  // Selectors
  getFilteredStreams: () => LiveStream[];
  getFollowingStreams: () => LiveStream[];
  getLiveFollowing: () => LiveStream[];
}

export const useStreamStore = create<StreamState>((set, get) => ({
  // Initial state
  liveStreams: [],
  isLoadingStreams: false,
  streamsError: null,
  currentStream: null,
  playbackState: "idle",
  chatMessages: [],
  isLoadingChat: false,
  categoryFilter: null,
  following: [],

  // Discovery actions
  setLiveStreams: (streams) => set({ liveStreams: streams }),
  setStreamsLoading: (loading) => set({ isLoadingStreams: loading }),
  setStreamsError: (error) => set({ streamsError: error }),
  setCategoryFilter: (category) => set({ categoryFilter: category }),

  // Playback actions
  setCurrentStream: (stream) => set({ currentStream: stream }),
  setPlaybackState: (state) => set({ playbackState: state }),

  // Chat actions
  setChatMessages: (messages) => set({ chatMessages: messages }),
  addChatMessage: (message) =>
    set((state) => ({
      chatMessages: [...state.chatMessages, message].slice(-200), // Keep last 200
    })),
  setChatLoading: (loading) => set({ isLoadingChat: loading }),

  // Following actions
  follow: (did) =>
    set((state) => ({
      following: state.following.includes(did)
        ? state.following
        : [...state.following, did],
    })),
  unfollow: (did) =>
    set((state) => ({
      following: state.following.filter((d) => d !== did),
    })),
  isFollowing: (did) => get().following.includes(did),

  // Selectors
  getFilteredStreams: () => {
    const { liveStreams, categoryFilter } = get();
    if (!categoryFilter) return liveStreams;
    return liveStreams.filter((s) => s.category === categoryFilter);
  },

  getFollowingStreams: () => {
    const { liveStreams, following } = get();
    return liveStreams.filter((s) => following.includes(s.streamer.did));
  },

  getLiveFollowing: () => {
    const { liveStreams, following } = get();
    return liveStreams.filter((s) => following.includes(s.streamer.did));
  },
}));
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/state/streamStore.ts
git commit -m "feat(backbay): add stream Zustand store"
```

---

### Task 1.7: Stream API Client

**Files:**
- Create: `apps/backbay/client/web/src/lib/api/stream.ts`

**Step 1: Create API client**

```typescript
// apps/backbay/client/web/src/lib/api/stream.ts

import type {
  LiveStream,
  StreamChatMessage,
  StreamCategory,
  GoLiveOptions,
  GoLiveResult,
} from "../../types/stream";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface ApiResponse<T> {
  data: T;
}

interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

async function fetchApi<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const url = `${API_BASE}/api/v1${path}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
    credentials: "include",
  });

  if (!response.ok) {
    const error: ApiError = await response.json().catch(() => ({
      error: { code: "UNKNOWN", message: response.statusText },
    }));
    throw new Error(error.error.message);
  }

  const result: ApiResponse<T> = await response.json();
  return result.data;
}

export const streamApi = {
  /**
   * List live streams
   */
  async listLive(params?: {
    category?: StreamCategory;
    limit?: number;
    cursor?: string;
  }): Promise<{ streams: LiveStream[]; cursor?: string }> {
    const searchParams = new URLSearchParams();
    if (params?.category) searchParams.set("category", params.category);
    if (params?.limit) searchParams.set("limit", String(params.limit));
    if (params?.cursor) searchParams.set("cursor", params.cursor);

    const query = searchParams.toString();
    return fetchApi(`/stream/live${query ? `?${query}` : ""}`);
  },

  /**
   * Get stream by DID
   */
  async getStream(did: string): Promise<LiveStream> {
    return fetchApi(`/stream/live/${encodeURIComponent(did)}`);
  },

  /**
   * Get chat messages for a stream
   */
  async getChatMessages(
    did: string,
    params?: { limit?: number; before?: string }
  ): Promise<{ messages: StreamChatMessage[] }> {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set("limit", String(params.limit));
    if (params?.before) searchParams.set("before", params.before);

    const query = searchParams.toString();
    return fetchApi(
      `/stream/live/${encodeURIComponent(did)}/chat${query ? `?${query}` : ""}`
    );
  },

  /**
   * Send a chat message
   */
  async sendChatMessage(
    did: string,
    text: string,
    replyTo?: string
  ): Promise<StreamChatMessage> {
    return fetchApi(`/stream/live/${encodeURIComponent(did)}/chat`, {
      method: "POST",
      body: JSON.stringify({ text, reply_to: replyTo }),
    });
  },

  /**
   * Go live
   */
  async goLive(options: GoLiveOptions): Promise<GoLiveResult> {
    return fetchApi("/stream/go-live", {
      method: "POST",
      body: JSON.stringify(options),
    });
  },

  /**
   * End stream
   */
  async endStream(streamId: string): Promise<void> {
    await fetchApi(`/stream/end-stream/${streamId}`, {
      method: "POST",
    });
  },
};
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/lib/api/stream.ts
git commit -m "feat(backbay): add stream API client"
```

---

### Task 1.8: Stream Hooks

**Files:**
- Create: `apps/backbay/client/web/src/hooks/useStreams.ts`

**Step 1: Create hooks**

```typescript
// apps/backbay/client/web/src/hooks/useStreams.ts

import { useCallback, useEffect } from "react";
import { useStreamStore } from "../state/streamStore";
import { streamApi } from "../lib/api/stream";
import type { StreamCategory, LiveStream, GoLiveOptions } from "../types/stream";

/**
 * Hook for discovering live streams
 */
export function useLiveStreams(params?: { category?: StreamCategory }) {
  const {
    liveStreams,
    isLoadingStreams,
    streamsError,
    setLiveStreams,
    setStreamsLoading,
    setStreamsError,
    getFilteredStreams,
  } = useStreamStore();

  const fetchStreams = useCallback(async () => {
    setStreamsLoading(true);
    setStreamsError(null);

    try {
      const { streams } = await streamApi.listLive({
        category: params?.category,
        limit: 50,
      });
      setLiveStreams(streams);
    } catch (error) {
      setStreamsError(error instanceof Error ? error.message : "Failed to load streams");
    } finally {
      setStreamsLoading(false);
    }
  }, [params?.category, setLiveStreams, setStreamsLoading, setStreamsError]);

  useEffect(() => {
    fetchStreams();
  }, [fetchStreams]);

  return {
    streams: params?.category ? getFilteredStreams() : liveStreams,
    isLoading: isLoadingStreams,
    error: streamsError,
    refetch: fetchStreams,
  };
}

/**
 * Hook for current stream playback
 */
export function useStreamPlayer() {
  const {
    currentStream,
    playbackState,
    setCurrentStream,
    setPlaybackState,
  } = useStreamStore();

  const watchStream = useCallback(
    async (did: string) => {
      setPlaybackState("loading");
      try {
        const stream = await streamApi.getStream(did);
        setCurrentStream(stream);
        setPlaybackState("playing");
      } catch (error) {
        setPlaybackState("error");
        throw error;
      }
    },
    [setCurrentStream, setPlaybackState]
  );

  const stopWatching = useCallback(() => {
    setCurrentStream(null);
    setPlaybackState("idle");
  }, [setCurrentStream, setPlaybackState]);

  return {
    currentStream,
    playbackState,
    watchStream,
    stopWatching,
  };
}

/**
 * Hook for stream chat
 */
export function useStreamChat(did: string | null) {
  const {
    chatMessages,
    isLoadingChat,
    setChatMessages,
    addChatMessage,
    setChatLoading,
  } = useStreamStore();

  const fetchMessages = useCallback(async () => {
    if (!did) return;

    setChatLoading(true);
    try {
      const { messages } = await streamApi.getChatMessages(did);
      setChatMessages(messages);
    } catch (error) {
      console.error("Failed to fetch chat messages:", error);
    } finally {
      setChatLoading(false);
    }
  }, [did, setChatMessages, setChatLoading]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const sendMessage = useCallback(
    async (text: string, replyTo?: string) => {
      if (!did) return;

      try {
        const message = await streamApi.sendChatMessage(did, text, replyTo);
        addChatMessage(message);
        return message;
      } catch (error) {
        console.error("Failed to send message:", error);
        throw error;
      }
    },
    [did, addChatMessage]
  );

  return {
    messages: chatMessages,
    isLoading: isLoadingChat,
    sendMessage,
    refetch: fetchMessages,
  };
}

/**
 * Hook for following streamers
 */
export function useStreamFollowing() {
  const { following, follow, unfollow, isFollowing, getLiveFollowing } =
    useStreamStore();

  return {
    following,
    liveFollowing: getLiveFollowing(),
    follow,
    unfollow,
    isFollowing,
  };
}

/**
 * Hook for going live (Phase 3)
 */
export function useGoLive() {
  const goLive = useCallback(async (options: GoLiveOptions) => {
    return streamApi.goLive(options);
  }, []);

  const endStream = useCallback(async (streamId: string) => {
    return streamApi.endStream(streamId);
  }, []);

  return {
    goLive,
    endStream,
  };
}
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/hooks/useStreams.ts
git commit -m "feat(backbay): add stream hooks"
```

---

### Task 1.9: Refactor Live App

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Live/Live.tsx`

**Step 1: Read current Live.tsx**

Run: `cat apps/backbay/client/web/src/components/apps/Live/Live.tsx`

**Step 2: Refactor to use stream hooks**

The refactored component should:
1. Replace `stubChannels` with `useLiveStreams` hook
2. Replace `stubVideos` with stream data
3. Use `useStreamChat` for chat
4. Use `useStreamFollowing` for sidebar

Key changes:
- Import hooks from `../../../hooks/useStreams`
- Import types from `../../../types/stream`
- Replace local state with store selectors
- Map `LiveStream` to display format
- Show loading/error states

**Step 3: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Live/Live.tsx
git commit -m "refactor(backbay): wire Live app to stream API"
```

---

### Task 1.10: Phase 1 Integration Test

**Step 1: Start BFF server**

```bash
cd apps/backbay/services/bff && bun run dev
```

**Step 2: Test stream endpoints**

```bash
# List live streams
curl http://localhost:3001/api/v1/stream/live | jq

# Get specific stream
curl http://localhost:3001/api/v1/stream/live/did:web:stream.backbay.io:u:fab-master | jq

# Get chat
curl http://localhost:3001/api/v1/stream/live/did:web:stream.backbay.io:u:fab-master/chat | jq
```

Expected: JSON responses with stub data

**Step 3: Test frontend**

```bash
cd apps/backbay/client/web && bun run dev
```

Navigate to Live app, verify streams display.

**Step 4: Commit checkpoint**

```bash
git add -A
git commit -m "checkpoint: Phase 1 watch-only integration complete"
```

---

## Phase 2: Identity Bridge

### Task 2.1: Install Crypto Dependencies

**Files:**
- Modify: `apps/backbay/services/bff/package.json`

**Step 1: Install dependencies**

```bash
cd apps/backbay/services/bff
bun add @noble/secp256k1 @noble/hashes multiformats
```

**Step 2: Commit**

```bash
git add apps/backbay/services/bff/package.json apps/backbay/services/bff/bun.lockb
git commit -m "deps(bff): add crypto libraries for identity bridge"
```

---

### Task 2.2: Identity Bridge Service

**Files:**
- Create: `apps/backbay/services/bff/src/modules/stream/identity.bridge.ts`

**Step 1: Create identity bridge**

```typescript
// apps/backbay/services/bff/src/modules/stream/identity.bridge.ts

import * as secp256k1 from "@noble/secp256k1";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { base58btc } from "multiformats/bases/base58";
import type { StreamIdentity } from "./stream.dto";

// In production, these would be stored encrypted in a vault (e.g., AWS KMS, Vault)
// For now, we use an in-memory map for development
const identityStore = new Map<string, {
  identity: StreamIdentity;
  privateKeyHex: string; // In production: encrypted blob or KMS key reference
}>();

const PDS_URL = process.env.BACKBAY_PDS_URL || "https://stream.backbay.io";
const DID_PREFIX = "did:web:stream.backbay.io:u:";

/**
 * Generate a new secp256k1 keypair
 */
function generateKeypair(): { privateKey: Uint8Array; publicKey: Uint8Array } {
  const privateKey = secp256k1.utils.randomPrivateKey();
  const publicKey = secp256k1.getPublicKey(privateKey);
  return { privateKey, publicKey };
}

/**
 * Encode public key as multibase (base58btc with prefix)
 */
function encodePublicKeyMultibase(publicKey: Uint8Array): string {
  // secp256k1 multicodec prefix: 0xe7 0x01
  const prefixed = new Uint8Array([0xe7, 0x01, ...publicKey]);
  return base58btc.encode(prefixed);
}

/**
 * Generate DID and handle from user ID
 */
function generateDidAndHandle(userId: string): { did: string; handle: string } {
  // Sanitize userId for handle (alphanumeric + hyphens only)
  const sanitized = userId.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 32);
  return {
    did: `${DID_PREFIX}${userId}`,
    handle: `${sanitized}.stream.backbay.io`,
  };
}

export const identityBridge = {
  /**
   * Get or create stream identity for a Backbay user
   */
  async getOrCreateIdentity(backbayUserId: string): Promise<{
    identity: StreamIdentity;
    created: boolean;
  }> {
    // Check if identity already exists
    const existing = identityStore.get(backbayUserId);
    if (existing) {
      return { identity: existing.identity, created: false };
    }

    // Generate new keypair
    const { privateKey, publicKey } = generateKeypair();
    const { did, handle } = generateDidAndHandle(backbayUserId);

    const identity: StreamIdentity = {
      backbay_user_id: backbayUserId,
      did,
      handle,
      stream_key_id: `sk_${backbayUserId}_${Date.now()}`,
      stream_key_created_at: new Date().toISOString(),
      pds_url: PDS_URL,
      public_key_multibase: encodePublicKeyMultibase(publicKey),
    };

    // Store identity with encrypted private key
    // TODO: In production, encrypt with KMS or store in Vault
    identityStore.set(backbayUserId, {
      identity,
      privateKeyHex: bytesToHex(privateKey),
    });

    // TODO: Publish place.stream.key record to ATProto PDS
    // await publishStreamKeyRecord(did, publicKey);

    return { identity, created: true };
  },

  /**
   * Get existing identity (returns null if not found)
   */
  async getIdentity(backbayUserId: string): Promise<StreamIdentity | null> {
    const stored = identityStore.get(backbayUserId);
    return stored?.identity ?? null;
  },

  /**
   * Get decrypted stream key for ingest
   * Returns the key in a format suitable for RTMP stream key
   */
  async getStreamKey(backbayUserId: string): Promise<string | null> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return null;

    // Format: <privateKeyHex>@<did>
    // This format allows Streamplace to verify the key against the published record
    return `${stored.privateKeyHex}@${stored.identity.did}`;
  },

  /**
   * Rotate stream key (generate new keypair)
   */
  async rotateKey(backbayUserId: string): Promise<StreamIdentity | null> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return null;

    // Generate new keypair
    const { privateKey, publicKey } = generateKeypair();

    // Update identity
    const updatedIdentity: StreamIdentity = {
      ...stored.identity,
      stream_key_id: `sk_${backbayUserId}_${Date.now()}`,
      stream_key_rotated_at: new Date().toISOString(),
      public_key_multibase: encodePublicKeyMultibase(publicKey),
    };

    identityStore.set(backbayUserId, {
      identity: updatedIdentity,
      privateKeyHex: bytesToHex(privateKey),
    });

    // TODO: Update place.stream.key record on PDS

    return updatedIdentity;
  },

  /**
   * Revoke stream identity (delete key, remove from PDS)
   */
  async revokeIdentity(backbayUserId: string): Promise<boolean> {
    const existed = identityStore.has(backbayUserId);
    identityStore.delete(backbayUserId);

    // TODO: Delete place.stream.key record from PDS

    return existed;
  },

  /**
   * Sign data with user's stream key (for segment signing, etc.)
   */
  async signData(backbayUserId: string, data: Uint8Array): Promise<string | null> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return null;

    const privateKey = hexToBytes(stored.privateKeyHex);
    const hash = sha256(data);
    const signature = await secp256k1.signAsync(hash, privateKey);

    return bytesToHex(signature.toCompactRawBytes());
  },

  /**
   * Verify a signature against a user's public key
   */
  async verifySignature(
    backbayUserId: string,
    data: Uint8Array,
    signatureHex: string
  ): Promise<boolean> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return false;

    try {
      const publicKeyMultibase = stored.identity.public_key_multibase;
      const decoded = base58btc.decode(publicKeyMultibase);
      // Skip multicodec prefix (2 bytes)
      const publicKey = decoded.slice(2);

      const hash = sha256(data);
      const signature = secp256k1.Signature.fromCompact(hexToBytes(signatureHex));

      return secp256k1.verify(signature, hash, publicKey);
    } catch {
      return false;
    }
  },
};
```

**Step 2: Commit**

```bash
git add apps/backbay/services/bff/src/modules/stream/identity.bridge.ts
git commit -m "feat(bff): add identity bridge for stream key management"
```

---

### Task 2.3: Identity Routes

**Files:**
- Modify: `apps/backbay/services/bff/src/modules/stream/stream.routes.ts`

**Step 1: Add identity endpoints to routes**

Add these routes after the existing ones:

```typescript
// Add to stream.routes.ts

import { identityBridge } from "./identity.bridge";
import { CreateStreamIdentityResponseSchema, StreamIdentitySchema } from "./stream.dto";

// ... existing routes ...

// Get or create stream identity (requires auth)
.get(
  "/identity",
  async ({ identity }) => {
    if (identity.kind !== "user") {
      throw new UnauthorizedError("Authentication required");
    }
    const result = await identityBridge.getOrCreateIdentity(identity.userId);
    return success(result);
  },
  {
    response: CreateStreamIdentityResponseSchema,
    detail: {
      tags: ["stream"],
      summary: "Get or create stream identity",
      description: "Get existing stream identity or create new one for authenticated user",
    },
  }
)

// Rotate stream key (requires auth)
.post(
  "/identity/rotate-key",
  async ({ identity }) => {
    if (identity.kind !== "user") {
      throw new UnauthorizedError("Authentication required");
    }
    const updated = await identityBridge.rotateKey(identity.userId);
    if (!updated) {
      throw new NotFoundError("stream identity", identity.userId);
    }
    return success({ identity: updated });
  },
  {
    detail: {
      tags: ["stream"],
      summary: "Rotate stream key",
      description: "Generate a new stream key (invalidates old key)",
    },
  }
)

// Revoke stream identity (requires auth)
.delete(
  "/identity",
  async ({ identity }) => {
    if (identity.kind !== "user") {
      throw new UnauthorizedError("Authentication required");
    }
    const revoked = await identityBridge.revokeIdentity(identity.userId);
    return success({ revoked });
  },
  {
    detail: {
      tags: ["stream"],
      summary: "Revoke stream identity",
      description: "Delete stream identity and revoke stream key",
    },
  }
)
```

**Step 2: Commit**

```bash
git add apps/backbay/services/bff/src/modules/stream/stream.routes.ts
git commit -m "feat(bff): add identity management routes"
```

---

### Task 2.4: Update Stream Service for Identity

**Files:**
- Modify: `apps/backbay/services/bff/src/modules/stream/stream.service.ts`

**Step 1: Update goLive to use identity bridge**

```typescript
// Update goLive method in stream.service.ts

import { identityBridge } from "./identity.bridge";

// Replace the goLive method:
async goLive(userId: string, options: GoLiveRequest): Promise<GoLiveResponse> {
  // Get or create stream identity
  const { identity } = await identityBridge.getOrCreateIdentity(userId);

  // Get decrypted stream key
  const streamKey = await identityBridge.getStreamKey(userId);
  if (!streamKey) {
    throw new Error("Failed to retrieve stream key");
  }

  // Create stream session (would call Streamplace API in production)
  const streamId = `stream_${Date.now()}`;

  // TODO: POST to Streamplace to create session
  // await fetch(`${STREAMPLACE_API}/xrpc/place.stream.server.createSession`, {
  //   method: 'POST',
  //   headers: { 'Authorization': `Bearer ${streamKey}` },
  //   body: JSON.stringify({ title: options.title, ... })
  // });

  return {
    rtmp_url: "rtmps://stream.backbay.io/live",
    stream_key: streamKey,
    whip_url: "https://stream.backbay.io/whip",
    stream_id: streamId,
    ingest_token: `tok_${streamId}`,
  };
},
```

**Step 2: Commit**

```bash
git add apps/backbay/services/bff/src/modules/stream/stream.service.ts
git commit -m "feat(bff): integrate identity bridge with go-live flow"
```

---

### Task 2.5: Frontend Identity Types & API

**Files:**
- Modify: `apps/backbay/client/web/src/lib/api/stream.ts`

**Step 1: Add identity API methods**

```typescript
// Add to stream.ts API client

/**
 * Get or create stream identity for current user
 */
async getIdentity(): Promise<{
  identity: StreamIdentity;
  created: boolean;
}> {
  return fetchApi("/stream/identity");
},

/**
 * Rotate stream key
 */
async rotateKey(): Promise<{ identity: StreamIdentity }> {
  return fetchApi("/stream/identity/rotate-key", { method: "POST" });
},

/**
 * Revoke stream identity
 */
async revokeIdentity(): Promise<{ revoked: boolean }> {
  return fetchApi("/stream/identity", { method: "DELETE" });
},
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/lib/api/stream.ts
git commit -m "feat(backbay): add identity API methods"
```

---

### Task 2.6: Phase 2 Integration Test

**Step 1: Test identity endpoints**

```bash
# These require authentication - use a test token
# First, get a session token from login

# Get/create identity
curl -H "Authorization: Bearer <token>" \
  http://localhost:3001/api/v1/stream/identity | jq

# Rotate key
curl -X POST -H "Authorization: Bearer <token>" \
  http://localhost:3001/api/v1/stream/identity/rotate-key | jq
```

**Step 2: Commit checkpoint**

```bash
git add -A
git commit -m "checkpoint: Phase 2 identity bridge complete"
```

---

## Phase 3: Go-Live (Manual Streaming)

### Task 3.1: Go-Live Modal Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Live/GoLiveModal.tsx`

**Step 1: Create the modal**

```typescript
// apps/backbay/client/web/src/components/apps/Live/GoLiveModal.tsx

import React, { useState } from "react";
import styled from "styled-components";
import type { StreamCategory, GoLiveResult } from "../../../types/stream";

interface GoLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoLive: (result: GoLiveResult) => void;
  goLive: (options: {
    title: string;
    category: StreamCategory;
    distribution: { allow_syndication: boolean; vod_retention_days: number };
  }) => Promise<GoLiveResult>;
}

const categories: { value: StreamCategory; label: string; icon: string }[] = [
  { value: "fab", label: "Fab Run", icon: "⚙" },
  { value: "trading", label: "Trading", icon: "◈" },
  { value: "verification", label: "Verification", icon: "✓" },
  { value: "general", label: "General", icon: "◉" },
];

export function GoLiveModal({ isOpen, onClose, onGoLive, goLive }: GoLiveModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<StreamCategory>("general");
  const [allowSyndication, setAllowSyndication] = useState(true);
  const [vodRetention, setVodRetention] = useState(7);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GoLiveResult | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await goLive({
        title: title.trim(),
        category,
        distribution: {
          allow_syndication: allowSyndication,
          vod_retention_days: vodRetention,
        },
      });
      setResult(res);
      onGoLive(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to go live");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setTitle("");
    setCategory("general");
    setResult(null);
    setError(null);
    onClose();
  };

  return (
    <Overlay onClick={handleClose}>
      <Modal onClick={(e) => e.stopPropagation()}>
        <Header>
          <Title>GO LIVE</Title>
          <CloseButton onClick={handleClose}>×</CloseButton>
        </Header>

        {result ? (
          <Content>
            <SuccessMessage>Stream ready!</SuccessMessage>
            <KeySection>
              <KeyLabel>RTMP URL</KeyLabel>
              <KeyValue>{result.rtmp_url}</KeyValue>
            </KeySection>
            <KeySection>
              <KeyLabel>STREAM KEY</KeyLabel>
              <KeyValue $secret>
                {result.stream_key.slice(0, 20)}...
                <CopyButton onClick={() => navigator.clipboard.writeText(result.stream_key)}>
                  Copy
                </CopyButton>
              </KeyValue>
            </KeySection>
            <Instructions>
              Copy these into OBS or your streaming software.
              <br />
              Set keyframe interval to 1 second and disable B-frames.
            </Instructions>
            <ButtonRow>
              <Button onClick={handleClose}>Done</Button>
            </ButtonRow>
          </Content>
        ) : (
          <Form onSubmit={handleSubmit}>
            <Field>
              <Label>STREAM TITLE</Label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What are you streaming?"
                maxLength={200}
                autoFocus
              />
            </Field>

            <Field>
              <Label>CATEGORY</Label>
              <CategoryGrid>
                {categories.map((cat) => (
                  <CategoryButton
                    key={cat.value}
                    type="button"
                    $selected={category === cat.value}
                    onClick={() => setCategory(cat.value)}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </CategoryButton>
                ))}
              </CategoryGrid>
            </Field>

            <Field>
              <Label>DISTRIBUTION</Label>
              <CheckboxRow>
                <Checkbox
                  type="checkbox"
                  checked={allowSyndication}
                  onChange={(e) => setAllowSyndication(e.target.checked)}
                />
                <span>Allow syndication to other broadcasters</span>
              </CheckboxRow>
            </Field>

            <Field>
              <Label>VOD RETENTION</Label>
              <Select
                value={vodRetention}
                onChange={(e) => setVodRetention(Number(e.target.value))}
              >
                <option value={-1}>Keep forever</option>
                <option value={1}>1 day</option>
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </Select>
            </Field>

            {error && <ErrorMessage>{error}</ErrorMessage>}

            <ButtonRow>
              <Button type="button" $secondary onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Starting..." : "Get Stream Key"}
              </Button>
            </ButtonRow>
          </Form>
        )}
      </Modal>
    </Overlay>
  );
}

// Styled components
const Overlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
`;

const Modal = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  border: 2px solid ${({ theme }) => theme.colors.borderMid};
  width: 100%;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 1.25rem;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
  letter-spacing: 0.1em;
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 24px;
  cursor: pointer;
  padding: 0;
  line-height: 1;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const Content = styled.div`
  padding: 20px;
`;

const Form = styled.form`
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Label = styled.label`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const Input = styled.input`
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  padding: 12px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Select = styled.select`
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  padding: 12px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const CategoryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
`;

const CategoryButton = styled.button<{ $selected?: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.bgRaised : theme.colors.bgVoid};
  border: 1px solid
    ${({ $selected, theme }) =>
      $selected ? theme.colors.gold : theme.colors.borderSubtle};
  color: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
`;

const Checkbox = styled.input`
  accent-color: ${({ theme }) => theme.colors.gold};
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  margin-top: 8px;
`;

const Button = styled.button<{ $secondary?: boolean }>`
  padding: 12px 24px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all 0.15s ease;

  background: ${({ $secondary, theme }) =>
    $secondary ? "transparent" : theme.colors.gold};
  border: 1px solid
    ${({ $secondary, theme }) =>
      $secondary ? theme.colors.borderSubtle : theme.colors.gold};
  color: ${({ $secondary, theme }) =>
    $secondary ? theme.colors.textDim : theme.colors.bgVoid};

  &:hover:not(:disabled) {
    background: ${({ $secondary, theme }) =>
      $secondary ? theme.colors.bgRaised : theme.colors.goldDim};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const SuccessMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 1.25rem;
  color: ${({ theme }) => theme.colors.gold};
  text-align: center;
  margin-bottom: 20px;
`;

const KeySection = styled.div`
  margin-bottom: 16px;
`;

const KeyLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 0.7rem;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.08em;
  margin-bottom: 4px;
`;

const KeyValue = styled.div<{ $secret?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBright};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
  align-items: center;
  word-break: break-all;
`;

const CopyButton = styled.button`
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  padding: 4px 8px;
  cursor: pointer;
  margin-left: 8px;
  flex-shrink: 0;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Instructions = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textDim};
  line-height: 1.5;
  margin: 16px 0;
`;

const ErrorMessage = styled.div`
  color: #c44;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  padding: 10px;
  background: rgba(204, 68, 68, 0.1);
  border: 1px solid rgba(204, 68, 68, 0.3);
`;
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Live/GoLiveModal.tsx
git commit -m "feat(backbay): add GoLiveModal component"
```

---

### Task 3.2: Integrate Go-Live into Live App

**Files:**
- Modify: `apps/backbay/client/web/src/components/apps/Live/Live.tsx`

**Step 1: Add go-live button and modal to Live app**

Add imports:
```typescript
import { GoLiveModal } from "./GoLiveModal";
import { useGoLive } from "../../../hooks/useStreams";
```

Add state and hook:
```typescript
const [showGoLive, setShowGoLive] = useState(false);
const { goLive } = useGoLive();
```

Add modal at end of component:
```tsx
<GoLiveModal
  isOpen={showGoLive}
  onClose={() => setShowGoLive(false)}
  onGoLive={(result) => {
    console.log("Stream started:", result);
    // Could show in-app notification or update UI
  }}
  goLive={goLive}
/>
```

Add Go Live button in footer/header area:
```tsx
<GoLiveButton onClick={() => setShowGoLive(true)}>
  GO LIVE
</GoLiveButton>
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Live/Live.tsx
git commit -m "feat(backbay): integrate go-live into Live app"
```

---

### Task 3.3: Stream Chat Component

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Live/StreamChat.tsx`

**Step 1: Create chat component**

```typescript
// apps/backbay/client/web/src/components/apps/Live/StreamChat.tsx

import React, { useState, useRef, useEffect } from "react";
import styled from "styled-components";
import { useStreamChat } from "../../../hooks/useStreams";
import { useAuthStore } from "../../../state/authStore";

interface StreamChatProps {
  streamerDid: string;
}

export function StreamChat({ streamerDid }: StreamChatProps) {
  const { messages, isLoading, sendMessage } = useStreamChat(streamerDid);
  const { isAuthenticated } = useAuthStore();
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isSending) return;

    setIsSending(true);
    try {
      await sendMessage(inputValue.trim());
      setInputValue("");
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsSending(false);
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <Container>
      <Header>
        <Title>CHAT</Title>
        <MessageCount>{messages.length} messages</MessageCount>
      </Header>

      <MessagesContainer>
        {isLoading ? (
          <LoadingMessage>Loading chat...</LoadingMessage>
        ) : messages.length === 0 ? (
          <EmptyMessage>No messages yet. Be the first!</EmptyMessage>
        ) : (
          messages.map((msg) => (
            <Message key={msg.id}>
              <MessageMeta>
                <Sender $verified={msg.sender.is_verified}>
                  {msg.sender.display_name}
                </Sender>
                <Time>{formatTime(msg.created_at)}</Time>
              </MessageMeta>
              <MessageText>{msg.text}</MessageText>
            </Message>
          ))
        )}
        <div ref={messagesEndRef} />
      </MessagesContainer>

      <InputContainer onSubmit={handleSubmit}>
        {isAuthenticated ? (
          <>
            <Input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a message..."
              maxLength={500}
              disabled={isSending}
            />
            <SendButton type="submit" disabled={!inputValue.trim() || isSending}>
              Send
            </SendButton>
          </>
        ) : (
          <LoginPrompt>Sign in to chat</LoginPrompt>
        )}
      </InputContainer>
    </Container>
  );
}

// Styled components
const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.08em;
`;

const MessageCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.7rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MessagesContainer = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Message = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const MessageMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Sender = styled.span<{ $verified?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  font-weight: 600;
  color: ${({ $verified, theme }) =>
    $verified ? theme.colors.gold : theme.colors.textBright};

  ${({ $verified }) =>
    $verified &&
    `
    &::after {
      content: " ✓";
      font-size: 10px;
    }
  `}
`;

const Time = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MessageText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0;
  line-height: 1.4;
  word-break: break-word;
`;

const LoadingMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  padding: 20px;
`;

const EmptyMessage = styled(LoadingMessage)``;

const InputContainer = styled.form`
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Input = styled.input`
  flex: 1;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  padding: 10px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.borderMid};
  }

  &:disabled {
    opacity: 0.5;
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const SendButton = styled.button`
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  color: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  font-weight: 600;
  padding: 10px 16px;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.goldDim};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const LoginPrompt = styled.div`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  padding: 10px;
`;
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Live/StreamChat.tsx
git commit -m "feat(backbay): add StreamChat component"
```

---

### Task 3.4: Export Live Components

**Files:**
- Create: `apps/backbay/client/web/src/components/apps/Live/index.ts`

**Step 1: Create index file**

```typescript
// apps/backbay/client/web/src/components/apps/Live/index.ts

export { Live } from "./Live";
export { GoLiveModal } from "./GoLiveModal";
export { StreamChat } from "./StreamChat";
```

**Step 2: Commit**

```bash
git add apps/backbay/client/web/src/components/apps/Live/index.ts
git commit -m "feat(backbay): add Live component exports"
```

---

### Task 3.5: Phase 3 Integration Test

**Step 1: Test go-live flow**

1. Start BFF: `cd apps/backbay/services/bff && bun run dev`
2. Start frontend: `cd apps/backbay/client/web && bun run dev`
3. Navigate to Live app
4. Click "GO LIVE" button
5. Fill form and submit
6. Verify stream key is displayed

**Step 2: Test chat**

1. Select a stream
2. View chat messages (stub data)
3. If authenticated, try sending message

**Step 3: Final commit**

```bash
git add -A
git commit -m "checkpoint: Phases 1-2-3 complete - watch, identity, go-live"
```

---

## Summary

### Phase 1: Watch-Only (Tasks 1.1-1.10)
- Stream types and DTOs
- BFF stream module (service, routes)
- Frontend store and hooks
- API client
- Refactored Live app

### Phase 2: Identity Bridge (Tasks 2.1-2.6)
- Crypto dependencies
- Identity bridge service (key generation, rotation)
- Identity management routes
- Integrated with go-live flow

### Phase 3: Go-Live (Tasks 3.1-3.5)
- GoLiveModal component
- StreamChat component
- Integration with Live app

**Total Tasks**: 21
**Estimated Commits**: 21+

---

*Document ID: IMPL-2026-0116-STREAM-P123*
*Classification: INTERNAL*
