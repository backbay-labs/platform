/**
 * Authentication utilities and middleware.
 * Handles Supabase JWT verification and wallet session verification.
 *
 * Supports two auth methods:
 * 1. Supabase JWT: Standard Bearer token from Supabase Auth
 * 2. Wallet Auth: Token format `wallet:<address>:<sessionId>` verified via membrane
 */
import { Elysia } from "elysia";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { env } from "../lib/env";
import { logger } from "./logger";

// Cache for JWKS to avoid fetching on every request
let jwksClient: ReturnType<typeof createRemoteJWKSet> | null = null;

// Cache for verified wallet sessions (TTL: 5 minutes)
const walletSessionCache = new Map<string, { expiresAt: number; address: string }>();
const WALLET_SESSION_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Supabase JWT payload structure.
 */
export interface SupabaseJWTPayload extends JWTPayload {
  sub: string; // User ID
  email?: string;
  role?: string;
  app_metadata?: {
    provider?: string;
    providers?: string[];
  };
  user_metadata?: Record<string, unknown>;
  session_id?: string;
}

/**
 * User context extracted from JWT or wallet session.
 */
export interface UserContext {
  id: string;
  email?: string;
  role: string;
  appMetadata: Record<string, unknown>;
  userMetadata: Record<string, unknown>;
  sessionId?: string;
  /** Auth method used */
  authMethod: "jwt" | "wallet";
  /** Wallet address (only for wallet auth) */
  walletAddress?: string;
}

/**
 * Auth context attached to requests.
 */
export interface AuthContext {
  user: UserContext | null;
  isAuthenticated: boolean;
  error: string | null;
}

/**
 * Gets or creates the JWKS client for JWT verification.
 */
function getJWKSClient(): ReturnType<typeof createRemoteJWKSet> | null {
  if (!jwksClient && env.SUPABASE_JWKS_URL) {
    jwksClient = createRemoteJWKSet(new URL(env.SUPABASE_JWKS_URL));
  }
  return jwksClient;
}

/**
 * Membrane session response type.
 */
interface MembraneSessionResponse {
  sessionId: string;
  address: string;
  chainId: string;
  expiresAt: string;
  valid: boolean;
}

/**
 * Verify a wallet session via the membrane service.
 * Returns the wallet address if valid, null otherwise.
 */
async function verifyWalletSession(sessionId: string): Promise<string | null> {
  // Check cache first
  const cached = walletSessionCache.get(sessionId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.address;
  }

  // Clean expired cache entries periodically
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

    if (!response.ok) {
      logger.warn("Wallet session verification failed", {
        sessionId: sessionId.slice(0, 8) + "...",
        status: response.status,
      });
      return null;
    }

    const session: MembraneSessionResponse = await response.json();

    if (!session.valid) {
      logger.warn("Wallet session is invalid or expired", {
        sessionId: sessionId.slice(0, 8) + "...",
      });
      return null;
    }

    // Cache the valid session
    walletSessionCache.set(sessionId, {
      address: session.address,
      expiresAt: Date.now() + WALLET_SESSION_CACHE_TTL,
    });

    return session.address;
  } catch (error) {
    logger.error("Failed to verify wallet session", {
      error: error instanceof Error ? error.message : "Unknown error",
      sessionId: sessionId.slice(0, 8) + "...",
    });
    return null;
  }
}

/**
 * Parse wallet token and verify session.
 * Token format: wallet:<address>:<sessionId>
 */
