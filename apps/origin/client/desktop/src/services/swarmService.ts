/**
 * Swarm Waypoint Tauri IPC service
 */

import { invoke } from "@tauri-apps/api/core";
import type { SwarmWaypointState } from "@/types";

export interface SwarmSummaryParams {
  projectRoot: string;
  limitEvents?: number;
}

export async function getSwarmSummary(params: SwarmSummaryParams): Promise<SwarmWaypointState> {
  try {
    return await invoke<SwarmWaypointState>("swarm_summary", { params });
  } catch (error) {
    throw new Error(`Failed to fetch swarm summary: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function getExemplarData(params: {
  projectRoot: string;
  artifactPath: string;
}): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("read_json_artifact", { params });
}
