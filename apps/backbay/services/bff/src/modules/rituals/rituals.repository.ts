/**
 * Ritual Repository - Database operations for ritual ceremonies.
 */
import { db } from "../../core/db";
import type {
  Ritual as PrismaRitual,
  RitualParticipant as PrismaRitualParticipant,
} from "../../generated/prisma/client";
import type {
  Ritual,
  RitualParticipant,
  RitualWithParticipants,
  RitualType,
  RitualStatus,
  CreateRitualInput,
  JoinRitualInput,
} from "./rituals.types";

// In-memory storage for scaffold mode
const memoryRituals = new Map<string, Ritual>();
const memoryParticipants: RitualParticipant[] = [];

function toRitual(row: PrismaRitual): Ritual {
  return {
    id: row.id,
    type: row.type as RitualType,
    intention: row.intention,
    creatorPubkey: row.creatorPubkey,
    scheduledAt: row.scheduledAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    minParticipants: row.minParticipants,
    maxParticipants: row.maxParticipants,
    status: row.status as RitualStatus,
    resultSigilId: row.resultSigilId,
    epochId: row.epochId,
    metadata: row.metadata as Record<string, unknown> | null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toParticipant(row: PrismaRitualParticipant): RitualParticipant {
  return {
    id: row.id,
    ritualId: row.ritualId,
    pubkey: row.pubkey,
    sigilId: row.sigilId,
    intention: row.intention,
    joinedAt: row.joinedAt.toISOString(),
  };
}

export const ritualsRepository = {
  async create(input: CreateRitualInput): Promise<Ritual> {
    const id = `ritual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date();

    if (!db) {
      const ritual: Ritual = {
        id,
        type: input.type,
        intention: input.intention,
        creatorPubkey: input.creatorPubkey,
        scheduledAt: input.scheduledAt.toISOString(),
        startedAt: null,
        completedAt: null,
        minParticipants: input.minParticipants ?? 2,
        maxParticipants: input.maxParticipants ?? null,
        status: "pending",
        resultSigilId: null,
        epochId: input.epochId,
        metadata: input.metadata ?? null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      memoryRituals.set(id, ritual);
      return ritual;
    }

    const row = await db.ritual.create({
      data: {
        id,
        type: input.type,
        intention: input.intention,
        creatorPubkey: input.creatorPubkey,
        scheduledAt: input.scheduledAt,
        minParticipants: input.minParticipants ?? 2,
        maxParticipants: input.maxParticipants ?? null,
        epochId: input.epochId,
        metadata: input.metadata ?? undefined,
      },
    });

    return toRitual(row);
  },

  async getById(id: string): Promise<Ritual | null> {
    if (!db) {
      return memoryRituals.get(id) ?? null;
    }

    const row = await db.ritual.findUnique({ where: { id } });
    return row ? toRitual(row) : null;
  },

  async getWithParticipants(id: string): Promise<RitualWithParticipants | null> {
    const ritual = await this.getById(id);
    if (!ritual) return null;

    const participants = await this.getParticipants(id);

    return {
      ...ritual,
      participants,
      participantCount: participants.length,
    };
  },

  async getParticipants(ritualId: string): Promise<RitualParticipant[]> {
    if (!db) {
      return memoryParticipants.filter((p) => p.ritualId === ritualId);
    }

    const rows = await db.ritualParticipant.findMany({
      where: { ritualId },
      orderBy: { joinedAt: "asc" },
    });

    return rows.map(toParticipant);
  },

  async join(input: JoinRitualInput): Promise<RitualParticipant> {
    const id = `participant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date();

    if (!db) {
      // Check if already joined
      const existing = memoryParticipants.find(
        (p) => p.ritualId === input.ritualId && p.pubkey === input.pubkey
      );
      if (existing) {
        return existing;
      }

      const participant: RitualParticipant = {
        id,
        ritualId: input.ritualId,
        pubkey: input.pubkey,
        sigilId: input.sigilId ?? null,
        intention: input.intention ?? null,
        joinedAt: now.toISOString(),
      };
      memoryParticipants.push(participant);
      return participant;
    }

    // Upsert to handle rejoining
    const row = await db.ritualParticipant.upsert({
      where: {
        ritualId_pubkey: {
          ritualId: input.ritualId,
          pubkey: input.pubkey,
        },
      },
      create: {
        ritualId: input.ritualId,
        pubkey: input.pubkey,
        sigilId: input.sigilId ?? null,
        intention: input.intention ?? null,
      },
      update: {
        sigilId: input.sigilId ?? undefined,
        intention: input.intention ?? undefined,
      },
    });

    return toParticipant(row);
  },

  async list(params: {
    type?: RitualType;
    status?: RitualStatus;
    creatorPubkey?: string;
    epochId?: string;
    limit?: number;
    offset?: number;
  }): Promise<Ritual[]> {
    const limit = params.limit ?? 20;
    const offset = params.offset ?? 0;

    if (!db) {
      let rituals = Array.from(memoryRituals.values());

      if (params.type) rituals = rituals.filter((r) => r.type === params.type);
      if (params.status) rituals = rituals.filter((r) => r.status === params.status);
      if (params.creatorPubkey) {
        rituals = rituals.filter((r) => r.creatorPubkey === params.creatorPubkey);
      }
      if (params.epochId) rituals = rituals.filter((r) => r.epochId === params.epochId);

      rituals.sort(
        (a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()
      );
      return rituals.slice(offset, offset + limit);
    }

    const where: Record<string, unknown> = {};
    if (params.type) where.type = params.type;
    if (params.status) where.status = params.status;
    if (params.creatorPubkey) where.creatorPubkey = params.creatorPubkey;
    if (params.epochId) where.epochId = params.epochId;

    const rows = await db.ritual.findMany({
      where,
      orderBy: { scheduledAt: "desc" },
      skip: offset,
      take: limit,
    });

    return rows.map(toRitual);
  },

  async getUpcoming(limit = 10): Promise<Ritual[]> {
    const now = new Date();

    if (!db) {
      return Array.from(memoryRituals.values())
        .filter((r) => r.status === "pending" && new Date(r.scheduledAt) > now)
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
        .slice(0, limit);
    }

    const rows = await db.ritual.findMany({
      where: {
        status: "pending",
        scheduledAt: { gt: now },
      },
      orderBy: { scheduledAt: "asc" },
      take: limit,
    });

    return rows.map(toRitual);
  },

  async getReadyToStart(): Promise<Ritual[]> {
    const now = new Date();

    if (!db) {
      return Array.from(memoryRituals.values()).filter((r) => {
        if (r.status !== "pending") return false;
        if (new Date(r.scheduledAt) > now) return false;
        const participantCount = memoryParticipants.filter(
          (p) => p.ritualId === r.id
        ).length;
        return participantCount >= r.minParticipants;
      });
    }

    const rows = await db.ritual.findMany({
      where: {
        status: "pending",
        scheduledAt: { lte: now },
      },
      include: {
        participants: true,
      },
    });

    return rows
      .filter((r) => r.participants.length >= r.minParticipants)
      .map((r) => toRitual(r));
  },

  async updateStatus(
    id: string,
    status: RitualStatus,
    extras?: { startedAt?: Date; completedAt?: Date; resultSigilId?: string }
  ): Promise<Ritual | null> {
    if (!db) {
      const ritual = memoryRituals.get(id);
      if (!ritual) return null;

      const updated: Ritual = {
        ...ritual,
        status,
        startedAt: extras?.startedAt?.toISOString() ?? ritual.startedAt,
        completedAt: extras?.completedAt?.toISOString() ?? ritual.completedAt,
        resultSigilId: extras?.resultSigilId ?? ritual.resultSigilId,
        updatedAt: new Date().toISOString(),
      };
      memoryRituals.set(id, updated);
      return updated;
    }

    const row = await db.ritual.update({
      where: { id },
      data: {
        status,
        startedAt: extras?.startedAt,
        completedAt: extras?.completedAt,
        resultSigilId: extras?.resultSigilId,
      },
    });

    return toRitual(row);
  },

  async getActiveByPubkey(pubkey: string): Promise<RitualWithParticipants[]> {
    if (!db) {
      const participantRitualIds = memoryParticipants
        .filter((p) => p.pubkey === pubkey)
        .map((p) => p.ritualId);

      return Array.from(memoryRituals.values())
        .filter(
          (r) =>
            (r.status === "pending" || r.status === "active") &&
            (r.creatorPubkey === pubkey || participantRitualIds.includes(r.id))
        )
        .map((r) => ({
          ...r,
          participants: memoryParticipants.filter((p) => p.ritualId === r.id),
          participantCount: memoryParticipants.filter((p) => p.ritualId === r.id).length,
        }));
    }

    const rows = await db.ritual.findMany({
      where: {
        OR: [
          { creatorPubkey: pubkey },
          {
            participants: {
              some: { pubkey },
            },
          },
        ],
        status: { in: ["pending", "active"] },
      },
      include: {
        participants: true,
      },
    });

    return rows.map((r) => ({
      ...toRitual(r),
      participants: r.participants.map(toParticipant),
      participantCount: r.participants.length,
    }));
  },
};
