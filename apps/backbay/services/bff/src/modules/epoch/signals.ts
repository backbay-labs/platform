/**
 * Reality Signals Module
 * Computes external signals that modulate epoch evolution
 */

import type { EpochSignals, TimeOfDay, SpecialElement } from './types';

/**
 * Calculate lunar phase (0-1, where 0=new moon, 0.5=full moon)
 * Uses known new moon reference and synodic month period
 */
export function calculateLunarPhase(timestamp: number = Date.now()): number {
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
 * Determine time of day category based on hour
 */
export function getTimeOfDay(timestamp: number = Date.now()): TimeOfDay {
  const hour = new Date(timestamp).getUTCHours();

  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  if (hour >= 21 || hour < 0) return 'night';
  return 'midnight';
}

/**
 * Map time of day to mood modulation factors
 */
export function timeOfDayToMoodFactor(timeOfDay: TimeOfDay): {
  light_dark: number;
  energy: number;
  tempo_factor: number;
} {
  switch (timeOfDay) {
    case 'dawn':
      return { light_dark: 0.4, energy: 0.3, tempo_factor: 0.8 };
    case 'morning':
      return { light_dark: 0.7, energy: 0.6, tempo_factor: 1.0 };
    case 'afternoon':
      return { light_dark: 0.9, energy: 0.8, tempo_factor: 1.1 };
    case 'evening':
      return { light_dark: 0.5, energy: 0.5, tempo_factor: 0.9 };
    case 'night':
      return { light_dark: 0.2, energy: 0.3, tempo_factor: 0.7 };
    case 'midnight':
      return { light_dark: 0.1, energy: 0.2, tempo_factor: 0.6 };
  }
}

/**
 * Map lunar phase to aesthetic modulation
 */
export function lunarPhaseToAesthetic(phase: number): {
  curves_factor: number;
  glow_intensity: number;
  mysticism_factor: number;
} {
  // Full moon (0.5) = more curves, more glow, more mystical
  // New moon (0, 1) = more angular, darker, more void-like
  const fullMoonProximity = 1 - Math.abs(phase - 0.5) * 2;

  return {
    curves_factor: 0.3 + fullMoonProximity * 0.4, // 0.3-0.7
    glow_intensity: 0.2 + fullMoonProximity * 0.6, // 0.2-0.8
    mysticism_factor: 0.4 + fullMoonProximity * 0.4, // 0.4-0.8
  };
}

/**
 * Aggregate collective creation patterns
 * In production, this would query the database
 */
export interface CollectiveMetrics {
  creations_24h: number;
  dominant_traits: SpecialElement[];
  average_energy: number;
}

/**
 * Calculate collective sentiment from creation patterns
 */
export function calculateCollectiveSentiment(metrics: CollectiveMetrics): number {
  // Normalize creations to sentiment (more activity = higher sentiment)
  const activitySentiment = Math.min(metrics.creations_24h / 1000, 1);

  // Average with energy metric
  const baseSentiment = (activitySentiment + metrics.average_energy) / 2;

  // Clamp to 0-1
  return Math.max(0, Math.min(1, baseSentiment));
}

/**
 * Compute all reality signals for current moment
 */
export function computeCurrentSignals(
  collectiveMetrics: CollectiveMetrics | null = null,
  timestamp: number = Date.now()
): EpochSignals {
  const lunar_phase = calculateLunarPhase(timestamp);
  const time_of_day = getTimeOfDay(timestamp);

  // Default collective metrics if not provided
  const metrics = collectiveMetrics ?? {
    creations_24h: 0,
    dominant_traits: [] as SpecialElement[],
    average_energy: 0.5,
  };

  return {
    lunar_phase,
    time_of_day,
    collective_creations_24h: metrics.creations_24h,
    dominant_traits_24h: metrics.dominant_traits,
    reality_sentiment: calculateCollectiveSentiment(metrics),
  };
}

/**
 * Blend two signal states with a weight factor
 */
export function blendSignals(
  current: EpochSignals,
  target: EpochSignals,
  weight: number
): EpochSignals {
  const w = Math.max(0, Math.min(1, weight));
  const iw = 1 - w;

  return {
    lunar_phase: current.lunar_phase * iw + target.lunar_phase * w,
    time_of_day: w > 0.5 ? target.time_of_day : current.time_of_day,
    collective_creations_24h: Math.round(
      current.collective_creations_24h * iw + target.collective_creations_24h * w
    ),
    dominant_traits_24h: w > 0.5 ? target.dominant_traits_24h : current.dominant_traits_24h,
    reality_sentiment: current.reality_sentiment * iw + target.reality_sentiment * w,
  };
}
