import ky from "ky";
import { env } from "./env";
// Re-export prisma from core for backwards compatibility
export { db as prisma } from "../core/db";

// Backend HTTP client
export const backend = ky.create({
  prefixUrl: env.BACKEND_URL,
  timeout: 10_000,
  hooks: {
    beforeRetry: [({ retryCount }) => console.log("retry", retryCount)],
  },
});
