/**
 * Identity middleware: resolves either an authenticated user or a signed guest identity.
 *
 * This scaffold version is DB-less: it does not upsert users into Postgres yet.
 */
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { Elysia } from "elysia";
import { authMiddleware, type UserContext } from "./auth";
import { env } from "../lib/env";

export type Identity =
  | {
      kind: "user";
      userId: string;
      isGuest: false;
      role: string;
      email?: string | null;
    }
  | {
      kind: "guest";
      userId: string;
      isGuest: true;
      role: "guest";
    };

export interface IdentityContext {
  identity: Identity;
  user: UserContext | null;
  isAuthenticated: boolean;
  authError: string | null;
}

export const GUEST_COOKIE_NAME = "bb_guest_id";
const GUEST_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const guestCookieSecret = env.GUEST_COOKIE_SECRET || env.SUPABASE_ANON_KEY;
if (!guestCookieSecret && env.NODE_ENV === "production") {
  throw new Error("GUEST_COOKIE_SECRET must be set in production.");
}
const guestCookieSecretValue = guestCookieSecret || "backbay-guest-cookie-secret";

function signGuestId(id: string): string {
  const signature = createHmac("sha256", guestCookieSecretValue).update(id).digest("base64url");
  return `${id}.${signature}`;
}

function verifyGuestCookie(raw: string | undefined): string | null {
  if (!raw) return null;
  const [id, signature] = raw.split(".");
  if (!id || !signature) return null;

  const expected = createHmac("sha256", guestCookieSecretValue).update(id).digest("base64url");
  if (expected.length !== signature.length) return null;

  const matches = timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  return matches ? id : null;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  return cookieHeader.split(";").reduce<Record<string, string>>((acc, part) => {
    const [rawKey, ...rawVal] = part.trim().split("=");
    if (!rawKey) return acc;
    const value = rawVal.join("=") || "";
    try {
      acc[rawKey] = decodeURIComponent(value);
    } catch {
      acc[rawKey] = value;
    }
    return acc;
  }, {});
}

function setGuestCookie(set: { headers: Record<string, unknown> }, guestId: string) {
  const cookieParts = [
    `${GUEST_COOKIE_NAME}=${signGuestId(guestId)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${GUEST_COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (env.NODE_ENV === "production") cookieParts.push("Secure");

  const cookieValue = cookieParts.join("; ");
  const existing = set.headers["Set-Cookie"];
  if (existing) {
    set.headers["Set-Cookie"] = Array.isArray(existing)
      ? [...existing, cookieValue]
      : [existing as string, cookieValue];
  } else {
    set.headers["Set-Cookie"] = cookieValue;
  }
}

export const identityMiddleware = new Elysia({ name: "identity-middleware" })
  .use(authMiddleware)
  .derive(async ({ headers, set, user, isAuthenticated, authError }) => {
    if (isAuthenticated && user) {
      const identity: Identity = {
        kind: "user",
        userId: user.id,
        isGuest: false,
        role: user.role || "authenticated",
        email: user.email ?? null,
      };
      return { identity, user, isAuthenticated: true, authError: null } satisfies IdentityContext;
    }

    const cookies = parseCookies((headers as Record<string, string | undefined>).cookie);
    const verifiedGuestId = verifyGuestCookie(cookies[GUEST_COOKIE_NAME]);
    const guestId = verifiedGuestId ?? randomUUID();

    if (!verifiedGuestId) {
      setGuestCookie(set as unknown as { headers: Record<string, unknown> }, guestId);
    }

    const identity: Identity = { kind: "guest", userId: guestId, isGuest: true, role: "guest" };
    return { identity, user: null, isAuthenticated: false, authError } satisfies IdentityContext;
  })
  .as("scoped");
