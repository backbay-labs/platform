const isServer =
  typeof window === "undefined" ||
  process.env.VITEST !== undefined ||
  process.env.NODE_ENV === "test";

function assertServerOnly(varName: string) {
  if (!isServer) {
    throw new Error(
      `${varName} is only accessible from server-side contexts to avoid leaking secrets.`
    );
  }
}

function requireEnv(name: string, message: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(message);
  }
  return value;
}

export interface LivekitServerConfig {
  apiKey: string;
  apiSecret: string;
  wsUrl: string;
}

export function getLivekitApiKey(): string {
  assertServerOnly("LIVEKIT_API_KEY");
  return requireEnv(
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_KEY is required in server environments for LiveKit token generation."
  );
}

export function getLivekitApiSecret(): string {
  assertServerOnly("LIVEKIT_API_SECRET");
  return requireEnv(
    "LIVEKIT_API_SECRET",
    "LIVEKIT_API_SECRET is required in server environments for LiveKit token generation."
  );
}

export function getLivekitWsUrl(): string {
  assertServerOnly("LIVEKIT_WS_URL");
  return requireEnv(
    "LIVEKIT_WS_URL",
    "LIVEKIT_WS_URL is required in server environments for LiveKit connectivity."
  );
}

export function getPublicLivekitWsUrl(): string {
  return requireEnv(
    "NEXT_PUBLIC_LIVEKIT_WS_URL",
    "NEXT_PUBLIC_LIVEKIT_WS_URL must be set to connect clients to LiveKit."
  );
}

// Server-only: returns all secret LiveKit config values.
export function getLivekitServerConfig(): LivekitServerConfig {
  return {
    apiKey: getLivekitApiKey(),
    apiSecret: getLivekitApiSecret(),
    wsUrl: getLivekitWsUrl(),
  };
}

// Client-safe: returns the public LiveKit websocket URL.
export function getLivekitClientUrl(): string {
  return getPublicLivekitWsUrl();
}
