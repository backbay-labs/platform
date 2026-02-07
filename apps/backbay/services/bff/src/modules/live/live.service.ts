import type { LiveEvent } from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";
import { liveRepository } from "./live.repository";

const stubEvents: LiveEvent[] = [
  {
    event_id: "EVT-001",
    category: "MARKET",
    title: "NEW LISTING VERIFIED.",
    severity: "info",
    timestamp: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    ref: { app: "exchange", entity_type: "listing", entity_id: "LST-001" },
  },
  {
    event_id: "EVT-002",
    category: "OPS",
    title: "JOB-4a2f: Step 3/8 complete.",
    severity: "info",
    timestamp: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
    ref: { app: "ops", entity_type: "job", entity_id: "JOB-4a2f" },
  },
  {
    event_id: "EVT-004",
    category: "SECURITY",
    title: "NODE QUARANTINED.",
    severity: "critical",
    timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    ref: { app: "nodes", entity_type: "node", entity_id: "REL-NEXUS-003" },
  },
];

export const liveService = {
  async list(params: {
    category?: LiveEvent["category"];
    limit?: number;
    since?: string;
  }): Promise<LiveEvent[]> {
    const limit = params.limit ?? 100;
    const events = await liveRepository.list({
      category: params.category,
      limit,
      since: params.since,
    });
    return events.length > 0 ? events : stubEvents;
  },

  async ingest(event: LiveEvent, metadata?: unknown): Promise<LiveEvent> {
    return liveRepository.insert(event, metadata);
  },
};
