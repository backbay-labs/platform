/**
 * System domain contracts shared between the Elysia API and Out-of-Scope.
 */

// ─────────────────────────────────────────────────────────────
// Health status enum
// ─────────────────────────────────────────────────────────────

export type HealthStatus = "healthy" | "degraded" | "unhealthy";

export type DatabaseStatus = "connected" | "disconnected";

// ─────────────────────────────────────────────────────────────
// Health response
// ─────────────────────────────────────────────────────────────

export interface HealthResponse {
  status: HealthStatus;
  timestamp: string;
  version: string;
  database: DatabaseStatus;
  uptime: number;
}

// ─────────────────────────────────────────────────────────────
// Readiness response
// ─────────────────────────────────────────────────────────────

export interface ReadyResponse {
  ready: boolean;
  timestamp: string;
}

// ─────────────────────────────────────────────────────────────
// Liveness response
// ─────────────────────────────────────────────────────────────

export interface LiveResponse {
  alive: boolean;
  timestamp: string;
}

