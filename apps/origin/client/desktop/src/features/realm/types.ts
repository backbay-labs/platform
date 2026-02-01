/**
 * Realm - Living Personal Universe
 *
 * A procedurally generated, continuously evolving world unique to each user.
 * Created by the same fab pipeline used to create their work.
 */

// =============================================================================
// VECTORS & PRIMITIVES
// =============================================================================

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Color {
  h: number; // Hue 0-360
  s: number; // Saturation 0-1
  l: number; // Lightness 0-1
}

// =============================================================================
// USER AVATAR
// =============================================================================

export type AvatarStyle = "abstract" | "elemental" | "geometric" | "organic";

export interface AvatarConfig {
  style: AvatarStyle;
  /** Complexity based on total creations */
  complexity: number;
  /** Primary color from realm theme */
  primaryColor: Color;
  /** Secondary accent color */
  accentColor: Color;
  /** Particle intensity 0-1 */
  auraIntensity: number;
  /** Generated mesh URL (if custom) */
  meshUrl?: string;
}

export interface UserAvatar {
  id: string;
  userId: string;
  config: AvatarConfig;
  position: Vec3;
  rotation: Vec3;
  /** Current animation state */
  state: "idle" | "moving" | "creating" | "observing";
}

// =============================================================================
// TERRAIN
// =============================================================================

export type TerrainStyle =
  | "floating_islands"  // Chunks suspended in void
  | "crystalline"       // Geometric platforms
  | "organic"          // Living, breathing surface
  | "ancient_ruins"    // Weathered stone
  | "digital_void";    // Neon grid in darkness

export type TerrainFeatureType =
  | "island"
  | "bridge"
  | "waterfall"
  | "crystal_cluster"
  | "ancient_pillar"
  | "energy_well"
  | "floating_rock";

export interface TerrainFeature {
  id: string;
  type: TerrainFeatureType;
  position: Vec3;
  scale: number;
  rotation: number;
  /** Seed for procedural variation */
  seed: number;
}

export interface TerrainConfig {
  style: TerrainStyle;
  /** Base seed for all generation */
  seed: number;
  /** Ground plane radius */
  radius: number;
  /** Elevation variation */
  elevation: number;
  /** Features to generate */
  features: TerrainFeature[];
  /** Fog density 0-1 */
  fogDensity: number;
  /** Ambient particle count */
  particleCount: number;
}

// =============================================================================
// STRUCTURES
// =============================================================================

export type StructureType =
  | "spire"      // From completed builds - architectural towers
  | "garden"     // From experiments - organic growing forms
  | "crystal"    // From artifacts - crystalline formations
  | "beacon"     // From deployments - glowing signal towers
  | "monument"   // From achievements - commemorative sculptures
  | "archive"    // Collection access point
  | "nexus"      // Central hub (always present)
  | "portal";    // Connection to other realms

export type StructureState =
  | "dormant"     // Inactive, dim
  | "emerging"    // Currently growing/appearing
  | "active"      // Normal state
  | "highlighted" // User focused
  | "resonating"; // Reacting to activity

/** Visual style variations for each structure type */
export interface StructureVariant {
  /** Which variant of the type (0-N) */
  index: number;
  /** Descriptive name */
  name: string;
  /** Base mesh/geometry to use */
  meshType: "procedural" | "generated" | "preset";
  /** URL to generated GLB if meshType is "generated" */
  meshUrl?: string;
}

/** Semantic tags extracted from source content */
export interface StructureSemantics {
  /** Keywords describing the content */
  tags: string[];
  /** Dominant mood/tone */
  mood: "dark" | "light" | "mystical" | "technical" | "organic" | "abstract";
  /** Complexity score 0-1 */
  complexity: number;
  /** Quality score from critics 0-1 */
  quality: number;
}

export interface Structure {
  id: string;
  type: StructureType;
  name: string;
  description?: string;

  /** What generated this structure */
  source: {
    type: "build" | "experiment" | "artifact" | "deployment" | "achievement" | "system";
    id?: string;
    /** When the source was created */
    createdAt: string;
  };

  /** Semantic information for generation */
  semantics: StructureSemantics;

