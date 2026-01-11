"use server";

import { api } from "@/lib/server-api";
import type { HealthResponse } from "@oos/contract";

export async function getHealth(): Promise<HealthResponse> {
  const client = api();
  return client.system.health();
}

