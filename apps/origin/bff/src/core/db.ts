/**
 * Database client and utilities.
 * Provides the Prisma client instance and common DB helpers.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { env } from "../lib/env";
import { PrismaClient } from "../generated/client";

// Ensure DATABASE_URL is set
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("❌ DATABASE_URL environment variable is not set");
  console.error("   Please set it in your .env file or environment");
  process.exit(1);
}

// Parse connection URL to extract components
const dbUrl = new URL(databaseUrl);
const poolConfig = {
  host: dbUrl.hostname,
  port: parseInt(dbUrl.port || "5432"),
  database: dbUrl.pathname.slice(1), // Remove leading "/"
  user: dbUrl.username,
  password: decodeURIComponent(dbUrl.password), // Decode URL-encoded password
  ssl: databaseUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
};

console.log("🔌 Pool config:", {
  host: poolConfig.host,
  port: poolConfig.port,
  database: poolConfig.database,
  user: poolConfig.user,
  ssl: !!poolConfig.ssl,
});

// Create pg Pool with explicit connection parameters
const pool = new pg.Pool(poolConfig);

// Test pool connection on startup
pool.query("SELECT 1").then(
  () => console.log("✅ Pool connection test successful"),
  (err) => console.error("❌ Pool connection test failed:", err.message)
);

// Create Prisma adapter with the configured pool
const adapter = new PrismaPg(pool);

// Global Prisma client instance
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Prisma client configured for the environment.
 * Uses singleton pattern to avoid multiple instances in development.
 */
export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log:
      env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

/**
 * Health check for database connectivity.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/**
 * Graceful database disconnection.
 */
export async function disconnectDatabase(): Promise<void> {
  await db.$disconnect();
}

// Re-export for backwards compatibility
export { db as prisma };
