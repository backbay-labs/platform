import { Run, RunEvent } from "./types";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "";

// TODO: Replace with real network calls when backend is ready
export async function syncRuns(_runs: Run[]): Promise<void> {
  if (!API_BASE_URL) return Promise.resolve();
  return Promise.resolve();
}

export async function syncEvents(_events: RunEvent[]): Promise<void> {
  if (!API_BASE_URL) return Promise.resolve();
  return Promise.resolve();
}
