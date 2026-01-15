/**
 * Money Moments - Gamification through visual Realm effects
 *
 * Every monetization event triggers a memorable visual experience in the user's Realm.
 * This creates emotional anchors around positive interactions with the platform.
 */

import type { Vec3, Color, TimeOfDay, Structure, StructureType } from "../realm/types";

// =============================================================================
// MOMENT TYPES
// =============================================================================

/**
 * All monetization events that trigger realm effects
 */
export type MoneyMomentType =
  // Marketplace
  | "marketplace_purchase"       // EmergenceEffect for items
  | "first_creator_sale"         // Nexus activation
  | "item_installed"             // Structure placement

  // Work Orders
  | "work_order_completed"       // Monument spawn
  | "dispute_resolved"           // Atmosphere shift

  // Compute
  | "compute_job_started"        // Energy streams
  | "compute_job_completed"      // Particle burst

  // Subscription
  | "subscription_upgraded"      // New island unlock
  | "subscription_tier_changed"  // Atmosphere color shift

  // Team & Social
  | "team_invite_accepted"       // Bridge construction
  | "companion_purchased"        // Bonding ceremony
  | "verifier_installed"         // Beacon enhancement

  // Achievements
  | "achievement_unlocked"       // Sky event
  | "milestone_reached";         // Monument evolution

// =============================================================================
// MOMENT EVENT PAYLOADS
// =============================================================================

export interface MarketplacePurchaseMoment {
  type: "marketplace_purchase";
  itemId: string;
  itemName: string;
  itemType: string;
  priceCents: number;
  position?: Vec3;
  color?: Color;
}

export interface FirstCreatorSaleMoment {
  type: "first_creator_sale";
  itemId: string;
  itemName: string;
  buyerName: string;
  revenueCents: number;
}

export interface ItemInstalledMoment {
  type: "item_installed";
  itemId: string;
  structureId: string;
  structureType: StructureType;
  position: Vec3;
}

export interface WorkOrderCompletedMoment {
  type: "work_order_completed";
  orderId: string;
  title: string;
  payoutCents: number;
  position?: Vec3;
}

export interface DisputeResolvedMoment {
  type: "dispute_resolved";
  orderId: string;
  resolution: "favor_creator" | "favor_buyer" | "split";
  refundCents?: number;
}

export interface ComputeJobStartedMoment {
  type: "compute_job_started";
  jobId: string;
  jobType: string;
  estimatedMinutes: number;
}

export interface ComputeJobCompletedMoment {
  type: "compute_job_completed";
  jobId: string;
  jobType: string;
  durationMinutes: number;
  costCents: number;
}

export interface SubscriptionUpgradedMoment {
  type: "subscription_upgraded";
  previousTier: string;
  newTier: string;
  islandUnlockId?: string;
}

export interface SubscriptionTierChangedMoment {
  type: "subscription_tier_changed";
  tier: "solo" | "pro" | "studio" | "enterprise";
}

export interface TeamInviteAcceptedMoment {
  type: "team_invite_accepted";
  memberId: string;
  memberName: string;
  memberRealmId?: string;
}

export interface CompanionPurchasedMoment {
  type: "companion_purchased";
  companionId: string;
  companionName: string;
  companionType: string;
}

export interface VerifierInstalledMoment {
  type: "verifier_installed";
  verifierId: string;
  verifierName: string;
  beaconId?: string;
}

export interface AchievementUnlockedMoment {
  type: "achievement_unlocked";
  achievementId: string;
  achievementName: string;
  rarity: "common" | "rare" | "epic" | "legendary";
}

export interface MilestoneReachedMoment {
  type: "milestone_reached";
  milestoneId: string;
  milestoneName: string;
  value: number;
  monumentId?: string;
}

export type MoneyMoment =
  | MarketplacePurchaseMoment
  | FirstCreatorSaleMoment
  | ItemInstalledMoment
  | WorkOrderCompletedMoment
  | DisputeResolvedMoment
  | ComputeJobStartedMoment
  | ComputeJobCompletedMoment
  | SubscriptionUpgradedMoment
  | SubscriptionTierChangedMoment
  | TeamInviteAcceptedMoment
  | CompanionPurchasedMoment
  | VerifierInstalledMoment
  | AchievementUnlockedMoment
  | MilestoneReachedMoment;

// =============================================================================
// REALM EFFECT CONFIGS
// =============================================================================

