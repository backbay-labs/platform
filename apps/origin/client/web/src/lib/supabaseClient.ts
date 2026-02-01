import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const isServer =
  typeof window === "undefined" ||
  process.env.VITEST !== undefined ||
  process.env.NODE_ENV === "test";

function assertServerOnly(name: string) {
  if (!isServer) {
    throw new Error(`${name} can only be used on the server.`);
  }
}

function requireEnv(name: string, message: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(message);
  }
  return value;
}

export async function createSupabaseServerClient() {
  assertServerOnly("createSupabaseServerClient");

  const supabaseUrl = requireEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_URL is required for Supabase auth."
  );
  const supabaseAnonKey = requireEnv(
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY is required for Supabase auth."
  );

  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set(name: string, value: string, options?: CookieOptions) {
        cookieStore.set(name, value, options);
      },
      remove(name: string, _options?: CookieOptions) {
        cookieStore.delete(name);
      },
    },
  });
}

export async function getSupabaseUser(): Promise<User | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    // "Auth session missing" is expected for guest users - don't log it
    const isSessionMissing = error.message?.includes("session missing");
    if (!isSessionMissing && process.env.NODE_ENV === "development") {
      // eslint-disable-next-line no-console
      console.warn("Supabase auth error", error);
    }
    return null;
  }

  return data.user ?? null;
}
