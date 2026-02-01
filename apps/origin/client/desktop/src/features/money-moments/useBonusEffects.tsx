/**
 * useBonusEffects - Stochastic bonus effects for Money Moments
 *
 * ~15% of moments randomly trigger bonus effects:
 * - Golden Hour: Realm turns gold for 30s
 * - Meteor Blessing: Meteor shower
 * - Companion Dance: All companions celebrate
 * - Echo Chamber: Effect replays 3x
 * - Realm Bloom: All structures pulse
 * - Double Star: Constellation gets 2 stars
 * - Rare Formation: Unique constellation pattern
 * - Time Dilation: Slow-motion celebration
 *
 * Probability increases with streak length and subscription tier.
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { useMoneyMoments } from "./MoneyMomentsContext";
import type { MoneyMoment, BonusEffectType, BonusEffect, BonusConfig } from "./types";
import { DEFAULT_BONUS_CONFIG } from "./types";

// =============================================================================
// BONUS EFFECT WEIGHTS
// =============================================================================

/**
 * Weighted pool of bonus effects
 * Higher weight = more common
 */
const BONUS_EFFECT_WEIGHTS: Record<BonusEffectType, number> = {
  golden_hour: 15,
  meteor_blessing: 12,
  companion_dance: 20,
  echo_chamber: 15,
  realm_bloom: 18,
  double_star: 10,
  rare_formation: 5,
  time_dilation: 5,
};

const TOTAL_WEIGHT = Object.values(BONUS_EFFECT_WEIGHTS).reduce((a, b) => a + b, 0);

/**
 * Duration for each bonus effect type (ms)
 */
const BONUS_EFFECT_DURATIONS: Record<BonusEffectType, number> = {
  golden_hour: 30000,
  meteor_blessing: 15000,
  companion_dance: 5000,
  echo_chamber: 10000,
  realm_bloom: 8000,
  double_star: 0, // Instant
  rare_formation: 0, // Instant
  time_dilation: 5000,
};

// =============================================================================
// PROBABILITY CALCULATION
// =============================================================================

/**
 * Calculate bonus effect chance based on context
 */
function calculateBonusChance(
  config: BonusConfig,
  streakCount: number,
  tier: string
): number {
  // Base chance
  let chance = config.baseChance;

  // Streak bonus (capped)
  const streakBonus = Math.min(streakCount * config.streakBonusPerMoment, config.maxStreakBonus);
  chance += streakBonus;

  // Tier multiplier
  const tierMultiplier = config.tierMultipliers[tier] || 1.0;
  chance *= tierMultiplier;

  // Cap at 40%
  return Math.min(chance, 0.40);
}

/**
 * Select a random bonus effect type based on weights
 */
