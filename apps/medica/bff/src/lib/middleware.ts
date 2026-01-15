import { Elysia } from "elysia";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { env } from "./env";

// Cache for JWKS to avoid fetching on every request
let jwksClient: ReturnType<typeof createRemoteJWKSet> | null = null;

// Supabase JWT payload interface
interface SupabaseJWTPayload extends JWTPayload {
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

// Initialize JWKS client
function getJWKSClient() {
  if (!jwksClient && env.SUPABASE_JWKS_URL) {
    jwksClient = createRemoteJWKSet(new URL(env.SUPABASE_JWKS_URL));
  }
  return jwksClient;
}

// Supabase JWT verification middleware
export const supabaseAuthMiddleware = new Elysia({
  name: "supabase-auth",
}).derive(async ({ headers }) => {
  const authHeader = headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      user: null,
      isAuthenticated: false,
      error: "Missing or invalid authorization header",
    };
  }

  const token = authHeader.substring(7);

  try {
    const jwksClient = getJWKSClient();

    if (!jwksClient) {
      console.error("JWKS client not initialized - check SUPABASE_JWKS_URL");
      return {
        user: null,
        isAuthenticated: false,
        error: "Authentication service unavailable",
      };
    }

    // Verify JWT using Supabase's JWKS
    const { payload } = await jwtVerify(token, jwksClient, {
      issuer: env.SUPABASE_URL ? `${env.SUPABASE_URL}/auth/v1` : undefined,
      audience: env.SUPABASE_URL ? env.SUPABASE_URL : undefined,
    });

    const jwtPayload = payload as SupabaseJWTPayload;

    // Extract user information from JWT claims
    const user = {
      id: jwtPayload.sub,
      email: jwtPayload.email,
      role: jwtPayload.role || "authenticated",
      app_metadata: jwtPayload.app_metadata || {},
      user_metadata: jwtPayload.user_metadata || {},
      session_id: jwtPayload.session_id,
    };

    return {
      user,
      isAuthenticated: true,
      error: null,
    };
  } catch (error) {
    console.error("JWT verification failed:", error);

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
}).as("scoped");

// Type for authenticated user
export type AuthenticatedUser = {
  id: string;
  email?: string;
  role: string;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  session_id?: string;
};

// Middleware that requires authentication and throws on failure
export const requireAuth = new Elysia({ name: "require-auth" })
  .use(supabaseAuthMiddleware)
  .derive(({ user, isAuthenticated, error }) => {
    if (!isAuthenticated || !user) {
      throw new Error(`Authentication required: ${error || "Unauthorized"}`);
    }
    // Return user as non-null after validation
    return { user: user as AuthenticatedUser };
  })
  .as("scoped");

// Optional auth middleware (doesn't throw on failure)
export const optionalAuth = supabaseAuthMiddleware;

// Legacy alias for backward compatibility
export const authMiddleware = supabaseAuthMiddleware;
