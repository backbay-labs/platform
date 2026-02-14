import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { OriginMeResponse } from "@backbay/contract";
import { mapMeToAppUser } from "@/lib/appUser";
import { env } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabaseClient";

export const dynamic = "force-dynamic";

export async function GET() {
  // Get auth token if available
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? null;

  // Get existing guest cookie to forward
  const cookieStore = await cookies();
  const guestCookie = cookieStore.get("guest_user_id");
  const cookieHeader = guestCookie?.value
    ? `guest_user_id=${guestCookie.value}`
    : undefined;

  // Make raw fetch to BFF so we can access Set-Cookie headers
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (cookieHeader) {
    headers["Cookie"] = cookieHeader;
  }

  let res: Response;
  try {
    res = await fetch(`${env.OOS_API_URL}/api/v1/me`, {
      method: "GET",
      headers,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      {
        error: "Unable to reach BFF",
        hint: "Check that the BFF is running and OOS_API_URL is correct.",
        url: `${env.OOS_API_URL}/api/v1/me`,
      },
      { status: 502 }
    );
  }

  if (!res.ok) {
    return NextResponse.json(
      { error: "Failed to fetch identity" },
      { status: res.status }
    );
  }

  const json = (await res.json()) as { data: OriginMeResponse };
  const appUser = mapMeToAppUser(json.data);

  // Create response with AppUser data
  const response = NextResponse.json(appUser);

  // Forward Set-Cookie headers from BFF to browser (for guest_user_id cookie)
  const setCookieHeader = res.headers.get("set-cookie");
  if (setCookieHeader) {
    response.headers.set("Set-Cookie", setCookieHeader);
  }

  return response;
}
