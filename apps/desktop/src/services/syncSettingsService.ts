/**
 * Sync Settings Service
 *
 * TypeScript wrapper for Tauri sync settings commands.
 * Provides secure credential storage via system keyring.
 */

import { invoke } from "@tauri-apps/api/core";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export type SyncMode = "manual" | "auto";

export interface SyncSettings {
  enabled: boolean;
  cloudProjectId: string | null;
  lastSyncedMs: number | null;
  syncMode: SyncMode;
  autoSyncIntervalSecs: number | null;
}

export interface SyncSettingsResponse {
  settings: SyncSettings;
  walletConnected: boolean;
  walletAddress: string | null;
}

// ─────────────────────────────────────────────────────────────
// Tauri command wrappers
// ─────────────────────────────────────────────────────────────

/**
 * Get sync settings for a project
 */
export async function getSyncSettings(
  projectRoot: string
): Promise<SyncSettingsResponse> {
  return invoke<SyncSettingsResponse>("get_sync_settings", {
    params: { projectRoot },
  });
}

/**
 * Save sync settings for a project
 */
export async function saveSyncSettings(
  projectRoot: string,
  settings: SyncSettings
): Promise<void> {
  return invoke("save_sync_settings", {
    params: { projectRoot, settings },
  });
}

/**
 * Clear sync settings for a project (unlink)
 */
export async function clearSyncSettings(projectRoot: string): Promise<void> {
  return invoke("clear_sync_settings", {
    params: { projectRoot },
  });
}

/**
 * Store wallet session securely in system keyring
 */
export async function storeWalletSession(
  address: string,
  sessionId: string
): Promise<void> {
  return invoke("store_wallet_session", {
    params: { address, sessionId },
  });
}

/**
 * Get wallet session from system keyring
 */
export async function getWalletSession(): Promise<[string, string] | null> {
  const result = await invoke<[string, string] | null>("get_wallet_session");
  return result;
}

/**
 * Clear wallet session from system keyring
 */
export async function clearWalletSession(): Promise<void> {
  return invoke("clear_wallet_session");
}

/**
 * Update last synced timestamp for a project
 */
export async function updateLastSynced(projectRoot: string): Promise<number> {
  return invoke<number>("update_last_synced", {
    params: { projectRoot },
  });
}

// ─────────────────────────────────────────────────────────────
// Helper functions
// ─────────────────────────────────────────────────────────────

/**
 * Format last synced timestamp for display
 */
export function formatLastSynced(lastSyncedMs: number | null): string {
  if (!lastSyncedMs) return "Never";

  const now = Date.now();
  const diff = now - lastSyncedMs;

  // Less than a minute
  if (diff < 60_000) {
    return "Just now";
  }

  // Less than an hour
  if (diff < 3600_000) {
    const minutes = Math.floor(diff / 60_000);
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  // Less than a day
  if (diff < 86400_000) {
    const hours = Math.floor(diff / 3600_000);
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  // Less than a week
  if (diff < 604800_000) {
    const days = Math.floor(diff / 86400_000);
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  // Otherwise, show date
  const date = new Date(lastSyncedMs);
  return date.toLocaleDateString();
}

/**
 * Format wallet address for display (0x1234...5678)
 */
export function formatWalletAddress(address: string): string {
  if (!address || address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

// ─────────────────────────────────────────────────────────────
// Convenience export
// ─────────────────────────────────────────────────────────────

export const syncSettingsService = {
  get: getSyncSettings,
  save: saveSyncSettings,
  clear: clearSyncSettings,
  storeWalletSession,
  getWalletSession,
  clearWalletSession,
  updateLastSynced,
  formatLastSynced,
  formatWalletAddress,
};