export interface EmergenceEffectConfig {
  position: Vec3;
  color: Color;
  duration: number;
  scale: number;
  structureType?: StructureType;
}

export interface AtmosphereShiftConfig {
  timeOfDay?: TimeOfDay;
  primaryColor?: Color;
  auroraEnabled?: boolean;
  duration: number;
}

export interface EnergyStreamConfig {
  origin: Vec3;
  target: Vec3;
  color: Color;
  intensity: number;
  duration: number;
}

export interface IslandUnlockConfig {
  position: Vec3;
  style: "rocky" | "crystalline" | "organic" | "ancient";
  scale: number;
  seed: number;
}

export interface BridgeConstructionConfig {
  fromPosition: Vec3;
  toRealmId: string;
  toRealmName: string;
  style: "stone" | "energy" | "crystal";
}

export interface SkyEventConfig {
  type: "aurora" | "meteor_shower" | "nebula_bloom" | "constellation";
  intensity: number;
  duration: number;
  color?: Color;
}

export interface BeaconEnhancementConfig {
  beaconId: string;
  glowIntensity: number;
  pulseEnabled: boolean;
  newColor?: Color;
}

export type RealmEffectConfig =
  | { type: "emergence"; config: EmergenceEffectConfig }
  | { type: "atmosphere_shift"; config: AtmosphereShiftConfig }
  | { type: "energy_stream"; config: EnergyStreamConfig }
  | { type: "island_unlock"; config: IslandUnlockConfig }
  | { type: "bridge_construction"; config: BridgeConstructionConfig }
  | { type: "sky_event"; config: SkyEventConfig }
  | { type: "beacon_enhancement"; config: BeaconEnhancementConfig };

// =============================================================================
// TIER ATMOSPHERE PRESETS
// =============================================================================

export interface TierAtmospherePreset {
  tier: "solo" | "pro" | "studio" | "enterprise";
  timeOfDay: TimeOfDay;
  primaryColor: Color;
  auroraEnabled: boolean;
  nebulaVisible: boolean;
  particleIntensity: number;
  ambientIntensity: number;
  skyColors: [Color, Color, Color];
}

export const TIER_ATMOSPHERE_PRESETS: Record<string, TierAtmospherePreset> = {
  solo: {
    tier: "solo",
    timeOfDay: "day",
    primaryColor: { h: 210, s: 0.6, l: 0.5 },
    auroraEnabled: false,
    nebulaVisible: false,
    particleIntensity: 0.3,
    ambientIntensity: 0.6,
    skyColors: [
      { h: 210, s: 0.4, l: 0.7 },
      { h: 200, s: 0.5, l: 0.5 },
      { h: 30, s: 0.6, l: 0.6 },
    ],
  },
  pro: {
    tier: "pro",
    timeOfDay: "dusk",
    primaryColor: { h: 280, s: 0.7, l: 0.5 },
    auroraEnabled: true,
    nebulaVisible: false,
    particleIntensity: 0.5,
    ambientIntensity: 0.5,
    skyColors: [
      { h: 270, s: 0.4, l: 0.3 },
      { h: 300, s: 0.5, l: 0.4 },
      { h: 30, s: 0.7, l: 0.5 },
    ],
  },
  studio: {
    tier: "studio",
    timeOfDay: "ethereal",
    primaryColor: { h: 45, s: 0.8, l: 0.5 },
    auroraEnabled: true,
    nebulaVisible: true,
    particleIntensity: 0.7,
    ambientIntensity: 0.4,
    skyColors: [
      { h: 260, s: 0.3, l: 0.1 },
      { h: 280, s: 0.4, l: 0.2 },
      { h: 45, s: 0.6, l: 0.3 },
    ],
  },
  enterprise: {
    tier: "enterprise",
    timeOfDay: "ethereal",
    primaryColor: { h: 160, s: 0.9, l: 0.5 },
    auroraEnabled: true,
    nebulaVisible: true,
    particleIntensity: 1.0,
    ambientIntensity: 0.35,
    skyColors: [
      { h: 180, s: 0.2, l: 0.05 },
      { h: 200, s: 0.3, l: 0.15 },
      { h: 160, s: 0.5, l: 0.25 },
    ],
  },
};

// =============================================================================
// STATE
// =============================================================================

