import { db } from "../../core/db";
import type {
  EventCategory,
  EventSeverity,
  LiveEvent,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";

function parseIsoDate(value: string): Date | null {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const liveRepository = {
  async list(params: {
    category?: EventCategory;
    limit: number;
    since?: string;
  }): Promise<LiveEvent[]> {
    if (!db) return [];

    const sinceDate = params.since ? parseIsoDate(params.since) : null;

    const rows = await db.liveEvent.findMany({
      where: {
        ...(params.category ? { category: params.category } : {}),
        ...(sinceDate ? { timestamp: { gt: sinceDate } } : {}),
      },
      orderBy: { timestamp: "desc" },
      take: params.limit,
    });

    return rows.map((row) => ({
      event_id: row.eventId,
      category: row.category as EventCategory,
      title: row.title,
      severity: row.severity as EventSeverity,
      timestamp: row.timestamp.toISOString(),
      ref: {
        app: row.refApp,
        entity_type: row.refEntityType,
        entity_id: row.refEntityId,
      },
    }));
  },

  async insert(event: LiveEvent, metadata?: unknown): Promise<LiveEvent> {
    if (!db) return event;

    const created = await db.liveEvent.upsert({
      where: { eventId: event.event_id },
      create: {
        eventId: event.event_id,
        category: event.category,
        title: event.title,
        severity: event.severity,
        timestamp: new Date(event.timestamp),
        refApp: event.ref.app,
        refEntityType: event.ref.entity_type,
        refEntityId: event.ref.entity_id,
        metadata: metadata as never,
      },
      update: {
        category: event.category,
        title: event.title,
        severity: event.severity,
        timestamp: new Date(event.timestamp),
        refApp: event.ref.app,
        refEntityType: event.ref.entity_type,
        refEntityId: event.ref.entity_id,
        metadata: metadata as never,
      },
    });

    return {
      event_id: created.eventId,
      category: created.category as EventCategory,
      title: created.title,
      severity: created.severity as EventSeverity,
      timestamp: created.timestamp.toISOString(),
      ref: {
        app: created.refApp,
        entity_type: created.refEntityType,
        entity_id: created.refEntityId,
      },
    };
  },
};
