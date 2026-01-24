/**
 * Synchronicity Engine types - Detect meaningful coincidences between sigil creators.
 */

export type SynchronicityType =
  | "same_element"
  | "same_rarity"
  | "semantic_match"
  | "fork_convergence";

export interface SynchronicityEvent {
  id: string;
  type: SynchronicityType;
  sigilIds: string[];
  creatorPubkeys: string[];
  strength: number; // 0-1 coincidence strength
  detectedAt: string;
  notified: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface SynchronicityDetectionParams {
  windowMs: number; // Time window for detection
  minStrength: number; // Minimum coincidence strength (0-1)
}

export interface SynchronicityNotification {
  eventId: string;
  type: SynchronicityType;
  message: string;
  sigilIds: string[];
  creatorPubkeys: string[];
  strength: number;
  detectedAt: string;
}

export interface DetectionResult {
  eventsDetected: number;
  events: SynchronicityEvent[];
}

// Detection configuration by type
export interface DetectionConfig {
  sameElement: {
    enabled: boolean;
    windowMs: number;
    minMatches: number;
  };
  sameRarity: {
    enabled: boolean;
    windowMs: number;
    minMatches: number;
    targetRarities: string[];
  };
  semanticMatch: {
    enabled: boolean;
    windowMs: number;
    minSimilarity: number;
  };
  forkConvergence: {
    enabled: boolean;
    maxDepth: number;
  };
}

export const DEFAULT_DETECTION_CONFIG: DetectionConfig = {
  sameElement: {
    enabled: true,
    windowMs: 5 * 60 * 1000, // 5 minutes
    minMatches: 2,
  },
  sameRarity: {
    enabled: true,
    windowMs: 15 * 60 * 1000, // 15 minutes
    minMatches: 3,
    targetRarities: ["rare", "legendary", "mythic"],
  },
  semanticMatch: {
    enabled: true,
    windowMs: 60 * 60 * 1000, // 1 hour
    minSimilarity: 0.8,
  },
  forkConvergence: {
    enabled: true,
    maxDepth: 5,
  },
};
