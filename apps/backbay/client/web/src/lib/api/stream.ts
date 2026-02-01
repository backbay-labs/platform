// apps/backbay/client/web/src/lib/api/stream.ts

import type {
  LiveStream,
  StreamChatMessage,
  StreamCategory,
  GoLiveOptions,
  GoLiveResult,
  StreamIdentity,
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
};
