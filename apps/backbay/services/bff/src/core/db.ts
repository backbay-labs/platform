/**
 * Optional Prisma client.
 *
 * The Backbay BFF can boot without a database configured (scaffold mode).
 */
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { env } from "../lib/env";

let prisma: PrismaClient | null = null;
let pool: Pool | null = null;

if (env.DATABASE_URL && env.NODE_ENV !== "test") {
  process.env.DATABASE_URL = env.DATABASE_URL;
  const options = {
    log: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  } as const;

  if (env.PRISMA_ACCELERATE_URL) {
    prisma = new PrismaClient({
      ...options,
      accelerateUrl: env.PRISMA_ACCELERATE_URL,
    });
  } else {
    pool = new Pool({ connectionString: env.DATABASE_URL });
    prisma = new PrismaClient({
      ...options,
      adapter: new PrismaPg(pool),
    });
  }
}

export const db = prisma;

export async function checkDatabaseHealth(): Promise<boolean> {
  if (!db) return false;
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await db?.$disconnect();
  await pool?.end();
}
