import type { MediaJoinRequest, MediaJoinResponse } from "@/types/media";

interface JoinOptions {
  signal?: AbortSignal;
}

export async function joinMediaRoom(
  payload: MediaJoinRequest,
  options?: JoinOptions
): Promise<MediaJoinResponse> {
  const res = await fetch("/api/media/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: options?.signal,
  });

  if (!res.ok) {
    let errorCode = res.statusText || "unknown_error";
    try {
      const json = (await res.json()) as { error?: string };
      if (json?.error) errorCode = json.error;
    } catch {
      const text = await res.text();
      if (text) errorCode = text;
    }
    throw new Error(`Join media room failed (${res.status}): ${errorCode}`);
  }

  const data = (await res.json()) as MediaJoinResponse;
  return data;
}
