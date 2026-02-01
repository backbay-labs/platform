/**
 * Ritual System types - Collective ceremonies for the Living Sigil Network.
 */

export type RitualType = "convergence" | "lunar" | "epoch_transition" | "flash";
export type RitualStatus = "pending" | "active" | "completed" | "failed";

export interface Ritual {
  id: string;
  type: RitualType;
  intention: string;
  creatorPubkey: string;
  scheduledAt: string;
  startedAt: string | null;
  completedAt: string | null;
  minParticipants: number;
  maxParticipants: number | null;
  status: RitualStatus;
  resultSigilId: string | null;
  epochId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface RitualParticipant {
  id: string;
  ritualId: string;
  pubkey: string;
  sigilId: string | null;
  intention: string | null;
  joinedAt: string;
}

export interface RitualWithParticipants extends Ritual {
  participants: RitualParticipant[];
  participantCount: number;
}

export interface CreateRitualInput {
  type: RitualType;
  intention: string;
  creatorPubkey: string;
  scheduledAt: Date;
  minParticipants?: number;
  maxParticipants?: number | null;
  epochId: string;
  metadata?: Record<string, unknown>;
}

export interface JoinRitualInput {
  ritualId: string;
  pubkey: string;
  sigilId?: string | null;
  intention?: string | null;
}

export interface RitualBroadcastMessage {
  type: "ritual_update" | "ritual_started" | "ritual_completed" | "participant_joined";
  ritualId: string;
  data: unknown;
  timestamp: string;
}

export interface CollectiveSigilResult {
  sigilId: string;
  mergedIntention: string;
  participantCount: number;
  participantPubkeys: string[];
}
