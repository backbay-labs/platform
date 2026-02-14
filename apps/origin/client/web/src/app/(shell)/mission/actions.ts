"use server";

import { api } from "@/lib/server-api";
import type { MissionSummary, MissionStatus, PaginatedResponse } from "@backbay/contract";

export async function listMissions(query?: {
  status?: MissionStatus;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResponse<MissionSummary>> {
  const client = api();
  return client.mission.list(query);
}

export async function getMission(id: string): Promise<MissionSummary> {
  const client = api();
  return client.mission.get(id);
}