  /** Visual configuration */
  visual: {
    variant: StructureVariant;
    /** Scale multiplier */
    scale: number;
    /** Glow intensity 0-1 */
    glowIntensity: number;
    /** Primary material color */
    color: Color;
    /** Accent/emissive color */
    emissiveColor: Color;
  };

  /** Position in realm space */
  position: Vec3;
  /** Rotation (Euler angles) */
  rotation: Vec3;

  /** Current animation/behavior state */
  state: StructureState;
  /** Progress of emergence animation 0-1 */
  emergenceProgress: number;

  /** When this structure was added to realm */
  addedAt: string;
  /** Last interaction time */
  lastInteractedAt?: string;
}

// =============================================================================
// AGENT COMPANIONS
// =============================================================================

export type CompanionBehavior =
  | "working"    // Actively on a task
  | "idle"       // Wandering, waiting
  | "exploring"  // Moving around the realm
  | "resting"    // Stationary, low activity
  | "summoned"   // Coming to user
  | "returning"; // Task completed, returning to avatar

export type CompanionPersonality =
  | "diligent"   // Always working, focused
  | "curious"    // Explores, investigates
  | "serene"     // Calm, meditative
  | "playful"    // Bouncy, energetic
  | "guardian";  // Protective, watchful

export interface CompanionConfig {
  /** Base form type */
  form: "sprite" | "creature" | "construct" | "elemental";
  /** Size relative to default */
  scale: number;
  /** Primary color */
  color: Color;
  /** Trail/particle effects */
  trailEnabled: boolean;
  /** Generated mesh URL */
  meshUrl?: string;
}

export interface AgentCompanion {
  id: string;
  /** Associated agent ID from kernel */
  agentId: string;
  /** Display name */
  name: string;
  /** Agent type for visual mapping */
  agentType: "opus" | "codex" | "claude" | "opencode" | "crush" | "custom";

  config: CompanionConfig;
  personality: CompanionPersonality;

  /** Current position in realm */
  position: Vec3;
  /** Target position (for movement) */
  targetPosition?: Vec3;
  /** Current rotation */
  rotation: Vec3;

  /** Current behavior state */
  behavior: CompanionBehavior;
  /** What they're working on */
  currentTask?: {
    id: string;
    description: string;
    progress: number;
  };

  /** Favorite spot in the realm */
  favoriteSpot?: Vec3;
  /** Mood affects animations */
  mood: number; // -1 to 1
}

// =============================================================================
// ATMOSPHERE & EFFECTS
// =============================================================================

export type TimeOfDay = "dawn" | "day" | "dusk" | "night" | "ethereal";

export interface AtmosphereParticleConfig {
  type: "dust" | "sparkle" | "energy" | "fireflies" | "embers";
  density: number;
  color: Color;
  size: number;
  speed: number;
}

export interface AtmosphereConfig {
  /** Current time state */
  timeOfDay: TimeOfDay;
  /** Sky color gradient */
  skyColors: [Color, Color, Color]; // top, middle, horizon
  /** Fog color */
  fogColor: Color;
  /** Ambient light intensity */
  ambientIntensity: number;
  /** Sun/moon position */
  sunPosition: Vec3;
  /** Star visibility 0-1 */
  starVisibility: number;
  /** Aurora/energy streams enabled */
  auroraEnabled: boolean;
  /** Nebula clouds visible */
  nebulaVisible: boolean;
  /** Primary color for atmosphere effects */
  primaryColor: Color;
  /** Particle configurations */
  particles: AtmosphereParticleConfig[];
}

export interface ParticleSystem {
  id: string;
  type: "ambient" | "energy_flow" | "fireflies" | "embers" | "data_stream" | "stardust";
  /** Spawn area */
  bounds: { min: Vec3; max: Vec3 };
  /** Particle count */
  count: number;
  /** Base color */
  color: Color;
  /** Speed multiplier */
  speed: number;
  /** Size range */
  sizeRange: [number, number];
}

// =============================================================================
// PRESENCE & SOCIAL
// =============================================================================

export type PresenceStatus = "active" | "idle" | "away" | "creating" | "exploring";

