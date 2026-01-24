/**
 * Epoch Store
 * Manages epoch state persistence and retrieval
 */

import { db } from '../../core/db';
import type { EpochState, EpochSnapshot } from './types';
import { DEFAULT_EPOCH } from './types';
import { getGlobalEvolver, initializeGlobalEvolver } from './evolution';

/**
 * Generate a unique snapshot ID
 */
function generateSnapshotId(): string {
  return `epoch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Initialize epoch store from database or defaults
 */
export async function initializeEpochStore(): Promise<EpochState> {
  try {
    // Try to load latest snapshot from database
    const latest = await getLatestSnapshot();
    if (latest) {
      initializeGlobalEvolver(latest.state);
      return latest.state;
    }
  } catch (error) {
    console.warn('[Epoch] Failed to load from database, using defaults:', error);
  }

  // Initialize with defaults
  const now = Date.now();
  const defaultState: EpochState = {
    ...DEFAULT_EPOCH,
    updated_at: now,
    next_major_shift: now + 7 * 24 * 60 * 60 * 1000,
  };

  initializeGlobalEvolver(defaultState);
  return defaultState;
}

/**
 * Save epoch snapshot to database
 */
export async function saveEpochSnapshot(epoch: EpochState): Promise<EpochSnapshot> {
  const snapshot: EpochSnapshot = {
    id: generateSnapshotId(),
    epoch_id: epoch.epoch_id,
    state: epoch,
    signals_raw: epoch.signals,
    created_at: new Date(),
  };

  try {
    // For now, we'll store in a JSON file since we don't have the epoch_snapshots table yet
    // In production, this would be a Prisma create
    await storeSnapshotToCache(snapshot);
  } catch (error) {
    console.error('[Epoch] Failed to save snapshot:', error);
  }

  return snapshot;
}

/**
 * Get latest epoch snapshot from database
 */
export async function getLatestSnapshot(): Promise<EpochSnapshot | null> {
  try {
    return await loadSnapshotFromCache();
  } catch (error) {
    console.warn('[Epoch] Failed to load snapshot:', error);
    return null;
  }
}

/**
 * Get epoch history (daily snapshots)
 */
export async function getEpochHistory(
  days: number = 30
): Promise<Array<{ date: string; epoch: EpochState }>> {
  // In production, query epoch_snapshots table grouped by day
  // For now, return empty array
  const history: Array<{ date: string; epoch: EpochState }> = [];

  // Get current epoch as the only history entry
  const current = getGlobalEvolver().getEpoch();
  const date = new Date(current.updated_at).toISOString().split('T')[0];
  history.push({ date, epoch: current });

  return history;
}

/**
 * Get epoch state for a specific date
 */
export async function getEpochForDate(date: Date): Promise<EpochState | null> {
  // In production, query epoch_snapshots for closest match to date
  const current = getGlobalEvolver().getEpoch();
  const currentDate = new Date(current.updated_at).toISOString().split('T')[0];
  const requestedDate = date.toISOString().split('T')[0];

  // If requesting current date, return current epoch
  if (currentDate === requestedDate) {
    return current;
  }

  // Otherwise return null (no history available yet)
  return null;
}

// In-memory cache for development (replace with proper persistence)
let cachedSnapshot: EpochSnapshot | null = null;

async function storeSnapshotToCache(snapshot: EpochSnapshot): Promise<void> {
  cachedSnapshot = snapshot;
}

async function loadSnapshotFromCache(): Promise<EpochSnapshot | null> {
  return cachedSnapshot;
}

/**
 * Clear epoch cache (for testing)
 */
export function clearEpochCache(): void {
  cachedSnapshot = null;
}
