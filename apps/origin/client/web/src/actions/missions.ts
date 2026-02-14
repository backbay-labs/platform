"use server";

import { api } from "@/lib/server-api";
import type { MissionSummary } from "@backbay/contract";

export interface CreateMissionInput {
  title: string;
  description?: string;
  durationMinutes: number;
  mode?: string;
  realmId?: string;
  tags?: string[];
}

/**
 * Extract error message from Eden Treaty error or other error types
 */
function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  
  // Eden Treaty errors have a value property with details
  if (typeof error === "object" && error !== null) {
    const e = error as Record<string, unknown>;
    
    // Check for validation errors
    if (e.value && typeof e.value === "object") {
      const value = e.value as Record<string, unknown>;
      if (value.message) return String(value.message);
      if (value.error) return String(value.error);
      // Try to stringify the validation details
      try {
        return JSON.stringify(value);
      } catch {
        // Fall through
      }
    }
    
    if (e.message) return String(e.message);
    if (e.error) return String(e.error);
  }
  
  return "Failed to create mission";
}

/**
 * Create a new mission via the BFF API.
 * Works for both authenticated users and guests (via cookie-based identity).
 */
export async function createMission(
  input: CreateMissionInput
): Promise<{ success: true; mission: MissionSummary } | { success: false; error: string }> {
  try {
    const now = new Date();
    const endDate = new Date(now.getTime() + input.durationMinutes * 60 * 1000);

    // Build request body, omitting undefined values
    // Elysia's t.Optional() doesn't accept undefined, only missing keys
    const body: Parameters<ReturnType<typeof api>["mission"]["create"]>[0] = {
      title: input.title,
      startDate: now.toISOString(),
    };

    if (input.description) body.description = input.description;
    if (endDate) body.endDate = endDate.toISOString();
    if (input.mode) body.mode = input.mode;

    console.log("[createMission] Sending:", JSON.stringify(body));

    const mission = await api().mission.create(body);

    return { success: true, mission };
  } catch (error) {
    const errorMessage = extractErrorMessage(error);
    console.error("[createMission] Failed:", errorMessage, error);
    return {
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Get a mission by ID.
 */
export async function getMission(
  id: string
): Promise<{ success: true; mission: MissionSummary } | { success: false; error: string }> {
  try {
    const mission = await api().mission.get(id);
    return { success: true, mission };
  } catch (error) {
    console.error("[getMission] Failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get mission",
    };
  }
}

