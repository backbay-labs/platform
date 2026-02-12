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

const walletSessionCache = new Map<string, { expiresAt: number; address: string; chainId?: string }>();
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
  authMethod: "jwt" | "wallet" | "membrane";
  walletAddress?: string;
  chainId?: string;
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

interface MembraneIdentitySessionResponse {
  valid: boolean;
  address?: string;
  chainId?: string;
  expiresAt?: string;
}

async function getMembraneControllerSession(sessionId: string): Promise<{ address: string; chainId?: string } | null> {
  const cached = walletSessionCache.get(sessionId);
  if (cached && cached.expiresAt > Date.now()) {
    return { address: cached.address, chainId: cached.chainId };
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
      chainId: session.chainId,
    });

    return { address: session.address, chainId: session.chainId };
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
  const session = await getMembraneControllerSession(sessionId);

  if (!session?.address) {
    return { user: null, isAuthenticated: false, error: "Invalid or expired wallet session" };
  }

  if (session.address.toLowerCase() !== claimedAddress.toLowerCase()) {
    return { user: null, isAuthenticated: false, error: "Wallet address mismatch" };
  }

  const user: UserContext = {
    id: `wallet:${session.address.toLowerCase()}`,
    role: "authenticated",
    appMetadata: {},
    userMetadata: {},
    sessionId,
    authMethod: "wallet",
    walletAddress: session.address,
    chainId: session.chainId,
  };

  return { user, isAuthenticated: true, error: null };
}

async function getMembraneIdentitySession(token: string): Promise<{ address: string; chainId?: string } | null> {
  try {
    const response = await fetch(`${env.MEMBRANE_URL}/identity/session/${token}`);
    if (!response.ok) return null;
    const session: MembraneIdentitySessionResponse = await response.json();
    if (!session.valid || !session.address) return null;
    return { address: session.address, chainId: session.chainId };
  } catch (error) {
    logger.error("Failed to verify membrane session", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return null;
  }
}

async function verifyMembraneToken(token: string): Promise<AuthContext> {
  const parts = token.split(":");
  const prefix = parts[0];
  if (parts.length !== 2 || prefix !== "membrane") {
    return { user: null, isAuthenticated: false, error: "Invalid membrane token format" };
  }

  const sessionToken = parts[1];
  const session = await getMembraneIdentitySession(sessionToken);

  if (!session?.address) {
    return { user: null, isAuthenticated: false, error: "Invalid or expired membrane session" };
  }

  const user: UserContext = {
    id: `wallet:${session.address.toLowerCase()}`,
    role: "authenticated",
    appMetadata: {},
    userMetadata: {},
    sessionId: sessionToken,
    authMethod: "membrane",
    walletAddress: session.address,
    chainId: session.chainId,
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
  if (token.startsWith("membrane:")) {
    return verifyMembraneToken(token);
  }
  if (token.startsWith("controller:")) {
    const session = token.substring("controller:".length);
    const controllerSession = await getMembraneControllerSession(session);
    if (!controllerSession?.address) {
      return { user: null, isAuthenticated: false, error: "Invalid or expired controller session" };
    }
    const user: UserContext = {
      id: `wallet:${controllerSession.address.toLowerCase()}`,
      role: "authenticated",
      appMetadata: {},
      userMetadata: {},
      sessionId: session,
      authMethod: "wallet",
      walletAddress: controllerSession.address,
      chainId: controllerSession.chainId,
    };
    return { user, isAuthenticated: true, error: null };
  }
  return verifyJwtToken(token);
}

const SSE_TOKEN_QUERY_PATHS = [
  /^\/api\/v1\/runs\/[^/]+\/stream$/,
  /^\/api\/v1\/ops\/jobs\/[^/]+\/stream$/,
  /^\/api\/v1\/live\/stream$/,
  /^\/api\/v1\/projects\/[^/]+\/presence\/stream$/,
  /^\/api\/v1\/npctv\/channels\/[^/]+\/stream$/,
  /^\/api\/v1\/npctv\/channels\/[^/]+\/chat\/stream$/,
  /^\/api\/v1\/terminal\/workcells\/[^/]+\/stream$/,
];

function isAllowedSseTokenPath(pathname: string): boolean {
  return SSE_TOKEN_QUERY_PATHS.some((pattern) => pattern.test(pathname));
}

function readAuthorizationHeader(
  headers: Record<string, string | undefined>,
  request?: Request
): string | undefined {
  const direct = headers.authorization;
  if (direct) return direct;

  const accept = headers.accept || "";
  if (!accept.includes("text/event-stream") || !request) {
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(request.url, "http://localhost");
  } catch {
    return undefined;
  }

  if (!isAllowedSseTokenPath(url.pathname)) {
    return undefined;
  }

  const token = url.searchParams.get("access_token") || url.searchParams.get("auth");
  if (!token) return undefined;

  return token.startsWith("Bearer ") ? token : `Bearer ${token}`;
}

export const authMiddleware = new Elysia({ name: "auth-middleware" })
  .derive(async ({ headers, request }) => {
    const headerValue = readAuthorizationHeader(
      headers as Record<string, string | undefined>,
      request
    );
    const authResult = await verifyToken(headerValue);
    return {
      user: authResult.user,
      isAuthenticated: authResult.isAuthenticated,
      authError: authResult.error,
    };
  })
  .as("scoped");
