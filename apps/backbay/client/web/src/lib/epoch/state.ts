/**
 * Epoch State Utilities
 * Functions for managing and querying epoch state
 */

import type { EpochState } from './types';
import { createDefaultEpoch } from './types';
import { intentionToSeedSync } from '../sigil/hash';

/**
 * Internal epoch state cache
 */
let cachedEpoch: EpochState | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60_000; // 1 minute

/**
 * Get the current epoch state
 * Returns cached epoch if within TTL, otherwise refreshes
 */
export function getCurrentEpoch(): EpochState {
  const now = Date.now();

  // Return cached if valid
  if (cachedEpoch && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedEpoch;
  }

  // Generate epoch based on current time
  const epoch = generateEpochForTime(now);
  cachedEpoch = epoch;
  cacheTimestamp = now;

  return epoch;
}

/**
 * Force refresh the cached epoch
 */
export function refreshEpoch(): EpochState {
  cachedEpoch = null;
  cacheTimestamp = 0;
  return getCurrentEpoch();
}

/**
 * Generate epoch state for a given timestamp
 * This is deterministic based on the time
 */
function generateEpochForTime(timestamp: number): EpochState {
  const base = createDefaultEpoch();
  const date = new Date(timestamp);

  // Calculate epoch ID based on quarter
  const year = date.getFullYear();
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  const epochId = `genesis-void-${year}-q${quarter}`;

  // Calculate day within epoch (90-day quarters)
  const quarterStart = new Date(year, (quarter - 1) * 3, 1);
  const dayOfEpoch = Math.floor((timestamp - quarterStart.getTime()) / (24 * 60 * 60 * 1000)) + 1;

  // Modulate signals based on time
  const lunarPhase = calculateLunarPhase(timestamp);

  return {
    ...base,
    epoch_id: epochId,
    epoch_name: 'GENESIS VOID',
    epoch_day: Math.min(dayOfEpoch, 90),
    epoch_total_days: 90,
    signals: {
      ...base.signals,
      lunar_phase: lunarPhase,
    },
    updated_at: timestamp,
    next_major_shift: timestamp + 7 * 24 * 60 * 60 * 1000, // 7 days
  };
}

/**
 * Calculate approximate lunar phase (0-1)
 * 0 = new moon, 0.5 = full moon
 */
function calculateLunarPhase(timestamp: number): number {
  // Synodic month is approximately 29.53 days
  const SYNODIC_MONTH_MS = 29.53 * 24 * 60 * 60 * 1000;
  // Known new moon: Jan 6, 2000 at 18:14 UTC
  const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14, 0);

  const elapsed = timestamp - KNOWN_NEW_MOON;
  const phase = (elapsed % SYNODIC_MONTH_MS) / SYNODIC_MONTH_MS;

  // Normalize to 0-1 range
  return phase < 0 ? phase + 1 : phase;
}

/**
 * Get an immutable snapshot of epoch state
 * Deep clones to prevent accidental mutations
 */
export function getEpochSnapshot(epoch: EpochState): Readonly<EpochState> {
  return {
    epoch_id: epoch.epoch_id,
    epoch_name: epoch.epoch_name,
    epoch_day: epoch.epoch_day,
    epoch_total_days: epoch.epoch_total_days,
    palette: { ...epoch.palette },
    geometry_bias: {
      ...epoch.geometry_bias,
      style_weights: { ...epoch.geometry_bias.style_weights },
    },
    mood: { ...epoch.mood },
    signals: {
      ...epoch.signals,
      dominant_traits_24h: [...epoch.signals.dominant_traits_24h],
    },
    updated_at: epoch.updated_at,
    next_major_shift: epoch.next_major_shift,
  };
}

/**
 * Compute a deterministic hash of epoch state
 * Used for provenance tracking in sigil creation
 */
export function hashEpochState(epoch: EpochState): `0x${string}` {
  // Create canonical string representation
  const canonical = JSON.stringify({
    id: epoch.epoch_id,
    day: epoch.epoch_day,
    palette: epoch.palette,
    bias: epoch.geometry_bias,
    mood: epoch.mood,
    // Exclude volatile signals from hash for stability
    updated_at: epoch.updated_at,
  });

  // Use existing hash function and format as 0x-prefixed
  const hash = intentionToSeedSync(canonical);
  return `0x${hash}` as `0x${string}`;
}

/**
 * Calculate epoch progress as 0-1 value
 * Useful for animations and interpolations
 */
export function interpolateEpochProgress(epoch: EpochState): number {
  const { epoch_day, epoch_total_days } = epoch;

  // Avoid division by zero
  if (epoch_total_days <= 0) return 0;

  // Calculate progress (day 1 = 0, last day = ~1)
  const progress = (epoch_day - 1) / (epoch_total_days - 1);

  // Clamp to 0-1 range
  return Math.max(0, Math.min(1, progress));
}

/**
 * Check if epoch is nearing transition
 */
export function isNearingTransition(epoch: EpochState, thresholdMs = 24 * 60 * 60 * 1000): boolean {
  const now = Date.now();
  return epoch.next_major_shift - now <= thresholdMs;
}
