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
