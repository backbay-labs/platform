import { AccessToken } from "livekit-server-sdk";
import { env } from "./env";

export function mintLiveKitToken(options: {
  room: string;
  identity: string;
  name?: string;
  ttlSeconds?: number;
  metadata?: Record<string, string>;
}) {
  if (!env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
    throw new Error("LiveKit credentials not configured");
  }

  const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: options.identity,
    name: options.name,
    ttl: options.ttlSeconds,
    metadata: options.metadata ? JSON.stringify(options.metadata) : undefined,
  });

  token.addGrant({ roomJoin: true, room: options.room });

  return token.toJwt();
}
