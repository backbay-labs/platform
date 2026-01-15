/**
 * System module routes.
 * Health checks, metrics, and system administration endpoints.
 */
import { Elysia } from "elysia";
import { checkDatabaseHealth, db } from "../../core/db";

export const systemRoutes = new Elysia({ name: "system-routes", prefix: "/system" })
  // Health check with database connectivity
  .get(
    "/health",
    async () => {
      const dbHealthy = await checkDatabaseHealth();

      return {
        status: dbHealthy ? "healthy" : "degraded",
        timestamp: new Date().toISOString(),
        version: "0.2.0",
        database: dbHealthy ? "connected" : "disconnected",
        uptime: process.uptime(),
      };
    },
    {
      detail: {
        tags: ["system"],
        summary: "Health check endpoint",
        description: "Returns API and database health status",
      },
    }
  )

  // Readiness probe
  .get(
    "/ready",
    () => ({
      ready: true,
      timestamp: new Date().toISOString(),
    }),
    {
      detail: {
        tags: ["system"],
        summary: "Readiness probe",
        description: "Returns readiness status for load balancers",
      },
    }
  )

  // Liveness probe
  .get(
    "/live",
    () => ({
      alive: true,
      timestamp: new Date().toISOString(),
    }),
    {
      detail: {
        tags: ["system"],
        summary: "Liveness probe",
        description: "Simple liveness check for container orchestration",
      },
    }
  );

