/**
 * Ritual Service - Business logic for collective ceremonies.
 */
import { ritualsRepository } from "./rituals.repository";
import { sigilsRepository } from "../sigils/sigils.repository";
import type {
  Ritual,
  RitualWithParticipants,
  RitualParticipant,
  RitualType,
  RitualStatus,
  CreateRitualInput,
  JoinRitualInput,
  CollectiveSigilResult,
  RitualBroadcastMessage,
} from "./rituals.types";
import type { PublishSigilInput } from "../sigils/sigils.types";

// WebSocket broadcast registry (would be replaced with actual WS implementation)
type BroadcastHandler = (message: RitualBroadcastMessage) => void;
const broadcastHandlers: Map<string, BroadcastHandler[]> = new Map();

export const ritualsService = {
  async create(input: CreateRitualInput): Promise<Ritual> {
    // Validate scheduled time is in the future
    if (input.scheduledAt <= new Date()) {
      throw new Error("Ritual must be scheduled in the future");
    }

    // Validate min/max participants
    if (input.maxParticipants && input.maxParticipants < (input.minParticipants ?? 2)) {
      throw new Error("Max participants must be >= min participants");
    }

    const ritual = await ritualsRepository.create(input);

    // Auto-join creator
    await ritualsRepository.join({
      ritualId: ritual.id,
      pubkey: input.creatorPubkey,
    });

    return ritual;
  },

  async getById(id: string): Promise<Ritual | null> {
    return ritualsRepository.getById(id);
  },

  async getWithParticipants(id: string): Promise<RitualWithParticipants | null> {
    return ritualsRepository.getWithParticipants(id);
  },

  async join(input: JoinRitualInput): Promise<RitualParticipant> {
    const ritual = await ritualsRepository.getWithParticipants(input.ritualId);
    if (!ritual) {
      throw new Error(`Ritual ${input.ritualId} not found`);
    }

    if (ritual.status !== "pending") {
      throw new Error(`Cannot join ritual with status: ${ritual.status}`);
    }

    if (ritual.maxParticipants && ritual.participantCount >= ritual.maxParticipants) {
      throw new Error("Ritual has reached maximum participants");
    }

    const participant = await ritualsRepository.join(input);

    // Broadcast participant joined
    this.broadcast(input.ritualId, {
      type: "participant_joined",
      ritualId: input.ritualId,
      data: {
        pubkey: input.pubkey,
        participantCount: ritual.participantCount + 1,
      },
      timestamp: new Date().toISOString(),
    });

    return participant;
  },

  async list(params: {
    type?: RitualType;
    status?: RitualStatus;
    creatorPubkey?: string;
    epochId?: string;
    limit?: number;
    offset?: number;
  }): Promise<Ritual[]> {
    return ritualsRepository.list(params);
  },

  async getUpcoming(limit = 10): Promise<Ritual[]> {
    return ritualsRepository.getUpcoming(limit);
  },

  async getActiveByPubkey(pubkey: string): Promise<RitualWithParticipants[]> {
    return ritualsRepository.getActiveByPubkey(pubkey);
  },

  async startRitual(id: string): Promise<Ritual | null> {
    const ritual = await ritualsRepository.getWithParticipants(id);
    if (!ritual) {
      throw new Error(`Ritual ${id} not found`);
    }

    if (ritual.status !== "pending") {
      throw new Error(`Cannot start ritual with status: ${ritual.status}`);
    }

    if (ritual.participantCount < ritual.minParticipants) {
      throw new Error(
        `Not enough participants: ${ritual.participantCount}/${ritual.minParticipants}`
      );
    }

    const updated = await ritualsRepository.updateStatus(id, "active", {
      startedAt: new Date(),
    });

    // Broadcast ritual started
    this.broadcast(id, {
      type: "ritual_started",
      ritualId: id,
      data: {
        startedAt: new Date().toISOString(),
        participantCount: ritual.participantCount,
      },
      timestamp: new Date().toISOString(),
    });

    return updated;
  },

  async completeRitual(id: string): Promise<CollectiveSigilResult> {
    const ritual = await ritualsRepository.getWithParticipants(id);
    if (!ritual) {
      throw new Error(`Ritual ${id} not found`);
    }

    if (ritual.status !== "active") {
      throw new Error(`Cannot complete ritual with status: ${ritual.status}`);
    }

    // Generate collective sigil from merged intentions
    const collectiveSigil = await this.generateCollectiveSigil(ritual);

    // Update ritual with result
    await ritualsRepository.updateStatus(id, "completed", {
      completedAt: new Date(),
      resultSigilId: collectiveSigil.sigilId,
    });

    // Broadcast completion
    this.broadcast(id, {
      type: "ritual_completed",
      ritualId: id,
      data: {
        completedAt: new Date().toISOString(),
        resultSigilId: collectiveSigil.sigilId,
        participantCount: collectiveSigil.participantCount,
      },
      timestamp: new Date().toISOString(),
    });

    return collectiveSigil;
  },

  async failRitual(id: string, reason?: string): Promise<Ritual | null> {
    const ritual = await ritualsRepository.getById(id);
    if (!ritual) {
      throw new Error(`Ritual ${id} not found`);
    }

    const updated = await ritualsRepository.updateStatus(id, "failed");

    this.broadcast(id, {
      type: "ritual_update",
      ritualId: id,
      data: {
        status: "failed",
        reason: reason ?? "Ritual failed to complete",
      },
      timestamp: new Date().toISOString(),
    });

    return updated;
  },

  async generateCollectiveSigil(
    ritual: RitualWithParticipants
  ): Promise<CollectiveSigilResult> {
    // Merge intentions from all participants
    const intentions = [
      ritual.intention,
      ...ritual.participants
        .filter((p) => p.intention)
        .map((p) => p.intention!),
    ];

    const mergedIntention = intentions.join(" | ");

    // Generate a deterministic ID based on ritual and participants
    const sigilId = `collective-${ritual.id}-${Date.now()}`;

    // Calculate collective complexity and rarity based on participant count
    const complexity = Math.min(100, 30 + ritual.participantCount * 10);
    const rarityTiers = ["common", "uncommon", "rare", "legendary", "mythic"] as const;
    const rarityIndex = Math.min(
      Math.floor(ritual.participantCount / 3),
      rarityTiers.length - 1
    );

    // Create collective sigil
    const sigilInput: PublishSigilInput = {
      id: sigilId,
      seed: `ritual-${ritual.id}`,
      intention: mergedIntention,
      style: "runic", // Rituals always produce runic sigils
      complexity,
      rarity: rarityTiers[rarityIndex],
      creatorPubkey: `ritual:${ritual.id}`, // Special creator ID for rituals
      signature: `collective-${Date.now()}`, // Would be properly signed in production
      contentHash: `collective-hash-${ritual.id}`,
      epochId: ritual.epochId,
      traits: {
        symmetry: "perfect", // Collective sigils have perfect symmetry
        glyphCount: ritual.participantCount,
        nodeCount: ritual.participantCount * 2,
        hasInnerCircle: true,
        hasOuterRing: true,
        hasRunicMarks: true,
        concentricRings: Math.min(ritual.participantCount, 8),
        specialElements: ["crown", "star"], // Collective sigils have special elements
      },
    };

    await sigilsRepository.publish(sigilInput);

    return {
      sigilId,
      mergedIntention,
      participantCount: ritual.participantCount,
      participantPubkeys: ritual.participants.map((p) => p.pubkey),
    };
  },

  // Scheduler function to check and start ready rituals
  async processScheduledRituals(): Promise<{
    started: number;
    failed: number;
  }> {
    const readyRituals = await ritualsRepository.getReadyToStart();
    let started = 0;
    let failed = 0;

    for (const ritual of readyRituals) {
      try {
        await this.startRitual(ritual.id);
        started++;
      } catch {
        await this.failRitual(ritual.id, "Failed to start");
        failed++;
      }
    }

    return { started, failed };
  },

  // WebSocket broadcast helpers
  registerBroadcastHandler(ritualId: string, handler: BroadcastHandler): void {
    const handlers = broadcastHandlers.get(ritualId) ?? [];
    handlers.push(handler);
    broadcastHandlers.set(ritualId, handlers);
  },

  unregisterBroadcastHandler(ritualId: string, handler: BroadcastHandler): void {
    const handlers = broadcastHandlers.get(ritualId) ?? [];
    const index = handlers.indexOf(handler);
    if (index > -1) {
      handlers.splice(index, 1);
      broadcastHandlers.set(ritualId, handlers);
    }
  },

  broadcast(ritualId: string, message: RitualBroadcastMessage): void {
    const handlers = broadcastHandlers.get(ritualId) ?? [];
    for (const handler of handlers) {
      try {
        handler(message);
      } catch {
        // Ignore failed handlers
      }
    }
  },
};
