/**
 * Environment configuration for the web app.
 *
 * NEXT_PUBLIC_API_URL - Public API URL (exposed to client, used for browser-side calls)
 * OOS_API_URL - Server-only API URL (used in server actions/route handlers)
 *
 * Prefer OOS_API_URL for server-to-server calls via @backbay/api-client.
 */
export const env = {
  /** Public API URL (exposed to client) */
  NEXT_PUBLIC_API_URL:
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080",

  /** Server-only API URL (for @backbay/api-client server actions) */
  OOS_API_URL:
    process.env.OOS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8080",
};