export interface MoneyMomentsState {
  /** Pending moments to process */
  pendingMoments: MoneyMoment[];
  /** Currently playing effects */
  activeEffects: RealmEffectConfig[];
  /** Current subscription tier */
  currentTier: "solo" | "pro" | "studio" | "enterprise";
  /** First sale flag */
  hasFirstSale: boolean;
  /** Stats for achievements */
  stats: {
    totalPurchases: number;
    totalSales: number;
    totalWorkOrdersCompleted: number;
    totalComputeJobs: number;
    totalTeamInvites: number;
  };
}

// =============================================================================
// ACTIONS
// =============================================================================

export type MoneyMomentsAction =
  | { type: "QUEUE_MOMENT"; moment: MoneyMoment }
  | { type: "DEQUEUE_MOMENT" }
  | { type: "ADD_EFFECT"; effect: RealmEffectConfig }
  | { type: "REMOVE_EFFECT"; index: number }
  | { type: "CLEAR_EFFECTS" }
  | { type: "SET_TIER"; tier: "solo" | "pro" | "studio" | "enterprise" }
  | { type: "SET_FIRST_SALE"; hasSale: boolean }
  | { type: "INCREMENT_STAT"; stat: keyof MoneyMomentsState["stats"] }
  | { type: "SET_STATS"; stats: Partial<MoneyMomentsState["stats"]> }
  // New: Anticipation
  | { type: "ADD_ANTICIPATION"; anticipation: AnticipationState }
  | { type: "UPDATE_ANTICIPATION"; id: string; progress: number }
  | { type: "REMOVE_ANTICIPATION"; id: string }
  // New: Constellation
  | { type: "ADD_STAR"; star: ConstellationStar }
  | { type: "CREATE_CONSTELLATION"; constellation: Constellation }
  | { type: "UPDATE_CONSTELLATION"; id: string; changes: Partial<Constellation> }
  // New: Combos
  | { type: "TRIGGER_COMBO"; combo: ActiveCombo }
  | { type: "CLEAR_COMBO" }
  // New: Bonus
  | { type: "TRIGGER_BONUS"; bonus: BonusEffect };

// =============================================================================
// ANTICIPATION SYSTEM (Domain 1.1)
// =============================================================================

/**
 * Anticipation creates tension and excitement during progress toward moments
 */
export interface AnticipationState {
  id: string;
  /** What type of moment we're anticipating */
  targetMomentType: MoneyMomentType;
  /** Reference to source (job ID, milestone ID, etc.) */
  sourceId: string;
  /** Current progress 0-1 */
  progress: number;
  /** When anticipation started */
  startedAt: string;
  /** Estimated completion time */
  estimatedCompletionAt?: string;
  /** Position in realm for effects */
  position: Vec3;
  /** Color theme for effects */
  color: Color;
}

export interface AnticipationConfig {
  /** Enable anticipation effects */
  enabled: boolean;
  /** Minimum progress % to start effects (default: 0.25) */
  startThreshold: number;
  /** Pulse intensity multiplier (0-2, default: 1) */
  intensity: number;
  /** Enable companion awareness reactions */
  companionAwareness: boolean;
  /** Enable ambient lighting shifts */
  ambientShift: boolean;
}

/** Progress stages for anticipation visualization */
export type AnticipationStage =
  | "dormant"     // 0-25%: No visible effect
  | "seed"        // 25-50%: Faint particle wisps
  | "sprout"      // 50-75%: Ghost structure outline
  | "growth"      // 75-90%: Rhythmic pulse
  | "bloom"       // 90-99%: Intense color, companion awareness
  | "crescendo";  // 99-100%: Maximum anticipation before trigger

export function getAnticipationStage(progress: number): AnticipationStage {
  if (progress < 0.25) return "dormant";
  if (progress < 0.50) return "seed";
  if (progress < 0.75) return "sprout";
  if (progress < 0.90) return "growth";
  if (progress < 0.99) return "bloom";
  return "crescendo";
}

// =============================================================================
// CONSTELLATION SYSTEM (Domain 3.1)
// =============================================================================

/**
 * Each Money Moment creates a star in the Realm sky
 */
export interface ConstellationStar {
  id: string;
  /** Source moment that created this star */
  momentId: string;
  momentType: MoneyMomentType;
  momentTimestamp: string;
  /** Financial value (affects brightness) */
  amountCents: number;
  /** Position in sky dome (spherical coordinates mapped to Vec3) */
  position: Vec3;
  /** Brightness 0-1, based on amount */
  brightness: number;
  /** Color based on moment type */
  color: Color;
  /** Size multiplier 0.5-2 */
  size: number;
  /** Twinkle animation speed */
  twinkleSpeed: number;
  /** User-assigned label */
  label?: string;
  /** If part of a constellation */
  constellationId?: string;
}

