import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { Elysia } from "elysia";
import type { Prisma, User } from "../generated/client";
import { db } from "./db";
import { logger } from "./logger";
import { optionalAuth, type UserContext } from "./auth";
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

export const GUEST_COOKIE_NAME = "guest_user_id";
const GUEST_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const guestCookieSecret =
  env.GUEST_COOKIE_SECRET || env.JWT_SECRET || env.SUPABASE_ANON_KEY || "guest-cookie-secret";

function signGuestId(id: string): { value: string; signature: string } {
  const signature = createHmac("sha256", guestCookieSecret).update(id).digest("base64url");
  return { value: `${id}.${signature}`, signature };
}

function verifyGuestCookie(raw: string | undefined): string | null {
  if (!raw) return null;
  const [id, signature] = raw.split(".");
  if (!id || !signature) return null;
  const expected = createHmac("sha256", guestCookieSecret).update(id).digest("base64url");
  if (expected.length !== signature.length) return null;
  const matches = timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  return matches ? id : null;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  return cookieHeader.split(";").reduce<Record<string, string>>((acc, part) => {
    const [rawKey, ...rawVal] = part.trim().split("=");
    if (!rawKey) return acc;
    acc[rawKey] = decodeURIComponent(rawVal.join("=") || "");
    return acc;
  }, {});
}

export function getGuestIdFromHeaders(
  headers: Record<string, string | undefined>
): string | null {
  const cookies = parseCookies(headers.cookie || headers.Cookie);
  return verifyGuestCookie(cookies[GUEST_COOKIE_NAME]);
}

function setGuestCookie(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  set: { headers: any },
  guestId: string
) {
  const { value } = signGuestId(guestId);
  const cookieParts = [
    `${GUEST_COOKIE_NAME}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${GUEST_COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (env.NODE_ENV === "production") {
    cookieParts.push("Secure");
  }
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

export function clearGuestCookie(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  set: { headers: any }
) {
  const cookieParts = [`${GUEST_COOKIE_NAME}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (env.NODE_ENV === "production") {
    cookieParts.push("Secure");
  }
  set.headers["Set-Cookie"] = cookieParts.join("; ");
}

async function ensureUserRecord(authUser: UserContext): Promise<User> {
  return db.user.upsert({
    where: { id: authUser.id },
    create: {
      id: authUser.id,
      email: authUser.email ?? null,
      isGuest: false,
    },
    update: {
      email: authUser.email ?? null,
      isGuest: false,
    },
  });
}

async function ensureGuestUser(
  guestId: string,
  metadata: Record<string, unknown>
): Promise<User> {
  return db.user.upsert({
    where: { id: guestId },
    create: {
      id: guestId,
      email: null,
      isGuest: true,
      guestMetadata: metadata as Prisma.InputJsonValue,
    },
    update: {
      isGuest: true,
      guestMetadata: metadata as Prisma.InputJsonValue,
    },
  });
}

async function deriveGuestIdentity(
  headers: Record<string, string | undefined>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  set: { headers: any }
): Promise<Identity> {
  const verifiedGuestId = getGuestIdFromHeaders(headers);
  const guestId = verifiedGuestId ?? randomUUID();

  const guest = await ensureGuestUser(guestId, {
    userAgent: headers["user-agent"] || "unknown",
  });

  if (!verifiedGuestId) {
    setGuestCookie(set, guest.id);
    logger.info(`Created guest identity and cookie: ${guest.id}`);
  }

  return {
    kind: "guest",
    userId: guest.id,
    isGuest: true,
    role: "guest",
  };
}

async function deriveUserIdentity(authUser: UserContext): Promise<Identity> {
  const user = await ensureUserRecord(authUser);
  return {
    kind: "user",
    userId: user.id,
    isGuest: false,
    role: authUser.role || "authenticated",
    email: user.email,
  };
}

export const identityMiddleware = new Elysia({ name: "identity-middleware" })
  .use(optionalAuth)
  .derive(async ({ headers, set, user, isAuthenticated, authError }) => {
    if (isAuthenticated && user) {
      const identity = await deriveUserIdentity(user);
      return {
        identity,
        user,
        isAuthenticated: true,
        authError: null,
      } satisfies IdentityContext;
    }

    const identity = await deriveGuestIdentity(
      headers as Record<string, string | undefined>,
      set
    );
    return {
      identity,
      user: null,
      isAuthenticated: false,
      authError,
    } satisfies IdentityContext;
  })
  .as("scoped");

