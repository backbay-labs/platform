/**
 * SeasonPassSystem - Time-limited challenges with progressive rewards
 *
 * Each season (30-90 days) offers:
 * - Free track: Basic rewards for all users
 * - Premium track: Enhanced rewards for subscribers
 * - Challenges: Financial activity goals
 * - Realm rewards: Exclusive structures, companions, effects
 *
 * Inspired by Fortnite/game battle passes adapted for financial gamification.
 */

import { useRef, useCallback, useEffect, useState, useMemo } from "react";
import type { MoneyMoment, MoneyMomentType } from "./types";
import { useMoneyMomentsSafe } from "./MoneyMomentsContext";

// =============================================================================
// TYPES
// =============================================================================

export interface Season {
  id: string;
  name: string;
  theme: SeasonTheme;
  /** Duration */
  startDate: string;
  endDate: string;
  /** Tracks */
  freeTrack: SeasonTrack;
  premiumTrack: SeasonTrack;
  /** Challenges */
  dailyChallenges: Challenge[];
  weeklyChallenges: Challenge[];
  seasonChallenges: Challenge[];
  /** Visual */
  bannerImageUrl?: string;
  accentColor: string;
}

export type SeasonTheme =
  | "genesis"       // Launch season
  | "prosperity"    // Revenue focus
  | "creation"      // Creator focus
  | "connection"    // Team focus
  | "automation"    // Compute focus
  | "celebration";  // Anniversary

export interface SeasonTrack {
  id: string;
  type: "free" | "premium";
  levels: SeasonLevel[];
  totalXpRequired: number;
}

export interface SeasonLevel {
  level: number;
  xpRequired: number;
  cumulativeXp: number;
  reward: SeasonReward;
  unlocked: boolean;
  claimedAt?: string;
}

export interface SeasonReward {
  id: string;
  type: RewardType;
  name: string;
  description: string;
  /** Type-specific data */
  data: RewardData;
  /** Visual */
  iconUrl?: string;
  rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
}

export type RewardType =
  | "realm_structure"
  | "companion_skin"
  | "atmosphere_effect"
  | "constellation_pattern"
  | "profile_badge"
  | "xp_boost"
  | "bridge_decoration"
  | "island_theme";

export type RewardData =
  | { type: "realm_structure"; structureId: string; placement: "island" | "floating" | "sky" }
  | { type: "companion_skin"; skinId: string; companionType: string }
  | { type: "atmosphere_effect"; effectId: string; duration?: number }
  | { type: "constellation_pattern"; patternId: string; stars: number }
  | { type: "profile_badge"; badgeId: string; title: string }
  | { type: "xp_boost"; multiplier: number; durationMs: number }
  | { type: "bridge_decoration"; decorationId: string }
  | { type: "island_theme"; themeId: string };

export interface Challenge {
  id: string;
  type: "daily" | "weekly" | "season";
  /** Requirements */
  title: string;
  description: string;
  requirement: ChallengeRequirement;
  /** Progress */
  currentProgress: number;
  targetProgress: number;
  completed: boolean;
  completedAt?: string;
  /** Reward */
  xpReward: number;
  bonusReward?: SeasonReward;
  /** Timing */
  expiresAt?: string;
}

export interface ChallengeRequirement {
  type: ChallengeType;
  momentTypes?: MoneyMomentType[];
  minAmountCents?: number;
  count?: number;
  streakDays?: number;
  uniqueCompanions?: number;
  bridgeCount?: number;
}

export type ChallengeType =
  | "moment_count"      // Complete X moments of type Y
  | "total_amount"      // Transact X total
  | "streak"            // Activity streak
  | "variety"           // Different moment types
  | "bridge_activity"   // Bridge interactions
  | "companion_interact" // Use companions
  | "combo_achieve"     // Trigger combos
  | "snapshot_capture"; // Take snapshots

export interface SeasonPassState {
  currentSeason: Season | null;
  userProgress: UserSeasonProgress;
  unclaimedRewards: SeasonReward[];
  activeBoosts: ActiveBoost[];
}

export interface UserSeasonProgress {
  seasonId: string;
  isPremium: boolean;
  currentXp: number;
  currentLevel: number;
  claimedLevels: number[];
  challengeProgress: Map<string, number>;
  lastActivityAt: string;
  streakDays: number;
}