export interface RealmPresence {
  id: string;
  visitorId: string;
  /** Legacy alias for visitorId */
  userId?: string;
  username: string;
  avatar?: {
    style: AvatarStyle;
    color: Color;
  };
  position: Vec3;
  status: PresenceStatus;
  activity?: string;
  joinedAt: string;
  isOwner: boolean;
}

// =============================================================================
// REALM MODES & SNAPSHOTS
// =============================================================================

export type RealmMode = "play" | "build" | "ship";

export interface RealmSnapshot {
  id: string;
  name: string;
  createdAt: string;
  mode: RealmMode;
  author: {
    userId: string;
    username: string;
  };
  layout: {
    structures: Array<Pick<Structure, "id" | "type" | "name" | "position" | "rotation" | "visual">>;
  };
  tags?: string[];
  constraints?: {
    realtime?: boolean;
    deterministic?: boolean;
    budgetMb?: number;
  };
}

export interface RealmPortal {
  id: string;
  /** Target realm ID */
  targetRealmId: string;
  /** Target realm owner username */
  targetUsername: string;
  /** Preview thumbnail */
  previewUrl?: string;
  /** Position in this realm */
  position: Vec3;
  /** Portal state */
  state: "dormant" | "active" | "connecting";
  /** Relationship type */
  relationship: "friend" | "collaborator" | "public";
}

// =============================================================================
// REALM
// =============================================================================

export interface RealmStats {
  totalBuilds: number;
  totalExperiments: number;
  totalArtifacts: number;
  totalDeployments: number;
  totalAchievements?: number;
  totalVisitors: number;
  /** Hours spent creating */
  creationHours?: number;
  /** Realm age in days */
  realmAge?: number;
  createdAt: string;
}

export interface RealmTheme {
  /** Base hue for the realm 0-360 */
  hue: number;
  /** Saturation 0-1 */
  saturation?: number;
  /** Preferred terrain style */
  terrainStyle?: TerrainStyle;
  /** Preferred time of day */
  preferredTime?: TimeOfDay;
  /** Legacy/experimental environment preset */
  environment?: string;
  /** Legacy/experimental ground preset */
  ground?: string;
  /** Legacy/experimental particle intensity 0-1 */
  particles?: number;
  /** Custom name for the realm */
  name?: string;
}

export interface Realm {
  id: string;
  ownerId: string;
  ownerUsername: string;

  /** Current realm mode */
  mode: RealmMode;

  /** Display name */
  name: string;
  /** Tagline/description */
  description?: string;

  /** Visual theme */
  theme: RealmTheme;
  /** Terrain configuration */
  terrain: TerrainConfig;
  /** Atmosphere settings */
  atmosphere: AtmosphereConfig;

  /** User's avatar */
  avatar: UserAvatar;
  /** All structures in the realm */
  structures: Structure[];
  /** Agent companions */
  companions: AgentCompanion[];
  /** Active particle systems */
  particleSystems: ParticleSystem[];

  /** Current visitors */
  presences: RealmPresence[];
  /** Portals to other realms */
  portals: RealmPortal[];
  /** Saved snapshots */
  snapshots: RealmSnapshot[];

  /** Statistics */
  stats: RealmStats;

  /** Is this realm publicly visitable */
  isPublic: boolean;
  /** Last activity timestamp */
  lastActivityAt: string;
}

// =============================================================================
// UI STATE
// =============================================================================

export type CameraMode = "orbit" | "explore" | "focus" | "cinematic";

export interface CameraState {
  mode: CameraMode;
  /** Orbit/explore camera position (optional in legacy UI) */
  position?: Vec3;
  target: Vec3;
  /** Field of view (optional in legacy UI) */
  fov?: number;
  /** Orbit distance (legacy UI) */
  distance?: number;
  /** Orbit rotation (legacy UI) */
  rotation?: { theta: number; phi: number };
  /** For smooth transitions */
  transitionProgress?: number;
}

