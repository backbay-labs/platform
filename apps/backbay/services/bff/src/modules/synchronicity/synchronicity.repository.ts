/**
 * Synchronicity Repository - Database operations for synchronicity events.
 */
import { db } from "../../core/db";
import type {
  SynchronicityEvent as PrismaSynchronicityEvent,
  SynchronicityEventSigil,
} from "../../generated/prisma/client";
import type {
  SynchronicityEvent,
  SynchronicityType,
} from "./synchronicity.types";

// In-memory storage for scaffold mode
const memoryEvents: SynchronicityEvent[] = [];
const memoryEventSigils: { eventId: string; sigilId: string; creatorPubkey: string }[] = [];

function toSynchronicityEvent(
  row: PrismaSynchronicityEvent,
  sigils: { sigilId: string; creatorPubkey: string }[]
): SynchronicityEvent {
  return {
    id: row.id,
    type: row.type as SynchronicityType,
    sigilIds: sigils.map((s) => s.sigilId),
    creatorPubkeys: sigils.map((s) => s.creatorPubkey),
    strength: row.strength,
    detectedAt: row.detectedAt.toISOString(),
    notified: row.notified,
    metadata: row.metadata as Record<string, unknown> | null,
    createdAt: row.createdAt.toISOString(),
  };
}

export const synchronicityRepository = {
  async create(
    type: SynchronicityType,
    sigilIds: string[],
    creatorPubkeys: string[],
    strength: number,
    metadata?: Record<string, unknown>
  ): Promise<SynchronicityEvent> {
    const id = `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date();

    if (!db) {
      const event: SynchronicityEvent = {
        id,
        type,
        sigilIds,
        creatorPubkeys,
        strength,
        detectedAt: now.toISOString(),
        notified: false,
        metadata: metadata ?? null,
        createdAt: now.toISOString(),
      };
      memoryEvents.push(event);

      for (let i = 0; i < sigilIds.length; i++) {
        memoryEventSigils.push({
          eventId: id,
          sigilId: sigilIds[i],
          creatorPubkey: creatorPubkeys[i],
        });
      }

      return event;
    }

    const row = await db.synchronicityEvent.create({
      data: {
        id,
        type,
        strength,
        detectedAt: now,
        metadata: metadata ?? undefined,
        sigils: {
          create: sigilIds.map((sigilId, i) => ({
            sigilId,
            creatorPubkey: creatorPubkeys[i],
          })),
        },
      },
      include: {
        sigils: true,
      },
    });

    return toSynchronicityEvent(
      row,
      row.sigils.map((s) => ({ sigilId: s.sigilId, creatorPubkey: s.creatorPubkey }))
    );
  },

  async getById(id: string): Promise<SynchronicityEvent | null> {
    if (!db) {
      const event = memoryEvents.find((e) => e.id === id);
      return event ?? null;
    }

    const row = await db.synchronicityEvent.findUnique({
      where: { id },
      include: { sigils: true },
    });

    if (!row) return null;

    return toSynchronicityEvent(
      row,
      row.sigils.map((s) => ({ sigilId: s.sigilId, creatorPubkey: s.creatorPubkey }))
    );
  },

  async list(params: {
    type?: SynchronicityType;
    creatorPubkey?: string;
    sigilId?: string;
    notified?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<SynchronicityEvent[]> {
    const limit = params.limit ?? 20;
    const offset = params.offset ?? 0;

    if (!db) {
      let events = [...memoryEvents];

      if (params.type) {
        events = events.filter((e) => e.type === params.type);
      }
      if (params.creatorPubkey) {
        events = events.filter((e) => e.creatorPubkeys.includes(params.creatorPubkey!));
      }
      if (params.sigilId) {
        events = events.filter((e) => e.sigilIds.includes(params.sigilId!));
      }
      if (params.notified !== undefined) {
        events = events.filter((e) => e.notified === params.notified);
      }

      events.sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());
      return events.slice(offset, offset + limit);
    }

    const where: Record<string, unknown> = {};
    if (params.type) where.type = params.type;
    if (params.notified !== undefined) where.notified = params.notified;

    if (params.creatorPubkey || params.sigilId) {
      where.sigils = {
        some: {
          ...(params.creatorPubkey ? { creatorPubkey: params.creatorPubkey } : {}),
          ...(params.sigilId ? { sigilId: params.sigilId } : {}),
        },
      };
    }

    const rows = await db.synchronicityEvent.findMany({
      where,
      include: { sigils: true },
      orderBy: { detectedAt: "desc" },
      skip: offset,
      take: limit,
    });

    return rows.map((row) =>
      toSynchronicityEvent(
        row,
        row.sigils.map((s) => ({ sigilId: s.sigilId, creatorPubkey: s.creatorPubkey }))
      )
    );
  },

  async markNotified(id: string): Promise<SynchronicityEvent | null> {
    if (!db) {
      const event = memoryEvents.find((e) => e.id === id);
      if (!event) return null;
      event.notified = true;
      return event;
    }

    const row = await db.synchronicityEvent.update({
      where: { id },
      data: { notified: true },
      include: { sigils: true },
    });

    return toSynchronicityEvent(
      row,
      row.sigils.map((s) => ({ sigilId: s.sigilId, creatorPubkey: s.creatorPubkey }))
    );
  },

  async getUnnotifiedForCreator(creatorPubkey: string, limit = 10): Promise<SynchronicityEvent[]> {
    if (!db) {
      return memoryEvents
        .filter((e) => !e.notified && e.creatorPubkeys.includes(creatorPubkey))
        .sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime())
        .slice(0, limit);
    }

    const rows = await db.synchronicityEvent.findMany({
      where: {
        notified: false,
        sigils: {
          some: { creatorPubkey },
        },
      },
      include: { sigils: true },
      orderBy: { detectedAt: "desc" },
      take: limit,
    });

    return rows.map((row) =>
      toSynchronicityEvent(
        row,
        row.sigils.map((s) => ({ sigilId: s.sigilId, creatorPubkey: s.creatorPubkey }))
      )
    );
  },

  async findExistingEvent(
    type: SynchronicityType,
    sigilIds: string[],
    windowMs: number
  ): Promise<SynchronicityEvent | null> {
    const since = new Date(Date.now() - windowMs);

    if (!db) {
      const sortedIds = [...sigilIds].sort();
      return (
        memoryEvents.find(
          (e) =>
            e.type === type &&
            new Date(e.detectedAt) >= since &&
            [...e.sigilIds].sort().join(",") === sortedIds.join(",")
        ) ?? null
      );
    }

    // Check if we already have an event with the same sigils
    const rows = await db.synchronicityEvent.findMany({
      where: {
        type,
        detectedAt: { gte: since },
        sigils: {
          every: { sigilId: { in: sigilIds } },
        },
      },
      include: { sigils: true },
    });

    // Find exact match
    const sortedIds = [...sigilIds].sort().join(",");
    const match = rows.find(
      (row) => [...row.sigils.map((s) => s.sigilId)].sort().join(",") === sortedIds
    );

    if (!match) return null;

    return toSynchronicityEvent(
      match,
      match.sigils.map((s) => ({ sigilId: s.sigilId, creatorPubkey: s.creatorPubkey }))
    );
  },
};