export interface ActiveBoost {
  type: "xp";
  multiplier: number;
  expiresAt: string;
  sourceRewardId: string;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const BASE_XP_PER_LEVEL = 1000;
const XP_SCALE_FACTOR = 1.1;
const MAX_LEVEL = 100;

const MOMENT_XP_VALUES: Partial<Record<MoneyMomentType, number>> = {
  marketplace_purchase: 50,
  first_creator_sale: 500,
  item_installed: 25,
  work_order_completed: 100,
  dispute_resolved: 75,
  compute_job_started: 20,
  compute_job_completed: 40,
  subscription_upgraded: 200,
  subscription_tier_changed: 150,
  team_invite_accepted: 100,
  companion_purchased: 150,
  verifier_installed: 50,
  achievement_unlocked: 100,
  milestone_reached: 250,
};

const RARITY_XP_MULTIPLIERS: Record<SeasonReward["rarity"], number> = {
  common: 1.0,
  uncommon: 1.1,
  rare: 1.25,
  epic: 1.5,
  legendary: 2.0,
};

// =============================================================================
// SEASON GENERATION
// =============================================================================

function calculateLevelXp(level: number): number {
  return Math.floor(BASE_XP_PER_LEVEL * Math.pow(XP_SCALE_FACTOR, level - 1));
}

function generateSeasonLevels(type: "free" | "premium"): SeasonLevel[] {
  const levels: SeasonLevel[] = [];
  let cumulativeXp = 0;

  for (let i = 1; i <= MAX_LEVEL; i++) {
    const xpRequired = calculateLevelXp(i);
    cumulativeXp += xpRequired;

    levels.push({
      level: i,
      xpRequired,
      cumulativeXp,
      reward: generateRewardForLevel(i, type),
      unlocked: false,
    });
  }

  return levels;
}

function generateRewardForLevel(level: number, trackType: "free" | "premium"): SeasonReward {
  // Determine rarity based on level
  let rarity: SeasonReward["rarity"] = "common";
  if (level >= 80) rarity = "legendary";
  else if (level >= 60) rarity = "epic";
  else if (level >= 40) rarity = "rare";
  else if (level >= 20) rarity = "uncommon";

  // Premium track has better rewards
  if (trackType === "premium" && rarity !== "legendary") {
    const rarities: SeasonReward["rarity"][] = ["common", "uncommon", "rare", "epic", "legendary"];
    const currentIndex = rarities.indexOf(rarity);
    rarity = rarities[Math.min(currentIndex + 1, rarities.length - 1)];
  }

  // Generate reward based on level tier
  const rewardTypes: RewardType[] = [
    "realm_structure",
    "companion_skin",
    "atmosphere_effect",
    "constellation_pattern",
    "profile_badge",
    "xp_boost",
    "bridge_decoration",
    "island_theme",
  ];

  const type = rewardTypes[level % rewardTypes.length];

  return {
    id: `reward-${trackType}-${level}`,
    type,
    name: `${trackType === "premium" ? "Premium " : ""}Level ${level} ${type.replace("_", " ")}`,
    description: `Exclusive ${rarity} reward for reaching level ${level}`,
    data: generateRewardData(type, level),
    rarity,
  };
}

function generateRewardData(type: RewardType, level: number): RewardData {
  switch (type) {
    case "realm_structure":
      return {
        type: "realm_structure",
        structureId: `struct-season-${level}`,
        placement: level % 3 === 0 ? "sky" : level % 2 === 0 ? "floating" : "island",
      };
    case "companion_skin":
      return {
        type: "companion_skin",
        skinId: `skin-season-${level}`,
        companionType: "any",
      };
    case "atmosphere_effect":
      return {
        type: "atmosphere_effect",
        effectId: `atmo-season-${level}`,
        duration: level >= 50 ? undefined : 3600000, // Permanent at level 50+
      };
    case "constellation_pattern":
      return {
        type: "constellation_pattern",
        patternId: `pattern-season-${level}`,
        stars: Math.floor(level / 10) + 3,
      };
    case "profile_badge":
      return {
        type: "profile_badge",
        badgeId: `badge-season-${level}`,
        title: `Season Warrior ${level}`,
      };
    case "xp_boost":
      return {
        type: "xp_boost",
        multiplier: 1 + level * 0.01, // 1.01x at level 1, 2x at level 100
        durationMs: 3600000 * level, // 1 hour per level
      };
    case "bridge_decoration":
      return {
        type: "bridge_decoration",
        decorationId: `bridge-deco-${level}`,
      };
    case "island_theme":
      return {
        type: "island_theme",
        themeId: `island-theme-${level}`,
      };
  }
}

export function createDefaultSeason(): Season {
  const now = new Date();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() + 90); // 90-day season