export interface RealmUIState {
  camera: CameraState;
  /** Selected structure ID */
  selectedStructureId: string | null;
  /** Focused companion ID */
  focusedCompanionId?: string | null;
  /** Highlighted companion ID (from workcell tab hover) */
  highlightedCompanionId?: string | null;
  /** Show structure labels */
  showLabels: boolean;
  /** Show visitor names */
  showPresences: boolean;
  /** Show companion thought bubbles */
  showCompanionThoughts?: boolean;
  /** Current interaction mode */
  interactionMode?: "view" | "arrange" | "summon";
  /** Panel state (new UI) */
  panel: {
    open: boolean;
    type: "structure" | "companion" | "settings" | "visitors" | "portals";
  };
  /** Legacy sidebar state */
  sidebarOpen?: boolean;
  /** Legacy sidebar panel selection */
  sidebarPanel?: "visitors" | "structures" | "settings" | "portals";
}

// =============================================================================
// Legacy exports (compat layer)
// =============================================================================

export type RealmStructure = Structure;
export type RealmViewMode = CameraMode;
export type RealmCameraState = CameraState;

export interface RealmInvite {
  id: string;
  realmId: string;
  fromUserId: string;
  toUserId?: string;
  createdAt: string;
  status: "pending" | "accepted" | "declined" | "expired";
  message?: string;
}

// =============================================================================
// EVENTS & ACTIONS
// =============================================================================

export type RealmEvent =
  | { type: "structure_emerging"; structureId: string }
  | { type: "structure_emerged"; structure: Structure }
  | { type: "structure_selected"; structureId: string | null }
  | { type: "companion_summoned"; companionId: string }
  | { type: "companion_task_started"; companionId: string; task: string }
  | { type: "companion_task_completed"; companionId: string }
  | { type: "visitor_entered"; presence: RealmPresence }
  | { type: "visitor_left"; visitorId: string }
  | { type: "snapshot_created"; snapshot: RealmSnapshot }
  | { type: "realm_mode_changed"; mode: RealmMode; by?: string }
  | { type: "gate_simulated"; gate: string; status: "pass" | "warn" | "fail" }
  | { type: "portal_activated"; portalId: string }
  | { type: "atmosphere_changed"; timeOfDay: TimeOfDay }
  | { type: "achievement_unlocked"; achievementId: string };

// =============================================================================
// GENERATION
// =============================================================================

/** Request to generate a realm asset */
export interface RealmAssetRequest {
  type: "structure" | "companion" | "terrain_feature";
  /** Semantic description for generation */
  prompt: string;
  /** Style constraints */
  style: {
    mood: StructureSemantics["mood"];
    complexity: number;
    colorHue: number;
  };
  /** Target poly budget */
  polyBudget: number;
  /** Output format */
  format: "glb" | "gltf";
}

/** Generated asset result */
export interface RealmAssetResult {
  requestId: string;
  success: boolean;
  /** URL to generated asset */
  assetUrl?: string;
  /** Thumbnail preview */
  thumbnailUrl?: string;
  /** Generation metadata */
  metadata?: {
    polyCount: number;
    generationTime: number;
    modelVersion: string;
  };
  error?: string;
}

// =============================================================================
// GLYPH SENTINEL DISPATCH SYSTEM
// =============================================================================

export type SentinelState = "idle" | "charging" | "deployed" | "returning";

export interface Sentinel {
  id: string;
  /** Slot position 0-3 */
  slotIndex: number;
  /** Current state */
  state: SentinelState;
  /** The task/idea text when charging */
  chargedIdea?: string;
  /** Monument type when deployed */
  deployedTo?: string;
  /** Kernel run ID when deployed */
  runId?: string;
}

export type MonumentType = "claude" | "codex" | "opencode" | "crush";
export type MonumentState = "idle" | "targeted" | "active" | "saturated";

export interface Monument {
  type: MonumentType;
  state: MonumentState;
  /** Run IDs of active tasks */
  queue: string[];
  /** Position in realm space */
  position: Vec3;
}

export type DispatchStatus = "running" | "completed" | "failed";

export interface ActiveDispatch {
  runId: string;
  sentinelId: string;
  monumentType: string;
  task: string;
  status: DispatchStatus;
  startedAt: number;
  output?: string;
}
