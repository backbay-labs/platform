import { toNextHandler } from "@rivetkit/next-js";
import type { NextRequest } from "next/server";
import { registry } from "@/rivet/registry";
import { getSupabaseUser } from "@/lib/supabaseClient";
import { createHmac, randomUUID } from "crypto";

export const maxDuration = 300;

const GUEST_COOKIE_NAME = "guest_user_id";
const GUEST_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getGuestCookieSecret(): string {
  return (
    process.env.GUEST_COOKIE_SECRET ||
    process.env.JWT_SECRET ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "guest-cookie-secret"
  );
}

function signGuestId(id: string): string {
  const secret = getGuestCookieSecret();
  const signature = createHmac("sha256", secret).update(id).digest("base64url");
  return `${id}.${signature}`;
}

function parseGuestIdFromCookie(raw: string | undefined): string | null {
  if (!raw) return null;
  const [id] = raw.split(".");
  return id && id.length > 0 ? id : null;
}

function buildGuestCookieValue(id: string): string {
  const signed = signGuestId(id);
  const cookieParts = [
    `${GUEST_COOKIE_NAME}=${signed}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${GUEST_COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (process.env.NODE_ENV === "production") {
    cookieParts.push("Secure");
  }
  return cookieParts.join("; ");
}

// Injects a deterministic user identity into the request headers so Rivet
// actions can derive `userId` without every call explicitly passing it.
// TODO: Replace this with real auth (cookies/JWT) and pass identity through
// Rivet context once auth is wired up.
const handler = toNextHandler(registry);

type HandlerMethod = keyof typeof handler;

function withUserIdentity(method: HandlerMethod) {
  const fn = handler[method];
  return async (
    request: NextRequest,
    context: { params: Promise<{ all: string[] }> }
  ) => {
    const user = await getSupabaseUser();
    
    const existingGuestCookie = request.cookies.get(GUEST_COOKIE_NAME)?.value;
    const existingGuestId = parseGuestIdFromCookie(existingGuestCookie);

    const issuedGuestId = !user?.id && !existingGuestId ? randomUUID() : null;
    const effectiveUserId = user?.id ?? existingGuestId ?? issuedGuestId ?? "guest";
    const effectiveUserName = user 
      ? ((typeof user.user_metadata === "object" && user.user_metadata
          ? (user.user_metadata as Record<string, unknown>).name
          : undefined) as string | undefined) ?? user.email ?? user.id
      : issuedGuestId
        ? `Guest ${issuedGuestId.slice(-6)}`
        : "Guest";

    const headers = new Headers(request.headers);

    // Preserve upstream-provided IDs but fall back to the effective identity.
    if (!headers.has("x-rivet-user-id")) {
      headers.set("x-rivet-user-id", effectiveUserId);
    }
    if (!headers.has("x-rivet-user-name")) {
      headers.set("x-rivet-user-name", effectiveUserName);
    }
    // Mark as guest for downstream handlers to know if needed
    if (!user) {
      headers.set("x-rivet-is-guest", "true");
    }

    // Create a new request with the updated headers
    const requestWithUser = Object.assign(
      new Request(request.url, {
        method: request.method,
        headers,
        body: request.body,
      } as RequestInit & { duplex?: string }),
      { nextUrl: request.nextUrl, cookies: request.cookies }
    ) as NextRequest;

    const response = await fn(requestWithUser, context);

    // Issue a stable guest cookie early so Rivet + BFF can share identity in dev.
    if (issuedGuestId) {
      const cookieValue = buildGuestCookieValue(issuedGuestId);
      const nextHeaders = new Headers(response.headers);
      nextHeaders.append("Set-Cookie", cookieValue);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: nextHeaders,
      });
    }

    return response;
  };
}

export const GET = withUserIdentity("GET");
export const POST = withUserIdentity("POST");
export const PUT = withUserIdentity("PUT");
export const PATCH = withUserIdentity("PATCH");
export const HEAD = withUserIdentity("HEAD");
export const OPTIONS = withUserIdentity("OPTIONS");
