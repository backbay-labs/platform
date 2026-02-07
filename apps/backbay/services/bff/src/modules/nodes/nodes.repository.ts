import { db } from "../../core/db";
import type {
  Node,
  NodeOffer,
} from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";

export const nodesRepository = {
  async list(): Promise<Node[]> {
    if (!db) return [];

    const nodes = await db.node.findMany({
      include: { offers: true },
      orderBy: { updatedAt: "desc" },
    });

    return nodes.map((node) => ({
      id: node.id,
      type: node.type,
      trust_tier: node.trustTier,
      status: node.status,
      uptime_percent: node.uptimePercent,
      joined_at: node.joinedAt.toISOString().slice(0, 10),
      runs_completed: node.runsCompleted,
      capabilities: node.capabilities,
      policies: node.policies,
      offers: node.offers.map(
        (offer): NodeOffer => ({
          id: offer.id,
          resource_type: offer.resourceType,
          rate: offer.rate,
          rate_unit: offer.rateUnit,
          min_term: offer.minTerm,
          max_term: offer.maxTerm,
        })
      ),
    }));
  },

  async get(id: string): Promise<Node | null> {
    if (!db) return null;

    const node = await db.node.findUnique({ where: { id }, include: { offers: true } });
    if (!node) return null;

    return {
      id: node.id,
      type: node.type,
      trust_tier: node.trustTier,
      status: node.status,
      uptime_percent: node.uptimePercent,
      joined_at: node.joinedAt.toISOString().slice(0, 10),
      runs_completed: node.runsCompleted,
      capabilities: node.capabilities,
      policies: node.policies,
      offers: node.offers.map(
        (offer): NodeOffer => ({
          id: offer.id,
          resource_type: offer.resourceType,
          rate: offer.rate,
          rate_unit: offer.rateUnit,
          min_term: offer.minTerm,
          max_term: offer.maxTerm,
        })
      ),
    };
  },

  async upsert(node: Node): Promise<Node> {
    if (!db) return node;

    await db.node.upsert({
      where: { id: node.id },
      create: {
        id: node.id,
        type: node.type,
        trustTier: node.trust_tier,
        status: node.status,
        uptimePercent: node.uptime_percent,
        joinedAt: new Date(node.joined_at),
        runsCompleted: node.runs_completed,
        capabilities: node.capabilities,
        policies: node.policies,
      },
      update: {
        type: node.type,
        trustTier: node.trust_tier,
        status: node.status,
        uptimePercent: node.uptime_percent,
        joinedAt: new Date(node.joined_at),
        runsCompleted: node.runs_completed,
        capabilities: node.capabilities,
        policies: node.policies,
      },
    });

    if (node.offers.length > 0) {
      for (const offer of node.offers) {
        await db.nodeOffer.upsert({
          where: { id: offer.id },
          create: {
            id: offer.id,
            nodeId: node.id,
            resourceType: offer.resource_type,
            rate: offer.rate,
            rateUnit: offer.rate_unit,
            minTerm: offer.min_term,
            maxTerm: offer.max_term,
          },
          update: {
            nodeId: node.id,
            resourceType: offer.resource_type,
            rate: offer.rate,
            rateUnit: offer.rate_unit,
            minTerm: offer.min_term,
            maxTerm: offer.max_term,
          },
        });
      }
    }

    const updated = await this.get(node.id);
    return updated ?? node;
  },
};
