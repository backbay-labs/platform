"use server";

import { api } from "@/lib/server-api";
import type { HealthResponse } from "@backbay/contract";

export async function getHealth(): Promise<HealthResponse> {
  const client = api();
  return client.system.health();
}

