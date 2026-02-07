import type { Node } from "../../../../../../../../standalone/backbay-sdk/packages/contract/src";
import { nodesRepository } from "./nodes.repository";

const stubNodes: Node[] = [
  {
    id: "OP-CITADEL-001",
    type: "operator",
    trust_tier: "gold",
    status: "online",
    uptime_percent: 99.8,
    joined_at: "2024-08-15",
    runs_completed: 2847,
    capabilities: [
      "Deterministic rendering (Blender 4.2)",
      "Gate verification (pytest, mypy, ruff)",
      "Proof anchoring (IPFS, Arweave)",
    ],
    policies: ["POL-CLEANROOM-v2", "POL-DETERMINISTIC-v1", "POL-ESCROW-STANDARD"],
    offers: [
      {
        id: "OFF-001",
        resource_type: "GPU Capacity",
        rate: 12,
        rate_unit: "◈/hour",
        min_term: "1 hour",
        max_term: "24 hours",
      },
    ],
  },
  {
    id: "REL-NEXUS-003",
    type: "relay",
    trust_tier: "bronze",
    status: "degraded",
    uptime_percent: 94.1,
    joined_at: "2024-10-05",
    runs_completed: 342,
    capabilities: ["Message routing", "State synchronization"],
    policies: ["POL-RELAY-v1"],
    offers: [],
  },
];

export const nodesService = {
  async list(): Promise<Node[]> {
    const nodes = await nodesRepository.list();
    return nodes.length > 0 ? nodes : stubNodes;
  },

  async get(id: string): Promise<Node | null> {
    const node = await nodesRepository.get(id);
    if (node) return node;
    return stubNodes.find((n) => n.id === id) ?? null;
  },

  async upsert(node: Node): Promise<Node> {
    return nodesRepository.upsert(node);
  },
};
