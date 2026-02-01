import { env } from "../../lib/env";
import type { RenderFrame } from "./avatar.dto";

const DEFAULT_TIMEOUT_MS = 1200;
const DEFAULT_CONTENT_TYPE = "image/jpeg";

export function isNeuralAvatarEnabled(): boolean {
  return Boolean(env.AVATAR_NEURAL_ENDPOINT);
}

export async function renderNeuralFrame(params: {
  sessionId: string;
  frameData: string;
  timestamp: string;
}): Promise<RenderFrame> {
  const endpoint = env.AVATAR_NEURAL_ENDPOINT;
  if (!endpoint) {
    throw new Error("AVATAR_NEURAL_ENDPOINT is not configured");
  }

  const controller = new AbortController();
  const timeoutMs = env.AVATAR_NEURAL_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${endpoint}/v1/render`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(env.AVATAR_NEURAL_TOKEN ? { "x-avatar-token": env.AVATAR_NEURAL_TOKEN } : {}),
      },
      body: JSON.stringify({
        sessionId: params.sessionId,
        frameData: params.frameData,
        timestamp: params.timestamp,
        contentType: DEFAULT_CONTENT_TYPE,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Neural render failed (${response.status})`);
    }

    const data = (await response.json()) as Partial<RenderFrame> & {
      image?: string;
      width?: number;
      height?: number;
      contentType?: string;
      latencyMs?: number;
    };

    if (!data.image) {
      throw new Error("Neural render response missing image");
    }

    return {
      image: data.image,
      timestamp: params.timestamp,
      width: data.width,
      height: data.height,
      contentType: data.contentType ?? DEFAULT_CONTENT_TYPE,
      latencyMs: data.latencyMs,
    };
  } finally {
    clearTimeout(timeout);
  }
}
