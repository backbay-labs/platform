import { describe, expect, it } from "bun:test";
import { Elysia } from "elysia";
import { authMiddleware } from "../auth";
import { identityMiddleware } from "../identity";

const MEMBRANE_URL = "http://localhost:7331";

function mockMembraneSession(address: string, sessionId: string): Response {
  return new Response(
    JSON.stringify({
      sessionId,
      address,
      chainId: "1",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      valid: true,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
}

describe("authMiddleware", () => {
  it("accepts access_token query param for SSE requests on stream paths", async () => {
    const originalFetch = globalThis.fetch;
    const address = "0xabc123";
    const sessionId = "session-abc";
    const token = `wallet:${address}:${sessionId}`;

    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.startsWith(`${MEMBRANE_URL}/controller/session/${sessionId}`)) {
        return mockMembraneSession(address, sessionId);
      }
      return originalFetch(input, init);
    };

    try {
      const app = new Elysia()
        .use(authMiddleware)
        .get("/api/v1/live/stream", ({ isAuthenticated, user, authError }) => ({
          isAuthenticated,
          userId: user?.id ?? null,
          authError,
        }));

      const url = new URL("/api/v1/live/stream", "http://localhost");
      url.searchParams.set("access_token", token);

      const res = await app.handle(
        new Request(url, { headers: { Accept: "text/event-stream" } })
      );
      const json = await res.json();

      expect(json.isAuthenticated).toBe(true);
      expect(json.userId).toBe(`wallet:${address.toLowerCase()}`);
      expect(json.authError).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("ignores access_token query param for non-stream paths even with SSE accept", async () => {
    const app = new Elysia()
      .use(authMiddleware)
      .get("/auth-check", ({ isAuthenticated, authError }) => ({
        isAuthenticated,
        authError,
      }));

    const url = new URL("/auth-check", "http://localhost");
    url.searchParams.set("access_token", "wallet:0xdead:session");

    const res = await app.handle(
      new Request(url, { headers: { Accept: "text/event-stream" } })
    );
    const json = await res.json();

    expect(json.isAuthenticated).toBe(false);
    expect(json.authError).toBe("Missing or invalid authorization header");
  });

  it("ignores access_token query param for non-SSE requests", async () => {
    const app = new Elysia()
      .use(authMiddleware)
      .get("/api/v1/live/stream", ({ isAuthenticated, authError }) => ({
        isAuthenticated,
        authError,
      }));

    const url = new URL("/api/v1/live/stream", "http://localhost");
    url.searchParams.set("access_token", "wallet:0xdead:session");

    const res = await app.handle(new Request(url));
    const json = await res.json();

    expect(json.isAuthenticated).toBe(false);
    expect(json.authError).toBe("Missing or invalid authorization header");
  });
});

describe("identityMiddleware", () => {
  it("assigns and reuses guest identity cookies", async () => {
    const app = new Elysia()
      .use(identityMiddleware)
      .get("/me", ({ identity }) => identity);

    const first = await app.handle(new Request("http://localhost/me"));
    const cookieHeader = first.headers.get("set-cookie") || "";
    const match = cookieHeader.match(/bb_guest_id=([^;]+)/);

    expect(match).toBeTruthy();
    const guestCookie = `bb_guest_id=${match?.[1]}`;
    const firstBody = await first.json();

    expect(firstBody.isGuest).toBe(true);

    const second = await app.handle(
      new Request("http://localhost/me", {
        headers: { cookie: guestCookie },
      })
    );
    const secondBody = await second.json();

    expect(secondBody.userId).toBe(firstBody.userId);
  });

  it("handles malformed cookie encoding without crashing", async () => {
    const app = new Elysia()
      .use(identityMiddleware)
      .get("/me", ({ identity }) => identity);

    const res = await app.handle(
      new Request("http://localhost/me", {
        headers: { cookie: "bb_guest_id=%E0%A4%A" },
      })
    );
    const body = await res.json();

    expect(body.isGuest).toBe(true);
    expect(res.status).toBe(200);
  });
});
