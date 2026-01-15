/**
 * System module DTOs.
 * Request/response schemas for system endpoints.
 */
import { t } from "elysia";

/**
 * Health check response schema.
 */
export const HealthResponse = t.Object({
  status: t.Union([
    t.Literal("healthy"),
    t.Literal("degraded"),
    t.Literal("unhealthy"),
  ]),
  timestamp: t.String(),
  version: t.String(),
  database: t.Union([t.Literal("connected"), t.Literal("disconnected")]),
  uptime: t.Number(),
});

/**
 * Readiness response schema.
 */
export const ReadyResponse = t.Object({
  ready: t.Boolean(),
  timestamp: t.String(),
});

/**
 * Liveness response schema.
 */
export const LiveResponse = t.Object({
  alive: t.Boolean(),
  timestamp: t.String(),
});
