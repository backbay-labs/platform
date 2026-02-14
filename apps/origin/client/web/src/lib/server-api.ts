import "server-only";

import { createServerApi } from "@backbay/api-client";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "./supabaseClient";
import { env } from "./env";

async function getToken(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Reads the guest_user_id cookie and returns a Cookie header string for forwarding to BFF.
 */
async function getForwardedCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  const guestCookie = cookieStore.get("guest_user_id");
  if (!guestCookie?.value) return null;
  return `guest_user_id=${guestCookie.value}`;
}

/**
 * Creates the server-side API client for calling the BFF.
 * Uses OOS_API_URL from env config.
 * Forwards guest_user_id cookie for guest identity tracking.
 */
export const api = () =>
  createServerApi({
    baseUrl: env.OOS_API_URL,
    getToken,
    getCookies: getForwardedCookies,
  });
