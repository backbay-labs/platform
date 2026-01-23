// Load .env file FIRST, before any env validation
import "dotenv/config";

import { z } from "zod";

// Environment schema validation using zod
const envSchema = z.object({
  // Server configuration
  PORT: z.coerce.number().default(8080),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  // Backend communication
  BACKEND_URL: z.string().url().default("http://localhost:8000"),
  KERNEL_API_URL: z.string().url().default("http://localhost:8080"),
  KERNEL_API_KEY: z.string().optional(),

  // CORS configuration
  CORS_ORIGIN: z.string().default("*"),

  // Database configuration (Supabase)
  DATABASE_URL: z.string().url().optional(), // Pooler URL for runtime
  DIRECT_DATABASE_URL: z.string().url().optional(), // Direct URL for migrations

  // Supabase Auth configuration
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_KEY: z.string().optional(), // Service role key for storage operations
  SUPABASE_JWKS_URL: z.string().url().optional(), // JWKS endpoint for JWT verification

  // Security
  GUEST_COOKIE_SECRET: z.string().optional(),
  JWT_SECRET: z.string().optional(), // For additional JWT operations if needed

  // Credits / quotas
  GUEST_MAX_MISSIONS: z.coerce.number().optional(),
  GUEST_MAX_PRACTICE_QUESTIONS: z.coerce.number().optional(),
  GUEST_MAX_AGENT_MESSAGES: z.coerce.number().optional(),
  GUEST_MAX_LLM_CALLS: z.coerce.number().optional(),
  USER_MAX_MISSIONS: z.coerce.number().optional(),
  USER_MAX_PRACTICE_QUESTIONS: z.coerce.number().optional(),
  USER_MAX_AGENT_MESSAGES: z.coerce.number().optional(),
  USER_MAX_LLM_CALLS: z.coerce.number().optional(),

  // External services
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),

  // Membrane service (wallet auth)
  MEMBRANE_URL: z.string().url().default("http://localhost:7331"),

  // Monitoring
  PROMETHEUS_METRICS_ENABLED: z.coerce.boolean().default(true),
});

// Parse and validate environment variables
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("❌ Environment validation failed:");
  console.error(parsedEnv.error.format());
  process.exit(1);
}

export const env = parsedEnv.data;

// Type-safe environment interface
export type Env = z.infer<typeof envSchema>;