function selectRandomBonusType(): BonusEffectType {
  let random = Math.random() * TOTAL_WEIGHT;

  for (const [type, weight] of Object.entries(BONUS_EFFECT_WEIGHTS)) {
    random -= weight;
    if (random <= 0) {
      return type as BonusEffectType;
    }
  }

  // Fallback
  return "companion_dance";
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface BonusEvent {
  bonus: BonusEffect;
  moment: MoneyMoment;
  streakCount: number;
  rollValue: number;
  threshold: number;
}

export interface UseBonusEffectsOptions {
  /** Enable bonus effects (default: true) */
  enabled?: boolean;
  /** Custom configuration */
  config?: Partial<BonusConfig>;
  /** Callback when bonus triggers */
  onBonusTriggered?: (event: BonusEvent) => void;
  /** Callback when bonus ends */
  onBonusEnded?: (bonusType: BonusEffectType) => void;
}

export function useBonusEffects(options: UseBonusEffectsOptions = {}) {
  const { enabled = true, config: configOverrides, onBonusTriggered, onBonusEnded } = options;

  const { state: momentsState, dispatch } = useMoneyMoments();

  // Merge config
  const config: BonusConfig = {
    ...DEFAULT_BONUS_CONFIG,
    ...configOverrides,
  };

  // Track state
  const [activeBonus, setActiveBonus] = useState<BonusEffect | null>(null);
  const [bonusHistory, setBonusHistory] = useState<BonusEffect[]>([]);
  const [stats, setStats] = useState({
    totalBonuses: 0,
    bonusesByType: {} as Record<BonusEffectType, number>,
  });

  // Track processed moments
  const processedMomentsRef = useRef<Set<string>>(new Set());
  const momentCounterRef = useRef(0);
  // Track streak
  const streakCountRef = useRef(0);
  const lastMomentTimeRef = useRef(0);

  /**
   * Update streak count
   */
  const updateStreak = useCallback(() => {
    const now = Date.now();
    const timeSinceLastMoment = now - lastMomentTimeRef.current;

    // Reset streak if more than 5 minutes since last moment
    if (timeSinceLastMoment > 300000) {
      streakCountRef.current = 1;
    } else {
      streakCountRef.current += 1;
    }

    lastMomentTimeRef.current = now;
  }, []);

  /**
   * Process a moment for potential bonus
   */
  const processMoment = useCallback(
    (moment: MoneyMoment) => {
      if (!enabled) return;

      // Update streak
      updateStreak();

      // Calculate bonus chance
      const chance = calculateBonusChance(config, streakCountRef.current, momentsState.currentTier);
      const roll = Math.random();

      // Check if bonus triggers
      if (roll < chance) {
        const bonusType = selectRandomBonusType();
        const bonus: BonusEffect = {
          type: bonusType,
          triggeredAt: new Date().toISOString(),
          sourceMomentId: `moment-${momentCounterRef.current++}`,
          duration: BONUS_EFFECT_DURATIONS[bonusType],
        };

        // Set active bonus
        setActiveBonus(bonus);
        setBonusHistory((prev) => [...prev.slice(-49), bonus]); // Keep last 50

        // Update stats
        setStats((prev) => ({
          totalBonuses: prev.totalBonuses + 1,
          bonusesByType: {
            ...prev.bonusesByType,
            [bonusType]: (prev.bonusesByType[bonusType] || 0) + 1,
          },
        }));

        // Dispatch to context
        dispatch({ type: "TRIGGER_BONUS", bonus });

        // Notify callback
        onBonusTriggered?.({
          bonus,
          moment,
          streakCount: streakCountRef.current,
          rollValue: roll,
          threshold: chance,
        });

        // Schedule end (if duration > 0)
        if (bonus.duration > 0) {
          setTimeout(() => {
            setActiveBonus((current) => (current?.triggeredAt === bonus.triggeredAt ? null : current));
            onBonusEnded?.(bonusType);
          }, bonus.duration);
        }
      }
    },
    [enabled, config, momentsState.currentTier, updateStreak, dispatch, onBonusTriggered, onBonusEnded]
  );

  // Watch for new moments
  useEffect(() => {
    if (!enabled) return;
    if (momentsState.pendingMoments.length === 0) return;

    const latestMoment = momentsState.pendingMoments[0];
    const momentKey = `bonus-${latestMoment.type}-${Date.now()}`;

    if (!processedMomentsRef.current.has(momentKey)) {
      processedMomentsRef.current.add(momentKey);
      processMoment(latestMoment);

      // Clean up
      if (processedMomentsRef.current.size > 100) {
        const keys = Array.from(processedMomentsRef.current);
        processedMomentsRef.current = new Set(keys.slice(-50));
      }
    }
  }, [enabled, momentsState.pendingMoments, processMoment]);

  return {
    /** Currently active bonus effect */
    activeBonus,
    /** History of bonus effects */
    bonusHistory,
    /** Statistics */
    stats,
    /** Current streak count */
    streakCount: streakCountRef.current,
    /** Configuration */
    config,
    /** Manually trigger a bonus (for testing) */
    triggerTestBonus: (type?: BonusEffectType) => {
      const bonusType = type || selectRandomBonusType();
      const bonus: BonusEffect = {
        type: bonusType,
        triggeredAt: new Date().toISOString(),
        sourceMomentId: `test-${Date.now()}`,
        duration: BONUS_EFFECT_DURATIONS[bonusType],
      };
      setActiveBonus(bonus);
      dispatch({ type: "TRIGGER_BONUS", bonus });

      if (bonus.duration > 0) {
        setTimeout(() => {
          setActiveBonus(null);
        }, bonus.duration);
      }

      return bonus;
    },
  };
}

// =============================================================================
// BONUS EFFECT DISPLAY HELPERS
// =============================================================================

/**
 * Get display info for a bonus effect
 */
export function getBonusDisplayInfo(bonus: BonusEffect): {
  name: string;
  description: string;
  icon: string;
  color: string;
} {
  const info: Record<
    BonusEffectType,
    { name: string; description: string; icon: string; color: string }
  > = {
    golden_hour: {
      name: "Golden Hour",
      description: "Your realm glows with golden light!",
      icon: "sun",
      color: "#FFD700",
    },
    meteor_blessing: {
      name: "Meteor Blessing",
      description: "A shower of stars descends!",
      icon: "star",
      color: "#87CEEB",
    },
    companion_dance: {
      name: "Companion Dance",
      description: "Your companions celebrate together!",
      icon: "sparkles",
      color: "#FF69B4",
    },
    echo_chamber: {
      name: "Echo Chamber",
      description: "The celebration echoes through time!",
      icon: "wave",
      color: "#9370DB",
    },
    realm_bloom: {
      name: "Realm Bloom",
      description: "All structures pulse with energy!",
      icon: "flower",
      color: "#90EE90",
    },
    double_star: {
      name: "Double Star",
      description: "A twin star appears in the sky!",
      icon: "stars",
      color: "#E6E6FA",
    },
    rare_formation: {
      name: "Rare Formation",
      description: "A unique constellation takes shape!",
      icon: "constellation",
      color: "#4169E1",
    },
    time_dilation: {
      name: "Time Dilation",
      description: "Time slows to savor the moment!",
      icon: "clock",
      color: "#00CED1",
    },
  };

  return info[bonus.type];
}
