import type {
  PlaySessionCreateRequest,
  PlaySessionCreateResponse,
  JsonRpcRequest,
  JsonRpcResponse,
  LiveKitTokenResponse,
  AssetPackRecord,
} from "@/types/playSession";

const PLAY_GATEWAY_BASE =
  process.env.NEXT_PUBLIC_PLAY_SESSION_GATEWAY_URL ||
  process.env.NEXT_PUBLIC_PLAY_GATEWAY_URL ||
  "http://localhost:7345";

export class PlayGatewayError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown
  ) {
    super(message);
    this.name = "PlayGatewayError";
  }
}

async function fetchGateway<T>(
  path: string,
  options?: RequestInit,
  capabilityToken?: string
): Promise<T> {
  const url = `${PLAY_GATEWAY_BASE}${path}`;
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options?.headers,
  };

  if (capabilityToken) {
    (headers as Record<string, string>).Authorization = `Bearer ${capabilityToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const message =
      (errorBody && (errorBody.error as string | undefined)) ||
      response.statusText ||
      "Request failed";
    throw new PlayGatewayError(message, response.status, errorBody);
  }

  return response.json() as Promise<T>;
}

export const playSessionApi = {
  createSession(input: PlaySessionCreateRequest): Promise<PlaySessionCreateResponse> {
    return fetchGateway("/play-sessions", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  importAssetPack(input: { source_path: string; label?: string }): Promise<AssetPackRecord> {
    return fetchGateway("/play-assets/rct2/import", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async uploadAssetPack(file: File, label?: string): Promise<AssetPackRecord> {
    const formData = new FormData();
    formData.append("file", file);
    if (label) formData.append("label", label);

    const response = await fetch(`${PLAY_GATEWAY_BASE}/play-assets/rct2/upload`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      const message =
        (errorBody && (errorBody.error as string | undefined)) ||
        response.statusText ||
        "Request failed";
      throw new PlayGatewayError(message, response.status, errorBody);
    }

    return response.json() as Promise<AssetPackRecord>;
  },

  callRpc<T = unknown>(
    sessionId: string,
    capabilityToken: string,
    request: JsonRpcRequest
  ): Promise<JsonRpcResponse<T>> {
    return fetchGateway(`/play-sessions/${sessionId}/rpc`, {
      method: "POST",
      body: JSON.stringify(request),
    }, capabilityToken);
  },

  mintLiveKitToken(
    sessionId: string,
    capabilityToken: string,
    input: { identity: string; name?: string; ttl_seconds?: number }
  ): Promise<LiveKitTokenResponse> {
    return fetchGateway(`/play-sessions/${sessionId}/tokens/livekit`, {
      method: "POST",
      body: JSON.stringify(input),
    }, capabilityToken);
  },

  endSession(
    sessionId: string,
    capabilityToken: string,
    input?: { publish?: boolean; bundle_cid?: string; save_final_hash?: string }
  ): Promise<Record<string, unknown>> {
    return fetchGateway(`/play-sessions/${sessionId}/end`, {
      method: "POST",
      body: input ? JSON.stringify(input) : undefined,
    }, capabilityToken);
  },
};
