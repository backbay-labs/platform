import { Elysia } from "elysia";
import { success } from "../../core/types";
import { checkDatabaseHealth } from "../../core/db";
import { VERSION } from "../../core/version";

export const systemRoutes = new Elysia({ name: "system-routes", prefix: "/system" })
  .get(
    "/health",
    async () => {
      const dbHealthy = await checkDatabaseHealth();
      return success({
        status: dbHealthy ? "healthy" : "degraded",
        timestamp: new Date().toISOString(),
        version: VERSION,
        database: dbHealthy ? "connected" : "disconnected",
        uptime: process.uptime(),
      });
    },
    {
      detail: { tags: ["system"], summary: "API health" },
    }
  )
  .get(
    "/ready",
    () => success({ ready: true, timestamp: new Date().toISOString() }),
    { detail: { tags: ["system"], summary: "API readiness" } }
  );
