import { logger } from "@bogeychan/elysia-logger";
import { Elysia } from "elysia";
import metrics from "elysia-prometheus-metrics";
import { rateLimit } from "elysia-rate-limit";
import { env } from "./env";
import { supabaseAuthMiddleware } from "./middleware";

// Complete middleware stack for the API
export const middlewareStack = new Elysia({ name: "middleware-stack" })
  // Logger middleware - Pino-based structured logging
  .use(
    logger({
      level: env.NODE_ENV === "production" ? "info" : "debug",
    })
  )

  // Prometheus metrics middleware
  .use(metrics())

  // Rate limiting middleware
  .use(
    rateLimit({
      duration: 60 * 1000, // 1 minute
      max: 100, // 100 requests per minute per IP
      generator: (req) => {
        const forwarded = req.headers.get?.("x-forwarded-for");
        const realIp = req.headers.get?.("x-real-ip");
        return forwarded || realIp || "unknown";
      },
    })
  )

  // Supabase authentication middleware (optional - doesn't throw on failure)
  .use(supabaseAuthMiddleware)

  // Request context enrichment
  .derive(({ headers }) => {
    // In Elysia, headers is a plain object
    const h = headers as Record<string, string | undefined>;

    const requestId =
      h["x-request-id"] || h["x-trace-id"] || crypto.randomUUID();

    const userAgent = h["user-agent"] || "unknown";
    const ip =
      h["x-forwarded-for"] ||
      h["x-real-ip"] ||
      h["cf-connecting-ip"] ||
      "unknown";

    return {
      requestId,
      userAgent,
      ip,
      timestamp: new Date().toISOString(),
    };
  });

// Export individual middleware for selective use
export { logger, metrics, rateLimit, supabaseAuthMiddleware };
