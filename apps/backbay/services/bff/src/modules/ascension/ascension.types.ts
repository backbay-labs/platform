/**
 * BAIA Diffusion Ascension Types - Layer 3 of the Living Sigil Network.
 *
 * When sigils cross thresholds (viral reach, mythic rarity, ritual completion),
 * they "ascend" into full multimedia manifestations via AI generation.
 */

import type { Sigil, SigilStyle, SigilRarity, SigilTraits } from "../sigils/sigils.types";

export type AscensionTriggerType =
  | "viral"              // 10K+ views
  | "mythic_rarity"      // Mythic rarity sigil
  | "ritual_completion"  // Collective ritual created this sigil
  | "user_initiated";    // Manual ascension by creator

export interface AscensionTrigger {
  type: AscensionTriggerType;
  sigilId: string;
  triggeredBy?: string;     // pubkey for user_initiated, ritualId for ritual_completion
  threshold?: number;       // For viral triggers
  triggerData?: Record<string, unknown>;
}

export interface AscendedAssets {
  artworkUrl: string;       // Diffusion-generated image
  audioUrl: string;         // AI-composed theme
  meshEnhancedUrl: string;  // Enhanced 3D mesh with ascended materials
  ascendedAt: number;
  ipfsCid?: string;         // IPFS content identifier
  easUid?: string;          // EAS attestation UID
}

export type AscensionJobStatus =
  | "pending"
  | "generating_art"
  | "generating_audio"
  | "generating_mesh"
  | "publishing"
  | "completed"
  | "failed";

export interface AscensionJob {
  id: string;
  sigilId: string;
  trigger: AscensionTrigger;
  status: AscensionJobStatus;
  progress: number;         // 0-100
  assets?: Partial<AscendedAssets>;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  error?: string;
  retryCount: number;
}

export type AscensionQueue = AscensionJob[];

export interface DiffusionPrompt {
  prompt: string;
  negativePrompt: string;
  seed?: number;
  style: string;
  aspectRatio: "1:1" | "16:9" | "9:16";
}

export interface AudioPrompt {
  description: string;
  duration: number;       // seconds
  mood: string;
  tempo: "slow" | "medium" | "fast";
  instruments: string[];
}

export interface MeshEnhancement {
  sigilId: string;
  resolution: "high" | "ultra";
  materials: {
    emissive: boolean;
    metallic: number;     // 0-1
    roughness: number;    // 0-1
    glow: boolean;
  };
  animation: {
    enabled: boolean;
    type: "pulse" | "rotate" | "breathe" | "none";
    speed: number;
  };
}

export interface AscensionNotification {
  type: "ascension_started" | "ascension_progress" | "ascension_completed" | "ascension_failed";
  sigilId: string;
  creatorPubkey: string;
  jobId: string;
  status: AscensionJobStatus;
  progress?: number;
  assets?: AscendedAssets;
  error?: string;
  timestamp: string;
}

export interface SigilForAscension extends Pick<Sigil, "id" | "style" | "rarity" | "intention" | "traits" | "svgData" | "creatorPubkey"> {
  views?: number;
  epochId?: string;
}