  return {
    id: `season-${now.getFullYear()}-${Math.ceil((now.getMonth() + 1) / 3)}`,
    name: "Genesis Season",
    theme: "genesis",
    startDate: now.toISOString(),
    endDate: endDate.toISOString(),
    freeTrack: {
      id: "free-track",
      type: "free",
      levels: generateSeasonLevels("free"),
      totalXpRequired: 0, // Calculated from levels
    },
    premiumTrack: {
      id: "premium-track",
      type: "premium",
      levels: generateSeasonLevels("premium"),
      totalXpRequired: 0,
    },
    dailyChallenges: generateDailyChallenges(),
    weeklyChallenges: generateWeeklyChallenges(),
    seasonChallenges: generateSeasonChallenges(),
    accentColor: "#FFD700",
  };
}

function generateDailyChallenges(): Challenge[] {
  return [
    {
      id: "daily-1",
      type: "daily",
      title: "First Steps",
      description: "Complete any 3 transactions",
      requirement: { type: "moment_count", count: 3 },
      currentProgress: 0,
      targetProgress: 3,
      completed: false,
      xpReward: 100,
    },
    {
      id: "daily-2",
      type: "daily",
      title: "Marketplace Explorer",
      description: "Make a marketplace purchase",
      requirement: { type: "moment_count", momentTypes: ["marketplace_purchase"], count: 1 },
      currentProgress: 0,
      targetProgress: 1,
      completed: false,
      xpReward: 75,
    },
    {
      id: "daily-3",
      type: "daily",
      title: "Compute Runner",
      description: "Complete a compute job",
      requirement: { type: "moment_count", momentTypes: ["compute_job_completed"], count: 1 },
      currentProgress: 0,
      targetProgress: 1,
      completed: false,
      xpReward: 50,
    },
  ];
}

function generateWeeklyChallenges(): Challenge[] {
  return [
    {
      id: "weekly-1",
      type: "weekly",
      title: "Variety Show",
      description: "Complete 5 different types of transactions",
      requirement: { type: "variety", count: 5 },
      currentProgress: 0,
      targetProgress: 5,
      completed: false,
      xpReward: 500,
    },
    {
      id: "weekly-2",
      type: "weekly",
      title: "Work Week",
      description: "Complete 10 work orders",
      requirement: { type: "moment_count", momentTypes: ["work_order_completed"], count: 10 },
      currentProgress: 0,
      targetProgress: 10,
      completed: false,
      xpReward: 750,
    },
    {
      id: "weekly-3",
      type: "weekly",
      title: "Bridge Builder",
      description: "Interact with 3 team bridges",
      requirement: { type: "bridge_activity", bridgeCount: 3 },
      currentProgress: 0,
      targetProgress: 3,
      completed: false,
      xpReward: 400,
    },
  ];
}

