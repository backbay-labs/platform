/**
 * Backbay BFF server entry point.
 */
import { app, gracefulShutdown } from "./app";
import { SERVICE_NAME, VERSION } from "./core/version";
import { env } from "./lib/env";

process.on("SIGTERM", gracefulShutdown);
process.on("SIGINT", gracefulShutdown);

app.listen(env.PORT);

console.log(`${SERVICE_NAME} v${VERSION}`);
console.log(`Listening on http://localhost:${env.PORT}`);
console.log(`Docs: http://localhost:${env.PORT}/docs`);