async function verifyWalletToken(token: string): Promise<AuthContext> {
  const parts = token.split(":");
  if (parts.length !== 3 || parts[0] !== "wallet") {
    return {
      user: null,
      isAuthenticated: false,
      error: "Invalid wallet token format",
    };
  }

  const [, claimedAddress, sessionId] = parts;

  // Verify session with membrane service
  const verifiedAddress = await verifyWalletSession(sessionId);

  if (!verifiedAddress) {
    return {
      user: null,
      isAuthenticated: false,
      error: "Invalid or expired wallet session",
    };
  }

  // Verify claimed address matches session address
  if (verifiedAddress.toLowerCase() !== claimedAddress.toLowerCase()) {
    logger.warn("Wallet address mismatch", {
      claimed: claimedAddress.slice(0, 10) + "...",
      verified: verifiedAddress.slice(0, 10) + "...",
    });
    return {
      user: null,
      isAuthenticated: false,
      error: "Wallet address mismatch",
    };
  }

  // Create user context from wallet session
  const user: UserContext = {
    id: `wallet:${verifiedAddress.toLowerCase()}`,
    role: "authenticated",
    appMetadata: {},
    userMetadata: {},
    sessionId,
    authMethod: "wallet",
    walletAddress: verifiedAddress,
  };

  return {
    user,
    isAuthenticated: true,
    error: null,
  };
}

/**
 * Extracts and verifies token from Authorization header.
 * Supports both Supabase JWT and wallet tokens.
 */
async function verifyToken(
  authHeader: string | undefined
): Promise<AuthContext> {
  if (!authHeader?.startsWith("Bearer ")) {
    return {
      user: null,
      isAuthenticated: false,
      error: "Missing or invalid authorization header",
    };
  }

  const token = authHeader.substring(7);

  // Check if this is a wallet token (format: wallet:<address>:<sessionId>)
  if (token.startsWith("wallet:")) {
    return verifyWalletToken(token);
  }

  // Otherwise, treat as Supabase JWT
  return verifyJwtToken(token);
}

/**
 * Verify Supabase JWT token.
 */
async function verifyJwtToken(token: string): Promise<AuthContext> {
  const client = getJWKSClient();

  if (!client) {
    logger.error("JWKS client not initialized", {
      hasUrl: !!env.SUPABASE_JWKS_URL,
    });
    return {
      user: null,
      isAuthenticated: false,
      error: "Authentication service unavailable",
    };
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

    return {
      user,
      isAuthenticated: true,
      error: null,
    };
  } catch (error) {
    logger.warn("JWT verification failed", {
      error: error instanceof Error ? error.message : "Unknown error",
    });

    let errorMessage = "Invalid token";
    if (error instanceof Error) {
      if (error.message.includes("expired")) {
        errorMessage = "Token expired";
      } else if (error.message.includes("signature")) {
        errorMessage = "Invalid token signature";
      }
    }

    return {
      user: null,
      isAuthenticated: false,
      error: errorMessage,
    };
  }
}

/**
 * Auth context type for routes using auth middleware.
 */
export type AuthenticatedContext = {
  user: UserContext;
  isAuthenticated: true;
  authError: null;
};

/**
 * Middleware that attaches auth context to requests.
 * Does not throw on failure – use requireAuth for protected routes.
 */
export const authMiddleware = new Elysia({ name: "auth-middleware" })
  .derive(async ({ headers }) => {
    const authResult = await verifyToken(headers.authorization);
    return {
      user: authResult.user,
      isAuthenticated: authResult.isAuthenticated,
      authError: authResult.error,
    };
  })
  .as("scoped");

/**
 * Middleware that requires authentication.
 * Throws an error if the user is not authenticated.
 * Re-derives user as non-null after validation.
 */
export const requireAuth = new Elysia({ name: "require-auth" })
  .use(authMiddleware)
  .derive(({ user, isAuthenticated, authError }) => {
    if (!isAuthenticated || !user) {
      throw new Error(
        `Authentication required: ${authError || "Unauthorized"}`
      );
    }
    // Return user as non-null after validation
    return { user: user as UserContext };
  })
  .as("scoped");

/**
 * Optional auth – attaches user if present but doesn't require it.
 */
export const optionalAuth = authMiddleware;

/**
 * Clear the wallet session cache.
 * Useful for testing or forcing re-verification.
 */
export function clearWalletSessionCache(): void {
  walletSessionCache.clear();
}

/**
 * Invalidate a specific wallet session from the cache.
 */
export function invalidateWalletSession(sessionId: string): void {
  walletSessionCache.delete(sessionId);
}
