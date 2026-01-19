import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSupabaseUser } from "@/lib/supabaseClient";
import type { NextRequest } from "next/server";

type Handler = (req: NextRequest, ctx: unknown) => Promise<Response> | Response;

const handlerResponse = (req: Request) =>
  new Response(JSON.stringify({ headers: Object.fromEntries(req.headers) }), {
    status: 200,
  });

const handler: Record<string, Handler> = {
  GET: vi.fn(handlerResponse as unknown as Handler),
  POST: vi.fn(handlerResponse as unknown as Handler),
  PUT: vi.fn(handlerResponse as unknown as Handler),
  PATCH: vi.fn(handlerResponse as unknown as Handler),
  HEAD: vi.fn(handlerResponse as unknown as Handler),
  OPTIONS: vi.fn(handlerResponse as unknown as Handler),
};

vi.mock("@rivetkit/next-js", () => ({
  toNextHandler: vi.fn(() => handler),
}));

vi.mock("@/rivet/registry", () => ({ registry: {} }));

vi.mock("@/lib/supabaseClient", () => ({
  getSupabaseUser: vi.fn(),
}));

describe("rivet proxy route user injection", () => {
  beforeEach(() => {
    Object.values(handler).forEach((fn) => vi.mocked(fn).mockClear());
  });

  async function loadRoute() {
    return import("@/app/api/rivet/[...all]/route");
  }

  const context = { params: Promise.resolve({ all: [] }) };

  // Create a minimal mock NextRequest
  function createMockNextRequest(url: string): NextRequest {
    const req = new Request(url);
    return Object.assign(req, {
      cookies: { get: () => undefined, set: () => {}, delete: () => {} },
      nextUrl: new URL(url),
      page: undefined,
      ua: undefined,
    }) as unknown as NextRequest;
  }

  it("injects Supabase user id into rivet headers", async () => {
    vi.mocked(getSupabaseUser).mockResolvedValue({
      id: "supabase-user",
      email: "test@example.com",
      user_metadata: { name: "Test User" },
      app_metadata: {},
      aud: "authenticated",
      created_at: new Date().toISOString(),
    } as Awaited<ReturnType<typeof getSupabaseUser>>);
    const { GET } = await loadRoute();
    const res = await GET(
      createMockNextRequest("http://localhost/api/rivet"),
      context
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.headers["x-rivet-user-id"]).toBe("supabase-user");
    expect(body.headers["x-rivet-user-name"]).toBe("Test User");
  });

  it("returns 401 when no Supabase session is present", async () => {
    vi.mocked(getSupabaseUser).mockResolvedValue(null);
    const { GET } = await loadRoute();
    const res = await GET(
      createMockNextRequest("http://localhost/api/rivet"),
      context
    );
    expect(res.status).toBe(401);
    expect(handler.GET).not.toHaveBeenCalled();
  });
});
