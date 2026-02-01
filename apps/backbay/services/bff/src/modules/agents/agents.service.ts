import { NotFoundError } from "../../core/errors";
import {
  agentsRepository,
  type Agent,
  type AppType,
  type VerificationStatus,
} from "./agents.repository";

export const agentsService = {
  async listAgents(params: {
    domain?: AppType;
    task?: string;
    provider?: string;
    verification_status?: VerificationStatus;
    limit?: number;
    offset?: number;
  }): Promise<Agent[]> {
    return agentsRepository.listAgents({
      domain: params.domain,
      task: params.task,
      provider: params.provider,
      verification_status: params.verification_status,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });
  },

  async getAgent(id: string): Promise<Agent> {
    const agent = await agentsRepository.getAgent(id);
    if (!agent) {
      throw new NotFoundError("Agent", id);
    }
    return agent;
  },

  async getAgentsForDomain(domain: AppType): Promise<Agent[]> {
    return agentsRepository.getAgentsForDomain(domain);
  },

  // Get toolchain ID from agent
  getToolchainForAgent(agentId: string): string {
    // Map agent IDs to toolchain names
    const toolchainMap: Record<string, string> = {
      "canon-draft-v1": "canon-draft",
      "canon-check-v1": "canon-check",
      "canon-rewrite-v1": "canon-rewrite",
      "forge-scaffold-v1": "forge-scaffold",
      "forge-design-v1": "forge-design",
      "forge-refactor-v1": "forge-refactor",
      "baia-generate-v1": "baia-generate",
      "baia-refine-v1": "baia-refine",
      "musicae-generate-v1": "musicae-generate",
      "musicae-arrange-v1": "musicae-arrange",
    };

    return toolchainMap[agentId] ?? agentId;
  },

  // Estimate cost for a run
  estimateCost(agent: Agent, params: { tokens?: number; minutes?: number; artifacts?: number }): number {
    switch (agent.price_model) {
      case "per_run":
        return agent.price_usd;
      case "per_token":
        return agent.price_usd * (params.tokens ?? 1000) / 1000;
      case "per_minute":
        return agent.price_usd * (params.minutes ?? 1);
      case "per_artifact":
        return agent.price_usd * (params.artifacts ?? 1);
    }
  },
};
