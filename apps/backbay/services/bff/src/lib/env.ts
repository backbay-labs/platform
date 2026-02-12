import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(8081),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  CORS_ORIGIN: z.string().default("*"),

  DATABASE_URL: z.string().url().optional(),
  DIRECT_URL: z.string().url().optional(),
  PRISMA_ACCELERATE_URL: z.string().url().optional(),

  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_JWKS_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),

  MEMBRANE_URL: z.string().url().default("http://localhost:7331"),

  // Cyntra Kernel API (dispatch + run status)
  KERNEL_URL: z.string().url().optional(),
  KERNEL_API_KEY: z.string().optional(),

  // Local runs directory (for publishing via Membrane /publish which expects a filesystem path)
  CYNTRA_RUNS_DIR: z.string().optional(),

  GUEST_COOKIE_SECRET: z.string().optional(),

  // Ingest auth (Kernel/agents → BFF)
  INGEST_TOKEN: z.string().optional(),

  // Neural avatar rendering (RunPod or local service)
  AVATAR_NEURAL_ENDPOINT: z.string().url().optional(),
  AVATAR_NEURAL_TOKEN: z.string().optional(),
  AVATAR_NEURAL_TIMEOUT_MS: z.coerce.number().optional(),

  PROMETHEUS_METRICS_ENABLED: z.coerce.boolean().default(true),

  // LiveKit (video streaming for NPC.tv)
  LIVEKIT_URL: z.string().url().optional(),
  LIVEKIT_API_KEY: z.string().optional(),
  LIVEKIT_API_SECRET: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Environment validation failed:");
  console.error(parsedEnv.error.format());
  process.exit(1);
}

export const env = parsedEnv.data;
export type Env = z.infer<typeof envSchema>;
