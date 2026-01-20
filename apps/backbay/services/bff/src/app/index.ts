/**
 * Application factory – bootstraps the Elysia app with plugins and routes.
 */
import { Elysia } from "elysia";
import { checkDatabaseHealth, disconnectDatabase } from "../core/db";
import { errorHandler } from "../core/errors";
import { VERSION } from "../core/version";
import { marketplaceRoutes } from "../modules/marketplace/marketplace.routes";
import { atlasWsRoutes } from "../modules/atlas";
import { plugins } from "./plugins";
import { moduleRoutes } from "./routes";

export function createApp() {
  const app = new Elysia({ name: "backbay-bff" })
    .use(plugins)
    .use(errorHandler)
    // Marketplace surface lives outside /api/v1 for OpenAPI compatibility
    .use(marketplaceRoutes)
    // Atlas WebSocket at /ws/atlas for real-time market data
    .use(atlasWsRoutes)
    .use(moduleRoutes)
    .get(
      "/",
      () => ({
        name: "Backbay BFF",
        version: VERSION,
        docs: "/docs",
        health: "/health",
        api: "/api/v1",
      }),
      {
        detail: { tags: ["system"], summary: "API info" },
      }
    )
    .get(
      "/health",
      async () => {
        const dbHealthy = await checkDatabaseHealth();
        return {
          status: dbHealthy ? "healthy" : "degraded",
          timestamp: new Date().toISOString(),
          version: VERSION,
          database: dbHealthy ? "connected" : "disconnected",
          uptime: process.uptime(),
        };
      },
      {
        detail: { tags: ["system"], summary: "Health check" },
      }
    )
    .get(
      "/ready",
      () => ({
        ready: true,
        timestamp: new Date().toISOString(),
      }),
      {
        detail: { tags: ["system"], summary: "Readiness probe" },
      }
    );

  return app;
}

export async function gracefulShutdown(): Promise<void> {
  await disconnectDatabase();
  process.exit(0);
}

export const app = createApp();
export type App = ReturnType<typeof createApp>;