/**
 * User-defined or auto-generated star groupings
 */
export interface Constellation {
  id: string;
  name: string;
  /** Stars in this constellation */
  starIds: string[];
  /** Lines connecting stars [fromId, toId] */
  lines: [string, string][];
  /** When created */
  createdAt: string;
  /** Was this auto-generated or user-created */
  isAutoGenerated: boolean;
  /** AI-generated or user-written story */
  lore?: string;
  /** Time period label */
  era?: string;
}

export interface ConstellationState {
  /** All stars in the sky */
  stars: ConstellationStar[];
  /** Named constellations */
  constellations: Constellation[];
  /** Configuration */
  config: ConstellationConfig;
}

export interface ConstellationConfig {
  /** How to position stars */
  positionAlgorithm: "chronological_spiral" | "categorical_clusters" | "random_dome";
  /** Spiral configuration */
  spiralConfig: {
    startAngle: number;
    angleIncrementPerDay: number;
    radiusGrowthRate: number;
    elevationRange: [number, number];
  };
  /** Brightness mapping */
  brightnessScale: {
    minAmountCents: number;
    maxAmountCents: number;
    curve: "linear" | "logarithmic";
  };
  /** Color by moment type */
  colorByMomentType: Record<MoneyMomentType, Color>;
  /** Performance limit */
  maxStarsVisible: number;
}

/** Default colors for each moment type */
export const MOMENT_TYPE_COLORS: Record<MoneyMomentType, Color> = {
  marketplace_purchase: { h: 45, s: 0.9, l: 0.6 },      // Gold
  first_creator_sale: { h: 300, s: 0.8, l: 0.6 },       // Magenta
  item_installed: { h: 120, s: 0.7, l: 0.5 },           // Green
  work_order_completed: { h: 210, s: 0.8, l: 0.5 },     // Blue
  dispute_resolved: { h: 0, s: 0.6, l: 0.5 },           // Red
  compute_job_started: { h: 180, s: 0.7, l: 0.5 },      // Cyan
  compute_job_completed: { h: 160, s: 0.8, l: 0.5 },    // Teal
  subscription_upgraded: { h: 270, s: 0.9, l: 0.6 },    // Purple
  subscription_tier_changed: { h: 280, s: 0.7, l: 0.5 },// Violet
  team_invite_accepted: { h: 30, s: 0.8, l: 0.5 },      // Orange
  companion_purchased: { h: 330, s: 0.7, l: 0.6 },      // Pink
  verifier_installed: { h: 60, s: 0.8, l: 0.5 },        // Yellow
  achievement_unlocked: { h: 50, s: 1.0, l: 0.5 },      // Bright Gold
  milestone_reached: { h: 200, s: 0.9, l: 0.6 },        // Sky Blue
};

// =============================================================================
// COMPANION REACTIONS (Domain 4.1)
// =============================================================================

/**
 * How companions react to financial events
 */
export type CompanionFinancialArchetype =
  | "cautious"      // Warns about spending, celebrates savings
  | "optimistic"    // Always positive, focuses on growth
  | "analytical"    // Data-driven observations
  | "celebratory"   // Maximum enthusiasm for all moments
  | "mentor"        // Teaching moments, milestones
  | "guardian";     // Protective, alerts on anomalies

export type CompanionReactionAnimation =
  | "idle"
  | "happy_bounce"
  | "excited_spin"
  | "concerned_look"
  | "thinking_pose"
  | "celebration_dance"
  | "pointing"
  | "watching_intently"
  | "alert";

export interface CompanionReaction {
  /** Animation to play */
  animation: CompanionReactionAnimation;
  /** Duration in ms */
  duration: number;
  /** Optional speech bubble */
  speech?: {
    text: string;
    style: "thought" | "speech" | "exclamation";
    displayDuration: number;
  };
  /** Movement toward something */
  movement?: {
    type: "approach" | "jump" | "point_at";
    targetPosition?: Vec3;
  };
  /** Particle effect on companion */
  particleEffect?: "sparkle" | "hearts" | "coins" | "stars";
}

