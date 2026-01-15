export type MissionStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "ABORTED";

export type MissionMode = "SOLO" | "GROUP";

export type HudProfile = "ZEN" | "OPS" | "ANALYST";

export type MissionPhase = "LAUNCH" | "CRUISE" | "LANDING";

export type AgentMode = "HANDS_OFF" | "COPILOT" | "OVERDRIVE";

export type MicroStepStatus = "PENDING" | "DONE";

export type OffloadKind = "TODO" | "IDEA" | "WORRY" | "OTHER";

export type DriftType =
  | "RABBIT_HOLE"
  | "DOOMSCROLL"
  | "LIFE_ADMIN"
  | "SOCIAL"
  | "BRAIN_FOG"
  | "OTHER";

export type MinimapEventType = "DRIFT" | "PAUSE" | "RESUME" | "OFFLOAD";

export interface MinimapEvent {
  id: string;
  type: MinimapEventType;
  progressPercent: number;
  label?: string;
  at: number;
  meta?: Record<string, unknown>;
}

export interface Realm {
  id: string;
  name: string;
  description: string;
  themeKey: string;
  accent: string;
  gradient: string;
}

export interface VibePreset {
  id: string;
  label: string;
  realmId: string;
  hudProfile: HudProfile;
  sensory: "bare" | "soft" | "lush";
  description: string;
}

export interface MissionMicroStep {
  id: string;
  index: number;
  text: string;
  status: MicroStepStatus;
  createdAt: string;
  completedAt?: string;
}

export interface MissionOffload {
  id: string;
  kind: OffloadKind;
  text: string;
  createdAt: string;
}

export interface MissionDrift {
  id: string;
  type: DriftType;
  note?: string;
  occurredAt: string;
  progressPercent?: number;
}

export interface Mission {
  id: string;
  userId: string;
  title: string;
  description?: string;
  mode: MissionMode;
  realmId: string;
  tags: string[];
  durationMinutes: number;
  status: MissionStatus;
  vibePresetId?: string;
  hudProfile?: HudProfile;
  phase?: MissionPhase;
  phaseStartedAt?: string;
  agentMode?: AgentMode;
  outcomeSummary?: string;
  followupSuggested?: boolean;
  microStepCount?: number;
  offloadCount?: number;
  driftCount?: number;
  microSteps?: MissionMicroStep[];
  offloads?: MissionOffload[];
  drifts?: MissionDrift[];
  notes?: string[];
  minimapEvents?: MinimapEvent[];
  startedAt?: string;
  targetEndAt?: string;
  endedAt?: string;
  remainingSeconds?: number;
  happyPathRating?: number;
  outcomeNotes?: string;
  futureNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MissionDraftInput {
  title: string;
  durationMinutes: number;
  realmId: string;
  tags?: string[];
  vibePresetId?: string;
  hudProfile?: HudProfile;
  agentMode?: AgentMode;
}

export interface MissionCompletionInput {
  happyPathRating?: number;
  outcomeNotes?: string;
  futureNote?: string;
  tags?: string[];
}

export type ViewMode = "HUD_FOCUS" | "REALM_VIEW" | "CONSOLE";
export type PortalState = "LOCKED" | "UNLOCKED" | "DISABLED";
