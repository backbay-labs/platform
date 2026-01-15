/**
 * Money Moments - Gamification through Realm visual effects
 *
 * Every monetization event creates a memorable visual experience:
 * - Marketplace purchases trigger EmergenceEffects
 * - Work order completions spawn Monuments
 * - Subscription upgrades unlock new islands
 * - Compute jobs show energy streams
 * - Team invites build bridges between Realms
 *
 * Extensions (v2):
 * - Anticipation Pulse: Build tension during progress
 * - Constellation Stars: Financial history as sky map
 * - Companion Reactions: AI companions react to moments
 * - Combo System: Reward rapid sequential moments
 * - Bonus Effects: Random amplification of celebrations
 */

// Context & Provider
export { MoneyMomentsProvider, useMoneyMoments, useMoneyMomentsSafe } from "./MoneyMomentsContext";

// 3D Components - Core
export { MoneyMomentsLayer } from "./MoneyMomentsLayer";

// 3D Components - Extensions
export { AnticipationLayer } from "./AnticipationLayer";
export {
  ConstellationLayer,
  createStarFromMoment,
  calculateStarPosition,
  calculateBrightness,
  DEFAULT_CONSTELLATION_CONFIG,
} from "./ConstellationLayer";
export {
  FinancialStrataLayer,
  useFinancialStrata,
  generateStratum,
} from "./FinancialStrataLayer";
export type {
  FinancialStratum,
  StratumTexture,
  StratumFossil,
  StrataState,
} from "./FinancialStrataLayer";
export {
  RealmBridgeLayer,
  useRealmBridges,
  createBridgeFromInvite,
} from "./RealmBridgeSystem";
export type {
  RealmBridge,
  BridgeLevel,
  BridgeStyle,
  BridgeGift,
  GiftType,
  BridgeState,
  BridgeEffect,
} from "./RealmBridgeSystem";

// Integration Hooks - Core
export { useMoneyMomentsIntegration, useMoneyMomentsTrigger } from "./useMoneyMomentsIntegration";
export { useRealmIntegration } from "./useRealmIntegration";
export { useMarketplaceIntegration } from "./useMarketplaceIntegration";
export { useWorkOrderIntegration } from "./useWorkOrderIntegration";
export { useComputeIntegration } from "./useComputeIntegration";
export { useStudioIntegration } from "./useStudioIntegration";

// Integration Hooks - Extensions
export { useCompanionReactions, getActiveReactionForCompanion } from "./useCompanionReactions";
export { useComboSystem, getComboDisplayInfo } from "./useComboSystem";
export { useBonusEffects, getBonusDisplayInfo } from "./useBonusEffects";
export {
  useAutoSnapshot,
  CaptureFlashOverlay,
  groupSnapshotsByDate,
  generateTimelapse,
  DEFAULT_SNAPSHOT_CONFIG,
} from "./useAutoSnapshot";
export type {
  RealmSnapshot,
  SnapshotState,
  SnapshotConfig,
  CaptureFlashState,
} from "./useAutoSnapshot";
export {
  useSeasonPass,
  createDefaultSeason,
  getRarityInfo,
  formatXp,
} from "./SeasonPassSystem";
export type {
  Season,
  SeasonTheme,
  SeasonTrack,
  SeasonLevel,
  SeasonReward,
  RewardType,
  Challenge,
  ChallengeType,
  SeasonPassState,
  UserSeasonProgress,
  ActiveBoost,
} from "./SeasonPassSystem";
export {
  useRealmTourism,
  getReactionInfo,
  getCategoryInfo,
  formatVisitDuration,
} from "./RealmTourismSystem";
export type {
  PublicRealm,
  RealmStats,
  RealmCategory,
  RealmVisit,
  VisitorReaction,
  ReactionType,
  TourRequest,
  SpectatorState,
  TourismState,
  RealmVisibilitySettings,
} from "./RealmTourismSystem";
export {
  useNarrativeEngine,
  generateChapter,
  getThemeColor,
  getSegmentAnimationCSS,
  estimateReadingTime,
} from "./NarrativeEngine";
export type {
  NarrativeChapter,
  ChapterType,
  NarrativeSegment,
  SegmentType,
  SegmentLayout,
  SegmentAnimation,
  SegmentData,
  NarrativeHighlight,
  HighlightType,
  ChapterStats,
  NarrativeTheme,
  NarrativeState,
} from "./NarrativeEngine";

// Types - Core
export type {
  MoneyMomentType,
  MoneyMoment,
  MarketplacePurchaseMoment,
  FirstCreatorSaleMoment,
  ItemInstalledMoment,
  WorkOrderCompletedMoment,
  DisputeResolvedMoment,
  ComputeJobStartedMoment,
  ComputeJobCompletedMoment,
  SubscriptionUpgradedMoment,
  SubscriptionTierChangedMoment,
  TeamInviteAcceptedMoment,
  CompanionPurchasedMoment,
  VerifierInstalledMoment,
  AchievementUnlockedMoment,
  MilestoneReachedMoment,
  RealmEffectConfig,
  EmergenceEffectConfig,
  AtmosphereShiftConfig,
  EnergyStreamConfig,
  IslandUnlockConfig,
  BridgeConstructionConfig,
  SkyEventConfig,
  BeaconEnhancementConfig,
  TierAtmospherePreset,
  MoneyMomentsState,
  MoneyMomentsAction,
} from "./types";

// Types - Extensions
export type {
  // Anticipation
  AnticipationState,
  AnticipationConfig,
  AnticipationStage,
  // Constellation
  ConstellationStar,
  Constellation,
  ConstellationState,
  ConstellationConfig,
  // Companion Reactions
  CompanionFinancialArchetype,
  CompanionReactionAnimation,
  CompanionReaction,
  CompanionReactionTrigger,
  // Combos
  ComboDefinition,
  ComboRequirement,
  ComboReward,
  ActiveCombo,
  ComboState,
  // Bonus Effects
  BonusEffectType,
  BonusEffect,
  BonusConfig,
  // Extended State
  MoneyMomentsExtendedState,
} from "./types";

// Constants
export {
  TIER_ATMOSPHERE_PRESETS,
  MOMENT_TYPE_COLORS,
  ARCHETYPE_REACTIONS,
  COMBO_DEFINITIONS,
  DEFAULT_BONUS_CONFIG,
  getAnticipationStage,
} from "./types";