export interface CompanionReactionTrigger {
  /** Moment types that trigger this */
  momentTypes: MoneyMomentType[];
  /** Minimum amount to trigger (optional) */
  minAmountCents?: number;
  /** Reaction to play */
  reaction: CompanionReaction;
  /** Cooldown between triggers */
  cooldownMs: number;
}

/** Default reactions by archetype */
export const ARCHETYPE_REACTIONS: Record<CompanionFinancialArchetype, CompanionReactionTrigger[]> = {
  cautious: [
    {
      momentTypes: ["marketplace_purchase"],
      reaction: {
        animation: "thinking_pose",
        duration: 2000,
        speech: { text: "Hmm, let's track this expense...", style: "thought", displayDuration: 3000 },
      },
      cooldownMs: 30000,
    },
    {
      momentTypes: ["work_order_completed"],
      reaction: {
        animation: "happy_bounce",
        duration: 1500,
        speech: { text: "Nice! Income secured.", style: "speech", displayDuration: 2500 },
        particleEffect: "coins",
      },
      cooldownMs: 10000,
    },
  ],
  optimistic: [
    {
      momentTypes: ["marketplace_purchase", "work_order_completed", "compute_job_completed"],
      reaction: {
        animation: "celebration_dance",
        duration: 2500,
        speech: { text: "Amazing progress!", style: "exclamation", displayDuration: 2000 },
        particleEffect: "sparkle",
      },
      cooldownMs: 5000,
    },
  ],
  analytical: [
    {
      momentTypes: ["work_order_completed"],
      reaction: {
        animation: "thinking_pose",
        duration: 2000,
        speech: { text: "Revenue +${amount}. Running total updated.", style: "speech", displayDuration: 3000 },
      },
      cooldownMs: 15000,
    },
    {
      momentTypes: ["compute_job_completed"],
      reaction: {
        animation: "pointing",
        duration: 1500,
        speech: { text: "Job efficiency: ${efficiency}%", style: "thought", displayDuration: 2500 },
      },
      cooldownMs: 20000,
    },
  ],
  celebratory: [
    {
      momentTypes: ["marketplace_purchase", "work_order_completed", "first_creator_sale", "achievement_unlocked"],
      reaction: {
        animation: "excited_spin",
        duration: 3000,
        speech: { text: "WOOHOO!", style: "exclamation", displayDuration: 1500 },
        particleEffect: "stars",
        movement: { type: "jump" },
      },
      cooldownMs: 3000,
    },
  ],
  mentor: [
    {
      momentTypes: ["first_creator_sale"],
      reaction: {
        animation: "happy_bounce",
        duration: 2500,
        speech: { text: "Your first sale! This is just the beginning.", style: "speech", displayDuration: 4000 },
        particleEffect: "sparkle",
      },
      cooldownMs: 0, // Always trigger for first sale
    },
    {
      momentTypes: ["milestone_reached"],
      reaction: {
        animation: "celebration_dance",
        duration: 3000,
        speech: { text: "Milestone achieved! You've come so far.", style: "speech", displayDuration: 3500 },
        particleEffect: "stars",
      },
      cooldownMs: 5000,
    },
  ],
  guardian: [
    {
      momentTypes: ["dispute_resolved"],
      reaction: {
        animation: "alert",
        duration: 2000,
        speech: { text: "Dispute resolved. Watching for patterns...", style: "thought", displayDuration: 3000 },
      },
      cooldownMs: 10000,
    },
    {
      momentTypes: ["subscription_upgraded"],
      reaction: {
        animation: "watching_intently",
        duration: 2000,
        speech: { text: "New tier unlocked. I'll help you make the most of it.", style: "speech", displayDuration: 3500 },
      },
      cooldownMs: 0,
    },
  ],
};

// =============================================================================
// COMBO SYSTEM (Domain 1.3)
// =============================================================================

export interface ComboDefinition {
  id: string;
  name: string;
  displayName: string;
  /** Requirements to trigger */
  requirements: ComboRequirement[];
  /** Time window in ms */
  timeWindowMs: number;
  /** Reward for triggering */
  reward: ComboReward;
}

export interface ComboRequirement {
  /** Moment type (* for any) */
  momentType: MoneyMomentType | "*";
  /** How many of this type needed */
  count: number;
  /** Must be in order or any order */
  order?: "any" | "sequential";
}

