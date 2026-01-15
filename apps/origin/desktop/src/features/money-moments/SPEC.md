# Money Moments Extensions Specification

## Executive Summary

This specification defines extensions to the Money Moments gamification system that transform financial events into an immersive, living Realm experience. The system creates emotional resonance through anticipation, celebration, history visualization, social connection, and AI-driven personalization.

---

## Table of Contents

1. [Domain 1: Dopamine Amplification](#domain-1-dopamine-amplification)
2. [Domain 2: Social/Multiplayer Features](#domain-2-socialmultiplayer-features)
3. [Domain 3: Money Archaeology](#domain-3-money-archaeology)
4. [Domain 4: AI/Agent Personalization](#domain-4-aiagent-personalization)
5. [Domain 5: Game UI Patterns](#domain-5-game-ui-patterns)
6. [Implementation Tiers](#implementation-tiers)
7. [Data Models](#data-models)
8. [API Contracts](#api-contracts)

---

## Domain 1: Dopamine Amplification

### 1.1 Anticipation Pulse System

**Purpose:** Build tension and excitement during progress toward Money Moments.

**Behavior:**
- Active compute jobs, pending milestones, and near-complete work orders emit visual pulses
- Pulse frequency increases as completion approaches
- Realm ambient lighting subtly shifts to match anticipation level

**Progress Stages:**
```
0-25%   → Seed stage: Faint particle wisps at structure location
25-50%  → Sprout stage: Ghost outline of reward structure appears
50-75%  → Growth stage: Rhythmic pulse begins (1Hz → 2Hz)
75-90%  → Bloom stage: Color intensifies, companion awareness
90-99%  → Crescendo: Fast pulse, all companions look toward location
100%    → EMERGENCE: Full celebration effect
```

**Configuration:**
```typescript
interface AnticipationConfig {
  /** Enable anticipation effects */
  enabled: boolean;
  /** Minimum progress % to start effects (default: 25) */
  startThreshold: number;
  /** Pulse intensity multiplier (0-2, default: 1) */
  intensity: number;
  /** Enable companion awareness reactions */
  companionAwareness: boolean;
  /** Enable ambient lighting shifts */
  ambientShift: boolean;
}
```

**Visual Effects:**
- `AnticipationWisp`: Particle system with progress-scaled opacity
- `GhostStructure`: Translucent mesh that solidifies with progress
- `PulseRing`: Expanding ring effect with frequency tied to progress
- `AmbientPulse`: Global post-processing intensity shift

---

### 1.2 Stochastic Bonus Effects

**Purpose:** Create surprise and delight through random amplification of celebrations.

**Behavior:**
- ~15% of Money Moments trigger bonus effects
- Bonus probability increases with streak length
- Distinct audio/visual cue signals bonus activation

**Bonus Effect Types:**
```typescript
type BonusEffectType =
  | "golden_hour"       // Realm turns gold for 30s
  | "meteor_blessing"   // Meteor shower regardless of trigger
  | "companion_dance"   // All companions celebrate
  | "echo_chamber"      // Effect replays 3x diminishing
  | "realm_bloom"       // All structures pulse in unison
  | "double_star"       // Constellation gets 2 stars instead of 1
  | "rare_formation"    // Unique constellation pattern forms
  | "time_dilation"     // Slow-motion celebration (3s)
```

**Probability Calculation:**
```typescript
function calculateBonusChance(
  baseChance: number,      // 0.15 default
  streakLength: number,    // consecutive moments
  momentValue: number,     // cents
  tierMultiplier: number   // subscription tier bonus
): number {
  const streakBonus = Math.min(streakLength * 0.02, 0.10);
  const valueBonus = Math.min(momentValue / 100000, 0.05);
  return Math.min(baseChance + streakBonus + valueBonus, 0.40) * tierMultiplier;
}
```

**Audio Design:**
- Standard moment: Normal celebration sound
- Bonus trigger: "Jackpot" chime layered on top
- Each bonus type has unique audio signature

---

### 1.3 Combo System

**Purpose:** Reward rapid sequential moments with escalating effects.

**Combo Definitions:**
```typescript
interface ComboDefinition {
  id: string;
  name: string;
  displayName: string;
  requirements: ComboRequirement[];
  timeWindow: number; // ms
  reward: ComboReward;
}

interface ComboRequirement {
  momentType: MomentType;
  count: number;
  order?: "any" | "sequential";
}

interface ComboReward {
  effectScale: number;      // multiplier on base effect
  bonusXP?: number;         // season XP bonus
  specialEffect?: string;   // unique effect ID
  achievement?: string;     // unlock achievement
}
```

**Predefined Combos:**
```typescript
const COMBO_DEFINITIONS: ComboDefinition[] = [
  {
    id: "swift_deploy",
    name: "Swift Deploy",
    displayName: "Swift Deploy",
    requirements: [
      { momentType: "marketplace_purchase", count: 1 },
      { momentType: "item_installed", count: 1, order: "sequential" }
    ],
    timeWindow: 60000, // 60s
    reward: { effectScale: 1.5, bonusXP: 50 }
  },
  {
    id: "flow_state",
    name: "Flow State",
    displayName: "Flow State",
    requirements: [
      { momentType: "compute_job_started", count: 1 },
      { momentType: "compute_job_completed", count: 1 },
      { momentType: "marketplace_purchase", count: 1 }
    ],
    timeWindow: 300000, // 5min
    reward: { effectScale: 2.0, specialEffect: "sky_event_aurora", bonusXP: 100 }
  },
  {
    id: "creator_momentum",
    name: "Creator Momentum",
    displayName: "Creator Momentum",
    requirements: [
      { momentType: "work_order_completed", count: 3 }
    ],
    timeWindow: 86400000, // 24h
    reward: { effectScale: 2.5, achievement: "momentum_master", bonusXP: 200 }
  },
  {
    id: "frenzy_mode",
    name: "Frenzy Mode",
    displayName: "FRENZY MODE",
    requirements: [
      { momentType: "*", count: 5 } // any 5 moments
    ],
    timeWindow: 300000, // 5min
    reward: {
      effectScale: 3.0,
      specialEffect: "frenzy_state", // 2min heightened realm
      bonusXP: 500
    }
  }
];
```

**UI Elements:**
- Combo counter: Bottom-right, subtle pill showing current streak
- Combo announcement: Center screen, 2s fade, combo name + multiplier
- Combo history: HUD panel showing recent combos

---

## Domain 2: Social/Multiplayer Features

### 2.1 Realm Bridges

**Purpose:** Visualize and strengthen team/social connections through physical bridges.

**Data Model:**
```typescript
interface RealmBridge {
  id: string;

  // Connection
  fromRealmId: string;
  toRealmId: string;
  toRealmName: string;
  toUserDisplayName: string;

  // Visual
  style: BridgeStyle;
  health: number;           // 0-1, visual decay
  trafficCount: number;     // visits this period

  // State
  createdAt: string;
  lastInteractionAt: string;
  status: "active" | "dormant" | "broken";

  // Shared visibility
  sharedMomentTypes: MomentType[];  // what moments are visible

  // Optional monetization (enterprise)
  toll?: BridgeToll;
}

type BridgeStyle = "stone" | "energy" | "crystal" | "living_vine" | "rainbow";

interface BridgeToll {
  enabled: boolean;
  direction: "bidirectional" | "inbound_only";
  feeCents: number;
  beneficiary: "owner" | "split";
  freePassList: string[];  // user IDs exempt from toll
}
```

**Bridge Health Mechanics:**
```typescript
interface BridgeHealthConfig {
  /** Days without interaction before decay starts */
  gracePeriodDays: number;      // default: 7
  /** Health lost per day after grace period */
  decayRatePerDay: number;      // default: 0.05
  /** Health restored per interaction */
  interactionRestoreAmount: number;  // default: 0.1
  /** Health restored per shared moment witnessed */
  sharedMomentRestoreAmount: number; // default: 0.02
  /** Threshold below which bridge appears "damaged" */
  damagedThreshold: number;     // default: 0.5
  /** Threshold below which bridge is "broken" */
  brokenThreshold: number;      // default: 0.1
}
```

**Visual States:**
- `health > 0.8`: Pristine, glowing, particles flowing across
- `health 0.5-0.8`: Normal, slight weathering
- `health 0.3-0.5`: Damaged, cracks visible, flickering glow
- `health 0.1-0.3`: Critical, large gaps, sparks
- `health < 0.1`: Broken, only anchor points remain

**Bridge Gifts:**
```typescript
interface BridgeGift {
  id: string;
  bridgeId: string;
  senderId: string;
  recipientId: string;

  // Gift content
  type: "item" | "structure_blueprint" | "cosmetic" | "tip";
  itemId?: string;
  amountCents?: number;

  // Animation
  sentAt: string;
  receivedAt?: string;
  status: "in_transit" | "delivered" | "claimed";

  // Visual
  transitDurationMs: number;  // how long gift travels across bridge
  trailColor: Color;
}
```

---

### 2.2 Realm Tourism

**Purpose:** Enable discovery, spectating, and creator economy through Realm visits.

**Access Levels:**
```typescript
type RealmAccessLevel =
  | "private"      // Owner only
  | "friends"      // Bridge connections only
  | "unlisted"     // Anyone with link
  | "public"       // Discoverable in gallery
  | "featured";    // Promoted in showcase

interface RealmVisibility {
  accessLevel: RealmAccessLevel;

  // Granular permissions
  allowSpectating: boolean;      // Can watch without interacting
  allowInteraction: boolean;     // Can click structures, chat
  allowMomentWitnessing: boolean; // See live Money Moments

  // Discovery
  tags: string[];
  description: string;
  thumbnailUrl?: string;

  // Stats (public)
  visitorCount: number;
  momentCount: number;
  structureCount: number;
}
```

**Visitor Session:**
```typescript
interface RealmVisit {
  id: string;
  visitorId: string;
  visitorDisplayName: string;
  hostRealmId: string;

  // Session
  startedAt: string;
  endedAt?: string;
  accessLevel: "spectate" | "interact";

  // Activity
  structuresViewed: string[];
  momentsWitnessed: string[];
  reactionsGiven: VisitorReaction[];

  // Monetization
  tipAmountCents: number;
}

interface VisitorReaction {
  type: "applause" | "wow" | "heart" | "fire" | "star";
  targetId?: string;  // structure or moment ID
  timestamp: string;
}
```

**Tip Jar:**
```typescript
interface RealmTipJar {
  enabled: boolean;

  // Suggested amounts
  presetAmounts: number[];  // e.g., [100, 500, 1000] cents
  customAmountEnabled: boolean;
  minimumCents: number;
  maximumCents: number;

  // Display
  showRecentTips: boolean;
  showTotalTips: boolean;
  thankYouMessage?: string;

  // Stats
  totalTipsCents: number;
  tipCount: number;
  topTipper?: { displayName: string; totalCents: number };
}
```

**Public Gallery:**
```typescript
interface RealmGalleryEntry {
  realmId: string;
  ownerDisplayName: string;

  // Preview
  name: string;
  description: string;
  thumbnailUrl: string;
  previewImages: string[];

  // Stats
  visitorCount: number;
  rating: number;           // 1-5 stars
  reviewCount: number;
  momentCount: number;

  // Discovery
  tags: string[];
  featured: boolean;
  featuredUntil?: string;

  // Sorting
  createdAt: string;
  lastActiveAt: string;
  popularityScore: number;  // computed from visits, tips, ratings
}
```

---

### 2.3 Collaborative Structures

**Purpose:** Create shared monuments from multi-party work that appear in all contributor Realms.

**Data Model:**
```typescript
interface CollaborativeStructure {
  id: string;

  // Source
  sourceType: "work_order" | "team_project" | "collaboration";
  sourceId: string;

  // Contributors
  contributors: Contributor[];

  // Structure
  baseStructure: Structure;

  // Sync
  syncMode: "linked" | "forked";
  lastSyncAt: string;

  // Ownership
  primaryOwnerId: string;
  governanceModel: "primary_owner" | "consensus" | "contribution_weighted";
}

interface Contributor {
  userId: string;
  displayName: string;
  realmId: string;

  // Contribution
  contributionShare: number;  // 0-1, sums to 1
  role: "lead" | "contributor" | "supporter";

  // Visual
  glowSection?: {  // which part of structure glows for this contributor
    startAngle: number;
    endAngle: number;
  };

  // Preferences
  syncEnabled: boolean;
  localCustomizations?: Partial<Structure>;
}
```

**Sync Mechanics:**
```typescript
interface CollaborativeSyncEvent {
  structureId: string;
  eventType: "created" | "updated" | "forked" | "merged" | "dissolved";

  // For updates
  changes?: {
    field: string;
    oldValue: unknown;
    newValue: unknown;
    proposedBy: string;
  }[];

  // For governance
  approvals?: {
    userId: string;
    approved: boolean;
    timestamp: string;
  }[];

  timestamp: string;
}
```

**Dissolution Handling:**
```typescript
interface StructureDissolution {
  structureId: string;
  reason: "team_disbanded" | "contributor_left" | "manual";

  // Resolution
  resolution: "keep_copies" | "primary_keeps" | "delete_all";

  // If keeping copies
  forkResults?: {
    userId: string;
    newStructureId: string;
    inheritedShare: number;
  }[];
}
```

---

## Domain 3: Money Archaeology

### 3.1 Constellation Stars

**Purpose:** Visualize financial history as a star map in the Realm sky.

**Data Model:**
```typescript
interface ConstellationStar {
  id: string;

  // Source
  momentId: string;
  momentType: MomentType;
  momentTimestamp: string;

  // Value
  amountCents: number;

  // Visual
  position: Vec3;           // Sky dome position
  brightness: number;       // 0-1, based on amount
  color: Color;             // Based on moment type
  size: number;             // 0.5-2, based on significance
  twinkleSpeed: number;     // Animation speed

  // Metadata
  label?: string;           // Optional user label
  constellationId?: string; // If part of constellation
}

interface Constellation {
  id: string;
  name: string;

  // Stars
  starIds: string[];
  lines: [string, string][];  // Connections between star IDs

  // Metadata
  createdAt: string;
  isAutoGenerated: boolean;

  // Narrative
  lore?: string;            // AI-generated or user-written
  era?: string;             // "Q3 2024", "The Growth Period"
}
```

**Star Generation Rules:**
```typescript
interface StarGenerationConfig {
  // Position calculation
  positionAlgorithm: "chronological_spiral" | "categorical_clusters" | "random_dome";

  // For chronological_spiral
  spiralConfig?: {
    startAngle: number;
    angleIncrementPerDay: number;
    radiusGrowthRate: number;
    elevationRange: [number, number];
  };

  // Brightness mapping
  brightnessScale: {
    minAmountCents: number;     // Below this = minimum brightness
    maxAmountCents: number;     // Above this = maximum brightness
    curve: "linear" | "logarithmic" | "exponential";
  };

  // Color mapping
  colorByMomentType: Record<MomentType, Color>;

  // Density control
  maxStarsVisible: number;      // Performance limit
  fadeDistanceThreshold: number; // Old stars fade at horizon
}
```

**Auto-Constellation Generation:**
```typescript
interface ConstellationGenerationConfig {
  // Trigger conditions
  minStarsForConstellation: number;  // default: 5
  maxDaysBetweenStars: number;       // default: 7

  // Pattern recognition
  patterns: ConstellationPattern[];

  // Naming
  namingStrategy: "ai_generated" | "template" | "user_prompt";
  nameTemplates?: string[];  // e.g., "The {adjective} {noun}"
}

interface ConstellationPattern {
  id: string;
  name: string;

  // Requirements
  momentTypes: MomentType[];
  minCount: number;
  maxCount: number;

  // Shape
  linePattern: "chain" | "star" | "triangle" | "circle" | "custom";
  customLines?: [number, number][];  // index pairs
}
```

---

### 3.2 Geological Strata

**Purpose:** Encode financial history as visible layers in Realm terrain.

**Data Model:**
```typescript
interface FinancialStratum {
  id: string;

  // Time period
  period: {
    start: string;  // ISO date
    end: string;
    label: string;  // "January 2024", "Q3 2024"
  };

  // Position
  depth: number;          // Y offset from surface (negative = deeper)
  thickness: number;      // Layer height

  // Financial metrics
  metrics: {
    totalRevenueCents: number;
    totalExpensesCents: number;
    netFlowCents: number;
    transactionCount: number;

    // Breakdown
    bySource: Record<string, number>;
  };

  // Visual
  color: Color;           // Gradient based on profit/loss
  texture: StratumTexture;
  opacity: number;

  // Embedded content
  fossils: StratumFossil[];
}

type StratumTexture =
  | "smooth"      // Profitable, stable
  | "crystalline" // High growth
  | "rocky"       // Volatile
  | "sediment"    // Low activity
  | "volcanic";   // Major events

interface StratumFossil {
  id: string;
  momentId: string;

  // Position within stratum
  localPosition: Vec3;

  // Visual
  fossilType: "crystal" | "shell" | "imprint" | "artifact";
  scale: number;
  rotation: Vec3;

  // Interaction
  tooltip: string;
  detailsOnClick: boolean;
}
```

**Cross-Section View:**
```typescript
interface StrataCrossSection {
  // View parameters
  slicePosition: Vec3;
  sliceNormal: Vec3;
  sliceWidth: number;

  // Visible strata
  visibleStrata: FinancialStratum[];

  // UI
  showLabels: boolean;
  showMetrics: boolean;
  highlightedStratumId?: string;

  // Animation
  revealAnimation: "instant" | "dig" | "scan";
}
```

---

### 3.3 River of Commerce

**Purpose:** Visualize cash flow as an animated river through the Realm.

**Data Model:**
```typescript
interface CommerceRiver {
  // Segments by source
  segments: RiverSegment[];

  // Overall state
  currentLevel: number;     // 0-1, overall financial health
  flowDirection: "healthy" | "stagnant" | "draining";

  // Features
  tributaries: Tributary[];
  deltas: Delta[];
  fish: RiverFish[];

  // Visual state
  drought: boolean;
  flood: boolean;
}

interface RiverSegment {
  id: string;
  source: "marketplace" | "work_orders" | "compute" | "subscriptions" | "tips";

  // Path
  path: Vec3[];           // Spline points

  // Visual
  width: number;          // Based on volume
  flowSpeed: number;      // Animation speed
  color: Color;           // Source-coded
  opacity: number;

  // Metrics (live)
  currentFlowRate: number;  // cents per hour
  volumeToday: number;
}

interface Tributary {
  id: string;
  name: string;

  // Connection
  sourceStructureId: string;  // Structure that generates income
  joinPoint: Vec3;            // Where it meets main river

  // Visual
  width: number;
  flowRate: number;
}

interface Delta {
  id: string;
  name: string;

  // Expense category
  category: "compute" | "subscriptions" | "purchases" | "fees";

  // Connection
  splitPoint: Vec3;
  drainStructureId?: string;

  // Visual
  width: number;
  drainRate: number;
}

interface RiverFish {
  id: string;
  transactionId: string;

  // Transaction info
  amountCents: number;
  type: "income" | "expense";
  description: string;

  // Animation
  position: Vec3;
  velocity: Vec3;
  size: number;           // Based on amount

  // Interaction
  clickable: boolean;
}
```

---

## Domain 4: AI/Agent Personalization

### 4.1 Companion Financial Advisors

**Purpose:** Give companions personality-driven reactions to financial events.

**Personality System:**
```typescript
interface CompanionFinancialPersonality {
  // Base archetype
  archetype: FinancialArchetype;

  // Reaction triggers
  triggers: FinancialTrigger[];

  // Insight generation
  insightConfig: InsightConfig;

  // Communication style
  communicationStyle: CommunicationStyle;
}

type FinancialArchetype =
  | "cautious"      // Warns about spending, celebrates savings
  | "optimistic"    // Always positive, focuses on growth
  | "analytical"    // Data-driven observations
  | "celebratory"   // Maximum enthusiasm for all moments
  | "mentor"        // Teaching moments, milestones
  | "guardian";     // Protective, alerts on anomalies

interface FinancialTrigger {
  id: string;

  // Condition
  condition: TriggerCondition;

  // Reaction
  reaction: CompanionReaction;

  // Cooldown (prevent spam)
  cooldownMs: number;
  lastTriggeredAt?: string;
}

interface TriggerCondition {
  type: "moment" | "pattern" | "threshold" | "milestone";

  // For moment triggers
  momentTypes?: MomentType[];
  amountRange?: [number, number];

  // For pattern triggers
  pattern?: string;  // e.g., "spending_spike", "revenue_plateau"
  lookbackDays?: number;

  // For threshold triggers
  metric?: string;
  operator?: "gt" | "lt" | "eq";
  value?: number;

  // For milestone triggers
  milestoneType?: string;
}

interface CompanionReaction {
  // Animation
  animation: CompanionAnimation;
  duration: number;

  // Optional speech
  speech?: {
    template: string;    // "Wow! {amount} from {source}!"
    bubbleStyle: "thought" | "speech" | "exclamation";
    displayDuration: number;
  };

  // Movement
  movement?: {
    type: "approach" | "jump" | "dance" | "point";
    targetPosition?: Vec3;
  };

  // Effects
  particleEffect?: string;
}

type CompanionAnimation =
  | "idle"
  | "happy_bounce"
  | "excited_spin"
  | "concerned_look"
  | "thinking_pose"
  | "celebration_dance"
  | "pointing"
  | "watching_intently"
  | "sleeping"
  | "alert";
```

**Insight Generation:**
```typescript
interface InsightConfig {
  // What patterns to look for
  enabledPatterns: string[];

  // How often to generate insights
  maxInsightsPerDay: number;
  minTimeBetweenInsights: number;

  // Delivery
  deliveryMethod: "speech_bubble" | "notification" | "journal";
}

interface CompanionInsight {
  id: string;
  companionId: string;

  // Content
  pattern: string;
  observation: string;   // AI-generated or template
  suggestion?: string;

  // Metrics
  dataPoints: {
    metric: string;
    value: number;
    comparison?: { period: string; value: number };
  }[];

  // Delivery
  deliveredAt?: string;
  acknowledged: boolean;

  // Sentiment
  sentiment: "positive" | "neutral" | "cautionary";
}
```

---

### 4.2 Predictive Moment Preparation

**Purpose:** Anticipate upcoming moments and pre-stage celebratory effects.

**Prediction System:**
```typescript
interface MomentPrediction {
  id: string;

  // Prediction
  predictedMomentType: MomentType;
  confidence: number;       // 0-1
  estimatedTime: string;    // ISO datetime
  estimatedRange?: {        // Uncertainty window
    earliest: string;
    latest: string;
  };

  // Source
  predictionSource: PredictionSource;

  // Preparation
  preparationEffects: PreparationEffect[];

  // Outcome
  status: "pending" | "fulfilled" | "expired" | "cancelled";
  actualMomentId?: string;
}

type PredictionSource =
  | "job_progress"          // Compute job completion estimate
  | "milestone_proximity"   // Near achievement threshold
  | "scheduled_event"       // Subscription renewal, etc.
  | "pattern_analysis"      // ML-based prediction
  | "external_signal";      // API webhook, etc.

interface PreparationEffect {
  type: PreparationEffectType;
  startTime: string;        // When to begin
  config: Record<string, unknown>;
}

type PreparationEffectType =
  | "companion_anticipation"  // Companion watches sky/looks expectant
  | "ambient_shift"           // Subtle lighting change
  | "particle_gathering"      // Particles slowly congregate
  | "structure_glow"          // Related structures start glowing
  | "weather_change"          // Clouds part, sun emerges
  | "audio_buildup";          // Background music crescendo
```

**Prediction Sources:**
```typescript
// Job Progress Predictor
interface JobProgressPredictor {
  jobId: string;

  // Progress tracking
  progressHistory: { timestamp: string; progress: number }[];

  // Estimate
  estimatedCompletionTime: string;
  confidenceInterval: number;  // +/- minutes

  // Updates
  lastUpdated: string;
  updateFrequencyMs: number;
}

// Milestone Proximity Tracker
interface MilestoneProximityTracker {
  milestoneType: string;

  // Current progress
  currentValue: number;
  targetValue: number;
  progressPercent: number;

  // Trend
  dailyRate: number;
  estimatedDaysToCompletion: number;

  // Alerts
  alertThresholds: number[];  // e.g., [0.9, 0.95, 0.99]
}
```

---

### 4.3 Narrative Engine

**Purpose:** Weave financial events into ongoing stories with AI-generated prose.

**Narrative Structure:**
```typescript
interface RealmNarrative {
  id: string;
  realmId: string;

  // Story structure
  chapters: NarrativeChapter[];
  currentArc: StoryArc;

  // Characters
  protagonistId: string;     // User
  companions: NarrativeCharacter[];

  // Themes
  dominantThemes: string[];

  // Foreshadowing
  foreshadowingHints: ForeshadowingHint[];

  // Export
  exportedVersions: NarrativeExport[];
}

interface NarrativeChapter {
  id: string;
  number: number;
  title: string;

  // Time period
  period: {
    start: string;
    end: string;
  };

  // Content
  summary: string;          // 2-3 paragraphs AI-generated
  keyMoments: string[];     // Moment IDs

  // Mood
  mood: ChapterMood;
  dominantEmotion: string;

  // Metrics
  momentCount: number;
  totalRevenueCents: number;
  totalExpensesCents: number;

  // Status
  status: "in_progress" | "completed" | "archived";
}

type ChapterMood =
  | "triumphant"
  | "challenging"
  | "growth"
  | "transition"
  | "discovery"
  | "consolidation"
  | "celebration";

interface StoryArc {
  id: string;
  title: string;            // "The Rise of the Creator Empire"

  // Structure
  phase: "setup" | "rising_action" | "climax" | "falling_action" | "resolution";

  // Goal
  arcGoal?: {
    type: string;           // "revenue_milestone", "structure_count", etc.
    target: number;
    current: number;
  };

  // Narrative
  description: string;
  conflictDescription?: string;
}

interface NarrativeCharacter {
  companionId: string;
  name: string;

  // Role in narrative
  role: "ally" | "mentor" | "comic_relief" | "challenger";

  // Character development
  arcDescription: string;
  growthMoments: string[];  // Moment IDs that affected character
}

interface ForeshadowingHint {
  id: string;

  // What it hints at
  targetType: "milestone" | "achievement" | "arc_climax";
  targetDescription: string;

  // The hint
  hintText: string;
  deliveryMethod: "companion_speech" | "structure_glow" | "sky_sign";

  // Timing
  deliveredAt?: string;
  targetFulfilled: boolean;
}
```

**AI Generation Prompts:**
```typescript
interface NarrativeGenerationConfig {
  // Chapter summary generation
  chapterPrompt: string;
  chapterMaxTokens: number;

  // Arc naming
  arcNamingPrompt: string;

  // Foreshadowing
  foreshadowingPrompt: string;

  // Style
  narrativeStyle: "epic_fantasy" | "sci_fi" | "slice_of_life" | "business_drama";
  tonePreference: "serious" | "whimsical" | "balanced";

  // Personalization
  includeCompanionDialogue: boolean;
  referenceRealWorldDates: boolean;
}
```

**Export Formats:**
```typescript
interface NarrativeExport {
  id: string;

  // Format
  format: "markdown" | "pdf" | "html" | "json";

  // Content
  chapters: number[];       // Which chapters to include
  includeMetrics: boolean;
  includeImages: boolean;

  // Generated
  generatedAt: string;
  fileUrl?: string;

  // Sharing
  shareableLink?: string;
  expiresAt?: string;
}
```

---

## Domain 5: Game UI Patterns

### 5.1 Achievement Museum

**Purpose:** Dedicated structure displaying earned achievements.

**Data Model:**
```typescript
interface AchievementMuseum {
  structureId: string;

  // Layout
  galleries: MuseumGallery[];
  layout: "linear" | "radial" | "maze";

  // Stats
  totalAchievements: number;
  unlockedAchievements: number;
  visitCount: number;

  // Special displays
  rareAchievementSpotlight?: string;  // Achievement ID
  recentUnlocks: string[];            // Last 5
}

interface MuseumGallery {
  id: string;
  name: string;
  category: AchievementCategory;

  // Display
  displayType: "wall" | "pedestal" | "floating" | "hologram";
  position: Vec3;
  rotation: Vec3;

  // Achievements
  achievementIds: string[];
  unlockedCount: number;
}

type AchievementCategory =
  | "sales"
  | "creation"
  | "collaboration"
  | "milestones"
  | "exploration"
  | "social"
  | "rare"
  | "seasonal";

interface Achievement {
  id: string;

  // Definition
  name: string;
  description: string;
  category: AchievementCategory;
  rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";

  // Requirements
  requirements: AchievementRequirement[];

  // Rewards
  rewards: AchievementReward[];

  // Visual
  iconUrl: string;
  trophyMeshUrl?: string;
  particleEffect?: string;

  // Progress (for user)
  progress?: number;        // 0-1
  unlockedAt?: string;
}

interface AchievementRequirement {
  type: "moment_count" | "total_amount" | "streak" | "combo" | "time_based";
  metric: string;
  operator: "gte" | "eq" | "within";
  value: number;
  timeframe?: string;       // "day", "week", "month", "all_time"
}

interface AchievementReward {
  type: "cosmetic" | "title" | "xp" | "structure_unlock" | "companion_unlock";
  value: string | number;
}
```

---

### 5.2 Season Pass System

**Purpose:** Time-limited progression with exclusive rewards.

**Data Model:**
```typescript
interface Season {
  id: string;

  // Identity
  name: string;             // "Crystal Age"
  theme: string;
  description: string;

  // Duration
  startDate: string;
  endDate: string;
  status: "upcoming" | "active" | "ended";

  // Tiers
  tiers: SeasonTier[];
  maxTier: number;

  // Challenges
  challenges: SeasonChallenge[];

  // Rewards pool
  totalFreeRewards: number;
  totalPremiumRewards: number;

  // Visual theme
  themeColors: Color[];
  backgroundUrl?: string;
  musicTrackId?: string;
}

interface SeasonTier {
  level: number;

  // XP required
  xpRequired: number;
  cumulativeXpRequired: number;

  // Rewards
  freeReward?: SeasonReward;
  premiumReward?: SeasonReward;

  // Visual
  unlockAnimation?: string;
}

interface SeasonReward {
  id: string;
  type: RewardType;

  // Content
  cosmetic?: RealmCosmetic;
  title?: string;
  currency?: { type: string; amount: number };

  // Rarity
  rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";

  // Preview
  previewImageUrl: string;
  previewDescription: string;
}

type RewardType =
  | "structure_skin"
  | "companion_skin"
  | "avatar_cosmetic"
  | "terrain_style"
  | "particle_effect"
  | "sky_theme"
  | "title"
  | "currency"
  | "xp_boost";

interface RealmCosmetic {
  id: string;
  type: RewardType;
  name: string;

  // Application
  applicableTo: string[];   // Structure types, companion types, etc.

  // Visual
  meshUrl?: string;
  textureUrl?: string;
  materialOverrides?: Record<string, unknown>;
  particleSystemId?: string;
}
```

**XP System:**
```typescript
interface SeasonXPConfig {
  // XP from moments
  momentXP: Record<MomentType, number>;

  // Multipliers
  streakMultiplier: number;
  premiumMultiplier: number;

  // Bonuses
  dailyLoginBonus: number;
  weeklyBonusXP: number;

  // Catch-up
  catchUpMultiplier: number;      // For returning players
  catchUpActivationDays: number;  // After X days inactive
}

interface SeasonChallenge {
  id: string;

  // Definition
  name: string;
  description: string;

  // Requirements
  requirement: ChallengeRequirement;

  // Reward
  xpReward: number;
  bonusReward?: SeasonReward;

  // Timing
  type: "daily" | "weekly" | "seasonal";
  refreshesAt?: string;

  // Progress
  progress?: number;
  completed?: boolean;
  completedAt?: string;
}

interface ChallengeRequirement {
  type: "moment_count" | "total_amount" | "combo" | "streak" | "custom";
  momentTypes?: MomentType[];
  count?: number;
  amount?: number;
  customCondition?: string;
}
```

**User Season State:**
```typescript
interface UserSeasonProgress {
  seasonId: string;
  userId: string;

  // Progress
  currentXP: number;
  currentTier: number;

  // Premium
  hasPremiumPass: boolean;
  premiumPurchasedAt?: string;

  // Rewards
  claimedFreeRewards: number[];
  claimedPremiumRewards: number[];

  // Challenges
  challengeProgress: Record<string, number>;
  completedChallenges: string[];

  // Stats
  momentsThisSeason: number;
  combosThisSeason: number;
  longestStreak: number;
}
```

---

### 5.3 Photo Mode

**Purpose:** Capture and share Realm moments.

**Data Model:**
```typescript
interface PhotoModeSession {
  active: boolean;

  // Camera
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  fov: number;

  // Effects
  activeFilters: PhotoFilter[];
  depthOfField: DepthOfFieldConfig;

  // UI
  hideUI: boolean;
  showCompositionGrid: boolean;

  // Capture settings
  resolution: "1080p" | "4k" | "custom";
  format: "png" | "jpg" | "webp";
}

interface PhotoFilter {
  id: string;
  name: string;

  // Adjustments
  brightness: number;       // -1 to 1
  contrast: number;         // -1 to 1
  saturation: number;       // -1 to 1
  hue: number;              // -180 to 180

  // Effects
  vignette: number;         // 0 to 1
  bloom: number;            // 0 to 1
  filmGrain: number;        // 0 to 1

  // Color grading
  lut?: string;             // LUT texture URL

  // Presets
  preset?: FilterPreset;
}

type FilterPreset =
  | "golden_hour"
  | "noir"
  | "ethereal"
  | "vintage"
  | "cyberpunk"
  | "dreamy"
  | "dramatic"
  | "natural";

interface DepthOfFieldConfig {
  enabled: boolean;
  focusDistance: number;
  aperture: number;
  bokehShape: "circle" | "hexagon" | "heart";
}
```

**Snapshot:**
```typescript
interface RealmSnapshot {
  id: string;
  realmId: string;
  userId: string;

  // Image
  imageUrl: string;
  thumbnailUrl: string;
  resolution: { width: number; height: number };

  // Camera state
  cameraPosition: Vec3;
  cameraTarget: Vec3;

  // Filters applied
  filters: string[];

  // Context
  caption?: string;
  tags: string[];
  associatedMomentId?: string;

  // Metadata
  createdAt: string;

  // Sharing
  shareTargets: ShareTarget[];
  shareCount: number;

  // Engagement
  likes: number;
  featured: boolean;
}

interface ShareTarget {
  platform: "twitter" | "discord" | "download" | "clipboard" | "realm_gallery";
  sharedAt: string;
  shareUrl?: string;
}
```

**Auto-Capture:**
```typescript
interface AutoCaptureConfig {
  enabled: boolean;

  // Triggers
  triggerMomentTypes: MomentType[];
  triggerRarity: "all" | "uncommon_plus" | "rare_plus" | "epic_plus";

  // Camera
  cameraPreset: "cinematic" | "close_up" | "wide" | "dramatic";

  // Quality
  resolution: "720p" | "1080p" | "4k";

  // Storage
  maxStoredSnapshots: number;
  autoDeleteAfterDays: number;

  // Filters
  defaultFilters: string[];
}
```

---

## Implementation Tiers

### Tier 1: Quick Wins (1-2 days each)

| Feature | Priority | Dependencies | Effort |
|---------|----------|--------------|--------|
| Anticipation Pulse | P0 | None | 1 day |
| Companion Reactions | P0 | None | 1 day |
| Constellation Stars | P0 | None | 2 days |

### Tier 2: Medium Features (1 week each)

| Feature | Priority | Dependencies | Effort |
|---------|----------|--------------|--------|
| Financial Strata | P1 | None | 1 week |
| Bridge Decay + Gifts | P1 | Realm Bridges | 1 week |
| Auto-Snapshot | P1 | None | 3 days |
| Combo System | P1 | None | 3 days |
| Stochastic Bonuses | P2 | None | 2 days |

### Tier 3: Major Features (2-4 weeks each)

| Feature | Priority | Dependencies | Effort |
|---------|----------|--------------|--------|
| Season Pass MVP | P1 | Achievement System | 2 weeks |
| Realm Tourism | P2 | Realm Visibility | 2 weeks |
| Narrative Engine | P2 | AI Integration | 3 weeks |
| Achievement Museum | P2 | Achievement System | 1 week |
| Photo Mode | P3 | None | 2 weeks |
| River of Commerce | P3 | None | 2 weeks |
| Collaborative Structures | P3 | Work Orders | 3 weeks |

---

## Data Models Summary

### New Context State Extensions

```typescript
interface MoneyMomentsExtendedState {
  // Existing
  pendingMoments: MoneyMoment[];
  activeEffects: RealmEffect[];
  currentTier: SubscriptionTier;
  stats: MomentStats;

  // New: Anticipation
  anticipations: AnticipationState[];

  // New: Combos
  comboState: ComboState;

  // New: Bonuses
  bonusState: BonusState;

  // New: Constellation
  constellationState: ConstellationState;

  // New: Strata
  strataState: StrataState;

  // New: Season
  seasonState: UserSeasonProgress | null;

  // New: Narrative
  narrativeState: RealmNarrative | null;

  // New: Gallery
  snapshotGallery: RealmSnapshot[];
}
```

---

## API Contracts

### Constellation API

```typescript
// Add star
POST /api/realms/{realmId}/constellation/stars
Body: { momentId: string }
Response: { star: ConstellationStar }

// Get stars
GET /api/realms/{realmId}/constellation/stars
Query: { limit?: number, since?: string }
Response: { stars: ConstellationStar[], total: number }

// Create constellation
POST /api/realms/{realmId}/constellation/constellations
Body: { starIds: string[], name: string, lines: [string, string][] }
Response: { constellation: Constellation }

// Generate lore
POST /api/realms/{realmId}/constellation/constellations/{id}/lore
Response: { lore: string }
```

### Season API

```typescript
// Get current season
GET /api/seasons/current
Response: { season: Season }

// Get user progress
GET /api/seasons/{seasonId}/progress
Response: { progress: UserSeasonProgress }

// Claim reward
POST /api/seasons/{seasonId}/rewards/{tierId}/claim
Body: { type: "free" | "premium" }
Response: { reward: SeasonReward, progress: UserSeasonProgress }

// Purchase premium
POST /api/seasons/{seasonId}/premium
Body: { paymentMethod: string }
Response: { success: boolean, progress: UserSeasonProgress }
```

### Snapshot API

```typescript
// Capture snapshot
POST /api/realms/{realmId}/snapshots
Body: {
  imageData: string,  // base64
  cameraState: CameraState,
  filters: string[],
  momentId?: string
}
Response: { snapshot: RealmSnapshot }

// Share snapshot
POST /api/realms/{realmId}/snapshots/{id}/share
Body: { platform: SharePlatform, caption?: string }
Response: { shareUrl: string }

// Get gallery
GET /api/realms/{realmId}/snapshots
Query: { limit?: number, offset?: number }
Response: { snapshots: RealmSnapshot[], total: number }
```

---

## Success Metrics

### Engagement Metrics

- **Moment Celebration Rate**: % of moments that trigger visible effects
- **Anticipation Completion Rate**: % of anticipated moments that fulfill
- **Combo Trigger Rate**: Combos per active user per day
- **Constellation Engagement**: Stars created, constellations named
- **Photo Mode Usage**: Snapshots per user, shares per snapshot

### Retention Metrics

- **Season Pass Conversion**: Free → Premium conversion rate
- **Season Completion Rate**: % reaching max tier
- **Narrative Read Rate**: % reading AI-generated chapters
- **Bridge Health**: Average bridge health across connections

### Monetization Metrics

- **Tip Jar Revenue**: Total tips, average tip amount
- **Premium Pass Revenue**: Sales, refund rate
- **Tourism Tips**: Tips from visitors vs. organic revenue

---

*Spec Version: 1.0*
*Last Updated: 2025-01-11*
*Author: Claude (Money Moments Extensions)*
