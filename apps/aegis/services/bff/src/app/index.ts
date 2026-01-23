/**
 * Application factory – bootstraps the Elysia app with plugins and routes.
 * Entry point for the v2 module-first architecture.
 */
import { Elysia } from "elysia";
import { checkDatabaseHealth, db } from "../core/db";
import { errorHandler } from "../core/errors";
import { plugins } from "./plugins";
import { moduleRoutes } from "./routes";
import { kernelWsRoutes } from "../modules/kernel/kernel.ws";

/**
 * Creates and configures the main Elysia application.
 * This is the composition root for all plugins and module routers.
 */
export function createApp() {
  const app = new Elysia({ name: "segrada-api" })
    // Apply global plugins (cors, swagger, metrics, etc.)
    .use(plugins)
    // Global error handler
    .use(errorHandler)
    // Mount v2 module routes under /api/v1
    .use(moduleRoutes)
    // Kernel WebSocket relay (non-API prefix)
    .use(kernelWsRoutes)
    // Root endpoint
    .get(
      "/",
      () => ({
        name: "Segrada Medica API",
        version: "0.2.0",
        description:
          "Fast, typed HTTP API for medical education and AI tutoring",
        docs: "/docs",
        health: "/health",
        api: "/api/v1",
      }),
      {
        detail: {
          tags: ["system"],
          summary: "API information",
          description: "Basic API information and useful endpoints",
        },
      }
    )
    // Root health check (in addition to /api/v1/system/health)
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
    // Root readiness probe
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
    );

  return app;
}

/**
 * Graceful shutdown handler.
 */
export async function gracefulShutdown(): Promise<void> {
  console.log("Shutting down gracefully...");
  await db.$disconnect();
  process.exit(0);
}
// Create and configure the app
export const app = createApp();
export type App = ReturnType<typeof createApp>;