export interface ComboReward {
  /** Effect scale multiplier */
  effectScale: number;
  /** Bonus XP for season pass */
  bonusXP?: number;
  /** Special effect to trigger */
  specialEffect?: string;
  /** Achievement to unlock */
  achievement?: string;
}

export interface ActiveCombo {
  definition: ComboDefinition;
  triggeredAt: string;
  contributingMoments: string[]; // moment IDs
}

export interface ComboState {
  /** Recent moments for combo detection */
  recentMoments: Array<{ moment: MoneyMoment; timestamp: string; id: string }>;
  /** Currently active combo (for display) */
  activeCombo: ActiveCombo | null;
  /** Combo history */
  comboHistory: ActiveCombo[];
  /** Current streak count */
  streakCount: number;
}

/** Predefined combo definitions */
export const COMBO_DEFINITIONS: ComboDefinition[] = [
  {
    id: "swift_deploy",
    name: "swift_deploy",
    displayName: "Swift Deploy",
    requirements: [
      { momentType: "marketplace_purchase", count: 1 },
      { momentType: "item_installed", count: 1, order: "sequential" },
    ],
    timeWindowMs: 60000,
    reward: { effectScale: 1.5, bonusXP: 50 },
  },
  {
    id: "flow_state",
    name: "flow_state",
    displayName: "Flow State",
    requirements: [
      { momentType: "compute_job_started", count: 1 },
      { momentType: "compute_job_completed", count: 1 },
      { momentType: "work_order_completed", count: 1 },
    ],
    timeWindowMs: 300000,
    reward: { effectScale: 2.0, specialEffect: "sky_event_aurora", bonusXP: 100 },
  },
  {
    id: "creator_momentum",
    name: "creator_momentum",
    displayName: "Creator Momentum",
    requirements: [{ momentType: "work_order_completed", count: 3, order: "any" }],
    timeWindowMs: 86400000,
    reward: { effectScale: 2.5, achievement: "momentum_master", bonusXP: 200 },
  },
  {
    id: "shopping_spree",
    name: "shopping_spree",
    displayName: "Shopping Spree",
    requirements: [{ momentType: "marketplace_purchase", count: 3, order: "any" }],
    timeWindowMs: 300000,
    reward: { effectScale: 2.0, bonusXP: 75, specialEffect: "golden_rain" },
  },
  {
    id: "frenzy_mode",
    name: "frenzy_mode",
    displayName: "FRENZY MODE",
    requirements: [{ momentType: "*", count: 5, order: "any" }],
    timeWindowMs: 300000,
    reward: { effectScale: 3.0, specialEffect: "frenzy_state", bonusXP: 500 },
  },
];

// =============================================================================
// BONUS EFFECTS (Domain 1.2)
// =============================================================================

export type BonusEffectType =
  | "golden_hour"       // Realm turns gold for 30s
  | "meteor_blessing"   // Meteor shower
  | "companion_dance"   // All companions celebrate
  | "echo_chamber"      // Effect replays 3x
  | "realm_bloom"       // All structures pulse
  | "double_star"       // Constellation gets 2 stars
  | "rare_formation"    // Unique constellation pattern
  | "time_dilation";    // Slow-motion celebration

export interface BonusEffect {
  type: BonusEffectType;
  triggeredAt: string;
  sourceMomentId: string;
  duration: number;
}

export interface BonusConfig {
  /** Base chance for bonus (0-1, default 0.15) */
  baseChance: number;
  /** Streak bonus per consecutive moment */
  streakBonusPerMoment: number;
  /** Max bonus from streak */
  maxStreakBonus: number;
  /** Tier multipliers */
  tierMultipliers: Record<string, number>;
}

export const DEFAULT_BONUS_CONFIG: BonusConfig = {
  baseChance: 0.15,
  streakBonusPerMoment: 0.02,
  maxStreakBonus: 0.10,
  tierMultipliers: {
    solo: 1.0,
    pro: 1.2,
    studio: 1.4,
    enterprise: 1.6,
  },
};

// =============================================================================
// EXTENDED STATE
// =============================================================================

export interface MoneyMomentsExtendedState extends MoneyMomentsState {
  /** Anticipation for upcoming moments */
  anticipations: AnticipationState[];
  /** Constellation sky state */
  constellation: ConstellationState;
  /** Combo tracking */
  combo: ComboState;
  /** Active bonus effect */
  activeBonus: BonusEffect | null;
  /** Bonus history */
  bonusHistory: BonusEffect[];
}
