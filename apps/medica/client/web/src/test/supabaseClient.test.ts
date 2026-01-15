import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";
import { getSupabaseUser } from "../lib/supabaseClient";
import { createServerClient } from "@supabase/ssr";

const authGetUser = vi.fn();
const cookiesGet = vi.fn();
const cookiesSet = vi.fn();
const cookiesDelete = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: authGetUser },
  })),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(() => ({
    get: cookiesGet,
    set: cookiesSet,
    delete: cookiesDelete,
  })),
}));

const originalEnv = process.env;

describe("getSupabaseUser", () => {
  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://supabase.local",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    };
    authGetUser.mockReset();
    cookiesGet.mockReset();
    cookiesSet.mockReset();
    cookiesDelete.mockReset();
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns the authenticated Supabase user", async () => {
    const mockUser: Partial<User> = { id: "supabase-123", email: "user@example.com" };
    authGetUser.mockResolvedValue({ data: { user: mockUser }, error: null });

    const user = await getSupabaseUser();
    expect(user?.id).toBe("supabase-123");
    expect(user?.email).toBe("user@example.com");
    expect(authGetUser).toHaveBeenCalled();

    const clientArgs = vi.mocked(createServerClient).mock.calls[0];
    expect(clientArgs?.[0]).toBe("https://supabase.local");
    expect(clientArgs?.[1]).toBe("anon-key");
  });

  it("returns null when unauthenticated", async () => {
    authGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const user = await getSupabaseUser();
    expect(user).toBeNull();
  });

  it("returns null when Supabase returns an error", async () => {
    authGetUser.mockResolvedValue({
      data: { user: null },
      error: new Error("no session"),
    });
    const user = await getSupabaseUser();
    expect(user).toBeNull();
  });
});
