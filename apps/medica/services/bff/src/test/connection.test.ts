/**
 * Database connection and schema tests.
 * Tests the actual Supabase connection (requires live database).
 *
 * Run with: bun test src/test/connection.test.ts
 */
import { describe, expect, it, beforeAll, afterAll } from "bun:test";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../generated/client";

// Skip these tests in CI or when DATABASE_URL is not set
const SKIP_INTEGRATION = !process.env.DATABASE_URL || process.env.CI === "true";

describe.skipIf(SKIP_INTEGRATION)("Supabase Connection", () => {
  let db: PrismaClient;
  let pool: pg.Pool;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL!;
    const dbUrl = new URL(databaseUrl);

    pool = new pg.Pool({
      host: dbUrl.hostname,
      port: parseInt(dbUrl.port || "5432"),
      database: dbUrl.pathname.slice(1),
      user: dbUrl.username,
      password: decodeURIComponent(dbUrl.password),
      ssl: databaseUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: 10000,
    });

    const adapter = new PrismaPg(pool);
    db = new PrismaClient({ adapter });
  });

  afterAll(async () => {
    await db?.$disconnect();
    await pool?.end();
  });

  it("should connect to Supabase via pg pool", async () => {
    const result = await pool.query("SELECT 1 as connected");
    expect(result.rows[0].connected).toBe(1);
  });

  it("should connect via Prisma client", async () => {
    const result = await db.$queryRaw<[{ connected: number }]>`SELECT 1 as connected`;
    expect(result[0].connected).toBe(1);
  });

  it("should have users table", async () => {
    const result = await db.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'users'
      ) as exists
    `;
    expect(result[0].exists).toBe(true);
  });

  it("should have study_domains table", async () => {
    const result = await db.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'study_domains'
      ) as exists
    `;
    expect(result[0].exists).toBe(true);
  });

  it("should have practice_sessions table", async () => {
    const result = await db.$queryRaw<[{ exists: boolean }]>`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'practice_sessions'
      ) as exists
    `;
    expect(result[0].exists).toBe(true);
  });
});

describe.skipIf(SKIP_INTEGRATION)("Schema Validation", () => {
  let db: PrismaClient;
  let pool: pg.Pool;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL!;
    const dbUrl = new URL(databaseUrl);

    pool = new pg.Pool({
      host: dbUrl.hostname,
      port: parseInt(dbUrl.port || "5432"),
      database: dbUrl.pathname.slice(1),
      user: dbUrl.username,
      password: decodeURIComponent(dbUrl.password),
      ssl: databaseUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: 10000,
    });

    const adapter = new PrismaPg(pool);
    db = new PrismaClient({ adapter });
  });

  afterAll(async () => {
    await db?.$disconnect();
    await pool?.end();
  });

  it("should count study domains", async () => {
    const count = await db.studyDomain.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Study domains: ${count}`);
  });

  it("should count topics", async () => {
    const count = await db.topic.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Topics: ${count}`);
  });

  it("should count learning objectives", async () => {
    const count = await db.learningObjective.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Learning objectives: ${count}`);
  });

  it("should count questions", async () => {
    const count = await db.question.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Questions: ${count}`);
  });

  it("should count users", async () => {
    const count = await db.user.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Users: ${count}`);
  });

  it("should count practice sessions", async () => {
    const count = await db.practiceSession.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Practice sessions: ${count}`);
  });

  it("should count milestones", async () => {
    const count = await db.milestone.count();
    expect(typeof count).toBe("number");
    console.log(`  📊 Milestones: ${count}`);
  });
});

describe.skipIf(SKIP_INTEGRATION)("Query Performance", () => {
  let db: PrismaClient;
  let pool: pg.Pool;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL!;
    const dbUrl = new URL(databaseUrl);

    pool = new pg.Pool({
      host: dbUrl.hostname,
      port: parseInt(dbUrl.port || "5432"),
      database: dbUrl.pathname.slice(1),
      user: dbUrl.username,
      password: decodeURIComponent(dbUrl.password),
      ssl: databaseUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
      connectionTimeoutMillis: 10000,
    });

    const adapter = new PrismaPg(pool);
    db = new PrismaClient({ adapter });
  });

  afterAll(async () => {
    await db?.$disconnect();
    await pool?.end();
  });

  it("should query domains with relations quickly", async () => {
    const start = performance.now();
    const domains = await db.studyDomain.findMany({
      take: 10,
      include: {
        topics: { take: 5 },
        objectives: { take: 5 },
      },
    });
    const elapsed = performance.now() - start;

    expect(Array.isArray(domains)).toBe(true);
    console.log(`  ⏱️ Domains query: ${elapsed.toFixed(2)}ms`);
    expect(elapsed).toBeLessThan(5000); // Should complete within 5s
  });

  it("should query topics hierarchy quickly", async () => {
    const start = performance.now();
    const topics = await db.topic.findMany({
      where: { parentTopicId: null },
      take: 10,
      include: {
        childTopics: { take: 5 },
        domain: true,
      },
    });
    const elapsed = performance.now() - start;

    expect(Array.isArray(topics)).toBe(true);
    console.log(`  ⏱️ Topics hierarchy query: ${elapsed.toFixed(2)}ms`);
    expect(elapsed).toBeLessThan(5000);
  });
});
