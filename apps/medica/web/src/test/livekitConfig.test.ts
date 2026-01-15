import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  getLivekitApiKey,
  getLivekitApiSecret,
  getLivekitWsUrl,
  getPublicLivekitWsUrl,
  getLivekitServerConfig,
  getLivekitClientUrl,
} from "../lib/media/livekitConfig";

const originalEnv = process.env;

describe("livekitConfig", () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("returns configured values when env vars are set", () => {
    process.env.LIVEKIT_API_KEY = "test-key";
    process.env.LIVEKIT_API_SECRET = "test-secret";
    process.env.LIVEKIT_WS_URL = "wss://livekit.example";
    process.env.NEXT_PUBLIC_LIVEKIT_WS_URL = "wss://public.example";

    expect(getLivekitApiKey()).toBe("test-key");
    expect(getLivekitApiSecret()).toBe("test-secret");
    expect(getLivekitWsUrl()).toBe("wss://livekit.example");
    expect(getPublicLivekitWsUrl()).toBe("wss://public.example");
    expect(getLivekitServerConfig()).toEqual({
      apiKey: "test-key",
      apiSecret: "test-secret",
      wsUrl: "wss://livekit.example",
    });
    expect(getLivekitClientUrl()).toBe("wss://public.example");
  });

  it("throws with a helpful message when required server envs are missing", () => {
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    delete process.env.LIVEKIT_WS_URL;

    expect(() => getLivekitApiKey()).toThrow(
      /LIVEKIT_API_KEY is required in server environments/
    );
    expect(() => getLivekitApiSecret()).toThrow(
      /LIVEKIT_API_SECRET is required in server environments/
    );
    expect(() => getLivekitWsUrl()).toThrow(
      /LIVEKIT_WS_URL is required in server environments/
    );
    expect(() => getLivekitServerConfig()).toThrow();
  });

  it("throws when public websocket URL is not defined", () => {
    delete process.env.NEXT_PUBLIC_LIVEKIT_WS_URL;

    expect(() => getPublicLivekitWsUrl()).toThrow(
      /NEXT_PUBLIC_LIVEKIT_WS_URL must be set/
    );
    expect(() => getLivekitClientUrl()).toThrow();
  });
});
