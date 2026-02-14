import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { ClaimGuestResponse } from "@backbay/contract";
import { env } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabaseClient";

export const dynamic = "force-dynamic";

export async function POST() {
  // Get auth token (required for claim-guest)
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? null;

  if (!token) {
    return NextResponse.json(
      { success: false, claimed: false, error: "Not authenticated" },
      { status: 401 }
    );
  }

  // Get existing guest cookie to forward
  const cookieStore = await cookies();
  const guestCookie = cookieStore.get("guest_user_id");
  const cookieHeader = guestCookie?.value
    ? `guest_user_id=${guestCookie.value}`
    : undefined;

  // Make raw fetch to BFF so we can access Set-Cookie headers (to clear guest cookie)
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (cookieHeader) {
    headers["Cookie"] = cookieHeader;
  }

  const res = await fetch(`${env.OOS_API_URL}/api/v1/auth/claim-guest`, {
    method: "POST",
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    return NextResponse.json(
      { success: false, claimed: false, error: "Claim failed" },
      { status: res.status }
    );
  }

  const json = (await res.json()) as { data: ClaimGuestResponse };
  const response = NextResponse.json(json.data);

  // Forward Set-Cookie headers from BFF (to clear guest_user_id cookie)
  const setCookieHeader = res.headers.get("set-cookie");
  if (setCookieHeader) {
    response.headers.set("Set-Cookie", setCookieHeader);
  }

  return response;
}

