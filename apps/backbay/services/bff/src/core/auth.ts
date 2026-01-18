/**
 * Authentication utilities and middleware.
 *
 * Supports two auth methods:
 * 1) Supabase JWT: standard Bearer token from Supabase Auth
 * 2) Wallet auth: token format `wallet:<address>:<sessionId>` verified via Membrane
 */
import { Elysia } from "elysia";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { env } from "../lib/env";
import { logger } from "./logger";

let jwksClient: ReturnType<typeof createRemoteJWKSet> | null = null;

const walletSessionCache = new Map<string, { expiresAt: number; address: string }>();
const WALLET_SESSION_CACHE_TTL = 5 * 60 * 1000;

export interface SupabaseJWTPayload extends JWTPayload {
  sub: string;
  email?: string;
  role?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
  session_id?: string;
}

export interface UserContext {
  id: string;
  email?: string;
  role: string;
  appMetadata: Record<string, unknown>;
  userMetadata: Record<string, unknown>;
  sessionId?: string;
  authMethod: "jwt" | "wallet";
  walletAddress?: string;
}

export interface AuthContext {
  user: UserContext | null;
  isAuthenticated: boolean;
  error: string | null;
}

function getJWKSClient(): ReturnType<typeof createRemoteJWKSet> | null {
  if (!jwksClient && env.SUPABASE_JWKS_URL) {
    jwksClient = createRemoteJWKSet(new URL(env.SUPABASE_JWKS_URL));
  }
  return jwksClient;
}

interface MembraneSessionResponse {
  sessionId: string;
  address: string;
  chainId: string;
  expiresAt: string;
  valid: boolean;
}

async function verifyWalletSession(sessionId: string): Promise<string | null> {
  const cached = walletSessionCache.get(sessionId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.address;
  }

  if (walletSessionCache.size > 100) {
    const now = Date.now();
    for (const [key, value] of walletSessionCache.entries()) {
      if (value.expiresAt <= now) {
        walletSessionCache.delete(key);
      }
    }
  }

  try {
    const response = await fetch(`${env.MEMBRANE_URL}/controller/session/${sessionId}`);
    if (!response.ok) return null;

    const session: MembraneSessionResponse = await response.json();
    if (!session.valid) return null;

    walletSessionCache.set(sessionId, {
      address: session.address,
      expiresAt: Date.now() + WALLET_SESSION_CACHE_TTL,
    });

    return session.address;
  } catch (error) {
    logger.error("Failed to verify wallet session", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

async function verifyWalletToken(token: string): Promise<AuthContext> {
  const parts = token.split(":");
  if (parts.length !== 3 || parts[0] !== "wallet") {
    return { user: null, isAuthenticated: false, error: "Invalid wallet token format" };
  }

  const [, claimedAddress, sessionId] = parts;
  const verifiedAddress = await verifyWalletSession(sessionId);

  if (!verifiedAddress) {
    return { user: null, isAuthenticated: false, error: "Invalid or expired wallet session" };
  }

  if (verifiedAddress.toLowerCase() !== claimedAddress.toLowerCase()) {
    return { user: null, isAuthenticated: false, error: "Wallet address mismatch" };
  }

  const user: UserContext = {
    id: `wallet:${verifiedAddress.toLowerCase()}`,
    role: "authenticated",
    appMetadata: {},
    userMetadata: {},
    sessionId,
    authMethod: "wallet",
    walletAddress: verifiedAddress,
  };

  return { user, isAuthenticated: true, error: null };
}

async function verifyJwtToken(token: string): Promise<AuthContext> {
  const client = getJWKSClient();
  if (!client) {
    return { user: null, isAuthenticated: false, error: "JWT verification unavailable" };
  }

  try {
    const { payload } = await jwtVerify(token, client, {
      issuer: env.SUPABASE_URL ? `${env.SUPABASE_URL}/auth/v1` : undefined,
      audience: env.SUPABASE_URL || undefined,
    });

    const jwtPayload = payload as SupabaseJWTPayload;
    const user: UserContext = {
      id: jwtPayload.sub,
      email: jwtPayload.email,
      role: jwtPayload.role || "authenticated",
      appMetadata: jwtPayload.app_metadata || {},
      userMetadata: jwtPayload.user_metadata || {},
      sessionId: jwtPayload.session_id,
      authMethod: "jwt",
    };

    return { user, isAuthenticated: true, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid token";
    logger.warn("JWT verification failed", { error: message });
    return { user: null, isAuthenticated: false, error: "Invalid token" };
  }
}

async function verifyToken(authHeader: string | undefined): Promise<AuthContext> {
  if (!authHeader?.startsWith("Bearer ")) {
    return { user: null, isAuthenticated: false, error: "Missing or invalid authorization header" };
  }

  const token = authHeader.substring(7);
  if (token.startsWith("wallet:")) {
    return verifyWalletToken(token);
  }
  return verifyJwtToken(token);
}

export const authMiddleware = new Elysia({ name: "auth-middleware" })
  .derive(async ({ headers }) => {
    const authResult = await verifyToken((headers as Record<string, string | undefined>).authorization);
    return {
      user: authResult.user,
      isAuthenticated: authResult.isAuthenticated,
      authError: authResult.error,
    };
  })
  .as("scoped");

