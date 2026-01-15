import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { getSupabaseUser } from "@/lib/supabaseClient";
import {
  getLivekitClientUrl,
  getLivekitServerConfig,
} from "@/lib/media/livekitConfig";
import { getMediaRoomIdFromRequest } from "@/lib/media/mediaRoom";
import { mediaJoinValidator } from "@/lib/media/mediaJoinValidation";
import type {
  MediaJoinRequest,
  MediaJoinResponse,
  MediaRole,
} from "@/types/media";

function parseRequest(body: unknown): MediaJoinRequest | null {
  if (!body || typeof body !== "object") return null;
  const value = body as Record<string, unknown>;
  if (value.kind === "pod" && typeof value.podId === "string") {
    return { kind: "pod", podId: value.podId };
  }
  if (value.kind === "mission" && typeof value.missionId === "string") {
    return { kind: "mission", missionId: value.missionId };
  }
  if (value.kind === "lobby" && typeof value.lobbyId === "string") {
    return { kind: "lobby", lobbyId: value.lobbyId };
  }
  return null;
}

async function createToken({
  roomName,
  identity,
  role,
  apiKey,
  apiSecret,
}: {
  roomName: string;
  identity: string;
  role: MediaRole;
  apiKey: string;
  apiSecret: string;
}): Promise<string> {
  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    name: identity,
  });

  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: role !== "listener",
    canSubscribe: true,
    canPublishData: true,
  });

  return await token.toJwt();
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json().catch(() => null);
    const parsed = parseRequest(body);

    if (!parsed) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    const user = await getSupabaseUser();
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const roomName = getMediaRoomIdFromRequest(parsed);
    const role = await mediaJoinValidator(user.id, parsed);
    if (!role) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    const { apiKey, apiSecret } = getLivekitServerConfig();

    const token = await createToken({
      roomName,
      identity: user.id,
      role,
      apiKey,
      apiSecret,
    });

    const response: MediaJoinResponse = {
      token,
      url: getLivekitClientUrl(),
      roomName,
      identity: user.id,
      role,
    };

    return NextResponse.json(response);
  } catch (error) {
    // Error logged for debugging media join failures
    if (process.env.NODE_ENV === "development") {
      // eslint-disable-next-line no-console
      console.error("media join error", error);
    }
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500 }
    );
  }
}