function generateSeasonChallenges(): Challenge[] {
  return [
    {
      id: "season-1",
      type: "season",
      title: "Transaction Master",
      description: "Complete 500 total transactions",
      requirement: { type: "moment_count", count: 500 },
      currentProgress: 0,
      targetProgress: 500,
      completed: false,
      xpReward: 5000,
      bonusReward: {
        id: "season-reward-master",
        type: "realm_structure",
        name: "Transaction Monument",
        description: "A monument to your transactional prowess",
        data: { type: "realm_structure", structureId: "transaction-monument", placement: "island" },
        rarity: "legendary",
      },
    },
    {
      id: "season-2",
      type: "season",
      title: "Creator Economy",
      description: "Earn $1000 in creator sales",
      requirement: { type: "total_amount", momentTypes: ["first_creator_sale", "work_order_completed"], minAmountCents: 100000 },
      currentProgress: 0,
      targetProgress: 100000,
      completed: false,
      xpReward: 10000,
      bonusReward: {
        id: "season-reward-creator",
        type: "companion_skin",
        name: "Golden Creator Aura",
        description: "Your companions glow with creator energy",
        data: { type: "companion_skin", skinId: "golden-creator", companionType: "any" },
        rarity: "legendary",
      },
    },
    {
      id: "season-3",
      type: "season",
      title: "Streak Champion",
      description: "Maintain a 30-day activity streak",
      requirement: { type: "streak", streakDays: 30 },
      currentProgress: 0,
      targetProgress: 30,
      completed: false,
      xpReward: 3000,
    },
  ];
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface UseSeasonPassOptions {
  /** Enable season pass */
  enabled?: boolean;
  /** User's premium status */
  isPremium?: boolean;
  /** Callback when level up */
  onLevelUp?: (newLevel: number, rewards: SeasonReward[]) => void;
  /** Callback when challenge completed */
  onChallengeCompleted?: (challenge: Challenge) => void;
  /** Callback when reward claimed */
  onRewardClaimed?: (reward: SeasonReward) => void;
}

export function useSeasonPass(options: UseSeasonPassOptions = {}) {
  const {
    enabled = true,
    isPremium = false,
    onLevelUp,
    onChallengeCompleted,
    onRewardClaimed,
  } = options;

  const momentsContext = useMoneyMomentsSafe();
  const momentsState = momentsContext?.state ?? null;

  // State
  const [seasonState, setSeasonState] = useState<SeasonPassState>(() => {
    const season = createDefaultSeason();
    return {
      currentSeason: season,
      userProgress: {
        seasonId: season.id,
        isPremium,
        currentXp: 0,
        currentLevel: 0,
        claimedLevels: [],
        challengeProgress: new Map(),
        lastActivityAt: new Date().toISOString(),
        streakDays: 0,
      },
      unclaimedRewards: [],
      activeBoosts: [],
    };
  });

  const processedMomentsRef = useRef<Set<string>>(new Set());
  const lastActivityDateRef = useRef<string | null>(null);

  // Calculate current level from XP
  const currentLevel = useMemo(() => {
    if (!seasonState.currentSeason) return 0;

    const track = isPremium
      ? seasonState.currentSeason.premiumTrack
      : seasonState.currentSeason.freeTrack;

    for (let i = track.levels.length - 1; i >= 0; i--) {
      if (seasonState.userProgress.currentXp >= track.levels[i].cumulativeXp) {
        return track.levels[i].level;
      }
    }

    return 0;
  }, [seasonState.currentSeason, seasonState.userProgress.currentXp, isPremium]);

  // Get active XP multiplier
  const xpMultiplier = useMemo(() => {
    const now = Date.now();
    const activeBoosts = seasonState.activeBoosts.filter(
      (b) => new Date(b.expiresAt).getTime() > now
    );

    return activeBoosts.reduce((mult, boost) => mult * boost.multiplier, 1.0);
  }, [seasonState.activeBoosts]);

  /**
   * Award XP and check for level ups
   */
  const awardXp = useCallback(
    (baseXp: number, source: string) => {
      if (!enabled || !seasonState.currentSeason) return;

      const xp = Math.floor(baseXp * xpMultiplier);
      const previousLevel = currentLevel;

      setSeasonState((prev) => {
        const newXp = prev.userProgress.currentXp + xp;

        // Check for new unlocked levels
        const track = isPremium
          ? prev.currentSeason!.premiumTrack
          : prev.currentSeason!.freeTrack;

        const newUnclaimedRewards: SeasonReward[] = [];
        let newLevel = previousLevel;

        for (const level of track.levels) {
          if (
            newXp >= level.cumulativeXp &&
            !prev.userProgress.claimedLevels.includes(level.level)
          ) {
            newUnclaimedRewards.push(level.reward);
            newLevel = Math.max(newLevel, level.level);
          }
        }

        if (newLevel > previousLevel) {
          setTimeout(() => onLevelUp?.(newLevel, newUnclaimedRewards), 0);
        }

        return {
          ...prev,
          userProgress: {
            ...prev.userProgress,
            currentXp: newXp,
            currentLevel: newLevel,
            lastActivityAt: new Date().toISOString(),
          },
          unclaimedRewards: [...prev.unclaimedRewards, ...newUnclaimedRewards],
        };
      });
    },
    [enabled, seasonState.currentSeason, xpMultiplier, currentLevel, isPremium, onLevelUp]
  );

  /**
   * Update challenge progress
   */
  const updateChallengeProgress = useCallback(
    (moment: MoneyMoment) => {
      if (!enabled || !seasonState.currentSeason) return;

      setSeasonState((prev) => {
        if (!prev.currentSeason) return prev;

        const allChallenges = [
          ...prev.currentSeason.dailyChallenges,
          ...prev.currentSeason.weeklyChallenges,
          ...prev.currentSeason.seasonChallenges,
        ];

        let xpGained = 0;
        const updatedChallenges = allChallenges.map((challenge) => {
          if (challenge.completed) return challenge;

          let progress = challenge.currentProgress;

          // Check if moment contributes to this challenge
          switch (challenge.requirement.type) {
            case "moment_count":
              if (
                !challenge.requirement.momentTypes ||
                challenge.requirement.momentTypes.includes(moment.type)
              ) {
                progress += 1;
              }
              break;
            case "total_amount":
              if (
                !challenge.requirement.momentTypes ||
                challenge.requirement.momentTypes.includes(moment.type)
              ) {
                const amount = getMomentAmountForChallenge(moment);
                progress += amount;
              }
              break;
            // Other types would need different tracking
          }

          const completed = progress >= challenge.targetProgress;

          if (completed && !challenge.completed) {
            xpGained += challenge.xpReward;
            setTimeout(() => onChallengeCompleted?.({ ...challenge, completed: true }), 0);
          }

          return {
            ...challenge,
            currentProgress: Math.min(progress, challenge.targetProgress),
            completed,
            completedAt: completed ? new Date().toISOString() : undefined,
          };
        });

        // Award challenge XP
        if (xpGained > 0) {
          setTimeout(() => awardXp(xpGained, "challenge"), 0);
        }

        return {
          ...prev,
          currentSeason: {
            ...prev.currentSeason,
            dailyChallenges: updatedChallenges.filter((c) => c.type === "daily"),
            weeklyChallenges: updatedChallenges.filter((c) => c.type === "weekly"),
            seasonChallenges: updatedChallenges.filter((c) => c.type === "season"),
          },
        };
      });
    },
    [enabled, seasonState.currentSeason, awardXp, onChallengeCompleted]
  );

  // Watch for moments
  useEffect(() => {
    if (!enabled || !momentsState) return;
    if (momentsState.pendingMoments.length === 0) return;

    const latestMoment = momentsState.pendingMoments[0];
    const momentKey = `season-${latestMoment.type}-${Date.now()}`;

    if (processedMomentsRef.current.has(momentKey)) return;
    processedMomentsRef.current.add(momentKey);

    // Award base XP for moment
    const baseXp = MOMENT_XP_VALUES[latestMoment.type] || 10;
    awardXp(baseXp, latestMoment.type);

    // Update challenge progress
    updateChallengeProgress(latestMoment);

    // Update streak
    const today = new Date().toDateString();
    if (lastActivityDateRef.current !== today) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      setSeasonState((prev) => ({
        ...prev,
        userProgress: {
          ...prev.userProgress,
          streakDays:
            lastActivityDateRef.current === yesterday.toDateString()
              ? prev.userProgress.streakDays + 1
              : 1,
        },
      }));

      lastActivityDateRef.current = today;
    }

    // Cleanup
    if (processedMomentsRef.current.size > 100) {
      const keys = Array.from(processedMomentsRef.current);
      processedMomentsRef.current = new Set(keys.slice(-50));
    }
  }, [enabled, momentsState, awardXp, updateChallengeProgress]);

  // Clean up expired boosts
  useEffect(() => {
    const cleanupInterval = setInterval(() => {
      setSeasonState((prev) => ({
        ...prev,
        activeBoosts: prev.activeBoosts.filter(
          (b) => new Date(b.expiresAt).getTime() > Date.now()
        ),
      }));
    }, 60000);

    return () => clearInterval(cleanupInterval);
  }, []);

  /**
   * Claim a reward
   */
  const claimReward = useCallback(
    (rewardId: string) => {
      setSeasonState((prev) => {
        const reward = prev.unclaimedRewards.find((r) => r.id === rewardId);
        if (!reward) return prev;

        // Handle XP boost rewards
        if (reward.data.type === "xp_boost") {
          const boost: ActiveBoost = {
            type: "xp",
            multiplier: reward.data.multiplier,
            expiresAt: new Date(Date.now() + reward.data.durationMs).toISOString(),
            sourceRewardId: reward.id,
          };

          return {
            ...prev,
            unclaimedRewards: prev.unclaimedRewards.filter((r) => r.id !== rewardId),
            activeBoosts: [...prev.activeBoosts, boost],
          };
        }

        // Other rewards just get marked as claimed
        const levelNumber = parseInt(rewardId.split("-").pop() || "0");

        setTimeout(() => onRewardClaimed?.(reward), 0);

        return {
          ...prev,
          unclaimedRewards: prev.unclaimedRewards.filter((r) => r.id !== rewardId),
          userProgress: {
            ...prev.userProgress,
            claimedLevels: [...prev.userProgress.claimedLevels, levelNumber],
          },
        };
      });
    },
    [onRewardClaimed]
  );

  // Computed values
  const seasonProgress = useMemo(() => {
    if (!seasonState.currentSeason) return 0;

    const start = new Date(seasonState.currentSeason.startDate).getTime();
    const end = new Date(seasonState.currentSeason.endDate).getTime();
    const now = Date.now();

    return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  }, [seasonState.currentSeason]);

  const daysRemaining = useMemo(() => {
    if (!seasonState.currentSeason) return 0;

    const end = new Date(seasonState.currentSeason.endDate).getTime();
    const now = Date.now();

    return Math.max(0, Math.ceil((end - now) / (1000 * 60 * 60 * 24)));
  }, [seasonState.currentSeason]);

  return {
    /** Current season state */
    seasonState,
    /** Current season */
    currentSeason: seasonState.currentSeason,
    /** User's progress */
    userProgress: seasonState.userProgress,
    /** Current level */
    currentLevel,
    /** Current XP */
    currentXp: seasonState.userProgress.currentXp,
    /** XP to next level */
    xpToNextLevel: useMemo(() => {
      if (!seasonState.currentSeason) return 0;
      const track = isPremium
        ? seasonState.currentSeason.premiumTrack
        : seasonState.currentSeason.freeTrack;
      const nextLevel = track.levels[currentLevel];
      return nextLevel ? nextLevel.cumulativeXp - seasonState.userProgress.currentXp : 0;
    }, [seasonState, isPremium, currentLevel]),
    /** Active XP multiplier */
    xpMultiplier,
    /** Unclaimed rewards */
    unclaimedRewards: seasonState.unclaimedRewards,
    /** Active boosts */
    activeBoosts: seasonState.activeBoosts,
    /** Season progress percentage */
    seasonProgress,
    /** Days remaining in season */
    daysRemaining,
    /** Current streak */
    streakDays: seasonState.userProgress.streakDays,

    /** Claim a reward */
    claimReward,
    /** Get challenges by type */
    getChallenges: (type: "daily" | "weekly" | "season") => {
      if (!seasonState.currentSeason) return [];
      switch (type) {
        case "daily":
          return seasonState.currentSeason.dailyChallenges;
        case "weekly":
          return seasonState.currentSeason.weeklyChallenges;
        case "season":
          return seasonState.currentSeason.seasonChallenges;
      }
    },
    /** Check if level reward is claimable */
    isLevelClaimable: (level: number) => {
      return (
        currentLevel >= level &&
        !seasonState.userProgress.claimedLevels.includes(level)
      );
    },
  };
}

