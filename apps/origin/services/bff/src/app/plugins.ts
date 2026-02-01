/**
 * Global plugins for the Elysia application.
 * Registers CORS, Swagger, logging, metrics, and rate limiting.
 */
import { logger } from "@bogeychan/elysia-logger";
import { cors } from "@elysiajs/cors";
import { swagger } from "@elysiajs/swagger";
import { Elysia } from "elysia";
import metrics from "elysia-prometheus-metrics";
import { rateLimit } from "elysia-rate-limit";
import { env } from "../lib/env";

function parseCorsOrigin(): NonNullable<Parameters<typeof cors>[0]>["origin"] {
  if (env.NODE_ENV === "production") {
    return ["https://app.segrada.ai", "https://segrada-medica.vercel.app"];
  }

  const raw = (env.CORS_ORIGIN || "*").trim();
  if (raw === "*" || raw.length === 0) {
    return true;
  }

  const parts = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return parts.length > 1 ? parts : parts[0];
}

/**
 * Common plugins applied to all routes.
 */
export const plugins = new Elysia({ name: "global-plugins" })
  // CORS configuration
  .use(
    cors({
      origin: parseCorsOrigin(),
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        "Accept",
        "Origin",
        "X-Request-ID",
        "X-Trace-ID",
      ],
    })
  )

  // Pino-based structured logging
  .use(
    logger({
      level: env.NODE_ENV === "production" ? "info" : "debug",
    })
  )

  // Prometheus metrics
  .use(metrics())

  // Rate limiting
  .use(
    rateLimit({
      duration: 60 * 1000, // 1 minute
      max: 100, // 100 requests per minute
      generator: (req) => {
        const forwarded = req.headers.get?.("x-forwarded-for");
        const realIp = req.headers.get?.("x-real-ip");
        return forwarded || realIp || "unknown";
      },
    })
  )

  // Request context enrichment
  .derive(({ headers }) => {
    // In Elysia, headers is a plain object, not Headers instance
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
  })

  // API documentation
  .use(
    swagger({
      path: "/docs",
      documentation: {
        info: {
          title: "Segrada Medica API",
          version: "0.2.0",
          description:
            "Fast, typed HTTP API for medical education and AI tutoring",
        },
        servers: [
          {
            url:
              env.NODE_ENV === "production"
                ? "https://api.segrada.ai"
                : `http://localhost:${env.PORT}`,
          },
        ],
        security: [{ bearerAuth: [] }],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
            },
          },
        },
        tags: [
          {
            name: "system",
            description: "Health, metrics, and system endpoints",
          },
          { name: "auth", description: "Authentication and authorization" },
          { name: "user", description: "User profile and preferences" },
          {
            name: "content",
            description: "Domains, topics, objectives, questions",
          },
          {
            name: "mission",
            description: "Study plans, mission items, schedules",
          },
          { name: "practice", description: "Practice sessions and answers" },
          {
            name: "progress",
            description: "Progress metrics, streaks, milestones",
          },
          {
            name: "agent",
            description: "AI conversations and recommendations",
          },
        ],
      },
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
      },
    })
  );
