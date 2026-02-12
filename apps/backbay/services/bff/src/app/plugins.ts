/**
 * Global plugins for the Backbay BFF.
 */
import { logger as elysiaLogger, serializers as defaultSerializers } from "@bogeychan/elysia-logger";
import { cors } from "@elysiajs/cors";
import { swagger } from "@elysiajs/swagger";
import { Elysia } from "elysia";
import metrics from "elysia-prometheus-metrics";
import { rateLimit } from "elysia-rate-limit";
import { env } from "../lib/env";
import { scrubUrl } from "../core/logging";

function parseCorsOrigin(): NonNullable<Parameters<typeof cors>[0]>["origin"] {
  const raw = (env.CORS_ORIGIN || "").trim();

  // In development, allow localhost origins
  if (raw === "*" || raw.length === 0) {
    if (env.NODE_ENV !== "production") {
      return ["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3000"];
    }
    return true;
  }

  const parts = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return parts.length > 1 ? parts : parts[0];
}

const corsOrigin = parseCorsOrigin();
const useCredentials = Array.isArray(corsOrigin) || typeof corsOrigin === "string";

export const plugins = new Elysia({ name: "global-plugins" })
  .use(
    cors({
      origin: corsOrigin,
      credentials: useCredentials,
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        "Accept",
        "Origin",
        "X-Request-ID",
        "X-Trace-ID",
        "X-Backbay-Ingest-Token",
        "X-Api-Key",
      ],
    })
  )
  .use(
    elysiaLogger({
      level: env.NODE_ENV === "production" ? "info" : "debug",
      serializers: {
        ...defaultSerializers,
        request: (request: Request) => ({
          method: request.method,
          url: scrubUrl(request.url),
          referrer: scrubUrl(request.referrer),
        }),
      },
    })
  )
  .use(env.PROMETHEUS_METRICS_ENABLED ? metrics() : new Elysia())
  .use(
    rateLimit({
      duration: 60 * 1000,
      max: 200,
      generator: (req) => {
        const forwarded = req.headers.get?.("x-forwarded-for");
        const realIp = req.headers.get?.("x-real-ip");
        return forwarded || realIp || "unknown";
      },
    })
  )
  .derive(({ headers }) => {
    const h = headers as Record<string, string | undefined>;
    const requestId = h["x-request-id"] || h["x-trace-id"] || crypto.randomUUID();
    const userAgent = h["user-agent"] || "unknown";
    const ip =
      h["x-forwarded-for"] ||
      h["x-real-ip"] ||
      h["cf-connecting-ip"] ||
      "unknown";

    return { requestId, userAgent, ip, timestamp: new Date().toISOString() };
  })
  .use(
    swagger({
      path: "/docs",
      provider: "scalar",
      documentation: {
        info: {
          title: "Backbay Industries",
          version: "0.1.0",
          description: "Backend-for-frontend API for Backbay OS",
        },
        tags: [
          { name: "system", description: "Health and system endpoints" },
          { name: "identity", description: "Identity and auth context" },
          { name: "live", description: "LIVE feed events" },
          { name: "nodes", description: "Node directory and offers" },
          { name: "ops", description: "Job queue and logs" },
          { name: "verify", description: "Receipts, anchors, disputes" },
          { name: "marketplace", description: "Offers, tasks, incidents" },
        ],
      },
      scalarConfig: {
        layout: "modern",
        darkMode: true,
        hideModels: false,
        searchHotKey: "k",
        metaData: {
          title: "Backbay Industries API",
        },
        customCss: ":root { --scalar-background-1: #0a0a0a; --scalar-background-2: #111111; --scalar-background-3: #1a1a1a; --scalar-background-accent: #d4a84b15; --scalar-color-1: #ffffff; --scalar-color-2: #cccccc; --scalar-color-3: #888888; --scalar-color-accent: #d4a84b; --scalar-color-green: #4a6fa5; --scalar-color-red: #dc143c; --scalar-color-yellow: #d4a84b; --scalar-color-blue: #4a6fa5; --scalar-color-orange: #a67c35; --scalar-color-purple: #6b8cbe; --scalar-border-color: #222222; --scalar-scrollbar-color: #333333; --scalar-sidebar-background-1: #0a0a0a; --scalar-sidebar-color-1: #cccccc; --scalar-sidebar-color-2: #888888; --scalar-sidebar-color-active: #d4a84b; --scalar-button-1: #d4a84b; --scalar-button-1-hover: #a67c35; --scalar-button-1-color: #0a0a0a; }",
      },
    })
  );