// =============================================================================
// HELPERS
// =============================================================================

function getMomentAmountForChallenge(moment: MoneyMoment): number {
  switch (moment.type) {
    case "marketplace_purchase":
      return moment.priceCents;
    case "first_creator_sale":
      return moment.revenueCents;
    case "work_order_completed":
      return moment.payoutCents;
    case "compute_job_completed":
      return moment.costCents;
    default:
      return 0;
  }
}

// =============================================================================
// UI COMPONENT HELPERS
// =============================================================================

/**
 * Get display info for a reward rarity
 */
export function getRarityInfo(rarity: SeasonReward["rarity"]): {
  color: string;
  glowColor: string;
  label: string;
} {
  const info: Record<SeasonReward["rarity"], { color: string; glowColor: string; label: string }> = {
    common: { color: "#9CA3AF", glowColor: "rgba(156, 163, 175, 0.3)", label: "Common" },
    uncommon: { color: "#10B981", glowColor: "rgba(16, 185, 129, 0.3)", label: "Uncommon" },
    rare: { color: "#3B82F6", glowColor: "rgba(59, 130, 246, 0.3)", label: "Rare" },
    epic: { color: "#8B5CF6", glowColor: "rgba(139, 92, 246, 0.3)", label: "Epic" },
    legendary: { color: "#F59E0B", glowColor: "rgba(245, 158, 11, 0.3)", label: "Legendary" },
  };

  return info[rarity];
}

/**
 * Format XP value for display
 */
export function formatXp(xp: number): string {
  if (xp >= 1000000) return `${(xp / 1000000).toFixed(1)}M`;
  if (xp >= 1000) return `${(xp / 1000).toFixed(1)}K`;
  return xp.toString();
}
