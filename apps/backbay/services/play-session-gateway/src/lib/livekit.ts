import {
  AccessToken,
  IngressClient,
  IngressInput,
  IngressAudioEncodingPreset,
  IngressVideoEncodingPreset,
} from "livekit-server-sdk";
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

export async function createLiveKitIngress(options: {
  room: string;
  name: string;
  identity: string;
}) {
  if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
    return null;
  }

  const host = normalizeLiveKitHost(env.LIVEKIT_URL);
  const ingressClient = new IngressClient(host, env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);

  const info = await ingressClient.createIngress(IngressInput.RTMP_INPUT, {
    name: options.name,
    roomName: options.room,
    participantName: "ingress",
    participantIdentity: options.identity,
    audio: {
      preset: IngressAudioEncodingPreset.OPUS_STEREO_96KBPS,
    },
    video: {
      preset: IngressVideoEncodingPreset.H264_720P_30FPS_3_LAYERS,
    },
  });

  return {
    ingress_id: info.ingressId,
    url: info.url,
    stream_key: info.streamKey,
  };
}

function normalizeLiveKitHost(url: string) {
  if (url.startsWith("wss://")) return `https://${url.slice(6)}`;
  if (url.startsWith("ws://")) return `http://${url.slice(5)}`;
  return url;
}
