#!/usr/bin/env bun
/**
 * Test Supabase connection script.
 * Run with: bun scripts/test-connection.ts
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../src/generated/client";

async function main() {
  console.log("\n🔌 Testing Supabase Connection\n");
  console.log("━".repeat(50));

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("❌ DATABASE_URL is not set");
    process.exit(1);
  }

  // Parse URL
  const dbUrl = new URL(databaseUrl);
  console.log(`📍 Host: ${dbUrl.hostname}`);
  console.log(`📍 Port: ${dbUrl.port || "5432"}`);
  console.log(`📍 Database: ${dbUrl.pathname.slice(1)}`);
  console.log(`📍 User: ${dbUrl.username}`);
  console.log(`📍 SSL: ${databaseUrl.includes("supabase") ? "enabled" : "disabled"}`);
  console.log("━".repeat(50));

  // Create pool
  const pool = new pg.Pool({
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || "5432"),
    database: dbUrl.pathname.slice(1),
    user: dbUrl.username,
    password: decodeURIComponent(dbUrl.password),
    ssl: databaseUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 10000,
  });

  try {
    // Test raw pool connection
    console.log("\n📡 Testing pg pool connection...");
    const poolResult = await pool.query("SELECT NOW() as time, current_database() as db");
    console.log(`✅ Pool connected at: ${poolResult.rows[0].time}`);
    console.log(`✅ Database: ${poolResult.rows[0].db}`);

    // Test Prisma connection
    console.log("\n📡 Testing Prisma client connection...");
    const adapter = new PrismaPg(pool);
    const db = new PrismaClient({ adapter });

    const prismaResult = await db.$queryRaw<[{ version: string }]>`SELECT version()`;
    console.log(`✅ Prisma connected`);
    console.log(`✅ PostgreSQL: ${prismaResult[0].version.split(" ").slice(0, 2).join(" ")}`);

    // List tables
    console.log("\n📊 Checking schema tables...");
    const tables = await db.$queryRaw<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `;
    console.log(`✅ Found ${tables.length} tables:`);
    tables.forEach((t) => console.log(`   • ${t.table_name}`));

    // Count records
    console.log("\n📊 Record counts:");
    const counts = await Promise.all([
      db.user.count().then((c) => ({ table: "users", count: c })),
      db.studyDomain.count().then((c) => ({ table: "study_domains", count: c })),
      db.topic.count().then((c) => ({ table: "topics", count: c })),
      db.learningObjective.count().then((c) => ({ table: "learning_objectives", count: c })),
      db.question.count().then((c) => ({ table: "questions", count: c })),
      db.practiceSession.count().then((c) => ({ table: "practice_sessions", count: c })),
      db.milestone.count().then((c) => ({ table: "milestones", count: c })),
    ]);

    counts.forEach(({ table, count }) => {
      console.log(`   ${table.padEnd(25)} ${count}`);
    });

    // Disconnect
    await db.$disconnect();
    await pool.end();

    console.log("\n" + "━".repeat(50));
    console.log("✅ All connection tests passed!");
    console.log("━".repeat(50) + "\n");
  } catch (error) {
    console.error("\n❌ Connection failed:", error);
    await pool.end();
    process.exit(1);
  }
}

main();
