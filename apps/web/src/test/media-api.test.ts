import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { POST as mediaJoinPost } from "../app/api/media/join/route";
import { validateMediaJoinRequest, setMediaJoinValidator, mediaJoinValidator } from "../lib/media/mediaJoinValidation";
import { joinMediaRoom } from "../lib/media/joinMediaRoom";
import { getSupabaseUser } from "../lib/supabaseClient";
import {
  getLivekitClientUrl,
  getLivekitServerConfig,
} from "../lib/media/livekitConfig";
import type { MediaJoinRequest, MediaJoinResponse } from "../types/media";

var accessTokenSpy: ReturnType<typeof vi.fn>;

vi.mock("livekit-server-sdk", () => {
  accessTokenSpy = vi.fn();
  class AccessToken {
    grants: unknown[] = [];
    identity?: string;
    constructor(
      apiKey: string,
      apiSecret: string,
      options?: { identity?: string; name?: string }
    ) {
      accessTokenSpy(apiKey, apiSecret, options);
      this.identity = options?.identity;
    }
    addGrant = vi.fn((grant: unknown) => this.grants.push(grant));
    toJwt = vi.fn(() => {
      const room = (this.grants[0] as { room?: string })?.room ?? "room";
      return `jwt-${this.identity}-${room}`;
    });
  }

  return { AccessToken };
});

vi.mock("../lib/supabaseClient", () => ({
  getSupabaseUser: vi.fn(),
}));

vi.mock("../lib/media/livekitConfig", () => ({
  getLivekitServerConfig: vi.fn(),
  getLivekitClientUrl: vi.fn(),
}));

vi.mock("../lib/media/mediaLogger", () => ({
  logMediaEvent: vi.fn(),
}));

describe("POST /api/media/join", () => {
  const supabaseUser = { id: "supabase-user", email: "user@example.com" };

  beforeEach(() => {
    vi.mocked(getSupabaseUser).mockResolvedValue(
      supabaseUser as unknown as Awaited<ReturnType<typeof getSupabaseUser>>
    );
    vi.mocked(getLivekitServerConfig).mockReturnValue({
      apiKey: "key",
      apiSecret: "secret",
      wsUrl: "wss://server.livekit",
    });
    vi.mocked(getLivekitClientUrl).mockReturnValue("wss://public.livekit");
    accessTokenSpy.mockClear();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
    setMediaJoinValidator(validateMediaJoinRequest);
  });

  async function call(body: unknown) {
    const req = new Request("http://localhost/api/media/join", {
      method: "POST",
      body: JSON.stringify(body),
    });
    return mediaJoinPost(req);
  }

  const cases: Array<{ body: MediaJoinRequest; expectedRoom: string }> = [
    { body: { kind: "pod", podId: "pod-1" }, expectedRoom: "pod:pod-1" },
    { body: { kind: "mission", missionId: "mission-9" }, expectedRoom: "mission:mission-9" },
    { body: { kind: "lobby", lobbyId: "mission-lobby:42" }, expectedRoom: "lobby:mission-lobby:42" },
  ];

  it.each(cases)("returns token response for $body.kind", async ({ body, expectedRoom }) => {
    const res = await call(body);
    expect(res.status).toBe(200);
    const json = (await res.json()) as MediaJoinResponse;
    expect(json.roomName).toBe(expectedRoom);
    expect(json.identity).toBe("supabase-user");
    expect(json.token).toContain(expectedRoom);
    expect(json.url).toBe("wss://public.livekit");
    expect(accessTokenSpy).toHaveBeenCalledWith(
      "key",
      "secret",
      expect.objectContaining({ identity: "supabase-user" })
    );
  });

  it("rejects when unauthenticated", async () => {
    vi.mocked(getSupabaseUser).mockResolvedValue(null);

    const res = await call({ kind: "pod", podId: "pod-1" });
    expect(res.status).toBe(401);
    expect(accessTokenSpy).not.toHaveBeenCalled();
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("returns 400 for invalid payload", async () => {
    const res = await call({ kind: "pod" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request" });
  });

  it("returns 403 when membership validation fails", async () => {
    setMediaJoinValidator(
      vi.fn().mockResolvedValueOnce(null) as any
    );

    const res = await call({ kind: "pod", podId: "pod-1" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
    expect(mediaJoinValidator).toHaveBeenCalled();
  });

  it("returns 500 when env is missing", async () => {
    vi.mocked(getLivekitServerConfig).mockImplementation(() => {
      throw new Error("missing env");
    });
    const res = await call({ kind: "pod", podId: "pod-1" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "internal_error" });
  });
});

describe("joinMediaRoom helper", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("returns parsed media join response", async () => {
    const payload: MediaJoinResponse = {
      token: "jwt-user-room",
      url: "wss://public.livekit",
      roomName: "pod:123",
      identity: "user-1",
      role: "speaker",
    };
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }));
    vi.stubGlobal(
      "fetch",
      fetchSpy
    );

    const controller = new AbortController();
    const res = await joinMediaRoom(
      { kind: "pod", podId: "123" },
      { signal: controller.signal }
    );
    expect(res).toEqual(payload);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/media/join",
      expect.objectContaining({
        method: "POST",
        signal: controller.signal,
      })
    );
  });

  it("throws on non-2xx responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 }))
    );

    await expect(
      joinMediaRoom({ kind: "mission", missionId: "m1" })
    ).rejects.toThrow(/401.*unauthorized/i);
  });
});
