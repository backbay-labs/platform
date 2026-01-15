/**
 * API server entry point.
 * Bootstraps the Elysia application via the app composition root.
 */
import { app, gracefulShutdown } from "./app";
import { env } from "./lib/env"; // env.ts loads dotenv/config

// Create and configure the app

// Graceful shutdown handlers
process.on("SIGTERM", gracefulShutdown);
process.on("SIGINT", gracefulShutdown);

// Start the server
app.listen(env.PORT);

console.log(`🚀 Segrada Medica API v0.2.0`);
console.log(`📡 Listening on http://localhost:${env.PORT}`);
console.log(`📚 API Documentation: http://localhost:${env.PORT}/docs`);
console.log(`❤️  Health Check: http://localhost:${env.PORT}/health`);
console.log(`🔌 API v1: http://localhost:${env.PORT}/api/v1`);
if (env.PROMETHEUS_METRICS_ENABLED) {
  console.log(`📊 Metrics: http://localhost:${env.PORT}/metrics`);
}

export { app };
