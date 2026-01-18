/**
 * Optional Prisma client.
 *
 * The Backbay BFF can boot without a database configured (scaffold mode).
 */
import { PrismaClient } from "../generated/prisma/client";
import { env } from "../lib/env";

let prisma: PrismaClient | null = null;

if (env.DATABASE_URL) {
  prisma = new PrismaClient({
    datasourceUrl: env.DATABASE_URL,
    log: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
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
}

